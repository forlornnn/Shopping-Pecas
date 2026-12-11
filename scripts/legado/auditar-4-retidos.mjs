import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const ALVOS = ['37173', '37175', '36828', '37854', '94083'];

const CANDIDATOS_ONDA1 = [
  './dados/planilhas/Catalogo_Mestre_Onda1_Shopping_Pecas_APK.xlsx',
  './planilhas/Catalogo_Mestre_Onda1_Shopping_Pecas_APK.xlsx'
];
const CANDIDATOS_CACHE = [
  './dados/cache/_cache_saldos_universal.json',
  './_cache_saldos_universal.json'
];
const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas'];

async function primeiroExistente(lista) {
  for (const p of lista) {
    try { await fs.access(path.resolve(p)); return path.resolve(p); } catch {}
  }
  return null;
}

async function localizarWake() {
  for (const pasta of PASTAS_PLANILHAS) {
    try {
      const arqs = (await fs.readdir(path.resolve(pasta))).filter(f => /\.(xlsx|xls|csv)$/i.test(f) && !f.startsWith('~$'));
      for (const arq of arqs) {
        const full = path.join(path.resolve(pasta), arq);
        const wb = XLSX.readFile(full);
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        if (rows.length && 'ProdutoId' in rows[0] && 'SKU' in rows[0] && 'Nome' in rows[0]) return rows;
      }
    } catch {}
  }
  return [];
}

async function main() {
  const arqOnda1 = await primeiroExistente(CANDIDATOS_ONDA1);
  const arqCache = await primeiroExistente(CANDIDATOS_CACHE);
  const wakeRows = await localizarWake();

  const saldos = arqCache ? JSON.parse(await fs.readFile(arqCache, 'utf8')).saldos || {} : {};

  let onda1Rows = [];
  if (arqOnda1) {
    const wb = XLSX.readFile(arqOnda1);
    const sheet = wb.Sheets['Catalogo_Onda1_Consolidado'] || wb.Sheets[wb.SheetNames[0]];
    const mat = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const idx = mat.findIndex(r => r.some(c => String(c).trim() === 'Cod_APK_Base'));
    if (idx !== -1) {
      const headers = mat[idx].map(h => String(h).trim());
      onda1Rows = mat.slice(idx + 1).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
    }
  }

  for (const cod of ALVOS) {
    const regOnda1 = onda1Rows.find(r => String(r.Cod_APK_Base || '').replace(/\D/g, '') === cod);
    const regWake = wakeRows.filter(r => String(r.SKU || '').split('.')[0].replace(/\D/g, '') === cod);
    const saldoApi = saldos[cod] ?? 'N/D';

    console.log('\n====================================================================');
    console.log(`🔎 CÓDIGO APK: ${cod} | Saldo API Universal: ${saldoApi}`);
    if (regOnda1) {
      console.log(`   [Onda 1] SKU_Loja: ${regOnda1.SKU_Loja} | Qtd_Kit: ${regOnda1.Qtd_no_Kit} | Preço Final: R$ ${regOnda1.Preco_Venda_Final}`);
      console.log(`   [Onda 1] Título:   ${regOnda1.Titulo_Comercial_SEO}`);
      console.log(`   [Onda 1] Alerta:   ${regOnda1.Alerta_Auditoria_Onda1 || 'Nenhum'}`);
    } else {
      console.log('   [Onda 1] Não consta diretamente na aba Onda 1 (conferência auxiliar)');
    }

    if (regWake.length > 0) {
      console.log(`   [Wake]   ${regWake.length} variante(s) encontrada(s) — Exemplo:`);
      regWake.slice(0, 2).forEach(w => {
        console.log(`            SKU=${w.SKU} | PrecoPor=${w.PrecoPor} | Marca=${w['Marca/Fabricante']} | Nome=${w.Nome}`);
      });
    } else {
      console.log('   [Wake]   Não encontrado no Excel exportado da Wake');
    }
  }
  console.log('\n====================================================================\n');
}

main().catch(e => console.error('❌ Erro:', e.message));