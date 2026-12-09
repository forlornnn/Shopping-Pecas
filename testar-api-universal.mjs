import fs from 'node:fs/promises';
import path from 'node:path';

const CAMINHO_ENV = path.resolve('./.env');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const GRAVAR_NO_CATALOGO = process.argv.includes('--gravar');
const ESTOQUE_MINIMO_SEGURANCA = 3;

async function carregarVariaveisEnv() {
  try {
    const bruto = await fs.readFile(CAMINHO_ENV, 'utf8');
    bruto.split(/\r?\n/).forEach(linha => {
      const limpa = linha.trim();
      if (!limpa || limpa.startsWith('#')) return;
      const idxIgual = limpa.indexOf('=');
      if (idxIgual === -1) return;
      const chave = limpa.slice(0, idxIgual).trim();
      const valor = limpa.slice(idxIgual + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[chave]) process.env[chave] = valor;
    });
  } catch {
    console.error('❌ Arquivo .env não encontrado na raiz do projeto.');
    process.exit(1);
  }
}

const aguardar = (ms) => new Promise(res => setTimeout(res, ms));

function extrairQtdDoKit(item) {
  if (Number(item.qtdNoKit) > 0) return Number(item.qtdNoKit);
  if (item.tipoVenda !== 'kit') return 1;
  const texto = `${item.badge || ''} ${item.titulo || ''}`;
  const match = texto.match(/\b(?:KIT|MALETA|PACOTE|CAIXA|CONJ\.?)\s*(?:COM\s*)?(\d{1,3})\b/i)
    || texto.match(/\b(\d{1,3})\s*(?:PEÇAS|PECAS|UNID|UNIDADES|GRAMPOS|PRESILHAS)\b/i);
  if (match) return Math.max(1, parseInt(match[1], 10));
  if (/\bPAR\b/i.test(texto)) return 2;
  return 1;
}

async function consultarApi(rota, baseUrl, token) {
  const urlFinal = `${baseUrl.replace(/\/+$/, '')}${rota}`;
  const resp = await fetch(urlFinal, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token.replace(/^Bearer\s+/i, '')}`
    }
  });

  if (resp.status === 429) {
    const esperaSeg = Number(resp.headers.get('Retry-After')) || 5;
    console.warn(`⏳ RateLimit atingido (429). Aguardando ${esperaSeg}s...`);
    await aguardar(esperaSeg * 1000);
    return consultarApi(rota, baseUrl, token);
  }

  const texto = await resp.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* resposta não-JSON */ }

  return { ok: resp.ok, status: resp.status, dados: json, textoBruto: texto };
}

async function executarTesteHomologacao() {
  await carregarVariaveisEnv();

  const baseUrl = process.env.UNIVERSAL_API_URL;
  const token = process.env.UNIVERSAL_API_TOKEN;
  const filialAlvo = Number(process.env.UNIVERSAL_FILIAL) || 1;

  if (!baseUrl || !token || baseUrl.includes('COLOQUE_AQUI')) {
    console.error('❌ Configure UNIVERSAL_API_URL e UNIVERSAL_API_TOKEN no arquivo .env antes de rodar.');
    process.exit(1);
  }

  console.log('🔌 [1/3] Testando autenticação em GET /me...');
  const testeMe = await consultarApi('/me', baseUrl, token);
  if (!testeMe.ok) {
    console.error(`❌ Falha em GET /me (HTTP ${testeMe.status}):`, testeMe.dados || testeMe.textoBruto);
    process.exit(1);
  }
  console.log('✅ Token autenticado com sucesso! Retorno de /me:', JSON.stringify(testeMe.dados?.data || testeMe.dados));

  console.log('\n🔎 [2/3] Inspecionando estrutura completa da rota individual GET /produtos/78511...');
  const testeUnitario = await consultarApi('/produtos/78511', baseUrl, token);
  if (testeUnitario.ok && testeUnitario.dados) {
    const objProduto = testeUnitario.dados?.data?.item || testeUnitario.dados?.data || testeUnitario.dados;
    console.log('📋 Campos entregues pela API na consulta individual:', Object.keys(objProduto));
  } else {
    console.warn(`⚠️ Consulta /produtos/78511 retornou HTTP ${testeUnitario.status}`);
  }

  console.log('\n📦 [3/3] Cruzando SKUs do dist/data/catalogo.json com o estoque real da Universal...');
  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const relatorio = [];

  for (const item of catalogo) {
    const codLimpo = String(item.sku || '').replace(/APK[-\s]*/gi, '').replace(/\D/g, '').trim();
    const qtdKit = extrairQtdDoKit(item);

    if (!codLimpo) {
      relatorio.push({ SKU: item.sku, Tipo: item.tipoVenda, StatusAPI: 'SKU não numérico', SaldoBruto: '-', KitsVitrine: item.estoque });
      continue;
    }

    const consulta = await consultarApi(`/produtos/${codLimpo}`, baseUrl, token);
    // Folga de 1.1s entre chamadas individuais para respeitar 60 req/min com folga total
    await aguardar(1100);

    if (!consulta.ok) {
      relatorio.push({
        SKU: codLimpo,
        Tipo: `${item.tipoVenda} (${qtdKit}x)`,
        StatusAPI: `HTTP ${consulta.status}`,
        SaldoBruto: '-',
        KitsVitrine: 'Não encontrado na API'
      });
      continue;
    }

    const prodApi = consulta.dados?.data?.item || consulta.dados?.data || consulta.dados;
    const empresas = Array.isArray(prodApi?.empresas) ? prodApi.empresas : [];
    const emp = empresas.find(e => Number(e.empresa) === filialAlvo) || empresas[0];
    const saldoBruto = Number(emp?.disponivel ?? 0);
    const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
    const estoqueFinalVitrine = Math.floor(saldoSeguro / qtdKit);

    if (GRAVAR_NO_CATALOGO) {
      item.estoqueUnitarioApi = saldoBruto;
      item.qtdNoKit = qtdKit;
      item.estoque = estoqueFinalVitrine;
    }

    relatorio.push({
      SKU: codLimpo,
      Tipo: `${item.tipoVenda} (${qtdKit}x)`,
      StatusAPI: 'OK',
      SaldoBruto: saldoBruto,
      KitsVitrine: estoqueFinalVitrine,
      PrecoLojaProtegido: item.precoAtual
    });
  }

  console.table(relatorio);

  if (GRAVAR_NO_CATALOGO) {
    await fs.writeFile(CAMINHO_CATALOGO, JSON.stringify(catalogo, null, 2), 'utf8');
    console.log('\n💾 Estoque real gravado em dist/data/catalogo.json (títulos, fotos e preços mantidos 100% intactos)!');
  } else {
    console.log('\n🛡️ Modo Simulação (nenhum arquivo foi alterado).');
    console.log('👉 Se quiser gravar esses saldos reais no catalogo.json para ver na tela do site, rode:');
    console.log('   node testar-api-universal.mjs --gravar');
  }
}

executarTesteHomologacao().catch(err => {
  console.error('❌ Erro inesperado no teste da API:', err);
  process.exit(1);
});