import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PASTA_DIST = path.resolve('./dist');
const PASTA_IMAGENS = path.join(PASTA_DIST, 'images');
const PASTA_BACKUP = path.resolve('./_backup_imagens_originais');

// Protege arquivos que exigem PNG/JPG por exigência do WhatsApp (Open Graph) e iOS/Google (Favicon)
const ARQUIVOS_PROTEGIDOS = /(logo-pracolocarnohead|og-capa|favicon|apple-touch-icon)/i;
const EXTENSOES_ALVO = /\.(jpe?g|png)$/i;

async function listarArquivosRecursivo(diretorio) {
  const entradas = await fs.readdir(diretorio, { withFileTypes: true });
  const arquivos = [];

  for (const entrada of entradas) {
    const caminhoCompleto = path.join(diretorio, entrada.name);
    if (entrada.isDirectory()) {
      arquivos.push(...(await listarArquivosRecursivo(caminhoCompleto)));
    } else {
      arquivos.push(caminhoCompleto);
    }
  }
  return arquivos;
}

function gerarNomeWebpLimpo(nomeArquivo) {
  // Remove extensões repetidas (.jpg.jpg, .png.png) e aplica .webp único
  const semExtensoesDuplas = nomeArquivo.replace(/(\.(jpe?g|png|webp))+$/i, '');
  return `${semExtensoesDuplas}.webp`;
}

async function atualizarReferenciasNosArquivos(mapaSubstituicoes) {
  if (mapaSubstituicoes.size === 0) return;

  const alvosTexto = [
    path.join(PASTA_DIST, 'data', 'catalogo.json'),
    path.join(PASTA_DIST, 'index.html')
  ];

  const pastaPages = path.join(PASTA_DIST, 'pages');
  try {
    const htmlsPages = await fs.readdir(pastaPages);
    htmlsPages
      .filter(f => f.endsWith('.html'))
      .forEach(f => alvosTexto.push(path.join(pastaPages, f)));
  } catch {
    // Segue normalmente caso a estrutura varie
  }

  for (const arquivo of alvosTexto) {
    try {
      let conteudo = await fs.readFile(arquivo, 'utf8');
      let alterou = false;

      for (const [antigoRelativo, novoRelativo] of mapaSubstituicoes.entries()) {
        if (conteudo.includes(antigoRelativo)) {
          conteudo = conteudo.split(antigoRelativo).join(novoRelativo);
          alterou = true;
        }
      }

      if (alterou) {
        await fs.writeFile(arquivo, conteudo, 'utf8');
        console.log(`🔗 Referências atualizadas em: ${path.relative(process.cwd(), arquivo)}`);
      }
    } catch {
      // Ignora arquivo caso não exista
    }
  }
}

async function executarPipelineImagens() {
  console.log('🔍 Iniciando varredura e otimização para .webp...\n');

  const todosArquivos = await listarArquivosRecursivo(PASTA_IMAGENS);
  const candidatos = todosArquivos.filter(arq => {
    const nome = path.basename(arq);
    return EXTENSOES_ALVO.test(nome) && !ARQUIVOS_PROTEGIDOS.test(nome);
  });

  if (candidatos.length === 0) {
    console.log('✅ Todas as imagens elegíveis já estão otimizadas em .webp!');
    return;
  }

  let bytesAntesTotal = 0;
  let bytesDepoisTotal = 0;
  const mapaSubstituicoes = new Map();

  for (const caminhoOriginal of candidatos) {
    const dir = path.dirname(caminhoOriginal);
    const nomeOriginal = path.basename(caminhoOriginal);
    const nomeWebp = gerarNomeWebpLimpo(nomeOriginal);
    const caminhoWebp = path.join(dir, nomeWebp);

    const ehBannerOuCard = /cards|banners/i.test(caminhoOriginal);
    const larguraMax = ehBannerOuCard ? 1400 : 900;

    const infoOriginal = await fs.stat(caminhoOriginal);
    bytesAntesTotal += infoOriginal.size;

    await sharp(caminhoOriginal)
      .rotate() // Preserva orientação correta de fotos tiradas em câmera/celular
      .resize({
        width: larguraMax,
        height: ehBannerOuCard ? undefined : 900,
        fit: 'inside',
        withoutEnlargement: true
      })
      .webp({ quality: 82, effort: 6 })
      .toFile(caminhoWebp);

    const infoNovo = await fs.stat(caminhoWebp);
    bytesDepoisTotal += infoNovo.size;

    // Registra o caminho antigo e o novo (ex: images/produtos/peca.jpg.jpg -> images/produtos/peca.webp)
    const relAntigo = path.relative(PASTA_DIST, caminhoOriginal).replace(/\\/g, '/');
    const relNovo = path.relative(PASTA_DIST, caminhoWebp).replace(/\\/g, '/');
    mapaSubstituicoes.set(relAntigo, relNovo);

    // Move o original pesado para _backup_imagens_originais (mantendo a dist/ enxuta)
    const destinoBackup = path.join(PASTA_BACKUP, relAntigo);
    await fs.mkdir(path.dirname(destinoBackup), { recursive: true });
    await fs.rename(caminhoOriginal, destinoBackup);

    const kbAntes = (infoOriginal.size / 1024).toFixed(1);
    const kbDepois = (infoNovo.size / 1024).toFixed(1);
    const economia = (((infoOriginal.size - infoNovo.size) / infoOriginal.size) * 100).toFixed(0);
    console.log(`✅ ${relAntigo} → ${ path.basename(relNovo) } (${kbAntes} KB → ${kbDepois} KB | -${economia}%)`);
  }

  await atualizarReferenciasNosArquivos(mapaSubstituicoes);

  const mbAntes = (bytesAntesTotal / (1024 * 1024)).toFixed(2);
  const mbDepois = (bytesDepoisTotal / (1024 * 1024)).toFixed(2);
  console.log(`\n🚀 Concluído! Peso total reduzido de ${mbAntes} MB para ${mbDepois} MB.`);
  console.log(`📦 Originais guardados com segurança em: ./_backup_imagens_originais/ (adicione essa pasta ao .gitignore)`);
}

executarPipelineImagens().catch(erro => {
  console.error('❌ Erro ao otimizar imagens:', erro);
  process.exit(1);
});