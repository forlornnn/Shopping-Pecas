import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

// Flag opcional: por padrão gera oculto (Exibir = 0). Passe --visivel para gerar pronto para publicação (Exibir = 1).
const MODO_VISIVEL = process.argv.includes('--visivel');
const TAMANHO_LOTE = 2000;

const ESTOQUE_MINIMO_SEGURANCA = 3;
const TETO_VAREJO = 1500.00;
const TETO_FOB_VAREJO = 1000.00;
const PISO_CUSTO_UNITARIO_DIRETO = 12.00;

// Régua de precificação editável sobre o Preço Líq. 44%
const REGUA_MARKUP = [
  { maxCusto: 20,       markup: 2.30, label: 'R$ 12,00 a R$ 19,99' },
  { maxCusto: 50,       markup: 2.15, label: 'R$ 20,00 a R$ 49,99' },
  { maxCusto: 150,      markup: 1.95, label: 'R$ 50,00 a R$ 149,99' },
  { maxCusto: 500,      markup: 1.80, label: 'R$ 150,00 a R$ 499,99' },
  { maxCusto: Infinity, markup: 1.65, label: 'R$ 500,00+' }
];

const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas', './'];
const CANDIDATOS_CACHE = [
  './dados/cache/_cache_saldos_universal.json',
  './dados/_cache_saldos_universal.json',
  './_cache_saldos_universal.json'
];
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_SAIDA = path.resolve('./dados/export_wake/onda4');
const CAMINHO_MANIFESTO = path.resolve('./dados/onda4_manifesto.json');

const REGEX_PROMOCIONAL = /\b(DISPLAY|CATALOGO|CATÁLOGO|CATAL\b|MOSTRUARIO|MOSTRUÁRIO|BANNER|ADESIVO\s+LOJA)\b/i;
const REGEX_ROLO_METRO = /\b(RL\s*C?\/?\s*\d+|ROLO\s*C?\/?\s*\d+|\d+\s*MTS?|RL25|RL50)\b/i;

const EXPANSOES_TITULO = {
  TPA: 'Tampa',
  TP: 'Tampa',
  RESER: 'Reservatório',
  RESERV: 'Reservatório',
  RAD: 'Radiador',
  COMB: 'Combustível',
  OLEO: 'Óleo',
  MAC: 'Maçaneta',
  FECH: 'Fechadura',
  FEC: 'Fechadura',
  DIANT: 'Dianteira',
  DIAN: 'Dianteira',
  TRAS: 'Traseira',
  INT: 'Interna',
  EXT: 'Externa',
  PTA: 'Porta',
  PT: 'Porta',
  BORR: 'Borracha',
  BOR: 'Borracha',
  GUARN: 'Guarnição',
  AMOR: 'Amortecedor',
  AMORT: 'Amortecedor',
  SUSP: 'Suspensão',
  DIR: 'Direita',
  ESQ: 'Esquerda',
  SUP: 'Superior',
  INF: 'Inferior',
  LAT: 'Lateral',
  MANG: 'Mangueira',
  MAQ: 'Máquina',
  ELET: 'Elétrica',
  ELETR: 'Elétrica',
  MEC: 'Mecânica',
  GARG: 'Gargalo',
  CIL: 'Cilindro',
  BCO: 'Banco',
  PARAB: 'Para-brisa',
  PB: 'Para-brisa',
  COMP: 'Completo',
  CPL: 'Completo',
  CJ: 'Conjunto',
  KIT: 'Kit',
  ORIG: 'Original'
};

const SIGLAS_MAIUSCULAS = new Set([
  'VW', 'GM', 'MB', 'BMW', 'SUV', 'ABS', 'LED', 'H1', 'H3', 'H4', 'H7', 'H8', 'H11', 'H27',
  '12V', '24V', 'HB20', 'HRV', 'CRV', 'WRV', 'IX35', 'RAV4', 'SW4', 'S10', 'F250', 'F1000',
  'F4000', 'L200', 'TR4', 'ARLA', 'ARLA32', 'GI', 'GII', 'GIII', 'GIV', 'GV', 'GVI', 'GVII',
  'GLS', 'GTI', 'XEI', 'XLI', 'SLX', 'LX', 'EX', 'DX', 'D/E', 'LD', 'LE', 'TD', 'TE', 'DD', 'DE'
]);

function normalizarTexto(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function parseNumeroBR(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val || '').replace(/[^\d,.-]/g, '').trim();
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function arredondarFinal90(valor) {
  const inteiro = Math.floor(valor);
  const candidato = inteiro + 0.9;
  return Number((candidato >= valor ? candidato : inteiro + 1.9).toFixed(2));
}

function calcularPrecoRegua(custoLiq) {
  const faixa = REGUA_MARKUP.find(f => custoLiq < f.maxCusto) || REGUA_MARKUP[REGUA_MARKUP.length - 1];
  const precoBruto = Math.max(29.90, custoLiq * faixa.markup);
  const precoFinal = arredondarFinal90(precoBruto);
  return {
    precoFinal,
    markupReal: Number((precoFinal / custoLiq).toFixed(2)),
    faixa: faixa.label
  };
}

// 1) Adicione estas chaves dentro de EXPANSOES_TITULO:
// CH: 'Chave',
// RESERVATORIO: 'Reservatório',
// CITROEN: 'Citroën',
// VALV: 'Valvulada',
// GASOL: 'Gasolina',

// 2) Adicione 'II', 'III', 'IV', 'VI', 'VII', 'AP' dentro de SIGLAS_MAIUSCULAS.

// 3) Substitua a função formatarTituloComercial por esta:
function formatarPalavraUnica(parte) {
  const limpo = parte
    .replace(/[^A-Za-zÀ-ÿ0-9,.-]/g, '')
    .replace(/^,+|,+$/g, '');
  if (!limpo) return '';

  const upper = limpo.toUpperCase();

  // Preserva pressão com vírgula/ponto: 0,5BAR -> 0,5 Bar | 0,9BAR -> 0,9 Bar
  const matchBar = upper.match(/^(\d+(?:[.,]\d+)?)BAR$/);
  if (matchBar) return `${matchBar[1]} Bar`;

  // Intervalo de anos colado: 02A11 -> 02 a 11
  const matchAno = upper.match(/^(\d{2})A(\d{2})$/);
  if (matchAno) return `${matchAno[1]} a ${matchAno[2]}`;

  // "AP10" / "AP06" -> "Após 10" (não mexe em "AP" isolado de motor VW AP)
  const matchApos = upper.match(/^AP(\d{2})$/);
  if (matchApos) return `Após ${matchApos[1]}`;

  if (EXPANSOES_TITULO[upper]) return EXPANSOES_TITULO[upper];
  if (SIGLAS_MAIUSCULAS.has(upper)) return upper;
  if (/^(DE|DA|DO|DAS|DOS|PARA|COM|SEM|EM|NO|NA|E|A|O)$/i.test(limpo)) return limpo.toLowerCase();
  if (/^\d+[A-Z]+\d*$/i.test(limpo)) return upper; // ex: 16V, 8V, 2PT, 4PT

  return limpo.charAt(0).toUpperCase() + limpo.slice(1).toLowerCase();
}

function formatarTituloComercial(descBruta) {
  const texto = String(descBruta || '')
    .replace(/["']/g, '')
    .replace(/\bC\//gi, ' c/ ')
    .replace(/\bS\//gi, ' s/ ')
    .replace(/\bP\//gi, ' p/ ')
    .replace(/\s+/g, ' ')
    .trim();

  const palavras = texto.split(' ').map(token => {
    if (/^(c\/|s\/|p\/)$/i.test(token)) return token.toLowerCase();
    if (token === '/') return '/';
    if (SIGLAS_MAIUSCULAS.has(token.toUpperCase())) return token.toUpperCase();

    // Trata termos compostos com barra (ex: PEUGEOT/CITROEN -> Peugeot/Citroën, 1.6/16v -> 1.6/16V)
    if (token.includes('/')) {
      return token
        .split('/')
        .map(p => formatarPalavraUnica(p))
        .filter(Boolean)
        .join('/');
    }

    return formatarPalavraUnica(token);
  });

  const resultado = palavras.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return resultado.charAt(0).toUpperCase() + resultado.slice(1);
}

function inferirMarcaECategoria(segmento, titulo) {
  const s = normalizarTexto(segmento);
  const base = normalizarTexto(`${segmento} ${titulo}`);

  let marca = 'Universal Automotive';
  if (s.includes('amortex')) marca = 'Amortex';
  else if (s.includes('micro')) marca = 'Micro';
  else if (s.includes('unick')) marca = 'Unick';
  else if (s.includes('uniflex')) marca = 'Uniflex';
  else if (s.includes('carto') || s.includes('electric')) marca = 'Carto';
  else if (s.includes('lougan')) marca = 'Lougan';

  if (s.includes('mola a gas') || /mola\s*(a\s*)?gas/.test(base)) {
    return { marca, cat: 'Suspensão e Direção', peso: 450, comp: 58, larg: 6, esp: 5 };
  }
  if (s.includes('amort. suspensao') || /\bamortecedor\b/.test(base)) {
    return { marca, cat: 'Suspensão e Direção', peso: 2200, comp: 55, larg: 15, esp: 15 };
  }
  if (s.includes('suspensao') || /susp|coxim|batente|coifa|bieleta|pivo|terminal|axial|bucha|direc/.test(base)) {
    return { marca, cat: 'Suspensão e Direção', peso: 1100, comp: 32, larg: 18, esp: 12 };
  }
  if (s.includes('palheta') || /palheta|limpador/.test(base)) {
    return { marca, cat: 'Palhetas e Limpadores', peso: 320, comp: 65, larg: 8, esp: 5 };
  }
  if (s.includes('tampa') || /tampa|radiador|reservatorio|arrefecimento/.test(base)) {
    return { marca, cat: 'Tampas Automotivas', peso: 200, comp: 12, larg: 12, esp: 8 };
  }
  if (s.includes('mangueira') || s.includes('guarnic') || /mangueira|borracha|guarnic|canaleta|pestana|vedacao/.test(base)) {
    return { marca, cat: 'Mangueiras e Borrachas', peso: 550, comp: 32, larg: 25, esp: 10 };
  }
  if (s.includes('maquinas vidro') || /maquina.*vidro/.test(base)) {
    return { marca, cat: 'Elétrica e Cabine', peso: 1450, comp: 55, larg: 25, esp: 10 };
  }
  if (s.includes('eletric') || s.includes('halogena') || s.includes('teclas') || /lampada|led|interruptor|tecla|rele|motor|boto/.test(base)) {
    return { marca, cat: 'Elétrica e Cabine', peso: 350, comp: 20, larg: 15, esp: 10 };
  }
  return { marca, cat: 'Grampos e Ferragens', peso: 300, comp: 20, larg: 14, esp: 8 };
}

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

async function localizarPlanilhaPorPadrao(regexNome) {
  for (const pasta of PASTAS_PLANILHAS) {
    const dirAbs = path.resolve(pasta);
    try {
      const arqs = await fs.readdir(dirAbs);
      const encontrado = arqs.find(f => !f.startsWith('~$') && /\.xlsx$/i.test(f) && regexNome.test(f));
      if (encontrado) return path.join(dirAbs, encontrado);
    } catch {}
  }
  return null;
}

function lerSaldoCache(saldosObj, codApk) {
  if (!(codApk in saldosObj)) return null;
  const val = saldosObj[codApk];
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object') return Number(val.disponivel ?? val.estoque ?? 0);
  return Number(val) || 0;
}

async function carregarCodigosOndasAnteriores() {
  const cods = new Set();

  if (await arquivoExiste(CAMINHO_CATALOGO)) {
    const cat = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
    for (const item of cat) {
      const cod = String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0].replace(/\D/g, '');
      if (cod) cods.add(cod);
    }
  }

  const arqV2 = await localizarPlanilhaPorPadrao(/Planilha_Kits_Shopping_Pecas_APK_Final/i);
  if (arqV2) {
    const wb = XLSX.readFile(arqV2);
    const ws = wb.Sheets['Catalogo_Mestre_Unificado'] || wb.Sheets[wb.SheetNames[0]];
    const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const idx = mat.findIndex(r => r.some(c => normalizarTexto(c).includes('cod. apk') || normalizarTexto(c).includes('cod apk')));
    if (idx !== -1) {
      const colCod = mat[idx].findIndex(c => normalizarTexto(c).includes('cod. apk') || normalizarTexto(c).includes('cod apk'));
      for (const row of mat.slice(idx + 1)) {
        const cod = String(row[colCod] || '').replace(/\D/g, '');
        if (cod) cods.add(cod);
      }
    }
  }

  const arqOnda1 = await localizarPlanilhaPorPadrao(/Catalogo_Mestre_Onda1/i);
  if (arqOnda1) {
    const wb = XLSX.readFile(arqOnda1);
    const ws = wb.Sheets['Catalogo_Onda1_Consolidado'] || wb.Sheets[wb.SheetNames[0]];
    const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const idx = mat.findIndex(r => r.some(c => String(c).trim() === 'Cod_APK_Base'));
    if (idx !== -1) {
      const colCod = mat[idx].findIndex(c => String(c).trim() === 'Cod_APK_Base');
      for (const row of mat.slice(idx + 1)) {
        const cod = String(row[colCod] || '').replace(/\D/g, '');
        if (cod) cods.add(cod);
      }
    }
  }

  return cods;
}

async function carregarDetalhesWake() {
  const arqWake = await localizarPlanilhaPorPadrao(/ProdutoRelatorio/i);
  const mapaWake = new Map();
  if (!arqWake) return mapaWake;

  const wb = XLSX.readFile(arqWake);
  const ws = wb.Sheets['Produtos'] || wb.Sheets[wb.SheetNames[0]];
  const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const headers = mat[0].map(h => normalizarTexto(h));

  const cId = headers.findIndex(h => h === 'produtoid');
  const cSku = headers.findIndex(h => h === 'sku');
  const cNome = headers.findIndex(h => h === 'nome');
  const cMarca = headers.findIndex(h => h.includes('marca'));

  if (cSku === -1) return mapaWake;

  for (let i = 1; i < mat.length; i++) {
    const rawSku = String(mat[i][cSku] || '').trim();
    if (!rawSku) continue;
    const base = rawSku.split('.')[0].replace(/\D/g, '');
    if (!base) continue;

    // Corrige o bug clássico da carga antiga ("Mola Gasolina" -> "Mola a Gás")
    const nomeLimpo = String(mat[i][cNome] || '')
      .replace(/Mola\s+Gasolina/gi, 'Mola a Gás')
      .replace(/\s+/g, ' ')
      .trim();

    if (!mapaWake.has(base)) {
      mapaWake.set(base, {
        produtoId: cId !== -1 ? String(mat[i][cId] || '').trim() : '',
        marca: cMarca !== -1 ? String(mat[i][cMarca] || '').trim() : '',
        variantes: []
      });
    }

    const reg = mapaWake.get(base);
    if (nomeLimpo && reg.variantes.length < 15 && !reg.variantes.includes(nomeLimpo)) {
      reg.variantes.push(nomeLimpo);
    }
  }

  return mapaWake;
}

function montarLinhaWake119(item, cabecalhos, visivel) {
  const linha = Object.fromEntries(cabecalhos.map(h => [h, '']));
  const precoPor = Number(item.precoPor.toFixed(2));
  const precoDe = Number((precoPor * 1.15).toFixed(2));

  linha.SKU = item.sku;
  linha.CodigoProduto = '';
  linha.AgrupadorProduto = '';
  linha.NomeProduto = item.titulo;
  linha.NomeProdutoVariante = item.titulo;
  linha.PrecoDe = precoDe;
  linha.PrecoPor = precoPor;
  linha.Fabricante = item.marca;
  linha.Categoria = item.categoria;

  linha.FreteGratis_tipo = 3;
  linha['Exibir SPOT'] = visivel ? 'SIM' : 'NÃO';
  linha['Exibir Pagina Produto'] = visivel ? 'SIM' : 'NÃO';
  linha['Exibir Marketplace'] = 'NÃO';
  linha['Exibir Somente Parceiros'] = 'NÃO';
  linha['Exibir Buy Box'] = 'NÃO';
  linha.PrazoEntrega = 1;
  linha.TipoPrazo = 'Dias';
  linha.Garantia_meses = 3;
  linha.Televendas = 0;
  linha.Exibir = visivel ? 1 : 0;
  linha.Condicao = 'Novo';

  linha.Peso_GRAMAS = item.peso;
  linha.Comprimento_CM = item.comp;
  linha.Largura_CM = item.larg;
  linha.Espessura_CM = item.esp;
  linha.Estoque = item.estoque;

  linha.InformacaoProduto1 = 'Descrição';
  linha.TituloInformacao1 = 'Sobre o Produto';
  linha.ValorInformacao1 =
    `${item.titulo}. Peça de reposição padrão original (${item.marca}). ` +
    `Produto novo lacrado, enviado com Nota Fiscal Eletrônica (NF-e) e garantia de 90 dias.`;

  linha.InformacaoProduto2 = 'Aplicação';
  linha.TituloInformacao2 = 'Veículos Compatíveis';
  linha.ValorInformacao2 = item.aplicacoesTexto;

  linha.InformacaoProduto3 = 'Especificações';
  linha.TituloInformacao3 = 'Ficha Técnica';
  linha.ValorInformacao3 =
    `SKU: ${item.sku} | Código Original/Ref.: ${item.sku} | Fabricante: ${item.marca} | ` +
    `Segmento: ${item.segmento} | Embalagem: 01 Unidade (${item.unidade})`;

  return linha;
}

function gravarPlanilhaSimples(registros, nomeAba, caminhoArq) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(registros);
  XLSX.utils.book_append_sheet(wb, ws, nomeAba);
  XLSX.writeFile(wb, caminhoArq);
}

async function main() {
  const arqModelo = await localizarPlanilhaPorPadrao(/ModeloImportacaoProdutos/i);
  if (!arqModelo) {
    throw new Error('ModeloImportacaoProdutos.xlsx não encontrado em ./dados/planilhas/, ./planilhas/ ou raiz.');
  }

  const arqApk = await localizarPlanilhaPorPadrao(/LISTA.*APK.*FOB|APK.*NOV/i);
  if (!arqApk) {
    throw new Error('LISTA APK NOV_FOB.xlsx não encontrado em ./dados/planilhas/, ./planilhas/ ou raiz.');
  }

  const arqCache = await localizarArquivo(CANDIDATOS_CACHE);
  if (!arqCache) {
    throw new Error('_cache_saldos_universal.json não encontrado.');
  }

  console.log('\n⏳ Carregando gabarito Wake (119 cols), LISTA APK, Cache Universal e Aplicações Wake...');

  const wbModelo = XLSX.readFile(arqModelo);
  const wsModelo = wbModelo.Sheets['Produtos'] || wbModelo.Sheets[wbModelo.SheetNames[0]];
  const cabecalhos119 = XLSX.utils.sheet_to_json(wsModelo, { header: 1, defval: '' })[0]
    .map(c => String(c).trim())
    .filter(Boolean);

  if (cabecalhos119.length !== 119 || cabecalhos119[0] !== 'SKU') {
    throw new Error(`Cabeçalho inesperado no ModeloImportacaoProdutos.xlsx (${cabecalhos119.length} colunas).`);
  }

  const cacheJson = JSON.parse(await fs.readFile(arqCache, 'utf8'));
  const saldos = cacheJson.saldos || cacheJson;
  const codsJaCobertos = await carregarCodigosOndasAnteriores();
  const mapaWake = await carregarDetalhesWake();

  const wbApk = XLSX.readFile(arqApk);
  const wsApk = wbApk.Sheets[wbApk.SheetNames[0]];
  const matriz = XLSX.utils.sheet_to_json(wsApk, { header: 1, defval: '' });

  const idxHeader = matriz.findIndex(r => {
    const ln = r.map(normalizarTexto);
    return ln.some(c => c.includes('codigo') || c === 'cod') && ln.some(c => c.includes('descricao'));
  });
  if (idxHeader === -1) throw new Error('Cabeçalho da LISTA APK NOV_FOB.xlsx não localizado.');

  const headersNorm = matriz[idxHeader].map(normalizarTexto);
  const linhas = matriz.slice(idxHeader + 1);

  const acharCol = fn => headersNorm.findIndex(fn);
  const cCod  = acharCol(h => h.includes('codigo') || h === 'cod' || h.includes('codprod'));
  const cDesc = acharCol(h => h.includes('descricao'));
  const cUnid = acharCol(h => h === 'unidade' || h === 'un' || h === 'unid');
  const cSeg  = acharCol(h => h.includes('segmento') || h.includes('familia'));
  const cFob  = acharCol(h => (h === 'preco' || h.includes('fob') || h.includes('tabela')) && !h.includes('liq'));
  const cLiq  = acharCol(h => h.includes('liq') || h.includes('44'));

  const aprovados4A = [];
  const subPiso4B = [];
  const b2b4C = [];
  const quarentena = [];
  const vistos = new Set();

  for (const row of linhas) {
    const cod = String(row[cCod] || '').replace(/\D/g, '');
    if (!cod || vistos.has(cod)) continue;
    vistos.add(cod);
    if (codsJaCobertos.has(cod)) continue;

    const descOrig = String(row[cDesc] || '').trim();
    const unid = cUnid !== -1 ? String(row[cUnid] || 'PC').trim().toUpperCase() : 'PC';
    const seg = cSeg !== -1 ? String(row[cSeg] || '').trim() : '';
    const precoFob = cFob !== -1 ? parseNumeroBR(row[cFob]) : 0;
    const custoLiq = cLiq !== -1 && parseNumeroBR(row[cLiq]) > 0
      ? parseNumeroBR(row[cLiq])
      : Number((precoFob * 0.56).toFixed(2));

    // 1. Quarentena de auditoria
    if (!descOrig || REGEX_PROMOCIONAL.test(descOrig)) {
      quarentena.push({ SKU: cod, Motivo: 'Promocional / Catálogo / Display', Unidade: unid, FOB: precoFob, CustoLiq: custoLiq, Descricao: descOrig });
      continue;
    }
    if (precoFob <= 0.10 || custoLiq <= 0.05) {
      quarentena.push({ SKU: cod, Motivo: 'Preço zerado ou ≤ R$ 0,10', Unidade: unid, FOB: precoFob, CustoLiq: custoLiq, Descricao: descOrig });
      continue;
    }
    if (/,\d+,[A-Z]{2},\d+/.test(descOrig) || descOrig.split(',').length >= 4) {
      quarentena.push({ SKU: cod, Motivo: 'Linha corrompida (CSV vazado)', Unidade: unid, FOB: precoFob, CustoLiq: custoLiq, Descricao: descOrig });
      continue;
    }
    if (unid === 'MT' || REGEX_ROLO_METRO.test(descOrig)) {
      quarentena.push({ SKU: cod, Motivo: 'Unidade MT ou Rolo 25m/50m', Unidade: unid, FOB: precoFob, CustoLiq: custoLiq, Descricao: descOrig });
      continue;
    }

    // 2. Estoque real
    const saldoBruto = lerSaldoCache(saldos, cod);
    if (saldoBruto === null || saldoBruto < ESTOQUE_MINIMO_SEGURANCA) continue;

    // 3. Balde Sub-Piso (Candidatos a Kits futuros)
    if (custoLiq < PISO_CUSTO_UNITARIO_DIRETO) {
      subPiso4B.push({
        SKU: cod,
        Estoque_API: saldoBruto,
        Unidade: unid,
        Segmento: seg,
        Preco_FOB: precoFob,
        Custo_Liq_44: custoLiq,
        Descricao_APK: descOrig
      });
      continue;
    }

    const { precoFinal, markupReal, faixa } = calcularPrecoRegua(custoLiq);

    // 4. Balde B2B / Alto Ticket
    if (precoFob > TETO_FOB_VAREJO || precoFinal >= TETO_VAREJO) {
      b2b4C.push({
        SKU: cod,
        Estoque_API: saldoBruto,
        Segmento: seg,
        Preco_FOB: precoFob,
        Custo_Liq_44: custoLiq,
        Preco_Simulado: precoFinal,
        Descricao_APK: descOrig
      });
      continue;
    }

    // 5. Aprovado Onda 4A (Varejo Padrão)
    const infoWake = mapaWake.get(cod);
    const tituloLimpo = formatarTituloComercial(descOrig);
    const { marca, cat, peso, comp, larg, esp } = inferirMarcaECategoria(seg, tituloLimpo);

    const aplicacoesTexto = infoWake && infoWake.variantes.length > 0
      ? infoWake.variantes.join(' | ')
      : `${tituloLimpo} — Confirme a compatibilidade pelo código ${cod} antes da instalação.`;

    aprovados4A.push({
      sku: cod,
      titulo: tituloLimpo,
      marca,
      categoria: cat,
      segmento: seg,
      unidade: unid,
      peso,
      comp,
      larg,
      esp,
      estoque: saldoBruto,
      custoLiq,
      precoPor: precoFinal,
      markupReal,
      faixa,
      naWake: Boolean(infoWake),
      produtoIdWake: infoWake?.produtoId || '',
      aplicacoesTexto
    });
  }

  await fs.mkdir(PASTA_SAIDA, { recursive: true });

  // Exporta lotes de 2.000 SKUs no gabarito oficial de 119 colunas
  const totalLotes = Math.ceil(aprovados4A.length / TAMANHO_LOTE);
  const resumoLotes = [];

  for (let i = 0; i < totalLotes; i++) {
    const fatia = aprovados4A.slice(i * TAMANHO_LOTE, (i + 1) * TAMANHO_LOTE);
    const linhas119 = fatia.map(item => montarLinhaWake119(item, cabecalhos119, MODO_VISIVEL));
    const numLote = String(i + 1).padStart(2, '0');
    const nomeArq = `Onda4A_Lote_${numLote}_${MODO_VISIVEL ? 'ATIVO' : 'OCULTO'}.xlsx`;
    const caminhoLote = path.join(PASTA_SAIDA, nomeArq);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(linhas119, { header: cabecalhos119 });
    XLSX.utils.book_append_sheet(wb, ws, 'Produtos');
    XLSX.writeFile(wb, caminhoLote);

    resumoLotes.push({
      Arquivo: nomeArq,
      SKUs: fatia.length,
      Na_Wake: fatia.filter(x => x.naWake).length,
      Foto_VTEX: fatia.filter(x => !x.naWake).length
    });
  }

  // Exporta planilhas de governança (Sub-Piso, B2B e Quarentena)
  gravarPlanilhaSimples(subPiso4B, 'SubPiso_Kits', path.join(PASTA_SAIDA, 'Onda4B_SubPiso_Kits_Futuros.xlsx'));
  gravarPlanilhaSimples(b2b4C, 'AltoTicket_B2B', path.join(PASTA_SAIDA, 'Onda4C_B2B_SobConsulta.xlsx'));
  gravarPlanilhaSimples(quarentena, 'Quarentena', path.join(PASTA_SAIDA, 'Quarentena_Onda4.xlsx'));

  // Salva manifesto leve para uso da API de estoque (P3) e baixador de fotos VTEX dos 802 itens
  const manifesto = aprovados4A.map(x => ({
    sku: x.sku,
    codprodBase: x.sku,
    qtdNoKit: 1,
    titulo: x.titulo,
    marca: x.marca,
    categoria: x.categoria,
    custoLiq: x.custoLiq,
    precoPor: x.precoPor,
    estoque: x.estoque,
    naWake: x.naWake,
    produtoIdWake: x.produtoIdWake
  }));

  await fs.writeFile(CAMINHO_MANIFESTO, JSON.stringify(manifesto, null, 2), 'utf8');

  console.log('\n========================================================================');
  console.log(`✅ ONDA 4 GERADA COM SUCESSO — ${aprovados4A.length} SKUs APROVADOS (VAREJO)`);
  console.log(`🔒 Modo de visibilidade Wake: ${MODO_VISIVEL ? 'ATIVO (Exibir = 1)' : 'OCULTO SEGURO (Exibir = 0)'}`);
  console.log(`📁 Pasta de saída: ${path.relative(process.cwd(), PASTA_SAIDA)}`);
  console.log(`🗂️ Manifesto salvo: ${path.relative(process.cwd(), CAMINHO_MANIFESTO)}`);
  console.log('------------------------------------------------------------------------');
  console.log(`📦 Onda 4B (Sub-Piso < R$ 12 — Kits futuros): ${subPiso4B.length} SKUs`);
  console.log(`🏢 Onda 4C (Alto Ticket / B2B ≥ R$ 1.500):    ${b2b4C.length} SKUs`);
  console.log(`🛑 Quarentena auditada:                       ${quarentena.length} SKUs`);
  console.log('========================================================================');
  console.table(resumoLotes);
  console.log('\n👀 AMOSTRA DOS TÍTULOS TRATADOS (primeiros 8 itens):');
  console.table(
    aprovados4A.slice(0, 8).map(x => ({
      SKU: x.sku,
      PrecoPor: `R$ ${x.precoPor.toFixed(2)}`,
      Estoque: x.estoque,
      Marca: x.marca,
      Categoria: x.categoria,
      Titulo_Limpo: x.titulo.slice(0, 48)
    }))
  );
}

main().catch(err => {
  console.error('❌ Erro ao gerar Onda 4:', err.message);
  process.exit(1);
});