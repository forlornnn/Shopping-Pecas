// scripts/gerar-quarentena.mjs
// Consolida os 17 SKUs retidos das Ondas 1–3 + quarentena da Onda 4 (LISTA APK NOV_FOB.xlsx)
import fs from 'node:fs/promises';
import path from 'node:path';

const SAIDA = path.resolve('dados/quarentena_skus.json');

// 17 SKUs auditados e bloqueados definitivamente (Onda 1: 4 | Onda 2: 2 | Onda 3: 11)
const QUARENTENA_ONDAS_1_A_3 = [
  '37173', '36828', '37854', '94083', // Onda 1
  '21016', '41057',                   // Onda 2
  '21634', '37042', '37060', '37314', '37797', '39274', '39275', '21673', '21681', '38140', '50506', // Onda 3
];

const PASTAS_IGNORADAS = new Set(['node_modules', '.git', 'dist', '_backups', '_backup_imagens_originais']);

async function encontrarArquivo(dir, regex, profundidade = 0) {
  if (profundidade > 4) return null;
  try {
    const entradas = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entradas) {
      if (e.name.startsWith('~$')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (PASTAS_IGNORADAS.has(e.name)) continue;
        const achado = await encontrarArquivo(full, regex, profundidade + 1);
        if (achado) return achado;
      } else if (regex.test(e.name)) {
        return full;
      }
    }
  } catch {
    // pasta inexistente
  }
  return null;
}

function normalizar(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

async function extrairQuarentenaOnda4() {
  const xlsxMod = await import('xlsx').catch(() => null);
  const XLSX = xlsxMod?.default || xlsxMod;
  if (!XLSX) return { skus: [], origem: 'pacote xlsx não instalado' };

  const pastasBusca = [
    path.resolve('planilhas'),
    path.resolve('dados'),
    path.resolve('.'),
  ];

  let arqApk = null;
  for (const pasta of pastasBusca) {
    arqApk = await encontrarArquivo(pasta, /LISTA.*APK.*\.xlsx$/i);
    if (arqApk) break;
  }

  if (!arqApk) return { skus: [], origem: 'LISTA APK não encontrada em planilhas/, dados/ ou raiz' };

  const wb = XLSX.readFile(arqApk);
  const nomeAba =
    wb.SheetNames.find((n) => /TABELA|UNIVERSAL|APK/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[nomeAba];
  const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Detecta automaticamente a linha de cabeçalho (esperado: linha 5 -> índice 4)
  let idxHeader = -1;
  let colCod = -1, colDesc = -1, colUn = -1, colPreco = -1;

  for (let i = 0; i < Math.min(20, matriz.length); i++) {
    const linha = matriz[i].map(normalizar);
    const c = linha.findIndex((h) => h.includes('CODIGO PRODUTO') || h === 'CODPROD');
    if (c !== -1) {
      idxHeader = i;
      colCod = c;
      colDesc = linha.findIndex((h) => h.includes('DESCRICAO'));
      colUn = linha.findIndex((h) => h === 'UNIDADE' || h === 'UN');
      colPreco = linha.findIndex((h) => h === 'PRECO' || h === 'PRECO FOB');
      break;
    }
  }

  if (idxHeader === -1) {
    return { skus: [], origem: `Cabeçalho não encontrado em ${path.basename(arqApk)}` };
  }

  const bloqueados = new Set();
  for (let i = idxHeader + 1; i < matriz.length; i++) {
    const row = matriz[i];
    const cod = String(row[colCod] ?? '').replace(/\.0$/, '').trim();
    if (!cod || !/^\d+$/.test(cod)) continue;

    const desc = normalizar(row[colDesc]);
    const un = normalizar(row[colUn]);
    const preco = Number(String(row[colPreco] ?? '').replace(',', '.'));

    const ehCatalogoDisplay = /\b(CATAL|CATALOGO|DISPLAY|EXPOSITOR|BANNER)\b/.test(desc);
    const ehPrecoAnomalo = Number.isNaN(preco) || preco <= 0.10;
    const ehRoloMetro =
      un === 'MT' ||
      un === 'RO' ||
      un === 'M2' ||
      /\b(RL\s*C?\/?\s*\d+|ROLO\s*C?\/?\s*\d+|\d+\s*MTS?)\b/.test(desc);

    if (ehCatalogoDisplay || ehPrecoAnomalo || ehRoloMetro) {
      bloqueados.add(cod);
    }
  }

  return {
    skus: [...bloqueados],
    origem: `${path.relative(process.cwd(), arqApk)} (aba "${nomeAba}", cabeçalho linha ${idxHeader + 1})`,
  };
}

async function main() {
  const onda4 = await extrairQuarentenaOnda4();
  const todos = [...new Set([...QUARENTENA_ONDAS_1_A_3, ...onda4.skus])].sort((a, b) =>
    a.localeCompare(b, 'pt-BR', { numeric: true })
  );

  const payload = {
    geradoEm: new Date().toISOString(),
    total: todos.length,
    ondas1a3: QUARENTENA_ONDAS_1_A_3.length,
    onda4Detectados: onda4.skus.length,
    origemOnda4: onda4.origem,
    skus: todos,
  };

  await fs.mkdir(path.dirname(SAIDA), { recursive: true });
  await fs.writeFile(SAIDA, JSON.stringify(payload, null, 2), 'utf8');

  console.log(`✅ Quarentena gerada em dados/quarentena_skus.json (${todos.length} SKUs bloqueados).`);
  console.log(`   • Ondas 1–3: ${QUARENTENA_ONDAS_1_A_3.length} | Onda 4: ${onda4.skus.length} (${onda4.origem})`);
}

main().catch((err) => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});