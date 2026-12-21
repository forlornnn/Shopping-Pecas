import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const MODO_TESTE = process.argv.includes('--teste');
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS = path.resolve('./dist/images/produtos');
const CONCORRENCIA = 3;
const PAUSA_MS = 250;

const URL_PAGINA_TESTE =
  'https://www.universalautomotive.com.br/macaneta-int-de-abertura-da-porta-diant-tras-preto-dir-vw-up-apos-14_22828/p';

const HEADERS_JSON = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'pt-BR,pt;q=0.9'
};

const HEADERS_HTML = {
  ...HEADERS_JSON,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
};

const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const soDigitos = (v) => String(v || '').replace(/\D/g, '');

async function arquivoExiste(caminho) {
  try { await fs.access(caminho); return true; } catch { return false; }
}

function normalizarUrlImagem(url) {
  if (!url) return null;
  let limpa = String(url).trim();
  if (limpa.startsWith('//')) limpa = `https:${limpa}`;
  if (!/^https?:\/\//i.test(limpa)) return null;
  if (/sem-?imagem|no-?image|placeholder/i.test(limpa)) return null;
  return limpa;
}

function produtoBateComCodigo(prod, cod) {
  const codNorm = cod.replace(/^0+/, '');
  const linkText = String(prod.linkText || '').toLowerCase();

  // Confirma pelo padrão exato observado na URL da Universal (..._22828)
  if (linkText.endsWith(`_${cod}`) || linkText.endsWith(`-${cod}`)) return true;

  // Confirma pelos códigos de referência oficiais no objeto VTEX (ignora itemId interno)
  const refs = [
    prod.productReference,
    prod.productReferenceCode,
    ...(Array.isArray(prod.items)
      ? prod.items.flatMap(it =>
          Array.isArray(it.referenceId) ? it.referenceId.map(r => r?.Value) : []
        )
      : [])
  ];

  return refs.some(r => {
    const dig = soDigitos(r).replace(/^0+/, '');
    return dig && dig === codNorm;
  });
}

function extrairFotoDoProdutoVtex(prod) {
  if (!Array.isArray(prod?.items)) return null;
  for (const item of prod.items) {
    if (!Array.isArray(item?.images)) continue;
    for (const img of item.images) {
      const url = normalizarUrlImagem(img?.imageUrl);
      if (url) return url;
    }
  }
  return null;
}

async function fetchComRetry(url, headers) {
  let resp = await fetch(url, { headers, redirect: 'follow' });
  if (resp.status === 429) {
    await esperar(2000);
    resp = await fetch(url, { headers, redirect: 'follow' });
  }
  return resp;
}

async function consultarVtexCatalogo(cod) {
  const url = `https://www.universalautomotive.com.br/api/catalog_system/pub/products/search?ft=${encodeURIComponent(cod)}`;
  const resp = await fetchComRetry(url, HEADERS_JSON);
  if (!resp.ok) return { ok: false, status: resp.status, origem: 'VTEX Catalog API' };

  const lista = await resp.json().catch(() => null);
  if (!Array.isArray(lista)) return { ok: false, status: resp.status, origem: 'VTEX Catalog API (não JSON)' };

  const match = lista.find(p => produtoBateComCodigo(p, cod));
  const imageUrl = match ? extrairFotoDoProdutoVtex(match) : null;
  return { ok: Boolean(imageUrl), status: resp.status, imageUrl, origem: 'VTEX Catalog API', qtdResultados: lista.length };
}

async function consultarVtexIntelligentSearch(cod) {
  const url = `https://www.universalautomotive.com.br/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(cod)}`;
  const resp = await fetchComRetry(url, HEADERS_JSON);
  if (!resp.ok) return { ok: false, status: resp.status, origem: 'VTEX Intelligent Search' };

  const dados = await resp.json().catch(() => null);
  const lista = Array.isArray(dados?.products) ? dados.products : [];
  const match = lista.find(p => produtoBateComCodigo(p, cod));
  const imageUrl = match ? extrairFotoDoProdutoVtex(match) : null;
  return { ok: Boolean(imageUrl), status: resp.status, imageUrl, origem: 'VTEX Intelligent Search', qtdResultados: lista.length };
}

async function testarHtmlDireto(urlPagina) {
  const resp = await fetchComRetry(urlPagina, HEADERS_HTML);
  if (!resp.ok) return { ok: false, status: resp.status };
  const html = await resp.text();
  const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  const imgUrl = normalizarUrlImagem(ogMatch?.[1]);
  return { ok: Boolean(imgUrl), status: resp.status, imageUrl: imgUrl, temCloudflare: /cf-browser-verification|just a moment/i.test(html) };
}

async function buscarUrlFotoUniversal(cod) {
  const r1 = await consultarVtexCatalogo(cod).catch(() => ({ ok: false }));
  if (r1.ok) return r1;

  const r2 = await consultarVtexIntelligentSearch(cod).catch(() => ({ ok: false }));
  if (r2.ok) return r2;

  return { ok: false, status: r2.status || r1.status || 'ERR' };
}

async function baixarEConverterWebp(cod, imageUrl) {
  const resp = await fetchComRetry(imageUrl, {
    ...HEADERS_JSON,
    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
  });
  if (!resp.ok) return false;

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) return false;

  const buffer = Buffer.from(await resp.arrayBuffer());
  if (buffer.length < 1000) return false;

  const destino = path.join(PASTA_IMAGENS, `${cod}.webp`);
  await sharp(buffer)
    .rotate()
    .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 6 })
    .toFile(destino);

  return true;
}

async function executarTesteDiagnostico() {
  console.log('\n🔬 MODO TESTE — Conferindo acesso à Universal (SKU 22828)...\n');

  const r1 = await consultarVtexCatalogo('22828').catch(e => ({ ok: false, status: e.message }));
  console.log('1) VTEX Catalog API:        ', r1.ok ? `✅ OK (${r1.imageUrl})` : `❌ Falhou (HTTP ${r1.status}, itens: ${r1.qtdResultados ?? 0})`);

  const r2 = await consultarVtexIntelligentSearch('22828').catch(e => ({ ok: false, status: e.message }));
  console.log('2) VTEX Intelligent Search: ', r2.ok ? `✅ OK (${r2.imageUrl})` : `❌ Falhou (HTTP ${r2.status}, itens: ${r2.qtdResultados ?? 0})`);

  const r3 = await testarHtmlDireto(URL_PAGINA_TESTE).catch(e => ({ ok: false, status: e.message }));
  console.log('3) HTML Direto (og:image):  ', r3.ok ? `✅ OK (${r3.imageUrl})` : `❌ Falhou (HTTP ${r3.status}, Cloudflare: ${r3.temCloudflare ? 'SIM' : 'NÃO'})`);

  if (r1.ok || r2.ok) {
    console.log('\n🚀 API VTEX LIBERADA! Pode rodar sem --teste para baixar todas as pendentes automaticamente:');
    console.log('   node scripts/baixar-fotos-universal.mjs\n');
  } else {
    console.log('\n⚠️ As APIs VTEX não retornaram a imagem do 22828. Me mande esse log no chat para avaliarmos ou partir para o manual.\n');
  }
}

async function main() {
  if (MODO_TESTE) {
    await executarTesteDiagnostico();
    return;
  }

  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const pendentesMap = new Map();

  for (const item of catalogo) {
    if (!item.ativo || Number(item.estoque) <= 0) continue;
    const cod = soDigitos(String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0]);
    if (!cod || pendentesMap.has(cod)) continue;

    if (!(await arquivoExiste(path.join(PASTA_IMAGENS, `${cod}.webp`)))) {
      pendentesMap.set(cod, { Cod_APK: cod, SKU_Loja: item.sku, Titulo: String(item.titulo || '').slice(0, 50) });
    }
  }

  const pendentes = [...pendentesMap.values()];
  if (pendentes.length === 0) {
    console.log('✅ Todos os produtos ativos já possuem foto .webp!');
    return;
  }

  console.log(`\n🎯 Buscando ${pendentes.length} fotos pendentes na API VTEX da Universal...\n`);
  await fs.mkdir(PASTA_IMAGENS, { recursive: true });

  let baixadas = 0;
  const faltantes = [];
  let cursor = 0;

  async function worker() {
    while (cursor < pendentes.length) {
      const idx = cursor++;
      const item = pendentes[idx];
      const busca = await buscarUrlFotoUniversal(item.Cod_APK);

      if (busca.ok && busca.imageUrl) {
        const salvo = await baixarEConverterWebp(item.Cod_APK, busca.imageUrl);
        if (salvo) {
          baixadas++;
          console.log(`✅ [${idx + 1}/${pendentes.length}] ${item.Cod_APK}.webp (${busca.origem})`);
        } else {
          faltantes.push({ ...item, Motivo: 'Erro ao baixar/converter imagem' });
          console.log(`⚠️ [${idx + 1}/${pendentes.length}] ${item.Cod_APK} falhou no download da imagem`);
        }
      } else {
        faltantes.push({ ...item, Motivo: `Não localizada (HTTP ${busca.status})` });
        console.log(`⚪ [${idx + 1}/${pendentes.length}] ${item.Cod_APK} não encontrada na API`);
      }

      await esperar(PAUSA_MS);
    }
  }

  await Promise.all(Array.from({ length: CONCORRENCIA }, () => worker()));

  // Atualiza flag fotoLocalDisponivel no catalogo.json via escrita atômica
  let atualizadosJson = 0;
  for (const item of catalogo) {
    const cod = soDigitos(String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0]);
    if (!cod) continue;
    if ((await arquivoExiste(path.join(PASTA_IMAGENS, `${cod}.webp`))) && !item.fotoLocalDisponivel) {
      item.fotoLocalDisponivel = true;
      atualizadosJson++;
    }
  }

  if (atualizadosJson > 0) {
    const tmp = `${CAMINHO_CATALOGO}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(catalogo, null, 2), 'utf8');
    await fs.rename(tmp, CAMINHO_CATALOGO);
  }

  console.log('\n========================================================================');
  console.log(`✅ Fotos baixadas e convertidas para .webp: ${baixadas} / ${pendentes.length}`);
  console.log(`⚪ Restantes sem foto:                      ${faltantes.length}`);
  console.log(`💾 Registros atualizados no catalogo.json:  ${atualizadosJson}`);
  console.log('========================================================================');

  if (faltantes.length > 0) {
    console.log('\n📋 Pendentes para checagem manual:');
    console.table(faltantes);
  }
}

main().catch(err => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});