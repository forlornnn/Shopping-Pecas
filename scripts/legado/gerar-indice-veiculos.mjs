import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const CAMINHO_ONDA4 = path.resolve('./dados/onda4_manifesto.json');
const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas', './'];
const SAIDA_INDICE = path.resolve('./dist/data/indice-veiculos.json');

const ANO_ATUAL = new Date().getFullYear();

const MONTADORAS = [
  { chave: 'volkswagen',    nome: 'Volkswagen',     grupo: 'leve',   rx: /\b(volkswagen|vw)\b/i },
  { chave: 'chevrolet',     nome: 'Chevrolet (GM)', grupo: 'leve',   rx: /\b(chevrolet|general\s+motors|gm)\b/i },
  { chave: 'fiat',          nome: 'Fiat',           grupo: 'leve',   rx: /\bfiat\b/i },
  { chave: 'ford',          nome: 'Ford',           grupo: 'leve',   rx: /\bford\b/i },
  { chave: 'renault',       nome: 'Renault',        grupo: 'leve',   rx: /\brenault\b/i },
  { chave: 'hyundai',       nome: 'Hyundai',        grupo: 'leve',   rx: /\bhyundai\b/i },
  { chave: 'toyota',        nome: 'Toyota',         grupo: 'leve',   rx: /\btoyota\b/i },
  { chave: 'honda',         nome: 'Honda',          grupo: 'leve',   rx: /\bhonda\b/i },
  { chave: 'jeep',          nome: 'Jeep',           grupo: 'leve',   rx: /\bjeep\b/i },
  { chave: 'nissan',        nome: 'Nissan',         grupo: 'leve',   rx: /\bnissan\b/i },
  { chave: 'peugeot',       nome: 'Peugeot',        grupo: 'leve',   rx: /\bpeugeot\b/i },
  { chave: 'citroen',       nome: 'Citroën',        grupo: 'leve',   rx: /\bcitro[eë]n\b/i },
  { chave: 'mitsubishi',    nome: 'Mitsubishi',     grupo: 'leve',   rx: /\bmitsubishi\b/i },
  { chave: 'kia',           nome: 'Kia',            grupo: 'leve',   rx: /\bkia\b/i },
  { chave: 'audi',          nome: 'Audi',           grupo: 'leve',   rx: /\baudi\b/i },
  { chave: 'bmw',           nome: 'BMW',            grupo: 'leve',   rx: /\bbmw\b/i },
  { chave: 'suzuki',        nome: 'Suzuki',         grupo: 'leve',   rx: /\bsuzuki\b/i },
  { chave: 'caoa-chery',    nome: 'CAOA Chery',     grupo: 'leve',   rx: /\b(caoa\s*chery|chery)\b/i },
  { chave: 'land-rover',    nome: 'Land Rover',     grupo: 'leve',   rx: /\bland\s+rover\b/i },
  { chave: 'troller',       nome: 'Troller',        grupo: 'leve',   rx: /\btroller\b/i },
  { chave: 'mercedes-benz', nome: 'Mercedes-Benz',  grupo: 'pesada', rx: /\b(mercedes[\s-]?benz|m\.?\s*benz|mb)\b/i },
  { chave: 'scania',        nome: 'Scania',         grupo: 'pesada', rx: /\bscania\b/i },
  { chave: 'volvo',         nome: 'Volvo',          grupo: 'pesada', rx: /\bvolvo\b/i },
  { chave: 'iveco',         nome: 'Iveco',          grupo: 'pesada', rx: /\biveco\b/i },
  { chave: 'man',           nome: 'MAN',            grupo: 'pesada', rx: /\bman\b/i },
  { chave: 'daf',           nome: 'DAF',            grupo: 'pesada', rx: /\bdaf\b/i },
  { chave: 'agrale',        nome: 'Agrale',         grupo: 'pesada', rx: /\bagrale\b/i },
  { chave: 'marcopolo',     nome: 'Marcopolo',      grupo: 'pesada', rx: /\bmarcopolo\b/i },
  { chave: 'volare',        nome: 'Volare',         grupo: 'pesada', rx: /\bvolare\b/i }
];

const MODELOS_LIXO_RX = /^(todos|consultar|caminh[oõ]es|utilit[aá]rios|[oô]nibus|linha\s+pesada|alfa\s+romeo|sem\s+friso|com\s+friso|importado|geral|universal|original|dianteir[oa]|traseir[oa]|direit[oa]|esquerd[oa])$/i;

function ano4Digitos(v) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return null;
  if (n >= 1950 && n <= ANO_ATUAL + 1) return n;
  if (n < 100) return n <= 30 ? 2000 + n : 1900 + n;
  return null;
}

function expandirAnos(texto) {
  const t = String(texto || '').trim();
  if (!t || /todos|universal/i.test(t)) return [];

  let ini = null, fim = null;
  const mInt = t.match(/\b(\d{2,4})\s*(?:a|até|ate|-|\/)\s*(\d{2,4})\b/i) || t.match(/\b(\d{2})A(\d{2})\b/i);
  const mAp = t.match(/(?:ap[oó]s?|em\s*diante)\s*(\d{2,4})\b/i) || t.match(/\b(\d{2,4})\s*(?:em\s*diante|\+)/i);

  if (mInt) {
    ini = ano4Digitos(mInt[1]);
    fim = ano4Digitos(mInt[2]);
  } else if (mAp) {
    ini = ano4Digitos(mAp[1]);
    fim = ANO_ATUAL;
  } else {
    const soltos = [...t.matchAll(/\b(19[5-9]\d|20[0-2]\d)\b/g)].map(m => parseInt(m[1], 10));
    return [...new Set(soltos)].filter(a => a >= 1950 && a <= ANO_ATUAL + 1);
  }

  if (!ini || !fim) return [];
  if (ini > fim) [ini, fim] = [fim, ini];
  if (ini < 1950 || fim > ANO_ATUAL + 1) return [];

  const anos = [];
  for (let a = fim; a >= ini; a--) anos.push(a);
  return anos;
}

function limparNomeModelo(modeloBruto, montInfo) {
  let m = String(modeloBruto || '')
    .replace(/\([^)]*\)/g, ' ') // Remove "(Todos)", "(Importado Mexico)", etc.
    .replace(/\b(19\d{2}|20\d{2})\b.*$/i, '')
    .replace(/\b\d{2}\s*a\s*\d{2}\b.*$/i, '')
    .replace(/\b(?:g\s*[ivx1-8]{1,4}|gera[cç][aã]o\s*[ivx1-8]{1,4}|fase\s*[ivx1-4]{1,3}|mk\s*\d)\b/gi, ' ')
    .replace(/\b(?:hatch|sedan|furg[aã]o|pick[\s-]?up|cabine\s+(?:simples|dupla|estendida)|2p|4p|2\s*pts?|4\s*pts?|sporting|adventure|way|trekking|attractive|essence|vivace|fire|economy|mille|sx|elx|hlx|lx|ex|dx|gl|gls|gli|cl|cli|slx|gti|gts|cd|mpfi|efi|flex|turbo|diesel|4x2|4x4|sem\s+friso|com\s+friso|importado|direito|esquerdo|dianteiro|traseiro)\b/gi, ' ')
    .replace(/\b\d\.\d\b.*$/i, '') // Remove motorização (1.0, 1.6, 2.0...)
    .replace(/[\/,]+.*$/g, '')     // Se tiver "Sx / Elx", corta no separador
    .replace(/\s+/g, ' ')
    .replace(/^[-/\s.]+|[-/\s.]+$/g, '')
    .trim();

  // Remove nome da própria montadora repetido dentro do modelo (ex: "Fiat 147" -> "147")
  if (montInfo?.rx) {
    m = m.replace(montInfo.rx, '').replace(/\s+/g, ' ').trim();
  }

  // Ignora códigos numéricos de caminhão isolados (ex: 12150, 11-130, 14-170Bt, 11T) e termos lixo
  if (!m || m.length < 2 || m.length > 26) return '';
  if (MODELOS_LIXO_RX.test(m) || /consultar|sem\s+friso|friso/i.test(m)) return '';
  if (/^\d{4,6}[a-z]*$/i.test(m) || /^\d{1,2}-\d{3}[a-z]*$/i.test(m) || /^\d{1,2}t$/i.test(m)) return '';

  // Padroniza capitalização (mantém siglas curtas como HB20, HR-V, S10, C3, C4, X1, FH)
  return m
    .split(' ')
    .map(p => {
      if (/^[a-z]{1,2}\d{1,3}$/i.test(p) || /^(hb20|hr-?v|cr-?v|wr-?v|ix35|rav4|sw4|s10|l200|tr4|fh|fm|vm|f-\d+|c\d|a\d|q\d|x\d)$/i.test(p)) {
        return p.toUpperCase();
      }
      return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    })
    .join(' ');
}

function adicionarNaArvore(arvore, montInfo, modeloBruto, anosLista) {
  if (!montInfo) return;
  const modelo = limparNomeModelo(modeloBruto, montInfo);
  if (!modelo) return;

  if (!arvore[montInfo.chave]) {
    arvore[montInfo.chave] = { nome: montInfo.nome, grupo: montInfo.grupo, modelos: {} };
  }
  if (!arvore[montInfo.chave].modelos[modelo]) {
    arvore[montInfo.chave].modelos[modelo] = new Set();
  }
  for (const ano of anosLista) {
    if (ano >= 1950 && ano <= ANO_ATUAL + 1) {
      arvore[montInfo.chave].modelos[modelo].add(ano);
    }
  }
}

function extrairVeiculoDeNomeWake(nomeWake) {
  const texto = String(nomeWake || '').trim();
  for (const mont of MONTADORAS) {
    const match = texto.match(mont.rx);
    if (!match) continue;
    const depois = texto.slice(match.index + match[0].length).trim();
    if (!depois) continue;
    const anos = expandirAnos(depois);
    const modelo = depois
      .replace(/\b(?:de\s*)?(19\d{2}|20\d{2})\s*(?:a|até|-)\s*(19\d{2}|20\d{2})\b/gi, '')
      .replace(/\b(?:a|ap[oó]s?)\s*(19\d{2}|20\d{2})\b/gi, '')
      .replace(/\b(19\d{2}|20\d{2})\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return { mont, modelo, anos };
  }
  return null;
}

async function localizarWake() {
  for (const pasta of PASTAS_PLANILHAS) {
    const abs = path.resolve(pasta);
    try {
      const arq = (await fs.readdir(abs)).find(f => /ProdutoRelatorio/i.test(f) && /\.xlsx$/i.test(f) && !f.startsWith('~$'));
      if (arq) return path.join(abs, arq);
    } catch {}
  }
  return null;
}

async function main() {
  const arvore = {};
  const skusAtivos = new Set();

  const cat = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  for (const item of cat) {
    if (!item.ativo || Number(item.estoque) <= 0) continue;
    const base = String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0].replace(/\D/g, '');
    if (base) skusAtivos.add(base);

    for (const ap of (item.aplicacao || [])) {
      const mont = MONTADORAS.find(m => m.rx.test(String(ap.montadora || '')));
      if (mont) adicionarNaArvore(arvore, mont, ap.modelo, expandirAnos(ap.anos));
    }
  }

  try {
    const onda4 = JSON.parse(await fs.readFile(CAMINHO_ONDA4, 'utf8'));
    for (const item of onda4) {
      if (Number(item.estoque) > 0 && item.codprodBase) {
        skusAtivos.add(String(item.codprodBase).replace(/\D/g, ''));
      }
    }
  } catch {}

  const arqWake = await localizarWake();
  if (arqWake) {
    console.log(`📑 Extraindo veículos limpos dos ${skusAtivos.size} SKUs ativos via ${path.basename(arqWake)}...`);
    const wb = XLSX.readFile(arqWake);
    const ws = wb.Sheets['Produtos'] || wb.Sheets[wb.SheetNames[0]];
    const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const headers = mat[0].map(h => String(h).trim().toLowerCase());
    const cSku = headers.findIndex(h => h === 'sku');
    const cNome = headers.findIndex(h => h === 'nome');

    for (let i = 1; i < mat.length; i++) {
      const base = String(mat[i][cSku] || '').split('.')[0].replace(/\D/g, '');
      if (!skusAtivos.has(base)) continue;
      const extraido = extrairVeiculoDeNomeWake(mat[i][cNome]);
      if (extraido) adicionarNaArvore(arvore, extraido.mont, extraido.modelo, extraido.anos);
    }
  }

  let totalModelos = 0;
  for (const chave of Object.keys(arvore)) {
    const modelosLimpos = {};
    for (const mod of Object.keys(arvore[chave].modelos).sort((a, b) => a.localeCompare(b))) {
      const anos = [...arvore[chave].modelos[mod]].sort((a, b) => b - a);
      modelosLimpos[mod] = anos;
      totalModelos++;
    }
    arvore[chave].modelos = modelosLimpos;
  }

  const jsonMinificado = JSON.stringify(arvore);
  await fs.mkdir(path.dirname(SAIDA_INDICE), { recursive: true });
  await fs.writeFile(SAIDA_INDICE, jsonMinificado, 'utf8');

  const kb = (Buffer.byteLength(jsonMinificado, 'utf8') / 1024).toFixed(1);
  console.log('\n========================================================================');
  console.log(`✅ Índice limpo gerado: ${path.relative(process.cwd(), SAIDA_INDICE)} (${kb} KB)`);
  console.log(`🚘 Montadoras ativas:   ${Object.keys(arvore).length}`);
  console.log(`🚗 Modelos limpos:      ${totalModelos}`);
  console.log('========================================================================');
  console.log('👀 Amostra Fiat:', Object.keys(arvore.fiat?.modelos || {}).slice(0, 20));
  console.log('👀 Amostra VW:  ', Object.keys(arvore.volkswagen?.modelos || {}).slice(0, 20));
}

main().catch(err => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});