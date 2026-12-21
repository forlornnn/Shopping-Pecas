import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

// Padrão seguro: gera OCULTO (Exibir = 0). No dia da virada oficial, rode com --visivel.
const MODO_VISIVEL = process.argv.includes('--visivel');
const TAMANHO_LOTE = 2000;

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const CAMINHO_ONDA4 = path.resolve('./dados/onda4_manifesto.json');
const CAMINHO_CACHE_VTEX = path.resolve('./dados/cache/_cache_vtex_universal.json');
const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas', './'];
const PASTA_SAIDA = path.resolve('./dados/export_wake/carga_final');

// Quarentena definitiva (17 SKUs das Ondas 1–3) — nunca entra na carga oficial
const SKUS_BLOQUEADOS_AUDITORIA = new Set([
  '36828', '37173', '37854', '94083',
  '21016', '41057',
  '21634', '37042', '37060', '37314', '37797', '39274', '39275', '21673', '21681', '38140', '50506'
]);

const FALLBACK_FRETE_POR_CATEGORIA = {
  'Suspensão e Direção':   { peso: 1200, comp: 35, larg: 18, esp: 12 },
  'Palhetas e Limpadores': { peso: 320,  comp: 65, larg: 8,  esp: 5  },
  'Tampas Automotivas':    { peso: 200,  comp: 12, larg: 12, esp: 8  },
  'Mangueiras e Borrachas':{ peso: 550,  comp: 32, larg: 25, esp: 10 },
  'Elétrica e Cabine':     { peso: 500,  comp: 28, larg: 18, esp: 10 },
  'Grampos e Ferragens':   { peso: 300,  comp: 20, larg: 14, esp: 8  }
};

const soDigitos = (v) => String(v || '').replace(/\D/g, '');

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

async function localizarModeloWake() {
  for (const pasta of PASTAS_PLANILHAS) {
    const abs = path.resolve(pasta);
    try {
      const arq = (await fs.readdir(abs)).find(
        f => !f.startsWith('~$') && /\.xlsx$/i.test(f) && /ModeloImportacaoProdutos/i.test(f)
      );
      if (arq) return path.join(abs, arq);
    } catch {}
  }
  return null;
}

function formatarAplicacaoVtex(veiculos) {
  if (!Array.isArray(veiculos) || veiculos.length === 0) return '';
  const vistos = new Set();
  const linhas = [];

  for (const v of veiculos) {
    const mont = String(v.montadora || '').trim();
    const mod = String(v.modelo || '').trim();
    if (!mont || !mod) continue;

    const ger = v.geracao ? ` ${v.geracao}` : '';
    const periodo = v.de && v.ate
      ? (v.de === v.ate ? ` (${v.de})` : ` (${v.de} a ${v.ate})`)
      : (v.de ? ` (${v.de} em diante)` : '');

    const linha = `${mont} ${mod}${ger}${periodo}`.replace(/\s+/g, ' ').trim();
    if (!vistos.has(linha)) {
      vistos.add(linha);
      linhas.push(linha);
    }
    if (linhas.length >= 25) break;
  }

  return linhas.join(' | ');
}

function formatarAplicacaoLocal(aplicacao) {
  if (!Array.isArray(aplicacao) || aplicacao.length === 0) return '';
  return aplicacao
    .slice(0, 25)
    .map(a => `${a.montadora || ''} ${a.modelo || ''} ${a.anos ? `(${a.anos})` : ''}`.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' | ');
}

function montarLinhaWake119(item, vtex, cabecalhos, visivel, stats) {
  const linha = Object.fromEntries(cabecalhos.map(h => [h, '']));
  const qtdKit = Math.max(1, Number(item.qtdNoKit) || 1);
  const precoPor = Number(item.precoPor.toFixed(2));
  const precoDe = Number((precoPor * 1.15).toFixed(2));
  const fallback = FALLBACK_FRETE_POR_CATEGORIA[item.categoria] || FALLBACK_FRETE_POR_CATEGORIA['Grampos e Ferragens'];

  // 1. Peso real (multiplica pela qtd do kit; trava máxima segura de 30 kg para Correios)
  let pesoFinal = fallback.peso;
  if (vtex?.encontrado && Number(vtex.pesoGramas) > 0) {
    pesoFinal = Math.min(30000, Math.max(30, Math.round(vtex.pesoGramas * qtdKit)));
    stats.comPesoReal++;
  }

  // 2. Dimensões reais (mínimo seguro de 2 cm para evitar rejeição em tabela de frete)
  let comp = fallback.comp;
  let larg = fallback.larg;
  let esp = fallback.esp;
  if (vtex?.encontrado && vtex.dimensoes) {
    comp = Math.max(2, Number(vtex.dimensoes.comprimentoCm) || fallback.comp);
    larg = Math.max(2, Number(vtex.dimensoes.larguraCm) || fallback.larg);
    esp = Math.max(2, Number(vtex.dimensoes.espessuraCm) || fallback.esp);
    stats.comDimReal++;
  }

  // 3. EAN (somente para unitários 1x — kits montados não usam o código de barras da unidade)
  const eanValido = qtdKit === 1 && vtex?.ean && /^\d{8,14}$/.test(vtex.ean) ? vtex.ean : '';
  if (eanValido) stats.comEan++;

  // 4. Código OEM original de montadora
  const oem = vtex?.oem ? String(vtex.oem).trim() : '';
  if (oem) stats.comOem++;

  // 5. Aplicações veiculares (prioriza tabela estruturada VTEX; fallback para catálogo local)
  const appVtex = vtex?.encontrado ? formatarAplicacaoVtex(vtex.veiculos) : '';
  const appFinal = appVtex || item.aplicacaoFallback ||
    `${item.titulo} — Confirme a compatibilidade pelo código ${item.codBase} antes da instalação.`;

  // 6. Embalagem / Descrição
  const textoEmbalagem = qtdKit > 1
    ? `Kit com ${qtdKit} unidades (${item.titulo})`
    : (item.resumoEmbalagem || `01 Unidade (${item.titulo})`);

  const textoSobre =
    `${item.titulo}. Peça nova de reposição padrão original (${item.marca}). ` +
    `Conteúdo: ${textoEmbalagem}.` +
    (oem ? ` Referência Original (OEM): ${oem}.` : '') +
    ` Enviado com Nota Fiscal Eletrônica (NF-e) para CPF/CNPJ e garantia de 90 dias.`;

  const partesFicha = [
    `SKU: ${item.sku}`,
    `Código Fabricante: ${item.codBase}`,
    `Fabricante: ${item.marca}`,
    `Departamento: ${item.categoria}`,
    `Conteúdo: ${qtdKit > 1 ? `Kit ${qtdKit} peças` : '01 Unidade'}`,
    `Peso Embalado: ${pesoFinal}g`
  ];
  if (oem) partesFicha.push(`Ref. Original (OEM): ${oem}`);
  if (eanValido) partesFicha.push(`EAN: ${eanValido}`);

  // Preenchimento oficial das 119 colunas Wake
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
  linha.EAN = eanValido;
  linha.Televendas = 0;
  linha.Exibir = visivel ? 1 : 0;
  linha.Condicao = 'Novo';

  linha.Peso_GRAMAS = pesoFinal;
  linha.Comprimento_CM = comp;
  linha.Largura_CM = larg;
  linha.Espessura_CM = esp;
  linha.Estoque = item.estoque;

  linha.InformacaoProduto1 = 'Descrição';
  linha.TituloInformacao1 = 'Sobre o Produto';
  linha.ValorInformacao1 = textoSobre.slice(0, 30000);

  linha.InformacaoProduto2 = 'Aplicação';
  linha.TituloInformacao2 = 'Veículos Compatíveis';
  linha.ValorInformacao2 = appFinal.slice(0, 30000);

  linha.InformacaoProduto3 = 'Especificações';
  linha.TituloInformacao3 = 'Ficha Técnica';
  linha.ValorInformacao3 = partesFicha.join(' | ');

  return { linha, resumo: { SKU: item.sku, PrecoPor: precoPor, Estoque: item.estoque, Peso_g: pesoFinal, Dims_cm: `${comp}x${larg}x${esp}`, EAN: eanValido || '-', OEM: oem || '-' } };
}

function gravarPlanilhaWake(linhas119, cabecalhos119, caminhoSaida) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(linhas119, { header: cabecalhos119 });
  XLSX.utils.book_append_sheet(wb, ws, 'Produtos');
  XLSX.writeFile(wb, caminhoSaida);
}

async function main() {
  const arqModelo = await localizarModeloWake();
  if (!arqModelo) {
    throw new Error('ModeloImportacaoProdutos.xlsx não encontrado em ./dados/planilhas/, ./planilhas/ ou raiz.');
  }

  console.log('\n⏳ Lendo Gabarito Wake (119 cols), Ondas 1–3, Onda 4A e Cache VTEX...');

  const wbModelo = XLSX.readFile(arqModelo);
  const wsModelo = wbModelo.Sheets['Produtos'] || wbModelo.Sheets[wbModelo.SheetNames[0]];
  const cabecalhos119 = XLSX.utils.sheet_to_json(wsModelo, { header: 1, defval: '' })[0]
    .map(c => String(c).trim())
    .filter(Boolean);

  if (cabecalhos119.length !== 119 || cabecalhos119[0] !== 'SKU') {
    throw new Error(`Cabeçalho inesperado no ModeloImportacaoProdutos.xlsx (${cabecalhos119.length} colunas).`);
  }

  const catalogoLocal = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const manifestoOnda4 = JSON.parse(await fs.readFile(CAMINHO_ONDA4, 'utf8'));
  const cacheVtex = JSON.parse(await fs.readFile(CAMINHO_CACHE_VTEX, 'utf8'));

  const skusVistos = new Set();
  const listaOndas123 = [];
  const listaOnda4 = [];

  // 1. Ondas 1–3 ativas (catalogo.json)
  for (const item of catalogoLocal) {
    const codBase = soDigitos(String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0]);
    const estoque = Number(item.estoque) || 0;
    if (!item.ativo || estoque <= 0 || item.bloqueadoAuditoria || SKUS_BLOQUEADOS_AUDITORIA.has(codBase)) continue;
    if (skusVistos.has(item.sku)) continue;
    skusVistos.add(item.sku);

    const precoPor = Number(item.precoNumerico) || parseNumeroBR(item.precoAtual);
    if (precoPor < 15) continue;

    listaOndas123.push({
      sku: String(item.sku),
      codBase,
      qtdNoKit: Math.max(1, Number(item.qtdNoKit) || 1),
      titulo: String(item.titulo || '').trim(),
      marca: String(item.marca || 'Universal Automotive').trim(),
      categoria: String(item.categoria || 'Grampos e Ferragens').trim(),
      precoPor,
      estoque,
      resumoEmbalagem: item.resumoEmbalagem || '',
      aplicacaoFallback: formatarAplicacaoLocal(item.aplicacao)
    });
  }

  // 2. Onda 4A ativa (onda4_manifesto.json)
  for (const item of manifestoOnda4) {
    const codBase = soDigitos(item.codprodBase || item.sku);
    const estoque = Number(item.estoque) || 0;
    if (estoque <= 0 || SKUS_BLOQUEADOS_AUDITORIA.has(codBase)) continue;
    if (skusVistos.has(String(item.sku))) continue;
    skusVistos.add(String(item.sku));

    const precoPor = Number(item.precoPor) || 0;
    if (precoPor < 15) continue;

    listaOnda4.push({
      sku: String(item.sku),
      codBase,
      qtdNoKit: 1,
      titulo: String(item.titulo || '').trim(),
      marca: String(item.marca || 'Universal Automotive').trim(),
      categoria: String(item.categoria || 'Grampos e Ferragens').trim(),
      precoPor,
      estoque,
      resumoEmbalagem: '',
      aplicacaoFallback: ''
    });
  }

  await fs.mkdir(PASTA_SAIDA, { recursive: true });

  const sufixoModo = MODO_VISIVEL ? 'ATIVO' : 'OCULTO';
  const stats = { total: 0, comPesoReal: 0, comDimReal: 0, comEan: 0, comOem: 0 };
  const arquivosGerados = [];
  const amostra = [];

  // Exporta Lote 01 (Ondas 1–3 — Kits & Curva A/B/C)
  const linhas123 = listaOndas123.map(it => {
    stats.total++;
    const res = montarLinhaWake119(it, cacheVtex[it.codBase], cabecalhos119, MODO_VISIVEL, stats);
    if (amostra.length < 3) amostra.push(res.resumo);
    return res.linha;
  });
  const nomeArq123 = `Carga_Final_01_Ondas1a3_${sufixoModo}.xlsx`;
  gravarPlanilhaWake(linhas123, cabecalhos119, path.join(PASTA_SAIDA, nomeArq123));
  arquivosGerados.push({ Arquivo: nomeArq123, Origem: 'Ondas 1–3 (Kits + Unit.)', SKUs: linhas123.length });

  // Exporta Lotes 02 a 07 (Onda 4A em blocos de 2.000 SKUs)
  const totalPartes4 = Math.ceil(listaOnda4.length / TAMANHO_LOTE);
  for (let i = 0; i < totalPartes4; i++) {
    const fatia = listaOnda4.slice(i * TAMANHO_LOTE, (i + 1) * TAMANHO_LOTE);
    const linhasFatia = fatia.map(it => {
      stats.total++;
      const res = montarLinhaWake119(it, cacheVtex[it.codBase], cabecalhos119, MODO_VISIVEL, stats);
      if (amostra.length < 8 && i === 0) amostra.push(res.resumo);
      return res.linha;
    });

    const num = String(i + 2).padStart(2, '0');
    const nomeArq = `Carga_Final_${num}_Onda4_Parte${i + 1}_${sufixoModo}.xlsx`;
    gravarPlanilhaWake(linhasFatia, cabecalhos119, path.join(PASTA_SAIDA, nomeArq));
    arquivosGerados.push({ Arquivo: nomeArq, Origem: `Onda 4A (Parte ${i + 1}/${totalPartes4})`, SKUs: linhasFatia.length });
  }

  const pct = (n) => ((n / Math.max(1, stats.total)) * 100).toFixed(1);

  console.log('\n========================================================================');
  console.log(`🏁 ETAPA 1 FECHADA — CARGA FINAL WAKE GERADA (${stats.total} SKUs ATIVOS)`);
  console.log(`🔒 Modo: ${MODO_VISIVEL ? 'ATIVO (Exibir = 1)' : 'OCULTO SEGURO (Exibir = 0)'}`);
  console.log(`📁 Pasta: ${path.relative(process.cwd(), PASTA_SAIDA)}`);
  console.log('------------------------------------------------------------------------');
  console.log(`⚖️  Com Peso Bruto real VTEX:  ${stats.comPesoReal} (${pct(stats.comPesoReal)}%)`);
  console.log(`📐 Com Dimensões reais VTEX:  ${stats.comDimReal} (${pct(stats.comDimReal)}%)`);
  console.log(`🏷️  Com EAN oficial (1x):      ${stats.comEan} (${pct(stats.comEan)}%)`);
  console.log(`🔧 Com Cód. OEM Original:     ${stats.comOem} (${pct(stats.comOem)}%)`);
  console.log('========================================================================');
  console.table(arquivosGerados);
  console.log('\n👀 AMOSTRA DA CARGA FINAL ENRIQUECIDA:');
  console.table(amostra);
}

main().catch(err => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});