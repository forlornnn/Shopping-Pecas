// scripts/gerar-protecao-ml.mjs
// Gera dados/protecao_kgf_skus.json (SKUs intocáveis: anúncios do Mercado Livre + saldo físico KGF/Mailton)
import fs from 'node:fs/promises';
import path from 'node:path';

const SAIDA = path.resolve('dados/protecao_kgf_skus.json');

// Se você ver na aba "Anúncios" do Mercado Livre algum SKU extra que NÃO está na planilha de estoque, adicione aqui:
const SKUS_EXTRAS_ML = [
  // '12345',
];

const PASTAS_IGNORADAS = new Set(['node_modules', '.git', 'dist', '_backups', '_backup_imagens_originais']);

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

async function extrairSkusPlanilha() {
  const xlsxMod = await import('xlsx').catch(() => null);
  const XLSX = xlsxMod?.default || xlsxMod;
  if (!XLSX) throw new Error('Pacote "xlsx" não instalado.');

  const candidatos = [];
  for (const pasta of [path.resolve('planilhas'), path.resolve('dados'), path.resolve('.')]) {
    await listarPlanilhasEstoque(pasta, candidatos);
  }
  // Remove duplicados e pega o arquivo modificado mais recentemente
  const unicos = [...new Map(candidatos.map((c) => [c.full, c])).values()].sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (unicos.length === 0) {
    return { skus: [], origem: 'Nenhuma planilha Controle_Estoque*.xlsx encontrada no projeto' };
  }

  const arq = unicos[0].full;
  const wb = XLSX.readFile(arq);
  const nomeAba = wb.SheetNames.find((n) => /Controle_Estoque/i.test(n)) || wb.SheetNames[0];
  const matriz = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { header: 1, defval: '' });

  const skus = new Set();
  for (const row of matriz) {
    const celula = String(row[0] ?? '').replace(/\.0$/, '').trim();
    // Pega códigos numéricos de 4 a 7 dígitos da coluna A (SKU)
    if (/^\d{4,7}$/.test(celula)) skus.add(celula);
  }

  return {
    skus: [...skus],
    origem: `${path.relative(process.cwd(), arq)} (aba "${nomeAba}")`,
  };
}

async function main() {
  const plan = await extrairSkusPlanilha();
  const todos = [...new Set([...plan.skus, ...SKUS_EXTRAS_ML.map((s) => String(s).trim())])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

  const payload = {
    geradoEm: new Date().toISOString(),
    finalidade: 'Protege anúncios ativos/pausados no Mercado Livre (via AnyMarket) e saldo físico KGF/Mailton',
    total: todos.length,
    origemPlanilha: plan.origem,
    skus: todos,
  };

  await fs.mkdir(path.dirname(SAIDA), { recursive: true });
  await fs.writeFile(SAIDA, JSON.stringify(payload, null, 2), 'utf8');

  console.log(`✅ Proteção gerada em dados/protecao_kgf_skus.json (${todos.length} SKUs protegidos).`);
  console.log(`   • Origem: ${plan.origem}`);
  console.log(`   • SKUs: ${todos.join(', ')}`);
}

main().catch((err) => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});