// scripts/gerar-carga-wake-onda1.mjs (v2 — Seguro: Oculto por padrão, Quarentena + Proteção KGF/ML + Modo Kits)
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import XLSX from 'xlsx';
import sharp from 'sharp';

const args = process.argv.slice(2);
const extrairFlag = (nome) => {
  const idx = args.findIndex((a) => a === nome || a.startsWith(`${nome}=`));
  if (idx === -1) return null;
  if (args[idx].startsWith(`${nome}=`)) return args[idx].slice(nome.length + 1).trim();
  if (idx + 1 < args.length && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
  return null;
};

const MODO_COMPLETO = args.includes('--completo');
const MODO_SOMENTE_KITS = args.includes('--somente-kits');
const MODO_VISIVEL = args.includes('--visivel'); // Padrão SEMPRE oculto (Exibir = 0)
const LIMITE_ITENS = Number(extrairFlag('--limite') || 0);
const PRAZO_DIAS = Math.max(1, Number(extrairFlag('--prazo') || 3)); // 3 dias úteis p/ cross-docking Universal

const QTD_KITS_PILOTO = 2;
const QTD_UNITARIOS_PILOTO = 2;

// SKUs unitários já auditados como ausentes na carga antiga da Wake (zero colisão)
const UNITARIOS_NOVOS_PREFERENCIAIS = new Set(['70108', '30543']);

const CANDIDATOS_MODELO = [
  './dados/planilhas/ModeloImportacaoProdutos.xlsx',
  './planilhas/ModeloImportacaoProdutos.xlsx',
  './ModeloImportacaoProdutos.xlsx',
];
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS_WEBP = path.resolve('./dist/images/produtos');
const PASTA_SAIDA = path.resolve('./dados/export_wake');
const QUARENTENA_PATH = path.resolve('./dados/quarentena_skus.json');
const PROTECAO_KGF_PATH = path.resolve('./dados/protecao_kgf_skus.json');

const MARCA_PADRAO_WAKE = {
  universal: 'Universal Automotive',
  'universal automotive': 'Universal Automotive',
  amortex: 'Amortex',
  micro: 'Micro',
  'micro / universal': 'Micro',
  uniflex: 'Uniflex',
  unick: 'Unick',
  carto: 'Carto',
  'carto / electric-life': 'Carto',
};

const DIMENSOES_POR_CATEGORIA = {
  grampos:    { peso: 150,  comp: 16, larg: 12, esp: 5,  cat: 'Grampos e Ferragens' },
  tampas:     { peso: 200,  comp: 12, larg: 12, esp: 8,  cat: 'Tampas Automotivas' },
  palhetas:   { peso: 350,  comp: 65, larg: 8,  esp: 5,  cat: 'Palhetas e Limpadores' },
  mangueiras: { peso: 550,  comp: 30, larg: 25, esp: 10, cat: 'Mangueiras e Borrachas' },
  eletrica:   { peso: 1100, comp: 45, larg: 25, esp: 10, cat: 'Elétrica e Cabine' },
  suspensao:  { peso: 1400, comp: 35, larg: 20, esp: 15, cat: 'Suspensão e Direção' },
};

async function primeiroExistente(lista) {
  for (const p of lista) {
    const abs = path.resolve(p);
    try { await fs.access(abs); return abs; } catch {}
  }
  return null;
}

async function arquivoExiste(caminho) {
  try { await fs.access(caminho); return true; } catch { return false; }
}

async function carregarSetJsonOpcional(caminho) {
  try {
    const dado = JSON.parse(await fs.readFile(caminho, 'utf8'));
    const arr = Array.isArray(dado) ? dado : Array.isArray(dado?.skus) ? dado.skus : [];
    return new Set(arr.map((x) => String(typeof x === 'object' ? x.sku : x).trim().toUpperCase()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function normalizarMarcaWake(marcaBruta) {
  const chave = String(marcaBruta || '').trim().toLowerCase();
  return MARCA_PADRAO_WAKE[chave] || String(marcaBruta || 'Universal Automotive').trim();
}

function montarTextoAplicacoes(aplicacao) {
  if (!Array.isArray(aplicacao) || aplicacao.length === 0) {
    return 'Consulte a compatibilidade pelo código original antes da instalação.';
  }
  return aplicacao
    .map((a) => `${a.montadora} ${a.modelo} (${a.anos || 'Consultar ano'})`)
    .join(' | ');
}

function montarLinhaWake(prod, cabecalhos, modoVisivel, colCatPrincipal) {
  const linha = Object.fromEntries(cabecalhos.map((h) => [h, '']));
  const slug = prod.categoriaSlug || prod.categoria || 'grampos';
  const dim = DIMENSOES_POR_CATEGORIA[slug] || DIMENSOES_POR_CATEGORIA.grampos;
  const marca = normalizarMarcaWake(prod.marca);
  const precoPor = Number(Number(prod.precoNumerico || 0).toFixed(2));
  const precoDe = Number((precoPor * 1.15).toFixed(2));
  const ehKit = prod.tipoVenda === 'kit' || Number(prod.qtdNoKit) > 1;

  linha.SKU = String(prod.sku).trim();
  linha.CodigoProduto = '';
  linha.AgrupadorProduto = '';
  linha.NomeProduto = String(prod.titulo).trim();
  linha.NomeProdutoVariante = String(prod.titulo).trim();
  linha.PrecoDe = precoDe;
  linha.PrecoPor = precoPor;
  linha.Fabricante = marca;
  linha.Categoria = dim.cat;

  // Se o modelo da Wake incluir coluna explícita de Categoria Principal, já preenche automaticamente
  if (colCatPrincipal && colCatPrincipal !== 'Categoria') {
    linha[colCatPrincipal] = dim.cat;
  }

  linha.FreteGratis_tipo = 3;
  linha['Exibir SPOT'] = modoVisivel ? 'SIM' : 'NÃO';
  linha['Exibir Pagina Produto'] = modoVisivel ? 'SIM' : 'NÃO';
  linha['Exibir Marketplace'] = 'NÃO';
  linha['Exibir Somente Parceiros'] = 'NÃO';
  linha['Exibir Buy Box'] = 'NÃO';
  linha.PrazoEntrega = PRAZO_DIAS;
  linha.TipoPrazo = 'Dias';
  linha.Garantia_meses = 3;
  linha.Televendas = 0;
  linha.Exibir = modoVisivel ? 1 : 0;
  linha.Condicao = 'Novo';

  linha.Peso_GRAMAS = dim.peso;
  linha.Comprimento_CM = dim.comp;
  linha.Largura_CM = dim.larg;
  linha.Espessura_CM = dim.esp;
  linha.Estoque = Math.max(0, parseInt(prod.estoque, 10) || 0);

  // Bloco 1: Descrição comercial
  linha.InformacaoProduto1 = 'Descrição';
  linha.TituloInformacao1 = 'Sobre o Produto';
  linha.ValorInformacao1 =
    `${prod.titulo}. ${prod.resumoEmbalagem || ''}. ` +
    `Fabricante: ${marca}. Produto novo com Nota Fiscal Eletrônica (NF-e) e garantia de 90 dias.`;

  // Bloco 2: Aplicações veiculares enriquecidas
  linha.InformacaoProduto2 = 'Aplicação';
  linha.TituloInformacao2 = 'Veículos Compatíveis';
  linha.ValorInformacao2 = montarTextoAplicacoes(prod.aplicacao);

  // Bloco 3: Especificações técnicas e composição
  linha.InformacaoProduto3 = 'Especificações';
  linha.TituloInformacao3 = 'Ficha Técnica';
  linha.ValorInformacao3 =
    `SKU: ${prod.sku} | Cód. Referência: ${prod.codprodBase || prod.sku} | ` +
    `Formato: ${ehKit ? `Kit com ${prod.qtdNoKit} unidades` : 'Unitário (1 unidade)'} | Fabricante: ${marca}`;

  return linha;
}

async function main() {
  const arqModelo = await primeiroExistente(CANDIDATOS_MODELO);
  if (!arqModelo) {
    throw new Error('ModeloImportacaoProdutos.xlsx não encontrado em ./dados/planilhas/ nem em ./planilhas/.');
  }

  const wbModelo = XLSX.readFile(arqModelo);
  const wsModelo = wbModelo.Sheets['Produtos'] || wbModelo.Sheets[wbModelo.SheetNames[0]];
  const matrizModelo = XLSX.utils.sheet_to_json(wsModelo, { header: 1, defval: '' });
  const cabecalhos = matrizModelo[0].map((c) => String(c).trim()).filter(Boolean);

  if (cabecalhos.length !== 119 || cabecalhos[0] !== 'SKU') {
    throw new Error(`Cabeçalho inesperado no modelo (${cabecalhos.length} colunas). Confira o arquivo baixado da Wake.`);
  }

  const colsCategoria = cabecalhos.filter((c) => /categ/i.test(c));
  const colCatPrincipal = colsCategoria.find((c) => /principal/i.test(c)) || null;

  const quarentenaSet = await carregarSetJsonOpcional(QUARENTENA_PATH);
  const protecaoKgfSet = await carregarSetJsonOpcional(PROTECAO_KGF_PATH);

  const catalogo = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
  const ativosComFoto = [];
  let barradosQuarentena = 0;
  let barradosProtecaoKgf = 0;

  for (const prod of catalogo) {
    if (!prod.ativo || Number(prod.estoque) <= 0 || Number(prod.precoNumerico) < 29.9) continue;

    const skuUpper = String(prod.sku).trim().toUpperCase();
    const cod = String(prod.codprodBase || prod.sku).replace(/^K/i, '').split('-')[0].replace(/\D/g, '');

    if (quarentenaSet.has(skuUpper) || quarentenaSet.has(cod)) {
      barradosQuarentena++;
      continue;
    }
    if (protecaoKgfSet.has(skuUpper) || protecaoKgfSet.has(cod)) {
      barradosProtecaoKgf++;
      continue;
    }

    const arqWebp = path.join(PASTA_IMAGENS_WEBP, `${cod}.webp`);
    if (await arquivoExiste(arqWebp)) {
      ativosComFoto.push({ ...prod, _codBase: cod, _arqWebp: arqWebp });
    }
  }

  let selecionados = [];
  let tagModo = 'PILOTO';

  if (MODO_SOMENTE_KITS) {
    tagModo = 'KITS';
    selecionados = ativosComFoto.filter(
      (p) => String(p.sku).startsWith('K') || p.tipoVenda === 'kit' || Number(p.qtdNoKit) > 1
    );
    if (LIMITE_ITENS > 0) selecionados = selecionados.slice(0, LIMITE_ITENS);
  } else if (MODO_COMPLETO) {
    tagModo = 'COMPLETO';
    selecionados = LIMITE_ITENS > 0 ? ativosComFoto.slice(0, LIMITE_ITENS) : ativosComFoto;
  } else {
    const kits = ativosComFoto
      .filter((p) => String(p.sku).startsWith('K') && Array.isArray(p.aplicacao) && p.aplicacao.length > 0)
      .slice(0, QTD_KITS_PILOTO);

    const unitariosNovos = ativosComFoto
      .filter((p) => !String(p.sku).startsWith('K') && UNITARIOS_NOVOS_PREFERENCIAIS.has(p._codBase))
      .slice(0, QTD_UNITARIOS_PILOTO);

    if (unitariosNovos.length < QTD_UNITARIOS_PILOTO) {
      const extras = ativosComFoto
        .filter((p) => !String(p.sku).startsWith('K') && !UNITARIOS_NOVOS_PREFERENCIAIS.has(p._codBase))
        .slice(0, QTD_UNITARIOS_PILOTO - unitariosNovos.length)
        .map((p) => ({ ...p, sku: `PILOTO-${p.sku}` }));
      unitariosNovos.push(...extras);
    }

    selecionados = [...kits, ...unitariosNovos];
  }

  if (selecionados.length === 0) {
    throw new Error('Nenhum produto elegível encontrado em dist/data/catalogo.json após aplicar as travas de segurança.');
  }

  const sufixo = `${tagModo}_${MODO_VISIVEL ? 'VISIVEL' : 'OCULTO'}`;
  const pastaJpgTemp = path.join(PASTA_SAIDA, `_temp_jpg_${sufixo.toLowerCase()}`);
  await fs.rm(pastaJpgTemp, { recursive: true, force: true });
  await fs.mkdir(pastaJpgTemp, { recursive: true });

  // 1. Gera a planilha no gabarito oficial de 119 colunas (aba "Produtos")
  const linhasWake = selecionados.map((p) => montarLinhaWake(p, cabecalhos, MODO_VISIVEL, colCatPrincipal));

  const novoWb = XLSX.utils.book_new();
  const novaWs = XLSX.utils.json_to_sheet(linhasWake, { header: cabecalhos });
  XLSX.utils.book_append_sheet(novoWb, novaWs, 'Produtos');

  const caminhoXlsx = path.join(PASTA_SAIDA, `Carga_Wake_Onda1_${sufixo}.xlsx`);
  XLSX.writeFile(novoWb, caminhoXlsx);

  // 2. Converte .webp -> .jpg (fundo branco, padrão Wake SKU.jpg) e gera o .ZIP
  for (const prod of selecionados) {
    const destinoJpg = path.join(pastaJpgTemp, `${prod.sku}.jpg`);
    await sharp(prod._arqWebp)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .resize(900, 900, { fit: 'contain', background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(destinoJpg);
  }

  const caminhoZip = path.join(PASTA_SAIDA, `Fotos_Wake_Onda1_${sufixo}.zip`);
  await fs.rm(caminhoZip, { force: true });

  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${pastaJpgTemp}\\*.jpg' -DestinationPath '${caminhoZip}' -Force`,
  ]);

  await fs.rm(pastaJpgTemp, { recursive: true, force: true });

  console.log('\n========================================================================');
  console.log(`✅ CARGA WAKE GERADA (${sufixo}) — ${selecionados.length} produto(s)`);
  console.log(`🔒 Visibilidade na loja: ${MODO_VISIVEL ? 'ATIVO (Exibir = 1)' : '100% OCULTO (Exibir = 0 | SPOT/Pág/MKT = NÃO)'}`);
  console.log(`⏱️ Prazo Cross-Docking:  ${PRAZO_DIAS} dia(s) úteis`);
  console.log(`🛡️ Travas aplicadas:     Quarentena (${quarentenaSet.size} lista / ${barradosQuarentena} barrados) | Proteção KGF/ML (${protecaoKgfSet.size} lista / ${barradosProtecaoKgf} barrados)`);
  console.log(`🏷️ Colunas Categoria:    [${colsCategoria.join(', ')}]${colCatPrincipal ? '' : ' (modelo Wake não possui flag booleana de Categoria Principal)'}`);
  console.log(`📄 Planilha: ${path.relative(process.cwd(), caminhoXlsx)}`);
  console.log(`🖼️ ZIP JPG:  ${path.relative(process.cwd(), caminhoZip)}`);
  console.log('========================================================================');
  console.table(
    selecionados.slice(0, 25).map((p) => ({
      SKU: p.sku,
      Tipo: p.tipoVenda,
      Estoque: p.estoque,
      PrecoPor: p.precoNumerico,
      Fabricante: normalizarMarcaWake(p.marca),
      FotoNoZip: `${p.sku}.jpg`,
      Titulo: String(p.titulo).slice(0, 42),
    }))
  );
}

main().catch((err) => {
  console.error('❌ Erro ao gerar carga Wake:', err.message);
  process.exit(1);
});