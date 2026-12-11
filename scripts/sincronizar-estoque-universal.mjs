import fs from 'node:fs/promises';
import path from 'node:path';

const USAR_CACHE = process.argv.includes('--usar-cache');
const GRAVAR = process.argv.includes('--gravar');
const EXPORTAR_COMPLETO = process.argv.includes('--completo');

const ESTOQUE_MINIMO_SEGURANCA = 3;
// Quarentena definitiva (4 da Onda 1 + 2 da Onda 2 + 11 da Onda 3) — nunca reativar via API
const SKUS_BLOQUEADOS_AUDITORIA = new Set([
    '36828', '37173', '37854', '94083',
    '21016', '41057',
    '21634', '37042', '37060', '37314', '37797', '39274', '39275', '21673', '21681', '38140', '50506'
]);
const TAMANHO_PAGINA = 200;
const INTERVALO_REQ_MS = 1250; // ~48 req/min (folga abaixo do limite de 60 req/min)

const CAMINHO_ENV = path.resolve('./.env');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const CAMINHO_MANIFESTO_ONDA4 = path.resolve('./dados/onda4_manifesto.json');
const CANDIDATOS_CACHE = [
    './dados/_cache_saldos_universal.json',
    './dados/cache/_cache_saldos_universal.json',
    './_cache_saldos_universal.json'
];
const CAMINHO_ULTIMO_ENVIO = path.resolve('./dados/cache/_ultimo_estoque_enviado.json');
const CAMINHO_CSV_WAKE = path.resolve('./dados/export_wake/Atualizacao_Estoque_Universal.csv');

const aguardar = (ms) => new Promise(res => setTimeout(res, ms));

async function arquivoExiste(caminho) {
    try { await fs.access(caminho); return true; } catch { return false; }
}

async function localizarArquivo(candidatos) {
    for (const p of candidatos) {
        const abs = path.resolve(p);
        if (await arquivoExiste(abs)) return abs;
    }
    return null;
}

async function carregarEnv() {
    if (!(await arquivoExiste(CAMINHO_ENV))) {
        if (USAR_CACHE) return;
        throw new Error('Arquivo .env não encontrado na raiz do projeto.');
    }
    const bruto = await fs.readFile(CAMINHO_ENV, 'utf8');
    for (const linha of bruto.split(/\r?\n/)) {
        const limpa = linha.trim();
        if (!limpa || limpa.startsWith('#')) continue;
        const idx = limpa.indexOf('=');
        if (idx === -1) continue;
        const chave = limpa.slice(0, idx).trim();
        const valor = limpa.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (!process.env[chave]) process.env[chave] = valor;
    }
}

async function consultarApiUniversal(rota, baseUrl, token) {
    const url = `${baseUrl.replace(/\/+$/, '')}${rota}`;
    const resp = await fetch(url, {
        method: 'GET',
        headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '')}`
        }
    });

    if (resp.status === 429) {
        const esperaSeg = Number(resp.headers.get('Retry-After')) || 10;
        console.warn(`\n⏳ RateLimit (429). Pausando ${esperaSeg}s antes de retomar...`);
        await aguardar(esperaSeg * 1000);
        return consultarApiUniversal(rota, baseUrl, token);
    }

    if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new Error(`Erro HTTP ${resp.status} em ${rota}: ${body.slice(0, 180)}`);
    }

    return resp.json();
}

async function baixarSaldosAoVivo(baseUrl, token, filialAlvo) {
    console.log('🔌 Validando autenticação em GET /me...');
    await consultarApiUniversal('/me', baseUrl, token);

    const saldos = {};
    let pagina = 1;
    let totalPaginas = 1;

    while (pagina <= totalPaginas) {
        const json = await consultarApiUniversal(
            `/produtos?pagina=${pagina}&tamanhoPagina=${TAMANHO_PAGINA}`,
            baseUrl,
            token
        );

        const itens = Array.isArray(json?.data?.itens) ? json.data.itens : [];
        const pag = json?.data?.paginacao || {};
        if (pag.totalPaginas) totalPaginas = Number(pag.totalPaginas);

        for (const prod of itens) {
            const cod = String(prod.codprod ?? '').replace(/\D/g, '');
            if (!cod) continue;
            const empresas = Array.isArray(prod.empresas) ? prod.empresas : [];
            const emp = empresas.find(e => Number(e.empresa) === filialAlvo) || empresas[0];
            saldos[cod] = Number(emp?.disponivel ?? 0);
        }

        const pct = ((pagina / totalPaginas) * 100).toFixed(1);
        process.stdout.write(`\r🔄 API Universal: página ${pagina}/${totalPaginas} (${pct}%) — ${Object.keys(saldos).length} SKUs lidos...`);

        pagina++;
        if (pagina <= totalPaginas) await aguardar(INTERVALO_REQ_MS);
    }

    process.stdout.write('\n');
    return saldos;
}

function lerSaldo(saldosObj, cod) {
    if (!(cod in saldosObj)) return null;
    const val = saldosObj[cod];
    if (typeof val === 'number') return val;
    if (val && typeof val === 'object') return Number(val.disponivel ?? val.estoque ?? 0);
    return Number(val) || 0;
}

async function escritaAtomica(caminho, conteudo) {
    await fs.mkdir(path.dirname(caminho), { recursive: true });
    const tmp = `${caminho}.tmp`;
    await fs.writeFile(tmp, conteudo, 'utf8');
    await fs.rename(tmp, caminho);
}

async function main() {
    await carregarEnv();

    const baseUrl = process.env.UNIVERSAL_API_URL || '';
    const token = process.env.UNIVERSAL_API_TOKEN || '';
    const filialAlvo = Number(process.env.UNIVERSAL_FILIAL) || 1;

    const arqCacheExistente = await localizarArquivo(CANDIDATOS_CACHE);
    const caminhoCacheDestino = arqCacheExistente || path.resolve('./dados/_cache_saldos_universal.json');

    let saldos = {};
    let origemSaldo = '';

    if (USAR_CACHE) {
        if (!arqCacheExistente) {
            throw new Error('Flag --usar-cache informada, mas nenhum _cache_saldos_universal.json foi encontrado.');
        }
        const cacheJson = JSON.parse(await fs.readFile(arqCacheExistente, 'utf8'));
        saldos = cacheJson.saldos || cacheJson;
        origemSaldo = `Cache local (${path.relative(process.cwd(), arqCacheExistente)})`;
    } else {
        if (!baseUrl || !token) {
            throw new Error('Configure UNIVERSAL_API_URL e UNIVERSAL_API_TOKEN no arquivo .env.');
        }
        saldos = await baixarSaldosAoVivo(baseUrl, token, filialAlvo);
        origemSaldo = `API Universal AO VIVO (Filial ${filialAlvo})`;

        // Salva snapshot atualizado para reuso rápido
        const payloadCache = {
            atualizadoEm: new Date().toISOString(),
            filial: filialAlvo,
            totalSkus: Object.keys(saldos).length,
            saldos
        };
        await escritaAtomica(caminhoCacheDestino, JSON.stringify(payloadCache));
        console.log(`💾 Cache atualizado em: ${path.relative(process.cwd(), caminhoCacheDestino)}`);
    }

    // Carrega bases da loja (Ondas 1–3 no catalogo.json + Onda 4A no manifesto)
    const catalogoLocal = (await arquivoExiste(CAMINHO_CATALOGO))
        ? JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'))
        : [];
    const manifestoOnda4 = (await arquivoExiste(CAMINHO_MANIFESTO_ONDA4))
        ? JSON.parse(await fs.readFile(CAMINHO_MANIFESTO_ONDA4, 'utf8'))
        : [];

    const ultimoEnvio = (await arquivoExiste(CAMINHO_ULTIMO_ENVIO))
        ? JSON.parse(await fs.readFile(CAMINHO_ULTIMO_ENVIO, 'utf8'))
        : {};

    const stats = {
        ondas123Total: catalogoLocal.length,
        ondas123AtivosAgora: 0,
        ondas123Alterados: 0,
        ondas123Zeraram: 0,
        ondas123Voltaram: 0,
        onda4Total: manifestoOnda4.length,
        onda4AtivosAgora: 0,
        onda4Alterados: 0,
        onda4Zeraram: 0,
        onda4Voltaram: 0
    };

    const mapaNovoEstado = {};
    const linhasCsv = ['SKU;Estoque'];
    const amostraMudancas = [];

    // 1. Processa Ondas 1–3 (com divisão de kits)
    for (const item of catalogoLocal) {
        const codBase = String(item.codprodBase || item.sku || '')
            .replace(/^K/i, '')
            .split('-')[0]
            .replace(/\D/g, '');
        if (SKUS_BLOQUEADOS_AUDITORIA.has(codBase) || item.bloqueadoAuditoria) {
            if (GRAVAR) {
                item.estoque = 0;
                item.ativo = false;
            }
            continue;
        }
        const qtdKit = Math.max(1, Number(item.qtdNoKit) || 1);
        const saldoBruto = lerSaldo(saldos, codBase);
        const saldoSeguro = (saldoBruto === null || saldoBruto < ESTOQUE_MINIMO_SEGURANCA) ? 0 : saldoBruto;
        const novoEstoque = Math.floor(saldoSeguro / qtdKit);

        const estoqueAnterior = Number(item.estoque) || 0;
        const ultimoEnviado = item.sku in ultimoEnvio ? Number(ultimoEnvio[item.sku]) : estoqueAnterior;
        const mudou = novoEstoque !== ultimoEnviado;

        if (novoEstoque > 0) stats.ondas123AtivosAgora++;
        if (mudou) {
            stats.ondas123Alterados++;
            if (ultimoEnviado > 0 && novoEstoque === 0) stats.ondas123Zeraram++;
            if (ultimoEnviado === 0 && novoEstoque > 0) stats.ondas123Voltaram++;
            if (amostraMudancas.length < 15) {
                amostraMudancas.push({
                    Origem: `Onda ${item.onda || 1}`,
                    SKU: item.sku,
                    QtdKit: qtdKit,
                    Antes: ultimoEnviado,
                    Depois: novoEstoque,
                    SaldoGalpao: saldoBruto ?? 'N/D'
                });
            }
        }

        mapaNovoEstado[item.sku] = novoEstoque;
        if (EXPORTAR_COMPLETO || mudou) {
            linhasCsv.push(`${item.sku};${novoEstoque}`);
        }

        if (GRAVAR) {
            item.estoqueUnitarioApi = saldoBruto ?? 0;
            item.estoque = novoEstoque;
            item.ativo = novoEstoque > 0;
        }
    }

    // 2. Processa Onda 4A (unitários do manifesto)
    for (const item of manifestoOnda4) {
        const codBase = String(item.codprodBase || item.sku || '').replace(/\D/g, '');
        const saldoBruto = lerSaldo(saldos, codBase);
        const novoEstoque = (saldoBruto === null || saldoBruto < ESTOQUE_MINIMO_SEGURANCA) ? 0 : saldoBruto;

        const estoqueAnterior = Number(item.estoque) || 0;
        const ultimoEnviado = item.sku in ultimoEnvio ? Number(ultimoEnvio[item.sku]) : estoqueAnterior;
        const mudou = novoEstoque !== ultimoEnviado;

        if (novoEstoque > 0) stats.onda4AtivosAgora++;
        if (mudou) {
            stats.onda4Alterados++;
            if (ultimoEnviado > 0 && novoEstoque === 0) stats.onda4Zeraram++;
            if (ultimoEnviado === 0 && novoEstoque > 0) stats.onda4Voltaram++;
            if (amostraMudancas.length < 15) {
                amostraMudancas.push({
                    Origem: 'Onda 4A',
                    SKU: item.sku,
                    QtdKit: 1,
                    Antes: ultimoEnviado,
                    Depois: novoEstoque,
                    SaldoGalpao: saldoBruto ?? 'N/D'
                });
            }
        }

        mapaNovoEstado[item.sku] = novoEstoque;
        if (EXPORTAR_COMPLETO || mudou) {
            linhasCsv.push(`${item.sku};${novoEstoque}`);
        }

        if (GRAVAR) {
            item.estoque = novoEstoque;
        }
    }

    const totalAlterados = stats.ondas123Alterados + stats.onda4Alterados;
    const totalAtivosLoja = stats.ondas123AtivosAgora + stats.onda4AtivosAgora;

    console.log('\n========================================================================');
    console.log(`⚡ SINCRONIZAÇÃO DE ESTOQUE UNIVERSAL — ${origemSaldo}`);
    console.log('------------------------------------------------------------------------');
    console.log(`📦 Ondas 1–3 (catalogo.json):  ${stats.ondas123AtivosAgora}/${stats.ondas123Total} ativos | Alterados: ${stats.ondas123Alterados} (Zeraram: ${stats.ondas123Zeraram} | Voltaram: ${stats.ondas123Voltaram})`);
    console.log(`📦 Onda 4A (manifesto):        ${stats.onda4AtivosAgora}/${stats.onda4Total} ativos | Alterados: ${stats.onda4Alterados} (Zeraram: ${stats.onda4Zeraram} | Voltaram: ${stats.onda4Voltaram})`);
    console.log('------------------------------------------------------------------------');
    console.log(`🏪 TOTAL ATIVO NA LOJA AGORA:  ${totalAtivosLoja} SKUs`);
    console.log(`🔄 SKUs com mudança de saldo:  ${totalAlterados} (Diff real para atualizar na Wake)`);
    console.log('========================================================================');

    if (amostraMudancas.length > 0) {
        console.log('\n📋 AMOSTRA DE MUDANÇAS DE ESTOQUE DETECTADAS:');
        console.table(amostraMudancas);
    }

    if (!GRAVAR) {
        console.log('\n🛡️ Modo Simulação (nenhum JSON ou CSV foi gravado).');
        console.log('👉 Para sincronizar AO VIVO com a Universal, atualizar o catalogo.json e gerar o CSV da Wake:');
        console.log('   node scripts/sincronizar-estoque-universal.mjs --gravar\n');
        return;
    }

    await escritaAtomica(CAMINHO_CATALOGO, JSON.stringify(catalogoLocal, null, 2));
    if (manifestoOnda4.length > 0) {
        await escritaAtomica(CAMINHO_MANIFESTO_ONDA4, JSON.stringify(manifestoOnda4, null, 2));
    }
    await escritaAtomica(CAMINHO_ULTIMO_ENVIO, JSON.stringify(mapaNovoEstado, null, 2));
    await escritaAtomica(CAMINHO_CSV_WAKE, linhasCsv.join('\n') + '\n');

    console.log(`\n✅ dist/data/catalogo.json e manifesto Onda 4 atualizados atomicamente.`);
    console.log(`📄 CSV de atualização Wake (${linhasCsv.length - 1} SKUs): ${path.relative(process.cwd(), CAMINHO_CSV_WAKE)}\n`);
}

main().catch(err => {
    console.error('\n❌ Erro na sincronização Universal:', err.message);
    process.exit(1);
});