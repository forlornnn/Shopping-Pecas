// scripts/testar-api-wake.mjs
// Diagnóstico 100% SOMENTE LEITURA (GET) na API Pública da Wake Commerce
import fs from 'node:fs/promises';
import path from 'node:path';

const ENV_PATH = path.resolve('.env');
const SNAPSHOT_PATH = path.resolve('dados/snapshot_wake_get.json');
const CACHE_UNIVERSAL_CANDIDATES = [
  path.resolve('dados/_cache_saldos_universal.json'),
  path.resolve('dados/dados_cache_saldos_universal.json'),
  path.resolve('dados_cache_saldos_universal.json'),
];

const PRECO_MINIMO_TRAVA = 29.90;
const DELAY_MS = 650; // Ritmo folgado (~90 req/min máx, abaixo do teto de 120/min da Wake)

// SKUs reais da sua operação (amortecedor validado + campeões de giro da planilha)
const SKUS_PADRAO = ['78511', '13154', '31066', '40332', '41423', '96080'];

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
      if (Array.isArray(json)) {
        for (const item of json) {
          const cod = String(item.codprod ?? item.sku ?? '').trim();
          const disp = item.empresas?.[0]?.disponivel ?? item.disponivel ?? item.saldo;
          if (cod && disp !== undefined) mapa.set(cod, Number(disp));
        }
      } else if (json && typeof json === 'object') {
        const fonte = json.saldos || json.skus || json.itens || json;
        if (Array.isArray(fonte)) {
          for (const item of fonte) {
            const cod = String(item.codprod ?? item.sku ?? '').trim();
            const disp = item.empresas?.[0]?.disponivel ?? item.disponivel ?? item.saldo;
            if (cod && disp !== undefined) mapa.set(cod, Number(disp));
          }
        } else {
          for (const [k, v] of Object.entries(fonte)) {
            const disp = typeof v === 'object' ? (v.disponivel ?? v.saldo) : v;
            if (disp !== undefined) mapa.set(String(k), Number(disp));
          }
        }
      }
      if (mapa.size > 0) return { caminho, mapa };
    } catch {
      // tenta o próximo candidato
    }
  }
  return { caminho: null, mapa: new Map() };
}

async function wakeGet(baseUrl, authHeader, rota) {
  const url = `${baseUrl.replace(/\/+$/, '')}${rota}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
    },
  });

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
    retryAfter: resp.headers.get('retry-after'),
    dados,
  };
}

async function detectarAutenticacao(baseUrl, token) {
  // Testa Basic primeiro (padrão clássico api.fbits.net) e depois Bearer
  for (const prefixo of ['Basic', 'Bearer']) {
    const header = `${prefixo} ${token}`;
    const res = await wakeGet(baseUrl, header, '/centrosdistribuicao');
    if (res.ok) {
      return { prefixo, header, cds: res.dados };
    }
    if (res.status !== 401) {
      throw new Error(`HTTP ${res.status} em GET /centrosdistribuicao (${prefixo}): ${JSON.stringify(res.dados)}`);
    }
  }
  throw new Error('HTTP 401 tanto com Basic quanto com Bearer. Confira o WAKE_API_TOKEN e a permissão GET em CentrosDistribuicao.');
}

async function main() {
  await carregarEnv();

  const baseUrl = process.env.WAKE_API_URL || 'https://api.fbits.net';
  const token = process.env.WAKE_API_TOKEN;
  const cdAlvo = Number(process.env.WAKE_CD_ID || 25);

  if (!token || token.includes('COLE_AQUI')) {
    throw new Error('Preencha WAKE_API_TOKEN no arquivo .env antes de rodar.');
  }

  const skusArg = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const skus = skusArg.length > 0 ? skusArg : SKUS_PADRAO;

  console.log('🔌 Conectando em modo SOMENTE LEITURA (GET) na API Pública da Wake...');
  const { prefixo, header, cds } = await detectarAutenticacao(baseUrl, token);
  console.log(`✅ Autenticação validada! Prefixo aceito pela Wake: "${prefixo}"`);

  console.log('\n🏢 Centros de Distribuição retornados pela API:');
  console.table(
    (Array.isArray(cds) ? cds : []).map((cd) => ({
      id: cd.id,
      nome: cd.nome,
      cep: cd.cep,
      padrao: cd.padrao,
      split: cd.split,
      prazoAdicional: cd.prazoAdicional,
    }))
  );

  const universal = await carregarCacheUniversal();
  if (universal.caminho) {
    console.log(`📦 Cache local da Universal carregado (${universal.mapa.size} SKUs).`);
  }

  console.log(`\n🔎 Consultando ${skus.length} SKUs (GET produto + GET estoque por CD ${cdAlvo})...\n`);

  const resultados = [];
  for (const sku of skus) {
    const skuEnc = encodeURIComponent(sku);
    const rProd = await wakeGet(baseUrl, header, `/produtos/${skuEnc}?tipoIdentificador=Sku&camposAdicionais=Estoque`);
    await sleep(DELAY_MS);

    if (rProd.status === 429) {
      console.error(`🛑 Rate limit (429) atingido! Retry-After: ${rProd.retryAfter || 'n/d'}s. Abortando por segurança.`);
      process.exit(1);
    }

    if (!rProd.ok) {
      resultados.push({
        sku,
        status: `HTTP ${rProd.status}`,
        varianteId: '-',
        precoPor: '-',
        trava2990: '-',
        exibirSite: '-',
        wakeCdFisico: '-',
        wakeCdReserv: '-',
        universalSaldo: universal.mapa.has(sku) ? universal.mapa.get(sku) : '-',
        ultimaAtualizacao: '-',
      });
      continue;
    }

    const rEst = await wakeGet(baseUrl, header, `/produtos/${skuEnc}/estoque?tipoIdentificador=Sku`);
    await sleep(DELAY_MS);

    const p = rProd.dados || {};
    const listaCd =
      rEst.ok && Array.isArray(rEst.dados?.estoques)
        ? rEst.dados.estoques
        : Array.isArray(rEst.dados)
          ? rEst.dados
          : Array.isArray(p.estoque)
            ? p.estoque
            : [];

    const regCd = listaCd.find((e) => Number(e.centroDistribuicaoId ?? e.id) === cdAlvo);
    const precoPor = typeof p.precoPor === 'number' ? p.precoPor : null;
    const saldoUniversal = universal.mapa.has(sku) ? universal.mapa.get(sku) : null;

    resultados.push({
      sku,
      status: '200 OK',
      varianteId: p.produtoVarianteId ?? '-',
      precoPor: precoPor !== null ? `R$ ${precoPor.toFixed(2)}` : '-',
      trava2990: precoPor === null ? 'SEM PREÇO' : precoPor >= PRECO_MINIMO_TRAVA ? 'LIBERADO' : 'BLOQUEADO (<29,90)',
      exibirSite: p.exibirSite ?? '-',
      wakeCdFisico: regCd?.fisico ?? regCd?.estoqueFisico ?? p.estoqueFisico ?? '-',
      wakeCdReserv: regCd?.reservado ?? regCd?.estoqueReservado ?? '-',
      universalSaldo: saldoUniversal !== null ? saldoUniversal : '-',
      ultimaAtualizacao: p.dataAtualizacao ?? '-',
      _rawEstoque: rEst.ok ? rEst.dados : null,
    });
  }

  console.table(resultados.map(({ _rawEstoque, ...visivel }) => visivel));

  // Comparativo automático com a última execução (espião passivo de 24h)
  let anterior = null;
  try {
    anterior = JSON.parse(await fs.readFile(SNAPSHOT_PATH, 'utf8'));
  } catch {
    // primeira execução
  }

  if (anterior?.resultados) {
    console.log(`\n🕒 Comparando com snapshot anterior (${anterior.geradoEm}):`);
    let mudancas = 0;
    for (const atual of resultados) {
      const ant = anterior.resultados.find((x) => x.sku === atual.sku);
      if (!ant) continue;
      if (
        ant.wakeCdFisico !== atual.wakeCdFisico ||
        ant.wakeCdReserv !== atual.wakeCdReserv ||
        ant.ultimaAtualizacao !== atual.ultimaAtualizacao
      ) {
        mudancas++;
        console.log(
          `   ⚡ SKU ${atual.sku} mudou! Físico: ${ant.wakeCdFisico} -> ${atual.wakeCdFisico} | ` +
          `Reservado: ${ant.wakeCdReserv} -> ${atual.wakeCdReserv} | ` +
          `Atualizado em: ${ant.ultimaAtualizacao} -> ${atual.ultimaAtualizacao}`
        );
      }
    }
    if (mudancas === 0) {
      console.log('   Nenhuma alteração de estoque detectada na Wake desde a última leitura.');
    }
  }

  await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
  await fs.writeFile(
    SNAPSHOT_PATH,
    JSON.stringify({ geradoEm: new Date().toISOString(), prefixo, cdAlvo, resultados }, null, 2),
    'utf8'
  );
  console.log(`\n💾 Snapshot salvo em ${SNAPSHOT_PATH} (nenhum dado foi alterado na Wake).`);
}

main().catch((err) => {
  console.error('\n❌ Erro no diagnóstico:', err.message);
  process.exit(1);
});