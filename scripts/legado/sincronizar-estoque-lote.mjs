import fs from 'node:fs/promises';
import path from 'node:path';

const CAMINHO_ENV = path.resolve('./.env');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const CAMINHO_SNAPSHOT_API = path.resolve('./_cache_saldos_universal.json');

// Flags de linha de comando:
// --gravar      -> Atualiza o estoque real no dist/data/catalogo.json de forma atômica
// --usar-cache  -> Usa o último snapshot baixado (ótimo para testar planilhas novas em 1 segundo sem rebater na API)
const MODO_GRAVAR = process.argv.includes('--gravar');
const USAR_CACHE_LOCAL = process.argv.includes('--usar-cache');

const TAMANHO_PAGINA = 200;
const INTERVALO_ENTRE_PAGINAS_MS = 1250; // ~48 req/min (margem segura abaixo de 60 req/min)
const ESTOQUE_MINIMO_SEGURANCA = 3;

const aguardar = (ms) => new Promise(res => setTimeout(res, ms));

// ----------------------------------------------------------------------------
// 1. Leitura segura do .env (sem dependências externas)
// ----------------------------------------------------------------------------
async function carregarEnv() {
  const bruto = await fs.readFile(CAMINHO_ENV, 'utf8');
  bruto.split(/\r?\n/).forEach(linha => {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith('#')) return;
    const idx = limpa.indexOf('=');
    if (idx === -1) return;
    const chave = limpa.slice(0, idx).trim();
    const valor = limpa.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[chave]) process.env[chave] = valor;
  });
}

// ----------------------------------------------------------------------------
// 2. Cliente HTTP com resiliência (Retry automático em caso de RateLimit 429)
// ----------------------------------------------------------------------------
async function buscarPaginaProdutos(pagina, baseUrl, token, tentativa = 1) {
  const url = `${baseUrl.replace(/\/+$/, '')}/produtos?pagina=${pagina}&tamanhoPagina=${TAMANHO_PAGINA}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token.replace(/^Bearer\s+/i, '')}`
    }
  });

  if (resp.status === 429 && tentativa <= 3) {
    const espera = Number(resp.headers.get('Retry-After')) || 5;
    console.warn(`\n⏳ Limite de requisições (429) na pág. ${pagina}. Pausando ${espera}s...`);
    await aguardar(espera * 1000);
    return buscarPaginaProdutos(pagina, baseUrl, token, tentativa + 1);
  }

  if (!resp.ok) {
    const erroTexto = await resp.text();
    throw new Error(`Falha HTTP ${resp.status} na página ${pagina}: ${erroTexto.slice(0, 180)}`);
  }

  return resp.json();
}

// ----------------------------------------------------------------------------
// 3. Extração em Lote -> Constrói Tabela Hash (codprod -> saldo disponivel)
// ----------------------------------------------------------------------------
async function obterMapaDeSaldosUniversal(baseUrl, token, filialAlvo) {
  if (USAR_CACHE_LOCAL) {
    try {
      const cacheBruto = JSON.parse(await fs.readFile(CAMINHO_SNAPSHOT_API, 'utf8'));
      console.log(`⚡ Usando cache local (${Object.keys(cacheBruto.saldos).length} SKUs de ${cacheBruto.geradoEm})`);
      return new Map(Object.entries(cacheBruto.saldos).map(([k, v]) => [String(k), Number(v)]));
    } catch {
      console.warn('⚠️ Cache local não encontrado. Buscando direto na API da Universal...');
    }
  }

  console.log('📡 Baixando página 1 para mapear o tamanho total do catálogo Universal...');
  const primeira = await buscarPaginaProdutos(1, baseUrl, token);
  const paginacao = primeira?.data?.paginacao || {};
  const totalPaginas = Number(paginacao.totalPaginas) || 1;
  const totalItens = Number(paginacao.totalItens) || 0;

  console.log(`📊 Catálogo Universal: ${totalItens} itens em ${totalPaginas} páginas de ${TAMANHO_PAGINA}.`);
  console.log(`⏱️ Tempo estimado com trava anti-bloqueio: ~${Math.ceil((totalPaginas * INTERVALO_ENTRE_PAGINAS_MS) / 60000)} min.\n`);

  const mapaSaldos = new Map();

  const registrarItensNoMapa = (listaItens) => {
    if (!Array.isArray(listaItens)) return;
    for (const prod of listaItens) {
      const cod = String(prod.codprod ?? '').trim();
      if (!cod) continue;
      const empresas = Array.isArray(prod.empresas) ? prod.empresas : [];
      const emp = empresas.find(e => Number(e.empresa) === filialAlvo) || empresas[0];
      const disponivel = Math.max(0, Number(emp?.disponivel ?? 0));
      mapaSaldos.set(cod, disponivel);
    }
  };

  registrarItensNoMapa(primeira?.data?.itens);

  for (let pag = 2; pag <= totalPaginas; pag++) {
    await aguardar(INTERVALO_ENTRE_PAGINAS_MS);
    const dadosPagina = await buscarPaginaProdutos(pag, baseUrl, token);
    registrarItensNoMapa(dadosPagina?.data?.itens);

    if (pag % 10 === 0 || pag === totalPaginas) {
      const pct = ((pag / totalPaginas) * 100).toFixed(0);
      process.stdout.write(`\r🔄 Progresso: página ${pag}/${totalPaginas} (${pct}%) — ${mapaSaldos.size} SKUs indexados...`);
    }
  }
  console.log('\n✅ Índice completo de estoque montado na memória!\n');

  // Salva snapshot local para consultas instantâneas durante a montagem das Ondas de Kits
  await fs.writeFile(
    CAMINHO_SNAPSHOT_API,
    JSON.stringify({
      geradoEm: new Date().toISOString(),
      filial: filialAlvo,
      totalSkus: mapaSaldos.size,
      saldos: Object.fromEntries(mapaSaldos)
    }),
    'utf8'
  );

  return mapaSaldos;
}

// ----------------------------------------------------------------------------
// 4. Regra de Negócio: Cálculo de Estoque Unitário, Kit Multiplicador e Kit Composto
// ----------------------------------------------------------------------------
function calcularEstoqueProduto(item, mapaSaldos) {
  // Suporte futuro para Produto Composto explícito:
  // Ex: item.componentes = [{ codprod: "78511", qtd: 1 }, { codprod: "78512", qtd: 1 }]
  if (Array.isArray(item.componentes) && item.componentes.length > 0) {
    let menorKitsPossiveis = Infinity;

    for (const comp of item.componentes) {
      const cod = String(comp.codprod || '').replace(/\D/g, '');
      const qtdNecessaria = Math.max(1, Number(comp.qtd) || 1);
      if (!mapaSaldos.has(cod)) return { encontrado: false, saldoBruto: 0, estoqueFinal: 0, regra: 'composto-404' };

      const bruto = mapaSaldos.get(cod);
      const seguro = bruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : bruto;
      const kitsDesseComponente = Math.floor(seguro / qtdNecessaria);
      menorKitsPossiveis = Math.min(menorKitsPossiveis, kitsDesseComponente);
    }

    return {
      encontrado: true,
      saldoBruto: 'composto',
      estoqueFinal: Number.isFinite(menorKitsPossiveis) ? menorKitsPossiveis : 0,
      regra: `composto (${item.componentes.length} SKUs)`
    };
  }

  // Caso padrão: Unitário ou Kit Multiplicador de 1 mesmo SKU (ex: K94140-20 ou APK-78511)
  const codLimpo = String(item.codprodBase || item.sku || '')
    .replace(/^K/i, '')
    .replace(/APK[-\s]*/gi, '')
    .split('-')[0]
    .replace(/\D/g, '')
    .trim();

  if (!codLimpo) {
    return { encontrado: false, saldoBruto: '-', estoqueFinal: 0, regra: 'sku-invalido' };
  }

  const qtdKit = Number(item.qtdNoKit) > 0 ? Number(item.qtdNoKit) : 1;

  if (!mapaSaldos.has(codLimpo)) {
    return { encontrado: false, saldoBruto: 0, estoqueFinal: 0, regra: 'ausente-na-api' };
  }

  const saldoBruto = mapaSaldos.get(codLimpo);
  const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
  const estoqueFinal = Math.floor(saldoSeguro / qtdKit);

  return {
    encontrado: true,
    codprodUsado: codLimpo,
    saldoBruto,
    estoqueFinal,
    regra: `${item.tipoVenda || 'unitario'} (${qtdKit}x)`
  };
}

// ----------------------------------------------------------------------------
// 5. Escrita Atômica (Nunca corrompe o catalogo.json se faltar luz no meio)
// ----------------------------------------------------------------------------
async function salvarJsonAtomico(caminhoDestino, dados) {
  const caminhoTemp = `${caminhoDestino}.tmp`;
  await fs.writeFile(caminhoTemp, JSON.stringify(dados, null, 2), 'utf8');
  await fs.rename(caminhoTemp, caminhoDestino);
}

async function executarPipeline() {
  await carregarEnv();
  const baseUrl = process.env.UNIVERSAL_API_URL;
  const token = process.env.UNIVERSAL_API_TOKEN;
  const filial = Number(process.env.UNIVERSAL_FILIAL) || 1;

  const mapaSaldos = await obterMapaDeSaldosUniversal(baseUrl, token, filial);
  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));

  const resumo = [];
  let disponiveis = 0;
  let pausadosSemSaldo = 0;

  const timestampAgora = new Date().toISOString();

  for (const item of catalogo) {
    const resultado = calcularEstoqueProduto(item, mapaSaldos);

    if (resultado.estoqueFinal > 0) disponiveis++;
    else pausadosSemSaldo++;

    if (MODO_GRAVAR && resultado.regra !== 'sku-invalido') {
      item.estoque = resultado.estoqueFinal;
      item.ultimaSincronizacaoApi = timestampAgora;
    }

    resumo.push({
      SKU_Loja: item.sku,
      Regra: resultado.regra,
      SaldoUniversal: resultado.saldoBruto,
      EstoqueVitrine: resultado.estoqueFinal,
      PrecoBlindado: item.precoAtual
    });
  }

  console.table(resumo);
  console.log(`\n📈 Resumo da Vitrine: ${disponiveis} disponíveis para venda | ${pausadosSemSaldo} pausados por saldo insuficiente.`);

  if (MODO_GRAVAR) {
    await salvarJsonAtomico(CAMINHO_CATALOGO, catalogo);
    console.log('💾 dist/data/catalogo.json atualizado via escrita atômica!');
  } else {
    console.log('🛡️ Simulação concluída. Para gravar no catálogo oficial, adicione --gravar.');
    console.log('💡 Dica: nas próximas execuções hoje, use "node sincronizar-estoque-lote.mjs --usar-cache" para cruzar planilhas em 1 segundo!');
  }
}

executarPipeline().catch(erro => {
  console.error('\n❌ Pipeline abortado com segurança (catálogo anterior preservado):', erro.message);
  process.exit(1);
});