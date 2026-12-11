import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const CAMINHO_PLANILHA_ONDA1 = path.resolve('./planilhas/Catalogo_Mestre_Onda1_Shopping_Pecas_APK.xlsx');
const CAMINHO_CACHE_API = path.resolve('./_cache_saldos_universal.json');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS_PRODUTOS = path.resolve('./dist/images/produtos');
const CAMINHO_BACKUP_CATALOGO = path.resolve('./_backup_imagens_originais/catalogo_anterior_backup.json');

// Flags de linha de comando:
// --gravar           -> Grava o catálogo da Onda 1 em dist/data/catalogo.json (com backup automático do anterior)
// --apenas-ativos    -> No modo --gravar, publica apenas itens com estoque > 0 hoje na Universal
// --incluir-alertas  -> Libera os 4 itens marcados com alerta de auditoria (por padrão ficam bloqueados)
const MODO_GRAVAR = process.argv.includes('--gravar');
const APENAS_COM_ESTOQUE = process.argv.includes('--apenas-ativos');
const INCLUIR_ALERTAS = process.argv.includes('--incluir-alertas');

const ESTOQUE_MINIMO_SEGURANCA = 3;
const PISO_MINIMO_PRECO = 29.90;

const MAPA_CATEGORIAS_SITE = {
    'suspensão e amortecedores': 'suspensao',
    'palhetas': 'palhetas',
    'grampos e ferragens': 'grampos',
    'tampas e arrefecimento': 'tampas',
    'elétrica e cabine': 'eletrica',
    'máquinas de vidro': 'eletrica',
    'borrachas e guarnições': 'borrachas'
};

function normalizarTexto(valor) {
    return String(valor ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function formatarBRL(numero) {
    return Number(numero || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

async function arquivoExiste(caminho) {
    try {
        await fs.access(caminho);
        return true;
    } catch {
        return false;
    }
}

function extrairAplicacaoBasica(titulo) {
    const mapaCarros = [
        { montadora: 'Volkswagen', regex: /\b(gol|voyage|saveiro|fox|polo|virtus|up|kombi|santana|amarok|constellation)\b/i },
        { montadora: 'Fiat', regex: /\b(palio|uno|siena|strada|toro|fiorino|mobi|argo|cronos|ducato|doblo)\b/i },
        { montadora: 'Chevrolet', regex: /\b(corsa|celta|onix|prisma|astra|vectra|montana|s10|spin|cobalt|kadett|cruze)\b/i },
        { montadora: 'Ford', regex: /\b(ka|fiesta|ecosport|focus|ranger|courier|escort)\b/i },
        { montadora: 'Hyundai', regex: /\b(hb20|creta|tucson|i30|hr)\b/i },
        { montadora: 'Toyota', regex: /\b(corolla|hilux|etios|yaris|sw4)\b/i },
        { montadora: 'Renault', regex: /\b(kwid|sandero|logan|duster|clio|master|kangoo)\b/i },
        { montadora: 'Honda', regex: /\b(civic|fit|city|hr-v|hrv)\b/i }
    ];

    const apps = [];
    for (const grupo of mapaCarros) {
        const match = String(titulo).match(grupo.regex);
        if (match) {
            const modeloFormatado = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
            apps.push({ montadora: grupo.montadora, modelo: modeloFormatado, anos: 'Consultar aplicação' });
        }
    }
    return apps;
}

function lerLinhasConsolidadas(workbook) {
    const nomeAba = workbook.SheetNames.includes('Catalogo_Onda1_Consolidado')
        ? 'Catalogo_Onda1_Consolidado'
        : workbook.SheetNames[0];

    const sheet = workbook.Sheets[nomeAba];
    const matriz = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    const idxCabecalho = matriz.findIndex(row =>
        row.some(cel => String(cel).trim() === 'SKU_Loja') &&
        row.some(cel => String(cel).trim() === 'Cod_APK_Base')
    );

    if (idxCabecalho === -1) {
        throw new Error(`Cabeçalho (SKU_Loja / Cod_APK_Base) não encontrado na aba "${nomeAba}".`);
    }

    const cabecalhos = matriz[idxCabecalho].map(c => String(c || '').trim());
    const registros = [];

    for (let r = idxCabecalho + 1; r < matriz.length; r++) {
        const row = matriz[r];
        if (!row || String(row[0] || '').trim().toUpperCase() === 'TOTAL') continue;
        if (!String(row[1] || '').trim()) continue;

        const obj = {};
        cabecalhos.forEach((col, i) => {
            if (col) obj[col] = row[i];
        });
        registros.push(obj);
    }

    return { nomeAba, registros };
}

async function executarImportacaoOnda1() {
    // 1. Carrega o Cache Local da Universal (0 requisições de rede)
    let mapaSaldos;
    let dataCache = '';
    try {
        const cache = JSON.parse(await fs.readFile(CAMINHO_CACHE_API, 'utf8'));
        mapaSaldos = new Map(Object.entries(cache.saldos).map(([k, v]) => [String(k), Number(v)]));
        dataCache = cache.geradoEm || 'desconhecida';
        console.log(`⚡ Cache Universal carregado: ${mapaSaldos.size} SKUs (gerado em ${dataCache})`);
    } catch {
        console.error('❌ Arquivo _cache_saldos_universal.json não encontrado na raiz. Rode "node sincronizar-estoque-lote.mjs" antes.');
        process.exit(1);
    }

    // 2. Lê a Planilha Consolidada da Onda 1
    if (!(await arquivoExiste(CAMINHO_PLANILHA_ONDA1))) {
        console.error(`❌ Planilha não encontrada em: ${CAMINHO_PLANILHA_ONDA1}`);
        console.error('👉 Salve o arquivo "Catalogo_Mestre_Onda1_Shopping_Pecas_APK.xlsx" dentro da pasta ./planilhas/');
        process.exit(1);
    }

    const wb = XLSX.readFile(CAMINHO_PLANILHA_ONDA1);
    const { nomeAba, registros } = lerLinhasConsolidadas(wb);
    console.log(`📑 Lendo "${path.basename(CAMINHO_PLANILHA_ONDA1)}" [${nomeAba}]: ${registros.length} SKUs únicos\n`);

    const catalogoGerado = [];
    const skusVistos = new Set();

    const stats = {
        totalLidos: 0,
        comEstoqueDisponivel: 0,
        kitsDisponiveis: 0,
        unitariosDisponiveis: 0,
        pausadosSemSaldo: 0,
        bloqueadosAlerta: 0,
        ausentesNaApi: 0,
        comFotoWebpLocal: 0,
        semFotoWebpLocal: 0
    };

    for (const reg of registros) {
        const skuLoja = String(reg.SKU_Loja || '').trim();
        const codApk = String(reg.Cod_APK_Base || '').replace(/\.0$/, '').replace(/\D/g, '').trim();
        if (!skuLoja || !codApk || skusVistos.has(skuLoja)) continue;
        skusVistos.add(skuLoja);

        const qtdNoKit = Math.max(1, parseInt(reg.Qtd_no_Kit, 10) || 1);
        const precoVenda = Number(Number(reg.Preco_Venda_Final || 0).toFixed(2));
        const tituloSeo = String(reg.Titulo_Comercial_SEO || '').trim();
        const marca = String(reg.Fabricante_Marca || 'Universal').trim();
        const categoriaLabel = String(reg.Categoria_Site || 'Grampos e Ferragens').trim();
        const categoriaSlug = MAPA_CATEGORIAS_SITE[categoriaLabel.toLowerCase()] || 'grampos';
        const origem = String(reg.Origem_Onda1 || 'Onda 1').trim();
        const statusProntidao = String(reg.Status_Prontidao || '').trim();
        const alertaAuditoria = String(reg.Alerta_Auditoria_Onda1 || '').trim();

        const SKUS_BLOQUEADOS_AUDITORIA = new Set(['37173', '36828', '37854', '94083']);
        const tituloLimpo = tituloSeo.replace(/["']/g, '').replace(/\s+/g, ' ').trim();
        if (!tituloLimpo || precoVenda < PISO_MINIMO_PRECO) continue;

        // Verifica trava de segurança usando normalização sem acento + lista explícita dos 4 SKUs
        const temAlertaBloqueante =
            (normalizarTexto(statusProntidao).startsWith('atencao') || SKUS_BLOQUEADOS_AUDITORIA.has(codApk)) &&
            !INCLUIR_ALERTAS;

        // Cruzamento O(1) com o estoque da Universal
        const existeNaApi = mapaSaldos.has(codApk);
        const saldoBruto = existeNaApi ? mapaSaldos.get(codApk) : 0;
        const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
        const estoqueCalculado = temAlertaBloqueante ? 0 : Math.floor(saldoSeguro / qtdNoKit);

        // Verifica se o arquivo .webp já existe na pasta dist/images/produtos/
        const nomeArquivoWebp = `${codApk}.webp`;
        const temFotoLocal = await arquivoExiste(path.join(PASTA_IMAGENS_PRODUTOS, nomeArquivoWebp));

        stats.totalLidos++;
        if (!existeNaApi) stats.ausentesNaApi++;
        if (temAlertaBloqueante) stats.bloqueadosAlerta++;

        if (estoqueCalculado > 0) {
            stats.comEstoqueDisponivel++;
            if (qtdNoKit > 1) stats.kitsDisponiveis++;
            else stats.unitariosDisponiveis++;

            if (temFotoLocal) stats.comFotoWebpLocal++;
            else stats.semFotoWebpLocal++;
        } else {
            stats.pausadosSemSaldo++;
        }

        const ehKit = qtdNoKit > 1;
        const ehTop100 = normalizarTexto(origem).includes('top 100');

        catalogoGerado.push({
            sku: skuLoja,
            codprodBase: codApk,
            titulo: tituloLimpo,
            marca,
            categoria: categoriaSlug,
            categoriaLabel,
            segmentoVeicular: /(scania|volvo|mercedes|constellation|cargo|iveco|pesad)/i.test(tituloSeo) ? 'pesada' : 'leve',
            tipoVenda: ehKit ? 'kit' : 'unitario',
            qtdNoKit,
            precoAntigo: formatarBRL(precoVenda * 1.15),
            precoAtual: formatarBRL(precoVenda),
            precoNumerico: precoVenda,
            estoque: estoqueCalculado,
            estoqueUnitarioApi: saldoBruto,
            prioridade: ehTop100 ? 1 : 2,
            ativo: !temAlertaBloqueante,
            badge: ehKit ? `KIT ${qtdNoKit} UNIDADES` : (ehTop100 ? 'ALTA DEMANDA' : 'PRONTA ENTREGA'),
            imagens: [`images/produtos/${nomeArquivoWebp}`],
            fotoLocalDisponivel: temFotoLocal,
            resumoEmbalagem: ehKit
                ? `Pacote fechado com ${qtdNoKit} unidades originais ${marca} (Cód. base ${codApk})`
                : `1 unidade original ${marca} na embalagem lacrada (Cód. ${codApk})`,
            aplicacao: extrairAplicacaoBasica(tituloLimpo),
            origemOnda: origem,
            alertaAuditoria: alertaAuditoria || undefined,
            ultimaSincronizacaoApi: dataCache
        });
    }

    // Exibe amostra dos 15 primeiros itens com estoque disponível hoje
    const amostraProntos = catalogoGerado
        .filter(p => p.estoque > 0)
        .slice(0, 15)
        .map(p => ({
            SKU_Loja: p.sku,
            Cod_APK: p.codprodBase,
            Tipo: `${p.tipoVenda} (${p.qtdNoKit}x)`,
            SaldoGalpao: p.estoqueUnitarioApi,
            Vitrine: p.estoque,
            FotoWebP: p.fotoLocalDisponivel ? 'SIM' : 'Falta',
            Preco: p.precoAtual,
            Titulo: p.titulo.slice(0, 42)
        }));

    console.log('📊 AMOSTRA DOS 15 PRIMEIROS PRODUTOS DISPONÍVEIS HOJE NA ONDA 1:');
    console.table(amostraProntos);

    console.log('\n========================================================================');
    console.log(`📦 Total processado da Onda 1:                 ${stats.totalLidos} SKUs únicos`);
    console.log(`✅ DISPONÍVEIS PARA VENDA HOJE (estoque > 0):  ${stats.comEstoqueDisponivel} SKUs (${stats.kitsDisponiveis} Kits | ${stats.unitariosDisponiveis} Unitários)`);
    console.log(`⏸️ Pausados por falta de saldo na Universal:   ${stats.pausadosSemSaldo} SKUs`);
    console.log(`🔎 Códigos não localizados na API Universal:   ${stats.ausentesNaApi} SKUs`);
    console.log(`🛑 Retidos por alerta de auditoria:            ${stats.bloqueadosAlerta} SKUs`);
    console.log('------------------------------------------------------------------------');
    console.log(`🖼️ Dos ${stats.comEstoqueDisponivel} itens com estoque -> Já têm .webp: ${stats.comFotoWebpLocal} | Faltam foto: ${stats.semFotoWebpLocal}`);
    console.log('========================================================================\n');

    if (MODO_GRAVAR) {
        // Salva backup automático do catálogo anterior antes de substituir
        if (await arquivoExiste(CAMINHO_CATALOGO)) {
            await fs.mkdir(path.dirname(CAMINHO_BACKUP_CATALOGO), { recursive: true });
            await fs.copyFile(CAMINHO_CATALOGO, CAMINHO_BACKUP_CATALOGO);
            console.log(`🗂️ Backup do catálogo anterior salvo em: ${path.relative(process.cwd(), CAMINHO_BACKUP_CATALOGO)}`);
        }

        const listaFinal = APENAS_COM_ESTOQUE
            ? catalogoGerado.filter(p => p.estoque > 0)
            : catalogoGerado;

        const caminhoTemp = `${CAMINHO_CATALOGO}.tmp`;
        await fs.writeFile(caminhoTemp, JSON.stringify(listaFinal, null, 2), 'utf8');
        await fs.rename(caminhoTemp, CAMINHO_CATALOGO);
        console.log(`💾 Sucesso! ${listaFinal.length} produtos da Onda 1 gravados em dist/data/catalogo.json!`);
    } else {
        console.log('🛡️ Modo Simulação (dist/data/catalogo.json ainda não foi alterado).');
        console.log('👉 Para gravar os 547 SKUs (mantendo itens zerados ocultos/indisponíveis na vitrine):');
        console.log('   node importar-onda1-kits.mjs --gravar');
        console.log('👉 Ou para gravar SOMENTE os SKUs que têm estoque positivo hoje:');
        console.log('   node importar-onda1-kits.mjs --gravar --apenas-ativos');
    }
}

executarImportacaoOnda1().catch(erro => {
    console.error('❌ Erro ao importar Onda 1:', erro.message);
    process.exit(1);
});