// scripts/enviar-estoque-wake.mjs
// Fase 3: Motor blindado de envio de estoque para a Wake (PUT /produtos/estoques em lotes de 50)
import fs from 'node:fs/promises';
import path from 'node:path';

const ENV_PATH = path.resolve('.env');
const LOG_DIR = path.resolve('dados/logs');
const ULTIMO_ENVIO_PATH = path.resolve('dados/cache/_ultimo_estoque_wake.json');
const QUARENTENA_PATH = path.resolve('dados/quarentena_skus.json');
const PROTECAO_KGF_PATH = path.resolve('dados/protecao_kgf_skus.json');
const CACHE_UNIVERSAL_CANDIDATES = [
  path.resolve('dados/_cache_saldos_universal.json'),
  path.resolve('dados/cache/_cache_saldos_universal.json'),
  path.resolve('dados_cache_saldos_universal.json'),
];

const PRECO_MINIMO_TRAVA = 29.90;
const ESTOQUE_MINIMO_SEGURANCA = 3; // Universal < 3 -> 0
const MAX_LOTE_PUT = 50;            // Limite oficial Wake
const MAX_CACHE_HORAS = 24;         // Aborta se cache da Universal estiver velho
const DELAY_MS = 1050;              // ~57 req/min (teto oficial Wake: 120/min por grupo)

const SKUS_PILOTO = ['K20368-2', 'K10288-2', '70108', '30543'];

const args = process.argv.slice(2);
const MODO_EXECUTAR = args.includes('--executar');
const MODO_PILOTO = args.includes('--piloto');
const FORCAR_ENVIO = args.includes('--forcar');
const IGNORAR_IDADE_CACHE = args.includes('--ignorar-idade-cache');
const argSkus = args.find((a) => a.startsWith('--skus='));
const argArquivo = args.find((a) => a.startsWith('--arquivo-lote='));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let consecutivos429 = 0;

async function lerJsonOpcional(caminho, fallback) {
  try {
    return JSON.parse(await fs.readFile(caminho, 'utf8'));
  } catch {
    return fallback;
  }
}

async function escritaAtomica(caminho, conteudo) {
  await fs.mkdir(path.dirname(caminho), { recursive: true });
  const tmp = `${caminho}.tmp`;
  await fs.writeFile(tmp, conteudo, 'utf8');
  await fs.rename(tmp, caminho);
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

async function carregarCacheUniversal() {
  for (const caminho of CACHE_UNIVERSAL_CANDIDATES) {
    try {
      const stat = await fs.stat(caminho);
      const json = JSON.parse(await fs.readFile(caminho, 'utf8'));
      const atualizadoEm = json.atualizadoEm ? new Date(json.atualizadoEm).getTime() : stat.mtimeMs;
      const idadeHoras = (Date.now() - atualizadoEm) / (1000 * 60 * 60);

      const fonte = json?.saldos || json?.skus || json?.itens || json;
      const mapa = new Map();
      if (Array.isArray(fonte)) {
        for (const item of fonte) {
          const cod = String(item.codprod ?? item.sku ?? '').trim();
          const disp = item.empresas?.[0]?.disponivel ?? item.disponivel ?? item.saldo;
          if (cod && disp !== undefined) mapa.set(cod, Number(disp));
        }
      } else if (fonte && typeof fonte === 'object') {
        for (const [k, v] of Object.entries(fonte)) {
          const disp = typeof v === 'object' ? (v.disponivel ?? v.saldo ?? v.estoque) : v;
          if (disp !== undefined) mapa.set(String(k).trim(), Number(disp));
        }
      }
      if (mapa.size > 0) return { caminho, mapa, idadeHoras, atualizadoEm: new Date(atualizadoEm).toISOString() };
    } catch {
      // tenta próximo candidato
    }
  }
  throw new Error('Cache da Universal não encontrado em dados/_cache_saldos_universal.json.');
}

async function carregarListaAlvo() {
  if (MODO_PILOTO) return [...SKUS_PILOTO];

  if (argSkus) {
    return [...new Set(argSkus.slice('--skus='.length).split(',').map((s) => s.trim()).filter(Boolean))];
  }

  if (argArquivo) {
    const caminho = path.resolve(argArquivo.slice('--arquivo-lote='.length).trim());
    const conteudo = await fs.readFile(caminho, 'utf8');
    if (caminho.endsWith('.json')) {
      const json = JSON.parse(conteudo);
      const arr = Array.isArray(json) ? json : json.skus || [];
      return [...new Set(arr.map((x) => String(typeof x === 'object' ? x.sku : x).trim()).filter(Boolean))];
    }
    return [...new Set(conteudo.split(/[\r\n,;]+/).map((s) => s.trim()).filter((s) => s && !/^sku$/i.test(s)))];
  }

  throw new Error(
    'Informe a origem dos SKUs para segurança: --piloto, --skus=78511,31066 ou --arquivo-lote=dados/lote.json'
  );
}

function carregarSetSeguranca(dado) {
  const arr = Array.isArray(dado) ? dado : Array.isArray(dado?.skus) ? dado.skus : [];
  return new Set(arr.map((x) => String(typeof x === 'object' ? x.sku : x).trim().toUpperCase()).filter(Boolean));
}

function decomporSku(sku) {
  const limpo = String(sku).trim();
  const m = limpo.match(/^K(\d+)-(\d+)$/i);
  if (m) return { codprodBase: m[1], qtdKit: Math.max(1, parseInt(m[2], 10)), tipo: 'kit' };
  return { codprodBase: limpo, qtdKit: 1, tipo: 'unitario' };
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
    reservado: reg?.estoqueReservado ?? reg?.reservado ?? 0,
    encontradoNoCd: Boolean(reg),
  };
}

async function wakeRequest(baseUrl, token, metodo, rota, body = null, jaRetentou = false) {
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

  if (resp.status === 429) {
    consecutivos429++;
    if (consecutivos429 >= 2 || jaRetentou) {
      throw new Error(`FAIL-FAST: HTTP 429 repetido (${consecutivos429}x) em ${metodo} ${rota}. Abortando antes do bloqueio de 1h.`);
    }
    const retrySeg = Math.max(5, Number(resp.headers.get('retry-after')) || 15);
    console.warn(`\n⏳ HTTP 429 recebido em ${rota}. Pausando ${retrySeg}s antes de 1 tentativa...`);
    await sleep(retrySeg * 1000);
    return wakeRequest(baseUrl, token, metodo, rota, body, true);
  }

  consecutivos429 = 0;

  const texto = await resp.text();
  let dados = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = texto;
  }

  return { ok: resp.ok, status: resp.status, dados };
}

async function main() {
  const skusAlvo = await carregarListaAlvo();
  if (skusAlvo.length === 0) throw new Error('A lista de SKUs alvo está vazia.');

  await carregarEnv();
  const baseUrl = process.env.WAKE_API_URL || 'https://api.fbits.net';
  const token = process.env.WAKE_API_TOKEN;
  const cdAlvo = Number(process.env.WAKE_CD_ID || 25);

  if (!token || token.includes('COLE_AQUI')) {
    throw new Error('WAKE_API_TOKEN ausente ou inválido no .env.');
  }

  const universal = await carregarCacheUniversal();
  if (universal.idadeHoras > MAX_CACHE_HORAS && !IGNORAR_IDADE_CACHE) {
    throw new Error(
      `Cache da Universal desatualizado (${universal.idadeHoras.toFixed(1)}h, gerado em ${universal.atualizadoEm}). ` +
      `Rode antes "node scripts/sincronizar-estoque-universal.mjs --gravar" (ou use --ignorar-idade-cache apenas em simulação).`
    );
  }

  const quarentenaSet = carregarSetSeguranca(await lerJsonOpcional(QUARENTENA_PATH, []));
  const protecaoKgfSet = carregarSetSeguranca(await lerJsonOpcional(PROTECAO_KGF_PATH, []));
  const ultimoEnvio = await lerJsonOpcional(ULTIMO_ENVIO_PATH, {});

  console.log(`📦 Universal: ${universal.mapa.size} SKUs (idade: ${universal.idadeHoras.toFixed(1)}h)`);
  console.log(`🔒 Quarentena: ${quarentenaSet.size} | Proteção KGF: ${protecaoKgfSet.size} | CD alvo: ${cdAlvo}`);
  console.log(`🎯 SKUs solicitados: ${skusAlvo.length} | Modo: ${MODO_EXECUTAR ? 'ESCRITA REAL (PUT)' : 'SIMULAÇÃO (Dry-Run)'}\n`);

  const avaliacao = [];
  const elegiveisPut = [];

  for (let i = 0; i < skusAlvo.length; i++) {
    const sku = skusAlvo[i];
    const { codprodBase, qtdKit, tipo } = decomporSku(sku);

    // Trava 1: Quarentena
    if (quarentenaSet.has(sku.toUpperCase()) || quarentenaSet.has(codprodBase.toUpperCase())) {
      avaliacao.push({ sku, acao: 'BLOQUEADO_QUARENTENA', detalhe: 'Listagem de quarentena' });
      continue;
    }

    // Trava 2: Proteção estoque físico KGF
    if (protecaoKgfSet.has(sku.toUpperCase()) || protecaoKgfSet.has(codprodBase.toUpperCase())) {
      avaliacao.push({ sku, acao: 'PROTEGIDO_KGF', detalhe: 'Mantido manual (estoque físico KGF)' });
      continue;
    }

    // Trava 3: Presença na Universal
    if (!universal.mapa.has(codprodBase)) {
      avaliacao.push({ sku, acao: 'AUSENTE_UNIVERSAL', detalhe: `codprod ${codprodBase} ausente no cache` });
      continue;
    }

    const saldoBruto = Number(universal.mapa.get(codprodBase));
    const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
    const saldoAlvo = Math.floor(saldoSeguro / qtdKit);

    // Consulta produto na Wake (1 chamada GET com estoque adicional; fallback se necessário)
    const skuEnc = encodeURIComponent(sku);
    const rProd = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}?tipoIdentificador=Sku&camposAdicionais=Estoque`);
    await sleep(DELAY_MS);

    if (!rProd.ok) {
      avaliacao.push({ sku, acao: `ERRO_GET_${rProd.status}`, detalhe: rProd.status === 404 ? 'SKU não existe na Wake' : JSON.stringify(rProd.dados).slice(0, 80) });
      continue;
    }

    const p = rProd.dados || {};
    let est = extrairEstoqueCd(p, null, cdAlvo);
    if (!est.encontradoNoCd) {
      const rEst = await wakeRequest(baseUrl, token, 'GET', `/produtos/${skuEnc}/estoque?tipoIdentificador=Sku`);
      await sleep(DELAY_MS);
      if (rEst.ok) est = extrairEstoqueCd(p, rEst.dados, cdAlvo);
    }

    // Trava 4: Piso de preço R$ 29,90 (protege contra R$ 2,07)
    const precoPor = typeof p.precoPor === 'number' ? p.precoPor : null;
    if (precoPor === null || precoPor < PRECO_MINIMO_TRAVA) {
      avaliacao.push({ sku, acao: 'BLOQUEADO_PRECO', precoPor: precoPor ?? 'N/D', saldoAlvo, detalhe: `< R$ ${PRECO_MINIMO_TRAVA.toFixed(2)}` });
      continue;
    }

    // Diff inteligente
    const precisaAtualizar =
      FORCAR_ENVIO ||
      est.fisico !== saldoAlvo ||
      (sku in ultimoEnvio && Number(ultimoEnvio[sku]) !== saldoAlvo);

    const avisoReserva = saldoAlvo < Number(est.reservado || 0) ? 'SALDO<RESERVADO' : '-';

    if (!precisaAtualizar) {
      avaliacao.push({
        sku,
        tipo,
        precoPor: `R$ ${precoPor.toFixed(2)}`,
        fisicoAtual: est.fisico,
        reserv: est.reservado,
        saldoAlvo,
        aviso: avisoReserva,
        acao: 'SEM_MUDANCA',
      });
      continue;
    }

    avaliacao.push({
      sku,
      tipo,
      precoPor: `R$ ${precoPor.toFixed(2)}`,
      fisicoAtual: est.fisico,
      reserv: est.reservado,
      saldoAlvo,
      aviso: avisoReserva,
      acao: 'ENVIAR_PUT',
    });

    // REGRA DE OURO: nunca envia estoqueReservado, prazoEntrega nem campos de pré-venda
    elegiveisPut.push({
      identificador: String(sku),
      listaEstoque: [
        {
          estoqueFisico: saldoAlvo,
          centroDistribuicaoId: cdAlvo,
          produtoVarianteId: p.produtoVarianteId,
        },
      ],
    });
  }

  console.table(avaliacao);
  console.log(`\n📊 Resumo: ${elegiveisPut.length} SKU(s) prontos para PUT | ${avaliacao.length - elegiveisPut.length} pulado(s)/bloqueado(s).`);

  if (!MODO_EXECUTAR) {
    console.log('🛡️ Simulação concluída (nenhum PUT foi enviado).');
    console.log('👉 Quando revisar a tabela, acrescente --executar ao mesmo comando.\n');
    return;
  }

  if (elegiveisPut.length === 0) {
    console.log('✅ Nenhum SKU precisou ser atualizado na Wake.\n');
    return;
  }

  const resultadosLotes = [];
  let totalOk = 0;
  let totalFalhas = 0;

  for (let i = 0; i < elegiveisPut.length; i += MAX_LOTE_PUT) {
    const lote = elegiveisPut.slice(i, i + MAX_LOTE_PUT);
    const numLote = Math.floor(i / MAX_LOTE_PUT) + 1;
    console.log(`\n🚀 Enviando lote ${numLote} (${lote.length} SKUs)...`);

    const rPut = await wakeRequest(baseUrl, token, 'PUT', '/produtos/estoques?tipoIdentificador=Sku', lote);
    resultadosLotes.push({ lote: numLote, status: rPut.status, resposta: rPut.dados });

    if (!rPut.ok) {
      throw new Error(`Falha no PUT do lote ${numLote}: HTTP ${rPut.status} -> ${JSON.stringify(rPut.dados).slice(0, 300)}`);
    }

    const atualizados = Array.isArray(rPut.dados?.produtosAtualizados) ? rPut.dados.produtosAtualizados : [];
    const naoAtualizados = Array.isArray(rPut.dados?.produtosNaoAtualizados) ? rPut.dados.produtosNaoAtualizados : [];

    for (const item of atualizados) {
      if (item.resultado === true && item.sku) {
        const enviado = lote.find((x) => x.identificador === item.sku);
        if (enviado) ultimoEnvio[item.sku] = enviado.listaEstoque[0].estoqueFisico;
        totalOk++;
      }
    }
    totalFalhas += naoAtualizados.length;
    if (naoAtualizados.length > 0) {
      console.warn('⚠️ Itens não atualizados pela Wake:', JSON.stringify(naoAtualizados));
    }

    if (i + MAX_LOTE_PUT < elegiveisPut.length) await sleep(DELAY_MS);
  }

  await escritaAtomica(ULTIMO_ENVIO_PATH, JSON.stringify(ultimoEnvio, null, 2));
  await fs.mkdir(LOG_DIR, { recursive: true });
  const logFile = path.join(LOG_DIR, `sync_wake_${Date.now()}.json`);
  await fs.writeFile(
    logFile,
    JSON.stringify({ executadoEm: new Date().toISOString(), cdAlvo, totalOk, totalFalhas, avaliacao, resultadosLotes }, null, 2),
    'utf8'
  );

  console.log(`\n✅ Concluído! Atualizados: ${totalOk} | Não atualizados: ${totalFalhas}`);
  console.log(`💾 Log salvo em: ${logFile}\n`);
}

main().catch((err) => {
  console.error('\n❌ Erro no envio Wake:', err.message);
  process.exit(1);
});