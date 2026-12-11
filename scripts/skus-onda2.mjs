import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const GRAVAR = process.argv.includes('--gravar');
const APENAS_ATIVOS = process.argv.includes('--apenas-ativos');

const PISO_MINIMO_PRECO = 29.90;
const ESTOQUE_MINIMO_SEGURANCA = 3;

const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas', './'];
const CANDIDATOS_CACHE = [
  './dados/cache/_cache_saldos_universal.json',
  './dados/_cache_saldos_universal.json',
  './_cache_saldos_universal.json'
];

const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const PASTA_IMAGENS = path.resolve('./dist/images/produtos');
const PASTA_BACKUPS = path.resolve('./_backups');

const REGEX_PROMOCIONAL = /\b(DISPLAY|CATALOGO|CATÁLOGO|MOSTRUARIO|MOSTRUÁRIO|BANNER|ADESIVO\s+LOJA)\b/i;
const REGEX_ROLO_25M = /\b(RL\s*C?\/?\s*25|ROLO\s*C?\/?\s*25|25\s*MTS?|RL25)\b/i;

const CATEGORIAS_MAP = {
  suspensao:  'Suspensão e Direção',
  palhetas:   'Palhetas e Limpadores',
  grampos:    'Grampos e Ferragens',
  tampas:     'Tampas Automotivas',
  eletrica:   'Elétrica e Cabine',
  mangueiras: 'Mangueiras e Borrachas'
};

function normalizarTexto(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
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

function inferirCategoriaSlug(segmento, familia, titulo) {
  const base = normalizarTexto(`${segmento} ${familia} ${titulo}`);
  if (/amort|susp|coxim|batente|coifa|bieleta|pivo|terminal|axial|bucha|direc|mola/.test(base)) return 'suspensao';
  if (/palheta|limpador/.test(base)) return 'palhetas';
  if (/tampa|radiador|reservatorio|arrefecimento/.test(base)) return 'tampas';
  if (/mangueira|borracha|guarnic|canaleta|pestana|vedacao|perfil/.test(base)) return 'mangueiras';
  if (/lampada|led|eletric|vidro|interruptor|tecla|rele|motor|chave|boto/.test(base)) return 'eletrica';
  return 'grampos';
}

function inferirMarca(segmento) {
  const s = normalizarTexto(segmento);
  if (s.includes('amortex')) return 'Amortex';
  if (s.includes('micro')) return 'Micro / Universal';
  if (s.includes('unick')) return 'Unick';
  if (s.includes('uniflex')) return 'Uniflex';
  if (s.includes('carto') || s.includes('electric')) return 'Carto / Electric-Life';
  if (s.includes('lougan')) return 'Lougan';
  return 'Universal Automotive';
}

function limparTitulo(tituloBruto, descOriginal) {
  const base = String(tituloBruto || descOriginal || '')
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return base;
}

function detectarAlertaAuditoria(codApk, descOriginal, titulo, qtdKit, precoVenda) {
  const desc = String(descOriginal || '');
  const tit = String(titulo || '');

  if (REGEX_PROMOCIONAL.test(`${desc} ${tit}`)) {
    return 'Material promocional / catálogo';
  }
  // Detecta linhas corrompidas (CSV vazado concatenado na célula, como ocorreu no 37173)
  if (/,\d+,[A-Z]{2},\d+/.test(desc) || desc.split(',').length >= 4) {
    return 'Linha corrompida (múltiplos campos concatenados na origem)';
  }
  // Rolo de 25m multiplicado como kit ou com preço unitário de metro
  if (REGEX_ROLO_25M.test(`${desc} ${tit}`) && (qtdKit > 1 || precoVenda < 60)) {
    return `Rolo 25m suspeito (Qtd=${qtdKit} | Preço=${formatarMoeda(precoVenda)})`;
  }
  // Conflito explícito de embalagem fechada na descrição (ex.: 20PÇS, 50PCS, 100PCS) vs kit diferente
  const matchPacote = desc.match(/\b(\d{2,3})\s*(?:P[CÇ]S|UNID)\b/i);
  if (matchPacote && qtdKit > 1 && Number(matchPacote[1]) !== qtdKit) {
    return `Conflito descrição (${matchPacote[0]}) vs Kit (${qtdKit}x)`;
  }
  return null;
}

function lerSaldoCache(saldosObj, codApk) {
  if (!(codApk in saldosObj)) return null;
  const val = saldosObj[codApk];
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object') {
    return Number(val.disponivel ?? val.estoque ?? 0);
  }
  return Number(val) || 0;
}

async function carregarCodigosOnda1Existentes(catalogoAtual) {
  const cods = new Set();

  // 1. Códigos já presentes no catalogo.json que NÃO sejam da Onda 2
  for (const item of catalogoAtual) {
    if (item.onda === 2) continue;
    const cod = String(item.codprodBase || item.sku || '')
      .replace(/^K/i, '')
      .split('-')[0]
      .replace(/\D/g, '');
    if (cod) cods.add(cod);
  }

  // 2. Códigos da planilha mestre da Onda 1 (evita reimportar itens pausados da Onda 1)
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

async function main() {
  const arqV2 = await localizarPlanilhaPorPadrao(/Planilha_Kits_Shopping_Pecas_APK_Final/i);
  if (!arqV2) {
    throw new Error('Planilha_Kits_Shopping_Pecas_APK_Final-v2.xlsx não encontrada em ./dados/planilhas/ nem em ./planilhas/.');
  }

  const arqCache = await localizarArquivo(CANDIDATOS_CACHE);
  if (!arqCache) {
    throw new Error('_cache_saldos_universal.json não encontrado em ./dados/cache/, ./dados/ ou raiz.');
  }

  const cacheJson = JSON.parse(await fs.readFile(arqCache, 'utf8'));
  const saldos = cacheJson.saldos || cacheJson;
  const catalogoAtual = (await arquivoExiste(CAMINHO_CATALOGO))
    ? JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'))
    : [];

  const itensOnda1Preservados = catalogoAtual.filter(i => i.onda !== 2);
  const codigosOnda1 = await carregarCodigosOnda1Existentes(catalogoAtual);

  const wb = XLSX.readFile(arqV2);
  const ws = wb.Sheets['Catalogo_Mestre_Unificado'] || wb.Sheets[wb.SheetNames[0]];
  const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  const idxHeader = matriz.findIndex(r =>
    r.some(c => normalizarTexto(c).includes('cod. apk') || normalizarTexto(c).includes('cod apk'))
  );
  if (idxHeader === -1) {
    throw new Error('Cabeçalho "Cód. APK" não localizado na aba Catalogo_Mestre_Unificado.');
  }

  const headers = matriz[idxHeader].map(h => String(h).trim());
  const linhas = matriz.slice(idxHeader + 1);

  const col = (trecho) => headers.findIndex(h => normalizarTexto(h).includes(normalizarTexto(trecho)));
  const cCamada   = col('Camada');
  const cCod      = col('Cod. APK');
  const cDescOrig = col('Descricao Original');
  const cSegmento = col('Segmento');
  const cFamilia  = col('Familia');
  const cQtdKit   = col('Qtd. no Kit');
  const cPreco    = col('Preco Sugerido Venda');
  const cTitulo   = col('Titulo Sugerido');

  const stats = {
    curvaBTotal: 0,
    unitariosTotal: 0,
    duplicadosOnda1: 0,
    duplicadosInternos: 0,
    abaixoPiso: 0,
    naoEncontradosApi: 0,
    pausadosSemSaldo: 0,
    retidosAuditoria: 0,
    ativosKits: 0,
    ativosUnitarios: 0,
    jaTemWebp: 0,
    faltamWebp: 0
  };

  const alertas = [];
  const codigosVistosOnda2 = new Set();
  const itensOnda2 = [];
  let seqPrioridade = 1000;

  for (const row of linhas) {
    const camada = String(row[cCamada] || '').trim();
    const camadaNorm = normalizarTexto(camada);
    const ehCurvaB = camadaNorm.includes('curva b');
    const ehUnitario = camadaNorm.includes('unitario') || camadaNorm.includes('nao-kit');

    if (!ehCurvaB && !ehUnitario) continue;

    const codApk = String(row[cCod] || '').replace(/\D/g, '');
    if (!codApk) continue;

    if (ehCurvaB) stats.curvaBTotal++;
    else stats.unitariosTotal++;

    if (codigosOnda1.has(codApk)) {
      stats.duplicadosOnda1++;
      continue;
    }
    if (codigosVistosOnda2.has(codApk)) {
      stats.duplicadosInternos++;
      continue;
    }
    codigosVistosOnda2.add(codApk);

    const descOrig = String(row[cDescOrig] || '').trim();
    const segmento = String(row[cSegmento] || '').trim();
    const familia  = String(row[cFamilia]  || '').trim();
    const qtdKit   = Math.max(1, parseInt(row[cQtdKit], 10) || 1);
    const precoNum = Number(String(row[cPreco] || 0).replace(',', '.')) || 0;
    const titulo   = limparTitulo(row[cTitulo], descOrig);

    if (!titulo || precoNum < PISO_MINIMO_PRECO) {
      stats.abaixoPiso++;
      continue;
    }

    const motivoAlerta = detectarAlertaAuditoria(codApk, descOrig, titulo, qtdKit, precoNum);
    if (motivoAlerta) {
      stats.retidosAuditoria++;
      alertas.push({ Cod_APK: codApk, Camada: ehCurvaB ? 'Curva B' : 'Unitário', Qtd: qtdKit, Preco: precoNum, Motivo: motivoAlerta, Titulo: titulo.slice(0, 48) });
      continue;
    }

    const saldoBruto = lerSaldoCache(saldos, codApk);
    if (saldoBruto === null) {
      stats.naoEncontradosApi++;
      continue;
    }

    const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
    const estoqueCalculado = Math.floor(saldoSeguro / qtdKit);
    const disponivel = estoqueCalculado > 0;

    if (!disponivel) {
      stats.pausadosSemSaldo++;
      if (APENAS_ATIVOS) continue;
    } else {
      if (qtdKit > 1) stats.ativosKits++;
      else stats.ativosUnitarios++;
    }

    const fotoLocal = await arquivoExiste(path.join(PASTA_IMAGENS, `${codApk}.webp`));
    if (disponivel) {
      if (fotoLocal) stats.jaTemWebp++;
      else stats.faltamWebp++;
    }

    const skuLoja = qtdKit > 1 ? `K${codApk}-${qtdKit}` : codApk;
    const catSlug = inferirCategoriaSlug(segmento, familia, titulo);
    const marca = inferirMarca(segmento);
    const precoAntigoNum = Number((precoNum * 1.18).toFixed(2));
    const descontoPct = Math.round((1 - precoNum / precoAntigoNum) * 100);
    seqPrioridade++;

    itensOnda2.push({
      sku: skuLoja,
      codprodBase: codApk,
      onda: 2,
      camadaOrigem: ehCurvaB ? 'Curva B (Kits)' : 'Unitários Não-Kit',
      ativo: disponivel,
      estoque: estoqueCalculado,
      estoqueUnitarioApi: saldoBruto,
      qtdNoKit: qtdKit,
      tipoVenda: qtdKit > 1 ? 'kit' : 'unitario',
      prioridade: ehCurvaB ? seqPrioridade : seqPrioridade + 1000,
      categoriaSlug: catSlug,
      categoria: CATEGORIAS_MAP[catSlug],
      badge: qtdKit > 1 ? (qtdKit === 2 ? 'PAR (2 UNID)' : `KIT ${qtdKit} PEÇAS`) : 'UNIDADE',
      marca,
      titulo,
      resumoEmbalagem: qtdKit > 1
        ? `Kit fechado com ${qtdKit} unidades • Pronta entrega com NF-e`
        : `01 unidade de reposição padrão original • Com NF-e`,
      precoAntigo: formatarMoeda(precoAntigoNum),
      precoAtual: formatarMoeda(precoNum),
      precoNumerico: Number(precoNum.toFixed(2)),
      desconto: `${descontoPct}% OFF`,
      descontoNumerico: descontoPct,
      parcelamento: `ou em até 3x de ${formatarMoeda(precoNum / 3)} sem juros no cartão`,
      imagens: [`./images/produtos/${codApk}.webp`],
      fotoLocalDisponivel: fotoLocal,
      montadoras: [],
      aplicacao: [{ montadora: 'Consultar', modelo: 'Consultar aplicação', anos: 'Consultar aplicação', posicao: 'Padrão Original' }],
      fichaTecnica: {
        Fabricante: marca,
        Código: skuLoja,
        Categoria: CATEGORIAS_MAP[catSlug],
        'Quantidade na Embalagem': qtdKit > 1 ? `${qtdKit} Unidades` : '01 Unidade',
        Condição: 'Novo Lacrado c/ NF-e',
        Garantia: '90 dias (3 meses)'
      }
    });
  }

  const ativosOnda2 = stats.ativosKits + stats.ativosUnitarios;

  console.log('\n========================================================================');
  console.log(`📑 Planilha lida: ${path.basename(arqV2)}`);
  console.log(`⚡ Cache API:     ${path.relative(process.cwd(), arqCache)} (${Object.keys(saldos).length} SKUs)`);
  console.log('------------------------------------------------------------------------');
  console.log(`📦 Alvo Onda 2 lido:      ${stats.curvaBTotal + stats.unitariosTotal} SKUs (${stats.curvaBTotal} Curva B | ${stats.unitariosTotal} Unitários)`);
  console.log(`🔁 Duplicados c/ Onda 1:  ${stats.duplicadosOnda1} (ignorados — Onda 1 preservada)`);
  console.log(`🛑 Retidos por auditoria: ${stats.retidosAuditoria}`);
  console.log(`💲 Abaixo do piso R$29,90:${stats.abaixoPiso}`);
  console.log(`🔎 Ausentes na API Univ.: ${stats.naoEncontradosApi}`);
  console.log(`⏸️ Pausados sem saldo:    ${stats.pausadosSemSaldo}`);
  console.log('------------------------------------------------------------------------');
  console.log(`✅ DISPONÍVEIS ONDA 2 (estoque > 0): ${ativosOnda2} SKUs (${stats.ativosKits} Kits | ${stats.ativosUnitarios} Unitários)`);
  console.log(`🖼️ Fotos dos ${ativosOnda2} ativos -> Já têm .webp: ${stats.jaTemWebp} | Faltam foto: ${stats.faltamWebp}`);
  console.log(`📚 Total combinado no catálogo (Onda 1 + Onda 2 ativos): ${itensOnda1Preservados.length + ativosOnda2} produtos`);
  console.log('========================================================================');

  if (alertas.length > 0) {
    console.log('\n⚠️ SKUs RETIDOS NA AUDITORIA DA ONDA 2 (conferir antes de liberar):');
    console.table(alertas);
  }

  if (!GRAVAR) {
    console.log('\n🛡️ Modo Simulação (dist/data/catalogo.json NÃO foi alterado).');
    console.log('👉 Para gravar somente os ativos da Onda 2 somados à Onda 1:');
    console.log('   node scripts/importar-onda2.mjs --gravar --apenas-ativos\n');
    return;
  }

  // Backup automático antes de sobrescrever
  await fs.mkdir(PASTA_BACKUPS, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const arqBackup = path.join(PASTA_BACKUPS, `catalogo_pre_onda2_${stamp}.json`);
  if (await arquivoExiste(CAMINHO_CATALOGO)) {
    await fs.copyFile(CAMINHO_CATALOGO, arqBackup);
  }

  const catalogoFinal = [...itensOnda1Preservados, ...itensOnda2];
  await fs.writeFile(CAMINHO_CATALOGO, JSON.stringify(catalogoFinal, null, 2), 'utf8');

  console.log(`\n💾 Backup salvo em: ${path.relative(process.cwd(), arqBackup)}`);
  console.log(`✅ dist/data/catalogo.json atualizado: ${itensOnda1Preservados.length} (Onda 1) + ${itensOnda2.length} (Onda 2) = ${catalogoFinal.length} SKUs.\n`);
}

main().catch(err => {
  console.error('❌ Erro na importação da Onda 2:', err.message);
  process.exit(1);
});