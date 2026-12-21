// scripts/piloto-put-wake.mjs
// Fase 2: Piloto de escrita (PUT /produtos/estoques) travado em 4 SKUs OCULTOS (Exibir = 0)
import fs from 'node:fs/promises';
import path from 'node:path';

const ENV_PATH = path.resolve('.env');
const LOG_DIR = path.resolve('dados/logs');
const CACHE_UNIVERSAL_CANDIDATES = [
    path.resolve('dados/_cache_saldos_universal.json'),
    path.resolve('dados/dados_cache_saldos_universal.json'),
    path.resolve('dados_cache_saldos_universal.json'),
];

const SKUS_PILOTO = [

    "K20368-2",
    "K10288-2",
    "70108",
    "30543"
];

const MODO_EXECUTAR = process.argv.includes('--executar');
const MODO_TESTE_DELTA = process.argv.includes('--teste-delta');
const DELAY_MS = 700; // ~85 req/min máx (teto oficial Wake: 120 req/min por grupo)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function carregarCacheUniversal() {
    for (const caminho of CACHE_UNIVERSAL_CANDIDATES) {
        try {
            const json = JSON.parse(await fs.readFile(caminho, 'utf8'));
            const mapa = new Map();
            const lista = Array.isArray(json)
                ? json
                : json?.saldos || json?.skus || json?.itens || json;

            if (Array.isArray(lista)) {
                for (const item of lista) {
                    const cod = String(item.codprod ?? item.sku ?? '').trim();
                    const disp = item.empresas?.[0]?.disponivel ?? item.disponivel ?? item.saldo;
                    if (cod && disp !== undefined) mapa.set(cod, Number(disp));
                }
            } else if (lista && typeof lista === 'object') {
                for (const [k, v] of Object.entries(lista)) {
                    const disp = typeof v === 'object' ? (v.disponivel ?? v.saldo) : v;
                    if (disp !== undefined) mapa.set(String(k).trim(), Number(disp));
                }
            }
            if (mapa.size > 0) return { caminho, mapa };
        } catch {
            // tenta o próximo candidato
        }
    }
    throw new Error('Cache local da Universal não encontrado em dados/_cache_saldos_universal.json');
}

function decomporSku(sku) {
    const m = String(sku).trim().match(/^K(\d+)-(\d+)$/i);
    if (m) return { codprodBase: m[1], qtdKit: Math.max(1, parseInt(m[2], 10)), tipo: 'kit' };
    return { codprodBase: String(sku).trim(), qtdKit: 1, tipo: 'unitario' };
}

function calcularSaldoAlvo(sku, mapaUniversal) {
    const { codprodBase, qtdKit, tipo } = decomporSku(sku);
    if (!mapaUniversal.has(codprodBase)) {
        return { codprodBase, qtdKit, tipo, saldoBruto: null, saldoAlvo: null };
    }
    const saldoBruto = Number(mapaUniversal.get(codprodBase));
    const saldoComBuffer = saldoBruto < 3 ? 0 : saldoBruto;
    const saldoAlvo = Math.floor(saldoComBuffer / qtdKit);
    return { codprodBase, qtdKit, tipo, saldoBruto, saldoAlvo };
}

function extrairEstoqueCd(produto, estResp, cdAlvo) {
    const lista =
        (Array.isArray(estResp?.estoques) && estResp.estoques) ||
        (Array.isArray(estResp) && estResp) ||
        (Array.isArray(produto?.listProdutoVarianteCentroDistribuicaoEstoque) &&
            produto.listProdutoVarianteCentroDistribuicaoEstoque) ||
        (Array.isArray(produto?.estoque) && produto.estoque) ||
        [];

    const reg = lista.find((e) => Number(e.centroDistribuicaoId ?? e.id) === cdAlvo);
    return {
        fisico: reg?.estoqueFisico ?? reg?.fisico ?? produto?.estoqueFisico ?? null,
        reservado: reg?.estoqueReservado ?? reg?.reservado ?? null,
    };
}

async function wakeRequest(baseUrl, token, metodo, rota, body = null) {
    const url = `${baseUrl.replace(/\/+$/, '')}${rota}`;
    const headers = {
        Authorization: `Basic ${token}`,
        Accept: 'application/json',
    };
    if (body !== null) headers['Content-Type'] = 'application/json';

    const resp = await fetch(url, {
        method: metodo,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
    });

    const texto = await resp.text();
    let dados = null;
    try {
        dados = texto ? JSON.parse(texto) : null;
    } catch {
        dados = texto;
    }

    if (resp.status === 429) {
        const retry = resp.headers.get('retry-after') || 'n/d';
        throw new Error(`HTTP 429 (Rate Limit) em ${metodo} ${rota}. Retry-After: ${retry}s. Abortando por segurança.`);
    }

    return { ok: resp.ok, status: resp.status, dados };
}

async function main() {
    if (SKUS_PILOTO.length === 0 || SKUS_PILOTO.length > 4) {
        throw new Error('Preencha de 1 a 4 SKUs ocultos em SKUS_PILOTO antes de rodar.');
    }

    await carregarEnv();
    const baseUrl = process.env.WAKE_API_URL || 'https://api.fbits.net';
    const token = process.env.WAKE_API_TOKEN;
    const cdAlvo = Number(process.env.WAKE_CD_ID || 25);

    if (!token || token.includes('COLE_AQUI')) {
        throw new Error('WAKE_API_TOKEN ausente ou inválido no .env.');
    }

    const { caminho, mapa } = await carregarCacheUniversal();
    console.log(`📦 Cache Universal carregado (${mapa.size} SKUs) de: ${caminho}`);
    console.log(`🛡️ Modo atual: ${MODO_EXECUTAR ? 'ESCRITA REAL (PUT)' : 'SIMULAÇÃO (nenhum PUT será enviado)'}\n`);

    const antes = new Map();
    const payload = [];

    for (const sku of SKUS_PILOTO) {
        const skuEnc = encodeURIComponent(sku);
        const rProd = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}?tipoIdentificador=Sku&camposAdicionais=Estoque`);
        await sleep(DELAY_MS);
        if (!rProd.ok) {
            throw new Error(`Falha no GET prévio do SKU ${sku}: HTTP ${rProd.status} -> ${JSON.stringify(rProd.dados)}`);
        }

        const rEst = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}/estoque?tipoIdentificador=Sku`);
        await sleep(DELAY_MS);

        const p = rProd.dados || {};
        const est = extrairEstoqueCd(p, rEst.ok ? rEst.dados : null, cdAlvo);

        // Trava de segurança: nunca escrever em produto visível em produção durante o piloto
        if (p.exibirSite === true) {
            throw new Error(`ABORTADO: SKU ${sku} está com exibirSite=true (visível na loja)! Piloto aceita apenas SKUs ocultos.`);
        }

        const calc = calcularSaldoAlvo(sku, mapa);
        if (calc.saldoAlvo === null) {
            throw new Error(`ABORTADO: código base ${calc.codprodBase} (SKU ${sku}) não encontrado no cache da Universal.`);
        }

        antes.set(sku, {
            sku,
            varianteId: p.produtoVarianteId,
            nome: p.nome,
            precoPor: p.precoPor,
            exibirSite: p.exibirSite,
            fisicoAntes: est.fisico,
            reservAntes: est.reservado,
            ...calc,
        });

        if (MODO_TESTE_DELTA && sku === 'K20368-2') {
            calc.saldoAlvo = Math.max(0, calc.saldoAlvo - 1);
        }

        // REGRA DE OURO: envia APENAS estoqueFisico + centroDistribuicaoId + produtoVarianteId
        payload.push({
            identificador: String(sku),
            listaEstoque: [
                {
                    estoqueFisico: calc.saldoAlvo,
                    centroDistribuicaoId: cdAlvo,
                    produtoVarianteId: p.produtoVarianteId,
                },
            ],
        });
    }

    console.log('📋 Prévia dos dados (ANTES do PUT):');
    console.table([...antes.values()].map(({ nome, ...r }) => r));

    console.log('\n📤 Payload exato para PUT /produtos/estoques?tipoIdentificador=Sku:');
    console.log(JSON.stringify(payload, null, 2));

    if (!MODO_EXECUTAR) {
        console.log('\n✅ Simulação concluída com sucesso. Confira a tabela e o payload acima.');
        console.log('👉 Para aplicar o PUT nos SKUs ocultos, rode: node scripts/piloto-put-wake.mjs --executar');
        return;
    }

    console.log('\n🚀 Enviando PUT em lote para a Wake...');
    const rPut = await wakeRequest(baseUrl, token, 'PUT', '/produtos/estoques?tipoIdentificador=Sku', payload);
    if (!rPut.ok) {
        throw new Error(`Erro no PUT: HTTP ${rPut.status} -> ${JSON.stringify(rPut.dados)}`);
    }
    console.log(`✅ PUT aceito pela Wake (HTTP ${rPut.status})! Resposta:`, JSON.stringify(rPut.dados));

    await sleep(1500);
    console.log('\n🔎 Conferindo via GET se APENAS o estoqueFisico mudou...');
    const auditoria = [];

    for (const sku of SKUS_PILOTO) {
        const skuEnc = encodeURIComponent(sku);
        const rProd = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}?tipoIdentificador=Sku&camposAdicionais=Estoque`);
        await sleep(DELAY_MS);
        const rEst = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}/estoque?tipoIdentificador=Sku`);
        await sleep(DELAY_MS);

        const a = antes.get(sku);
        const p = rProd.dados || {};
        const estDepois = extrairEstoqueCd(p, rEst.ok ? rEst.dados : null, cdAlvo);

        auditoria.push({
            sku,
            fisicoAntes: a.fisicoAntes,
            fisicoEnviado: a.saldoAlvo,
            fisicoDepois: estDepois.fisico,
            reservAntes: a.reservAntes,
            reservDepois: estDepois.reservado,
            precoIntacto: a.precoPor === p.precoPor,
            nomeIntacto: a.nome === p.nome,
            ocultoIntacto: a.exibirSite === p.exibirSite,
        });
    }

    console.table(auditoria);

    await fs.mkdir(LOG_DIR, { recursive: true });
    const logFile = path.join(LOG_DIR, `piloto_wake_put_${Date.now()}.json`);
    await fs.writeFile(
        logFile,
        JSON.stringify({ executadoEm: new Date().toISOString(), cdAlvo, payload, putStatus: rPut.status, putResp: rPut.dados, auditoria }, null, 2),
        'utf8'
    );
    console.log(`\n💾 Log de auditoria salvo em ${logFile}`);
}

main().catch((err) => {
    console.error('\n❌ Erro no piloto:', err.message);
    process.exit(1);
});