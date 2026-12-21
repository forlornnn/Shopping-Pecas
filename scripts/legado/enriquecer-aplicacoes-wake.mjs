import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTAS_PLANILHAS_CANDIDATAS = [
  path.resolve('./planilhas'),
  path.resolve('./dados/planilhas')
];

const MONTADORAS_CONHECIDAS = [
  { canonico: 'Volkswagen', regex: /\b(volkswagen|vw)\b/i },
  { canonico: 'Chevrolet', regex: /\b(general\s+motors|chevrolet|gm)\b/i },
  { canonico: 'Fiat', regex: /\bfiat\b/i },
  { canonico: 'Ford', regex: /\bford\b/i },
  { canonico: 'Renault', regex: /\brenault\b/i },
  { canonico: 'Honda', regex: /\bhonda\b/i },
  { canonico: 'Toyota', regex: /\btoyota\b/i },
  { canonico: 'Hyundai', regex: /\bhyundai\b/i },
  { canonico: 'Peugeot', regex: /\bpeugeot\b/i },
  { canonico: 'Citroën', regex: /\bcitro[eë]n\b/i },
  { canonico: 'Nissan', regex: /\bnissan\b/i },
  { canonico: 'Mitsubishi', regex: /\bmitsubishi\b/i },
  { canonico: 'Mercedes-Benz', regex: /\bmercedes[-\s]?benz\b|\bmb\b/i },
  { canonico: 'Kia', regex: /\bkia\b/i },
  { canonico: 'Jeep', regex: /\bjeep\b/i },
  { canonico: 'Audi', regex: /\baudi\b/i },
  { canonico: 'BMW', regex: /\bbmw\b/i },
  { canonico: 'Suzuki', regex: /\bsuzuki\b/i },
  { canonico: 'Scania', regex: /\bscania\b/i },
  { canonico: 'Volvo', regex: /\bvolvo\b/i },
  { canonico: 'Iveco', regex: /\biveco\b/i },
  { canonico: 'Chery', regex: /\b(caoa\s+)?chery\b/i },
  { canonico: 'Dodge', regex: /\bdodge\b/i },
  { canonico: 'Land Rover', regex: /\bland\s+rover\b/i },
  { canonico: 'Agrale', regex: /\bagrale\b/i },
  { canonico: 'DAF', regex: /\bdaf\b/i },
  { canonico: 'MAN', regex: /\bman\b/i },
  { canonico: 'JAC', regex: /\bjac\b/i }
];

const MODELOS_FALLBACK_TITULO = [
  { montadora: 'Volkswagen', regex: /\b(gol|voyage|saveiro|parati|fox|spacefox|polo|virtus|golf|jetta|up|kombi|santana|amarok|fusca|constellation)\b/i },
  { montadora: 'Fiat', regex: /\b(palio|uno|siena|strada|toro|fiorino|mobi|argo|cronos|ducato|doblo|punto|stilo|idea|tempra|elba|premio)\b/i },
  { montadora: 'Chevrolet', regex: /\b(corsa|classic|celta|onix|prisma|astra|vectra|montana|s10|blazer|spin|cobalt|kadett|monza|cruze|agile|meriva|zafira)\b/i },
  { montadora: 'Ford', regex: /\b(ka|fiesta|ecosport|focus|ranger|courier|escort|fusion|f-?250|f-?1000|cargo)\b/i },
  { montadora: 'Hyundai', regex: /\b(hb20|creta|tucson|ix35|i30|hr|azera|santa\s+f[eé])\b/i },
  { montadora: 'Toyota', regex: /\b(corolla|hilux|etios|yaris|sw4|rav4|bandeirante)\b/i },
  { montadora: 'Renault', regex: /\b(kwid|sandero|logan|duster|clio|master|kangoo|megane|scenic|fluence|captur)\b/i },
  { montadora: 'Honda', regex: /\b(civic|fit|city|hr-?v|cr-?v|accord)\b/i },
  { montadora: 'Peugeot', regex: /\b(206|207|208|307|308|2008|3008|partner|boxer|expert)\b/i },
  { montadora: 'Citroën', regex: /\b(c3|c4|aircross|berlingo|jumper|jumpy|xsara|picasso)\b/i },
  { montadora: 'Nissan', regex: /\b(march|versa|kicks|frontier|sentra|tiida|livina)\b/i }
];

function expandirAno2Digitos(yy) {
  const n = parseInt(yy, 10);
  if (Number.isNaN(n)) return null;
  return n >= 50 ? 1900 + n : 2000 + n;
}

function extrairAnosDoTexto(texto) {
  const str = String(texto || '');

  // Padrão Wake completo: "2004 a 2018" ou "2004/2018" ou "2004 até 2018"
  const m4 = str.match(/\b(19\d{2}|20\d{2})\s*(?:a|at[eé]|\/|-)\s*(19\d{2}|20\d{2})\b/i);
  if (m4) return `${m4[1]} a ${m4[2]}`;

  // Padrão "após 2012" / "a partir de 2012"
  const mApos4 = str.match(/\b(?:ap[oó]s|ap\.?|a\s+partir\s+de)\s*(19\d{2}|20\d{2})\b/i);
  if (mApos4) return `${mApos4[1]} a 2026`;

  // Padrão APK curto: "96A01", "08 A 16", "94/05"
  const m2 = str.match(/\b(\d{2})\s*(?:a|[àá]|\/)\s*(\d{2})\b/i);
  if (m2) {
    const a1 = expandirAno2Digitos(m2[1]);
    const a2 = expandirAno2Digitos(m2[2]);
    if (a1 && a2 && a2 >= a1) return `${a1} a ${a2}`;
  }

  // Padrão APK "AP08", "AP 14", "APOS 12"
  const mApos2 = str.match(/\b(?:ap[oó]s|ap)\s*(\d{2})\b/i);
  if (mApos2) {
    const a1 = expandirAno2Digitos(mApos2[1]);
    if (a1) return `${a1} a 2026`;
  }

  // Ano único de 4 dígitos (ex: "2013")
  const mUnico = str.match(/\b(19[6-9]\d|20[0-2]\d)\b/);
  if (mUnico) return `${mUnico[1]} a ${mUnico[1]}`;

  return '';
}

function extrairAplicacaoDoNomeWake(nomeWake) {
  const texto = String(nomeWake || '').trim();
  if (!texto) return null;

  for (const mont of MONTADORAS_CONHECIDAS) {
    const match = texto.match(mont.regex);
    if (!match) continue;

    const resto = texto.slice(match.index + match[0].length).trim();
    const anos = extrairAnosDoTexto(resto) || extrairAnosDoTexto(texto);

    // O modelo é tudo o que fica entre a montadora e o ano
    let modelo = resto
      .replace(/\b(19\d{2}|20\d{2})\s*(?:a|at[eé]|\/|-)\s*(19\d{2}|20\d{2})\b.*/i, '')
      .replace(/\b(19[6-9]\d|20[0-2]\d)\b.*/i, '')
      .replace(/\b(?:ap[oó]s|a\s+partir\s+de)\b.*/i, '')
      .replace(/\b(direito|esquerdo|dianteiro|traseiro|dir|esq|d\/e)\b/gi, '')
      .replace(/[-,/]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!modelo || modelo.length < 2) return null;

    // Limita modelos muito longos mantendo clareza (ex: até 4 palavras)
    modelo = modelo.split(' ').slice(0, 4).join(' ');

    return {
      montadora: mont.canonico,
      modelo,
      anos: anos || '2000 a 2026'
    };
  }

  return null;
}

function extrairAplicacaoFallbackTitulo(titulo) {
  const str = String(titulo || '');
  const anos = extrairAnosDoTexto(str) || '2000 a 2026';
  const apps = [];

  for (const item of MODELOS_FALLBACK_TITULO) {
    const m = str.match(item.regex);
    if (m) {
      const mod = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      apps.push({ montadora: item.montadora, modelo: mod, anos });
    }
  }
  return apps;
}

async function localizarPlanilhaWake() {
  for (const pasta of PASTAS_PLANILHAS_CANDIDATAS) {
    let arquivos = [];
    try {
      arquivos = (await fs.readdir(pasta)).filter(f => /\.(xlsx|xls|csv)$/i.test(f) && !f.startsWith('~$'));
    } catch {
      continue;
    }

    for (const arq of arquivos) {
      const caminho = path.join(pasta, arq);
      const wb = XLSX.readFile(caminho);
      const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      if (linhas.length > 0 && 'ProdutoId' in linhas[0] && 'SKU' in linhas[0] && 'Nome' in linhas[0]) {
        return { caminho, nomeArquivo: arq, linhas };
      }
    }
  }
  throw new Error('Planilha exportada da Wake (ProdutoId, SKU, Nome) não encontrada em ./planilhas nem em ./dados/planilhas.');
}

async function executarEnriquecimento() {
  const { nomeArquivo, linhas } = await localizarPlanilhaWake();
  console.log(`📑 Planilha Wake carregada: "${nomeArquivo}" (${linhas.length} linhas)`);

  // Indexa todas as aplicações por SKU base (ex: 10112, 10112.1, 10112.2 -> "10112")
  const mapaAplicacoesWake = new Map();

  for (const row of linhas) {
    const skuBruto = String(row.SKU || '').trim();
    const codBase = skuBruto.split('.')[0].replace(/\D/g, '');
    if (!codBase) continue;

    const app = extrairAplicacaoDoNomeWake(row.Nome);
    if (!app) continue;

    if (!mapaAplicacoesWake.has(codBase)) mapaAplicacoesWake.set(codBase, new Map());
    const chaveUnica = `${app.montadora}|${app.modelo.toLowerCase()}|${app.anos}`;
    mapaAplicacoesWake.get(codBase).set(chaveUnica, app);
  }

  console.log(`🚗 Aplicações veiculares mapeadas na Wake: ${mapaAplicacoesWake.size} SKUs base.\n`);

  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));

  let enriquecidosPelaWake = 0;
  let enriquecidosPeloTitulo = 0;
  let categoriasCorrigidas = 0;
  const montadorasEncontradas = new Set();

  for (const prod of catalogo) {
    const codBase = String(prod.codprodBase || prod.sku || '').replace(/^K/i, '').split('-')[0].replace(/\D/g, '');

    // 1. Corrige slug 'borrachas' -> 'mangueiras' para casar com o dicionarioCategorias do app.js
    if (prod.categoria === 'borrachas' || prod.categoriaSlug === 'borrachas') {
      prod.categoria = 'mangueiras';
      prod.categoriaSlug = 'mangueiras';
      categoriasCorrigidas++;
    } else if (!prod.categoriaSlug && prod.categoria) {
      prod.categoriaSlug = prod.categoria;
    }

    // 2. Injeta aplicações reais (Wake -> Fallback Título)
    const appsWake = mapaAplicacoesWake.get(codBase);
    if (appsWake && appsWake.size > 0) {
      prod.aplicacao = [...appsWake.values()].slice(0, 15);
      enriquecidosPelaWake++;
    } else {
      const appsTitulo = extrairAplicacaoFallbackTitulo(prod.titulo);
      if (appsTitulo.length > 0) {
        prod.aplicacao = appsTitulo;
        enriquecidosPeloTitulo++;
      }
    }

    if (prod.estoque > 0 && Array.isArray(prod.aplicacao)) {
      prod.aplicacao.forEach(a => montadorasEncontradas.add(a.montadora));
    }
  }

  // Escrita atômica no dist/data/catalogo.json
  const tempPath = `${CAMINHO_CATALOGO}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(catalogo, null, 2), 'utf8');
  await fs.rename(tempPath, CAMINHO_CATALOGO);

  console.log('========================================================================');
  console.log(`✅ Enriquecidos via variantes da Wake:      ${enriquecidosPelaWake} produtos`);
  console.log(`🧩 Enriquecidos via parser de título APK:   ${enriquecidosPeloTitulo} produtos`);
  console.log(`🔧 Slugs 'borrachas' -> 'mangueiras':       ${categoriasCorrigidas} produtos ajustados`);
  console.log(`🚘 Montadoras ativas no Filtro Cascata:     ${montadorasEncontradas.size} (${[...montadorasEncontradas].sort().join(', ')})`);
  console.log('========================================================================');
  console.log('💾 dist/data/catalogo.json atualizado via escrita atômica!');
}

executarEnriquecimento().catch(err => {
  console.error('❌ Erro no enriquecimento:', err.message);
  process.exit(1);
});