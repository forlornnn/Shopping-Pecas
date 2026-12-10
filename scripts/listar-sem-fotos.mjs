import fs from 'node:fs/promises';
import path from 'node:path';

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS = path.resolve('./dist/images/produtos');
const SAIDA_HTML = path.resolve('./dados/pendentes_fotos.html');

async function arquivoExiste(caminho) {
  try { await fs.access(caminho); return true; } catch { return false; }
}

async function main() {
  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const pendentes = [];
  const vistos = new Set();

  for (const item of catalogo) {
    if (!item.ativo || Number(item.estoque) <= 0) continue;
    const cod = String(item.codprodBase || item.sku)
      .replace(/^K/i, '')
      .split('-')[0]
      .replace(/\D/g, '');

    if (!cod || vistos.has(cod)) continue;
    vistos.add(cod);

    const temWebp = await arquivoExiste(path.join(PASTA_IMAGENS, `${cod}.webp`));
    if (!temWebp) {
      pendentes.push({
        Cod_APK: cod,
        SKU_Loja: item.sku,
        Onda: item.onda || 1,
        Titulo: String(item.titulo || '').slice(0, 60)
      });
    }
  }

  console.log(`\n🔎 Total de códigos base ativos SEM .webp: ${pendentes.length}\n`);
  console.table(pendentes);
  console.log('📋 Lista pura de códigos (para salvar como {codigo}.jpg):');
  console.log(pendentes.map(p => p.Cod_APK).join(', '));

  const linhasHtml = pendentes.map((p, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${p.Cod_APK}</strong></td>
      <td>${p.SKU_Loja}</td>
      <td>Onda ${p.Onda}</td>
      <td>${p.Titulo}</td>
      <td>
        <button onclick="navigator.clipboard.writeText('${p.Cod_APK}')">Copiar ${p.Cod_APK}</button>
        <a target="_blank" href="https://www.google.com/search?q=site:universalautomotive.com.br+${p.Cod_APK}">Buscar na Universal ↗</a>
      </td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Fotos Pendentes (${pendentes.length})</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 13px; }
  th { background: #0f172a; color: #fff; }
  button { padding: 4px 8px; cursor: pointer; margin-right: 8px; }
  a { color: #dc2626; font-weight: 700; text-decoration: none; }
</style></head>
<body>
  <h2>Fotos Pendentes (${pendentes.length} itens) — Salvar em <code>dist/images/produtos/{Cod_APK}.jpg</code></h2>
  <table><thead><tr><th>#</th><th>Cód. Base</th><th>SKU Loja</th><th>Origem</th><th>Título</th><th>Ações</th></tr></thead>
  <tbody>${linhasHtml}</tbody></table>
</body></html>`;

  await fs.mkdir(path.dirname(SAIDA_HTML), { recursive: true });
  await fs.writeFile(SAIDA_HTML, html, 'utf8');
  console.log(`\n✅ Checklist clicável salvo em: ${path.relative(process.cwd(), SAIDA_HTML)}\n`);
}

main().catch(err => console.error('❌ Erro:', err.message));