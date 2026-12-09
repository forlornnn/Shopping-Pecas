import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';
import sharp from 'sharp';

const PASTA_PLANILHAS = path.resolve('./planilhas');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_SAIDA_WEBP = path.resolve('./dist/images/produtos');

const DOMINIO_LOJA = 'https://www.shoppingpecas.com.br';
const PAUSA_ENTRE_REQUISICOES_MS = 350; // ~2,8 req/seg (educado para não sobrecarregar o servidor)

const aguardar = (ms) => new Promise(res => setTimeout(res, ms));

async function arquivoExiste(caminho) {
  try {
    await fs.access(caminho);
    return true;
  } catch {
    return false;
  }
}

function gerarSlugWake(nomeProduto, produtoId) {
  const slug = String(nomeProduto || 'produto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug}-${produtoId}`;
}

// ----------------------------------------------------------------------------
// 1. Localiza e indexa automaticamente a planilha exportada da Wake (SKU -> ProdutoId)
// ----------------------------------------------------------------------------
async function carregarMapaWake() {
  const arquivos = (await fs.readdir(PASTA_PLANILHAS))
    .filter(f => /\.(xlsx|xls|csv)$/i.test(f) && !f.startsWith('~$'));

  for (const nomeArq of arquivos) {
    const caminho = path.join(PASTA_PLANILHAS, nomeArq);
    const wb = XLSX.readFile(caminho);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const linhas = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (linhas.length === 0) continue;
    const cols = Object.keys(linhas[0]);

    // Identifica a planilha da Wake pelas colunas ProdutoId, SKU e Nome
    if (cols.includes('ProdutoId') && cols.includes('SKU') && cols.includes('Nome')) {
      console.log(`📑 Planilha Wake detectada: "${nomeArq}" (${linhas.length} variantes lidas)`);

      // Mapa: codApkBase -> lista de candidatos { produtoId, skuOriginal, nome, exactMatch }
      const mapa = new Map();

      for (const row of linhas) {
        const produtoId = String(row.ProdutoId || '').replace(/\.0$/, '').trim();
        const skuBruto = String(row.SKU || '').trim();
        const nome = String(row.Nome || '').trim();
        if (!produtoId || !skuBruto) continue;

        const baseApk = skuBruto.split('.')[0].replace(/\D/g, '');
        if (!baseApk) continue;

        if (!mapa.has(baseApk)) mapa.set(baseApk, []);
        mapa.get(baseApk).push({
          produtoId,
          skuOriginal: skuBruto,
          nome,
          exactMatch: skuBruto === baseApk
        });
      }

      // Ordena para testar primeiro o SKU principal (sem .1, .2)
      for (const lista of mapa.values()) {
        lista.sort((a, b) => Number(b.exactMatch) - Number(a.exactMatch));
      }

      return mapa;
    }
  }

  throw new Error('Nenhuma planilha da Wake (com colunas ProdutoId, SKU, Nome) encontrada em ./planilhas/');
}

// ----------------------------------------------------------------------------
// 2. Extrai a URL da imagem real a partir do HTML da página do produto ou busca
// ----------------------------------------------------------------------------
function extrairUrlImagemDoHtml(html) {
  // 1ª tentativa: meta tag og:image (padrão da Wake Commerce)
  const matchOg =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);

  const candidatos = [];
  if (matchOg && matchOg[1]) candidatos.push(matchOg[1]);

  // 2ª tentativa: tags <img> apontando para o diretório de produtos da Wake (/img/p/)
  const regexImgCdn = /<img[^>]+(?:src|data-src)=["'](https?:\/\/[^"']*\/img\/p\/[^"']+)["']/gi;
  let m;
  while ((m = regexImgCdn.exec(html)) !== null) {
    candidatos.push(m[1]);
  }

  for (const urlRaw of candidatos) {
    const urlLimpa = urlRaw.replace(/&amp;/g, '&').trim();
    if (!urlLimpa.startsWith('http')) continue;
    if (/(sem-foto|no-image|placeholder|logo|favicon|sprite)/i.test(urlLimpa)) continue;
    return urlLimpa;
  }

  return null;
}

async function descobrirUrlFotoNaLoja(candidatosWake, codApk) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml'
  };

  // Testa até os 2 primeiros registros do SKU na planilha Wake
  for (const cand of candidatosWake.slice(0, 2)) {
    const urlProduto = `${DOMINIO_LOJA}/${gerarSlugWake(cand.nome, cand.produtoId)}`;
    try {
      const resp = await fetch(urlProduto, { headers, redirect: 'follow' });
      if (resp.ok) {
        const html = await resp.text();
        const imgUrl = extrairUrlImagemDoHtml(html);
        if (imgUrl) return imgUrl;
      }
    } catch {
      // Segue para fallback
    }
  }

  // Fallback: busca direta pelo código APK na vitrine
  try {
    const urlBusca = `${DOMINIO_LOJA}/busca?busca=${encodeURIComponent(codApk)}`;
    const respBusca = await fetch(urlBusca, { headers, redirect: 'follow' });
    if (respBusca.ok) {
      const htmlBusca = await respBusca.text();
      return extrairUrlImagemDoHtml(htmlBusca);
    }
  } catch {
    // Sem foto encontrada
  }

  return null;
}

// ----------------------------------------------------------------------------
// 3. Execução Principal: Baixa, converte para .webp via sharp e atualiza catálogo
// ----------------------------------------------------------------------------
async function executarPipelineFotosOnda1() {
  await fs.mkdir(PASTA_SAIDA_WEBP, { recursive: true });

  const mapaWake = await carregarMapaWake();
  console.log(`🔑 Índice Wake montado: ${mapaWake.size} SKUs base mapeados.\n`);

  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const ativosOnda1 = catalogo.filter(item => Number(item.estoque) > 0);

  console.log(`🎯 Alvo da Onda 1: ${ativosOnda1.length} produtos ativos com estoque > 0.\n`);

  const stats = {
    jaExistiamLocal: 0,
    baixadasConvertidas: 0,
    semFotoNaWake: 0,
    naoEncontradasNoExcelWake: 0,
    falhaDownload: 0
  };

  const listaSemFoto = [];

  for (let i = 0; i < ativosOnda1.length; i++) {
    const prod = ativosOnda1[i];
    const codApk = String(prod.codprodBase || '').trim();
    const caminhoWebp = path.join(PASTA_SAIDA_WEBP, `${codApk}.webp`);

    // Idempotência: se a foto já foi baixada antes, pula na hora
    if (await arquivoExiste(caminhoWebp)) {
      prod.fotoLocalDisponivel = true;
      stats.jaExistiamLocal++;
      continue;
    }

    const candidatosWake = mapaWake.get(codApk);
    if (!candidatosWake || candidatosWake.length === 0) {
      stats.naoEncontradasNoExcelWake++;
      listaSemFoto.push({ Cod_APK: codApk, SKU_Loja: prod.sku, Motivo: 'Ausente no Excel Wake', Titulo: prod.titulo.slice(0, 45) });
      continue;
    }

    await aguardar(PAUSA_ENTRE_REQUISICOES_MS);
    const urlImagem = await descobrirUrlFotoNaLoja(candidatosWake, codApk);

    if (!urlImagem) {
      stats.semFotoNaWake++;
      listaSemFoto.push({ Cod_APK: codApk, SKU_Loja: prod.sku, Motivo: 'Produto sem foto na Wake', Titulo: prod.titulo.slice(0, 45) });
    } else {
      try {
        const imgResp = await fetch(urlImagem);
        if (!imgResp.ok) throw new Error(`HTTP ${imgResp.status}`);
        const bufferOriginal = Buffer.from(await imgResp.arrayBuffer());

        await sharp(bufferOriginal)
          .rotate()
          .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, effort: 5 })
          .toFile(caminhoWebp);

        prod.fotoLocalDisponivel = true;
        stats.baixadasConvertidas++;
      } catch {
        stats.falhaDownload++;
        listaSemFoto.push({ Cod_APK: codApk, SKU_Loja: prod.sku, Motivo: 'Erro ao baixar imagem CDN', Titulo: prod.titulo.slice(0, 45) });
      }
    }

    if ((i + 1) % 15 === 0 || i === ativosOnda1.length - 1) {
      const pct = (((i + 1) / ativosOnda1.length) * 100).toFixed(0);
      process.stdout.write(
        `\r🖼️ Progresso: ${i + 1}/${ativosOnda1.length} (${pct}%) | ✅ Baixadas: ${stats.baixadasConvertidas} | ⚪ Sem foto Wake: ${stats.semFotoNaWake}`
      );
    }
  }

  // Salva o catalogo.json atualizado via escrita atômica
  const tempCatalogo = `${CAMINHO_CATALOGO}.tmp`;
  await fs.writeFile(tempCatalogo, JSON.stringify(catalogo, null, 2), 'utf8');
  await fs.rename(tempCatalogo, CAMINHO_CATALOGO);

  console.log('\n\n========================================================================');
  console.log(`✅ Fotos baixadas e convertidas para .webp agora: ${stats.baixadasConvertidas}`);
  console.log(`⚡ Fotos que já estavam na pasta local:           ${stats.jaExistiamLocal}`);
  console.log(`⚪ Produtos cadastrados SEM foto na Wake:         ${stats.semFotoNaWake}`);
  console.log(`🔎 SKUs não encontrados no Excel da Wake:         ${stats.naoEncontradasNoExcelWake}`);
  console.log(`⚠️ Falhas temporárias de rede no download:        ${stats.falhaDownload}`);
  console.log('========================================================================\n');

  if (listaSemFoto.length > 0) {
    console.log('📋 AMOSTRA DOS PRODUTOS QUE FICARAM SEM FOTO (primeiros 20):');
    console.table(listaSemFoto.slice(0, 20));
  }
}

executarPipelineFotosOnda1().catch(err => {
  console.error('\n❌ Erro no pipeline de fotos:', err.message);
  process.exit(1);
});