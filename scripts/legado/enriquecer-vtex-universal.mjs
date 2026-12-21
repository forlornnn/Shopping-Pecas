import fs from 'node:fs/promises';
import path from 'node:path';

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const CAMINHO_ONDA4 = path.resolve('./dados/onda4_manifesto.json');
const CAMINHO_CACHE_VTEX = path.resolve('./dados/cache/_cache_vtex_universal.json');
const SAIDA_INDICE = path.resolve('./dist/data/indice-veiculos.json');

const TAMANHO_LOTE = 30;
const CONCORRENCIA = 4;
const PAUSA_MS = 250;
const ANO_ATUAL = new Date().getFullYear();

const HEADERS_VTEX = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'application/json',
  'Accept-Language': 'pt-BR,pt;q=0.9'
};

const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const soDigitos = (v) => String(v || '').replace(/\D/g, '');

function normalizarChave(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function limparHtmlParaTexto(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parseNumero(val) {
  const s = String(val || '').replace(/[^\d.,]/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

async function arquivoExiste(caminho) {
  try { await fs.access(caminho); return true; } catch { return false; }
}

async function escritaAtomica(caminho, dados) {
  await fs.mkdir(path.dirname(caminho), { recursive: true });
  const tmp = `${caminho}.tmp`;
  await fs.writeFile(tmp, typeof dados === 'string' ? dados : JSON.stringify(dados), 'utf8');
  await fs.rename(tmp, caminho);
}

function extrairCodigoDoProdutoVtex(prod, conjuntoAlvos) {
  const candidatos = [];

  if (Array.isArray(prod?.items)) {
    for (const it of prod.items) {
      for (const ref of (it.referenceId || [])) {
        if (ref?.Value) candidatos.push(soDigitos(ref.Value));
      }
    }
  }
  if (prod?.productReferenceCode) candidatos.push(soDigitos(prod.productReferenceCode));
  if (prod?.productReference) candidatos.push(soDigitos(prod.productReference));

  const mLink = String(prod?.linkText || '').match(/[_-](\d+)$/);
  if (mLink) candidatos.push(mLink[1]);

  for (const c of candidatos) {
    if (c && conjuntoAlvos.has(c)) return c;
    const semZero = c.replace(/^0+/, '');
    if (semZero && conjuntoAlvos.has(semZero)) return semZero;
  }
  return candidatos.find(Boolean) || null;
}

function extrairDadosTecnicosHtml(htmlBruto) {
  const html = String(htmlBruto || '');
  const specs = {};
  const veiculos = [];

  // 1. Extrai todas as linhas <tr> de tabelas (Especificações Técnicas + Veículos Compatíveis)
  const regexTr = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const regexTd = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let mTr;

  while ((mTr = regexTr.exec(html)) !== null) {
    const celulas = [];
    let mTd;
    regexTd.lastIndex = 0;
    while ((mTd = regexTd.exec(mTr[1])) !== null) {
      celulas.push(limparHtmlParaTexto(mTd[1]));
    }

    if (celulas.length === 2) {
      const k = normalizarChave(celulas[0]);
      if (k && celulas[1] && celulas[1] !== '—') specs[k] = celulas[1];
    } else if (celulas.length >= 6) {
      const prim = normalizarChave(celulas[0]);
      if (prim === 'montadora') continue; // cabeçalho da tabela

      const montadora = celulas[0];
      const categoria = celulas[1];
      const modelo = celulas[2];
      const geracao = celulas[3] === '—' || celulas[3] === '-' ? '' : celulas[3];
      const de = parseInt(celulas[4], 10) || null;
      const ate = parseInt(celulas[5], 10) || null;

      if (montadora && modelo) {
        veiculos.push({ montadora, categoria, modelo, geracao, de, ate });
      }
    }
  }

  // 2. Fallback para formato em texto com <br> (ex.: SKU 10112: "Altura: 3<br>Peso bruto: 0.05")
  const textoLimpo = limparHtmlParaTexto(html);
  const buscarNoTexto = (rx) => {
    const m = textoLimpo.match(rx);
    return m ? parseNumero(m[1]) : 0;
  };

  const pesoBrutoKg = parseNumero(specs['peso bruto']) || buscarNoTexto(/Peso\s+bruto\s*:\s*([\d.,]+)/i);
  const pesoLiqKg = parseNumero(specs['peso liquido']) || buscarNoTexto(/Peso\s+l[ií]quido\s*:\s*([\d.,]+)/i);
  const pesoKg = pesoBrutoKg || pesoLiqKg;

  const altura = parseNumero(specs['altura']) || buscarNoTexto(/Altura\s*:\s*([\d.,]+)/i);
  const largura = parseNumero(specs['largura']) || buscarNoTexto(/Largura\s*:\s*([\d.,]+)/i);
  const espessura = parseNumero(specs['espessura']) || parseNumero(specs['comprimento']) || buscarNoTexto(/(?:Espessura|Comprimento)\s*:\s*([\d.,]+)/i);

  const dims = [altura, largura, espessura].filter(n => n > 0).sort((a, b) => b - a);
  const dimensoes = dims.length === 3
    ? {
        comprimentoCm: Math.max(1, Math.round(dims[0])),
        larguraCm: Math.max(1, Math.round(dims[1])),
        espessuraCm: Math.max(1, Math.round(dims[2]))
      }
    : null;

  return {
    pesoGramas: pesoKg > 0 ? Math.max(10, Math.round(pesoKg * 1000)) : null,
    dimensoes,
    oem: specs['codigo referencia'] || specs['codigo original'] || null,
    eanHtml: specs['codigo de barras'] ? soDigitos(specs['codigo de barras']) : null,
    veiculos
  };
}

function extrairRegistroVtex(prod) {
  const item = Array.isArray(prod?.items) ? prod.items[0] : null;
  const imgUrl = item?.images?.find(i => i?.imageUrl && !/sem-?imagem|placeholder/i.test(i.imageUrl))?.imageUrl || null;
  const htmlTech = Array.isArray(prod?.['Características Técnicas']) ? prod['Características Técnicas'][0] : '';
  const tech = extrairDadosTecnicosHtml(htmlTech);

  // Fallback de veículos caso algum SKU não tenha a tabela HTML, usando os facets estruturados VTEX
  let veiculos = tech.veiculos;
  if (veiculos.length === 0 && Array.isArray(prod?.Montadora) && Array.isArray(prod?.Modelo)) {
    const anosNum = (prod.Ano || []).map(a => parseInt(a, 10)).filter(a => a >= 1950 && a <= ANO_ATUAL + 1);
    const de = anosNum.length ? Math.min(...anosNum) : null;
    const ate = anosNum.length ? Math.max(...anosNum) : null;
    const cat = Array.isArray(prod.Categoria) ? prod.Categoria[0] : 'Leve';

    if (prod.Montadora.length === 1) {
      for (const mod of prod.Modelo) {
        veiculos.push({ montadora: prod.Montadora[0], categoria: cat, modelo: mod, geracao: '', de, ate });
      }
    }
  }

  return {
    ean: soDigitos(item?.ean) || tech.eanHtml || null,
    oem: tech.oem,
    pesoGramas: tech.pesoGramas,
    dimensoes: tech.dimensoes,
    imagemUrl: imgUrl,
    veiculos
  };
}

async function consultarLoteVtex(codigosLote, tentativa = 1) {
  const params = codigosLote.map(c => `fq=alternateIds_RefId:${encodeURIComponent(c)}`).join('&');
  const url = `https://www.universalautomotive.com.br/api/catalog_system/pub/products/search?${params}&_from=0&_to=49`;

  try {
    const resp = await fetch(url, { headers: HEADERS_VTEX });
    if ((resp.status === 429 || resp.status >= 500) && tentativa <= 3) {
      await esperar(1500 * tentativa);
      return consultarLoteVtex(codigosLote, tentativa + 1);
    }
    if (!resp.ok && resp.status !== 206) return [];
    const dados = await resp.json().catch(() => []);
    return Array.isArray(dados) ? dados : [];
  } catch {
    if (tentativa <= 3) {
      await esperar(1500 * tentativa);
      return consultarLoteVtex(codigosLote, tentativa + 1);
    }
    return [];
  }
}

const MAPA_MONTADORAS_GRUPO = {
  'volkswagen': { chave: 'volkswagen', nome: 'Volkswagen', grupo: 'leve' },
  'chevrolet': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'general motors': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'gm': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'fiat': { chave: 'fiat', nome: 'Fiat', grupo: 'leve' },
  'ford': { chave: 'ford', nome: 'Ford', grupo: 'leve' },
  'renault': { chave: 'renault', nome: 'Renault', grupo: 'leve' },
  'hyundai': { chave: 'hyundai', nome: 'Hyundai', grupo: 'leve' },
  'toyota': { chave: 'toyota', nome: 'Toyota', grupo: 'leve' },
  'honda': { chave: 'honda', nome: 'Honda', grupo: 'leve' },
  'jeep': { chave: 'jeep', nome: 'Jeep', grupo: 'leve' },
  'nissan': { chave: 'nissan', nome: 'Nissan', grupo: 'leve' },
  'peugeot': { chave: 'peugeot', nome: 'Peugeot', grupo: 'leve' },
  'citroen': { chave: 'citroen', nome: 'Citroën', grupo: 'leve' },
  'mitsubishi': { chave: 'mitsubishi', nome: 'Mitsubishi', grupo: 'leve' },
  'kia': { chave: 'kia', nome: 'Kia', grupo: 'leve' },
  'audi': { chave: 'audi', nome: 'Audi', grupo: 'leve' },
  'bmw': { chave: 'bmw', nome: 'BMW', grupo: 'leve' },
  'suzuki': { chave: 'suzuki', nome: 'Suzuki', grupo: 'leve' },
  'chery': { chave: 'caoa-chery', nome: 'CAOA Chery', grupo: 'leve' },
  'caoa chery': { chave: 'caoa-chery', nome: 'CAOA Chery', grupo: 'leve' },
  'land rover': { chave: 'land-rover', nome: 'Land Rover', grupo: 'leve' },
  'troller': { chave: 'troller', nome: 'Troller', grupo: 'leve' },
  'mercedes-benz': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'mercedes benz': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'scania': { chave: 'scania', nome: 'Scania', grupo: 'pesada' },
  'volvo': { chave: 'volvo', nome: 'Volvo', grupo: 'pesada' },
  'iveco': { chave: 'iveco', nome: 'Iveco', grupo: 'pesada' },
  'man': { chave: 'man', nome: 'MAN', grupo: 'pesada' },
  'daf': { chave: 'daf', nome: 'DAF', grupo: 'pesada' },
  'agrale': { chave: 'agrale', nome: 'Agrale', grupo: 'pesada' },
  'marcopolo': { chave: 'marcopolo', nome: 'Marcopolo', grupo: 'pesada' },
  'volare': { chave: 'volare', nome: 'Volare', grupo: 'pesada' },
  'caio': { chave: 'caio', nome: 'Caio', grupo: 'pesada' },
  'randon': { chave: 'randon', nome: 'Randon', grupo: 'pesada' }
};

function obterMetaMontadora(nomeBruto, categoriaVeic) {
  const norm = normalizarChave(nomeBruto);
  if (!norm || norm === 'universal' || norm === 'consultar' || norm === 'diversos') return null;
  if (MAPA_MONTADORAS_GRUPO[norm]) return MAPA_MONTADORAS_GRUPO[norm];

  const catNorm = normalizarChave(categoriaVeic);
  const grupo = /pesad|caminh|onibus|bus|carreta/.test(catNorm) ? 'pesada' : 'outras';
  const nome = String(nomeBruto).trim();
  return { chave: norm.replace(/\s+/g, '-'), nome, grupo };
}

function construirIndiceVeiculosLimpo(skusAtivos, cacheVtex) {
  const arvore = {};

  for (const cod of skusAtivos) {
    const reg = cacheVtex[cod];
    if (!reg || !reg.encontrado || !Array.isArray(reg.veiculos)) continue;

    for (const v of reg.veiculos) {
      const meta = obterMetaMontadora(v.montadora, v.categoria);
      const modelo = String(v.modelo || '').replace(/\s+/g, ' ').trim();
      if (!meta || !modelo || /^todos$|^universal$|^diversos$/i.test(modelo)) continue;

      if (!arvore[meta.chave]) {
        arvore[meta.chave] = { nome: meta.nome, grupo: meta.grupo, modelos: {} };
      }
      if (!arvore[meta.chave].modelos[modelo]) {
        arvore[meta.chave].modelos[modelo] = new Set();
      }

      const ini = v.de && v.de >= 1950 && v.de <= ANO_ATUAL + 1 ? v.de : null;
      const fim = v.ate && v.ate >= 1950 && v.ate <= ANO_ATUAL + 1 ? v.ate : (ini ? ANO_ATUAL : null);
      if (ini && fim) {
        const aIni = Math.min(ini, fim);
        const aFim = Math.max(ini, fim);
        for (let a = aFim; a >= aIni; a--) {
          arvore[meta.chave].modelos[modelo].add(a);
        }
      }
    }
  }

  let totalModelos = 0;
  for (const chave of Object.keys(arvore)) {
    const modelosOrd = {};
    for (const mod of Object.keys(arvore[chave].modelos).sort((a, b) => a.localeCompare(b))) {
      modelosOrd[mod] = [...arvore[chave].modelos[mod]].sort((a, b) => b - a);
      totalModelos++;
    }
    arvore[chave].modelos = modelosOrd;
  }

  return { arvore, totalMontadoras: Object.keys(arvore).length, totalModelos };
}

async function main() {
  const skusAtivosSet = new Set();

  if (await arquivoExiste(CAMINHO_CATALOGO)) {
    const cat = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
    for (const item of cat) {
      if (!item.ativo || Number(item.estoque) <= 0) continue;
      const base = soDigitos(String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0]);
      if (base) skusAtivosSet.add(base);
    }
  }

  if (await arquivoExiste(CAMINHO_ONDA4)) {
    const onda4 = JSON.parse(await fs.readFile(CAMINHO_ONDA4, 'utf8'));
    for (const item of onda4) {
      if (Number(item.estoque) > 0) {
        const base = soDigitos(item.codprodBase || item.sku);
        if (base) skusAtivosSet.add(base);
      }
    }
  }

  const skusAtivos = [...skusAtivosSet];
  let cacheVtex = {};
  if (await arquivoExiste(CAMINHO_CACHE_VTEX)) {
    cacheVtex = JSON.parse(await fs.readFile(CAMINHO_CACHE_VTEX, 'utf8'));
  }

  const faltantes = skusAtivos.filter(cod => !(cod in cacheVtex));
  console.log(`\n📦 SKUs base ativos totais: ${skusAtivos.length}`);
  console.log(`💾 Já em cache VTEX:        ${skusAtivos.length - faltantes.length}`);
  console.log(`🚀 Faltam consultar agora:  ${faltantes.length}\n`);

  if (faltantes.length > 0) {
    const lotes = [];
    for (let i = 0; i < faltantes.length; i += TAMANHO_LOTE) {
      lotes.push(faltantes.slice(i, i + TAMANHO_LOTE));
    }

    let cursor = 0;
    let lotesConcluidos = 0;
    let salvando = false;

    async function worker() {
      while (cursor < lotes.length) {
        const idx = cursor++;
        const lote = lotes[idx];
        const conjuntoLote = new Set(lote);

        const produtos = await consultarLoteVtex(lote);
        const encontradosNoLote = new Set();

        for (const prod of produtos) {
          const cod = extrairCodigoDoProdutoVtex(prod, conjuntoLote);
          if (!cod || !conjuntoLote.has(cod)) continue;
          cacheVtex[cod] = { encontrado: true, ...extrairRegistroVtex(prod) };
          encontradosNoLote.add(cod);
        }

        for (const cod of lote) {
          if (!encontradosNoLote.has(cod)) {
            cacheVtex[cod] = { encontrado: false };
          }
        }

        lotesConcluidos++;
        const pct = ((lotesConcluidos / lotes.length) * 100).toFixed(1);
        process.stdout.write(`\r🔄 VTEX Universal: lote ${lotesConcluidos}/${lotes.length} (${pct}%)...`);

        // Checkpoint a cada 25 lotes para segurança contra queda de conexão
        if (lotesConcluidos % 25 === 0 && !salvando) {
          salvando = true;
          await escritaAtomica(CAMINHO_CACHE_VTEX, cacheVtex);
          salvando = false;
        }

        await esperar(PAUSA_MS);
      }
    }

    await Promise.all(Array.from({ length: CONCORRENCIA }, () => worker()));
    process.stdout.write('\n');
    await escritaAtomica(CAMINHO_CACHE_VTEX, cacheVtex);
  }

  // Estatísticas de cobertura nos SKUs ativos
  let encontrados = 0, comPeso = 0, comDim = 0, comEan = 0, comOem = 0, comFoto = 0, comVeic = 0;
  for (const cod of skusAtivos) {
    const r = cacheVtex[cod];
    if (!r || !r.encontrado) continue;
    encontrados++;
    if (r.pesoGramas) comPeso++;
    if (r.dimensoes) comDim++;
    if (r.ean) comEan++;
    if (r.oem) comOem++;
    if (r.imagemUrl) comFoto++;
    if (r.veiculos?.length > 0) comVeic++;
  }

  const { arvore, totalMontadoras, totalModelos } = construirIndiceVeiculosLimpo(skusAtivos, cacheVtex);
  const jsonIndice = JSON.stringify(arvore);
  await escritaAtomica(SAIDA_INDICE, jsonIndice);
  const kbIndice = (Buffer.byteLength(jsonIndice, 'utf8') / 1024).toFixed(1);

  const pct = (n) => ((n / Math.max(1, skusAtivos.length)) * 100).toFixed(1);

  console.log('\n========================================================================');
  console.log(`✅ ENRIQUECIMENTO VTEX UNIVERSAL CONCLUÍDO (${skusAtivos.length} SKUs ativos)`);
  console.log('------------------------------------------------------------------------');
  console.log(`🎯 Localizados na VTEX:     ${encontrados} (${pct(encontrados)}%)`);
  console.log(`⚖️  Com Peso Bruto real:     ${comPeso} (${pct(comPeso)}%)`);
  console.log(`📐 Com Dimensões reais:     ${comDim} (${pct(comDim)}%)`);
  console.log(`🏷️  Com EAN (cód. barras):   ${comEan} (${pct(comEan)}%)`);
  console.log(`🔧 Com Cód. OEM Original:   ${comOem} (${pct(comOem)}%)`);
  console.log(`🖼️  Com URL de Foto CDN:     ${comFoto} (${pct(comFoto)}%)`);
  console.log(`🚗 Com Tabela de Veículos:  ${comVeic} (${pct(comVeic)}%)`);
  console.log('------------------------------------------------------------------------');
  console.log(`🗺️  Novo indice-veiculos.json: ${kbIndice} KB | ${totalMontadoras} montadoras | ${totalModelos} modelos limpos`);
  console.log('========================================================================');
  console.log('👀 Amostra Fiat:', Object.keys(arvore.fiat?.modelos || {}).slice(0, 20));
  console.log('👀 Amostra VW:  ', Object.keys(arvore.volkswagen?.modelos || {}).slice(0, 20));
}

main().catch(err => {
  console.error('\n❌ Erro:', err.message);
  process.exit(1);
});