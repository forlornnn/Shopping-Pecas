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
    `<option value="" selected disabled>2. Todos os modelos (${selectMontadora.value})</option>` +
    modelosOrdenados.map(mod => `<option value="${mod}">${mod}</option>`).join('');
  selectModelo.disabled = false;

  selectAno.innerHTML = `<option value="" selected disabled>3. Ano (escolha o modelo)</option>`;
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
    `<option value="" selected disabled>3. Todos os anos compatíveis</option>` +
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

function adicionarAoCarrinho() {
  const parametrosUrl = new URLSearchParams(window.location.search);
  const skuBuscado = parametrosUrl.get('sku');
  const produto = catalogoProdutos.find(item => item.sku === skuBuscado) || catalogoProdutos[0];
  if (!produto) return;

  const inputQtd = document.getElementById('input-quantidade');
  const qtd = parseInt(inputQtd?.value, 10) || 1;

  adicionarItemNoStorage(produto, qtd);

  // Feedback rápido no botão e abertura imediata da gaveta direita
  const botao = document.getElementById('btn-adicionar-carrinho');
  if (botao) {
    const textoOriginal = botao.textContent;
    botao.textContent = "✓ Adicionado!";
    botao.classList.replace('bg-red-600', 'bg-emerald-600');
    botao.classList.replace('hover:bg-red-700', 'hover:bg-emerald-700');

    setTimeout(() => {
      botao.textContent = textoOriginal;
      botao.classList.replace('bg-emerald-600', 'bg-red-600');
      botao.classList.replace('hover:bg-emerald-700', 'hover:bg-red-700');
    }, 1200);
  }

  abrirCarrinho();
}

  setTimeout(() => {
    botao.textContent = textoOriginal;
    botao.classList.replace('bg-emerald-600', 'bg-red-600');
    botao.classList.replace('hover:bg-emerald-700', 'hover:bg-red-700');
  }, 1600);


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
  if (!lista) return; // Trava de segurança: nunca mais derruba o script se o elemento faltar

  lista.innerHTML = Object.entries(dicionarioCategorias).map(([slug, dados]) => {
    const ativo = slug === categoriaAtiva && !marcaUrlAtiva;
    const qtd = slug === 'todos'
      ? catalogoProdutos.length
      : catalogoProdutos.filter(p => p.categoriaSlug === slug).length;

    return `
      <li>
        <button type="button" onclick="selecionarCategoria('${slug}')"
          class="w-full flex items-center justify-between text-left px-3 py-2 rounded-lg transition cursor-pointer ${
            ativo
              ? 'bg-red-50 text-red-700 font-bold'
              : 'text-zinc-700 hover:bg-slate-100'
          }">
          <span>${dados.nome}</span>
          <span class="text-xs ${ativo ? 'text-red-600' : 'text-zinc-400'} font-semibold">(${qtd})</span>
        </button>
      </li>
    `;
  }).join('');
}

function selecionarCategoria(slug) {
  // Se o cliente clicar em "Catálogo Completo", limpa marcas/veículos presos e mostra todos os produtos
  if (slug === 'todos') {
    limparFiltrosCatalogo();
    return;
  }

  categoriaAtiva = slug;
  marcaUrlAtiva = '';
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo();
}

function atualizarBarraVeiculoAtivo() {
  const barra = document.getElementById('barra-veiculo-ativo');
  const texto = document.getElementById('texto-veiculo-ativo');
  if (!barra || !texto) return;

  if (!veiculoFiltroAtivo.montadora) {
    barra.classList.add('hidden');
    barra.classList.remove('flex');
    return;
  }

  const partes = [veiculoFiltroAtivo.montadora];
  if (veiculoFiltroAtivo.modelo) partes.push(veiculoFiltroAtivo.modelo);
  if (veiculoFiltroAtivo.ano) partes.push(`Ano ${veiculoFiltroAtivo.ano}`);

  texto.textContent = partes.join(' • ');
  barra.classList.remove('hidden');
  barra.classList.add('flex');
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

// ============================================================================
// 9. ESTADO GLOBAL DO CARRINHO + GAVETA LATERAL (localStorage)
// ============================================================================
const CHAVE_STORAGE_CARRINHO = 'shopping_pecas_carrinho';

const CUPONS_HOMOLOGACAO = {
  'PRIMEIRACOMPRA': { percentual: 5, descricao: '5% OFF de Primeira Compra' },
  'OFICINA10': { percentual: 10, descricao: '10% OFF Parceiro Oficina' }
};

// Declarado ANTES de qualquer inicialização para evitar erro de referência (TDZ)
let estadoCheckoutCarrinho = {
  cep: '',
  enderecoResumo: '',
  opcoesFrete: [],
  freteSelecionado: null,
  cupomAtivo: null
};

function lerCarrinhoStorage() {
  try {
    const salvo = localStorage.getItem(CHAVE_STORAGE_CARRINHO);
    return salvo ? JSON.parse(salvo) : [];
  } catch {
    return [];
  }
}

function salvarCarrinhoStorage(itens) {
  localStorage.setItem(CHAVE_STORAGE_CARRINHO, JSON.stringify(itens));
  atualizarInterfaceCarrinho();
}

function formatarMoedaBRL(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function adicionarItemNoStorage(produto, quantidade = 1) {
  const itens = lerCarrinhoStorage();
  const existente = itens.find(item => item.sku === produto.sku);

  if (existente) {
    existente.quantidade = Math.min(50, existente.quantidade + quantidade);
  } else {
    itens.push({
      sku: produto.sku,
      titulo: produto.titulo,
      marca: produto.marca,
      badge: produto.badge,
      precoNumerico: Number(produto.precoNumerico) || 0,
      imagem: produto.imagens?.[0] || '',
      quantidade
    });
  }

  salvarCarrinhoStorage(itens);
}

function alterarQtdItemCarrinho(sku, delta) {
  let itens = lerCarrinhoStorage();
  const item = itens.find(i => i.sku === sku);
  if (!item) return;

  item.quantidade += delta;
  if (item.quantidade <= 0) {
    itens = itens.filter(i => i.sku !== sku);
  } else if (item.quantidade > 50) {
    item.quantidade = 50;
  }

  salvarCarrinhoStorage(itens);
}

function removerItemCarrinho(sku) {
  const itens = lerCarrinhoStorage().filter(i => i.sku !== sku);
  salvarCarrinhoStorage(itens);
}

function criarGavetaCarrinhoGlobal() {
  const badgeHeader = document.getElementById('carrinho-contador');
  const botaoCarrinhoHeader = badgeHeader?.closest('button');
  if (botaoCarrinhoHeader && !botaoCarrinhoHeader.dataset.carrinhoLigado) {
    botaoCarrinhoHeader.addEventListener('click', abrirCarrinho);
    botaoCarrinhoHeader.dataset.carrinhoLigado = 'true';
  }

  if (document.getElementById('carrinho-drawer')) return;

  const rotaCarrinho = estaEmSubpasta ? './carrinho.html' : './pages/carrinho.html';
  const rotaCatalogo = estaEmSubpasta ? './categoria.html' : './pages/categoria.html';

  const container = document.createElement('div');
  container.innerHTML = `
    <div id="carrinho-overlay" onclick="fecharCarrinho()"
      class="fixed inset-0 z-60 bg-black/60 opacity-0 pointer-events-none transition-opacity duration-300"></div>

    <aside id="carrinho-drawer" aria-label="Meu Carrinho"
      class="fixed top-0 right-0 bottom-0 z-70 w-full sm:w-420px lg:w-[28vw] lg:min-w-390px lg:max-w-460px bg-white shadow-2xl translate-x-full transition-transform duration-300 ease-out flex flex-col border-l border-slate-200">

      <div class="bg-zinc-950 text-white px-5 py-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
        <div class="flex items-center gap-2.5">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-red-500">
            <circle cx="8" cy="21" r="1" />
            <circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
          <span class="font-extrabold text-sm tracking-wide uppercase">Meu Carrinho</span>
          <span id="carrinho-drawer-qtd"
            class="bg-red-600 text-white text-[11px] font-extrabold px-2 py-0.5 rounded-full">0</span>
        </div>
        <button type="button" onclick="fecharCarrinho()" aria-label="Fechar carrinho"
          class="p-1.5 text-zinc-400 hover:text-white rounded-lg transition cursor-pointer">
          ✕
        </button>
      </div>

      <div id="carrinho-lista-itens" class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60"></div>

      <div id="carrinho-estado-vazio" class="hidden flex-1 flex-col items-center justify-center p-8 text-center space-y-4">
        <div class="w-16 h-16 rounded-full bg-slate-100 text-zinc-400 flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            class="w-8 h-8">
            <circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
        </div>
        <div>
          <p class="font-extrabold text-zinc-900 text-base">Seu carrinho está vazio</p>
          <p class="text-xs text-zinc-500 mt-1 max-w-xs">
            Adicione kits de manutenção ou peças de reposição para conferir valores e prazo de entrega.
          </p>
        </div>
        <a href="${rotaCatalogo}" onclick="fecharCarrinho()"
          class="bg-zinc-900 hover:bg-red-600 text-white font-bold text-xs px-5 py-3 rounded-lg transition">
          Explorar Catálogo de Peças
        </a>
      </div>

      <div id="carrinho-rodape" class="p-5 bg-white border-t border-slate-200 space-y-3.5 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]">
        <div class="space-y-1">
          <div class="flex items-center justify-between text-sm">
            <span class="text-zinc-600 font-medium">Subtotal dos produtos</span>
            <strong id="carrinho-subtotal" class="text-xl font-black text-zinc-900">R$ 0,00</strong>
          </div>
          <p class="text-[11px] text-emerald-700 font-semibold text-right">
            Envio rápido c/ Nota Fiscal • Frete calculado no carrinho
          </p>
        </div>

        <div class="space-y-2 pt-1">
          <a href="${rotaCarrinho}"
            class="block w-full text-center bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm py-3.5 rounded-xl shadow-sm transition">
            Ir para o Carrinho
          </a>
          <button type="button" onclick="fecharCarrinho()"
            class="block w-full text-center bg-slate-100 hover:bg-slate-200 text-zinc-800 font-bold text-xs py-2.5 rounded-lg transition cursor-pointer">
            Continuar Comprando
          </button>
        </div>
      </div>

    </aside>
  `;

  document.body.appendChild(container);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharCarrinho();
  });
}

function atualizarInterfaceCarrinho() {
  const itens = lerCarrinhoStorage();
  const totalUnidades = itens.reduce((acc, item) => acc + (Number(item.quantidade) || 0), 0);
  const valorSubtotal = itens.reduce((acc, item) => acc + ((Number(item.precoNumerico) || 0) * (Number(item.quantidade) || 0)), 0);

  // 1. Atualiza contador vermelho do Header e da Gaveta primeiro
  const badgeHeader = document.getElementById('carrinho-contador');
  if (badgeHeader) badgeHeader.textContent = totalUnidades;

  const badgeDrawer = document.getElementById('carrinho-drawer-qtd');
  if (badgeDrawer) badgeDrawer.textContent = totalUnidades;

  // 2. Atualiza a página carrinho.html se estivermos nela
  renderizarPaginaCarrinho();

  // 3. Atualiza a gaveta lateral
  const listaEl = document.getElementById('carrinho-lista-itens');
  const vazioEl = document.getElementById('carrinho-estado-vazio');
  const rodapeEl = document.getElementById('carrinho-rodape');
  const subtotalEl = document.getElementById('carrinho-subtotal');

  if (!listaEl || !vazioEl || !rodapeEl) return;

  if (itens.length === 0) {
    listaEl.classList.add('hidden');
    rodapeEl.classList.add('hidden');
    vazioEl.classList.remove('hidden');
    vazioEl.classList.add('flex');
    return;
  }

  vazioEl.classList.add('hidden');
  vazioEl.classList.remove('flex');
  listaEl.classList.remove('hidden');
  rodapeEl.classList.remove('hidden');
  subtotalEl.textContent = formatarMoedaBRL(valorSubtotal);

  const rotaProduto = estaEmSubpasta ? './produtos.html' : './pages/produtos.html';

  listaEl.innerHTML = itens.map(item => `
    <div class="bg-white border border-slate-200 rounded-xl p-3 flex gap-3 shadow-2xs">
      <a href="${rotaProduto}?sku=${item.sku}" class="w-18 h-18 bg-white border border-slate-100 rounded-lg p-1.5 shrink-0 flex items-center justify-center">
        <img src="${resolverCaminho(item.imagem)}" alt="${item.titulo}" class="w-full h-full object-contain" />
      </a>

      <div class="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-[10px] font-bold uppercase tracking-wide text-zinc-400">${item.marca} • ${item.sku}</span>
            <button type="button" onclick="removerItemCarrinho('${item.sku}')" title="Remover item"
              class="text-zinc-400 hover:text-red-600 text-xs font-bold px-1 transition cursor-pointer">
              ✕
            </button>
          </div>
          <a href="${rotaProduto}?sku=${item.sku}" class="text-xs font-bold text-zinc-900 hover:text-red-600 line-clamp-2 mt-0.5 transition">
            ${item.titulo}
          </a>
        </div>

        <div class="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
          <div class="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-slate-50">
            <button type="button" onclick="alterarQtdItemCarrinho('${item.sku}', -1)"
              class="px-2.5 py-1 text-xs font-extrabold text-zinc-700 hover:bg-slate-200 transition cursor-pointer">−</button>
            <span class="px-2.5 text-xs font-bold text-zinc-900">${item.quantidade}</span>
            <button type="button" onclick="alterarQtdItemCarrinho('${item.sku}', 1)"
              class="px-2.5 py-1 text-xs font-extrabold text-zinc-700 hover:bg-slate-200 transition cursor-pointer">+</button>
          </div>

          <span class="text-sm font-extrabold text-zinc-900">
            ${formatarMoedaBRL(item.precoNumerico * item.quantidade)}
          </span>
        </div>
      </div>
    </div>
  `).join('');
}

function abrirCarrinho() {
  fecharMenuMobile();


  const overlay = document.getElementById('carrinho-overlay');
  const drawer = document.getElementById('carrinho-drawer');

  overlay.classList.remove('opacity-0', 'pointer-events-none');
  overlay.classList.add('opacity-100');
  drawer.classList.remove('translate-x-full');
  drawer.classList.add('translate-x-0');
  document.body.classList.add('overflow-hidden');
}

function fecharCarrinho() {
  const overlay = document.getElementById('carrinho-overlay');
  const drawer = document.getElementById('carrinho-drawer');
  if (!overlay || !drawer) return;

  overlay.classList.add('opacity-0', 'pointer-events-none');
  overlay.classList.remove('opacity-100');
  drawer.classList.add('translate-x-full');
  drawer.classList.remove('translate-x-0');
  document.body.classList.remove('overflow-hidden');
}


// ============================================================================
// 10. PÁGINA COMPLETA DO CARRINHO ESTILO KABUM (ViaCEP + BrasilAPI + Cupom)
// ============================================================================
function formatarMascaraCep(input) {
  let numeros = input.value.replace(/\D/g, '').slice(0, 8);
  if (numeros.length > 5) {
    numeros = `${numeros.slice(0, 5)}-${numeros.slice(5)}`;
  }
  input.value = numeros;
}

async function consultarEnderecoPorCep(cepLimpo) {
  // Tentativa 1: ViaCEP
  try {
    const r1 = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`);
    if (r1.ok) {
      const d1 = await r1.json();
      if (!d1.erro) {
        return {
          cep: d1.cep || `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}`,
          logradouro: d1.logradouro || '',
          bairro: d1.bairro || '',
          localidade: d1.localidade || '',
          uf: d1.uf || ''
        };
      }
      return { naoEncontrado: true };
    }
  } catch { /* segue para contingência */ }

  // Tentativa 2 (Contingência automática): BrasilAPI
  const r2 = await fetch(`https://brasilapi.com.br/api/cep/v1/${cepLimpo}`);
  if (r2.status === 404) return { naoEncontrado: true };
  if (!r2.ok) throw new Error('Falha na consulta de CEP');
  const d2 = await r2.json();
  return {
    cep: `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}`,
    logradouro: d2.street || '',
    bairro: d2.neighborhood || '',
    localidade: d2.city || '',
    uf: d2.state || ''
  };
}

async function calcularFreteCarrinho() {
  const input = document.getElementById('carrinho-input-cep');
  const boxFrete = document.getElementById('carrinho-box-frete');
  const textoEndereco = document.getElementById('carrinho-endereco-encontrado');
  const containerOpcoes = document.getElementById('carrinho-opcoes-frete');

  const cepLimpo = (input?.value || '').replace(/\D/g, '');
  if (cepLimpo.length !== 8) {
    boxFrete.classList.remove('hidden');
    textoEndereco.textContent = '⚠️ Digite um CEP válido com 8 números.';
    containerOpcoes.innerHTML = '';
    return;
  }

  boxFrete.classList.remove('hidden');
  textoEndereco.textContent = 'Consultando endereço nos Correios...';
  containerOpcoes.innerHTML = '';

  try {
    const dados = await consultarEnderecoPorCep(cepLimpo);

    if (dados.naoEncontrado) {
      textoEndereco.textContent = '❌ CEP não encontrado. Verifique os números digitados.';
      estadoCheckoutCarrinho.freteSelecionado = null;
      atualizarResumoFinanceiroCarrinho();
      return;
    }

    const rua = dados.logradouro ? `${dados.logradouro}, ` : '';
    const bairro = dados.bairro ? `${dados.bairro} — ` : '';
    const resumoLocal = `${rua}${bairro}${dados.localidade}/${dados.uf} (CEP: ${dados.cep})`;
    textoEndereco.textContent = `🚚 Entrega para: ${resumoLocal}`;

    const ufsSudeste = ['SP', 'RJ', 'MG', 'ES'];
    const ufsSulCentro = ['PR', 'SC', 'RS', 'DF', 'GO', 'MS', 'MT'];

    let valorPac = 24.90;
    let valorExpresso = 36.90;
    let prazoPac = '5 a 8 dias úteis';
    let prazoExpresso = '2 a 4 dias úteis';

    if (dados.uf === 'SP') {
      valorPac = 11.90;
      valorExpresso = 16.90;
      prazoPac = '2 a 4 dias úteis';
      prazoExpresso = ' 1 a 2 dias úteis';
    } else if (ufsSudeste.includes(dados.uf) || ufsSulCentro.includes(dados.uf)) {
      valorPac = 17.90;
      valorExpresso = 25.90;
      prazoPac = '4 a 6 dias úteis';
      prazoExpresso = '2 a 3 dias úteis';
    }

    estadoCheckoutCarrinho.cep = dados.cep;
    estadoCheckoutCarrinho.enderecoResumo = `${dados.localidade}/${dados.uf}`;
    estadoCheckoutCarrinho.opcoesFrete = [
      { id: 'expresso', nome: ' Entrega Rápida (SEDEX / Transportadora)', prazo: prazoExpresso, valor: valorExpresso },
      { id: 'pac', nome: ' Econômico (PAC)', prazo: prazoPac, valor: valorPac }
    ];
    estadoCheckoutCarrinho.freteSelecionado = estadoCheckoutCarrinho.opcoesFrete[0];

    renderizarOpcoesFreteCarrinho();
    atualizarResumoFinanceiroCarrinho();

  } catch (erro) {
    console.error('[ERRO CEP]:', erro);
    textoEndereco.textContent = '⚠️ Não foi possível consultar o CEP agora. Verifique sua conexão.';
  }
}

function renderizarOpcoesFreteCarrinho() {
  const container = document.getElementById('carrinho-opcoes-frete');
  if (!container) return;

  container.innerHTML = estadoCheckoutCarrinho.opcoesFrete.map(op => {
    const marcado = estadoCheckoutCarrinho.freteSelecionado?.id === op.id;
    return `
      <label class="flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
        marcado ? 'border-red-600 bg-red-50/40' : 'border-slate-200 hover:border-slate-300 bg-white'
      }">
        <span class="flex items-center gap-2.5">
          <input type="radio" name="frete-carrinho" value="${op.id}" ${marcado ? 'checked' : ''}
            onchange="selecionarModalidadeFrete('${op.id}')" class="accent-red-600 w-4 h-4" />
          <span>
            <strong class="block text-xs text-zinc-900">${op.nome}</strong>
            <span class="text-[11px] text-zinc-500">${op.prazo}</span>
          </span>
        </span>
        <strong class="text-sm font-extrabold text-zinc-900">${formatarMoedaBRL(op.valor)}</strong>
      </label>
    `;
  }).join('');
}

function selecionarModalidadeFrete(idFrete) {
  const escolhido = estadoCheckoutCarrinho.opcoesFrete.find(f => f.id === idFrete);
  if (escolhido) {
    estadoCheckoutCarrinho.freteSelecionado = escolhido;
    renderizarOpcoesFreteCarrinho();
    atualizarResumoFinanceiroCarrinho();
  }
}

function aplicarCupomCarrinho() {
  const input = document.getElementById('carrinho-input-cupom');
  const feedback = document.getElementById('carrinho-feedback-cupom');
  const codigo = (input?.value || '').trim().toUpperCase();

  feedback.classList.remove('hidden', 'text-emerald-700', 'text-red-600');

  if (!codigo) {
    estadoCheckoutCarrinho.cupomAtivo = null;
    feedback.textContent = 'Digite um código de cupom válido.';
    feedback.classList.add('text-red-600');
    atualizarResumoFinanceiroCarrinho();
    return;
  }

  const cupom = CUPONS_HOMOLOGACAO[codigo];
  if (!cupom) {
    estadoCheckoutCarrinho.cupomAtivo = null;
    feedback.textContent = `✕ Cupom "${codigo}" inválido. (Teste: PRIMEIRACOMPRA ou OFICINA10)`;
    feedback.classList.add('text-red-600');
    atualizarResumoFinanceiroCarrinho();
    return;
  }

  estadoCheckoutCarrinho.cupomAtivo = { codigo, percentual: cupom.percentual };
  feedback.textContent = `✓ Cupom ${codigo} aplicado: ${cupom.descricao}!`;
  feedback.classList.add('text-emerald-700');
  atualizarResumoFinanceiroCarrinho();
}

function esvaziarCarrinhoCompleto() {
  salvarCarrinhoStorage([]);
}

function renderizarPaginaCarrinho() {
  const raiz = document.getElementById('pagina-carrinho-raiz');
  if (!raiz) return;

  const itens = lerCarrinhoStorage();
  const secaoVazia = document.getElementById('pagina-carrinho-vazio');
  const secaoConteudo = document.getElementById('pagina-carrinho-conteudo');
  const containerItens = document.getElementById('pagina-carrinho-itens');

  if (itens.length === 0) {
    secaoVazia.classList.remove('hidden');
    secaoConteudo.classList.add('hidden');
    return;
  }

  secaoVazia.classList.add('hidden');
  secaoConteudo.classList.remove('hidden');

  containerItens.innerHTML = itens.map(item => {
    const subtotalLinha = (Number(item.precoNumerico) || 0) * (Number(item.quantidade) || 1);
    const pixLinha = subtotalLinha * 0.95;

    return `
      <div class="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div class="flex items-start gap-4 flex-1 min-w-0">
          <a href="./produtos.html?sku=${item.sku}"
            class="w-20 h-20 bg-white border border-slate-200 rounded-xl p-2 shrink-0 flex items-center justify-center">
            <img src="${resolverCaminho(item.imagem)}" alt="${item.titulo}" class="w-full h-full object-contain" />
          </a>

          <div class="space-y-1 min-w-0">
            <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              ${item.marca} • Cód. SKU: ${item.sku}
            </span>
            <a href="./produtos.html?sku=${item.sku}"
              class="block text-sm font-extrabold text-zinc-900 hover:text-red-600 transition line-clamp-2">
              ${item.titulo}
            </a>
            <p class="text-xs text-emerald-700 font-semibold">
              ● Em estoque • Com Nota Fiscal (NF-e)
            </p>
          </div>
        </div>

        <div class="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
          <div class="flex flex-col items-center gap-1">
            <span class="text-[10px] font-bold uppercase text-zinc-400">Quant.</span>
            <div class="flex items-center border border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
              <button type="button" onclick="alterarQtdItemCarrinho('${item.sku}', -1)"
                class="px-3 py-1.5 text-sm font-extrabold text-zinc-700 hover:bg-slate-200 transition cursor-pointer">−</button>
              <span class="px-3 text-xs font-extrabold text-zinc-900">${item.quantidade}</span>
              <button type="button" onclick="alterarQtdItemCarrinho('${item.sku}', 1)"
                class="px-3 py-1.5 text-sm font-extrabold text-zinc-700 hover:bg-slate-200 transition cursor-pointer">+</button>
            </div>
            <button type="button" onclick="removerItemCarrinho('${item.sku}')"
              class="text-[11px] font-bold text-red-600 hover:underline cursor-pointer mt-0.5">
              Remover
            </button>
          </div>

          <div class="text-right min-w-110px">
            <span class="text-[10px] font-bold uppercase text-zinc-400 block">Preço à vista no PIX</span>
            <strong class="text-lg font-black text-emerald-700">${formatarMoedaBRL(pixLinha)}</strong>
            <span class="block text-[11px] text-zinc-500">ou ${formatarMoedaBRL(subtotalLinha)} a prazo</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  atualizarResumoFinanceiroCarrinho();
}

function atualizarResumoFinanceiroCarrinho() {
  const subtotalEl = document.getElementById('resumo-subtotal');
  if (!subtotalEl) return;

  const itens = lerCarrinhoStorage();
  const subtotalProdutos = itens.reduce(
    (acc, item) => acc + ((Number(item.precoNumerico) || 0) * (Number(item.quantidade) || 1)),
    0
  );

  const descontoCupom = estadoCheckoutCarrinho.cupomAtivo
    ? subtotalProdutos * (estadoCheckoutCarrinho.cupomAtivo.percentual / 100)
    : 0;

  const produtosComCupom = Math.max(0, subtotalProdutos - descontoCupom);
  const valorFrete = estadoCheckoutCarrinho.freteSelecionado
    ? estadoCheckoutCarrinho.freteSelecionado.valor
    : 0;

  const totalPrazo = produtosComCupom + valorFrete;
  const descontoPixExtra = produtosComCupom * 0.05;
  const totalPix = (produtosComCupom - descontoPixExtra) + valorFrete;

  subtotalEl.textContent = formatarMoedaBRL(subtotalProdutos);

  const linhaCupom = document.getElementById('linha-resumo-cupom');
  if (linhaCupom) {
    if (descontoCupom > 0) {
      linhaCupom.classList.remove('hidden');
      linhaCupom.classList.add('flex');
      document.getElementById('resumo-nome-cupom').textContent = estadoCheckoutCarrinho.cupomAtivo.codigo;
      document.getElementById('resumo-valor-cupom').textContent = `- ${formatarMoedaBRL(descontoCupom)}`;
    } else {
      linhaCupom.classList.add('hidden');
      linhaCupom.classList.remove('flex');
    }
  }

  document.getElementById('resumo-frete').textContent = estadoCheckoutCarrinho.freteSelecionado
    ? formatarMoedaBRL(valorFrete)
    : 'A calcular';

  document.getElementById('resumo-total-prazo').textContent = formatarMoedaBRL(totalPrazo);
  document.getElementById('resumo-parcelas').textContent =
    `em até 3x de ${formatarMoedaBRL(totalPrazo / 3)} sem juros`;

  document.getElementById('resumo-total-pix').textContent = formatarMoedaBRL(totalPix);
  document.getElementById('resumo-economia-pix').textContent =
    `(Economia de ${formatarMoedaBRL(descontoPixExtra)} no pagamento via PIX)`;
}

const CHAVE_STORAGE_ESTADO_CHECKOUT = 'shopping_pecas_checkout_estado';

function salvarEstadoCheckoutStorage() {
  localStorage.setItem(CHAVE_STORAGE_ESTADO_CHECKOUT, JSON.stringify(estadoCheckoutCarrinho));
}

function finalizarPedidoSeguranca() {
  const itens = lerCarrinhoStorage();
  if (itens.length === 0) return;

  // Se o cliente digitou o CEP no campo mas esqueceu de clicar em "OK", leva o CEP mesmo assim
  const inputCep = document.getElementById('carrinho-input-cep');
  if (!estadoCheckoutCarrinho.cep && inputCep && inputCep.value.replace(/\D/g, '').length === 8) {
    estadoCheckoutCarrinho.cep = inputCep.value.trim();
  }

  salvarEstadoCheckoutStorage();
  window.location.href = estaEmSubpasta
    ? './checkout.html?etapa=identificacao'
    : './pages/checkout.html?etapa=identificacao';
}

// Inicialização na ordem segura (depois que todas as variáveis acima já existem)
criarGavetaCarrinhoGlobal();
atualizarInterfaceCarrinho();

// ============================================================================
// 11. DROPDOWN "MINHA CONTA" NA NAVBAR (Guest vs. Logado) + PÁGINA conta.html
// [HOMOLOGAÇÃO]: Em produção, substituir pela sessão segura HTTP-only da Wake/Backend.
// ============================================================================
const CHAVE_STORAGE_USUARIO = 'shopping_pecas_usuario';
const CHAVE_STORAGE_CONTAS_DEMO = 'shopping_pecas_contas_cadastradas';
let tipoPessoaCadastro = 'PF';

function lerUsuarioLogado() {
  try {
    const salvo = localStorage.getItem(CHAVE_STORAGE_USUARIO);
    return salvo ? JSON.parse(salvo) : null;
  } catch {
    return null;
  }
}

function salvarUsuarioLogado(dadosUsuario) {
  if (dadosUsuario) {
    localStorage.setItem(CHAVE_STORAGE_USUARIO, JSON.stringify(dadosUsuario));
  } else {
    localStorage.removeItem(CHAVE_STORAGE_USUARIO);
  }
  atualizarDropdownContaNavbar();
  renderizarPaginaConta();
}

// Injeta o menu suspenso (Popover) no ícone "Minha Conta" de qualquer página
function configurarDropdownContaGlobal() {
  const linkConta = document.querySelector('a[title="Minha Conta"]');
  if (!linkConta || linkConta.dataset.dropdownConfigurado) return;

  linkConta.dataset.dropdownConfigurado = 'true';

  // Cria um wrapper relativo ao redor do ícone para ancorar o card suspenso
  const wrapper = document.createElement('div');
  wrapper.className = 'relative flex items-center';
  linkConta.parentNode.insertBefore(wrapper, linkConta);
  wrapper.appendChild(linkConta);

  // Ajusta o gatilho para mostrar ícone + saudação curta no Desktop
  linkConta.classList.add('flex', 'items-center', 'gap-1.5', 'rounded-lg', 'hover:bg-slate-100', 'px-2', 'py-1.5');
  const spanTexto = document.createElement('span');
  spanTexto.id = 'navbar-texto-conta';
  spanTexto.className = 'hidden md:inline text-xs font-bold text-zinc-700 max-w-[95px] truncate';
  linkConta.appendChild(spanTexto);

  // Bolinha verde que aparece quando o cliente está logado
  const badgeOnline = document.createElement('span');
  badgeOnline.id = 'navbar-status-logado';
  badgeOnline.className = 'hidden absolute top-1 left-6 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white';
  wrapper.appendChild(badgeOnline);

  // Caixa do Dropdown Flutuante
  const popover = document.createElement('div');
  popover.id = 'conta-dropdown-popover';
  popover.className = 'hidden absolute right-0 top-full mt-2.5 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-[65]';
  wrapper.appendChild(popover);

  linkConta.addEventListener('click', (evento) => {
    evento.preventDefault();
    evento.stopPropagation();
    popover.classList.toggle('hidden');
  });

  // Fecha ao clicar em qualquer lugar fora do menu ou ao apertar ESC
  document.addEventListener('click', (evento) => {
    if (!wrapper.contains(evento.target)) {
      popover.classList.add('hidden');
    }
  });

  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') popover.classList.add('hidden');
  });

  atualizarDropdownContaNavbar();
}

function atualizarDropdownContaNavbar() {
  const popover = document.getElementById('conta-dropdown-popover');
  const textoNavbar = document.getElementById('navbar-texto-conta');
  const badgeOnline = document.getElementById('navbar-status-logado');
  if (!popover) return;

  const usuario = lerUsuarioLogado();
  const rotaConta = estaEmSubpasta ? './conta.html' : './pages/conta.html';

  // ESTADO 1: DESLOGADO (GUEST) -> Mostra Entrar e Criar Conta
  if (!usuario) {
    if (badgeOnline) badgeOnline.classList.add('hidden');

    popover.innerHTML = `
      <div class="space-y-3">
        <div class="pb-2.5 border-b border-slate-100">
          <p class="text-xs font-extrabold text-zinc-900">Bem-vindo ao Shopping Peças</p>
          <p class="text-[11px] text-zinc-500 mt-0.5">Acesse pedidos, NF-e e cotações B2B.</p>
        </div>

        <a href="${rotaConta}?aba=login"
          class="block w-full text-center bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs uppercase tracking-wider py-2.5 rounded-xl transition">
          Entrar
        </a>

        <div class="text-center text-xs text-zinc-600 pt-0.5">
          Cliente novo?
          <a href="${rotaConta}?aba=cadastro" class="text-red-600 font-extrabold hover:underline ml-0.5">
            Criar Conta
          </a>
        </div>
      </div>
    `;
    return;
  }

  // ESTADO 2: LOGADO -> Mostra Saudação, Minha Conta, Meus Pedidos e Sair
  const primeiroNome = (usuario.nome || 'Cliente').trim().split(' ')[0];
  if (textoNavbar) textoNavbar.textContent = `Olá, ${primeiroNome}`;
  if (badgeOnline) badgeOnline.classList.remove('hidden');

  popover.innerHTML = `
    <div class="space-y-2.5">
      <div class="pb-2.5 border-b border-slate-100">
        <span class="inline-block bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded mb-1">
          ${usuario.tipoPessoa === 'PJ' ? 'Parceiro CNPJ' : 'Conta Ativa'}
        </span>
        <p class="text-xs font-extrabold text-zinc-900 truncate">Olá, ${usuario.nome}</p>
        <p class="text-[11px] text-zinc-500 truncate">${usuario.email}</p>
      </div>

      <nav class="space-y-1 text-xs font-bold">
        <a href="${rotaConta}"
          class="flex items-center justify-between px-3 py-2 rounded-lg text-zinc-700 hover:bg-slate-100 hover:text-zinc-950 transition">
          <span>👤 Minha Conta</span>
          <span class="text-zinc-400">›</span>
        </a>
        <a href="${rotaConta}#secao-meus-pedidos"
          class="flex items-center justify-between px-3 py-2 rounded-lg text-zinc-700 hover:bg-slate-100 hover:text-zinc-950 transition">
          <span>📦 Meus Pedidos</span>
          <span class="text-zinc-400">›</span>
        </a>
      </nav>

      <div class="pt-2 border-t border-slate-100">
        <button type="button" onclick="encerrarSessaoCliente()"
          class="w-full text-left px-3 py-2 rounded-lg text-xs font-extrabold text-red-600 hover:bg-red-50 transition cursor-pointer">
          ↪ Sair
        </button>
      </div>
    </div>
  `;
}

// Funções exclusivas da página conta.html
function alternarAbaAuth(aba) {
  const formLogin = document.getElementById('form-login');
  const formCadastro = document.getElementById('form-cadastro');
  const btnLogin = document.getElementById('tab-btn-login');
  const btnCadastro = document.getElementById('tab-btn-cadastro');
  const feedback = document.getElementById('auth-feedback');

  if (!formLogin || !formCadastro) return;
  if (feedback) feedback.classList.add('hidden');

  if (aba === 'cadastro') {
    formLogin.classList.add('hidden');
    formCadastro.classList.remove('hidden');
    btnCadastro.className = 'py-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 border-red-600 text-red-600 bg-white transition cursor-pointer';
    btnLogin.className = 'py-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 border-transparent text-zinc-500 hover:text-zinc-800 transition cursor-pointer';
  } else {
    formCadastro.classList.add('hidden');
    formLogin.classList.remove('hidden');
    btnLogin.className = 'py-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 border-red-600 text-red-600 bg-white transition cursor-pointer';
    btnCadastro.className = 'py-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 border-transparent text-zinc-500 hover:text-zinc-800 transition cursor-pointer';
  }
}

function selecionarTipoPessoa(tipo) {
  tipoPessoaCadastro = tipo;
  const btnPf = document.getElementById('btn-tipo-pf');
  const btnPj = document.getElementById('btn-tipo-pj');
  const labelNome = document.getElementById('label-nome-cadastro');
  const inputNome = document.getElementById('cad-nome');
  const labelDoc = document.getElementById('label-doc-cadastro');
  const inputDoc = document.getElementById('cad-documento');

  inputDoc.value = '';

  if (tipo === 'PJ') {
    btnPj.className = 'py-2 px-3 rounded-lg text-xs font-extrabold bg-zinc-900 text-white shadow-2xs transition cursor-pointer';
    btnPf.className = 'py-2 px-3 rounded-lg text-xs font-extrabold text-zinc-600 hover:text-zinc-900 transition cursor-pointer';
    labelNome.textContent = 'Razão Social / Nome da Oficina';
    inputNome.placeholder = 'Ex: Auto Center Silva LTDA';
    labelDoc.textContent = 'CNPJ';
    inputDoc.placeholder = '00.000.000/0001-00';
    inputDoc.maxLength = 18;
  } else {
    btnPf.className = 'py-2 px-3 rounded-lg text-xs font-extrabold bg-zinc-900 text-white shadow-2xs transition cursor-pointer';
    btnPj.className = 'py-2 px-3 rounded-lg text-xs font-extrabold text-zinc-600 hover:text-zinc-900 transition cursor-pointer';
    labelNome.textContent = 'Nome Completo';
    inputNome.placeholder = 'Ex: João da Silva';
    labelDoc.textContent = 'CPF';
    inputDoc.placeholder = '000.000.000-00';
    inputDoc.maxLength = 14;
  }
}

function aplicarMascaraDocumento(input) {
  let v = input.value.replace(/\D/g, '');
  if (tipoPessoaCadastro === 'PJ') {
    v = v.slice(0, 14);
    v = v.replace(/^(\d{2})(\d)/, '$1.$2');
    v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
    v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
    v = v.replace(/(\d{4})(\d)/, '$1-$2');
  } else {
    v = v.slice(0, 11);
    v = v.replace(/(\d{3})(\d)/, '$1.$2');
    v = v.replace(/(\d{3})(\d)/, '$1.$2');
    v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  input.value = v;
}

function aplicarMascaraTelefone(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
  if (v.length > 10) v = `${v.slice(0, 10)}-${v.slice(10)}`;
  input.value = v;
}

function exibirFeedbackAuth(mensagem, erro = false) {
  const box = document.getElementById('auth-feedback');
  if (!box) return;
  box.textContent = mensagem;
  box.className = `mb-5 rounded-xl px-4 py-3 text-xs font-semibold border ${
    erro
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
  }`;
}

function processarCadastroHomologacao(evento) {
  evento.preventDefault();
  const nome = document.getElementById('cad-nome').value.trim();
  const documento = document.getElementById('cad-documento').value.trim();
  const whatsapp = document.getElementById('cad-whatsapp').value.trim();
  const email = document.getElementById('cad-email').value.trim().toLowerCase();

  const digitosDoc = documento.replace(/\D/g, '');
  if ((tipoPessoaCadastro === 'PF' && digitosDoc.length !== 11) ||
      (tipoPessoaCadastro === 'PJ' && digitosDoc.length !== 14)) {
    exibirFeedbackAuth(`Digite um ${tipoPessoaCadastro === 'PJ' ? 'CNPJ (14 dígitos)' : 'CPF (11 dígitos)'} válido.`, true);
    return;
  }

  const novoPerfil = {
    nome,
    documento,
    whatsapp,
    email,
    tipoPessoa: tipoPessoaCadastro
  };

  // Salva na lista local de contas de demonstração (sem armazenar senha em texto puro)
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE_STORAGE_CONTAS_DEMO) || '[]');
    const filtrada = lista.filter(c => c.email !== email);
    filtrada.push(novoPerfil);
    localStorage.setItem(CHAVE_STORAGE_CONTAS_DEMO, JSON.stringify(filtrada));
  } catch { /* ignora erro de storage */ }

  salvarUsuarioLogado(novoPerfil);
}

function processarLoginHomologacao(evento) {
  evento.preventDefault();
  const identificador = document.getElementById('login-email').value.trim().toLowerCase();
  if (!identificador) return;

  let contaEncontrada = null;
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE_STORAGE_CONTAS_DEMO) || '[]');
    contaEncontrada = lista.find(c =>
      c.email === identificador ||
      c.documento.replace(/\D/g, '') === identificador.replace(/\D/g, '')
    );
  } catch { /* ignora */ }

  // Se já cadastrou antes, recupera os dados reais; senão cria sessão rápida de homologação
  const perfil = contaEncontrada || {
    nome: identificador.includes('@') ? identificador.split('@')[0] : 'Cliente Shopping Peças',
    documento: '---',
    whatsapp: '---',
    email: identificador.includes('@') ? identificador : 'cliente@shoppingpecas.com.br',
    tipoPessoa: 'PF'
  };

  salvarUsuarioLogado(perfil);
}

function encerrarSessaoCliente() {
  salvarUsuarioLogado(null);
  const popover = document.getElementById('conta-dropdown-popover');
  if (popover) popover.classList.add('hidden');
}

function renderizarPaginaConta() {
  const raiz = document.getElementById('pagina-conta-raiz');
  if (!raiz) return;

  const blocoVisitante = document.getElementById('bloco-visitante-auth');
  const blocoLogado = document.getElementById('bloco-painel-logado');
  const usuario = lerUsuarioLogado();

  if (!usuario) {
    blocoLogado.classList.add('hidden');
    blocoVisitante.classList.remove('hidden');

    const params = new URLSearchParams(window.location.search);
    if (params.get('aba') === 'cadastro') {
      alternarAbaAuth('cadastro');
    } else {
      alternarAbaAuth('login');
    }
    return;
  }

  blocoVisitante.classList.add('hidden');
  blocoLogado.classList.remove('hidden');

  const iniciais = (usuario.nome || 'SP')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0].toUpperCase())
    .join('');

  document.getElementById('painel-avatar').textContent = iniciais || 'SP';
  document.getElementById('painel-badge-tipo').textContent =
    usuario.tipoPessoa === 'PJ' ? 'PARCEIRO B2B • CNPJ' : 'CLIENTE CPF';
  document.getElementById('painel-nome-cliente').textContent = usuario.nome;
  document.getElementById('painel-email-cliente').textContent = usuario.email;

  document.getElementById('dados-nome').textContent = usuario.nome;
  document.getElementById('dados-documento').textContent = usuario.documento || '---';
  document.getElementById('dados-email').textContent = usuario.email;
  document.getElementById('dados-whatsapp').textContent = usuario.whatsapp || '---';
}

// Inicializa o Dropdown da Navbar e a página Minha Conta
configurarDropdownContaGlobal();
renderizarPaginaConta();

// ============================================================================
// 12. CENTRAL INSTITUCIONAL (Troca dinâmica das 6 abas via clique ou URL ?aba=)
// ============================================================================
const TITULOS_ABAS_INSTITUCIONAL = {
  'quem-somos': 'Quem Somos',
  'duvidas': 'Dúvidas Frequentes (FAQ)',
  'trocas': 'Trocas e Devoluções',
  'envio': 'Formas de Envio e Prazo',
  'seguranca': 'Compra Segura e Pagamento',
  'privacidade': 'Privacidade e LGPD'
};

function selecionarAbaInstitucional(abaId, atualizarHistorico = true) {
  const raiz = document.getElementById('pagina-institucional-raiz');
  if (!raiz) return;

  const chaveValida = TITULOS_ABAS_INSTITUCIONAL[abaId] ? abaId : 'quem-somos';

  // Oculta todos os painéis e exibe apenas a aba selecionada
  document.querySelectorAll('.painel-institucional').forEach(painel => {
    painel.classList.toggle('hidden', painel.id !== `aba-${chaveValida}`);
  });

  // Atualiza destaque visual do menu lateral
  document.querySelectorAll('.btn-aba-inst').forEach(btn => {
    const ativo = btn.dataset.abaBtn === chaveValida;
    btn.className = ativo
      ? 'btn-aba-inst w-full flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer bg-red-50 text-red-700'
      : 'btn-aba-inst w-full flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 hover:bg-slate-100 transition cursor-pointer';
  });

  // Atualiza título da página e breadcrumb
  const nomeAba = TITULOS_ABAS_INSTITUCIONAL[chaveValida];
  const breadcrumb = document.getElementById('institucional-breadcrumb-ativo');
  if (breadcrumb) breadcrumb.textContent = nomeAba;
  document.title = `${nomeAba} | Shopping Peças`;

  if (atualizarHistorico) {
    window.history.replaceState({}, '', `?aba=${chaveValida}`);
    if (window.innerWidth < 1024) {
      document.getElementById(`aba-${chaveValida}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

function iniciarPaginaInstitucional() {
  if (!document.getElementById('pagina-institucional-raiz')) return;
  const params = new URLSearchParams(window.location.search);
  const abaUrl = params.get('aba') || window.location.hash.replace('#', '') || 'quem-somos';
  selecionarAbaInstitucional(abaUrl, false);
}

iniciarPaginaInstitucional();

// ============================================================================
// 13. FLUXO COMPLETO DE CHECKOUT (2. Identificação -> 3. Pagamento -> 4. Confirmação)
// ============================================================================
const CHAVE_STORAGE_ENDERECOS = 'shopping_pecas_enderecos';
const CHAVE_STORAGE_PEDIDOS = 'shopping_pecas_pedidos';

let estadoFluxoCheckout = {
  etapaAtual: 'identificacao',
  tipoPessoa: 'PF',
  dadosFiscais: null,
  enderecosSalvos: [],
  idEnderecoSelecionado: null,
  metodoPagamento: 'pix',
  ultimoPedidoGerado: null
};

function lerJsonLocal(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : padrao;
  } catch {
    return padrao;
  }
}

function mascaraCpfInput(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 11);
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  input.value = v;
}

function mascaraCnpjInput(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 14);
  v = v.replace(/^(\d{2})(\d)/, '$1.$2');
  v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
  v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
  v = v.replace(/(\d{4})(\d)/, '$1-$2');
  input.value = v;
}

function mascaraCartaoInput(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 16);
  v = v.replace(/(\d{4})(?=\d)/g, '$1 ');
  input.value = v;
}

function mascaraValidadeCartao(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 4);
  if (v.length > 2) v = `${v.slice(0, 2)}/${v.slice(2)}`;
  input.value = v;
}

function mostrarErroCheckout(mensagem) {
  const alerta = document.getElementById('checkout-alerta-erro');
  if (!alerta) return;
  if (!mensagem) {
    alerta.classList.add('hidden');
    alerta.textContent = '';
    return;
  }
  alerta.textContent = `⚠️ ${mensagem}`;
  alerta.classList.remove('hidden');
  alerta.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function iniciarPaginaCheckout() {
  const raiz = document.getElementById('pagina-checkout-raiz');
  if (!raiz) return;

  const params = new URLSearchParams(window.location.search);
  const etapaUrl = params.get('etapa') || 'identificacao';
  const itens = lerCarrinhoStorage();

  // Se o carrinho estiver vazio e não for visualização de pedido recém-confirmado, volta ao carrinho
  if (itens.length === 0 && etapaUrl !== 'confirmacao') {
    window.location.href = './carrinho.html';
    return;
  }

  // Recupera CEP, Frete e Cupom vindos da página carrinho.html
  const estadoSalvo = lerJsonLocal('shopping_pecas_checkout_estado', null);
  if (estadoSalvo) {
    estadoCheckoutCarrinho = { ...estadoCheckoutCarrinho, ...estadoSalvo };
  }

  // Pré-preenche dados fiscais se o cliente estiver logado em Minha Conta
  const usuarioLogado = lerUsuarioLogado();
  if (usuarioLogado) {
    document.getElementById('nfe-email').value = usuarioLogado.email || '';
    if (usuarioLogado.tipoPessoa === 'PJ') {
      alternarTipoPessoaCheckout('PJ');
      document.getElementById('nfe-razao-social').value = usuarioLogado.nome || '';
      document.getElementById('nfe-cnpj').value = usuarioLogado.documento !== '---' ? usuarioLogado.documento : '';
      document.getElementById('nfe-telefone-pj').value = usuarioLogado.whatsapp !== '---' ? usuarioLogado.whatsapp : '';
    } else {
      const partesNome = (usuarioLogado.nome || '').trim().split(' ');
      document.getElementById('nfe-nome').value = partesNome[0] || '';
      document.getElementById('nfe-sobrenome').value = partesNome.slice(1).join(' ');
      document.getElementById('nfe-cpf').value = usuarioLogado.documento !== '---' ? usuarioLogado.documento : '';
      document.getElementById('nfe-telefone').value = usuarioLogado.whatsapp !== '---' ? usuarioLogado.whatsapp : '';
      document.getElementById('end-destinatario').value = usuarioLogado.nome || '';
    }
  }

  // Carrega endereços salvos ou pré-preenche o CEP calculado lá no carrinho
  estadoFluxoCheckout.enderecosSalvos = lerJsonLocal(CHAVE_STORAGE_ENDERECOS, []);

  if (estadoFluxoCheckout.enderecosSalvos.length > 0) {
    const cepCarrinhoLimpo = (estadoCheckoutCarrinho.cep || '').replace(/\D/g, '');
    const enderecoMesmoCep = estadoFluxoCheckout.enderecosSalvos.find(
      e => e.cep.replace(/\D/g, '') === cepCarrinhoLimpo
    );
    const escolhido = enderecoMesmoCep || estadoFluxoCheckout.enderecosSalvos[0];
    estadoFluxoCheckout.idEnderecoSelecionado = escolhido.id;
    renderizarEnderecosSalvosCheckout();
    recalcularFretePorCepCheckout(escolhido.cep);
  } else if (estadoCheckoutCarrinho.cep) {
    const campoCep = document.getElementById('end-cep');
    campoCep.value = estadoCheckoutCarrinho.cep;
    aoDigitarCepIdentificacao(estadoCheckoutCarrinho.cep, true);
  }

  renderizarResumoLateralCheckout();
  irParaEtapaCheckout(etapaUrl === 'pagamento' ? 'identificacao' : etapaUrl, false);
}

function alternarTipoPessoaCheckout(tipo) {
  estadoFluxoCheckout.tipoPessoa = tipo;
  const btnPf = document.getElementById('chk-btn-pf');
  const btnPj = document.getElementById('chk-btn-pj');
  const blocoPf = document.getElementById('campos-nfe-pf');
  const blocoPj = document.getElementById('campos-nfe-pj');

  if (tipo === 'PJ') {
    blocoPf.classList.add('hidden');
    blocoPj.classList.remove('hidden');
    btnPj.className = 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-zinc-900 text-white transition cursor-pointer';
    btnPf.className = 'px-3 py-1.5 rounded-lg text-xs font-extrabold text-zinc-600 hover:text-zinc-900 transition cursor-pointer';
  } else {
    blocoPj.classList.add('hidden');
    blocoPf.classList.remove('hidden');
    btnPf.className = 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-zinc-900 text-white transition cursor-pointer';
    btnPj.className = 'px-3 py-1.5 rounded-lg text-xs font-extrabold text-zinc-600 hover:text-zinc-900 transition cursor-pointer';
  }
}

function alternarIeIsentoCheckout(checkbox) {
  const inputIe = document.getElementById('nfe-ie');
  if (checkbox.checked) {
    inputIe.value = 'ISENTO';
    inputIe.disabled = true;
  } else {
    inputIe.value = '';
    inputIe.disabled = false;
    inputIe.focus();
  }
}

function alternarSemNumeroEndereco(checkbox) {
  const inputNumero = document.getElementById('end-numero');
  if (checkbox.checked) {
    inputNumero.value = 'S/N';
    inputNumero.disabled = true;
  } else {
    inputNumero.value = '';
    inputNumero.disabled = false;
    inputNumero.focus();
  }
}

// Puxa rua, bairro, cidade e UF automaticamente pelo CEP e foca no campo *Número
async function aoDigitarCepIdentificacao(valorCep, veioDoCarrinho = false) {
  const cepLimpo = (valorCep || '').replace(/\D/g, '');
  const statusEl = document.getElementById('end-status-cep');
  if (cepLimpo.length !== 8) return;

  statusEl.textContent = 'Buscando endereço pelo CEP...';
  statusEl.className = 'text-xs font-semibold text-zinc-500 pb-2';

  try {
    const dados = await consultarEnderecoPorCep(cepLimpo);
    if (dados.naoEncontrado) {
      statusEl.textContent = '❌ CEP não encontrado. Confira os números.';
      statusEl.className = 'text-xs font-bold text-red-600 pb-2';
      return;
    }

    document.getElementById('end-logradouro').value = dados.logradouro || '';
    document.getElementById('end-bairro').value = dados.bairro || '';
    document.getElementById('end-cidade').value = dados.localidade || '';
    document.getElementById('end-uf').value = dados.uf || '';

    statusEl.textContent = veioDoCarrinho
      ? `✓ CEP ${dados.cep} importado do carrinho! Preencha apenas o Número e quem vai receber.`
      : `✓ Endereço localizado em ${dados.localidade}/${dados.uf}. Informe o Número.`;
    statusEl.className = 'text-xs font-bold text-emerald-700 pb-2';

    document.getElementById('end-numero')?.focus();
  } catch {
    statusEl.textContent = '⚠️ Preencha rua e bairro manualmente.';
  }
}

function calcularTabelaFretePorUf(uf, cepFormatado, cidade) {
  const ufsSudeste = ['SP', 'RJ', 'MG', 'ES'];
  const ufsSulCentro = ['PR', 'SC', 'RS', 'DF', 'GO', 'MS', 'MT'];

  let valorPac = 24.90, valorExpresso = 36.90;
  let prazoPac = '5 a 8 dias úteis', prazoExpresso = '2 a 4 dias úteis';

  if (uf === 'SP') {
    valorPac = 11.90; valorExpresso = 16.90;
    prazoPac = '2 a 4 dias úteis'; prazoExpresso = '1 a 2 dias úteis';
  } else if (ufsSudeste.includes(uf) || ufsSulCentro.includes(uf)) {
    valorPac = 17.90; valorExpresso = 25.90;
    prazoPac = '4 a 6 dias úteis'; prazoExpresso = '2 a 3 dias úteis';
  }

  const idAnterior = estadoCheckoutCarrinho.freteSelecionado?.id || 'expresso';
  estadoCheckoutCarrinho.cep = cepFormatado;
  estadoCheckoutCarrinho.enderecoResumo = `${cidade}/${uf}`;
  estadoCheckoutCarrinho.opcoesFrete = [
    { id: 'expresso', nome: ' Entrega Rápida (SEDEX / Transportadora)', prazo: prazoExpresso, valor: valorExpresso },
    { id: 'pac', nome: '  Econômico (PAC - Correios) ', prazo: prazoPac, valor: valorPac }
  ];
  estadoCheckoutCarrinho.freteSelecionado =
    estadoCheckoutCarrinho.opcoesFrete.find(f => f.id === idAnterior) || estadoCheckoutCarrinho.opcoesFrete[0];

  salvarEstadoCheckoutStorage();
  renderizarOpcoesFreteCheckout();
  renderizarResumoLateralCheckout();
}

async function recalcularFretePorCepCheckout(cep) {
  const cepLimpo = (cep || '').replace(/\D/g, '');
  if (cepLimpo.length !== 8) return;
  const endSalvo = estadoFluxoCheckout.enderecosSalvos.find(e => e.id === estadoFluxoCheckout.idEnderecoSelecionado);
  if (endSalvo && endSalvo.uf) {
    calcularTabelaFretePorUf(endSalvo.uf, endSalvo.cep, endSalvo.cidade);
    return;
  }
  const dados = await consultarEnderecoPorCep(cepLimpo);
  if (!dados.naoEncontrado) {
    calcularTabelaFretePorUf(dados.uf, dados.cep, dados.localidade);
  }
}

function renderizarOpcoesFreteCheckout() {
  const bloco = document.getElementById('checkout-bloco-frete-opcoes');
  const lista = document.getElementById('checkout-lista-fretes');
  if (!bloco || !lista || estadoCheckoutCarrinho.opcoesFrete.length === 0) return;

  bloco.classList.remove('hidden');
  lista.innerHTML = estadoCheckoutCarrinho.opcoesFrete.map(op => {
    const ativo = estadoCheckoutCarrinho.freteSelecionado?.id === op.id;
    return `
      <label class="flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
        ativo ? 'border-red-600 bg-red-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
      }">
        <span class="flex items-center gap-2.5">
          <input type="radio" name="frete-checkout" value="${op.id}" ${ativo ? 'checked' : ''}
            onchange="selecionarFreteNoCheckout('${op.id}')" class="accent-red-600 w-4 h-4" />
          <span>
            <strong class="block text-xs text-zinc-900">${op.nome}</strong>
            <span class="text-[11px] text-zinc-500">${op.prazo}</span>
          </span>
        </span>
        <strong class="text-sm font-extrabold text-zinc-900">${formatarMoedaBRL(op.valor)}</strong>
      </label>
    `;
  }).join('');
}

function selecionarFreteNoCheckout(idFrete) {
  const op = estadoCheckoutCarrinho.opcoesFrete.find(f => f.id === idFrete);
  if (!op) return;
  estadoCheckoutCarrinho.freteSelecionado = op;
  salvarEstadoCheckoutStorage();
  renderizarOpcoesFreteCheckout();
  renderizarResumoLateralCheckout();
}

function salvarEnderecoCheckout() {
  mostrarErroCheckout('');
  const cep = document.getElementById('end-cep').value.trim();
  const logradouro = document.getElementById('end-logradouro').value.trim();
  const numero = document.getElementById('end-numero').value.trim();
  const complemento = document.getElementById('end-complemento').value.trim();
  const bairro = document.getElementById('end-bairro').value.trim();
  const cidade = document.getElementById('end-cidade').value.trim();
  const uf = document.getElementById('end-uf').value.trim().toUpperCase();
  const destinatario = document.getElementById('end-destinatario').value.trim();

  if (cep.replace(/\D/g, '').length !== 8 || !logradouro || !numero || !bairro || !cidade || !uf || !destinatario) {
    mostrarErroCheckout('Preencha todos os campos obrigatórios (*) do endereço (incluindo Número e Quem vai receber).');
    return;
  }

  const novoEnd = {
    id: `end_${Date.now()}`,
    cep,
    logradouro,
    numero,
    complemento,
    bairro,
    cidade,
    uf,
    destinatario
  };

  estadoFluxoCheckout.enderecosSalvos.unshift(novoEnd);
  estadoFluxoCheckout.idEnderecoSelecionado = novoEnd.id;
  localStorage.setItem(CHAVE_STORAGE_ENDERECOS, JSON.stringify(estadoFluxoCheckout.enderecosSalvos));

  renderizarEnderecosSalvosCheckout();
  calcularTabelaFretePorUf(uf, cep, cidade);
}

function renderizarEnderecosSalvosCheckout() {
  const listaEl = document.getElementById('lista-enderecos-salvos');
  const formBloco = document.getElementById('bloco-form-endereco');
  const btnNovo = document.getElementById('btn-abrir-novo-endereco');
  if (!listaEl || !formBloco) return;

  if (estadoFluxoCheckout.enderecosSalvos.length === 0) {
    listaEl.classList.add('hidden');
    formBloco.classList.remove('hidden');
    btnNovo.classList.add('hidden');
    return;
  }

  formBloco.classList.add('hidden');
  listaEl.classList.remove('hidden');
  btnNovo.classList.remove('hidden');

  listaEl.innerHTML = estadoFluxoCheckout.enderecosSalvos.map(end => {
    const selecionado = end.id === estadoFluxoCheckout.idEnderecoSelecionado;
    const comp = end.complemento ? ` (${end.complemento})` : '';
    return `
      <div onclick="selecionarEnderecoSalvo('${end.id}')"
        class="p-4 rounded-xl border-2 cursor-pointer transition flex items-start justify-between gap-3 ${
          selecionado ? 'border-red-600 bg-red-50/30' : 'border-slate-200 hover:border-slate-300 bg-white'
        }">
        <div class="flex items-start gap-3">
          <input type="radio" name="endereco-salvo" ${selecionado ? 'checked' : ''} class="mt-1 accent-red-600 w-4 h-4" />
          <div class="text-xs space-y-0.5">
            <p class="font-extrabold text-sm text-zinc-900">${end.logradouro}, ${end.numero}${comp}</p>
            <p class="text-zinc-600">${end.bairro} — ${end.cidade}/${end.uf} • CEP ${end.cep}</p>
            <p class="text-zinc-500 font-semibold">Recebedor: ${end.destinatario}</p>
          </div>
        </div>
        <button type="button" onclick="event.stopPropagation(); removerEnderecoSalvo('${end.id}')"
          class="text-[11px] font-bold text-zinc-400 hover:text-red-600 cursor-pointer">
          Excluir
        </button>
      </div>
    `;
  }).join('');
}

function selecionarEnderecoSalvo(id) {
  estadoFluxoCheckout.idEnderecoSelecionado = id;
  renderizarEnderecosSalvosCheckout();
  const end = estadoFluxoCheckout.enderecosSalvos.find(e => e.id === id);
  if (end) calcularTabelaFretePorUf(end.uf, end.cep, end.cidade);
}

function removerEnderecoSalvo(id) {
  estadoFluxoCheckout.enderecosSalvos = estadoFluxoCheckout.enderecosSalvos.filter(e => e.id !== id);
  localStorage.setItem(CHAVE_STORAGE_ENDERECOS, JSON.stringify(estadoFluxoCheckout.enderecosSalvos));
  if (estadoFluxoCheckout.idEnderecoSelecionado === id) {
    estadoFluxoCheckout.idEnderecoSelecionado = estadoFluxoCheckout.enderecosSalvos[0]?.id || null;
  }
  renderizarEnderecosSalvosCheckout();
  if (estadoFluxoCheckout.idEnderecoSelecionado) {
    selecionarEnderecoSalvo(estadoFluxoCheckout.idEnderecoSelecionado);
  }
}

function abrirFormularioNovoEndereco() {
  document.getElementById('bloco-form-endereco').classList.remove('hidden');
  document.getElementById('btn-cancelar-novo-endereco').classList.remove('hidden');
  document.getElementById('titulo-form-endereco').textContent = 'Cadastrar novo endereço de entrega';
  ['end-cep', 'end-logradouro', 'end-numero', 'end-complemento', 'end-bairro', 'end-cidade', 'end-uf'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.value = ''; el.disabled = false; }
  });
  document.getElementById('end-sem-numero').checked = false;
  document.getElementById('end-cep').focus();
}

function cancelarNovoEndereco() {
  document.getElementById('bloco-form-endereco').classList.add('hidden');
}

function validarDadosIdentificacao() {
  const email = document.getElementById('nfe-email').value.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    mostrarErroCheckout('Informe um e-mail válido para receber a Nota Fiscal e o rastreamento.');
    return null;
  }

  let fiscal = null;
  if (estadoFluxoCheckout.tipoPessoa === 'PF') {
    const nome = document.getElementById('nfe-nome').value.trim();
    const sobrenome = document.getElementById('nfe-sobrenome').value.trim();
    const cpf = document.getElementById('nfe-cpf').value.trim();
    const telefone = document.getElementById('nfe-telefone').value.trim();

    if (!nome || !sobrenome || cpf.replace(/\D/g, '').length !== 11 || telefone.replace(/\D/g, '').length < 10) {
      mostrarErroCheckout('Preencha Nome, Sobrenome, CPF válido (11 dígitos) e WhatsApp para a Nota Fiscal.');
      return null;
    }
    fiscal = { tipoPessoa: 'PF', nomeCompleto: `${nome} ${sobrenome}`, documento: cpf, ie: null, telefone, email };
  } else {
    const razao = document.getElementById('nfe-razao-social').value.trim();
    const cnpj = document.getElementById('nfe-cnpj').value.trim();
    const ie = document.getElementById('nfe-ie').value.trim();
    const resp = document.getElementById('nfe-responsavel-pj').value.trim();
    const telefone = document.getElementById('nfe-telefone-pj').value.trim();

    if (!razao || cnpj.replace(/\D/g, '').length !== 14 || !ie || !resp || telefone.replace(/\D/g, '').length < 10) {
      mostrarErroCheckout('Para CNPJ, preencha Razão Social, CNPJ (14 dígitos), Inscrição Estadual (ou marque Isento), Responsável e WhatsApp.');
      return null;
    }
    fiscal = { tipoPessoa: 'PJ', nomeCompleto: razao, responsavel: resp, documento: cnpj, ie, telefone, email };
  }

  // Se o cliente preencheu o formulário de endereço mas esqueceu de clicar em "Confirmar este Endereço", tenta confirmar automaticamente
  if (!estadoFluxoCheckout.idEnderecoSelecionado) {
    salvarEnderecoCheckout();
  }

  const enderecoAtivo = estadoFluxoCheckout.enderecosSalvos.find(e => e.id === estadoFluxoCheckout.idEnderecoSelecionado);
  if (!enderecoAtivo) {
    mostrarErroCheckout('Confirme o endereço de entrega antes de avançar para o pagamento.');
    return null;
  }

  if (!estadoCheckoutCarrinho.freteSelecionado) {
    calcularTabelaFretePorUf(enderecoAtivo.uf, enderecoAtivo.cep, enderecoAtivo.cidade);
  }

  return { fiscal, endereco: enderecoAtivo };
}

function calcularTotaisCheckout() {
  const itens = lerCarrinhoStorage();
  const qtdTotal = itens.reduce((acc, i) => acc + (Number(i.quantidade) || 1), 0);
  const subtotal = itens.reduce((acc, i) => acc + ((Number(i.precoNumerico) || 0) * (Number(i.quantidade) || 1)), 0);
  const descontoCupom = estadoCheckoutCarrinho.cupomAtivo
    ? subtotal * (estadoCheckoutCarrinho.cupomAtivo.percentual / 100)
    : 0;
  const produtosLiquido = Math.max(0, subtotal - descontoCupom);
  const frete = estadoCheckoutCarrinho.freteSelecionado?.valor || 0;
  const totalPrazo = produtosLiquido + frete;
  const totalPix = (produtosLiquido * 0.95) + frete;

  return { itens, qtdTotal, subtotal, descontoCupom, frete, totalPrazo, totalPix };
}

function renderizarResumoLateralCheckout() {
  const listaItens = document.getElementById('checkout-resumo-itens');
  if (!listaItens) return;

  const t = calcularTotaisCheckout();
  listaItens.innerHTML = t.itens.map(item => `
    <div class="py-2.5 flex items-center justify-between gap-3 text-xs">
      <div class="min-w-0">
        <p class="font-bold text-zinc-900 truncate">${item.quantidade}x ${item.titulo}</p>
        <span class="text-[10px] text-zinc-400">SKU: ${item.sku}</span>
      </div>
      <strong class="text-zinc-800 shrink-0">${formatarMoedaBRL(item.precoNumerico * item.quantidade)}</strong>
    </div>
  `).join('');

  document.getElementById('chk-qtd-itens').textContent = t.qtdTotal;
  document.getElementById('chk-subtotal').textContent = formatarMoedaBRL(t.subtotal);

  const linhaCupom = document.getElementById('chk-linha-cupom');
  if (t.descontoCupom > 0 && estadoCheckoutCarrinho.cupomAtivo) {
    linhaCupom.classList.remove('hidden');
    document.getElementById('chk-nome-cupom').textContent = estadoCheckoutCarrinho.cupomAtivo.codigo;
    document.getElementById('chk-valor-cupom').textContent = `- ${formatarMoedaBRL(t.descontoCupom)}`;
  } else {
    linhaCupom.classList.add('hidden');
  }

  document.getElementById('chk-frete').textContent = estadoCheckoutCarrinho.freteSelecionado
    ? formatarMoedaBRL(t.frete)
    : 'Confirme o CEP';
  document.getElementById('chk-total-prazo').textContent = formatarMoedaBRL(t.totalPrazo);
  document.getElementById('chk-total-pix').textContent = formatarMoedaBRL(t.totalPix);

  // Atualiza valores nas abas de pagamento
  const abaPixValor = document.getElementById('valor-destaque-aba-pix');
  if (abaPixValor) abaPixValor.textContent = formatarMoedaBRL(t.totalPix);
  const abaBoletoValor = document.getElementById('valor-destaque-aba-boleto');
  if (abaBoletoValor) abaBoletoValor.textContent = formatarMoedaBRL(t.totalPrazo);

  const selectParcelas = document.getElementById('cartao-parcelas');
  if (selectParcelas) {
    selectParcelas.innerHTML = [1, 2, 3].map(n =>
      `<option value="${n}">${n}x de ${formatarMoedaBRL(t.totalPrazo / n)} sem juros</option>`
    ).join('');
  }
}

function avancarParaPagamento() {
  if (estadoFluxoCheckout.etapaAtual === 'pagamento') {
    concluirPedidoCheckout();
    return;
  }

  const validado = validarDadosIdentificacao();
  if (!validado) return;

  estadoFluxoCheckout.dadosFiscais = validado.fiscal;

  const end = validado.endereco;
  const comp = end.complemento ? ` (${end.complemento})` : '';
  document.getElementById('resumo-pag-cliente').textContent =
    `${validado.fiscal.nomeCompleto} • ${validado.fiscal.documento} (${validado.fiscal.email})`;
  document.getElementById('resumo-pag-endereco').textContent =
    `Entrega: ${end.logradouro}, ${end.numero}${comp} — ${end.bairro}, ${end.cidade}/${end.uf} (CEP ${end.cep}) • Recebedor: ${end.destinatario}`;
  document.getElementById('resumo-pag-frete').textContent =
    `Frete escolhido: ${estadoCheckoutCarrinho.freteSelecionado.nome} (${estadoCheckoutCarrinho.freteSelecionado.prazo}) — ${formatarMoedaBRL(estadoCheckoutCarrinho.freteSelecionado.valor)}`;

  irParaEtapaCheckout('pagamento');
}

function selecionarMetodoPagamento(metodo) {
  estadoFluxoCheckout.metodoPagamento = metodo;
  ['pix', 'cartao', 'boleto'].forEach(m => {
    const painel = document.getElementById(`painel-pag-${m}`);
    const botao = document.getElementById(`btn-metodo-${m}`);
    const ativo = m === metodo;
    painel.classList.toggle('hidden', !ativo);
    botao.className = ativo
      ? 'p-4 rounded-xl border-2 border-red-600 bg-red-50/40 text-left transition cursor-pointer space-y-1'
      : 'p-4 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-left transition cursor-pointer space-y-1';
  });
}

function alternarTitularCartao(checkbox) {
  document.getElementById('bloco-cpf-titular-cartao').classList.toggle('hidden', checkbox.checked);
}

function voltarEtapaCheckout() {
  if (estadoFluxoCheckout.etapaAtual === 'pagamento') {
    irParaEtapaCheckout('identificacao');
  } else {
    window.location.href = './carrinho.html';
  }
}

function irParaEtapaCheckout(etapa, atualizarUrl = true) {
  mostrarErroCheckout('');
  estadoFluxoCheckout.etapaAtual = etapa;

  const layoutColunas = document.getElementById('checkout-layout-colunas');
  const secIdentificacao = document.getElementById('etapa-identificacao');
  const secPagamento = document.getElementById('etapa-pagamento');
  const secConfirmacao = document.getElementById('etapa-confirmacao');
  const btnPrincipal = document.getElementById('btn-acao-principal-checkout');
  const btnVoltar = document.getElementById('btn-voltar-etapa-checkout');

  // Atualiza barra superior de etapas
  const configurarPasso = (idLi, idBola, numero, estado) => {
    const li = document.getElementById(idLi);
    const bola = document.getElementById(idBola);
    if (estado === 'concluido') {
      li.className = 'flex items-center justify-center gap-2 text-emerald-700';
      bola.className = 'w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] shrink-0';
      bola.textContent = '✓';
    } else if (estado === 'ativo') {
      li.className = 'flex items-center justify-center gap-2 text-red-600';
      bola.className = 'w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center text-[11px] shrink-0';
      bola.textContent = numero;
    } else {
      li.className = 'flex items-center justify-center gap-2 text-zinc-400';
      bola.className = 'w-6 h-6 rounded-full bg-slate-200 text-zinc-500 flex items-center justify-center text-[11px] shrink-0';
      bola.textContent = numero;
    }
  };

  if (etapa === 'identificacao') {
    layoutColunas.classList.remove('hidden');
    secIdentificacao.classList.remove('hidden');
    secPagamento.classList.add('hidden');
    secConfirmacao.classList.add('hidden');
    btnPrincipal.textContent = 'Ir para o Pagamento →';
    btnVoltar.textContent = '← Voltar ao Carrinho';
    document.title = 'Identificação | Checkout Shopping Peças';

    configurarPasso('step-indicador-identificacao', 'step-bolinha-identificacao', '2', 'ativo');
    configurarPasso('step-indicador-pagamento', 'step-bolinha-pagamento', '3', 'pendente');
    configurarPasso('step-indicador-confirmacao', 'step-bolinha-confirmacao', '4', 'pendente');
  } else if (etapa === 'pagamento') {
    layoutColunas.classList.remove('hidden');
    secIdentificacao.classList.add('hidden');
    secPagamento.classList.remove('hidden');
    secConfirmacao.classList.add('hidden');
    btnPrincipal.textContent = '✓ Finalizar Pedido';
    btnVoltar.textContent = '← Voltar para Identificação';
    document.title = 'Pagamento | Checkout Shopping Peças';

    configurarPasso('step-indicador-identificacao', 'step-bolinha-identificacao', '2', 'concluido');
    configurarPasso('step-indicador-pagamento', 'step-bolinha-pagamento', '3', 'ativo');
    configurarPasso('step-indicador-confirmacao', 'step-bolinha-confirmacao', '4', 'pendente');
  } else if (etapa === 'confirmacao') {
    layoutColunas.classList.add('hidden');
    secConfirmacao.classList.remove('hidden');
    document.title = 'Pedido Confirmado! | Shopping Peças';

    configurarPasso('step-indicador-identificacao', 'step-bolinha-identificacao', '2', 'concluido');
    configurarPasso('step-indicador-pagamento', 'step-bolinha-pagamento', '3', 'concluido');
    configurarPasso('step-indicador-confirmacao', 'step-bolinha-confirmacao', '4', 'concluido');
  }

  if (atualizarUrl) {
    window.history.pushState({ etapa }, '', `?etapa=${etapa}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function concluirPedidoCheckout() {
  mostrarErroCheckout('');
  const metodo = estadoFluxoCheckout.metodoPagamento;

  let detalhesPagamento = { modalidade: 'PIX à Vista (5% OFF)' };

  if (metodo === 'cartao') {
    const num = document.getElementById('cartao-numero').value.replace(/\D/g, '');
    const val = document.getElementById('cartao-validade').value.trim();
    const cvv = document.getElementById('cartao-cvv').value.trim();
    const nome = document.getElementById('cartao-nome').value.trim();
    const parcelas = parseInt(document.getElementById('cartao-parcelas').value, 10) || 1;
    const mesmoTitular = document.getElementById('cartao-mesmo-titular').checked;
    const docTitular = document.getElementById('cartao-doc-titular').value.trim();

    if (num.length < 15 || val.length !== 5 || cvv.length < 3 || !nome || (!mesmoTitular && docTitular.replace(/\D/g, '').length < 11)) {
      mostrarErroCheckout('Verifique os dados do Cartão de Crédito (Número, Validade MM/AA, CVV, Nome e CPF/CNPJ do titular).');
      return;
    }

    detalhesPagamento = {
      modalidade: `Cartão de Crédito (${parcelas}x sem juros)`,
      finalCartao: num.slice(-4),
      parcelas
    };
  } else if (metodo === 'boleto') {
    detalhesPagamento = { modalidade: 'Boleto Bancário à Vista' };
  }

  const t = calcularTotaisCheckout();
  const endereco = estadoFluxoCheckout.enderecosSalvos.find(e => e.id === estadoFluxoCheckout.idEnderecoSelecionado);
  const codigoPedido = `SP-2026${Math.floor(1000 + Math.random() * 9000)}`;
  const valorFinalCobrado = metodo === 'pix' ? t.totalPix : t.totalPrazo;

  // Estrutura pronta para integração futura com API Wake / Bling ERP + Aba "Meus Pedidos"
  const novoPedido = {
    numeroPedido: codigoPedido,
    criadoEm: new Date().toISOString(),
    dataFormatada: new Date().toLocaleDateString('pt-BR'),
    cliente: estadoFluxoCheckout.dadosFiscais,
    entrega: {
      endereco,
      frete: estadoCheckoutCarrinho.freteSelecionado
    },
    pagamento: {
      tipo: metodo,
      descricao: detalhesPagamento.modalidade,
      valorTotal: valorFinalCobrado
    },
    itens: t.itens,
    statusAtual: 'pagamento_confirmado',
    etapasRastreio: [
      { slug: 'pagamento_confirmado', titulo: 'Pagamento Confirmado', concluido: true, data: new Date().toLocaleString('pt-BR') },
      { slug: 'nfe_gerada', titulo: 'Nota Fiscal Gerada', concluido: false, data: null },
      { slug: 'pecas_separadas', titulo: 'Peças Separadas', concluido: false, data: null },
      { slug: 'transportadora', titulo: 'Entregue à Transportadora', concluido: false, data: null },
      { slug: 'saiu_entrega', titulo: 'Saiu para Entrega', concluido: false, data: null },
      { slug: 'entregue', titulo: 'Entregue', concluido: false, data: null }
    ]
  };

  console.info('[HOMOLOGAÇÃO WAKE / BLING] Payload estruturado para contabilização:', novoPedido);

  const listaPedidos = lerJsonLocal(CHAVE_STORAGE_PEDIDOS, []);
  listaPedidos.unshift(novoPedido);
  localStorage.setItem(CHAVE_STORAGE_PEDIDOS, JSON.stringify(listaPedidos));

  // Se o visitante ainda não estava logado, vincula a sessão aos dados da compra para ele já acessar Meus Pedidos
  if (!lerUsuarioLogado()) {
    salvarUsuarioLogado({
      nome: estadoFluxoCheckout.dadosFiscais.nomeCompleto,
      documento: estadoFluxoCheckout.dadosFiscais.documento,
      whatsapp: estadoFluxoCheckout.dadosFiscais.telefone,
      email: estadoFluxoCheckout.dadosFiscais.email,
      tipoPessoa: estadoFluxoCheckout.dadosFiscais.tipoPessoa
    });
  }

  // Limpa o carrinho após fechar o pedido
  salvarCarrinhoStorage([]);
  localStorage.removeItem('shopping_pecas_checkout_estado');

  estadoFluxoCheckout.ultimoPedidoGerado = novoPedido;
  preencherTelaConfirmacao(novoPedido);
  irParaEtapaCheckout('confirmacao');
}

function preencherTelaConfirmacao(pedido) {
  const primeiroNome = pedido.cliente.nomeCompleto.split(' ')[0];
  document.getElementById('conf-numero-pedido').textContent = `PEDIDO #${pedido.numeroPedido}`;
  document.getElementById('conf-titulo-obrigado').textContent = `Obrigado pela compra, ${primeiroNome}!`;
  document.getElementById('conf-email-destino').textContent = pedido.cliente.email;

  document.getElementById('conf-previa-email-corpo').innerHTML = `
    Olá, <strong>${pedido.cliente.nomeCompleto}</strong>! Confirmamos o registro do seu pedido <strong>#${pedido.numeroPedido}</strong> no valor total de <strong>${formatarMoedaBRL(pedido.pagamento.valorTotal)}</strong> (${pedido.pagamento.descricao}). Assim que sua Nota Fiscal Eletrônica (NF-e) for emitida e o pacote despachado para <strong>${pedido.entrega.endereco.cidade}/${pedido.entrega.endereco.uf}</strong>, enviaremos o código de rastreamento neste mesmo e-mail.
  `;

  const boxInstrucao = document.getElementById('conf-box-instrucao-pagamento');

  if (pedido.pagamento.tipo === 'pix') {
    const chaveCopiaCola = `00020126580014BR.GOV.BCB.PIX0136shoppingpecas-pedido-${pedido.numeroPedido.toLowerCase()}5204000053039865802BR5925SHOPPING PECAS APK COMERC6009SAO PAULO62070503***6304ABCD`;
    boxInstrucao.innerHTML = `
      <div class="flex flex-col md:flex-row items-center gap-6">
        <div class="w-36 h-36 bg-slate-100 border-2 border-emerald-500 rounded-2xl p-3 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 100 100" class="w-full h-full text-zinc-900" fill="currentColor">
            <rect x="5" y="5" width="28" height="28" rx="4"/><rect x="11" y="11" width="16" height="16" fill="white"/><rect x="15" y="15" width="8" height="8"/>
            <rect x="67" y="5" width="28" height="28" rx="4"/><rect x="73" y="11" width="16" height="16" fill="white"/><rect x="77" y="15" width="8" height="8"/>
            <rect x="5" y="67" width="28" height="28" rx="4"/><rect x="11" y="73" width="16" height="16" fill="white"/><rect x="15" y="77" width="8" height="8"/>
            <rect x="41" y="12" width="8" height="8"/><rect x="53" y="20" width="8" height="14"/><rect x="41" y="38" width="18" height="8"/>
            <rect x="12" y="43" width="20" height="8"/><rect x="39" y="52" width="10" height="18"/><rect x="56" y="48" width="16" height="8"/>
            <rect x="76" y="42" width="16" height="12"/><rect x="55" y="68" width="12" height="22"/><rect x="74" y="66" width="18" height="10"/><rect x="74" y="82" width="18" height="12"/>
          </svg>
        </div>
        <div class="flex-1 space-y-3 w-full">
          <div>
            <span class="text-xs font-extrabold uppercase text-emerald-700">Escaneie o QR Code ou copie o código abaixo</span>
            <p class="text-xl font-black text-zinc-900 mt-0.5">Valor a pagar: ${formatarMoedaBRL(pedido.pagamento.valorTotal)}</p>
          </div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="input-pix-copia-cola" type="text" readonly value="${chaveCopiaCola}"
              class="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-mono text-zinc-600" />
            <button type="button" onclick="copiarCodigoPagamento('input-pix-copia-cola', this)"
              class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase px-5 py-2.5 rounded-xl transition cursor-pointer shrink-0">
              Copiar Código PIX
            </button>
          </div>
        </div>
      </div>
    `;
  } else if (pedido.pagamento.tipo === 'boleto') {
    const linhaDigitavel = '34191.79001 01043.510047 91020.150008 8 99870000004990';
    boxInstrucao.innerHTML = `
      <div class="space-y-3">
        <span class="text-xs font-extrabold uppercase text-zinc-500">Boleto Gerado • Vencimento em 1 dia útil</span>
        <p class="text-lg font-black text-zinc-900">Valor do documento: ${formatarMoedaBRL(pedido.pagamento.valorTotal)}</p>
        <div class="flex flex-col sm:flex-row gap-2">
          <input id="input-boleto-linha" type="text" readonly value="${linhaDigitavel}"
            class="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-mono text-zinc-700" />
          <button type="button" onclick="copiarCodigoPagamento('input-boleto-linha', this)"
            class="bg-zinc-900 hover:bg-red-600 text-white font-extrabold text-xs uppercase px-5 py-2.5 rounded-xl transition cursor-pointer shrink-0">
            Copiar Linha Digitável
          </button>
        </div>
      </div>
    `;
  } else {
    boxInstrucao.innerHTML = `
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <span class="text-xs font-extrabold uppercase text-emerald-700">✓ Pagamento via Cartão em Processamento</span>
          <p class="text-base font-extrabold text-zinc-900 mt-0.5">${pedido.pagamento.descricao}</p>
          <p class="text-xs text-zinc-500">Total processado: ${formatarMoedaBRL(pedido.pagamento.valorTotal)}</p>
        </div>
        <span class="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold px-3.5 py-2 rounded-xl">
          Transação Validada
        </span>
      </div>
    `;
  }
}

function alternarPreviaEmailConfirmacao() {
  document.getElementById('conf-previa-email')?.classList.toggle('hidden');
}

function copiarCodigoPagamento(idInput, botao) {
  const input = document.getElementById(idInput);
  if (!input) return;
  navigator.clipboard.writeText(input.value);
  const original = botao.textContent;
  botao.textContent = '✓ Copiado!';
  setTimeout(() => { botao.textContent = original; }, 1800);
}

iniciarPaginaCheckout();
