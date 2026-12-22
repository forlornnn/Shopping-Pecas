// scripts/gerar-protecao-kgf.mjs
// Gera dados/protecao_kgf_skus.json a partir da Controle_Estoque*.xlsx mais recente
// Blinda os SKUs físicos da KGF e anúncios do Mercado Livre contra sobrescrita no enviar-estoque-wake.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const SAIDA = path.resolve('dados/protecao_kgf_skus.json');

// Se você listar no painel do Mercado Livre algum SKU ativo/pausado que NÃO está na planilha da KGF, adicione aqui:
const SKUS_EXTRAS_ML = [
  // '12345',
];

const PASTAS_IGNORADAS = new Set(['node_modules', '.git', 'dist', '_backups', '_backup_imagens_originais']);

const args = process.argv.slice(2);
const extrairFlag = (nome) => {
  const idx = args.findIndex((a) => a === nome || a.startsWith(`${nome}=`));
  if (idx === -1) return null;
  if (args[idx].startsWith(`${nome}=`)) return args[idx].slice(nome.length + 1).trim();
  if (idx + 1 < args.length && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
  return null;
};

const argPlanilha = extrairFlag('--planilha');
const argExtras = extrairFlag('--extras');

async function listarPlanilhasEstoque(dir, encontrados = [], profundidade = 0) {
  if (profundidade > 4) return encontrados;
  try {
    const entradas = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entradas) {
      if (e.name.startsWith('~$')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (PASTAS_IGNORADAS.has(e.name)) continue;
        await listarPlanilhasEstoque(full, encontrados, profundidade + 1);
      } else if (/Controle_Estoque.*\.xlsx$/i.test(e.name)) {
        const stat = await fs.stat(full);
        encontrados.push({ full, mtimeMs: stat.mtimeMs });
      }
    }
  } catch {
    // pasta inexistente
  }
  return encontrados;
}

async function localizarPlanilhaOficial() {
  if (argPlanilha) {
    const abs = path.resolve(argPlanilha);
    await fs.access(abs);
    return abs;
  }
  const candidatos = [];
  for (const pasta of [path.resolve('planilhas'), path.resolve('dados'), path.resolve('.')]) {
    await listarPlanilhasEstoque(pasta, candidatos);
  }
  const unicos = [...new Map(candidatos.map((c) => [c.full, c])).values()]
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return unicos[0]?.full || null;
}

async function main() {
  const arq = await localizarPlanilhaOficial();
  if (!arq) {
    throw new Error('Nenhuma Controle_Estoque*.xlsx encontrada em planilhas/, dados/ ou raiz (use --planilha=arquivo.xlsx).');
  }

  const wb = XLSX.readFile(arq);
  const nomeAba = wb.SheetNames.find((n) => /Controle_Estoque/i.test(n)) || wb.SheetNames[0];
  const matriz = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { header: 1, defval: '' });

  const skusPlanilha = new Set();
  for (let i = 5; i < matriz.length; i++) {
    const celula = String(matriz[i][0] ?? '').replace(/\.0$/, '').trim();
    if (/^\d{4,7}$/.test(celula)) {
      skusPlanilha.add(celula);
    }
  }

  const extrasCli = argExtras
    ? argExtras.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const extrasFinais = [...new Set([...SKUS_EXTRAS_ML.map((s) => String(s).trim()), ...extrasCli])].filter(Boolean);
  const todos = [...new Set([...skusPlanilha, ...extrasFinais])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

  const payload = {
    geradoEm: new Date().toISOString(),
    finalidade: 'Protege o estoque físico da KGF e anúncios do Mercado Livre contra sobrescrita pelo robô Universal -> Wake',
    total: todos.length,
    daPlanilhaKgf: skusPlanilha.size,
    extrasMl: extrasFinais.length,
    origemPlanilha: `${path.relative(process.cwd(), arq)} (aba "${nomeAba}")`,
    skus: todos,
  };

  await fs.mkdir(path.dirname(SAIDA), { recursive: true });
  await fs.writeFile(SAIDA, JSON.stringify(payload, null, 2), 'utf8');

  console.log(`✅ Blindagem salva em: ${path.relative(process.cwd(), SAIDA)} (${todos.length} SKUs protegidos)`);
  console.log(`   • Planilha KGF: ${skusPlanilha.size} SKUs (${payload.origemPlanilha})`);
  console.log(`   • Extras ML:    ${extrasFinais.length}`);
  console.log(`   • SKUs:         ${todos.join(', ')}`);
}

main().catch((err) => {
  console.error('❌ Erro ao gerar proteção KGF:', err.message);
  process.exit(1);
});