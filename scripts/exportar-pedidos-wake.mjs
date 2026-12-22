// scripts/exportar-pedidos-wake.mjs (v3.1 — Rotina Matinal com ExcelJS)
// Padrão: SOMENTE LEITURA (GET na Wake + cruzamento com Controle_Estoque*.xlsx + relatório em dados/)
// Com --atualizar-planilha: cria backup em _backups/ e lança novos pedidos em Registro_Saidas e Site_Magalu
// preservando 100% das fórmulas, Tabela1, cores, formatação condicional e listas suspensas.
import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';

const ENV_PATH = path.resolve('.env');
const SAIDA_JSON = path.resolve('dados/pedidos_wake_bruto.json');
const SAIDA_XLSX = path.resolve('dados/relatorio_pedidos_wake.xlsx');
const PASTA_BACKUPS = path.resolve('_backups');

const DELAY_MS = 650; // ~90 req/min máx (teto oficial Wake: 120 req/min em Pedidos)
const QTD_POR_PAGINA = 50;
const LINHA_INICIO_DADOS = 6;
const LINHA_FIM_DADOS = 305;
const PASTAS_IGNORADAS = new Set(['node_modules', '.git', 'dist', '_backups', '_backup_imagens_originais']);

const SITUACAO_MAP = {
    1: 'Pago',
    8: 'Cancelado',
    9: 'Enviado / Em trânsito',
    11: 'Em preparação',
    23: 'Entregue',
};

// Histórico de dez/2026 já conciliado na planilha (antes do padrão "Wake #XXXX" na coluna B/P)
const MAPA_HISTORICO_WAKE_NF = {
    1390: '9', 1420: '10', 1433: '11', 1454: '12', 1503: '13', 1523: '15',
    1553: '17', 1596: '18', 1605: '16', 1654: '43', 1697: '19', 1749: '20',
    1793: '21', 1818: '22', 1864: '23', 1910: '24', 1924: '25', 1957: '26',
    2001: '48759156213', 2015: '31', 2053: '27', 2101: '28', 2118: '29',
    2154: '30', 2160: '34', 2218: '32', 2237: '33', 2289: '35', 2307: '36',
    2318: '37', 2344: '38', 2357: '39', 2379: '40', 2436: '41', 2490: '42',
    2504: '44', 2508: '45', 2608: '47', 2623: '48', 2650: '49',
    2700: '48858300653', 2743: '52', 2780: '53', 2823: '55',
};

const args = process.argv.slice(2);
const extrairFlag = (nome) => {
    const idx = args.findIndex((a) => a === nome || a.startsWith(`${nome}=`));
    if (idx === -1) return null;
    if (args[idx].startsWith(`${nome}=`)) return args[idx].slice(nome.length + 1).trim();
    if (idx + 1 < args.length && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
    return null;
};

const argDe = extrairFlag('--de');
const argAte = extrairFlag('--ate');
const argDias = Number(extrairFlag('--dias') || 0);
const argPlanilha = extrairFlag('--planilha');
const ATUALIZAR_PLANILHA = args.includes('--atualizar-planilha');
const BUSCAR_DETALHES = !args.includes('--sem-detalhes');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let consecutivos429 = 0;

function lerValorCelula(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    const v = cell.value;
    if (v instanceof Date) return v;
    if (typeof v === 'object') {
        if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
        if ('result' in v) return v.result ?? '';
        if ('text' in v) return v.text ?? '';
        return '';
    }
    return v;
}

function lerTextoCelula(cell) {
    const v = lerValorCelula(cell);
    return v === null || v === undefined ? '' : String(v).trim();
}

function temFormula(cell) {
    return Boolean(cell?.value && typeof cell.value === 'object' && ('formula' in cell.value || 'sharedFormula' in cell.value));
}

function dataIsoParaDateExcel(isoYYYYMMDD) {
    const [y, m, d] = String(isoYYYYMMDD).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return new Date();
    // UTC evita deslocamento de fuso (-3h) no ExcelJS
    return new Date(Date.UTC(y, m - 1, d));
}

function formatarDataBR(dateObj) {
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yyyy = dateObj.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

function formatarDataLocalYYYYMMDD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function somarDiasYYYYMMDD(isoDate, dias) {
    const [y, m, d] = isoDate.split('-').map(Number);
    return formatarDataLocalYYYYMMDD(new Date(y, m - 1, d + dias));
}

async function carregarEnv() {
    const raw = await fs.readFile(ENV_PATH, 'utf8');
    for (const linha of raw.split(/\r?\n/)) {
        const limpa = linha.trim();
        if (!limpa || limpa.startsWith('#')) continue;
        const idx = limpa.indexOf('=');
        if (idx === -1) continue;
        const chave = limpa.slice(0, idx).trim();
        const valor = limpa.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!process.env[chave]) process.env[chave] = valor;
    }
}

async function wakeGet(baseUrl, token, rota, jaRetentou = false) {
    const url = `${baseUrl.replace(/\/+$/, '')}${rota}`;
    const resp = await fetch(url, {
        method: 'GET',
        headers: {
            Authorization: `Basic ${token}`,
            Accept: 'application/json',
        },
    });

    if (resp.status === 429) {
        consecutivos429++;
        if (consecutivos429 >= 2 || jaRetentou) {
            throw new Error(`FAIL-FAST: HTTP 429 repetido (${consecutivos429}x) em ${rota}. Abortando antes do bloqueio de 1h.`);
        }
        const retrySeg = Math.max(5, Number(resp.headers.get('retry-after')) || 15);
        console.warn(`⏳ HTTP 429 recebido. Pausando ${retrySeg}s...`);
        await sleep(retrySeg * 1000);
        return wakeGet(baseUrl, token, rota, true);
    }

    consecutivos429 = 0;
    const texto = await resp.text();
    let dados = null;
    try {
        dados = texto ? JSON.parse(texto) : null;
    } catch {
        dados = texto;
    }

    return {
        ok: resp.ok,
        status: resp.status,
        totalCount: resp.headers.get('x-total-count'),
        dados,
    };
}

async function buscarPlanilhasEstoque(dir, lista = [], prof = 0) {
    if (prof > 4) return lista;
    try {
        const entradas = await fs.readdir(dir, { withFileTypes: true });
        for (const e of entradas) {
            if (e.name.startsWith('~$')) continue;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (PASTAS_IGNORADAS.has(e.name)) continue;
                await buscarPlanilhasEstoque(full, lista, prof + 1);
            } else if (/Controle_Estoque.*\.xlsx$/i.test(e.name)) {
                const stat = await fs.stat(full);
                lista.push({ full, mtimeMs: stat.mtimeMs });
            }
        }
    } catch {
        // pasta inexistente
    }
    return lista;
}

async function localizarPlanilhaOficial() {
    if (argPlanilha) {
        const abs = path.resolve(argPlanilha);
        await fs.access(abs);
        return abs;
    }
    const candidatas = [];
    for (const pasta of [path.resolve('planilhas'), path.resolve('dados'), path.resolve('.')]) {
        await buscarPlanilhasEstoque(pasta, candidatas);
    }
    const unicas = [...new Map(candidatas.map((c) => [c.full, c])).values()]
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return unicas[0]?.full || null;
}

async function carregarWorkbookExcelJS(caminho) {
    const wb = new ExcelJS.Workbook();
    try {
        await wb.xlsx.readFile(caminho);
        return wb;
    } catch (err) {
        // Corrige bug clássico do ExcelJS ao abrir planilhas geradas pelo openpyxl (Target="/xl/tables/...")
        if (!String(err?.message || '').includes("reading 'name'")) throw err;

        const jszipMod = await import('jszip').catch(() => null);
        const JSZip = jszipMod?.default || jszipMod;
        if (!JSZip) {
            throw new Error(
                'Incompatibilidade do ExcelJS com a Tabela1 (planilha gerada em Python). Abra a planilha no Excel, aperte Ctrl+S, feche e rode novamente.'
            );
        }

        const bruto = await fs.readFile(caminho);
        const zip = await JSZip.loadAsync(bruto);

        for (const nomeArq of Object.keys(zip.files)) {
            if (!nomeArq.endsWith('.rels')) continue;
            let xml = await zip.file(nomeArq).async('string');
            let mudou = false;

            if (nomeArq === 'xl/_rels/workbook.xml.rels' && xml.includes('Target="/xl/')) {
                xml = xml.replace(/Target="\/xl\//g, 'Target="');
                mudou = true;
            } else if (nomeArq.startsWith('xl/worksheets/_rels/') && xml.includes('Target="/xl/')) {
                xml = xml.replace(/Target="\/xl\//g, 'Target="../');
                mudou = true;
            }

            if (mudou) zip.file(nomeArq, xml);
        }

        const bufferCorrigido = await zip.generateAsync({ type: 'nodebuffer' });
        const wbFix = new ExcelJS.Workbook();
        await wbFix.xlsx.load(bufferCorrigido);
        return wbFix;
    }
}

async function carregarPlanilhaOficial(caminho) {
    const wb = await carregarWorkbookExcelJS(caminho);

    // 1. SKUs cadastrados na Controle_Estoque (Coluna A, linhas 6..305)
    const skusCadastrados = new Set();
    const wsCe = wb.getWorksheet('Controle_Estoque');
    if (wsCe) {
        for (let r = LINHA_INICIO_DADOS; r <= LINHA_FIM_DADOS; r++) {
            const sku = lerTextoCelula(wsCe.getCell(r, 1)).replace(/\.0$/, '');
            if (sku) skusCadastrados.add(sku);
        }
    }

    // 2. Registro_Saidas (indexado por Wake #ID e nº envio/NF)
    const saidasPorWakeId = new Map();
    const saidasPorRef = new Map();
    const saidasLinhas = [];
    const wsRs = wb.getWorksheet('Registro_Saidas');
    if (wsRs) {
        for (let r = LINHA_INICIO_DADOS; r <= LINHA_FIM_DADOS; r++) {
            const nf = lerTextoCelula(wsRs.getCell(r, 2));
            const canal = lerTextoCelula(wsRs.getCell(r, 3));
            const sku = lerTextoCelula(wsRs.getCell(r, 4)).replace(/\.0$/, '');
            const qtd = Number(lerValorCelula(wsRs.getCell(r, 6)) || 0);
            const preco = Number(lerValorCelula(wsRs.getCell(r, 8)) || 0);
            const obs = lerTextoCelula(wsRs.getCell(r, 16));
            if (!nf && !sku && !obs) continue;

            const reg = {
                aba: 'Registro_Saidas',
                linha: r,
                wakeId: null,
                nf,
                canal,
                sku,
                qtd,
                preco,
                obs,
                ativo: Boolean(sku && qtd > 0),
            };
            saidasLinhas.push(reg);

            const textoBusca = `${nf} ${obs}`;
            for (const match of textoBusca.matchAll(/(?:wake\s*)?#(\d{3,9})\b/gi)) {
                const widEncontrado = Number(match[1]);
                if (!reg.wakeId) reg.wakeId = widEncontrado;
                saidasPorWakeId.set(widEncontrado, reg);
            }
            for (const match of textoBusca.matchAll(/\b(\d{10,18})\b/g)) {
                saidasPorRef.set(match[1], reg);
            }
            if (/^\d+$/.test(nf)) {
                saidasPorRef.set(nf, reg);
            }
        }
    }

    // 3. Site_Magalu (indexado por Pedido Wake #XXXX)
    const siteMagaluPorWakeId = new Map();
    const wsSm = wb.getWorksheet('Site_Magalu');
    if (wsSm) {
        for (let r = LINHA_INICIO_DADOS; r <= LINHA_FIM_DADOS; r++) {
            const pedRaw = lerTextoCelula(wsSm.getCell(r, 2));
            if (!pedRaw) continue;
            const mId = pedRaw.match(/(\d{3,9})/);
            if (!mId) continue;
            const statusWake = lerTextoCelula(wsSm.getCell(r, 4));
            const decisao = lerTextoCelula(wsSm.getCell(r, 11));
            const aberto = statusWake.toLowerCase() !== 'cancelado'
                && decisao.toLowerCase() !== 'cancelado / estornado'
                && decisao.toLowerCase() !== 'enviado (migrado)';

            siteMagaluPorWakeId.set(Number(mId[1]), {
                aba: 'Site_Magalu',
                linha: r,
                pedido: pedRaw,
                statusWake,
                decisao,
                aberto,
            });
        }
    }

    return {
        caminho,
        wb,
        skusCadastrados,
        saidasPorWakeId,
        saidasPorRef,
        saidasLinhas,
        siteMagaluPorWakeId,
    };
}

function traduzirSituacao(p) {
    const codRaw = p.situacaoPedidoId ?? p.situacao ?? p.status ?? p.situacaoPedido?.id;
    const codNum = Number(codRaw);
    if (!Number.isNaN(codNum) && SITUACAO_MAP[codNum]) {
        return { codigo: codNum, nome: SITUACAO_MAP[codNum] };
    }
    if (p.situacaoPedido?.nome) {
        return { codigo: codRaw ?? '', nome: String(p.situacaoPedido.nome) };
    }
    return { codigo: codRaw ?? '', nome: codRaw !== undefined ? `Cód ${codRaw}` : 'Desconhecido' };
}

function classificarCanal(p) {
    const textoBusca = JSON.stringify({
        email: p.usuario?.email || p.email || '',
        nome: p.usuario?.nome || p.nomeCliente || '',
        parceiro: p.parceiro || p.origem || p.marketplace || '',
        comentarios: p.comentarios || p.observacoes || '',
        idExterno: p.pedidoIdExterno || p.identificadorExterno || '',
    }).toLowerCase();

    if (/(wake\.tech|teste@email|kgfsolucoes|gustavos\.marketplaces)/i.test(textoBusca)) {
        return 'Teste Interno';
    }
    if (/(magazineluiza|magazine_luiza|buyer\.lu|lu-15|magalu)/i.test(textoBusca)) {
        return 'Magalu';
    }
    if (/(mercadolivre|mercado_livre|mercadolibre|meli)/i.test(textoBusca)) {
        return 'Mercado Livre';
    }
    return 'Site Oficial';
}

function extrairEnvioMl(_email, idExterno) {
    // Não extrair do e-mail: a Wake/ML reaproveita o e-mail do comprador em recompras
    const m = String(idExterno || '').match(/(\d{10,18})/);
    return m ? m[1] : '';
}

function extrairItens(p) {
    const lista = p.itens || p.produtos || p.listaItens || [];
    if (!Array.isArray(lista) || lista.length === 0) {
        return { skusTexto: '', qtdTotal: 0, somaProdutos: 0, itens: [] };
    }
    let qtdTotal = 0;
    let somaProdutos = 0;
    const itens = [];

    for (const it of lista) {
        const sku = String(it.sku ?? it.codigoSku ?? it.produtoVarianteId ?? '?').trim();
        const qtd = Number(it.quantidade ?? it.qtd ?? 1);
        const precoUnit = Number(it.precoVenda ?? it.precoUnitario ?? it.valorUnitario ?? 0);
        qtdTotal += qtd;
        somaProdutos += qtd * precoUnit;
        itens.push({ sku, qtd, precoUnit });
    }

    const skusTexto = itens.map((x) => `${x.qtd}x ${x.sku} (R$ ${x.precoUnit.toFixed(2).replace('.', ',')})`).join(' + ');
    return { skusTexto, qtdTotal, somaProdutos: Number(somaProdutos.toFixed(2)), itens };
}

function resumirPedido(p) {
    const id = Number(p.pedidoId ?? p.id ?? 0);
    const dataIso = String(p.data ?? p.dataPedido ?? p.dataCompra ?? '');
    const dataCurta = dataIso.slice(0, 10);
    const { codigo: sitCod, nome: sitNome } = traduzirSituacao(p);
    const canal = classificarCanal(p);
    const cliente = String(p.usuario?.nome ?? p.cliente?.nome ?? p.nomeCliente ?? '').trim();
    const email = String(p.usuario?.email ?? p.cliente?.email ?? p.email ?? '').trim();
    const idExterno = p.pedidoIdExterno ?? p.identificadorExterno ?? p.codigoPedidoParceiro ?? '';
    const envioMl = canal === 'Mercado Livre' ? extrairEnvioMl(email, idExterno) : '';

    const { skusTexto, qtdTotal, somaProdutos, itens } = extrairItens(p);
    const frete = Number(p.valorFrete ?? p.frete ?? 0);
    const totalApi = Number(p.valorTotalPedido ?? p.valorTotal ?? 0);
    const subApi = Number(p.valorSubTotal ?? p.valorProdutos ?? p.totalProdutos ?? 0);
    const produtos = subApi > 0 ? subApi : (somaProdutos > 0 ? somaProdutos : Math.max(0, totalApi - frete));
    const total = totalApi > 0 ? totalApi : produtos + frete;

    return {
        Pedido_Wake: id,
        Data: dataCurta,
        Data_Hora: dataIso.slice(0, 19).replace('T', ' '),
        Canal: canal,
        Status_Cod: sitCod,
        Status_Wake: sitNome,
        Envio_ML: envioMl,
        Cliente: cliente,
        Email: email,
        Qtd_Itens: qtdTotal,
        SKUs_e_Valores: skusTexto,
        Produtos_R$: Number(produtos.toFixed(2)),
        Frete_R$: Number(frete.toFixed(2)),
        Total_R$: Number(total.toFixed(2)),
        _itens: itens,
    };
}

function cruzarComPlanilha(pedido, plan) {
    if (pedido.Canal === 'Teste Interno') {
        return { Acao: 'IGNORAR_TESTE', Destino: '-', Ref_Planilha: '-', Detalhe: 'Pedido de teste interno' };
    }
    if (!plan) {
        return { Acao: 'SEM_PLANILHA', Destino: '-', Ref_Planilha: '-', Detalhe: 'Planilha oficial não localizada' };
    }

    const wid = pedido.Pedido_Wake;
    const ehCancelado = pedido.Status_Cod === 8 || pedido.Status_Wake.toLowerCase() === 'cancelado';

    // 1. Procura na Registro_Saidas (prioriza Wake #ID; Envio_ML só casa se não pertencer a outro Wake #ID)
    let regSaida = plan.saidasPorWakeId.get(wid) || null;
    if (!regSaida && pedido.Envio_ML) {
        const cand = plan.saidasPorRef.get(pedido.Envio_ML) || null;
        if (cand && (!cand.wakeId || cand.wakeId === wid)) {
            regSaida = cand;
        }
    }
    if (!regSaida && MAPA_HISTORICO_WAKE_NF[wid]) {
        regSaida = plan.saidasPorRef.get(MAPA_HISTORICO_WAKE_NF[wid]) || null;
    }

    if (regSaida) {
        const ref = `Registro_Saidas L${regSaida.linha} (${regSaida.nf})`;
        if (ehCancelado && regSaida.ativo) {
            return {
                Acao: 'ALERTA_CANCELAMENTO',
                Destino: 'Registro_Saidas',
                Ref_Planilha: ref,
                Detalhe: `Cancelado na Wake, mas segue ATIVO na planilha (SKU ${regSaida.sku}, ${regSaida.qtd} un.) — revisar e zerar linha`,
            };
        }
        return {
            Acao: 'JA_NA_PLANILHA',
            Destino: 'Registro_Saidas',
            Ref_Planilha: ref,
            Detalhe: regSaida.ativo ? 'Conciliado (ativo)' : 'Conciliado (já zerado/cancelado)',
        };
    }

    // 2. Procura na Site_Magalu
    const regSm = plan.siteMagaluPorWakeId.get(wid) || null;
    if (regSm) {
        const ref = `Site_Magalu L${regSm.linha} (${regSm.pedido})`;
        if (ehCancelado && regSm.aberto) {
            return {
                Acao: 'ALERTA_CANCELAMENTO',
                Destino: 'Site_Magalu',
                Ref_Planilha: ref,
                Detalhe: 'Cancelado na Wake — atualizar Status Wake para "Cancelado" e Decisão para "Cancelado / Estornado"',
            };
        }
        return {
            Acao: 'JA_NA_PLANILHA',
            Destino: 'Site_Magalu',
            Ref_Planilha: ref,
            Detalhe: regSm.aberto ? `Em aberto (${regSm.decisao || 'Aguardando'})` : `Encerrado (${regSm.statusWake})`,
        };
    }

    // 3. Pedido ainda NÃO está na planilha
    if (ehCancelado) {
        return {
            Acao: 'CANCELADO_FORA_PLANILHA',
            Destino: '-',
            Ref_Planilha: '-',
            Detalhe: 'Já cancelado na Wake — não precisa dar baixa',
        };
    }

    const skusPedido = pedido._itens.map((x) => x.sku);
    const todosCadastrados = skusPedido.length > 0 && skusPedido.every((s) => plan.skusCadastrados.has(s));
    const algumCadastrado = skusPedido.some((s) => plan.skusCadastrados.has(s));

    if (todosCadastrados) {
        return {
            Acao: 'NOVO_REGISTRO_SAIDAS',
            Destino: 'Registro_Saidas',
            Ref_Planilha: 'NOVO',
            Detalhe: 'SKU(s) cadastrados na Controle_Estoque — lançar em Registro_Saidas (desconta estoque)',
        };
    }

    return {
        Acao: 'NOVO_SITE_MAGALU',
        Destino: 'Site_Magalu',
        Ref_Planilha: 'NOVO',
        Detalhe: algumCadastrado
            ? 'ATENÇÃO: carrinho misto (SKU cadastrado + SKU fora da planilha) — revisar manualmente'
            : 'SKU fora da Controle_Estoque — lançar em Site_Magalu (sem baixar estoque)',
    };
}

function encontrarProximaLinhaVazia(ws, colunasEntrada) {
    for (let r = LINHA_INICIO_DADOS; r <= LINHA_FIM_DADOS; r++) {
        const vazia = colunasEntrada.every((c) => lerTextoCelula(ws.getCell(r, c)) === '');
        if (vazia) return r;
    }
    return null;
}

async function aplicarAtualizacaoNaPlanilha(plan, novosSaidas, novosSiteMagalu) {
    if (novosSaidas.length === 0 && novosSiteMagalu.length === 0) {
        console.log('\nℹ️ --atualizar-planilha: nenhum pedido novo para gravar. Planilha oficial mantida intacta.');
        return;
    }

    const wb = plan.wb;
    const wsRs = wb.getWorksheet('Registro_Saidas');
    const wsSm = wb.getWorksheet('Site_Magalu');
    const wsRes = wb.getWorksheet('Resumo_Executivo');

    if (novosSaidas.length > 0 && !wsRs) {
        throw new Error('Aba "Registro_Saidas" não encontrada na planilha oficial.');
    }
    if (novosSiteMagalu.length > 0 && !wsSm) {
        throw new Error('Aba "Site_Magalu" não encontrada na planilha oficial. Use a versão de 22/12/2026 em diante.');
    }

    // 1. Backup automático em _backups/ ANTES de alterar qualquer célula
    await fs.mkdir(PASTA_BACKUPS, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const nomeBase = path.basename(plan.caminho, '.xlsx');
    const caminhoBackup = path.join(PASTA_BACKUPS, `${nomeBase}_backup_${stamp}.xlsx`);
    await fs.copyFile(plan.caminho, caminhoBackup);
    console.log(`\n💾 Backup automático salvo em: ${path.relative(process.cwd(), caminhoBackup)}`);

    // 2. Lança novos pedidos em Registro_Saidas (somente colunas de entrada A, B, C, D, F, H, O, P)
    const gravadosSaidas = [];
    if (novosSaidas.length > 0) {
        const COLS_ENTRADA_RS = [1, 2, 3, 4, 6, 8, 16];
        const COLS_FORMULA_RS = [5, 7, 9, 10, 11, 12, 13, 14];

        for (const p of novosSaidas) {
            for (let idx = 0; idx < p._itens.length; idx++) {
                const it = p._itens[idx];
                const r = encontrarProximaLinhaVazia(wsRs, COLS_ENTRADA_RS);
                if (!r) {
                    throw new Error(`Limite de ${LINHA_FIM_DADOS} linhas atingido na aba Registro_Saidas.`);
                }

                // Confirma que as fórmulas da linha destino existem antes de escrever
                for (const colF of COLS_FORMULA_RS) {
                    if (!temFormula(wsRs.getCell(r, colF))) {
                        throw new Error(`Abortado por segurança: fórmula ausente em Registro_Saidas linha ${r}, coluna ${colF}.`);
                    }
                }

                const canalValido = p.Canal === 'Site Oficial' ? 'Site Shopping Peças' : p.Canal;
                const pedidoNf = p.Envio_ML
                    ? `${p.Envio_ML} (Wake #${p.Pedido_Wake})`
                    : `${p.Canal} #${p.Pedido_Wake}`;

                wsRs.getCell(r, 1).value = dataIsoParaDateExcel(p.Data);
                wsRs.getCell(r, 2).value = pedidoNf;
                wsRs.getCell(r, 3).value = canalValido;
                wsRs.getCell(r, 4).value = String(it.sku);
                wsRs.getCell(r, 6).value = it.qtd;
                wsRs.getCell(r, 8).value = it.precoUnit;
                // Evita duplicar frete se o pedido tiver mais de 1 SKU
                if (idx === 0 && p.Frete_R$ > 0) {
                    wsRs.getCell(r, 15).value = p.Frete_R$;
                }
                wsRs.getCell(r, 16).value = `Wake #${p.Pedido_Wake} (${p.Status_Wake}) — ${p.Cliente}`;

                gravadosSaidas.push({ Aba: 'Registro_Saidas', Linha: r, Pedido: `#${p.Pedido_Wake}`, SKU: it.sku, Qtd: it.qtd, Valor: it.precoUnit });
            }
        }
    }

    // 3. Lança novos pedidos em Site_Magalu (somente colunas de entrada A..I, K, L — nunca toca na fórmula J)
    const gravadosSiteMagalu = [];
    if (novosSiteMagalu.length > 0) {
        const COLS_ENTRADA_SM = [1, 2, 3, 4, 5, 6];

        for (const p of novosSiteMagalu) {
            const r = encontrarProximaLinhaVazia(wsSm, COLS_ENTRADA_SM);
            if (!r) {
                throw new Error(`Limite de ${LINHA_FIM_DADOS} linhas atingido na aba Site_Magalu.`);
            }
            if (!temFormula(wsSm.getCell(r, 10))) {
                throw new Error(`Abortado por segurança: fórmula ausente em Site_Magalu!J${r}.`);
            }

            const canalValido = p.Canal === 'Site Oficial' || p.Canal === 'Magalu' ? p.Canal : 'Outro';
            wsSm.getCell(r, 1).value = dataIsoParaDateExcel(p.Data);
            wsSm.getCell(r, 2).value = `#${p.Pedido_Wake}`;
            wsSm.getCell(r, 3).value = canalValido;
            wsSm.getCell(r, 4).value = p.Status_Wake;
            wsSm.getCell(r, 5).value = p.Cliente;
            wsSm.getCell(r, 6).value = p.SKUs_e_Valores;
            wsSm.getCell(r, 7).value = p.Qtd_Itens;
            wsSm.getCell(r, 8).value = p.Produtos_R$;
            wsSm.getCell(r, 9).value = p.Frete_R$;
            wsSm.getCell(r, 11).value = 'Aguardando Decisão';
            wsSm.getCell(r, 12).value = `Importado auto da Wake (${p.Status_Wake}) — ${p.Detalhe}`;
            wsSm.getRow(r).height = 22;

            gravadosSiteMagalu.push({ Aba: 'Site_Magalu', Linha: r, Pedido: `#${p.Pedido_Wake}`, Canal: canalValido, Total: p.Total_R$ });
        }
    }

    // 4. Atualiza data no Resumo_Executivo!A2 e força recálculo completo ao abrir no Excel
    if (wsRes) {
        wsRes.getCell('A2').value = `Atualizado em ${formatarDataBR(new Date())}`;
    }
    wb.calcProperties.fullCalcOnLoad = true;

    // 5. Grava com tratamento claro caso o arquivo esteja aberto no Excel
    try {
        await wb.xlsx.writeFile(plan.caminho);
    } catch (err) {
        if (err.code === 'EBUSY' || err.code === 'EPERM') {
            throw new Error(
                `A planilha "${path.basename(plan.caminho)}" está aberta no Excel. Feche o arquivo no Excel e rode o comando novamente (o backup foi preservado).`
            );
        }
        throw err;
    }

    console.log(`✅ Planilha oficial atualizada com sucesso: ${path.relative(process.cwd(), plan.caminho)}`);
    if (gravadosSaidas.length > 0) {
        console.log('\n📝 Linhas adicionadas em Registro_Saidas:');
        console.table(gravadosSaidas);
    }
    if (gravadosSiteMagalu.length > 0) {
        console.log('\n📝 Linhas adicionadas em Site_Magalu:');
        console.table(gravadosSiteMagalu);
    }
}

async function gerarRelatorioConferencia(consolidado, novosSaidas, novosSiteMagalu, alertasCanc) {
    const wbOut = new ExcelJS.Workbook();

    const adicionarAba = (nome, colunas, linhas) => {
        const ws = wbOut.addWorksheet(nome);
        ws.columns = colunas;
        ws.getRow(1).font = { bold: true };
        if (linhas.length === 0) {
            ws.addRow({ [colunas[0].key]: 'Nenhum registro neste grupo' });
        } else {
            for (const l of linhas) ws.addRow(l);
        }
    };

    const linhasParaSaidas = [];
    for (const p of novosSaidas) {
        for (const it of p._itens) {
            linhasParaSaidas.push({
                Data_Saida: p.Data.split('-').reverse().join('/'),
                Pedido_NF: p.Envio_ML ? `${p.Envio_ML} (Wake #${p.Pedido_Wake})` : `${p.Canal} #${p.Pedido_Wake}`,
                Canal: p.Canal === 'Site Oficial' ? 'Site Shopping Peças' : p.Canal,
                Codigo_SKU: it.sku,
                Qtd_Saida: it.qtd,
                Preco_Unit_R$: it.precoUnit,
                Frete_R$: p.Frete_R$,
                Observacoes: `Wake #${p.Pedido_Wake} (${p.Status_Wake}) — ${p.Cliente}`,
            });
        }
    }

    const linhasParaSiteMagalu = novosSiteMagalu.map((p) => ({
        Data_Compra: p.Data.split('-').reverse().join('/'),
        Pedido_Wake: `#${p.Pedido_Wake}`,
        Canal: p.Canal,
        Status_Wake: p.Status_Wake,
        Cliente: p.Cliente,
        SKUs_e_Quantidades: p.SKUs_e_Valores,
        Qtd_Pecas: p.Qtd_Itens,
        Produtos_R$: p.Produtos_R$,
        Frete_R$: p.Frete_R$,
        Total_Pago_R$: p.Total_R$,
        Decisao_Interna: 'Aguardando Decisão',
        Observacoes: p.Detalhe,
    }));

    adicionarAba(
        'Novos_Registro_Saidas',
        [
            { header: 'Data_Saida', key: 'Data_Saida', width: 14 },
            { header: 'Pedido_NF', key: 'Pedido_NF', width: 28 },
            { header: 'Canal', key: 'Canal', width: 20 },
            { header: 'Codigo_SKU', key: 'Codigo_SKU', width: 14 },
            { header: 'Qtd_Saida', key: 'Qtd_Saida', width: 12 },
            { header: 'Preco_Unit_R$', key: 'Preco_Unit_R$', width: 15 },
            { header: 'Frete_R$', key: 'Frete_R$', width: 12 },
            { header: 'Observacoes', key: 'Observacoes', width: 45 },
        ],
        linhasParaSaidas
    );

    adicionarAba(
        'Novos_Site_Magalu',
        [
            { header: 'Data_Compra', key: 'Data_Compra', width: 14 },
            { header: 'Pedido_Wake', key: 'Pedido_Wake', width: 14 },
            { header: 'Canal', key: 'Canal', width: 15 },
            { header: 'Status_Wake', key: 'Status_Wake', width: 18 },
            { header: 'Cliente', key: 'Cliente', width: 26 },
            { header: 'SKUs_e_Quantidades', key: 'SKUs_e_Quantidades', width: 38 },
            { header: 'Qtd_Pecas', key: 'Qtd_Pecas', width: 12 },
            { header: 'Produtos_R$', key: 'Produtos_R$', width: 14 },
            { header: 'Frete_R$', key: 'Frete_R$', width: 12 },
            { header: 'Total_Pago_R$', key: 'Total_Pago_R$', width: 15 },
            { header: 'Decisao_Interna', key: 'Decisao_Interna', width: 22 },
            { header: 'Observacoes', key: 'Observacoes', width: 48 },
        ],
        linhasParaSiteMagalu
    );

    const colsConsolidado = [
        { header: 'Pedido_Wake', key: 'Pedido_Wake', width: 14 },
        { header: 'Data_Hora', key: 'Data_Hora', width: 20 },
        { header: 'Canal', key: 'Canal', width: 16 },
        { header: 'Status_Wake', key: 'Status_Wake', width: 20 },
        { header: 'Acao', key: 'Acao', width: 24 },
        { header: 'Ref_Planilha', key: 'Ref_Planilha', width: 30 },
        { header: 'Cliente', key: 'Cliente', width: 26 },
        { header: 'SKUs_e_Valores', key: 'SKUs_e_Valores', width: 38 },
        { header: 'Produtos_R$', key: 'Produtos_R$', width: 14 },
        { header: 'Frete_R$', key: 'Frete_R$', width: 12 },
        { header: 'Total_R$', key: 'Total_R$', width: 14 },
        { header: 'Detalhe', key: 'Detalhe', width: 48 },
    ];

    adicionarAba('Alertas_Cancelamento', colsConsolidado, alertasCanc);
    adicionarAba('Todos_Pedidos', colsConsolidado, consolidado);

    await fs.mkdir(path.dirname(SAIDA_XLSX), { recursive: true });
    await wbOut.xlsx.writeFile(SAIDA_XLSX);
}

async function main() {
    await carregarEnv();
    const baseUrl = process.env.WAKE_API_URL || 'https://api.fbits.net';
    const token = process.env.WAKE_API_TOKEN;
    if (!token || token.includes('COLE_AQUI')) {
        throw new Error('WAKE_API_TOKEN ausente ou inválido no .env.');
    }

    const caminhoPlan = await localizarPlanilhaOficial();
    const plan = caminhoPlan ? await carregarPlanilhaOficial(caminhoPlan) : null;

    if (plan) {
        console.log(`📑 Planilha oficial carregada: ${path.relative(process.cwd(), plan.caminho)}`);
        console.log(`   • Controle_Estoque: ${plan.skusCadastrados.size} SKUs | Registro_Saidas: ${plan.saidasLinhas.length} linhas | Site_Magalu: ${plan.siteMagaluPorWakeId.size} pedidos`);
    } else {
        if (ATUALIZAR_PLANILHA) {
            throw new Error('Flag --atualizar-planilha ativada, mas nenhuma Controle_Estoque*.xlsx foi encontrada.');
        }
        console.warn('⚠️ Nenhuma Controle_Estoque*.xlsx encontrada em planilhas/, dados/ ou raiz.');
    }

    const hojeStr = formatarDataLocalYYYYMMDD(new Date());
    const diasJanela = argDias > 0 ? argDias : 22;
    const dataInicial = argDe || somarDiasYYYYMMDD(hojeStr, -diasJanela);
    const dataFimInclusiva = argAte || hojeStr;
    // Soma +1 dia para incluir vendas feitas até 23:59:59 do dia final
    const dataFinal = somarDiasYYYYMMDD(dataFimInclusiva, 1);

    console.log(`\n🔎 Consultando pedidos na Wake de ${dataInicial} até ${dataFimInclusiva} (API dataFinal=${dataFinal})...`);
    console.log(`🛡️ Modo planilha: ${ATUALIZAR_PLANILHA ? 'ATUALIZAR PLANILHA (com backup automático)' : 'SOMENTE LEITURA (simulação)'}`);

    const pedidosLista = [];
    let pagina = 1;

    while (true) {
        const rota = `/pedidos?dataInicial=${encodeURIComponent(dataInicial)}&dataFinal=${encodeURIComponent(dataFinal)}&direcaoOrdenacao=ASC&pagina=${pagina}&quantidadeRegistros=${QTD_POR_PAGINA}`;
        const res = await wakeGet(baseUrl, token, rota);
        await sleep(DELAY_MS);
        if (!res.ok) throw new Error(`HTTP ${res.status} em ${rota}: ${JSON.stringify(res.dados)}`);

        const lote = Array.isArray(res.dados) ? res.dados : res.dados?.pedidos || res.dados?.itens || [];
        if (lote.length === 0) break;
        pedidosLista.push(...lote);
        console.log(`   📄 Página ${pagina}: ${lote.length} pedido(s) (acumulado: ${pedidosLista.length}${res.totalCount ? ` / ${res.totalCount}` : ''})`);
        if (lote.length < QTD_POR_PAGINA) break;
        pagina++;
    }

    if (pedidosLista.length === 0) {
        console.log('ℹ️ Nenhum pedido encontrado nesse período.');
        return;
    }

    const primeiro = pedidosLista[0];
    const jaTemItens = Array.isArray(primeiro.itens) || Array.isArray(primeiro.produtos);
    const pedidosCompletos = [];

    if (!jaTemItens && BUSCAR_DETALHES) {
        console.log(`📦 Buscando detalhes de ${pedidosLista.length} pedido(s)...`);
        for (let i = 0; i < pedidosLista.length; i++) {
            const id = pedidosLista[i].pedidoId ?? pedidosLista[i].id;
            const rDet = await wakeGet(baseUrl, token, `/pedidos/${encodeURIComponent(id)}`);
            await sleep(DELAY_MS);
            pedidosCompletos.push(rDet.ok && rDet.dados ? { ...pedidosLista[i], ...rDet.dados } : pedidosLista[i]);
            process.stdout.write(`\r   🔄 Detalhes: ${i + 1}/${pedidosLista.length}`);
        }
        process.stdout.write('\n');
    } else {
        pedidosCompletos.push(...pedidosLista);
    }

    await fs.mkdir(path.dirname(SAIDA_JSON), { recursive: true });
    await fs.writeFile(SAIDA_JSON, JSON.stringify({ geradoEm: new Date().toISOString(), dataInicial, dataFimInclusiva, dataFinal, pedidos: pedidosCompletos }, null, 2), 'utf8');

    const consolidado = pedidosCompletos.map((raw) => {
        const p = resumirPedido(raw);
        const cruz = cruzarComPlanilha(p, plan);
        return { ...p, ...cruz };
    });

    const alertasCanc = consolidado.filter((x) => x.Acao === 'ALERTA_CANCELAMENTO');
    const novosSaidas = consolidado.filter((x) => x.Acao === 'NOVO_REGISTRO_SAIDAS');
    const novosSiteMagalu = consolidado.filter((x) => x.Acao === 'NOVO_SITE_MAGALU');

    const porCanal = ['Mercado Livre', 'Site Oficial', 'Magalu', 'Teste Interno'].map((canal) => {
        const arr = consolidado.filter((x) => x.Canal === canal);
        const ativos = arr.filter((x) => x.Status_Cod !== 8);
        const canc = arr.filter((x) => x.Status_Cod === 8);
        return {
            Canal: canal,
            Total_Pedidos: arr.length,
            Ativos: ativos.length,
            Cancelados: canc.length,
            Ativos_Prod_R$: Number(ativos.reduce((s, x) => s + x.Produtos_R$, 0).toFixed(2)),
            Ativos_Total_R$: Number(ativos.reduce((s, x) => s + x.Total_R$, 0).toFixed(2)),
        };
    });

    console.log('\n========================================================================');
    console.log(`📊 RESUMO POR CANAL (${dataInicial} a ${dataFimInclusiva})`);
    console.log('========================================================================');
    console.table(porCanal);

    console.log(`✅ Já conciliados na planilha:  ${consolidado.filter((x) => x.Acao === 'JA_NA_PLANILHA').length}`);
    console.log(`🚨 Alertas de cancelamento:     ${alertasCanc.length}`);
    console.log(`📦 Novos p/ Registro_Saidas:    ${novosSaidas.length}`);
    console.log(`🛒 Novos p/ Site_Magalu:        ${novosSiteMagalu.length}`);

    if (alertasCanc.length > 0) {
        console.log('\n🚨 ALERTAS DE CANCELAMENTO (REVISÃO MANUAL SEGURA — NÃO APAGADO AUTOMATICAMENTE):');
        console.table(alertasCanc.map(({ Pedido_Wake, Data, Canal, Status_Wake, SKUs_e_Valores, Ref_Planilha, Detalhe }) => ({
            Pedido_Wake, Data, Canal, Status_Wake, SKUs_e_Valores, Ref_Planilha, Detalhe,
        })));
    }

    if (novosSaidas.length > 0) {
        console.log('\n📦 NOVOS PEDIDOS -> Registro_Saidas (DESCONTA ESTOQUE):');
        console.table(novosSaidas.map(({ Pedido_Wake, Data, Canal, Status_Wake, Envio_ML, Cliente, SKUs_e_Valores, Produtos_R$ }) => ({
            Pedido_Wake, Data, Canal, Status_Wake, Envio_ML, Cliente, SKUs_e_Valores, Produtos_R$,
        })));
    }

    if (novosSiteMagalu.length > 0) {
        console.log('\n🛒 NOVOS PEDIDOS -> Site_Magalu (SEM BAIXAR ESTOQUE):');
        console.table(novosSiteMagalu.map(({ Pedido_Wake, Data, Canal, Status_Wake, Cliente, SKUs_e_Valores, Produtos_R$, Frete_R$, Total_R$ }) => ({
            Pedido_Wake, Data, Canal, Status_Wake, Cliente, SKUs_e_Valores, Produtos_R$, Frete_R$, Total_R$,
        })));
    }

    await gerarRelatorioConferencia(consolidado, novosSaidas, novosSiteMagalu, alertasCanc);
    console.log(`\n📄 Relatório de conferência salvo em: ${path.relative(process.cwd(), SAIDA_XLSX)}`);

    if (ATUALIZAR_PLANILHA && plan) {
        await aplicarAtualizacaoNaPlanilha(plan, novosSaidas, novosSiteMagalu);
    } else if (novosSaidas.length > 0 || novosSiteMagalu.length > 0) {
        console.log('\n👉 Para gravar esses novos pedidos direto na planilha oficial (com backup automático), rode:');
        console.log('   node scripts/exportar-pedidos-wake.mjs --dias=15 --atualizar-planilha\n');
    } else if (alertasCanc.length === 0) {
        console.log('\n🎉 Tudo 100% em dia!\n');
    }
}

main().catch((err) => {
    console.error('\n❌ Erro ao exportar/atualizar pedidos Wake:', err.message);
    process.exit(1);
});

// PARA FAZER FUNCIONAR:
// # 1. Conferência rápida (somente leitura — pode rodar até com o Excel aberto)
// node scripts/exportar-pedidos-wake.mjs --dias=15
// # 2. Se aparecer pedido novo, feche o Excel e grave direto na planilha oficial (com backup automático em _backups/)
// node scripts/exportar-pedidos-wake.mjs --dias=15 --atualizar-planilha