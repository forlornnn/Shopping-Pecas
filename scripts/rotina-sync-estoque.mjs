// scripts/rotina-sync-estoque.mjs
// Orquestrador local (Fase 5): Proteção KGF -> Coleta Universal -> Envio Blindado Wake
// Padrão seguro: SIMULAÇÃO (Dry-Run) mirando apenas nos 4 SKUs piloto ocultos (--piloto)
//
// Exemplos de uso:
//   node scripts/rotina-sync-estoque.mjs --pular-universal --ignorar-idade-cache   (teste rápido sem chamar a Universal)
//   node scripts/rotina-sync-estoque.mjs                                           (ciclo completo em Dry-Run nos 4 pilotos)
//   node scripts/rotina-sync-estoque.mjs --executar                                (ciclo completo com PUT real nos 4 pilotos)
//   node scripts/rotina-sync-estoque.mjs --arquivo-lote=dados/lote.json            (simulação com lote personalizado)

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_PROJETO = path.resolve(__dirname, '..');

const LOG_DIR = path.join(RAIZ_PROJETO, 'dados', 'logs');
const LOCK_PATH = path.join(LOG_DIR, '.rotina_sync.lock');
const LOCK_EXPIRA_MS = 60 * 60 * 1000; // 60 min (libera lock órfão se o PC desligar no meio)
const MAX_LOGS_MANTIDOS = 30;

const args = process.argv.slice(2);
const extrairFlag = (nome) => {
  const idx = args.findIndex((a) => a === nome || a.startsWith(`${nome}=`));
  if (idx === -1) return null;
  if (args[idx].startsWith(`${nome}=`)) return args[idx].slice(nome.length + 1).trim();
  if (idx + 1 < args.length && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
  return null;
};

const MODO_EXECUTAR = args.includes('--executar');
const FORCAR_ENVIO = args.includes('--forcar');
const PULAR_UNIVERSAL = args.includes('--pular-universal');
const PULAR_PROTECAO = args.includes('--pular-protecao');
const IGNORAR_IDADE_CACHE = args.includes('--ignorar-idade-cache');
const argSkus = extrairFlag('--skus');
const argArquivoLote = extrairFlag('--arquivo-lote');

function carimboArquivo(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

async function arquivoExiste(caminho) {
  try {
    await fs.access(caminho);
    return true;
  } catch {
    return false;
  }
}

async function adquirirLock() {
  await fs.mkdir(LOG_DIR, { recursive: true });
  const payload = JSON.stringify({ pid: process.pid, iniciadoEm: new Date().toISOString() });

  try {
    await fs.writeFile(LOCK_PATH, payload, { flag: 'wx' });
    return true;
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    const stat = await fs.stat(LOCK_PATH).catch(() => null);
    if (stat && Date.now() - stat.mtimeMs > LOCK_EXPIRA_MS) {
      await fs.rm(LOCK_PATH, { force: true });
      await fs.writeFile(LOCK_PATH, payload, { flag: 'wx' });
      return true;
    }
    return false;
  }
}

async function liberarLock() {
  await fs.rm(LOCK_PATH, { force: true }).catch(() => {});
}

async function rotacionarLogs(prefixo, extensao) {
  try {
    const arquivos = (await fs.readdir(LOG_DIR))
      .filter((f) => f.startsWith(prefixo) && f.endsWith(extensao))
      .sort()
      .reverse();

    for (const antigo of arquivos.slice(MAX_LOGS_MANTIDOS)) {
      await fs.rm(path.join(LOG_DIR, antigo), { force: true });
    }
  } catch {
    // falha na limpeza não interrompe a rotina
  }
}

function executarEtapaNode(titulo, scriptRelativo, scriptArgs = [], logLinhas) {
  return new Promise((resolve) => {
    const scriptAbs = path.join(RAIZ_PROJETO, scriptRelativo);
    const inicio = Date.now();
    const banner = `\n=== [${titulo}] node ${scriptRelativo} ${scriptArgs.join(' ')} ===\n`;
    process.stdout.write(banner);
    logLinhas.push(banner);

    const filho = spawn(process.execPath, [scriptAbs, ...scriptArgs], {
      cwd: RAIZ_PROJETO,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    filho.stdout.on('data', (chunk) => {
      const txt = chunk.toString('utf8');
      process.stdout.write(txt);
      logLinhas.push(txt);
    });

    filho.stderr.on('data', (chunk) => {
      const txt = chunk.toString('utf8');
      process.stderr.write(txt);
      logLinhas.push(txt);
    });

    filho.on('error', (err) => {
      const msg = `\n❌ Falha ao iniciar ${scriptRelativo}: ${err.message}\n`;
      process.stderr.write(msg);
      logLinhas.push(msg);
      resolve({
        etapa: titulo,
        script: scriptRelativo,
        args: scriptArgs,
        ok: false,
        exitCode: -1,
        duracaoSeg: Number(((Date.now() - inicio) / 1000).toFixed(1)),
      });
    });

    filho.on('close', (code) => {
      const duracaoSeg = Number(((Date.now() - inicio) / 1000).toFixed(1));
      resolve({
        etapa: titulo,
        script: scriptRelativo,
        args: scriptArgs,
        ok: code === 0,
        exitCode: code,
        duracaoSeg,
      });
    });
  });
}

async function main() {
  if (MODO_EXECUTAR && IGNORAR_IDADE_CACHE) {
    throw new Error('Bloqueado por segurança: não é permitido usar --ignorar-idade-cache junto com --executar.');
  }

  const travou = await adquirirLock();
  if (!travou) {
    console.warn('⚠️ Outra execução do orquestrador já está em andamento (lock ativo). Abortando para evitar 429.');
    process.exit(2);
  }

  const inicioGeral = Date.now();
  const stamp = carimboArquivo();
  const logTextoPath = path.join(LOG_DIR, `rotina_${stamp}.log`);
  const logJsonPath = path.join(LOG_DIR, `rotina_${stamp}.json`);
  const logLinhas = [];
  const etapasResumo = [];
  let sucessoGeral = true;

  const alvoWakeArgs = argArquivoLote
    ? [`--arquivo-lote=${argArquivoLote}`]
    : argSkus
      ? [`--skus=${argSkus}`]
      : ['--piloto'];

  if (MODO_EXECUTAR) alvoWakeArgs.push('--executar');
  if (FORCAR_ENVIO) alvoWakeArgs.push('--forcar');
  if (IGNORAR_IDADE_CACHE && !MODO_EXECUTAR) alvoWakeArgs.push('--ignorar-idade-cache');

  const cabecalho = [
    '========================================================================',
    `🚀 ORQUESTRADOR LOCAL DE ESTOQUE — Shopping Peças (${new Date().toLocaleString('pt-BR')})`,
    `📁 Raiz: ${RAIZ_PROJETO}`,
    `🛡️ Modo Wake: ${MODO_EXECUTAR ? 'ESCRITA REAL (PUT)' : 'SIMULAÇÃO (Dry-Run)'} | Alvo: ${alvoWakeArgs.join(' ')}`,
    '========================================================================\n',
  ].join('\n');

  process.stdout.write(cabecalho);
  logLinhas.push(cabecalho);

  try {
    // Etapa 1: Atualiza blindagem dos SKUs físicos KGF / Mercado Livre
    const scriptProtecao = 'scripts/gerar-protecao-kgf.mjs';
    if (!PULAR_PROTECAO && (await arquivoExiste(path.join(RAIZ_PROJETO, scriptProtecao)))) {
      const r1 = await executarEtapaNode('1/3 Proteção KGF/ML', scriptProtecao, [], logLinhas);
      etapasResumo.push(r1);
      if (!r1.ok) {
        sucessoGeral = false;
        throw new Error(`Etapa 1 falhou (código ${r1.exitCode}). Envio para a Wake abortado por segurança.`);
      }
    }

    // Etapa 2: Coleta ao vivo do estoque da Universal
    if (!PULAR_UNIVERSAL) {
      const r2 = await executarEtapaNode(
        '2/3 Coleta Universal',
        'scripts/sincronizar-estoque-universal.mjs',
        ['--gravar'],
        logLinhas
      );
      etapasResumo.push(r2);
      if (!r2.ok) {
        sucessoGeral = false;
        throw new Error(`Etapa 2 falhou (código ${r2.exitCode}). Envio para a Wake abortado por segurança.`);
      }
    } else {
      const avisoSkip = '\n⏭️ Etapa 2 (Universal) pulada via --pular-universal (usando cache local existente).\n';
      process.stdout.write(avisoSkip);
      logLinhas.push(avisoSkip);
    }

    // Etapa 3: Validação de travas e envio para a Wake
    const r3 = await executarEtapaNode('3/3 Envio Wake', 'scripts/enviar-estoque-wake.mjs', alvoWakeArgs, logLinhas);
    etapasResumo.push(r3);
    if (!r3.ok) {
      sucessoGeral = false;
      throw new Error(`Etapa 3 falhou (código ${r3.exitCode}).`);
    }
  } catch (err) {
    sucessoGeral = false;
    const msgErro = `\n❌ ROTINA INTERROMPIDA: ${err.message}\n`;
    process.stderr.write(msgErro);
    logLinhas.push(msgErro);
  } finally {
    const duracaoTotalSeg = Number(((Date.now() - inicioGeral) / 1000).toFixed(1));
    const rodape = [
      '\n========================================================================',
      `${sucessoGeral ? '✅ ROTINA CONCLUÍDA COM SUCESSO' : '❌ ROTINA FINALIZADA COM ERRO'} em ${duracaoTotalSeg}s`,
      `📝 Log salvo em: ${path.relative(RAIZ_PROJETO, logTextoPath)}`,
      '========================================================================\n',
    ].join('\n');

    process.stdout.write(rodape);
    logLinhas.push(rodape);

    await fs.writeFile(logTextoPath, logLinhas.join(''), 'utf8').catch(() => {});
    await fs.writeFile(
      logJsonPath,
      JSON.stringify(
        {
          executadoEm: new Date().toISOString(),
          modo: MODO_EXECUTAR ? 'PUT_REAL' : 'DRY_RUN',
          alvoWakeArgs,
          sucessoGeral,
          duracaoTotalSeg,
          etapas: etapasResumo,
        },
        null,
        2
      ),
      'utf8'
    ).catch(() => {});

    await rotacionarLogs('rotina_', '.log');
    await rotacionarLogs('rotina_', '.json');
    await liberarLock();

    if (!sucessoGeral) process.exit(1);
  }
}

main().catch(async (err) => {
  console.error('\n❌ Erro fatal no orquestrador:', err.message);
  await liberarLock();
  process.exit(1);
});