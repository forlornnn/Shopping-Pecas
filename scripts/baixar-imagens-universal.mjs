import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS = path.resolve('./dist/images/produtos');
const CONCORRENCIA = 4;

const HEADERS_HTTP = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
};

function lerParametro(nome) {
  const prefixo = `--${nome}=`;
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith(prefixo)) return arg.slice(prefixo.length).trim();
    if (arg === `--${nome}` && process.argv[i + 1]) return process.argv[i + 1].trim();
  }
  return '';
}

async function arquivoExiste(caminho) {
  try { await fs.access(caminho); return true; } catch { return false; }
}

function montarTemplateDaUrl(urlExemplo, codigosConhecidos, codExplicito) {
  const urlObj = new URL(urlExemplo);
  const pathOriginal = urlObj.pathname;

  // 1. Tenta localizar o código informado explicitamente ou algum código do catálogo dentro do caminho da URL
  let codigoAlvo = codExplicito ? codExplicito.replace(/\D/g, '') : '';
  let matchEncontrado = null;

  if (codigoAlvo) {
    const rx = new RegExp(`(?<!\\d)(0*${codigoAlvo})(?!\\d)`);
    const m = pathOriginal.match(rx);
    if (m) matchEncontrado = m[1];
  } else {
    for (const cod of codigosConhecidos) {
      const rx = new RegExp(`(?<!\\d)(0*${cod})(?!\\d)`);
      const m = pathOriginal.match(rx);
      if (m) {
        codigoAlvo = cod;
        matchEncontrado = m[1];
        break;
      }
    }
  }

  // 2. Fallback: usa o último bloco de 4 a 7 dígitos no nome do arquivo
  if (!matchEncontrado) {
    const nomeArq = path.basename(pathOriginal);
    const blocos = [...nomeArq.matchAll(/(\d{4,7})/g)].map(m => m[1]);
    if (blocos.length > 0) {
      matchEncontrado = blocos[blocos.length - 1];
      codigoAlvo = matchEncontrado.replace(/^0+/, '');
    }
  }

  if (!matchEncontrado) {
    throw new Error(
      'Não encontrei o código numérico da peça dentro dessa URL. ' +
      'Isso indica que o site usa hash/ID aleatório na URL da foto (nesse caso, informe --cod=22828 ou me mande a URL aqui para adaptarmos o script).'
    );
  }

  const temZeroEsquerda = matchEncontrado.startsWith('0');
  const larguraPad = temZeroEsquerda ? matchEncontrado.length : 0;
  const rxSubstituicao = new RegExp(`(?<!\\d)${matchEncontrado}(?!\\d)`, 'g');
  const templateUrl = urlExemplo.replace(rxSubstituicao, '{COD}');

  return { templateUrl, larguraPad, codigoDetectado: matchEncontrado };
}

function gerarVariacoesUrl(templateUrl, cod, larguraPad) {
  const codFormatado = larguraPad > 0 ? cod.padStart(larguraPad, '0') : cod;
  const baseUrl = templateUrl.replaceAll('{COD}', codFormatado);
  const urls = [baseUrl];

  // Se falhar com a extensão original, tenta variações comuns (.jpg/.png/.webp)
  const matchExt = baseUrl.match(/\.(jpe?g|png|webp)(\?.*)?$/i);
  if (matchExt) {
    const extAtual = matchExt[1];
    const query = matchExt[2] || '';
    const semExt = baseUrl.slice(0, baseUrl.length - matchExt[0].length);
    for (const ext of ['jpg', 'JPG', 'png', 'PNG', 'jpeg', 'webp']) {
      if (ext !== extAtual) urls.push(`${semExt}.${ext}${query}`);
    }
  }
  return urls;
}

async function baixarEConverter(cod, templateUrl, larguraPad) {
  const tentativas = gerarVariacoesUrl(templateUrl, cod, larguraPad);

  for (const url of tentativas) {
    try {
      const resp = await fetch(url, { headers: HEADERS_HTTP, redirect: 'follow' });
      if (!resp.ok) continue;

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) continue;

      const buffer = Buffer.from(await resp.arrayBuffer());
      if (buffer.length < 1000) continue;

      const destinoWebp = path.join(PASTA_IMAGENS, `${cod}.webp`);
      await sharp(buffer)
        .rotate()
        .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 6 })
        .toFile(destinoWebp);

      return { ok: true, urlUsada: url, bytes: buffer.length };
    } catch {
      // Tenta próxima variação de extensão
    }
  }
  return { ok: false };
}

async function main() {
  const urlExemplo = lerParametro('exemplo');
  const codExplicito = lerParametro('cod');

  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const codigosConhecidos = new Set();
  const pendentesMap = new Map();

  for (const item of catalogo) {
    const cod = String(item.codprodBase || item.sku || '')
      .replace(/^K/i, '')
      .split('-')[0]
      .replace(/\D/g, '');
    if (!cod) continue;
    codigosConhecidos.add(cod);

    if (!item.ativo || Number(item.estoque) <= 0) continue;
    if (pendentesMap.has(cod)) continue;

    const temWebp = await arquivoExiste(path.join(PASTA_IMAGENS, `${cod}.webp`));
    if (!temWebp) {
      pendentesMap.set(cod, { cod, sku: item.sku, titulo: String(item.titulo || '').slice(0, 50) });
    }
  }

  const pendentes = [...pendentesMap.values()];
  if (pendentes.length === 0) {
    console.log('✅ Todos os produtos ativos já possuem foto .webp!');
    return;
  }

  if (!urlExemplo) {
    console.log(`\n🔎 Existem ${pendentes.length} códigos ativos sem foto.`);
    console.log('👉 Abra 1 peça no site da Universal (ex.: ' + pendentes[0].cod + '), clique com o botão direito na foto → "Copiar endereço da imagem" e rode:\n');
    console.log('   node scripts/baixar-fotos-universal.mjs --exemplo="COLE_A_URL_AQUI"\n');
    return;
  }

  const { templateUrl, larguraPad, codigoDetectado } = montarTemplateDaUrl(
    urlExemplo,
    codigosConhecidos,
    codExplicito
  );

  console.log('\n========================================================================');
  console.log(`🎯 Alvo: ${pendentes.length} códigos sem foto`);
  console.log(`🧩 Código detectado no exemplo: ${codigoDetectado} (zeros à esquerda: ${larguraPad || 'não'})`);
  console.log(`🔗 Template montado: ${templateUrl}`);
  console.log('========================================================================\n');

  await fs.mkdir(PASTA_IMAGENS, { recursive: true });

  let baixadas = 0;
  const naoEncontradas = [];
  let cursor = 0;

  async function worker() {
    while (cursor < pendentes.length) {
      const idx = cursor++;
      const item = pendentes[idx];
      const res = await baixarEConverter(item.cod, templateUrl, larguraPad);
      if (res.ok) {
        baixadas++;
        console.log(`✅ [${idx + 1}/${pendentes.length}] ${item.cod}.webp baixada`);
      } else {
        naoEncontradas.push(item);
        console.log(`⚪ [${idx + 1}/${pendentes.length}] ${item.cod} não encontrada nesse padrão`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCORRENCIA }, () => worker()));

  // Atualiza flag fotoLocalDisponivel no catalogo.json via escrita atômica
  let atualizadosJson = 0;
  for (const item of catalogo) {
    const cod = String(item.codprodBase || item.sku || '')
      .replace(/^K/i, '')
      .split('-')[0]
      .replace(/\D/g, '');
    if (!cod) continue;
    const existe = await arquivoExiste(path.join(PASTA_IMAGENS, `${cod}.webp`));
    if (existe && !item.fotoLocalDisponivel) {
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
  console.log(`⚪ Restantes sem foto:                      ${naoEncontradas.length}`);
  console.log(`💾 Registros atualizados no catalogo.json:  ${atualizadosJson}`);
  console.log('========================================================================');

  if (naoEncontradas.length > 0) {
    console.log('\n📋 Códigos que ainda ficaram pendentes:');
    console.table(naoEncontradas);
  }
}

main().catch(err => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});