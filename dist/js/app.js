// ============================================================================
// 1. CARROSSEL DO BANNER (HOME)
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


// ============================================================================
// 2. DICIONÁRIO DE CATEGORIAS + BANCO DE PRODUTOS DO PROTÓTIPO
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

const catalogoProdutos = [
  {
    sku: "APK-10420",
    categoriaSlug: "grampos",
    categoria: "Grampos e Ferragens",
    tipoVenda: "kit",
    prioridade: 1,
    montadoras: ["Volkswagen"],
    badge: "KIT 20 PEÇAS",
    marca: "Universal Automotive",
    titulo: "Kit 20 Grampos Fixação Forro de Porta Linha VW Gol / Voyage / Saveiro G5 G6",
    resumoEmbalagem: "Pacote fechado com 20 grampos de fixação padrão original VW",
    precoAntigo: "R$ 44,90",
    precoAtual: "R$ 34,90",
    precoNumerico: 34.90,
    desconto: "22% OFF",
    descontoNumerico: 22,
    parcelamento: "ou em até 2x de R$ 17,45 sem juros no cartão",
    imagens: [
      "../images/cards/kit-grampos-gol-voyage-saveiro.jpg.jpg"
    ],
    descricao: "Conjunto de grampos de fixação em nylon de engenharia de alta resistência, desenvolvido nas medidas originais para travamento firme do forro de porta sem folgas ou ruídos internos na cabine. Ideal para reposição completa em manutenções preventivas ou oficinas.",
    itensInclusos: [
      "20x Grampos plásticos de fixação do forro de porta (encaixe duplo)",
      "Nota Fiscal Eletrônica (NF-e) emitida para CPF ou CNPJ",
      "Recomendação: substitua todos os grampos ressecados ao desmontar o forro para evitar vibrações"
    ],
    aplicacao: [
      { montadora: "Volkswagen", modelo: "Gol G5 / G6 / G7", anos: "2008 a 2022", posicao: "Forro de Porta Dianteiro e Traseiro" },
      { montadora: "Volkswagen", modelo: "Voyage G5 / G6 / G7", anos: "2008 a 2022", posicao: "Forro de Porta Dianteiro e Traseiro" },
      { montadora: "Volkswagen", modelo: "Saveiro G5 / G6 / G7", anos: "2009 a 2023", posicao: "Forro de Porta Direito e Esquerdo" }
    ],
    fichaTecnica: {
      "Fabricante": "Universal Automotive",
      "Código SKU / APK": "APK-10420",
      "Material": "Nylon Poliamida de Alta Resistência",
      "Cor": "Branco Natural (Padrão Montadora)",
      "Quantidade na Embalagem": "20 Unidades",
      "Condição": "Produto Novo com Nota Fiscal",
      "Garantia": "90 dias (3 meses)"
    }
  },
  {
    sku: "APK-78511",
    categoriaSlug: "suspensao",
    categoria: "Suspensão e Direção",
    tipoVenda: "kit",
    prioridade: 2,
    montadoras: ["Fiat"],
    badge: "PAR (2 UNID)",
    marca: "Amortex",
    titulo: "Par Batente e Coifa Amortecedor Dianteiro Fiat Palio / Uno / Siena",
    resumoEmbalagem: "Kit para os 2 lados dianteiros (2 Batentes em Poliuretano + 2 Coifas)",
    precoAntigo: "R$ 59,90",
    precoAtual: "R$ 46,90",
    precoNumerico: 46.90,
    desconto: "21% OFF",
    descontoNumerico: 21,
    parcelamento: "ou em até 2x de R$ 23,45 sem juros no cartão",
    imagens: [
      "../images/cards/par-batente-coifa-palio.jpg.jpg"
    ],
    descricao: "Kit de proteção completo para a haste do amortecedor dianteiro. Os batentes em poliuretano absorvem impactos de fim de curso da suspensão, enquanto as coifas sanfonadas impedem a entrada de terra, areia e água no retentor, aumentando a vida útil dos amortecedores.",
    itensInclusos: [
      "02x Batentes da haste do amortecedor dianteiro em poliuretano",
      "02x Coifas guarda-pó sanfonadas em borracha flexível",
      "Recomendação: instalação realizada por profissional especializado em suspensão"
    ],
    aplicacao: [
      { montadora: "Fiat", modelo: "Palio Fire / Economy / Celebration", anos: "2001 a 2017", posicao: "Eixo Dianteiro (Direito e Esquerdo)" },
      { montadora: "Fiat", modelo: "Uno Mille / Fire", anos: "2001 a 2013", posicao: "Eixo Dianteiro (Direito e Esquerdo)" },
      { montadora: "Fiat", modelo: "Siena / Palio Weekend", anos: "2001 a 2016", posicao: "Eixo Dianteiro (Direito e Esquerdo)" }
    ],
    fichaTecnica: {
      "Fabricante": "Amortex",
      "Código SKU / APK": "APK-78511",
      "Posição": "Suspensão Dianteira (Ambos os Lados)",
      "Material do Batente": "Poliuretano Microcelular",
      "Material da Coifa": "Composto Termoplástico / Borracha",
      "Quantidade na Embalagem": "04 Peças (Atende 2 Rodas)",
      "Garantia": "90 dias (3 meses)"
    }
  },
  {
    sku: "APK-80336",
    categoriaSlug: "palhetas",
    categoria: "Palhetas e Limpadores",
    tipoVenda: "kit",
    prioridade: 3,
    montadoras: ["Chevrolet"],
    badge: "PAR DIANTEIRO",
    marca: "Micro / Universal",
    titulo: "Par Palheta Limpador Para-brisa Silicone Chevrolet Onix / Prisma 2013 a 2019",
    resumoEmbalagem: "01 Palheta Lado Motorista + 01 Palheta Lado Passageiro",
    precoAntigo: "R$ 49,90",
    precoAtual: "R$ 39,90",
    precoNumerico: 39.90,
    desconto: "20% OFF",
    descontoNumerico: 20,
    parcelamento: "ou em até 2x de R$ 19,95 sem juros no cartão",
    imagens: [
      "../images/cards/par-palheta-onix.jpg.jpg"
    ],
    descricao: "Par de palhetas dianteiras modelo Flat Blade aerodinâmico com lâmina tratada em silicone grafite. Proporciona varredura silenciosa sem trepidação, pressão uniforme em toda a curvatura do para-brisa e encaixe rápido plug-and-play no braço original.",
    itensInclusos: [
      "01x Palheta dianteira lado motorista (24 polegadas)",
      "01x Palheta dianteira lado passageiro (14 polegadas)",
      "Encaixe específico pronto para instalação sem adaptadores soltos"
    ],
    aplicacao: [
      { montadora: "Chevrolet (GM)", modelo: "Onix Hatch / Joy (1ª Geração)", anos: "2013 a 2019", posicao: "Para-brisa Dianteiro (Par)" },
      { montadora: "Chevrolet (GM)", modelo: "Prisma Sedan / Joy", anos: "2013 a 2019", posicao: "Para-brisa Dianteiro (Par)" }
    ],
    fichaTecnica: {
      "Fabricante": "Micro / Universal",
      "Código SKU / APK": "APK-80336",
      "Modelo": "Soft / Flat Blade Aerodinâmica",
      "Medidas": "24\" (Motorista) e 14\" (Passageiro)",
      "Composição": "Borracha Siliconada e Polímero",
      "Quantidade na Embalagem": "01 Par (2 Unidades)",
      "Garantia": "90 dias (3 meses)"
    }
  },
  {
    sku: "APK-55210",
    categoriaSlug: "tampas",
    categoria: "Tampas Automotivas",
    tipoVenda: "unitario",
    prioridade: 4,
    montadoras: ["Hyundai", "Toyota"],
    badge: "UNIDADE",
    marca: "Unick",
    titulo: "Tampa Reservatório Expansão / Radiador Hyundai HB20 / Corolla / Hilux",
    resumoEmbalagem: "01 Tampa metálica pressurizada com válvula calibrada",
    precoAntigo: "R$ 38,90",
    precoAtual: "R$ 29,90",
    precoNumerico: 29.90,
    desconto: "23% OFF",
    descontoNumerico: 23,
    parcelamento: "ou à vista no cartão de crédito",
    imagens: [
      "../images/cards/tampa-radiador-hb20.jpg.jpg"
    ],
    descricao: "Tampa metálica de arrefecimento Unick com mola de alívio calibrada e vedação dupla em borracha nitrílica resistente a altas temperaturas e aditivos. Essencial para manter a pressão exata do sistema de arrefecimento e evitar fervura ou vazamentos.",
    itensInclusos: [
      "01x Tampa metálica pressurizada do radiador (1.1 Bar)",
      "Recomendação: jamais abra a tampa com o motor quente"
    ],
    aplicacao: [
      { montadora: "Hyundai", modelo: "HB20 / HB20S 1.0 e 1.6", anos: "2012 a 2022", posicao: "Bocal do Radiador (1.1 Bar)" },
      { montadora: "Toyota", modelo: "Corolla 1.8 / 2.0", anos: "2009 a 2019", posicao: "Bocal do Radiador (1.1 Bar)" },
      { montadora: "Toyota", modelo: "Hilux / SW4", anos: "2006 a 2015", posicao: "Bocal do Radiador (1.1 Bar)" }
    ],
    fichaTecnica: {
      "Fabricante": "Unick",
      "Código SKU / APK": "APK-55210",
      "Pressão Nominal": "1.1 Bar",
      "Material": "Aço Estampado Anticorrosivo e Elastômero",
      "Tipo de Encaixe": "Baioneta Padrão Asiático",
      "Quantidade na Embalagem": "01 Unidade",
      "Garantia": "90 dias (3 meses)"
    }
  }
];


// ============================================================================
// 3. MONTAGEM DA PÁGINA DE PRODUTO (produtos.html)
// ============================================================================
const elementoTituloProduto = document.getElementById('produto-titulo');

function carregarPaginaProduto() {
  if (!elementoTituloProduto) return;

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
  imgPrincipal.src = produto.imagens[0];
  imgPrincipal.alt = produto.titulo;

  const containerMiniaturas = document.getElementById('produto-miniaturas');
  containerMiniaturas.innerHTML = produto.imagens.map((imgUrl, idx) => `
    <button type="button" onclick="trocarImagemGaleria('${imgUrl}')"
      class="w-18 h-18 rounded-lg border-2 ${idx === 0 ? 'border-red-600' : 'border-slate-200 hover:border-zinc-400'} bg-white p-1.5 shrink-0 cursor-pointer transition">
      <img src="${imgUrl}" alt="Miniatura ${idx + 1}" class="w-full h-full object-contain" />
    </button>
  `).join('');

  const msgWhats = encodeURIComponent(`Olá! Tenho interesse / dúvida técnica sobre o produto: ${produto.titulo} (Cód: ${produto.sku}).`);
  document.getElementById('link-whatsapp-produto').href = `https://wa.me/5511941209722?text=${msgWhats}`;

  document.getElementById('tabela-aplicacao-corpo').innerHTML = produto.aplicacao.map(linha => `
    <tr class="even:bg-slate-50 hover:bg-red-50/40 transition">
      <td class="py-3 px-4 font-bold text-zinc-900">${linha.montadora}</td>
      <td class="py-3 px-4 text-zinc-800">${linha.modelo}</td>
      <td class="py-3 px-4 text-zinc-600 font-medium">${linha.anos}</td>
      <td class="py-3 px-4 text-zinc-600">${linha.posicao}</td>
    </tr>
  `).join('');

  document.getElementById('produto-descricao').textContent = produto.descricao;
  document.getElementById('produto-itens-inclusos').innerHTML = produto.itensInclusos
    .map(item => `<li>${item}</li>`)
    .join('');

  document.getElementById('tabela-ficha-tecnica').innerHTML = Object.entries(produto.fichaTecnica).map(([chave, valor]) => `
    <tr class="even:bg-slate-50">
      <th class="py-3 px-4 text-left text-xs font-bold uppercase tracking-wide text-zinc-500 w-2/5">${chave}</th>
      <td class="py-3 px-4 text-zinc-900 font-medium">${valor}</td>
    </tr>
  `).join('');

  const relacionados = catalogoProdutos.filter(item => item.sku !== produto.sku);
  document.getElementById('grid-relacionados').innerHTML = relacionados.map(item => `
    <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition">
      <div>
        <div class="relative bg-white border border-slate-100 h-44 rounded-lg mb-4 flex items-center justify-center">
          <span class="absolute top-2 left-2 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">${item.badge}</span>
          <img src="${item.imagens[0]}" alt="${item.titulo}" class="w-full h-full object-contain p-4" />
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
// 4. PÁGINA DE CATÁLOGO / CATEGORIAS (categoria.html)
// ============================================================================
const gridCatalogo = document.getElementById('grid-catalogo');
let categoriaAtiva = 'todos';

function iniciarPaginaCatalogo() {
  if (!gridCatalogo) return;

  const params = new URLSearchParams(window.location.search);
  const catUrl = params.get('cat');
  const tipoUrl = params.get('tipo');

  if (catUrl && dicionarioCategorias[catUrl]) {
    categoriaAtiva = catUrl;
  }

  if (tipoUrl) {
    const checkTipo = document.querySelector(`.filtro-tipo[value="${tipoUrl}"]`);
    if (checkTipo) checkTipo.checked = true;
  }

  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) {
    inputBusca.addEventListener('input', aplicarFiltrosCatalogo);
  }

  renderizarMenuCategorias();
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

function aplicarFiltrosCatalogo() {
  if (!gridCatalogo) return;

  const infoCat = dicionarioCategorias[categoriaAtiva] || dicionarioCategorias.todos;
  document.getElementById('catalogo-page-title').textContent = `${infoCat.nome} | Shopping Peças`;
  document.getElementById('catalogo-titulo').textContent = infoCat.nome;
  document.getElementById('catalogo-subtitulo').textContent = infoCat.subtitulo;

  const sep = document.getElementById('breadcrumb-sep-cat');
  const crumbAtual = document.getElementById('breadcrumb-atual');
  if (categoriaAtiva === 'todos') {
    sep.classList.add('hidden');
    crumbAtual.classList.add('hidden');
  } else {
    sep.classList.remove('hidden');
    crumbAtual.classList.remove('hidden');
    crumbAtual.textContent = infoCat.nome;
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
      item.marca.toLowerCase().includes(termoBusca);
    const passaMontadora = montadorasMarcadas.length === 0 ||
      item.montadoras.some(m => montadorasMarcadas.includes(m));
    const passaMarca = marcasMarcadas.length === 0 || marcasMarcadas.includes(item.marca);
    const passaTipo = tiposMarcados.length === 0 || tiposMarcados.includes(item.tipoVenda);

    return passaCategoria && passaBusca && passaMontadora && passaMarca && passaTipo;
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
          <img src="${item.imagens[0]}" alt="${item.titulo}" class="w-full h-full object-contain p-4" />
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
  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) inputBusca.value = '';
  document.querySelectorAll('.filtro-montadora, .filtro-marca, .filtro-tipo').forEach(el => el.checked = false);
  document.getElementById('ordenar-por').value = 'relevancia';
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo();
}

function alternarFiltrosMobile() {
  document.getElementById('painel-filtros').classList.toggle('hidden');
}

// Inicialização única conforme a página aberta
carregarPaginaProduto();
iniciarPaginaCatalogo();