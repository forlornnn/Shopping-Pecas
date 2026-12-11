import fs from 'node:fs/promises';
import path from 'node:path';
import XLSX from 'xlsx';

const ESTOQUE_MINIMO_SEGURANCA = 3;
const TETO_VAREJO = 1500.00;
const TETO_FOB_VAREJO = 1000.00;
const PISO_CUSTO_UNITARIO_DIRETO = 12.00; // Abaixo disso vai para fila de revisão/kits

const PASTAS_PLANILHAS = ['./dados/planilhas', './planilhas', './'];
const CANDIDATOS_CACHE = [
  './dados/cache/_cache_saldos_universal.json',
  './dados/_cache_saldos_universal.json',
  './_cache_saldos_universal.json'
];
const CAMINHO_CATALOGO = path.resolve('./dist/data/catalogo.json');
const SAIDA_DIAGNOSTICO = path.resolve('./dados/diagnostico_onda4.json');

const REGEX_PROMOCIONAL = /\b(DISPLAY|CATALOGO|CATÁLOGO|CATAL\b|MOSTRUARIO|MOSTRUÁRIO|BANNER|ADESIVO\s+LOJA)\b/i;
const REGEX_ROLO_METRO = /\b(RL\s*C?\/?\s*\d+|ROLO\s*C?\/?\s*\d+|\d+\s*MTS?|RL25|RL50)\b/i;

function normalizarTexto(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function parseNumeroBR(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val || '').replace(/[^\d,.-]/g, '').trim();
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function arredondarFinal90(valor) {
  const inteiro = Math.floor(valor);
  const candidato = inteiro + 0.9;
  return Number((candidato >= valor ? candidato : inteiro + 1.9).toFixed(2));
}

function calcularPrecoRegua(custoLiq) {
  let markup = 1.65;
  let faixa = 'R$ 500,00+';

  if (custoLiq < 20) {
    markup = 2.30;
    faixa = 'R$ 12,00 a R$ 19,99';
  } else if (custoLiq < 50) {
    markup = 2.15;
    faixa = 'R$ 20,00 a R$ 49,99';
  } else if (custoLiq < 150) {
    markup = 1.95;
    faixa = 'R$ 50,00 a R$ 149,99';
  } else if (custoLiq < 500) {
    markup = 1.80;
    faixa = 'R$ 150,00 a R$ 499,99';
  }

  const precoBruto = Math.max(29.90, custoLiq * markup);
  const precoFinal = arredondarFinal90(precoBruto);
  return { precoFinal, markupReal: Number((precoFinal / custoLiq).toFixed(2)), faixa };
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

function lerSaldoCache(saldosObj, codApk) {
  if (!(codApk in saldosObj)) return null;
  const val = saldosObj[codApk];
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object') return Number(val.disponivel ?? val.estoque ?? 0);
  return Number(val) || 0;
}

async function carregarCodigosOndasAnteriores() {
  const cods = new Set();

  // 1. catalogo.json (Ondas 1, 2 e 3 ativas + pausadas salvas)
  if (await arquivoExiste(CAMINHO_CATALOGO)) {
    const cat = JSON.parse(await fs.readFile(CAMINHO_CATALOGO, 'utf8'));
    for (const item of cat) {
      const cod = String(item.codprodBase || item.sku || '').replace(/^K/i, '').split('-')[0].replace(/\D/g, '');
      if (cod) cods.add(cod);
    }
  }

  // 2. Planilha v2 completa (todos os 1.801 SKUs — evita reimportar itens pausados ou os retidos de v2)
  const arqV2 = await localizarPlanilhaPorPadrao(/Planilha_Kits_Shopping_Pecas_APK_Final/i);
  if (arqV2) {
    const wb = XLSX.readFile(arqV2);
    const ws = wb.Sheets['Catalogo_Mestre_Unificado'] || wb.Sheets[wb.SheetNames[0]];
    const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const idx = mat.findIndex(r => r.some(c => normalizarTexto(c).includes('cod. apk') || normalizarTexto(c).includes('cod apk')));
    if (idx !== -1) {
      const colCod = mat[idx].findIndex(c => normalizarTexto(c).includes('cod. apk') || normalizarTexto(c).includes('cod apk'));
      for (const row of mat.slice(idx + 1)) {
        const cod = String(row[colCod] || '').replace(/\D/g, '');
        if (cod) cods.add(cod);
      }
    }
  }

  // 3. Planilha Onda 1 consolidada (inclui Top 100)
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

async function carregarIndiceWake() {
  const arqWake = await localizarPlanilhaPorPadrao(/ProdutoRelatorio/i);
  const skusWake = new Set();
  if (!arqWake) return { arqWake: null, skusWake };

  const wb = XLSX.readFile(arqWake);
  const ws = wb.Sheets['Produtos'] || wb.Sheets[wb.SheetNames[0]];
  const mat = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const headers = mat[0].map(h => normalizarTexto(h));
  const cSku = headers.findIndex(h => h === 'sku');
  if (cSku === -1) return { arqWake, skusWake };

  for (let i = 1; i < mat.length; i++) {
    const raw = String(mat[i][cSku] || '').trim();
    if (!raw) continue;
    const base = raw.split('.')[0].replace(/\D/g, '');
    if (base) skusWake.add(base);
  }
  return { arqWake, skusWake };
}

async function main() {
  const arqApk = await localizarPlanilhaPorPadrao(/LISTA.*APK.*FOB|APK.*NOV/i);
  if (!arqApk) {
    throw new Error('Planilha LISTA APK NOV_FOB.xlsx não encontrada em ./dados/planilhas/, ./planilhas/ ou raiz.');
  }

  const arqCache = await localizarArquivo(CANDIDATOS_CACHE);
  if (!arqCache) {
    throw new Error('_cache_saldos_universal.json não encontrado.');
  }

  console.log('\n⏳ Lendo LISTA APK NOV_FOB, Cache Universal e Índice Wake...');
  const cacheJson = JSON.parse(await fs.readFile(arqCache, 'utf8'));
  const saldos = cacheJson.saldos || cacheJson;
  const codsJaCobertos = await carregarCodigosOndasAnteriores();
  const { arqWake, skusWake } = await carregarIndiceWake();

  const wb = XLSX.readFile(arqApk);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Detecta linha de cabeçalho dinamicamente
  const idxHeader = matriz.findIndex(r => {
    const linhaNorm = r.map(normalizarTexto);
    const temCod = linhaNorm.some(c => c.includes('codigo') || c === 'cod' || c.includes('cod.'));
    const temDesc = linhaNorm.some(c => c.includes('descricao') || c.includes('produto'));
    return temCod && temDesc;
  });

  if (idxHeader === -1) {
    throw new Error('Cabeçalho da LISTA APK NOV_FOB.xlsx não identificado automaticamente.');
  }

  const headers = matriz[idxHeader].map(h => String(h).trim());
  const headersNorm = headers.map(normalizarTexto);
  const linhas = matriz.slice(idxHeader + 1);

  const acharCol = (fn) => headersNorm.findIndex(fn);
  const cCod = acharCol(h => h.includes('codigo') || h === 'cod' || h.includes('codprod'));
  const cDesc = acharCol(h => h.includes('descricao'));
  const cUnid = acharCol(h => h === 'unidade' || h === 'un' || h === 'unid');
  const cSeg = acharCol(h => h.includes('segmento') || h.includes('familia'));
  const cFob = acharCol(h => (h === 'preco' || h.includes('fob') || h.includes('tabela')) && !h.includes('liq'));
  const cLiq = acharCol(h => h.includes('liq') || h.includes('44'));

  console.log(`📑 Planilha APK: ${path.basename(arqApk)} (Aba: "${wb.SheetNames[0]}" | Cabeçalho linha ${idxHeader + 1})`);
  console.log(`🧭 Colunas detectadas -> Cód: "${headers[cCod]}" | Desc: "${headers[cDesc]}" | Unid: "${headers[cUnid] || 'N/D'}" | FOB: "${headers[cFob]}" | Liq44%: "${headers[cLiq] || 'calc 56%'}" | Seg: "${headers[cSeg] || 'N/D'}"`);

  const stats = {
    totalLidoApk: 0,
    jaCobertosOndas1a3: 0,
    duplicadosInternos: 0,
    pendentesBrutos: 0,
    retidoPromocional: 0,
    retidoPrecoZeroOuAnomalo: 0,
    retidoUnidadeMTouRolo: 0,
    retidoLinhaCorrompida: 0,
    ausenteApiUniversal: 0,
    semSaldoHoje: 0,
    ativosSubPisoAbaixo12: 0,
    ativosVarejoAprovados: 0,
    ativosB2BSobConsulta: 0,
    semSegmentoNosAprovados: 0,
    aprovadosNaWakeComFotoProvavel: 0,
    aprovadosAusentesWakeUsarVtex: 0
  };

  const porFaixa = {};
  const porSegmento = {};
  const amostraAprovados = [];
  const amostraSubPiso = [];
  const amostraB2B = [];
  const vistos = new Set();

  for (const row of linhas) {
    const cod = String(row[cCod] || '').replace(/\D/g, '');
    if (!cod) continue;

    stats.totalLidoApk++;

    if (vistos.has(cod)) {
      stats.duplicadosInternos++;
      continue;
    }
    vistos.add(cod);

    if (codsJaCobertos.has(cod)) {
      stats.jaCobertosOndas1a3++;
      continue;
    }

    stats.pendentesBrutos++;

    const desc = String(row[cDesc] || '').trim();
    const unid = cUnid !== -1 ? String(row[cUnid] || 'PC').trim().toUpperCase() : 'PC';
    const seg = cSeg !== -1 ? String(row[cSeg] || '').trim() : '';
    const precoFob = cFob !== -1 ? parseNumeroBR(row[cFob]) : 0;
    const custoLiq = cLiq !== -1 && parseNumeroBR(row[cLiq]) > 0
      ? parseNumeroBR(row[cLiq])
      : Number((precoFob * 0.56).toFixed(2));

    // Travas de auditoria obrigatórias
    if (!desc || REGEX_PROMOCIONAL.test(desc)) {
      stats.retidoPromocional++;
      continue;
    }
    if (precoFob <= 0.10 || custoLiq <= 0.05) {
      stats.retidoPrecoZeroOuAnomalo++;
      continue;
    }
    if (/,\d+,[A-Z]{2},\d+/.test(desc) || desc.split(',').length >= 4) {
      stats.retidoLinhaCorrompida++;
      continue;
    }
    if (unid === 'MT' || REGEX_ROLO_METRO.test(desc)) {
      stats.retidoUnidadeMTouRolo++;
      continue;
    }

    // Estoque real na API Universal
    const saldoBruto = lerSaldoCache(saldos, cod);
    if (saldoBruto === null) {
      stats.ausenteApiUniversal++;
      continue;
    }
    const saldoSeguro = saldoBruto < ESTOQUE_MINIMO_SEGURANCA ? 0 : saldoBruto;
    if (saldoSeguro <= 0) {
      stats.semSaldoHoje++;
      continue;
    }

    // Classificação comercial por faixa de custo
    if (custoLiq < PISO_CUSTO_UNITARIO_DIRETO) {
      stats.ativosSubPisoAbaixo12++;
      if (amostraSubPiso.length < 8) {
        amostraSubPiso.push({ Cod: cod, Saldo: saldoSeguro, FOB: precoFob, CustoLiq: custoLiq, Seg: seg.slice(0, 22), Desc: desc.slice(0, 42) });
      }
      continue;
    }

    const { precoFinal, markupReal, faixa } = calcularPrecoRegua(custoLiq);

    if (precoFob > TETO_FOB_VAREJO || precoFinal >= TETO_VAREJO) {
      stats.ativosB2BSobConsulta++;
      if (amostraB2B.length < 8) {
        amostraB2B.push({ Cod: cod, Saldo: saldoSeguro, FOB: precoFob, CustoLiq: custoLiq, PrecoSim: precoFinal, Desc: desc.slice(0, 42) });
      }
      continue;
    }

    // Aprovado para Varejo Padrão (Onda 4)
    stats.ativosVarejoAprovados++;
    if (!seg) stats.semSegmentoNosAprovados++;

    const temNaWake = skusWake.has(cod);
    if (temNaWake) stats.aprovadosNaWakeComFotoProvavel++;
    else stats.aprovadosAusentesWakeUsarVtex++;

    if (!porFaixa[faixa]) porFaixa[faixa] = { qtd: 0, somaCusto: 0, somaVenda: 0 };
    porFaixa[faixa].qtd++;
    porFaixa[faixa].somaCusto += custoLiq;
    porFaixa[faixa].somaVenda += precoFinal;

    const chaveSeg = seg || '(SEM SEGMENTO — inferir por título)';
    porSegmento[chaveSeg] = (porSegmento[chaveSeg] || 0) + 1;

    if (amostraAprovados.length < 10) {
      amostraAprovados.push({
        Cod: cod,
        Saldo: saldoSeguro,
        CustoLiq: custoLiq,
        VendaSim: precoFinal,
        Markup: `${markupReal}x`,
        NaWake: temNaWake ? 'Sim' : 'VTEX',
        Desc: desc.slice(0, 38)
      });
    }
  }

  console.log('\n========================================================================');
  console.log('📊 RAIO-X EXECUTIVO DA ONDA 4 (LISTA APK NOV_FOB.xlsx)');
  console.log('------------------------------------------------------------------------');
  console.log(`📦 Total lido na APK:                  ${stats.totalLidoApk} SKUs`);
  console.log(`✅ Já cobertos (Ondas 1+2+3 / v2):     ${stats.jaCobertosOndas1a3} SKUs (ignorados)`);
  console.log(`🎯 Universo restante (Onda 4 bruta):   ${stats.pendentesBrutos} SKUs`);
  console.log('------------------------------------------------------------------------');
  console.log('🛑 QUARENTENA / TRAVAS DE AUDITORIA:');
  console.log(`   • Promocional / Catálogo / Display: ${stats.retidoPromocional}`);
  console.log(`   • Preço zerado ou ≤ R$ 0,10:        ${stats.retidoPrecoZeroOuAnomalo}`);
  console.log(`   • Unidade MT ou Rolo 25m/50m:       ${stats.retidoUnidadeMTouRolo}`);
  console.log(`   • Linha corrompida (CSV vazado):    ${stats.retidoLinhaCorrompida}`);
  console.log('------------------------------------------------------------------------');
  console.log('📦 FILTRO DE ESTOQUE REAL (API UNIVERSAL — saldo ≥ 3):');
  console.log(`   • Ausentes na API Universal:        ${stats.ausenteApiUniversal}`);
  console.log(`   • Zerados / saldo < 3 hoje:         ${stats.semSaldoHoje}`);
  console.log('------------------------------------------------------------------------');
  console.log('🚀 RESULTADO COM ESTOQUE REAL HOJE (3 BALDES DA ONDA 4):');
  console.log(`   1) VAREJO PADRÃO PRONTO (Onda 4A):  ${stats.ativosVarejoAprovados} SKUs (R$ 29,90 a R$ 1.499,90)`);
  console.log(`   2) SUB-PISO / KITS (Custo < R$12):  ${stats.ativosSubPisoAbaixo12} SKUs (candidatos a kit futuro)`);
  console.log(`   3) ALTO TICKET / B2B (≥ R$1.500):   ${stats.ativosB2BSobConsulta} SKUs (cotação WhatsApp/B2B)`);
  console.log('------------------------------------------------------------------------');
  console.log(`🖼️ COBERTURA DE IMAGENS NOS ${stats.ativosVarejoAprovados} APROVADOS DA ONDA 4A:`);
  console.log(`   • Já existem no Excel Wake:         ${stats.aprovadosNaWakeComFotoProvavel} (${((stats.aprovadosNaWakeComFotoProvavel / Math.max(1, stats.ativosVarejoAprovados)) * 100).toFixed(1)}%)`);
  console.log(`   • Ausentes na Wake (puxar VTEX):    ${stats.aprovadosAusentesWakeUsarVtex} (${((stats.aprovadosAusentesWakeUsarVtex / Math.max(1, stats.ativosVarejoAprovados)) * 100).toFixed(1)}%)`);
  console.log(`   • Sem Segmento preenchido na APK:   ${stats.semSegmentoNosAprovados}`);
  console.log('========================================================================');

  const tabelaFaixas = Object.entries(porFaixa).map(([faixa, d]) => ({
    Faixa_Custo_Liq44: faixa,
    Qtd_SKUs: d.qtd,
    Custo_Medio: `R$ ${(d.somaCusto / d.qtd).toFixed(2)}`,
    Venda_Media: `R$ ${(d.somaVenda / d.qtd).toFixed(2)}`,
    Markup_Medio: `${(d.somaVenda / d.somaCusto).toFixed(2)}x`
  }));

  console.log('\n💰 DISTRIBUIÇÃO POR FAIXA DE PREÇO (VAREJO PADRÃO — ONDA 4A):');
  console.table(tabelaFaixas);

  const topSegs = Object.entries(porSegmento)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([Segmento, Qtd_SKUs]) => ({ Segmento, Qtd_SKUs }));

  console.log('\n🏷️ TOP SEGMENTOS NOS APROVADOS DA ONDA 4A:');
  console.table(topSegs);

  console.log('\n🔎 AMOSTRA DOS APROVADOS (VAREJO PADRÃO):');
  console.table(amostraAprovados);

  await fs.mkdir(path.dirname(SAIDA_DIAGNOSTICO), { recursive: true });
  await fs.writeFile(SAIDA_DIAGNOSTICO, JSON.stringify({ geradoEm: new Date().toISOString(), stats, tabelaFaixas, topSegs }, null, 2));
  console.log(`\n💾 Diagnóstico salvo em: ${path.relative(process.cwd(), SAIDA_DIAGNOSTICO)} (dist/data/catalogo.json não foi alterado).\n`);
}

main().catch(err => {
  console.error('❌ Erro no diagnóstico da Onda 4:', err.message);
  process.exit(1);
});