// ============================================================================
// 1. CONFIGURAÇÃO DE ENDPOINTS, CAMINHOS E PLACEHOLDER DE IMAGEM
// ============================================================================
const estaEmSubpasta = window.location.pathname.includes('/pages/');
const PASTA_DADOS = estaEmSubpasta ? '../data' : './data';

const ENDPOINT_CATALOGO = `${PASTA_DADOS}/catalogo.json`;
// Opcional para escala de 21 mil SKUs: índice leve (~30 KB) só com Montadora -> Modelo -> Anos
const ENDPOINT_INDICE_VEICULOS = `${PASTA_DADOS}/indice-veiculos.json`;

const IMAGEM_PLACEHOLDER_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" fill="none">
      <rect width="300" height="200" rx="12" fill="#F8FAFC"/>
      <path d="M150 65l45 25v45l-45 25-45-25V90l45-25z" stroke="#94A3B8" stroke-width="4" stroke-linejoin="round"/>
      <text x="150" y="178" text-anchor="middle" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="bold">Imagem em atualização</text>
    </svg>
  `);

function resolverCaminho(caminho) {
  if (!caminho) return IMAGEM_PLACEHOLDER_SVG;
  const prefixo = estaEmSubpasta ? '../' : './';
  const caminhoLimpo = caminho.replace(/^(\.\.\/|\.\/)/, '');
  return `${prefixo}${caminhoLimpo}`;
}


// ============================================================================
// 2. NORMALIZADOR AUTOMOTIVO APK (Linha Leve, Utilitários e Linha Pesada)
// Unifica siglas do ERP (VW, GM, MB) e interpreta anos de 2 dígitos (91A16, AP16)
// ============================================================================
const DICIONARIO_MONTADORAS_APK = {
  // Linha Leve e Utilitários
  'volkswagen': { chave: 'volkswagen', nome: 'Volkswagen', grupo: 'leve' },
  'vw': { chave: 'volkswagen', nome: 'Volkswagen', grupo: 'leve' },
  'fiat': { chave: 'fiat', nome: 'Fiat', grupo: 'leve' },
  'chevrolet': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'chevrolet (gm)': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'gm': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'general motors': { chave: 'chevrolet', nome: 'Chevrolet (GM)', grupo: 'leve' },
  'ford': { chave: 'ford', nome: 'Ford', grupo: 'leve' },
  'renault': { chave: 'renault', nome: 'Renault', grupo: 'leve' },
  'hyundai': { chave: 'hyundai', nome: 'Hyundai', grupo: 'leve' },
  'toyota': { chave: 'toyota', nome: 'Toyota', grupo: 'leve' },
  'honda': { chave: 'honda', nome: 'Honda', grupo: 'leve' },
  'jeep': { chave: 'jeep', nome: 'Jeep', grupo: 'leve' },
  'nissan': { chave: 'nissan', nome: 'Nissan', grupo: 'leve' },
  'peugeot': { chave: 'peugeot', nome: 'Peugeot', grupo: 'leve' },
  'citroen': { chave: 'citroen', nome: 'Citroën', grupo: 'leve' },
  'citroën': { chave: 'citroen', nome: 'Citroën', grupo: 'leve' },
  'mitsubishi': { chave: 'mitsubishi', nome: 'Mitsubishi', grupo: 'leve' },
  'kia': { chave: 'kia', nome: 'Kia', grupo: 'leve' },
  'chery': { chave: 'caoa-chery', nome: 'CAOA Chery', grupo: 'leve' },
  'caoa chery': { chave: 'caoa-chery', nome: 'CAOA Chery', grupo: 'leve' },
  'byd': { chave: 'byd', nome: 'BYD', grupo: 'leve' },
  'audi': { chave: 'audi', nome: 'Audi', grupo: 'leve' },
  'bmw': { chave: 'bmw', nome: 'BMW', grupo: 'leve' },
  'land rover': { chave: 'land-rover', nome: 'Land Rover', grupo: 'leve' },
  'jac': { chave: 'jac', nome: 'JAC Motors', grupo: 'leve' },
  'troller': { chave: 'troller', nome: 'Troller', grupo: 'leve' },
  'suzuki': { chave: 'suzuki', nome: 'Suzuki', grupo: 'leve' },
  'subaru': { chave: 'subaru', nome: 'Subaru', grupo: 'leve' },
  'ssangyong': { chave: 'ssangyong', nome: 'SsangYong', grupo: 'leve' },

  // Linha Pesada, Vans, Caminhões e Ônibus
  'mercedes-benz': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'mercedes benz': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'mb': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'm.benz': { chave: 'mercedes-benz', nome: 'Mercedes-Benz', grupo: 'pesada' },
  'scania': { chave: 'scania', nome: 'Scania', grupo: 'pesada' },
  'volvo': { chave: 'volvo', nome: 'Volvo', grupo: 'pesada' },
  'iveco': { chave: 'iveco', nome: 'Iveco', grupo: 'pesada' },
  'man': { chave: 'man', nome: 'MAN', grupo: 'pesada' },
  'daf': { chave: 'daf', nome: 'DAF', grupo: 'pesada' },
  'agrale': { chave: 'agrale', nome: 'Agrale', grupo: 'pesada' },
  'marcopolo': { chave: 'marcopolo', nome: 'Marcopolo', grupo: 'pesada' },
  'volare': { chave: 'volare', nome: 'Volare', grupo: 'pesada' },
  'randon': { chave: 'randon', nome: 'Randon', grupo: 'pesada' },
  'facchini': { chave: 'facchini', nome: 'Facchini', grupo: 'pesada' }
};

function obterDadosMontadora(nomeBruto) {
  const limpo = (nomeBruto || '').trim();
  if (!limpo || limpo.toLowerCase() === 'universal') return null;

  const busca = limpo.toLowerCase();
  if (DICIONARIO_MONTADORAS_APK[busca]) {
    return DICIONARIO_MONTADORAS_APK[busca];
  }

  // Qualquer outra montadora da LISTA APK entra automaticamente formatada
  const nomeFormatado = limpo.charAt(0).toUpperCase() + limpo.slice(1);
  return { chave: busca, nome: nomeFormatado, grupo: 'outras' };
}

function normalizarMontadora(nomeBruto) {
  return obterDadosMontadora(nomeBruto)?.chave || '';
}

function converterAnoCurtoPara4Digitos(valor){
  const n = parseInt(valor, 10);
  if (Number.isNaN(n)) return null;
  if (n >= 100) return n;
  return n <= 30 ? 2000 + n : 1900 + n; // Ex: 16 -> 2016 | 91 -> 1991
}

// Suporta "2008 a 2022", "1997-2012", "91A16", "96 A 05", "AP05", "AP16", "2014"
function extrairAnosDoIntervalo(textoAnos) {
  if (!textoAnos) return [];
  const texto = String(textoAnos).trim();
  if (/todos|universal/i.test(texto)) return [];

  const anoAtual = new Date().getFullYear();
  let inicio = null;
  let fim = null;

  // 1. Formato intervalo explícito ou compacto da APK ("2008 a 2022", "96 A 05", "91A16")
  const matchIntervalo =
    texto.match(/\b(\d{2,4})\s*(?:a|até|ate|-|\/)\s*(\d{2,4})\b/i) ||
    texto.match(/\b(\d{2})A(\d{2})\b/i);

  // 2. Formato "em diante" da APK ("AP05", "AP16", "Após 2016", "2016 em diante")
  const matchEmDiante =
    texto.match(/(?:ap[oó]?s?)\s*(\d{2,4})\b/i) ||
    texto.match(/\b(\d{2,4})\s*(?:em\s*diante|>)/i);

  if (matchIntervalo) {
    inicio = converterAnoCurtoPara4Digitos(matchIntervalo[1]);
    fim = converterAnoCurtoPara4Digitos(matchIntervalo[2]);
  } else if (matchEmDiante) {
    inicio = converterAnoCurtoPara4Digitos(matchEmDiante[1]);
    fim = anoAtual;
  } else {
    const anos4Digitos = texto.match(/\b(19\d{2}|20\d{2})\b/g);
    if (!anos4Digitos) return [];
    return [...new Set(anos4Digitos.map(a => parseInt(a, 10)))].sort((a, b) => b - a);
  }

  if (!inicio || !fim) return [];
  if (inicio > fim) [inicio, fim] = [fim, inicio];

  const listaAnos = [];
  for (let ano = fim; ano >= inicio; ano--) {
    listaAnos.push(ano);
  }
  return listaAnos;
}

// Corrige o helper acima sem espaço no nome da função
function converterAnoCurtoPara4Digitos(valor) {
  const n = parseInt(valor, 10);
  if (Number.isNaN(n)) return null;
  if (n >= 100) return n;
  return n <= 30 ? 2000 + n : 1900 + n;
}


// ============================================================================
// 3. CARROSSEL DO BANNER (HOME) + BUSCA GLOBAL
// ============================================================================
const slides = document.querySelectorAll('.carousel-slide');
let currentSlide = 0;

function showSlide(index) {
  slides.forEach((slide, i) => {
    if (i === index) {
      slide.classList.remove('opacity-0', 'pointer-events-none');
      slide.classList.add('opacity-100');
    } else {
      slide.classList.remove('opacity-100');
      slide.classList.add('opacity-0', 'pointer-events-none');
    }
  });
}

function nextSlide() {
  if (slides.length === 0) return;
  currentSlide = (currentSlide + 1) % slides.length;
  showSlide(currentSlide);
}

function prevSlide() {
  if (slides.length === 0) return;
  currentSlide = (currentSlide - 1 + slides.length) % slides.length;
  showSlide(currentSlide);
}

if (slides.length > 0) {
  setInterval(nextSlide, 5000);
}

function executarBuscaGlobal() {
  const inputBusca = document.getElementById('busca-catalogo');
  if (!inputBusca) return;

  if (document.getElementById('grid-catalogo')) {
    aplicarFiltrosCatalogo();
    return;
  }

  const termo = inputBusca.value.trim();
  const rotaCategoria = estaEmSubpasta ? './categoria.html' : './pages/categoria.html';
  window.location.href = termo
    ? `${rotaCategoria}?q=${encodeURIComponent(termo)}`
    : rotaCategoria;
}

function configurarEnterBusca() {
  const inputBusca = document.getElementById('busca-catalogo');
  if (!inputBusca) return;

  inputBusca.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      executarBuscaGlobal();
    }
  });
}


// ============================================================================
// 4. ÁRVORE DE VEÍCULOS O(1) + CARREGAMENTO DE HOMOLOGAÇÃO
// ============================================================================
const dicionarioCategorias = {
  todos: {
    nome: "Catálogo Completo",
    subtitulo: "Peças de reposição e kits prontos com estoque real a pronta entrega."
  },
  suspensao: {
    nome: "Suspensão e Direção",
    subtitulo: "Amortecedores, batentes, coifas, bieletas e coxins de alta durabilidade."
  },
  palhetas: {
    nome: "Palhetas e Limpadores",
    subtitulo: "Palhetas aerodinâmicas de silicone, linha leve, pesada e braços."
  },
  grampos: {
    nome: "Grampos e Ferragens",
    subtitulo: "Kits de presilhas, grampos de porta, fechaduras e maçanetas."
  },
  tampas: {
    nome: "Tampas Automotivas",
    subtitulo: "Tampas de radiador, reservatório de expansão, combustível e óleo."
  },
  eletrica: {
    nome: "Elétrica e Cabine",
    subtitulo: "Lâmpadas, botões de vidro, relés e máquinas de vidro elétrico."
  },
  mangueiras: {
    nome: "Mangueiras e Borrachas",
    subtitulo: "Mangueiras de arrefecimento, admissão e borrachas de vedação."
  }
};

let catalogoProdutos = [];
let arvoreVeiculos = {}; // { chaveMontadora: { nome, grupo, modelos: { nomeModelo: [anos...] } } }

function construirArvoreDeProdutos(produtos) {
  const arvore = {};

  produtos.forEach(produto => {
    (produto.aplicacao || []).forEach(ap => {
      const infoMont = obterDadosMontadora(ap.montadora);
      const modeloLimpo = (ap.modelo || '').trim();
      if (!infoMont || !modeloLimpo) return;

      if (!arvore[infoMont.chave]) {
        arvore[infoMont.chave] = {
          nome: infoMont.nome,
          grupo: infoMont.grupo,
          modelos: {}
        };
      }

      if (!arvore[infoMont.chave].modelos[modeloLimpo]) {
        arvore[infoMont.chave].modelos[modeloLimpo] = new Set();
      }

      extrairAnosDoIntervalo(ap.anos).forEach(ano => {
        arvore[infoMont.chave].modelos[modeloLimpo].add(ano);
      });
    });
  });

  // Converte Sets em Arrays ordenados do ano mais novo para o mais antigo
  Object.values(arvore).forEach(dadosMont => {
    Object.keys(dadosMont.modelos).forEach(mod => {
      dadosMont.modelos[mod] = [...dadosMont.modelos[mod]].sort((a, b) => b - a);
    });
  });

  return arvore;
}

async function inicializarAplicacao() {
  configurarEnterBusca();

  const naHomeComCascata = Boolean(document.getElementById('filtro-montadora'));
  const precisaDeProdutosCompletos =
    Boolean(document.getElementById('produto-titulo')) ||
    Boolean(document.getElementById('grid-catalogo'));

  if (!naHomeComCascata && !precisaDeProdutosCompletos) return;

  try {
    // Na Home: tenta primeiro carregar indice-veiculos.json (ultraleve p/ 21 mil SKUs).
    // Se ainda não existir, usa automaticamente o catalogo.json normal.
    if (naHomeComCascata && !precisaDeProdutosCompletos) {
      const respIndice = await fetch(ENDPOINT_INDICE_VEICULOS).catch(() => null);
      if (respIndice && respIndice.ok) {
        arvoreVeiculos = await respIndice.json();
        iniciarFiltroCascataHome();
        return;
      }
    }

    const resposta = await fetch(ENDPOINT_CATALOGO);
    if (!resposta.ok) {
      throw new Error(`Erro HTTP ${resposta.status} ao buscar catálogo.`);
    }

    const dadosBrutos = await resposta.json();

    catalogoProdutos = dadosBrutos.filter(item => {
      const valido = item.ativo && item.estoque > 0 && item.precoNumerico >= 15.00;
      if (!valido) {
        console.warn(`[HOMOLOGAÇÃO] Item barrado na vitrine: ${item.sku} (Preço: R$ ${item.precoNumerico})`);
      }
      return valido;
    });

    arvoreVeiculos = construirArvoreDeProdutos(catalogoProdutos);

    iniciarFiltroCascataHome();
    carregarPaginaProduto();
    iniciarPaginaCatalogo();

  } catch (erro) {
    console.error('[ERRO DE API]:', erro);
    const contador = document.getElementById('contador-resultados');
    if (contador) contador.textContent = 'Erro ao carregar catálogo.';
  }
}


// ============================================================================
// 5. FILTRO CASCATA NA HOME (Com separação Linha Leve vs. Linha Pesada)
// ============================================================================
function iniciarFiltroCascataHome() {
  const selectMontadora = document.getElementById('filtro-montadora');
  if (!selectMontadora) return;

  const grupos = {
    leve: [],
    pesada: [],
    outras: []
  };

  Object.entries(arvoreVeiculos).forEach(([chave, dados]) => {
    const destino = grupos[dados.grupo] || grupos.outras;
    destino.push({ chave, nome: dados.nome });
  });

  Object.values(grupos).forEach(lista => lista.sort((a, b) => a.nome.localeCompare(b.nome)));

  const montarOptgroup = (rotulo, lista) => {
    if (lista.length === 0) return '';
    return `<optgroup label="${rotulo}">` +
      lista.map(m => `<option value="${m.nome}" data-chave="${m.chave}">${m.nome}</option>`).join('') +
      `</optgroup>`;
  };

  selectMontadora.innerHTML =
    `<option value="" disabled selected>1. Selecione a Montadora</option>` +
    montarOptgroup('🚗 Linha Leve e Utilitários', grupos.leve) +
    montarOptgroup('🚛 Linha Pesada, Vans e Ônibus', grupos.pesada) +
    montarOptgroup('Outras Montadoras', grupos.outras);
}

function aoSelecionarMontadoraHome() {
  const selectMontadora = document.getElementById('filtro-montadora');
  const selectModelo = document.getElementById('filtro-modelo');
  const selectAno = document.getElementById('filtro-ano');
  const aviso = document.getElementById('aviso-filtro-veiculo');

  if (aviso) aviso.classList.add('hidden');
  selectMontadora.classList.remove('border-red-600');

  const chaveMontadora = normalizarMontadora(selectMontadora.value);
  const dadosMontadora = arvoreVeiculos[chaveMontadora];
  const modelosOrdenados = dadosMontadora
    ? Object.keys(dadosMontadora.modelos).sort((a, b) => a.localeCompare(b))
    : [];

  selectModelo.innerHTML =
    `<option value="" selected>2. Todos os modelos (${selectMontadora.value})</option>` +
    modelosOrdenados.map(mod => `<option value="${mod}">${mod}</option>`).join('');
  selectModelo.disabled = false;

  selectAno.innerHTML = `<option value="" selected>3. Ano (escolha o modelo)</option>`;
  selectAno.disabled = true;
}

function aoSelecionarModeloHome() {
  const selectMontadora = document.getElementById('filtro-montadora');
  const selectModelo = document.getElementById('filtro-modelo');
  const selectAno = document.getElementById('filtro-ano');

  const chaveMontadora = normalizarMontadora(selectMontadora.value);
  const modeloEscolhido = selectModelo.value;

  if (!modeloEscolhido || !arvoreVeiculos[chaveMontadora]) {
    selectAno.innerHTML = `<option value="" selected>3. Ano (escolha o modelo)</option>`;
    selectAno.disabled = true;
    return;
  }

  const anosOrdenados = arvoreVeiculos[chaveMontadora].modelos[modeloEscolhido] || [];
  selectAno.innerHTML =
    `<option value="" selected>3. Todos os anos compatíveis</option>` +
    anosOrdenados.map(ano => `<option value="${ano}">${ano}</option>`).join('');
  selectAno.disabled = anosOrdenados.length === 0;
}

function executarFiltroVeiculoHome() {
  const selectMontadora = document.getElementById('filtro-montadora');
  const selectModelo = document.getElementById('filtro-modelo');
  const selectAno = document.getElementById('filtro-ano');
  const aviso = document.getElementById('aviso-filtro-veiculo');

  if (!selectMontadora.value) {
    if (aviso) aviso.classList.remove('hidden');
    selectMontadora.classList.add('border-red-600');
    selectMontadora.focus();
    return;
  }

  const params = new URLSearchParams();
  params.set('montadora', selectMontadora.value);
  if (selectModelo.value) params.set('modelo', selectModelo.value);
  if (selectAno.value) params.set('ano', selectAno.value);

  const rotaCategoria = estaEmSubpasta ? './categoria.html' : './pages/categoria.html';
  window.location.href = `${rotaCategoria}?${params.toString()}`;
}


// ============================================================================
// 6. PÁGINA DE PRODUTO (produtos.html)
// ============================================================================
const elementoTituloProduto = document.getElementById('produto-titulo');

function carregarPaginaProduto() {
  if (!elementoTituloProduto || catalogoProdutos.length === 0) return;

  const parametrosUrl = new URLSearchParams(window.location.search);
  const skuBuscado = parametrosUrl.get('sku');
  const produto = catalogoProdutos.find(item => item.sku === skuBuscado) || catalogoProdutos[0];

  document.getElementById('page-title').textContent = `${produto.titulo} | Shopping Peças`;
  const linkCat = document.getElementById('breadcrumb-categoria');
  linkCat.textContent = produto.categoria;
  linkCat.href = `./categoria.html?cat=${produto.categoriaSlug}`;
  document.getElementById('breadcrumb-produto').textContent = produto.titulo;

  document.getElementById('produto-badge').textContent = produto.badge;
  document.getElementById('produto-marca').textContent = produto.marca;
  document.getElementById('produto-sku').textContent = produto.sku;
  elementoTituloProduto.textContent = produto.titulo;
  document.getElementById('produto-resumo-embalagem').textContent = produto.resumoEmbalagem;

  document.getElementById('produto-preco-antigo').textContent = produto.precoAntigo;
  document.getElementById('produto-preco-atual').textContent = produto.precoAtual;
  document.getElementById('produto-desconto-tag').textContent = produto.desconto;
  document.getElementById('produto-parcelamento').textContent = produto.parcelamento;

  const imgPrincipal = document.getElementById('produto-imagem-principal');
  imgPrincipal.src = resolverCaminho(produto.imagens[0]);
  imgPrincipal.alt = produto.titulo;

  const containerMiniaturas = document.getElementById('produto-miniaturas');
  containerMiniaturas.innerHTML = (produto.imagens || []).map((imgUrl, idx) => {
    const urlResolvida = resolverCaminho(imgUrl);
    return `
      <button type="button" onclick="trocarImagemGaleria('${urlResolvida}')"
        class="w-18 h-18 rounded-lg border-2 ${idx === 0 ? 'border-red-600' : 'border-slate-200 hover:border-zinc-400'} bg-white p-1.5 shrink-0 cursor-pointer transition">
        <img src="${urlResolvida}" alt="Miniatura ${idx + 1}" class="w-full h-full object-contain" />
      </button>
    `;
  }).join('');

  const msgWhats = encodeURIComponent(`Olá! Tenho interesse / dúvida técnica sobre o produto: ${produto.titulo} (Cód: ${produto.sku}).`);
  document.getElementById('link-whatsapp-produto').href = `https://wa.me/5511941209722?text=${msgWhats}`;

  document.getElementById('tabela-aplicacao-corpo').innerHTML = (produto.aplicacao || []).map(linha => `
    <tr class="even:bg-slate-50 hover:bg-red-50/40 transition">
      <td class="py-3 px-4 font-bold text-zinc-900">${linha.montadora}</td>
      <td class="py-3 px-4 text-zinc-800">${linha.modelo}</td>
      <td class="py-3 px-4 text-zinc-600 font-medium">${linha.anos}</td>
      <td class="py-3 px-4 text-zinc-600">${linha.posicao}</td>
    </tr>
  `).join('');

  document.getElementById('produto-descricao').textContent = produto.descricao;
  document.getElementById('produto-itens-inclusos').innerHTML = (produto.itensInclusos || [])
    .map(item => `<li>${item}</li>`)
    .join('');

  document.getElementById('tabela-ficha-tecnica').innerHTML = Object.entries(produto.fichaTecnica || {}).map(([chave, valor]) => `
    <tr class="even:bg-slate-50">
      <th class="py-3 px-4 text-left text-xs font-bold uppercase tracking-wide text-zinc-500 w-2/5">${chave}</th>
      <td class="py-3 px-4 text-zinc-900 font-medium">${valor}</td>
    </tr>
  `).join('');

  const relacionados = catalogoProdutos.filter(item => item.sku !== produto.sku).slice(0, 3);
  document.getElementById('grid-relacionados').innerHTML = relacionados.map(item => `
    <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition">
      <div>
        <div class="relative bg-white border border-slate-100 h-44 rounded-lg mb-4 flex items-center justify-center">
          <span class="absolute top-2 left-2 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">${item.badge}</span>
          <img src="${resolverCaminho(item.imagens?.[0])}" alt="${item.titulo}" class="w-full h-full object-contain p-4" />
        </div>
        <span class="text-xs text-zinc-500 font-medium">${item.marca}</span>
        <h3 class="font-bold text-sm text-zinc-900 mt-1 line-clamp-2">${item.titulo}</h3>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100">
        <p class="text-xs text-zinc-400 line-through">${item.precoAntigo}</p>
        <p class="text-xl font-extrabold text-zinc-900">${item.precoAtual}</p>
        <a href="./produtos.html?sku=${item.sku}"
          class="mt-3 block w-full text-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-lg transition">
          Ver Detalhes
        </a>
      </div>
    </div>
  `).join('');
}

function trocarImagemGaleria(novaUrl) {
  document.getElementById('produto-imagem-principal').src = novaUrl;
}

function alterarQuantidade(valor) {
  const input = document.getElementById('input-quantidade');
  const atual = parseInt(input.value, 10) || 1;
  const novoValor = atual + valor;
  if (novoValor >= 1 && novoValor <= 50) {
    input.value = novoValor;
  }
}

let totalItensCarrinho = 0;
function adicionarAoCarrinho() {
  const qtd = parseInt(document.getElementById('input-quantidade').value, 10) || 1;
  totalItensCarrinho += qtd;
  document.getElementById('carrinho-contador').textContent = totalItensCarrinho;

  const botao = document.getElementById('btn-adicionar-carrinho');
  const textoOriginal = botao.textContent;
  botao.textContent = "✓ Adicionado ao Carrinho!";
  botao.classList.replace('bg-red-600', 'bg-emerald-600');
  botao.classList.replace('hover:bg-red-700', 'hover:bg-emerald-700');

  setTimeout(() => {
    botao.textContent = textoOriginal;
    botao.classList.replace('bg-emerald-600', 'bg-red-600');
    botao.classList.replace('hover:bg-emerald-700', 'hover:bg-red-700');
  }, 1600);
}

function simularFrete() {
  const inputCep = document.getElementById('input-cep');
  const cepLimpo = inputCep.value.replace(/\D/g, '');
  const boxResultado = document.getElementById('resultado-frete');

  boxResultado.classList.remove('hidden');
  if (cepLimpo.length !== 8) {
    boxResultado.innerHTML = `<p class="text-red-600 font-semibold">Digite um CEP válido com 8 números.</p>`;
    return;
  }

  boxResultado.innerHTML = `
    <div class="flex justify-between items-center pb-2 border-b border-slate-200">
      <div>
        <p class="font-bold text-zinc-900">⚡ Expresso (SEDEX / Transportadora)</p>
        <p class="text-zinc-500">Chega entre 1 e 3 dias úteis</p>
      </div>
      <span class="font-extrabold text-zinc-900">R$ 16,90</span>
    </div>
    <div class="flex justify-between items-center pt-1">
      <div>
        <p class="font-bold text-zinc-900">📦 Econômico (PAC)</p>
        <p class="text-zinc-500">Chega entre 4 e 7 dias úteis</p>
      </div>
      <span class="font-extrabold text-zinc-900">R$ 11,90</span>
    </div>
  `;
}


// ============================================================================
// 7. PÁGINA DE CATÁLOGO / CATEGORIAS (Suporte completo a ?marca=, ?cat=, ?q=)
// ============================================================================
const gridCatalogo = document.getElementById('grid-catalogo');
let categoriaAtiva = 'todos';
let marcaUrlAtiva = '';
let veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };

function iniciarPaginaCatalogo() {
  if (!gridCatalogo) return;

  renderizarFiltrosLateraisDinamicos();

  const params = new URLSearchParams(window.location.search);
  const catUrl = params.get('cat');
  const tipoUrl = params.get('tipo');
  const termoUrl = params.get('q');
  const marcaUrl = params.get('marca');
  const montadoraUrl = params.get('montadora');
  const modeloUrl = params.get('modelo');
  const anoUrl = params.get('ano');

  if (catUrl && dicionarioCategorias[catUrl]) {
    categoriaAtiva = catUrl;
  }

  if (tipoUrl) {
    const checkTipo = document.querySelector(`.filtro-tipo[value="${tipoUrl}"]`);
    if (checkTipo) checkTipo.checked = true;
  }

  if (marcaUrl) {
    let encontrouCheckbox = false;
    document.querySelectorAll('.filtro-marca').forEach(chk => {
      if (chk.value.toLowerCase().includes(marcaUrl.toLowerCase())) {
        chk.checked = true;
        encontrouCheckbox = true;
      }
    });
    // Se a marca clicada ainda não tiver SKU no JSON atual, mantém o filtro ativo
    if (!encontrouCheckbox) {
      marcaUrlAtiva = marcaUrl;
    }
  }

  if (montadoraUrl) {
    veiculoFiltroAtivo = {
      montadora: montadoraUrl,
      modelo: modeloUrl || '',
      ano: anoUrl || ''
    };

    document.querySelectorAll('.filtro-montadora').forEach(chk => {
      if (chk.value === normalizarMontadora(montadoraUrl)) {
        chk.checked = true;
      }
    });
  }

  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) {
    if (termoUrl) inputBusca.value = termoUrl;
    inputBusca.addEventListener('input', aplicarFiltrosCatalogo);
  }

  renderizarMenuCategorias();
  aplicarFiltrosCatalogo();
}

function renderizarFiltrosLateraisDinamicos() {
  const containerMontadoras = document.getElementById('lista-filtro-montadoras');
  const containerMarcas = document.getElementById('lista-filtro-marcas');

  if (containerMontadoras) {
    const contagemMontadoras = new Map();

    catalogoProdutos.forEach(item => {
      const chavesDoProduto = new Set();
      (item.montadoras || []).forEach(m => {
        const info = obterDadosMontadora(m);
        if (info) chavesDoProduto.add(JSON.stringify(info));
      });
      (item.aplicacao || []).forEach(ap => {
        const info = obterDadosMontadora(ap.montadora);
        if (info) chavesDoProduto.add(JSON.stringify(info));
      });

      chavesDoProduto.forEach(jsonInfo => {
        const info = JSON.parse(jsonInfo);
        const atual = contagemMontadoras.get(info.chave) || { nome: info.nome, qtd: 0 };
        atual.qtd += 1;
        contagemMontadoras.set(info.chave, atual);
      });
    });

    const listaOrdenada = [...contagemMontadoras.entries()]
      .sort((a, b) => a[1].nome.localeCompare(b[1].nome));

    containerMontadoras.innerHTML = listaOrdenada.map(([chave, dados]) => `
      <label class="flex items-center justify-between gap-2 cursor-pointer hover:text-zinc-950">
        <span class="flex items-center gap-2.5">
          <input type="checkbox" value="${chave}" onchange="aoAlterarCheckboxMontadora()" class="filtro-montadora accent-red-600 w-4 h-4 rounded">
          <span>${dados.nome}</span>
        </span>
        <span class="text-xs text-zinc-400 font-semibold">(${dados.qtd})</span>
      </label>
    `).join('');
  }

  if (containerMarcas) {
    const contagemMarcas = new Map();
    catalogoProdutos.forEach(item => {
      if (!item.marca) return;
      contagemMarcas.set(item.marca, (contagemMarcas.get(item.marca) || 0) + 1);
    });

    const marcasOrdenadas = [...contagemMarcas.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    containerMarcas.innerHTML = marcasOrdenadas.map(([marca, qtd]) => `
      <label class="flex items-center justify-between gap-2 cursor-pointer hover:text-zinc-950">
        <span class="flex items-center gap-2.5">
          <input type="checkbox" value="${marca}" onchange="marcaUrlAtiva = ''; aplicarFiltrosCatalogo()" class="filtro-marca accent-red-600 w-4 h-4 rounded">
          <span>${marca}</span>
        </span>
        <span class="text-xs text-zinc-400 font-semibold">(${qtd})</span>
      </label>
    `).join('');
  }
}

function filtrarListaMontadorasLateral() {
  const termo = (document.getElementById('busca-filtro-montadora')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#lista-filtro-montadoras label').forEach(label => {
    const visivel = !termo || label.textContent.toLowerCase().includes(termo);
    label.classList.toggle('hidden', !visivel);
  });
}

function aoAlterarCheckboxMontadora() {
  if (veiculoFiltroAtivo.montadora) {
    const chaveAtiva = normalizarMontadora(veiculoFiltroAtivo.montadora);
    const aindaMarcada = [...document.querySelectorAll('.filtro-montadora:checked')]
      .some(el => el.value === chaveAtiva);
    if (!aindaMarcada) {
      veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };
      window.history.replaceState({}, '', window.location.pathname);
    }
  }
  aplicarFiltrosCatalogo();
}

function renderizarMenuCategorias() {
  const lista = document.getElementById('lista-filtro-categorias');
  lista.innerHTML = Object.entries(dicionarioCategorias).map(([slug, dados]) => {
    const ativo = slug === categoriaAtiva;
    return `
      <li>
        <button type="button" onclick="selecionarCategoria('${slug}')"
          class="w-full text-left px-3 py-2 rounded-lg transition cursor-pointer ${
            ativo
              ? 'bg-red-50 text-red-700 font-bold'
              : 'text-zinc-700 hover:bg-slate-100'
          }">
          ${dados.nome}
        </button>
      </li>
    `;
  }).join('');
}

function selecionarCategoria(slug) {
  categoriaAtiva = slug;
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo();
}

function atualizarBarraVeiculoAtivo() {
  const barra = document.getElementById('barra-veiculo-ativo');
  const texto = document.getElementById('texto-veiculo-ativo');
  if (!barra || !texto) return;

  if (!veiculoFiltroAtivo.montadora) {
    barra.classList.add('hidden');
    return;
  }

  const partes = [veiculoFiltroAtivo.montadora];
  if (veiculoFiltroAtivo.modelo) partes.push(veiculoFiltroAtivo.modelo);
  if (veiculoFiltroAtivo.ano) partes.push(`Ano ${veiculoFiltroAtivo.ano}`);

  texto.textContent = partes.join(' • ');
  barra.classList.remove('hidden');
}

function removerFiltroVeiculo() {
  veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };
  document.querySelectorAll('.filtro-montadora').forEach(el => el.checked = false);
  window.history.replaceState({}, '', window.location.pathname);
  aplicarFiltrosCatalogo();
}

function aplicarFiltrosCatalogo() {
  if (!gridCatalogo) return;

  atualizarBarraVeiculoAtivo();

  const infoCat = dicionarioCategorias[categoriaAtiva] || dicionarioCategorias.todos;
  const tituloExibicao = marcaUrlAtiva ? `Fabricante: ${marcaUrlAtiva}` : infoCat.nome;

  document.getElementById('catalogo-page-title').textContent = `${tituloExibicao} | Shopping Peças`;
  document.getElementById('catalogo-titulo').textContent = tituloExibicao;
  document.getElementById('catalogo-subtitulo').textContent = infoCat.subtitulo;

  const sep = document.getElementById('breadcrumb-sep-cat');
  const crumbAtual = document.getElementById('breadcrumb-atual');
  if (categoriaAtiva === 'todos' && !marcaUrlAtiva) {
    sep.classList.add('hidden');
    crumbAtual.classList.add('hidden');
  } else {
    sep.classList.remove('hidden');
    crumbAtual.classList.remove('hidden');
    crumbAtual.textContent = tituloExibicao;
  }

  const termoBusca = (document.getElementById('busca-catalogo')?.value || '').trim().toLowerCase();
  const montadorasMarcadas = [...document.querySelectorAll('.filtro-montadora:checked')].map(el => el.value);
  const marcasMarcadas = [...document.querySelectorAll('.filtro-marca:checked')].map(el => el.value);
  const tiposMarcados = [...document.querySelectorAll('.filtro-tipo:checked')].map(el => el.value);
  const ordenacao = document.getElementById('ordenar-por').value;

  let filtrados = catalogoProdutos.filter(item => {
    const passaCategoria = categoriaAtiva === 'todos' || item.categoriaSlug === categoriaAtiva;

    const passaBusca = !termoBusca ||
      item.titulo.toLowerCase().includes(termoBusca) ||
      item.sku.toLowerCase().includes(termoBusca) ||
      item.marca.toLowerCase().includes(termoBusca) ||
      (item.aplicacao || []).some(ap =>
        ap.modelo.toLowerCase().includes(termoBusca) ||
        ap.montadora.toLowerCase().includes(termoBusca)
      );

    const passaMontadora = montadorasMarcadas.length === 0 ||
      (item.montadoras || []).some(m => montadorasMarcadas.includes(normalizarMontadora(m))) ||
      (item.aplicacao || []).some(ap => montadorasMarcadas.includes(normalizarMontadora(ap.montadora)));

    const passaMarca = marcaUrlAtiva
      ? (item.marca || '').toLowerCase().includes(marcaUrlAtiva.toLowerCase())
      : (marcasMarcadas.length === 0 || marcasMarcadas.includes(item.marca));

    const passaTipo = tiposMarcados.length === 0 || tiposMarcados.includes(item.tipoVenda);

    const passaVeiculoCascata = !veiculoFiltroAtivo.montadora || (item.aplicacao || []).some(ap => {
      const mesmaMontadora = normalizarMontadora(ap.montadora) === normalizarMontadora(veiculoFiltroAtivo.montadora);
      const mesmoModelo = !veiculoFiltroAtivo.modelo || ap.modelo === veiculoFiltroAtivo.modelo;
      const aceitaTodosAnos = /todos|universal/i.test(ap.anos || '');
      const mesmoAno = !veiculoFiltroAtivo.ano || aceitaTodosAnos ||
        extrairAnosDoIntervalo(ap.anos).includes(parseInt(veiculoFiltroAtivo.ano, 10));
      return mesmaMontadora && mesmoModelo && mesmoAno;
    });

    return passaCategoria && passaBusca && passaMontadora && passaMarca && passaTipo && passaVeiculoCascata;
  });

  filtrados.sort((a, b) => {
    if (ordenacao === 'menor-preco') return a.precoNumerico - b.precoNumerico;
    if (ordenacao === 'maior-preco') return b.precoNumerico - a.precoNumerico;
    if (ordenacao === 'maior-desconto') return b.descontoNumerico - a.descontoNumerico;
    return a.prioridade - b.prioridade;
  });

  const contador = document.getElementById('contador-resultados');
  contador.textContent = `${filtrados.length} ${filtrados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`;

  const estadoVazio = document.getElementById('estado-vazio');
  if (filtrados.length === 0) {
    gridCatalogo.innerHTML = '';
    estadoVazio.classList.remove('hidden');
    return;
  }

  estadoVazio.classList.add('hidden');
  gridCatalogo.innerHTML = filtrados.map(item => `
    <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-lg transition">
      <div>
        <div class="relative bg-white border border-slate-100 h-44 rounded-lg mb-4 flex items-center justify-center">
          <span class="absolute top-2 left-2 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">${item.badge}</span>
          <span class="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded">${item.desconto}</span>
          <img src="${resolverCaminho(item.imagens?.[0])}" alt="${item.titulo}" class="w-full h-full object-contain p-4" />
        </div>
        <span class="text-xs text-zinc-500 font-medium">${item.marca}</span>
        <h3 class="font-bold text-sm text-zinc-900 mt-1 line-clamp-2">${item.titulo}</h3>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100">
        <p class="text-xs text-zinc-400 line-through">${item.precoAntigo}</p>
        <p class="text-xl font-extrabold text-zinc-900">${item.precoAtual}</p>
        <a href="./produtos.html?sku=${item.sku}"
          class="mt-3 block w-full text-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-lg transition">
          Comprar
        </a>
      </div>
    </div>
  `).join('');
}

function limparFiltrosCatalogo() {
  categoriaAtiva = 'todos';
  marcaUrlAtiva = '';
  veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };
  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) inputBusca.value = '';
  const buscaMont = document.getElementById('busca-filtro-montadora');
  if (buscaMont) buscaMont.value = '';
  filtrarListaMontadorasLateral();

  document.querySelectorAll('.filtro-montadora, .filtro-marca, .filtro-tipo').forEach(el => el.checked = false);
  document.getElementById('ordenar-por').value = 'relevancia';
  window.history.replaceState({}, '', window.location.pathname);
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo();
}

function alternarFiltrosMobile() {
  const painel = document.getElementById('painel-filtros');
  if (!painel) return;
  painel.classList.toggle('hidden');
  if (!painel.classList.contains('hidden')) {
    painel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}


// ============================================================================
// 8. MENU HAMBÚRGUER MOBILE / TABLET (Gaveta Off-Canvas Global nas 3 páginas)
// ============================================================================
function criarMenuMobileGlobal() {
  if (document.getElementById('menu-mobile-drawer')) return;

  const rotaHome = estaEmSubpasta ? '../index.html' : './index.html';
  const rotaCat = estaEmSubpasta ? './categoria.html' : './pages/categoria.html';

  const linksDepartamentos = Object.entries(dicionarioCategorias)
    .filter(([slug]) => slug !== 'todos')
    .map(([slug, dados]) => `
      <li>
        <a href="${rotaCat}?cat=${slug}" onclick="fecharMenuMobile()"
          class="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-red-50 hover:text-red-600 transition">
          <span>${dados.nome}</span>
          <span class="text-zinc-400 text-xs">›</span>
        </a>
      </li>
    `).join('');

  const marcasPrincipais = ['Universal', 'Amortex', 'Unick', 'Uniflex', 'Micro', 'Carto'];
  const chipsMarcas = marcasPrincipais.map(marca => `
    <a href="${rotaCat}?marca=${marca}" onclick="fecharMenuMobile()"
      class="bg-slate-100 hover:bg-red-50 hover:text-red-600 border border-slate-200 rounded-md py-2 px-2.5 text-xs font-bold text-zinc-700 text-center transition">
      ${marca.toUpperCase()}
    </a>
  `).join('');

  const container = document.createElement('div');
  container.innerHTML = `
    <!-- Fundo escurecido -->
    <div id="menu-mobile-overlay" onclick="fecharMenuMobile()"
      class="fixed inset-0 z-60 bg-black/60 opacity-0 pointer-events-none transition-opacity duration-300"></div>

    <!-- Gaveta Lateral -->
    <aside id="menu-mobile-drawer" aria-label="Menu Mobile"
      class="fixed top-0 left-0 bottom-0 z-70 w-80 max-w-[85vw] bg-white shadow-2xl -translate-x-full transition-transform duration-300 ease-out flex flex-col">

      <!-- Topo da Gaveta -->
      <div class="bg-zinc-950 text-white px-5 py-4 flex items-center justify-between border-b border-zinc-800">
        <span class="font-extrabold text-sm tracking-wide uppercase">Menu • Shopping Peças</span>
        <button type="button" onclick="fecharMenuMobile()" aria-label="Fechar menu"
          class="p-1.5 text-zinc-400 hover:text-white rounded-lg transition cursor-pointer">
          ✕
        </button>
      </div>

      <!-- Conteúdo Rolável -->
      <div class="flex-1 overflow-y-auto p-4 space-y-6">

        <!-- Atalhos Principais -->
        <div class="space-y-1">
          <a href="${rotaHome}" onclick="fecharMenuMobile()"
            class="block px-3 py-2.5 rounded-lg text-sm font-bold text-zinc-900 hover:bg-slate-100 transition">
            🏠 Página Inicial
          </a>
          <a href="${rotaCat}" onclick="fecharMenuMobile()"
            class="block px-3 py-2.5 rounded-lg text-sm font-bold text-red-600 bg-red-50/70 hover:bg-red-50 transition">
            📦 Catálogo Completo
          </a>
          <a href="${rotaCat}?tipo=kit" onclick="fecharMenuMobile()"
            class="block px-3 py-2.5 rounded-lg text-sm font-bold text-zinc-900 hover:bg-slate-100 transition">
            🔧 Kits para Oficinas
          </a>
        </div>

        <!-- 6 Departamentos -->
        <div class="pt-4 border-t border-slate-200">
          <p class="px-3 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-2">Departamentos</p>
          <ul class="space-y-0.5">
            ${linksDepartamentos}
          </ul>
        </div>

        <!-- Fabricantes -->
        <div class="pt-4 border-t border-slate-200">
          <p class="px-3 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-2.5">Fabricantes Parceiros</p>
          <div class="grid grid-cols-2 gap-2 px-1">
            ${chipsMarcas}
          </div>
        </div>
      </div>

      <!-- Rodapé Fixo da Gaveta (WhatsApp / B2B) -->
      <div class="p-4 border-t border-slate-200 bg-slate-50 space-y-2">
        <a href="https://wa.me/5511941209722" target="_blank"
          class="block w-full text-center bg-zinc-900 hover:bg-red-600 text-white font-bold text-xs py-3 rounded-lg transition">
          Cotação B2B / Atendimento WhatsApp
        </a>
      </div>
    </aside>
  `;

  document.body.appendChild(container);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenuMobile();
  });
}

function alternarMenuMobile() {
  criarMenuMobileGlobal();
  const drawer = document.getElementById('menu-mobile-drawer');
  const aberto = drawer.classList.contains('translate-x-0');
  if (aberto) {
    fecharMenuMobile();
  } else {
    abrirMenuMobile();
  }
}

function abrirMenuMobile() {
  criarMenuMobileGlobal();
  const overlay = document.getElementById('menu-mobile-overlay');
  const drawer = document.getElementById('menu-mobile-drawer');

  overlay.classList.remove('opacity-0', 'pointer-events-none');
  overlay.classList.add('opacity-100');
  drawer.classList.remove('-translate-x-full');
  drawer.classList.add('translate-x-0');
  document.body.classList.add('overflow-hidden');
}

function fecharMenuMobile() {
  const overlay = document.getElementById('menu-mobile-overlay');
  const drawer = document.getElementById('menu-mobile-drawer');
  if (!overlay || !drawer) return;

  overlay.classList.add('opacity-0', 'pointer-events-none');
  overlay.classList.remove('opacity-100');
  drawer.classList.add('-translate-x-full');
  drawer.classList.remove('translate-x-0');
  document.body.classList.remove('overflow-hidden');
}

// Inicializa menu mobile e dados da aplicação
criarMenuMobileGlobal();
inicializarAplicacao();