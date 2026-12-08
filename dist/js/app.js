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

function converterAnoCurtoPara4Digitos(valor) {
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
// 3. CARROSSEL DO BANNER (HOME: Swipe Mobile + Dots + Pausa inteligente)
// ============================================================================
const slides = document.querySelectorAll('.carousel-slide');
let currentSlide = 0;
let timerCarrosselHero = null;

function atualizarDotsCarrossel() {
  const containerDots = document.getElementById('carousel-dots');
  if (!containerDots || slides.length <= 1) return;

  containerDots.innerHTML = [...slides].map((_, idx) => {
    const ativo = idx === currentSlide;
    return `
      <button type="button" onclick="irParaSlideHero(${idx})" aria-label="Ir para banner ${idx + 1}"
        class="h-2 rounded-full transition-all cursor-pointer ${ativo ? 'w-7 bg-red-600' : 'w-2 bg-white/40 hover:bg-white/75'}">
      </button>
    `;
  }).join('');
}

function showSlide(index) {
  slides.forEach((slide, i) => {
    const ativo = i === index;
    slide.classList.toggle('opacity-100', ativo);
    slide.classList.toggle('opacity-0', !ativo);
    slide.classList.toggle('pointer-events-none', !ativo);
  });
  atualizarDotsCarrossel();
}

function reiniciarTimerHero() {
  if (slides.length <= 1) return;
  clearInterval(timerCarrosselHero);
  timerCarrosselHero = setInterval(nextSlide, 5500);
}

function irParaSlideHero(index) {
  if (slides.length === 0) return;
  currentSlide = (index + slides.length) % slides.length;
  showSlide(currentSlide);
  reiniciarTimerHero();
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

function iniciarInteracaoCarrosselHero() {
  if (slides.length === 0) return;
  atualizarDotsCarrossel();
  reiniciarTimerHero();

  const palco = document.getElementById('hero-carousel-raiz') || document.getElementById('carousel-slides');
  if (!palco) return;

  // Pausa o giro automático enquanto o cliente lê ou aponta o botão
  palco.addEventListener('mouseenter', () => clearInterval(timerCarrosselHero));
  palco.addEventListener('mouseleave', reiniciarTimerHero);

  // Gesto nativo de arrastar pro lado no celular (Touch Swipe)
  let toqueInicioX = 0;
  let toqueInicioY = 0;

  palco.addEventListener('touchstart', (e) => {
    toqueInicioX = e.changedTouches[0].screenX;
    toqueInicioY = e.changedTouches[0].screenY;
  }, { passive: true });

  palco.addEventListener('touchend', (e) => {
    const deltaX = e.changedTouches[0].screenX - toqueInicioX;
    const deltaY = e.changedTouches[0].screenY - toqueInicioY;

    // Só troca o banner se o movimento horizontal for maior que a rolagem vertical
    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX < 0) nextSlide();
      else prevSlide();
      reiniciarTimerHero();
    }
  }, { passive: true });
}

iniciarInteracaoCarrosselHero();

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
// 3.1 AUTOCOMPLETE INSTANTÂNEO COM MINIATURAS (#busca-catalogo)
// ============================================================================
let indiceSugestaoAtiva = -1;
let sugestoesBuscaAtuais = [];
let timerDebounceBusca = null;

function limparCodigoBusca(valor) {
  return String(valor ?? '').replace(/APK[-\s]*/gi, '').trim();
}

function escaparTextoBusca(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function garantirCatalogoParaBusca() {
  if (Array.isArray(catalogoProdutos) && catalogoProdutos.length > 0) {
    return catalogoProdutos;
  }

  try {
    const resposta = await fetch(ENDPOINT_CATALOGO);
    if (!resposta.ok) return [];
    const dadosBrutos = await resposta.json();
    catalogoProdutos = typeof processarLoteCatalogo === 'function'
      ? processarLoteCatalogo(dadosBrutos)
      : dadosBrutos.filter(i => i.ativo !== false && Number(i.precoNumerico) >= 15);
    return catalogoProdutos;
  } catch (erro) {
    console.error('[AUTOCOMPLETE] Erro ao carregar catálogo para busca:', erro);
    return [];
  }
}

function obterOuCriarCaixaAutocomplete(inputBusca) {
  // Aproveita a div pai que já envolve o input e o botão Buscar em todas as páginas
  const containerPai = inputBusca.parentElement;
  containerPai.style.position = 'relative';

  let dropdown = containerPai.querySelector('[data-autocomplete-dropdown]');
  if (!dropdown) {
    dropdown = document.createElement('div');
    dropdown.dataset.autocompleteDropdown = 'true';
    dropdown.className = 'hidden absolute bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden text-left';
    dropdown.style.top = 'calc(100% + 6px)';
    dropdown.style.left = '0';
    dropdown.style.right = '0';
    dropdown.style.zIndex = '999';
    containerPai.appendChild(dropdown);
  }

  return dropdown;
}

function fecharAutocompleteBusca() {
  indiceSugestaoAtiva = -1;
  sugestoesBuscaAtuais = [];

  document.querySelectorAll('[data-autocomplete-dropdown]').forEach(dd => {
    dd.classList.add('hidden');
    dd.innerHTML = '';
  });
}

function buscarProdutosSugeridos(termoBruto, listaBase) {
  const termo = String(termoBruto || '').trim().toLowerCase();
  if (termo.length < 2) return [];

  const tokens = termo.split(/\s+/).filter(Boolean);

  return listaBase
    .map(item => {
      const skuTexto = limparCodigoBusca(item.sku).toLowerCase();
      const tituloTexto = String(item.titulo || '').toLowerCase();
      const marcaTexto = String(item.marca || '').toLowerCase();
      const appTexto = (item.aplicacao || [])
        .map(ap => `${ap.montadora || ''} ${ap.modelo || ''} ${ap.anos || ''}`)
        .join(' ')
        .toLowerCase();

      const blocoBusca = `${skuTexto} ${tituloTexto} ${marcaTexto} ${appTexto}`;
      if (!tokens.every(tk => blocoBusca.includes(tk))) return null;

      let score = 0;
      if (skuTexto === termo || skuTexto.startsWith(termo)) score += 100;
      if (tituloTexto.startsWith(termo)) score += 60;
      if (tituloTexto.includes(termo)) score += 35;
      if (marcaTexto.includes(termo)) score += 20;
      score -= (Number(item.prioridade) || 99) * 0.1;

      return { item, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(registro => registro.item);
}

function destacarSugestaoTeclado(dropdown) {
  const opcoes = [...dropdown.querySelectorAll('[data-sugestao-idx]')];
  opcoes.forEach((el, idx) => {
    const ativa = idx === indiceSugestaoAtiva;
    el.classList.toggle('bg-red-50', ativa);
    el.classList.toggle('bg-white', !ativa);
  });
}

function verTodosResultadosAutocomplete() {
  const inputBusca = document.getElementById('busca-catalogo');
  const termo = (inputBusca?.value || '').trim();
  fecharAutocompleteBusca();

  if (document.getElementById('grid-catalogo') && typeof aplicarFiltrosCatalogo === 'function') {
    aplicarFiltrosCatalogo(true);
    return;
  }

  const rotaCategoria = estaEmSubpasta ? './categoria.html' : './pages/categoria.html';
  window.location.href = termo
    ? `${rotaCategoria}?q=${encodeURIComponent(termo)}`
    : rotaCategoria;
}

async function atualizarAutocompleteBusca(inputBusca) {
  const termo = (inputBusca.value || '').trim();
  const dropdown = obterOuCriarCaixaAutocomplete(inputBusca);

  if (termo.length < 2) {
    fecharAutocompleteBusca();
    return;
  }

  dropdown.classList.remove('hidden');
  dropdown.innerHTML = `
    <div class="px-4 py-3 text-xs font-semibold text-zinc-500">
      Buscando peças compatíveis...
    </div>
  `;

  const baseProdutos = await garantirCatalogoParaBusca();
  if ((inputBusca.value || '').trim() !== termo) return;

  const encontrados = buscarProdutosSugeridos(termo, baseProdutos);
  sugestoesBuscaAtuais = encontrados;
  indiceSugestaoAtiva = -1;

  if (encontrados.length === 0) {
    dropdown.innerHTML = `
      <div class="p-4 text-center space-y-2.5">
        <p class="text-xs font-bold text-zinc-800">Nenhuma peça encontrada para "${escaparTextoBusca(termo)}".</p>
        <button type="button" onclick="verTodosResultadosAutocomplete()"
          class="inline-block bg-zinc-900 hover:bg-red-600 text-white text-xs font-bold px-4 py-2 rounded-lg transition cursor-pointer">
          Ver Catálogo Completo
        </button>
      </div>
    `;
    return;
  }

  const rotaProdutoBase = estaEmSubpasta ? './produtos.html' : './pages/produtos.html';

  const itensHtml = encontrados.map((item, idx) => {
    const codLimpo = limparCodigoBusca(item.sku);
    const precoPix = item.sobConsultaB2B
      ? 'Sob Consulta'
      : formatarMoedaBRL((Number(item.precoNumerico) || 0) * 0.95);
    const urlItem = `${rotaProdutoBase}?sku=${encodeURIComponent(item.sku)}`;
    const imgSrc = item.imagens?.[0] ? resolverCaminho(item.imagens[0]) : IMAGEM_PLACEHOLDER_SVG;

    return `
      <a href="${urlItem}" data-sugestao-idx="${idx}"
        class="bg-white flex items-center gap-3 px-4 py-2.5 hover:bg-red-50 transition border-b border-slate-100">
        <div class="w-12 h-12 rounded-lg border border-slate-200 bg-white p-1 shrink-0 flex items-center justify-center">
          <img src="${imgSrc}" alt="${escaparTextoBusca(item.titulo)}"
            onerror="this.onerror=null;this.src=IMAGEM_PLACEHOLDER_SVG"
            class="w-full h-full object-contain" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-zinc-400">
            <span class="text-red-600">${escaparTextoBusca(item.marca)}</span>
            ${codLimpo ? `<span>• Cód. ${escaparTextoBusca(codLimpo)}</span>` : ''}
          </div>
          <p class="text-xs font-bold text-zinc-900 truncate">${escaparTextoBusca(item.titulo)}</p>
        </div>
        <div class="text-right shrink-0">
          <strong class="text-xs sm:text-sm font-black text-emerald-700 block">${escaparTextoBusca(precoPix)}</strong>
          ${!item.sobConsultaB2B ? `<span class="text-[10px] font-semibold text-zinc-400">no PIX</span>` : ''}
        </div>
      </a>
    `;
  }).join('');

  dropdown.innerHTML = `
    <div class="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
      <span>Sugestões Rápidas</span>
      <span>${encontrados.length} ${encontrados.length === 1 ? 'peça' : 'peças'}</span>
    </div>
    <div style="max-height: 310px; overflow-y: auto;">
      ${itensHtml}
    </div>
    <button type="button" onclick="verTodosResultadosAutocomplete()"
      class="w-full px-4 py-2.5 bg-slate-100 hover:bg-red-600 text-zinc-800 hover:text-white text-xs font-extrabold flex items-center justify-between transition cursor-pointer border-t border-slate-200">
      <span>Ver todos os resultados para "${escaparTextoBusca(termo)}"</span>
      <span>→</span>
    </button>
  `;
}

function configurarAutocompleteBusca() {
  const inputsBusca = document.querySelectorAll('#busca-catalogo');
  if (inputsBusca.length === 0) return;

  inputsBusca.forEach(inputBusca => {
    if (inputBusca.dataset.autocompleteLigado) return;
    inputBusca.dataset.autocompleteLigado = 'true';
    inputBusca.setAttribute('autocomplete', 'off');

    obterOuCriarCaixaAutocomplete(inputBusca);

    inputBusca.addEventListener('input', () => {
      clearTimeout(timerDebounceBusca);
      timerDebounceBusca = setTimeout(() => atualizarAutocompleteBusca(inputBusca), 100);
    });

    inputBusca.addEventListener('focus', () => {
      if ((inputBusca.value || '').trim().length >= 2) {
        atualizarAutocompleteBusca(inputBusca);
      }
    });

    inputBusca.addEventListener('keydown', (evento) => {
      const dropdown = inputBusca.parentElement?.querySelector('[data-autocomplete-dropdown]');
      const aberto = dropdown && !dropdown.classList.contains('hidden');

      if (evento.key === 'Escape') {
        fecharAutocompleteBusca();
        return;
      }

      if (!aberto || sugestoesBuscaAtuais.length === 0) return;

      if (evento.key === 'ArrowDown') {
        evento.preventDefault();
        indiceSugestaoAtiva = (indiceSugestaoAtiva + 1) % sugestoesBuscaAtuais.length;
        destacarSugestaoTeclado(dropdown);
      } else if (evento.key === 'ArrowUp') {
        evento.preventDefault();
        indiceSugestaoAtiva = (indiceSugestaoAtiva - 1 + sugestoesBuscaAtuais.length) % sugestoesBuscaAtuais.length;
        destacarSugestaoTeclado(dropdown);
      } else if (evento.key === 'Enter' && indiceSugestaoAtiva >= 0) {
        evento.preventDefault();
        evento.stopImmediatePropagation();
        const escolhido = sugestoesBuscaAtuais[indiceSugestaoAtiva];
        if (escolhido) {
          const rotaProd = estaEmSubpasta ? './produtos.html' : './pages/produtos.html';
          window.location.href = `${rotaProd}?sku=${encodeURIComponent(escolhido.sku)}`;
        }
      }
    });
  });

  if (!document.body.dataset.cliqueForaAutocomplete) {
    document.body.dataset.cliqueForaAutocomplete = 'true';
    document.addEventListener('click', (evento) => {
      if (!evento.target.closest('#busca-catalogo') && !evento.target.closest('[data-autocomplete-dropdown]')) {
        fecharAutocompleteBusca();
      }
    });
  }
}

// Ativa automaticamente em qualquer página que tenha a barra de busca
configurarAutocompleteBusca();

// ============================================================================
// 4. ADAPTER PRÉ-API, TRAVAS DE HOMOLOGAÇÃO, SKELETONS E TESTE DE CARGA
// ============================================================================
const CONFIG_HOMOLOGACAO_API = {
  filialPadrao: 1,
  estoqueMinimoApi: 3,
  pisoPrecoMinimo: 15.00,
  tetoCheckoutVarejo: 1500.00
};

const REGEX_MATERIAL_PROMOCIONAL = /\b(DISPLAY|CATALOGO|CATÁLOGO|MOSTRUARIO|MOSTRUÁRIO|BANNER|ADESIVO\s+LOJA)\b/i;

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
let arvoreVeiculos = {};

function limparCodigoApk(valor) {
  return String(valor ?? '').replace(/APK[-\s]*/gi, '').trim();
}

function escaparHtml(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extrairMultiplicadorKit(itemBruto) {
  if (Number(itemBruto.qtdNoKit) > 0) return Number(itemBruto.qtdNoKit);
  if (itemBruto.tipoVenda !== 'kit') return 1;

  const texto = `${itemBruto.badge || ''} ${itemBruto.titulo || ''}`;
  const matchNumero = texto.match(/\b(?:KIT|MALETA|PACOTE|CAIXA|CONJ\.?)\s*(?:COM\s*)?(\d{1,3})\b/i)
    || texto.match(/\b(\d{1,3})\s*(?:PEÇAS|PECAS|UNID|UNIDADES|GRAMPOS|PRESILHAS)\b/i);

  if (matchNumero) return Math.max(1, parseInt(matchNumero[1], 10));
  if (/\bPAR\b/i.test(texto)) return 2;
  return 1;
}

function inferirCategoriaSlugApi(itemBruto) {
  if (itemBruto.categoriaSlug && dicionarioCategorias[itemBruto.categoriaSlug]) {
    return itemBruto.categoriaSlug;
  }
  const base = `${itemBruto.grupo || ''} ${itemBruto.unidadeNegocio?.descricao || ''} ${itemBruto.titulo || itemBruto.descricao || ''}`.toLowerCase();
  if (/amort|susp|coxim|batente|coifa|bieleta|piv[oô]|terminal|axial|bucha|dire[cç]/.test(base)) return 'suspensao';
  if (/palheta|limpador/.test(base)) return 'palhetas';
  if (/tampa|radiador|reservat[oó]rio/.test(base)) return 'tampas';
  if (/mangueira|borracha|guarni[cç]/.test(base)) return 'mangueiras';
  if (/l[aâ]mpada|led|el[eé]tric|vidro|interruptor|rel[eé]|motor|chave/.test(base)) return 'eletrica';
  return 'grampos';
}

function normalizarProdutoCatalogo(itemBruto, indice = 0) {
  const veioDaApiBruta = itemBruto.codprod !== undefined || Array.isArray(itemBruto.empresas);
  const skuLimpo = limparCodigoApk(itemBruto.sku ?? itemBruto.codprod ?? `ITEM-${indice}`);
  const tituloBruto = String(itemBruto.titulo || itemBruto.descricao || '').trim();
  const unidadeMedida = String(itemBruto.unidade || 'PC').trim().toUpperCase();
  const multiplicadorKit = extrairMultiplicadorKit(itemBruto);

  let estoqueCalculado = 0;
  if (veioDaApiBruta) {
    const listaEmpresas = Array.isArray(itemBruto.empresas) ? itemBruto.empresas : [];
    const filial = listaEmpresas.find(e => e.empresa === CONFIG_HOMOLOGACAO_API.filialPadrao) || listaEmpresas[0];
    const saldoUnitario = Number(filial?.disponivel) || 0;
    const saldoSeguro = saldoUnitario < CONFIG_HOMOLOGACAO_API.estoqueMinimoApi ? 0 : saldoUnitario;
    estoqueCalculado = Math.floor(saldoSeguro / multiplicadorKit);
  } else if (itemBruto.estoqueUnitarioApi !== undefined) {
    const saldoUnitario = Number(itemBruto.estoqueUnitarioApi) || 0;
    const saldoSeguro = saldoUnitario < CONFIG_HOMOLOGACAO_API.estoqueMinimoApi ? 0 : saldoUnitario;
    estoqueCalculado = Math.floor(saldoSeguro / multiplicadorKit);
  } else {
    estoqueCalculado = Number(itemBruto.estoque) || 0;
  }

  const precoNum = Number(itemBruto.precoNumerico ?? itemBruto.empresas?.[0]?.preco ?? 0);
  const slugCat = inferirCategoriaSlugApi(itemBruto);

  const fichaLimpa = {};
  Object.entries(itemBruto.fichaTecnica || {}).forEach(([chave, valor]) => {
    const chaveLimpa = chave.replace(/\s*\/?\s*APK/gi, '').replace(/\s*SKU/gi, '').trim() || 'Código';
    fichaLimpa[chaveLimpa] = typeof valor === 'string' ? limparCodigoApk(valor) : valor;
  });

  return {
    ...itemBruto,
    sku: skuLimpo,
    ativo: itemBruto.ativo !== undefined ? Boolean(itemBruto.ativo) : true,
    unidadeMedida,
    qtdNoKit: multiplicadorKit,
    estoque: estoqueCalculado,
    categoriaSlug: slugCat,
    categoria: itemBruto.categoria || dicionarioCategorias[slugCat]?.nome || 'Autopeças',
    tipoVenda: itemBruto.tipoVenda || (multiplicadorKit > 1 ? 'kit' : 'unitario'),
    prioridade: Number(itemBruto.prioridade) || (indice + 1),
    badge: itemBruto.badge || (multiplicadorKit > 1 ? `KIT ${multiplicadorKit} UNID` : 'REPOSIÇÃO'),
    marca: String(itemBruto.marca || 'Universal Automotive').trim(),
    titulo: tituloBruto,
    precoNumerico: precoNum,
    precoAtual: itemBruto.precoAtual || formatarMoedaBRL(precoNum),
    precoAntigo: itemBruto.precoAntigo || '',
    desconto: itemBruto.desconto || '',
    descontoNumerico: Number(itemBruto.descontoNumerico) || 0,
    sobConsultaB2B: Boolean(itemBruto.sobConsultaB2B || precoNum >= CONFIG_HOMOLOGACAO_API.tetoCheckoutVarejo),
    imagens: Array.isArray(itemBruto.imagens) ? itemBruto.imagens : [],
    aplicacao: Array.isArray(itemBruto.aplicacao) ? itemBruto.aplicacao : [],
    fichaTecnica: fichaLimpa
  };
}

function processarLoteCatalogo(payloadBruto) {
  const listaBruta = Array.isArray(payloadBruto)
    ? payloadBruto
    : (Array.isArray(payloadBruto?.data?.itens) ? payloadBruto.data.itens : []);

  const estatisticas = { aprovados: 0, inativos: 0, promocionais: 0, roloMetro: 0, semEstoque: 0, precoAnomalo: 0 };
  let avisosIndividuais = 0;
  const aprovados = [];

  listaBruta.forEach((bruto, idx) => {
    const item = normalizarProdutoCatalogo(bruto, idx);
    let motivoBloqueio = null;

    if (!item.ativo) {
      estatisticas.inativos++;
      motivoBloqueio = 'Item inativo';
    } else if (REGEX_MATERIAL_PROMOCIONAL.test(item.titulo)) {
      estatisticas.promocionais++;
      motivoBloqueio = 'Material promocional / mostruário';
    } else if (item.unidadeMedida === 'MT' && /\b(RL|ROLO)\b/i.test(item.titulo) && !bruto.precoValidadoRolo) {
      estatisticas.roloMetro++;
      motivoBloqueio = 'Unidade MT com ROLO pendente de validação de preço';
    } else if (item.estoque <= 0) {
      estatisticas.semEstoque++;
      motivoBloqueio = 'Estoque zerado ou insuficiente para montar o kit';
    } else if (item.precoNumerico < CONFIG_HOMOLOGACAO_API.pisoPrecoMinimo) {
      estatisticas.precoAnomalo++;
      motivoBloqueio = `Preço abaixo do piso de segurança (${formatarMoedaBRL(item.precoNumerico)})`;
    }

    if (motivoBloqueio) {
      if (avisosIndividuais < 8) {
        console.warn(`[HOMOLOGAÇÃO] SKU ${item.sku} barrado: ${motivoBloqueio}`);
        avisosIndividuais++;
      }
      return;
    }

    estatisticas.aprovados++;
    aprovados.push(item);
  });

  const totalBarrados = listaBruta.length - aprovados.length;
  if (totalBarrados > 0) {
    console.info(
      `[AUDITORIA CATÁLOGO] ${aprovados.length} aprovados | ${totalBarrados} barrados ` +
      `(Sem estoque: ${estatisticas.semEstoque}, Preço abaixo de R$15: ${estatisticas.precoAnomalo}, ` +
      `Promocional: ${estatisticas.promocionais}, Rolo/MT: ${estatisticas.roloMetro}, Inativos: ${estatisticas.inativos})`
    );
  }

  return aprovados;
}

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

  Object.values(arvore).forEach(dadosMont => {
    Object.keys(dadosMont.modelos).forEach(mod => {
      dadosMont.modelos[mod] = [...dadosMont.modelos[mod]].sort((a, b) => b - a);
    });
  });

  return arvore;
}

function exibirSkeletonCarregamento() {
  const cardSkeleton = `
    <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-4 animate-pulse">
      <div class="bg-slate-200/80 h-44 rounded-lg"></div>
      <div class="space-y-2">
        <div class="h-3 bg-slate-200 rounded w-1/3"></div>
        <div class="h-4 bg-slate-200 rounded w-full"></div>
        <div class="h-4 bg-slate-200 rounded w-4/5"></div>
      </div>
      <div class="pt-3 border-t border-slate-100 space-y-2">
        <div class="h-6 bg-slate-200 rounded w-1/2"></div>
        <div class="h-9 bg-slate-200 rounded-lg w-full"></div>
      </div>
    </div>
  `;

  const gridCat = document.getElementById('grid-catalogo');
  if (gridCat) gridCat.innerHTML = cardSkeleton.repeat(6);

  document.querySelectorAll('[data-carrossel-home]').forEach(trilho => {
    trilho.innerHTML = `<div class="w-64 shrink-0">${cardSkeleton}</div>`.repeat(4);
  });
}

function exibirErroContingenciaApi() {
  const contador = document.getElementById('contador-resultados');
  if (contador) contador.textContent = 'Catálogo em sincronização';

  const htmlContingencia = `
    <div class="col-span-full bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4">
      <p class="text-base font-extrabold text-zinc-900">Não foi possível sincronizar o catálogo neste instante.</p>
      <p class="text-xs text-zinc-600 max-w-md mx-auto">
        Verifique sua conexão e tente novamente, ou consulte disponibilidade imediata pelo nosso balcão WhatsApp.
      </p>
      <div class="flex flex-wrap justify-center gap-3">
        <button type="button" onclick="inicializarAplicacao()"
          class="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl cursor-pointer transition">
          ↻ Tentar Novamente
        </button>
        <a href="https://wa.me/5511941209722" target="_blank"
          class="bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl transition">
          Atendimento WhatsApp
        </a>
      </div>
    </div>
  `;

  const gridCat = document.getElementById('grid-catalogo');
  if (gridCat) gridCat.innerHTML = htmlContingencia;
}

async function inicializarAplicacao() {
  configurarEnterBusca();

  const naHomeComCascata = Boolean(document.getElementById('filtro-montadora'));
  const temCarrosseisHome = Boolean(document.querySelector('[data-carrossel-home]'));
  const precisaDeProdutosCompletos =
    temCarrosseisHome ||
    Boolean(document.getElementById('produto-titulo')) ||
    Boolean(document.getElementById('grid-catalogo'));

  if (!naHomeComCascata && !precisaDeProdutosCompletos) return;

  exibirSkeletonCarregamento();

  try {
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
    catalogoProdutos = processarLoteCatalogo(dadosBrutos);
    arvoreVeiculos = construirArvoreDeProdutos(catalogoProdutos);

    iniciarFiltroCascataHome();
    if (typeof renderizarCarrosseisHome === 'function') renderizarCarrosseisHome();
    carregarPaginaProduto();
    iniciarPaginaCatalogo();

  } catch (erro) {
    console.error('[ERRO DE API]:', erro);
    exibirErroContingenciaApi();
  }
}

window.simularCargaHomologacao = function (totalDesejado = 2500) {
  if (catalogoProdutos.length === 0) {
    console.warn('Carregue a página de catálogo antes de iniciar o teste de estresse.');
    return;
  }

  const t0 = performance.now();
  const base = [...catalogoProdutos];
  const loteSimulado = [];

  for (let i = 1; i <= totalDesejado; i++) {
    const molde = base[(i - 1) % base.length];
    const variacaoPreco = Number((molde.precoNumerico + (i % 17) * 1.5).toFixed(2));
    loteSimulado.push({
      ...molde,
      sku: `${molde.sku}-${i}`,
      prioridade: i,
      precoNumerico: variacaoPreco,
      precoAtual: formatarMoedaBRL(variacaoPreco)
    });
  }

  loteSimulado.push(
    { codprod: 99001, descricao: 'DISPLAY DE CHAO ELECTRIC-LIFE', marca: 'CARTO', empresas: [{ empresa: 1, disponivel: 10, preco: 473.69 }] },
    { codprod: 99002, descricao: 'BORRACHA PORTA ROLO C/25MTS GOL', unidade: 'MT', marca: 'UNIFLEX', empresas: [{ empresa: 1, disponivel: 15, preco: 18.32 }] },
    { sku: '99003', titulo: 'Kit 20 Grampos c/ Estoque Unitário Insuficiente', tipoVenda: 'kit', qtdNoKit: 20, estoqueUnitarioApi: 14, precoNumerico: 34.90 },
    { codprod: 99004, descricao: 'EIXO DIFERENCIAL ONIBUS LINHA PESADA', marca: 'AMORTEX', empresas: [{ empresa: 1, disponivel: 5, preco: 2890.00 }] }
  );

  catalogoProdutos = processarLoteCatalogo(loteSimulado);
  arvoreVeiculos = construirArvoreDeProdutos(catalogoProdutos);
  renderizarFiltrosLateraisDinamicos();
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo(true);

  const ms = (performance.now() - t0).toFixed(1);
  console.info(`[TESTE DE ESTRESSE CONCLUÍDO] ${catalogoProdutos.length} SKUs ativos processados e paginados em ${ms} ms.`);
};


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
// 5.1 VITRINES EM CARROSSEL DA HOME (Mais Vendidos, Maiores Descontos, Para Você)
// ============================================================================
function criarCardCarrosselHome(item, destacarDesconto = false) {
  const rotaProduto = estaEmSubpasta
    ? `./produtos.html?sku=${encodeURIComponent(item.sku)}`
    : `./pages/produtos.html?sku=${encodeURIComponent(item.sku)}`;

  const valorPix = formatarMoedaBRL((Number(item.precoNumerico) || 0) * 0.95);
  const corTagDesconto = destacarDesconto ? 'bg-red-600' : 'bg-emerald-600';

  return `
    <article class="snap-start shrink-0 w-[80%] sm:w-[46%] md:w-[31.5%] lg:w-[calc(25%-15px)] bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between hover:border-red-300 hover:shadow-lg transition group">
      <div>
        <a href="${rotaProduto}" class="relative bg-white border border-slate-100 h-44 rounded-xl mb-3.5 flex items-center justify-center overflow-hidden">
          <span class="absolute top-2 left-2 z-10 bg-zinc-900 text-white text-[10px] font-extrabold px-2 py-0.5 rounded">
            ${item.badge || 'OFERTA'}
          </span>
          ${item.desconto ? `
            <span class="absolute top-2 right-2 z-10 ${corTagDesconto} text-white text-[10px] font-extrabold px-2 py-0.5 rounded">
              ${item.desconto}
            </span>
          ` : ''}
          <img src="${resolverCaminho(item.imagens?.[0])}" alt="${item.titulo}"
            class="w-full h-full object-contain p-4 group-hover:scale-105 transition duration-300" />
        </a>

        <span class="text-[11px] text-red-600 font-extrabold uppercase tracking-wide">${item.marca}</span>
        <a href="${rotaProduto}">
          <h3 class="font-bold text-sm text-zinc-900 group-hover:text-red-600 mt-1 line-clamp-2 transition">
            ${item.titulo}
          </h3>
        </a>
      </div>

      <div class="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
        <div>
          <p class="text-xs text-zinc-400 line-through">${item.precoAntigo || ''}</p>
          <div class="flex items-baseline gap-1.5">
            <p class="text-xl font-black text-zinc-900">${item.precoAtual}</p>
            <span class="text-[10px] font-bold text-zinc-400">a prazo</span>
          </div>
          <p class="text-[11px] font-extrabold text-emerald-700">
            ou ${valorPix} à vista no PIX (5% OFF)
          </p>
        </div>

        <div class="flex items-center gap-2">
          <a href="${rotaProduto}"
            class="flex-1 text-center bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs py-2.5 px-3 rounded-xl transition">
            Comprar
          </a>
          <button type="button" onclick="adicionarRapidoAoCarrinho('${item.sku}')" title="Adicionar direto ao carrinho"
            class="p-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 text-zinc-700 transition cursor-pointer shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4">
              <circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>
            </svg>
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderizarCarrosseisHome() {
  const trilhoMaisVendidos = document.getElementById('trilho-mais-vendidos');
  const trilhoMaioresDescontos = document.getElementById('trilho-maiores-descontos');
  const trilhoParaVoce = document.getElementById('trilho-para-voce');

  if (!trilhoMaisVendidos && !trilhoMaioresDescontos && !trilhoParaVoce) return;
  if (catalogoProdutos.length === 0) return;

  // 1. Kits Prontos & Mais Vendidos (prioriza kits e ordem de prioridade comercial)
  if (trilhoMaisVendidos) {
    const listaKits = [...catalogoProdutos]
      .sort((a, b) => {
        if (a.tipoVenda === 'kit' && b.tipoVenda !== 'kit') return -1;
        if (a.tipoVenda !== 'kit' && b.tipoVenda === 'kit') return 1;
        return (a.prioridade || 99) - (b.prioridade || 99);
      })
      .slice(0, 8);

    trilhoMaisVendidos.innerHTML = listaKits.map(item => criarCardCarrosselHome(item, false)).join('');
  }

  // 2. Maiores Descontos (ordena pelo maior percentual de desconto real)
  if (trilhoMaioresDescontos) {
    const listaDescontos = [...catalogoProdutos]
      .sort((a, b) => (b.descontoNumerico || 0) - (a.descontoNumerico || 0))
      .slice(0, 8);

    trilhoMaioresDescontos.innerHTML = listaDescontos.map(item => criarCardCarrosselHome(item, true)).join('');
  }

  // 3. Selecionados Para Você (intercala departamentos diferentes para mostrar variedade)
  if (trilhoParaVoce) {
    const ordemSlugs = ['eletrica', 'mangueiras', 'palhetas', 'tampas', 'suspensao', 'grampos'];
    const curadoria = [];

    ordemSlugs.forEach(slug => {
      catalogoProdutos
        .filter(p => p.categoriaSlug === slug)
        .forEach(p => {
          if (!curadoria.some(c => c.sku === p.sku)) curadoria.push(p);
        });
    });

    trilhoParaVoce.innerHTML = curadoria.slice(0, 8).map(item => criarCardCarrosselHome(item, false)).join('');
  }
}

function rolarCarrosselProdutos(idTrilho, direcao) {
  const trilho = document.getElementById(idTrilho);
  if (!trilho) return;

  const passo = trilho.clientWidth * 0.82;
  const limiteFinal = trilho.scrollWidth - trilho.clientWidth;

  if (direcao > 0 && trilho.scrollLeft >= limiteFinal - 12) {
    trilho.scrollTo({ left: 0, behavior: 'smooth' });
    return;
  }
  if (direcao < 0 && trilho.scrollLeft <= 12) {
    trilho.scrollTo({ left: limiteFinal, behavior: 'smooth' });
    return;
  }

  trilho.scrollBy({ left: direcao * passo, behavior: 'smooth' });
}

function adicionarRapidoAoCarrinho(sku) {
  const produto = catalogoProdutos.find(p => p.sku === sku);
  if (!produto) return;
  adicionarItemNoStorage(produto, 1);
  abrirCarrinho();
}



// ============================================================================
// 6. PÁGINA DE PRODUTO (produtos.html) — Homologado para JSON e API
// ============================================================================
// ============================================================================
// DICIONÁRIO OFICIAL DE AUTORIDADE DOS FABRICANTES (Pronto para JSON e API)
// Mesmo que a API envie apenas "marca": "AMORTEX" ou "UNICK", a página monta
// automaticamente o bloco de tradição e especialidade da fabricante.
// ============================================================================
const DICIONARIO_FABRICANTES = {
  'universal': {
    nomeExibicao: 'Universal Automotive',
    seloTradicao: 'Tradição no Mercado desde 1977',
    especialidade: 'Ferragens, Maçanetas, Fechaduras, Fixadores e Componentes de Carroceria',
    historia: 'Com quase cinco décadas de atuação no mercado brasileiro de reposição automotiva, a Universal Automotive é referência nacional absoluta nas oficinas mecânicas, autoelétricas e funilarias, oferecendo encaixe fiel ao padrão original de montadora.'
  },
  'amortex': {
    nomeExibicao: 'Amortex',
    seloTradicao: 'Especialista em Suspensão e Direção',
    especialidade: 'Amortecedores, Molas a Gás, Batentes, Coifas, Coxins, Bieletas e Terminais',
    historia: 'Marca consolidada na linha de undercar e suspensão do grupo Universal Soluções Automotivas, a Amortex projeta componentes submetidos a rigorosos testes de fadiga, carga e absorção de impacto para as condições reais das vias brasileiras.'
  },
  'micro': {
    nomeExibicao: 'Micro / Universal',
    seloTradicao: 'Referência em Visibilidade e Acionamentos',
    especialidade: 'Palhetas Limpadoras, Máquinas de Vidro, Motores Elétricos e Interruptores',
    historia: 'Reconhecida há décadas por reparadores e autopeças de todo o país, a linha Micro entrega precisão mecânica, operação silenciosa e alta durabilidade em palhetas automotivas, máquinas de vidro e componentes de cabine.'
  },
  'unick': {
    nomeExibicao: 'Unick',
    seloTradicao: 'Marca Histórica em Tampas Automotivas',
    especialidade: 'Tampas de Radiador, Reservatório de Expansão, Combustível e Óleo',
    historia: 'Sinônimo de segurança em vedação e arrefecimento no setor automotivo brasileiro, a Unick produz tampas pressurizadas com válvulas calibradas com precisão industrial para proteger o motor contra vazamentos e superaquecimento.'
  },
  'uniflex': {
    nomeExibicao: 'Uniflex',
    seloTradicao: 'Especialista em Vedação e Mangueiras',
    especialidade: 'Guarnições de Porta e Porta-Malas, Borrachas Automotivas e Mangueiras',
    historia: 'Focada em compostos elastoméricos de alta resistência térmica e acústica, a Uniflex fornece borrachas de vedação e mangueiras de arrefecimento e admissão com excelente flexibilidade e vida útil prolongada.'
  },
  'carto': {
    nomeExibicao: 'Carto / Electric-Life',
    seloTradicao: 'Tradição em Elétrica e Iluminação',
    especialidade: 'Lâmpadas Automotivas Halógenas e LED, Relés, Chaves e Componentes Elétricos',
    historia: 'Marca tradicional no segmento elétrico automotivo nacional, unindo eficiência luminosa, estabilidade de tensão e conformidade técnica para veículos leves, utilitários e pesados.'
  },
  'lougan': {
    nomeExibicao: 'Lougan',
    seloTradicao: 'Linha Especializada de Filtragem',
    especialidade: 'Filtros de Cabine, Ar, Combustível e Óleo Automotivo',
    historia: 'Desenvolvida para garantir retenção eficiente de impurezas e proteção contínua ao conjunto mecânico e à qualidade do ar interno da cabine.'
  }
};

// Helpers locais compatíveis com o Bloco 4 (funcionam mesmo se o Bloco 4 ainda não tiver sido atualizado)
const limparCodigoProduto = (valor) =>
  typeof limparCodigoApk === 'function'
    ? limparCodigoApk(valor)
    : String(valor ?? '').replace(/^apk[-\s]*/i, '').trim();

const escaparTextoProduto = (texto) =>
  typeof escaparHtml === 'function'
    ? escaparHtml(texto)
    : String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

function obterDadosFabricante(nomeMarcaBruto) {
  const texto = (nomeMarcaBruto || '').toLowerCase();
  if (texto.includes('amortex')) return DICIONARIO_FABRICANTES.amortex;
  if (texto.includes('micro')) return DICIONARIO_FABRICANTES.micro;
  if (texto.includes('unick')) return DICIONARIO_FABRICANTES.unick;
  if (texto.includes('uniflex')) return DICIONARIO_FABRICANTES.uniflex;
  if (texto.includes('carto') || texto.includes('electric')) return DICIONARIO_FABRICANTES.carto;
  if (texto.includes('lougan')) return DICIONARIO_FABRICANTES.lougan;
  if (texto.includes('universal')) return DICIONARIO_FABRICANTES.universal;

  return {
    nomeExibicao: nomeMarcaBruto || 'Fabricante Homologado',
    seloTradicao: 'Qualidade Comprovada de Reposição',
    especialidade: 'Componentes de Reposição Automotiva com Padrão Original',
    historia: 'Peça fornecida por fabricante homologado de reposição automotiva, comercializada com Nota Fiscal Eletrônica (NF-e) e garantia integral pela Shopping Peças.'
  };
}

function obterProdutoAtualPagina() {
  if (!catalogoProdutos.length) return null;

  const skuBuscado = new URLSearchParams(window.location.search).get('sku');
  // Se abrir produtos.html puro sem "?sku=" na URL, exibe o 1º item como vitrine padrão
  if (!skuBuscado) return catalogoProdutos[0];

  const codigoAlvo = limparCodigoProduto(skuBuscado).toUpperCase();

  return (
    catalogoProdutos.find(item =>
      String(item.sku || '').trim().toUpperCase() === skuBuscado.trim().toUpperCase() ||
      limparCodigoProduto(item.sku).toUpperCase() === codigoAlvo
    ) || null
  );
}

function renderizarCardsRelacionadosProduto(skuExcluir = null) {
  const gridRelacionados = document.getElementById('grid-relacionados');
  if (!gridRelacionados) return;

  const relacionados = catalogoProdutos
    .filter(item => !skuExcluir || limparCodigoProduto(item.sku) !== limparCodigoProduto(skuExcluir))
    .slice(0, 3);

  gridRelacionados.innerHTML = relacionados.map(item => `
    <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition">
      <div>
        <div class="relative bg-white border border-slate-100 h-44 rounded-lg mb-4 flex items-center justify-center">
          <span class="absolute top-2 left-2 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">
            ${escaparTextoProduto(item.badge || 'OFERTA')}
          </span>
          <img src="${resolverCaminho(item.imagens?.[0] || '')}" alt="${escaparTextoProduto(item.titulo)}"
            loading="lazy" decoding="async" onerror="this.onerror=null;this.src=IMAGEM_PLACEHOLDER_SVG"
            class="w-full h-full object-contain p-4" />
        </div>
        <span class="text-xs text-red-600 font-bold">${escaparTextoProduto(item.marca)}</span>
        <h3 class="font-bold text-sm text-zinc-900 mt-1 line-clamp-2">${escaparTextoProduto(item.titulo)}</h3>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100">
        <p class="text-xs text-zinc-400 line-through">${escaparTextoProduto(item.precoAntigo || '')}</p>
        <p class="text-xl font-extrabold text-zinc-900">${escaparTextoProduto(item.sobConsultaB2B ? 'Sob Consulta' : item.precoAtual)}</p>
        <a href="./produtos.html?sku=${encodeURIComponent(item.sku)}"
          class="mt-3 block w-full text-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-lg transition">
          Ver Detalhes
        </a>
      </div>
    </div>
  `).join('');
}

function renderizarEstadoProdutoIndisponivel(skuTentado) {
  const mainEl = document.querySelector('main');
  if (!mainEl) return;

  const codigoLimpo = escaparTextoProduto(limparCodigoProduto(skuTentado) || 'Consultado');
  document.title = `Peça Indisponível (Cód. ${codigoLimpo}) | Shopping Peças`;

  const elTitle = document.getElementById('page-title');
  if (elTitle) elTitle.textContent = document.title;

  const crumbProd = document.getElementById('breadcrumb-produto');
  if (crumbProd) crumbProd.textContent = `Cód. ${codigoLimpo} (Indisponível)`;

  // Oculta os blocos de compra e descrição, mantendo apenas a vitrine de sugestões abaixo
  [...mainEl.children].forEach(filho => {
    if (filho.id !== 'box-produto-indisponivel' && !filho.querySelector?.('#grid-relacionados')) {
      filho.classList.add('hidden');
    }
  });

  let box = document.getElementById('box-produto-indisponivel');
  if (!box) {
    box = document.createElement('section');
    box.id = 'box-produto-indisponivel';
    mainEl.prepend(box);
  }

  const msgWhats = encodeURIComponent(
    `Olá! Procurei a peça Cód. ${codigoLimpo} no site e apareceu indisponível. Vocês têm previsão ou peça equivalente?`
  );

  box.className = 'bg-white rounded-2xl border border-slate-200 p-8 md:p-12 text-center shadow-sm space-y-4 mb-10';
  box.innerHTML = `
    <span class="inline-block bg-amber-100 text-amber-900 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
      Estoque Esgotado ou Código Inativo
    </span>
    <h1 class="text-2xl sm:text-3xl font-black text-zinc-900">
      A peça Cód. ${codigoLimpo} não está disponível no momento
    </h1>
    <p class="text-sm text-zinc-600 max-w-xl mx-auto leading-relaxed">
      Este item pode ter esgotado recentemente na expedição. Evitamos carregar outra peça no lugar para garantir 100% de segurança na aplicação do seu veículo.
    </p>
    <div class="flex flex-wrap justify-center gap-3 pt-2">
      <a href="./categoria.html"
        class="bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm px-6 py-3.5 rounded-xl transition">
        Buscar Peças Similares no Catálogo
      </a>
      <a href="https://wa.me/5511941209722?text=${msgWhats}" target="_blank"
        class="bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs sm:text-sm px-6 py-3.5 rounded-xl transition">
        Consultar Equivalente no WhatsApp
      </a>
    </div>
  `;

  renderizarCardsRelacionadosProduto(null);
}

function carregarPaginaProduto() {
  const elementoTituloProduto = document.getElementById('produto-titulo');
  if (!elementoTituloProduto || catalogoProdutos.length === 0) return;

  const skuUrl = new URLSearchParams(window.location.search).get('sku');
  const produto = obterProdutoAtualPagina();

  // Se o código passado na URL não existir ou estiver sem estoque, mostra aviso claro
  if (!produto) {
    renderizarEstadoProdutoIndisponivel(skuUrl);
    return;
  }

  // Garante visibilidade normal caso tenha havido estado indisponível anterior
  const boxIndisponivel = document.getElementById('box-produto-indisponivel');
  if (boxIndisponivel) boxIndisponivel.classList.add('hidden');

  const codigoLimpo = limparCodigoProduto(produto.sku);
  const infoFabricante = obterDadosFabricante(produto.marca);

  // Títulos e Breadcrumb
  document.title = `${produto.titulo} | Shopping Peças`;
  const resumoSeo = `${produto.titulo} (${produto.marca}) a pronta entrega na Shopping Peças. ${produto.precoAtual} com 5% OFF no PIX, garantia de 90 dias e NF-e para CPF e CNPJ.`;
  document.getElementById('meta-description')?.setAttribute('content', resumoSeo);
  document.getElementById('og-title')?.setAttribute('content', `${produto.titulo} | Shopping Peças`);
  document.getElementById('og-description')?.setAttribute('content', resumoSeo);
  const elTitle = document.getElementById('page-title');
  if (elTitle) elTitle.textContent = document.title;

  const elBreadCat = document.getElementById('breadcrumb-categoria');
  if (elBreadCat) {
    elBreadCat.textContent = produto.categoria || 'Catálogo';
    if (elBreadCat.tagName === 'A' && produto.categoriaSlug) {
      elBreadCat.href = `./categoria.html?cat=${encodeURIComponent(produto.categoriaSlug)}`;
    }
  }

  const elBreadProd = document.getElementById('breadcrumb-produto');
  if (elBreadProd) elBreadProd.textContent = produto.titulo;

  // Buy Box: Selo, Fabricante, Código (opcional se existir no HTML) e Resumo
  const elBadge = document.getElementById('produto-badge');
  if (elBadge) elBadge.textContent = produto.badge || 'PRONTA ENTREGA';

  const elMarca = document.getElementById('produto-marca');
  if (elMarca) {
    elMarca.innerHTML = `
      <a href="./categoria.html?marca=${encodeURIComponent(produto.marca)}"
        class="inline-flex items-center gap-1.5 text-red-600 hover:underline font-extrabold">
        <span>✓ ${escaparTextoProduto(produto.marca)}</span>
      </a>
    `;
  }

  const elSku = document.getElementById('produto-sku');
  if (elSku) elSku.textContent = codigoLimpo;

  elementoTituloProduto.textContent = produto.titulo;

  const elResumoEmb = document.getElementById('produto-resumo-embalagem');
  if (elResumoEmb) {
    elResumoEmb.textContent = produto.resumoEmbalagem || `01x ${produto.titulo} com Nota Fiscal (NF-e)`;
  }

  // Preços e tratamento de itens pesados "Sob Consulta B2B"
  const modoB2B = Boolean(produto.sobConsultaB2B);
  const elPrecoAntigo = document.getElementById('produto-preco-antigo');
  if (elPrecoAntigo) {
    const textoAntigo = modoB2B ? '' : (produto.precoAntigo || '');
    elPrecoAntigo.textContent = textoAntigo;
    elPrecoAntigo.classList.toggle('hidden', !textoAntigo);
  }

  const elDescontoTag = document.getElementById('produto-desconto-tag');
  if (elDescontoTag) {
    const textoDesconto = modoB2B ? 'COTAÇÃO B2B' : (produto.desconto || '');
    elDescontoTag.textContent = textoDesconto;
    elDescontoTag.classList.toggle('hidden', !textoDesconto);
  }

  const elPrecoAtual = document.getElementById('produto-preco-atual');
  if (elPrecoAtual) {
    elPrecoAtual.textContent = modoB2B ? 'Sob Consulta' : produto.precoAtual;
  }

  const elParcelamento = document.getElementById('produto-parcelamento');
  if (elParcelamento) {
    elParcelamento.textContent = modoB2B
      ? 'Item técnico / linha pesada com atendimento dedicado pelo nosso balcão B2B'
      : (produto.parcelamento || 'ou em até 3x sem juros no cartão de crédito');
  }

  const btnAdd = document.getElementById('btn-adicionar-carrinho');
  if (btnAdd) {
    if (modoB2B) {
      btnAdd.textContent = 'Solicitar Cotação B2B no WhatsApp';
      btnAdd.classList.remove('bg-red-600', 'hover:bg-red-700');
      btnAdd.classList.add('bg-zinc-900', 'hover:bg-zinc-800');
    } else {
      btnAdd.textContent = 'Adicionar ao Carrinho';
      btnAdd.classList.remove('bg-zinc-900', 'hover:bg-zinc-800');
      btnAdd.classList.add('bg-red-600', 'hover:bg-red-700');
    }
  }

  // Galeria de Imagens com fallback seguro para o SVG padrão
  const imagensValidas = Array.isArray(produto.imagens) ? produto.imagens.filter(Boolean) : [];
  const imgPrincipal = document.getElementById('produto-imagem-principal');
  if (imgPrincipal) {
    imgPrincipal.src = imagensValidas.length > 0 ? resolverCaminho(imagensValidas[0]) : IMAGEM_PLACEHOLDER_SVG;
    imgPrincipal.alt = produto.titulo;
    imgPrincipal.onerror = () => {
      imgPrincipal.onerror = null;
      imgPrincipal.src = IMAGEM_PLACEHOLDER_SVG;
    };
  }

  const containerMiniaturas = document.getElementById('produto-miniaturas');
  if (containerMiniaturas) {
    containerMiniaturas.classList.toggle('hidden', imagensValidas.length === 0);
    containerMiniaturas.innerHTML = imagensValidas.map((imgUrl, idx) => {
      const urlResolvida = resolverCaminho(imgUrl);
      return `
        <button type="button" data-url="${escaparTextoProduto(urlResolvida)}"
          onclick="trocarImagemGaleria(this.dataset.url, this)"
          class="miniatura-galeria w-18 h-18 rounded-lg border-2 ${idx === 0 ? 'border-red-600' : 'border-slate-200 hover:border-zinc-400'} bg-white p-1.5 shrink-0 cursor-pointer transition">
          <img src="${escaparTextoProduto(urlResolvida)}" alt="Miniatura ${idx + 1}"
            onerror="this.onerror=null;this.src=IMAGEM_PLACEHOLDER_SVG" class="w-full h-full object-contain" />
        </button>
      `;
    }).join('');
  }

  // Links externos (Mercado Livre específico da peça, se houver, e WhatsApp Técnico)
  const linkMeli = document.getElementById('link-meli-produto');
  if (linkMeli && produto.linkMeli) {
    linkMeli.href = produto.linkMeli;
  }

  const msgWhats = encodeURIComponent(
    `Olá! Gostaria de confirmar a aplicação da peça: ${produto.titulo} — Fabricante: ${produto.marca} (Cód. ${codigoLimpo}).`
  );
  const linkWhats = document.getElementById('link-whatsapp-produto');
  if (linkWhats) linkWhats.href = `https://wa.me/5511941209722?text=${msgWhats}`;

  // 1. Card de Autoridade do Fabricante
  const blocoFabricante = document.getElementById('bloco-autoridade-fabricante');
  if (blocoFabricante) {
    blocoFabricante.innerHTML = `
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div class="space-y-2.5 max-w-3xl">
          <div class="flex flex-wrap items-center gap-2">
            <span class="bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded">
              Fabricante Oficial
            </span>
            <span class="bg-zinc-800 text-zinc-300 text-[11px] font-bold px-2.5 py-1 rounded">
              ${escaparTextoProduto(infoFabricante.seloTradicao)}
            </span>
          </div>
          <h2 class="text-xl sm:text-2xl font-black text-white">
            Qualidade Garantida ${escaparTextoProduto(infoFabricante.nomeExibicao)}
          </h2>
          <p class="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            ${escaparTextoProduto(infoFabricante.historia)}
          </p>
          <p class="text-xs text-zinc-400">
            <strong class="text-zinc-200">Especialidade da linha:</strong> ${escaparTextoProduto(infoFabricante.especialidade)}.
          </p>
        </div>

        <div class="shrink-0 flex flex-col sm:flex-row lg:flex-col gap-2.5">
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-xs space-y-1">
            <p class="font-extrabold text-emerald-400">✓ Procedência 100% Original</p>
            <p class="text-zinc-400">Garantia legal de 90 dias + NF-e</p>
          </div>
          <a href="./categoria.html?marca=${encodeURIComponent(produto.marca)}"
            class="text-center bg-white hover:bg-red-600 text-zinc-950 hover:text-white font-extrabold text-xs uppercase tracking-wider px-5 py-3 rounded-xl transition">
            Ver linha ${escaparTextoProduto(produto.marca)} →
          </a>
        </div>
      </div>
    `;
  }

  // 2. Descrição Técnica, Benefícios, Sinais de Troca, Embalagem e Instalação
  const elDescricao = document.getElementById('produto-descricao');
  if (elDescricao) {
    const textoPadrao = `${produto.titulo}, fabricado pela ${infoFabricante.nomeExibicao} seguindo rigoroso padrão dimensional de reposição automotiva. Produto novo, lacrado e enviado com Nota Fiscal Eletrônica para CPF ou CNPJ.`;
    elDescricao.textContent = produto.descricao || textoPadrao;
  }

  const beneficios = Array.isArray(produto.beneficios) && produto.beneficios.length > 0
    ? produto.beneficios
    : [
        `Fabricado pela ${infoFabricante.nomeExibicao} com padrão dimensional fiel à peça original`,
        'Alta durabilidade mecânica para reposição preventiva ou corretiva',
        'Pronta entrega com emissão de Nota Fiscal Eletrônica (CPF e CNPJ)'
      ];

  const elBeneficios = document.getElementById('produto-beneficios');
  if (elBeneficios) {
    elBeneficios.innerHTML = beneficios.map(b => `
      <li class="flex items-start gap-2">
        <span class="text-emerald-600 font-black mt-0.5">•</span>
        <span>${escaparTextoProduto(b)}</span>
      </li>
    `).join('');
  }

  const sintomas = Array.isArray(produto.sintomasTroca) && produto.sintomasTroca.length > 0
    ? produto.sintomasTroca
    : [
        'Desgaste natural, ressecamento, folga ou quebra do componente original do veículo',
        'Manutenção preventiva recomendada em revisões periódicas na oficina'
      ];

  const elSintomas = document.getElementById('produto-sintomas-troca');
  if (elSintomas) {
    elSintomas.innerHTML = sintomas.map(s => `
      <li class="flex items-start gap-2">
        <span class="text-red-600 font-black mt-0.5">•</span>
        <span>${escaparTextoProduto(s)}</span>
      </li>
    `).join('');
  }

  const itensInclusos = Array.isArray(produto.itensInclusos) && produto.itensInclusos.length > 0
    ? produto.itensInclusos
    : [`01x ${produto.titulo}`, 'Nota Fiscal Eletrônica (NF-e)'];

  const elInclusos = document.getElementById('produto-itens-inclusos');
  if (elInclusos) {
    elInclusos.innerHTML = itensInclusos.map(item => `<li>${escaparTextoProduto(item)}</li>`).join('');
  }

  const recomendacoes = Array.isArray(produto.recomendacoesInstalacao) && produto.recomendacoesInstalacao.length > 0
    ? produto.recomendacoesInstalacao
    : [
        'Recomendamos que a instalação seja realizada por um profissional especializado.',
        'Confira a peça, o código e a aplicação do seu veículo antes da montagem (peças com marcas de instalação perdem o direito de devolução por arrependimento).'
      ];

  const elRecomendacoes = document.getElementById('produto-recomendacoes-instalacao');
  if (elRecomendacoes) {
    elRecomendacoes.innerHTML = recomendacoes.map(r => `<li>${escaparTextoProduto(r)}</li>`).join('');
  }

  // 3. Tabela de Aplicação Veicular
  const corpoAplicacao = document.getElementById('tabela-aplicacao-corpo');
  if (corpoAplicacao) {
    const listaAplicacao = Array.isArray(produto.aplicacao) ? produto.aplicacao : [];
    corpoAplicacao.innerHTML = listaAplicacao.length > 0
      ? listaAplicacao.map(linha => `
          <tr class="even:bg-slate-50 hover:bg-red-50/40 transition">
            <td class="py-3 px-4 font-bold text-zinc-900">${escaparTextoProduto(linha.montadora)}</td>
            <td class="py-3 px-4 text-zinc-800 font-semibold">${escaparTextoProduto(linha.modelo)}</td>
            <td class="py-3 px-4 text-zinc-600 font-medium">${escaparTextoProduto(linha.anos)}</td>
            <td class="py-3 px-4 text-zinc-600">${escaparTextoProduto(linha.posicao)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="4" class="py-4 px-4 text-zinc-500 text-xs">Consulte aplicação detalhada na descrição ou com nosso suporte técnico.</td></tr>`;
  }

  // 4. Ficha Técnica Padronizada (Sem siglas internas APK/SKU)
  const corpoFicha = document.getElementById('tabela-ficha-tecnica');
  if (corpoFicha) {
    const fichaBruta = produto.fichaTecnica && Object.keys(produto.fichaTecnica).length > 0
      ? produto.fichaTecnica
      : {
          'Fabricante': infoFabricante.nomeExibicao,
          'Código': codigoLimpo,
          'Categoria': produto.categoria || 'Autopeças',
          'Condição': 'Novo Lacrado c/ NF-e',
          'Garantia': '90 dias (3 meses)'
        };

    corpoFicha.innerHTML = Object.entries(fichaBruta).map(([chave, valor]) => {
      const rotuloLimpo = chave
        .replace(/\s*\/?\s*APK/gi, '')
        .replace(/\s*SKU/gi, '')
        .replace(/^C[oó]d\.?:?$/i, 'Código')
        .trim() || 'Código';
      const valorLimpo = typeof valor === 'string' ? limparCodigoProduto(valor) : valor;

      return `
        <tr class="even:bg-slate-50">
          <th class="py-3 px-4 text-left text-xs font-extrabold uppercase tracking-wide text-zinc-500 w-2/5">${escaparTextoProduto(rotuloLimpo)}</th>
          <td class="py-3 px-4 text-zinc-900 font-semibold">${escaparTextoProduto(valorLimpo)}</td>
        </tr>
      `;
    }).join('');
  }

  // 5. Produtos Relacionados
  renderizarCardsRelacionadosProduto(produto.sku);
}

function trocarImagemGaleria(novaUrl, botaoClicado) {
  const imgPrincipal = document.getElementById('produto-imagem-principal');
  if (imgPrincipal && novaUrl) imgPrincipal.src = novaUrl;

  if (botaoClicado) {
    document.querySelectorAll('.miniatura-galeria').forEach(btn => {
      btn.classList.remove('border-red-600');
      btn.classList.add('border-slate-200');
    });
    botaoClicado.classList.remove('border-slate-200');
    botaoClicado.classList.add('border-red-600');
  }
}

async function simularFrete() {
  const inputCep = document.getElementById('input-cep');
  const cepLimpo = (inputCep?.value || '').replace(/\D/g, '');
  const boxResultado = document.getElementById('resultado-frete');
  if (!boxResultado) return;

  if (cepLimpo.length !== 8) {
    boxResultado.classList.remove('hidden');
    boxResultado.innerHTML = `<p class="text-red-600 font-semibold text-xs">Digite um CEP válido com 8 números.</p>`;
    return;
  }

  boxResultado.classList.remove('hidden');
  boxResultado.innerHTML = `<p class="text-zinc-500 text-xs font-semibold">Consultando CEP nos Correios...</p>`;

  try {
    const dados = await consultarEnderecoPorCep(cepLimpo);
    if (dados.naoEncontrado) {
      boxResultado.innerHTML = `<p class="text-red-600 font-semibold text-xs">CEP não encontrado. Confira os dígitos informados.</p>`;
      return;
    }

    const ufsSudeste = ['SP', 'RJ', 'MG', 'ES'];
    const ufsSulCentro = ['PR', 'SC', 'RS', 'DF', 'GO', 'MS', 'MT'];
    let pac = 24.90, sedex = 36.90, pPac = '5 a 8 dias úteis', pSedex = '2 a 4 dias úteis';

    if (dados.uf === 'SP') {
      pac = 11.90; sedex = 16.90; pPac = '2 a 4 dias úteis'; pSedex = '1 a 2 dias úteis';
    } else if (ufsSudeste.includes(dados.uf) || ufsSulCentro.includes(dados.uf)) {
      pac = 17.90; sedex = 25.90; pPac = '4 a 6 dias úteis'; pSedex = '2 a 3 dias úteis';
    }

    boxResultado.innerHTML = `
      <p class="text-[11px] font-bold text-emerald-700 pb-2 mb-2 border-b border-slate-200 flex items-center gap-1.5">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5 shrink-0">
          <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>
        </svg>
        <span>${escaparTextoProduto(dados.localidade)}/${escaparTextoProduto(dados.uf)}${dados.bairro ? ` — ${escaparTextoProduto(dados.bairro)}` : ''}</span>
      </p>
      <div class="flex justify-between items-center pb-2 border-b border-slate-100 text-xs">
        <div>
          <p class="font-bold text-zinc-900">Entrega Rápida (SEDEX / Transportadora)</p>
          <p class="text-zinc-500">${pSedex}</p>
        </div>
        <span class="font-extrabold text-zinc-900">${formatarMoedaBRL(sedex)}</span>
      </div>
      <div class="flex justify-between items-center pt-2 text-xs">
        <div>
          <p class="font-bold text-zinc-900">Econômico (PAC)</p>
          <p class="text-zinc-500">${pPac}</p>
        </div>
        <span class="font-extrabold text-zinc-900">${formatarMoedaBRL(pac)}</span>
      </div>
    `;
  } catch {
    boxResultado.innerHTML = `<p class="text-amber-700 font-semibold text-xs">Não foi possível consultar o CEP no momento.</p>`;
  }
}

function alterarQuantidade(delta) {
  const input = document.getElementById('input-quantidade');
  if (!input) return;

  const atual = parseInt(input.value, 10) || 1;
  input.value = Math.min(50, Math.max(1, atual + delta));
}

function adicionarAoCarrinho() {
  const produto = obterProdutoAtualPagina();
  if (!produto) return;

  // Itens pesados de alto ticket direcionam para cotação B2B assistida
  if (produto.sobConsultaB2B) {
    const msgB2B = encodeURIComponent(
      `Olá! Quero cotação B2B para o item: ${produto.titulo} (Cód. ${limparCodigoProduto(produto.sku)}).`
    );
    window.open(`https://wa.me/5511941209722?text=${msgB2B}`, '_blank');
    return;
  }

  const inputQtd = document.getElementById('input-quantidade');
  const qtd = Math.min(50, Math.max(1, parseInt(inputQtd?.value, 10) || 1));

  adicionarItemNoStorage(produto, qtd);
  if (inputQtd) inputQtd.value = 1;

  const botao = document.getElementById('btn-adicionar-carrinho');
  if (botao) {
    clearTimeout(botao._timerFeedback);
    botao.textContent = '✓ Adicionado ao Carrinho!';
    botao.classList.remove('bg-red-600', 'hover:bg-red-700');
    botao.classList.add('bg-emerald-600', 'hover:bg-emerald-700');

    botao._timerFeedback = setTimeout(() => {
      botao.textContent = 'Adicionar ao Carrinho';
      botao.classList.remove('bg-emerald-600', 'hover:bg-emerald-700');
      botao.classList.add('bg-red-600', 'hover:bg-red-700');
    }, 1400);
  }

  abrirCarrinho();
}

// ============================================================================
// 7. PÁGINA DE CATÁLOGO / CATEGORIAS (Paginação de Alta Escala + Filtros)
// ============================================================================
const gridCatalogo = document.getElementById('grid-catalogo');
let categoriaAtiva = 'todos';
let marcaUrlAtiva = '';
let veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };
let paginaAtualCatalogo = 1;
let itensPorPaginaCatalogo = 24;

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
  const ordemUrl = params.get('ordem');
  const paginaUrl = parseInt(params.get('pagina'), 10);
  const limiteUrl = parseInt(params.get('limite'), 10);

  if (catUrl && dicionarioCategorias[catUrl]) categoriaAtiva = catUrl;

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
    if (!encontrouCheckbox) marcaUrlAtiva = marcaUrl;
  }

  if (montadoraUrl) {
    veiculoFiltroAtivo = {
      montadora: montadoraUrl,
      modelo: modeloUrl || '',
      ano: anoUrl || ''
    };
    document.querySelectorAll('.filtro-montadora').forEach(chk => {
      if (chk.value === normalizarMontadora(montadoraUrl)) chk.checked = true;
    });
  }

  if (ordemUrl && document.getElementById('ordenar-por')) {
    document.getElementById('ordenar-por').value = ordemUrl;
  }

  const selectPorPagina = document.getElementById('itens-por-pagina');
  if ([6, 12, 24, 48].includes(limiteUrl)) {
    itensPorPaginaCatalogo = limiteUrl;
    if (selectPorPagina) selectPorPagina.value = String(limiteUrl);
  } else if (selectPorPagina) {
    itensPorPaginaCatalogo = parseInt(selectPorPagina.value, 10) || 24;
  }

  if (paginaUrl > 0) paginaAtualCatalogo = paginaUrl;

  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) {
    if (termoUrl) inputBusca.value = termoUrl;
    if (!inputBusca.dataset.listenerCatalogo) {
      inputBusca.addEventListener('input', () => aplicarFiltrosCatalogo(true));
      inputBusca.dataset.listenerCatalogo = 'true';
    }
  }

  renderizarMenuCategorias();
  // false preserva a página caso o usuário tenha aberto um link ?pagina=2
  aplicarFiltrosCatalogo(false);
}

function alterarItensPorPaginaCatalogo(novoValor) {
  itensPorPaginaCatalogo = parseInt(novoValor, 10) || 24;
  aplicarFiltrosCatalogo(true);
}

function irParaPaginaCatalogo(novaPagina) {
  paginaAtualCatalogo = Math.max(1, parseInt(novaPagina, 10) || 1);
  aplicarFiltrosCatalogo(false);

  const topoCatalogo = document.getElementById('catalogo-titulo');
  if (topoCatalogo) {
    topoCatalogo.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// Gera no máximo 7 botões com reticências (ex: 1 ... 8 9 10 ... 1450) para suportar 35 mil SKUs
function calcularJanelaPaginas(atual, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (atual <= 4) return [1, 2, 3, 4, 5, '...', total];
  if (atual >= total - 3) return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '...', atual - 1, atual, atual + 1, '...', total];
}

function renderizarPaginacaoCatalogo(totalFiltrados, totalPaginas, inicio, fim) {
  const nav = document.getElementById('paginacao-catalogo');
  if (!nav) return;

  if (totalFiltrados === 0) {
    nav.classList.add('hidden');
    nav.classList.remove('flex');
    return;
  }

  nav.classList.remove('hidden');
  nav.classList.add('flex');

  const paginas = calcularJanelaPaginas(paginaAtualCatalogo, totalPaginas);

  const botoesHtml = paginas.map(p => {
    if (p === '...') {
      return `<span class="px-2 text-xs font-bold text-zinc-400 select-none">…</span>`;
    }
    const ativa = p === paginaAtualCatalogo;
    return `
      <button type="button" onclick="irParaPaginaCatalogo(${p})"
        aria-current="${ativa ? 'page' : 'false'}"
        class="min-w-9 h-9 px-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
          ativa
            ? 'bg-red-600 text-white shadow-2xs'
            : 'bg-slate-50 hover:bg-zinc-900 text-zinc-700 hover:text-white border border-slate-200'
        }">
        ${p.toLocaleString('pt-BR')}
      </button>
    `;
  }).join('');

  const desabilitarAnt = paginaAtualCatalogo <= 1;
  const desabilitarProx = paginaAtualCatalogo >= totalPaginas;

  nav.innerHTML = `
    <p class="text-xs text-zinc-600">
      Mostrando <strong class="text-zinc-900">${(inicio + 1).toLocaleString('pt-BR')}–${fim.toLocaleString('pt-BR')}</strong>
      de <strong class="text-zinc-900">${totalFiltrados.toLocaleString('pt-BR')}</strong>
      ${totalFiltrados === 1 ? 'produto' : 'produtos'}
      <span class="text-zinc-400 ml-1">(Pág. ${paginaAtualCatalogo.toLocaleString('pt-BR')} de ${totalPaginas.toLocaleString('pt-BR')})</span>
    </p>

    <div class="flex flex-wrap items-center justify-center gap-1.5">
      <button type="button" onclick="irParaPaginaCatalogo(${paginaAtualCatalogo - 1})"
        ${desabilitarAnt ? 'disabled' : ''}
        class="h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-100 text-zinc-700 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer">
        ← Anterior
      </button>

      ${botoesHtml}

      <button type="button" onclick="irParaPaginaCatalogo(${paginaAtualCatalogo + 1})"
        ${desabilitarProx ? 'disabled' : ''}
        class="h-9 px-3 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-100 text-zinc-700 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer">
        Próxima →
      </button>
    </div>
  `;
}

function renderizarFiltrosLateraisDinamicos() {
  const containerMontadoras = document.getElementById('lista-filtro-montadoras');
  const containerMarcas = document.getElementById('lista-filtro-marcas');

  if (containerMontadoras) {
    const contagemMontadoras = new Map();

    catalogoProdutos.forEach(item => {
      const chavesDoProduto = new Map();
      (item.montadoras || []).forEach(m => {
        const info = obterDadosMontadora(m);
        if (info) chavesDoProduto.set(info.chave, info.nome);
      });
      (item.aplicacao || []).forEach(ap => {
        const info = obterDadosMontadora(ap.montadora);
        if (info) chavesDoProduto.set(info.chave, info.nome);
      });

      chavesDoProduto.forEach((nome, chave) => {
        const atual = contagemMontadoras.get(chave) || { nome, qtd: 0 };
        atual.qtd += 1;
        contagemMontadoras.set(chave, atual);
      });
    });

    const listaOrdenada = [...contagemMontadoras.entries()]
      .sort((a, b) => a[1].nome.localeCompare(b[1].nome));

    containerMontadoras.innerHTML = listaOrdenada.map(([chave, dados]) => `
      <label class="flex items-center justify-between gap-2 cursor-pointer hover:text-zinc-950">
        <span class="flex items-center gap-2.5">
          <input type="checkbox" value="${escaparHtml(chave)}" onchange="aoAlterarCheckboxMontadora()" class="filtro-montadora accent-red-600 w-4 h-4 rounded">
          <span>${escaparHtml(dados.nome)}</span>
        </span>
        <span class="text-xs text-zinc-400 font-semibold">(${dados.qtd.toLocaleString('pt-BR')})</span>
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
          <input type="checkbox" value="${escaparHtml(marca)}" onchange="marcaUrlAtiva = ''; aplicarFiltrosCatalogo(true)" class="filtro-marca accent-red-600 w-4 h-4 rounded">
          <span>${escaparHtml(marca)}</span>
        </span>
        <span class="text-xs text-zinc-400 font-semibold">(${qtd.toLocaleString('pt-BR')})</span>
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
    }
  }
  aplicarFiltrosCatalogo(true);
}

function renderizarMenuCategorias() {
  const lista = document.getElementById('lista-filtro-categorias');
  if (!lista) return;

  lista.innerHTML = Object.entries(dicionarioCategorias).map(([slug, dados]) => {
    const ativo = slug === categoriaAtiva && !marcaUrlAtiva;
    const qtd = slug === 'todos'
      ? catalogoProdutos.length
      : catalogoProdutos.filter(p => p.categoriaSlug === slug).length;

    return `
      <li>
        <button type="button" onclick="selecionarCategoria('${slug}')"
          class="w-full flex items-center justify-between text-left px-3 py-2 rounded-lg transition cursor-pointer ${
            ativo ? 'bg-red-50 text-red-700 font-bold' : 'text-zinc-700 hover:bg-slate-100'
          }">
          <span>${dados.nome}</span>
          <span class="text-xs ${ativo ? 'text-red-600' : 'text-zinc-400'} font-semibold">(${qtd.toLocaleString('pt-BR')})</span>
        </button>
      </li>
    `;
  }).join('');
}

function selecionarCategoria(slug) {
  if (slug === 'todos') {
    limparFiltrosCatalogo();
    return;
  }
  categoriaAtiva = slug;
  marcaUrlAtiva = '';
  renderizarMenuCategorias();
  aplicarFiltrosCatalogo(true);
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
  document.querySelectorAll('.filtro-montadora').forEach(el => { el.checked = false; });
  aplicarFiltrosCatalogo(true);
}

function sincronizarUrlCatalogo() {
  const params = new URLSearchParams();
  if (categoriaAtiva !== 'todos') params.set('cat', categoriaAtiva);
  if (marcaUrlAtiva) params.set('marca', marcaUrlAtiva);
  if (veiculoFiltroAtivo.montadora) {
    params.set('montadora', veiculoFiltroAtivo.montadora);
    if (veiculoFiltroAtivo.modelo) params.set('modelo', veiculoFiltroAtivo.modelo);
    if (veiculoFiltroAtivo.ano) params.set('ano', veiculoFiltroAtivo.ano);
  }
  const termo = (document.getElementById('busca-catalogo')?.value || '').trim();
  if (termo) params.set('q', termo);
  if (paginaAtualCatalogo > 1) params.set('pagina', String(paginaAtualCatalogo));

  const query = params.toString();
  const novaUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState({}, '', novaUrl);
}

function aplicarFiltrosCatalogo(resetarPagina = true) {
  if (!gridCatalogo) return;

  if (resetarPagina !== false) {
    paginaAtualCatalogo = 1;
  }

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
  const ordenacao = document.getElementById('ordenar-por')?.value || 'relevancia';

  const filtrados = catalogoProdutos.filter(item => {
    const passaCategoria = categoriaAtiva === 'todos' || item.categoriaSlug === categoriaAtiva;

    const passaBusca = !termoBusca ||
      item.titulo.toLowerCase().includes(termoBusca) ||
      item.sku.toLowerCase().includes(termoBusca) ||
      item.marca.toLowerCase().includes(termoBusca) ||
      (item.aplicacao || []).some(ap =>
        (ap.modelo || '').toLowerCase().includes(termoBusca) ||
        (ap.montadora || '').toLowerCase().includes(termoBusca)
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

  const totalFiltrados = filtrados.length;
  const contador = document.getElementById('contador-resultados');
  contador.textContent = `${totalFiltrados.toLocaleString('pt-BR')} ${totalFiltrados === 1 ? 'produto encontrado' : 'produtos encontrados'}`;

  const estadoVazio = document.getElementById('estado-vazio');
  if (totalFiltrados === 0) {
    gridCatalogo.innerHTML = '';
    estadoVazio.classList.remove('hidden');
    renderizarPaginacaoCatalogo(0, 1, 0, 0);
    sincronizarUrlCatalogo();
    return;
  }

  estadoVazio.classList.add('hidden');

  // FATIAMENTO DE ALTA PERFORMANCE: Só monta no HTML os cards da página atual
  const totalPaginas = Math.max(1, Math.ceil(totalFiltrados / itensPorPaginaCatalogo));
  if (paginaAtualCatalogo > totalPaginas) paginaAtualCatalogo = totalPaginas;

  const inicio = (paginaAtualCatalogo - 1) * itensPorPaginaCatalogo;
  const fim = Math.min(inicio + itensPorPaginaCatalogo, totalFiltrados);
  const itensDaPagina = filtrados.slice(inicio, fim);

  gridCatalogo.innerHTML = itensDaPagina.map(item => {
    const valorPix = formatarMoedaBRL((Number(item.precoNumerico) || 0) * 0.95);
    const linkProd = `./produtos.html?sku=${encodeURIComponent(item.sku)}`;

    return `
      <article class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-red-300 hover:shadow-lg transition">
        <div>
          <a href="${linkProd}" class="relative bg-white border border-slate-100 h-44 rounded-lg mb-4 flex items-center justify-center overflow-hidden">
            <span class="absolute top-2 left-2 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">${escaparHtml(item.badge)}</span>
            ${item.desconto ? `<span class="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded">${escaparHtml(item.desconto)}</span>` : ''}
            <img src="${resolverCaminho(item.imagens?.[0])}" alt="${escaparHtml(item.titulo)}"
              loading="lazy" decoding="async" onerror="this.onerror=null;this.src=IMAGEM_PLACEHOLDER_SVG"
              class="w-full h-full object-contain p-4" />
          </a>
          <span class="text-xs text-red-600 font-bold">${escaparHtml(item.marca)}</span>
          <a href="${linkProd}">
            <h3 class="font-bold text-sm text-zinc-900 hover:text-red-600 mt-1 line-clamp-2 transition">${escaparHtml(item.titulo)}</h3>
          </a>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100">
          ${item.sobConsultaB2B ? `
            <span class="text-[11px] font-bold uppercase text-amber-700">Linha Pesada / Industrial</span>
            <p class="text-lg font-black text-zinc-900">Sob Consulta B2B</p>
            <a href="${linkProd}"
              class="mt-3 block w-full text-center bg-zinc-900 hover:bg-red-600 text-white font-bold text-xs py-2.5 rounded-lg transition">
              Cotar com Especialista
            </a>
          ` : `
            <p class="text-xs text-zinc-400 line-through">${escaparHtml(item.precoAntigo)}</p>
            <p class="text-xl font-extrabold text-zinc-900">${escaparHtml(item.precoAtual)}</p>
            <p class="text-[11px] font-bold text-emerald-700">ou ${valorPix} no PIX (5% OFF)</p>
            <a href="${linkProd}"
              class="mt-3 block w-full text-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-lg transition">
              Comprar
            </a>
          `}
        </div>
      </article>
    `;
  }).join('');

  renderizarPaginacaoCatalogo(totalFiltrados, totalPaginas, inicio, fim);
  sincronizarUrlCatalogo();
}

function limparFiltrosCatalogo() {
  categoriaAtiva = 'todos';
  marcaUrlAtiva = '';
  veiculoFiltroAtivo = { montadora: '', modelo: '', ano: '' };
  paginaAtualCatalogo = 1;

  const inputBusca = document.getElementById('busca-catalogo');
  if (inputBusca) inputBusca.value = '';
  const buscaMont = document.getElementById('busca-filtro-montadora');
  if (buscaMont) buscaMont.value = '';
  filtrarListaMontadorasLateral();

  document.querySelectorAll('.filtro-montadora, .filtro-marca, .filtro-tipo').forEach(el => { el.checked = false; });
  const selectOrdem = document.getElementById('ordenar-por');
  if (selectOrdem) selectOrdem.value = 'relevancia';

  renderizarMenuCategorias();
  aplicarFiltrosCatalogo(true);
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
// 9. ISOLAMENTO DE SESSÃO POR CONTA + GAVETA DO CARRINHO (localStorage)
// ============================================================================
const CHAVE_STORAGE_USUARIO = 'shopping_pecas_usuario';
const CHAVE_STORAGE_CONTAS_DEMO = 'shopping_pecas_contas_cadastradas';

// Remove chaves globais antigas (sem vínculo de conta) dos testes anteriores
localStorage.removeItem('shopping_pecas_enderecos');
localStorage.removeItem('shopping_pecas_checkout_estado');
localStorage.removeItem('shopping_pecas_carrinho');

const CUPONS_HOMOLOGACAO = {
  'PRIMEIRACOMPRA': { percentual: 5, descricao: '5% OFF de Primeira Compra' },
  'OFICINA10': { percentual: 10, descricao: '10% OFF Parceiro Oficina' }
};

function criarEstadoCheckoutVazio() {
  return {
    cep: '',
    enderecoResumo: '',
    opcoesFrete: [],
    freteSelecionado: null,
    cupomAtivo: null
  };
}

function criarEstadoFluxoCheckoutVazio() {
  return {
    etapaAtual: 'identificacao',
    tipoPessoa: 'PF',
    dadosFiscais: null,
    enderecosSalvos: [],
    idEnderecoSelecionado: null,
    metodoPagamento: 'pix',
    ultimoPedidoGerado: null
  };
}

let estadoCheckoutCarrinho = criarEstadoCheckoutVazio();
let estadoFluxoCheckout = criarEstadoFluxoCheckoutVazio();
let tipoPessoaCadastro = 'PF';

function lerJsonLocal(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : padrao;
  } catch {
    return padrao;
  }
}

function lerUsuarioLogado() {
  return lerJsonLocal(CHAVE_STORAGE_USUARIO, null);
}

// Gera sufixo exclusivo por cliente (ou 'guest' quando deslogado) para isolar dados entre contas
function obterEscopoContaAtual() {
  const usuario = lerUsuarioLogado();
  if (!usuario || !usuario.email) return 'guest';
  return usuario.email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
}

function obterChaveCarrinhoPorEscopo(escopo) {
  return `shopping_pecas_carrinho_${escopo}`;
}

function obterChaveEnderecosUsuarioAtual() {
  return `shopping_pecas_enderecos_${obterEscopoContaAtual()}`;
}

function obterChaveEstadoCheckoutAtual() {
  return `shopping_pecas_checkout_estado_${obterEscopoContaAtual()}`;
}

function obterChavePedidosUsuarioAtual() {
  return `shopping_pecas_pedidos_${obterEscopoContaAtual()}`;
}

function recarregarEstadoSessaoMemoria() {
  const usuario = lerUsuarioLogado();
  if (!usuario) {
    estadoCheckoutCarrinho = criarEstadoCheckoutVazio();
    estadoFluxoCheckout = criarEstadoFluxoCheckoutVazio();
    return;
  }
  const salvo = lerJsonLocal(obterChaveEstadoCheckoutAtual(), null);
  estadoCheckoutCarrinho = salvo ? { ...criarEstadoCheckoutVazio(), ...salvo } : criarEstadoCheckoutVazio();
}

function lerCarrinhoStorage() {
  return lerJsonLocal(obterChaveCarrinhoPorEscopo(obterEscopoContaAtual()), []);
}

function salvarCarrinhoStorage(itens) {
  localStorage.setItem(obterChaveCarrinhoPorEscopo(obterEscopoContaAtual()), JSON.stringify(itens));
  atualizarInterfaceCarrinho();
}

// Transfere peças adicionadas como visitante para a conta recém-cadastrada ou logada
function migrarCarrinhoVisitanteParaConta(emailDestino) {
  const itensGuest = lerJsonLocal(obterChaveCarrinhoPorEscopo('guest'), []);
  if (itensGuest.length === 0) return;

  const escopoUsuario = emailDestino.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  const chaveDestino = obterChaveCarrinhoPorEscopo(escopoUsuario);
  const itensConta = lerJsonLocal(chaveDestino, []);

  itensGuest.forEach(itemGuest => {
    const existente = itensConta.find(i => i.sku === itemGuest.sku);
    if (existente) {
      existente.quantidade = Math.min(50, (Number(existente.quantidade) || 1) + (Number(itemGuest.quantidade) || 1));
    } else {
      itensConta.push(itemGuest);
    }
  });

  localStorage.setItem(chaveDestino, JSON.stringify(itensConta));
  localStorage.removeItem(obterChaveCarrinhoPorEscopo('guest'));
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

// Trava obrigatória de autenticação ao tentar avançar da gaveta para o carrinho
function irParaCarrinhoProtegido() {
  fecharCarrinho();

  if (!lerUsuarioLogado()) {
    const rotaCadastro = estaEmSubpasta
      ? './conta.html?aba=cadastro&redirect=carrinho'
      : './pages/conta.html?aba=cadastro&redirect=carrinho';
    window.location.href = rotaCadastro;
    return;
  }

  const rotaCarrinho = estaEmSubpasta ? './carrinho.html' : './pages/carrinho.html';
  window.location.href = rotaCarrinho;
}

function criarGavetaCarrinhoGlobal() {
  const badgeHeader = document.getElementById('carrinho-contador');
  const botaoCarrinhoHeader = badgeHeader?.closest('button');
  if (botaoCarrinhoHeader && !botaoCarrinhoHeader.dataset.carrinhoLigado) {
    botaoCarrinhoHeader.addEventListener('click', abrirCarrinho);
    botaoCarrinhoHeader.dataset.carrinhoLigado = 'true';
  }

  if (document.getElementById('carrinho-drawer')) return;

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
          <button type="button" onclick="irParaCarrinhoProtegido()"
            class="block w-full text-center bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm py-3.5 rounded-xl shadow-sm transition cursor-pointer">
            Ir para o Carrinho
          </button>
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

  document.querySelectorAll('#carrinho-contador').forEach(el => {
    el.textContent = totalUnidades;
  });

  const badgeDrawer = document.getElementById('carrinho-drawer-qtd');
  if (badgeDrawer) badgeDrawer.textContent = totalUnidades;

  renderizarPaginaCarrinho();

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
  criarGavetaCarrinhoGlobal();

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
// 10. PÁGINA COMPLETA DO CARRINHO (Protegida por Login + Escopo Individual)
// ============================================================================
function salvarEstadoCheckoutStorage() {
  if (!lerUsuarioLogado()) return;
  localStorage.setItem(obterChaveEstadoCheckoutAtual(), JSON.stringify(estadoCheckoutCarrinho));
}

function formatarMascaraCep(input) {
  let numeros = input.value.replace(/\D/g, '').slice(0, 8);
  if (numeros.length > 5) {
    numeros = `${numeros.slice(0, 5)}-${numeros.slice(5)}`;
  }
  input.value = numeros;
}

async function consultarEnderecoPorCep(cepLimpo) {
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
  } catch { /* contingência */ }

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
      salvarEstadoCheckoutStorage();
      atualizarResumoFinanceiroCarrinho();
      return;
    }

    const rua = dados.logradouro ? `${dados.logradouro}, ` : '';
    const bairro = dados.bairro ? `${dados.bairro} — ` : '';
    const resumoLocal = `${rua}${bairro}${dados.localidade}/${dados.uf} (CEP: ${dados.cep})`;
    textoEndereco.textContent = `🚚 Entrega para: ${resumoLocal}`;

    const ufsSudeste = ['SP', 'RJ', 'MG', 'ES'];
    const ufsSulCentro = ['PR', 'SC', 'RS', 'DF', 'GO', 'MS', 'MT'];

    let valorPac = 24.90, valorExpresso = 36.90;
    let prazoPac = '5 a 8 dias úteis', prazoExpresso = '2 a 4 dias úteis';

    if (dados.uf === 'SP') {
      valorPac = 11.90; valorExpresso = 16.90;
      prazoPac = '2 a 4 dias úteis'; prazoExpresso = '1 a 2 dias úteis';
    } else if (ufsSudeste.includes(dados.uf) || ufsSulCentro.includes(dados.uf)) {
      valorPac = 17.90; valorExpresso = 25.90;
      prazoPac = '4 a 6 dias úteis'; prazoExpresso = '2 a 3 dias úteis';
    }

    estadoCheckoutCarrinho.cep = dados.cep;
    estadoCheckoutCarrinho.enderecoResumo = `${dados.localidade}/${dados.uf}`;
    estadoCheckoutCarrinho.opcoesFrete = [
      { id: 'expresso', nome: ' Entrega Rápida (SEDEX / Transportadora)', prazo: prazoExpresso, valor: valorExpresso },
      { id: 'pac', nome: ' Econômico (PAC)', prazo: prazoPac, valor: valorPac }
    ];
    estadoCheckoutCarrinho.freteSelecionado = estadoCheckoutCarrinho.opcoesFrete[0];

    salvarEstadoCheckoutStorage();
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
      <label class="flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${marcado ? 'border-red-600 bg-red-50/40' : 'border-slate-200 hover:border-slate-300 bg-white'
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
    salvarEstadoCheckoutStorage();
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
    salvarEstadoCheckoutStorage();
    atualizarResumoFinanceiroCarrinho();
    return;
  }

  const cupom = CUPONS_HOMOLOGACAO[codigo];
  if (!cupom) {
    estadoCheckoutCarrinho.cupomAtivo = null;
    feedback.textContent = `✕ Cupom "${codigo}" inválido. (Teste: PRIMEIRACOMPRA ou OFICINA10)`;
    feedback.classList.add('text-red-600');
    salvarEstadoCheckoutStorage();
    atualizarResumoFinanceiroCarrinho();
    return;
  }

  estadoCheckoutCarrinho.cupomAtivo = { codigo, percentual: cupom.percentual };
  feedback.textContent = `✓ Cupom ${codigo} aplicado: ${cupom.descricao}!`;
  feedback.classList.add('text-emerald-700');
  salvarEstadoCheckoutStorage();
  atualizarResumoFinanceiroCarrinho();
}

function esvaziarCarrinhoCompleto() {
  salvarCarrinhoStorage([]);
}

function renderizarPaginaCarrinho() {
  const raiz = document.getElementById('pagina-carrinho-raiz');
  if (!raiz) return;

  // Bloqueia acesso direto à página carrinho.html se o cliente não estiver cadastrado/logado
  if (!lerUsuarioLogado()) {
    window.location.replace('./conta.html?aba=cadastro&redirect=carrinho');
    return;
  }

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

  // Sincroniza campo de CEP apenas com os dados da conta logada atual
  const inputCep = document.getElementById('carrinho-input-cep');
  const boxFrete = document.getElementById('carrinho-box-frete');
  const textoEnd = document.getElementById('carrinho-endereco-encontrado');
  if (inputCep) {
    if (estadoCheckoutCarrinho.cep) {
      inputCep.value = estadoCheckoutCarrinho.cep;
      if (estadoCheckoutCarrinho.opcoesFrete.length > 0 && boxFrete && textoEnd) {
        boxFrete.classList.remove('hidden');
        textoEnd.textContent = `🚚 Entrega para: ${estadoCheckoutCarrinho.enderecoResumo} (CEP: ${estadoCheckoutCarrinho.cep})`;
        renderizarOpcoesFreteCarrinho();
      }
    } else {
      inputCep.value = '';
      if (boxFrete) boxFrete.classList.add('hidden');
    }
  }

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
    if (descontoCupom > 0 && estadoCheckoutCarrinho.cupomAtivo) {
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

function finalizarPedidoSeguranca() {
  if (!lerUsuarioLogado()) {
    window.location.href = estaEmSubpasta
      ? './conta.html?aba=cadastro&redirect=checkout'
      : './pages/conta.html?aba=cadastro&redirect=checkout';
    return;
  }

  const itens = lerCarrinhoStorage();
  if (itens.length === 0) return;

  const inputCep = document.getElementById('carrinho-input-cep');
  if (!estadoCheckoutCarrinho.cep && inputCep && inputCep.value.replace(/\D/g, '').length === 8) {
    estadoCheckoutCarrinho.cep = inputCep.value.trim();
  }

  salvarEstadoCheckoutStorage();
  window.location.href = estaEmSubpasta
    ? './checkout.html?etapa=identificacao'
    : './pages/checkout.html?etapa=identificacao';
}


// ============================================================================
// 11. DROPDOWN "MINHA CONTA" + LOGIN/CADASTRO COM REDIRECIONAMENTO DE COMPRA
// ============================================================================
function salvarUsuarioLogado(dadosUsuario) {
  if (dadosUsuario && dadosUsuario.email) {
    // Antes de ativar a conta, transfere eventuais peças adicionadas como visitante
    migrarCarrinhoVisitanteParaConta(dadosUsuario.email);
    localStorage.setItem(CHAVE_STORAGE_USUARIO, JSON.stringify(dadosUsuario));
  } else {
    localStorage.removeItem(CHAVE_STORAGE_USUARIO);
    localStorage.removeItem(obterChaveCarrinhoPorEscopo('guest'));
  }

  recarregarEstadoSessaoMemoria();
  atualizarDropdownContaNavbar();
  atualizarInterfaceCarrinho();
  renderizarPaginaConta();
}

function configurarDropdownContaGlobal() {
  const linkConta = document.querySelector('a[title="Minha Conta"]');
  if (!linkConta || linkConta.dataset.dropdownConfigurado) return;

  linkConta.dataset.dropdownConfigurado = 'true';

  const wrapper = document.createElement('div');
  wrapper.className = 'relative flex items-center';
  linkConta.parentNode.insertBefore(wrapper, linkConta);
  wrapper.appendChild(linkConta);

  linkConta.classList.add('flex', 'items-center', 'gap-1.5', 'rounded-lg', 'hover:bg-slate-100', 'px-2', 'py-1.5');
  const spanTexto = document.createElement('span');
  spanTexto.id = 'navbar-texto-conta';
  spanTexto.dataset.navbarContaTexto = 'true';
  spanTexto.className = 'hidden md:inline text-xs font-bold text-zinc-700 max-w-[110px] truncate';
  linkConta.appendChild(spanTexto);

  const badgeOnline = document.createElement('span');
  badgeOnline.id = 'navbar-status-logado';
  badgeOnline.dataset.navbarStatusLogado = 'true';
  badgeOnline.className = 'hidden absolute top-1 left-6 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white';
  wrapper.appendChild(badgeOnline);

  const popover = document.createElement('div');
  popover.id = 'conta-dropdown-popover';
  popover.className = 'hidden absolute right-0 top-full mt-2.5 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-[65]';
  wrapper.appendChild(popover);

  linkConta.addEventListener('click', (evento) => {
    evento.preventDefault();
    evento.stopPropagation();
    popover.classList.toggle('hidden');
  });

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
  const usuario = lerUsuarioLogado();
  const rotaConta = estaEmSubpasta ? './conta.html' : './pages/conta.html';

  // Atualiza IMEDIATAMENTE todos os textos e indicadores da navbar na página
  const textosNavbar = document.querySelectorAll('[data-navbar-conta-texto], #navbar-texto-conta');
  const badgesOnline = document.querySelectorAll('[data-navbar-status-logado], #navbar-status-logado');

  if (!usuario) {
    textosNavbar.forEach(el => { el.textContent = 'Entrar'; });
    badgesOnline.forEach(el => { el.classList.add('hidden'); });
  } else {
    const primeiroNome = (usuario.nome || 'Cliente').trim().split(' ')[0];
    textosNavbar.forEach(el => { el.textContent = `Olá, ${primeiroNome}`; });
    badgesOnline.forEach(el => { el.classList.remove('hidden'); });
  }

  const popover = document.getElementById('conta-dropdown-popover');
  if (!popover) return;

  if (!usuario) {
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
          <span class="flex items-center gap-1.5"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user preview-icon"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> Minha Conta</span>
          <span class="text-zinc-400">›</span>
        </a>
        <a href="${rotaConta}#secao-meus-pedidos"
          class="flex items-center justify-between px-3 py-2 rounded-lg text-zinc-700 hover:bg-slate-100 hover:text-zinc-950 transition">
          <span class="flex items-center gap-1.5"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-package preview-icon"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/></svg> Meus Pedidos</span>
          <span class="text-zinc-400">›</span>
        </a>
      </nav>

      <div class="pt-2 border-t border-slate-100">
        <button type="button" onclick="encerrarSessaoCliente()"
          class="w-full text-left px-3 py-2 rounded-lg text-xs font-extrabold text-red-600 hover:bg-red-50 transition cursor-pointer flex items-center gap-1.5">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-square-arrow-right-exit preview-icon"><path d="M11 12h10"/><path d="m17 16 4-4-4-4"/><path d="M21 6.33V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1.33"/></svg> Sair
        </button>
      </div>
    </div>
  `;
}

function alternarAbaAuth(aba, limparFeedback = true) {
  const formLogin = document.getElementById('form-login');
  const formCadastro = document.getElementById('form-cadastro');
  const btnLogin = document.getElementById('tab-btn-login');
  const btnCadastro = document.getElementById('tab-btn-cadastro');
  const feedback = document.getElementById('auth-feedback');

  if (!formLogin || !formCadastro) return;
  if (limparFeedback && feedback) feedback.classList.add('hidden');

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

  // Preserva ?redirect=carrinho ou ?redirect=checkout ao alternar entre Login e Cadastro
  const params = new URLSearchParams(window.location.search);
  params.set('aba', aba);
  window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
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
  box.className = `mb-5 rounded-xl px-4 py-3 text-xs font-semibold border ${erro
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
    }`;
}

function redirecionarAposAutenticacao() {
  const destino = new URLSearchParams(window.location.search).get('redirect');
  if (destino === 'carrinho') {
    window.location.href = './carrinho.html';
    return true;
  }
  if (destino === 'checkout') {
    window.location.href = './checkout.html?etapa=identificacao';
    return true;
  }
  return false;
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

  const lista = lerJsonLocal(CHAVE_STORAGE_CONTAS_DEMO, []);
  const contaExistente = lista.find(
    c => c.email === email || (c.documento || '').replace(/\D/g, '') === digitosDoc
  );

  if (contaExistente) {
    alternarAbaAuth('login', false);
    const inputLogin = document.getElementById('login-email');
    if (inputLogin) inputLogin.value = contaExistente.email;
    exibirFeedbackAuth('Já existe uma conta com este e-mail ou CPF/CNPJ. Digite sua senha para entrar!', false);
    return;
  }

  const novoPerfil = {
    nome,
    documento,
    whatsapp,
    email,
    tipoPessoa: tipoPessoaCadastro
  };

  lista.push(novoPerfil);
  localStorage.setItem(CHAVE_STORAGE_CONTAS_DEMO, JSON.stringify(lista));

  salvarUsuarioLogado(novoPerfil);
  redirecionarAposAutenticacao();
}

function processarLoginHomologacao(evento) {
  evento.preventDefault();
  const identificador = document.getElementById('login-email').value.trim().toLowerCase();
  if (!identificador) return;

  const digitosId = identificador.replace(/\D/g, '');
  const lista = lerJsonLocal(CHAVE_STORAGE_CONTAS_DEMO, []);
  const contaEncontrada = lista.find(c => {
    const mesmoEmail = (c.email || '').toLowerCase() === identificador;
    const docLimpo = (c.documento || '').replace(/\D/g, '');
    const mesmoDoc = digitosId.length >= 11 && docLimpo === digitosId;
    return mesmoEmail || mesmoDoc;
  });

  if (!contaEncontrada) {
    alternarAbaAuth('cadastro', false);
    if (identificador.includes('@')) {
      const inputCadEmail = document.getElementById('cad-email');
      if (inputCadEmail) inputCadEmail.value = identificador;
    }
    exibirFeedbackAuth('Conta não encontrada para este acesso. Conclua seu cadastro abaixo para continuar!', true);
    return;
  }

  salvarUsuarioLogado(contaEncontrada);
  redirecionarAposAutenticacao();
}

function encerrarSessaoCliente() {
  const popover = document.getElementById('conta-dropdown-popover');
  if (popover) popover.classList.add('hidden');

  salvarUsuarioLogado(null);

  // Se o cliente deslogar estando dentro de uma rota protegida (carrinho ou checkout), envia para o login
  if (document.getElementById('pagina-carrinho-raiz') || document.getElementById('pagina-checkout-raiz')) {
    window.location.href = estaEmSubpasta ? './conta.html?aba=login' : './pages/conta.html?aba=login';
    return;
  }

  if (document.getElementById('pagina-conta-raiz')) {
    window.history.replaceState({}, '', window.location.pathname);
  }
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

  renderizarMeusPedidosConta();
}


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

  document.querySelectorAll('.painel-institucional').forEach(painel => {
    painel.classList.toggle('hidden', painel.id !== `aba-${chaveValida}`);
  });

  document.querySelectorAll('.btn-aba-inst').forEach(btn => {
    const ativo = btn.dataset.abaBtn === chaveValida;
    btn.className = ativo
      ? 'btn-aba-inst shrink-0 lg:w-full flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer bg-red-50 text-red-700'
      : 'btn-aba-inst shrink-0 lg:w-full flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 hover:bg-slate-100 transition cursor-pointer';
  });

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


// ============================================================================
// 13. FLUXO COMPLETO DE CHECKOUT (Isolado por Conta: Endereços, Frete e Pedidos)
// ============================================================================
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

function limparCamposDomCheckout() {
  const idsInputs = [
    'nfe-nome', 'nfe-sobrenome', 'nfe-cpf', 'nfe-telefone',
    'nfe-razao-social', 'nfe-cnpj', 'nfe-ie', 'nfe-responsavel-pj', 'nfe-telefone-pj',
    'nfe-email', 'end-cep', 'end-logradouro', 'end-numero', 'end-complemento',
    'end-bairro', 'end-cidade', 'end-uf', 'end-destinatario'
  ];
  idsInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (id === 'nfe-ie' || id === 'end-numero') el.disabled = false;
    }
  });
  const chkIe = document.getElementById('nfe-ie-isento');
  if (chkIe) chkIe.checked = false;
  const chkSn = document.getElementById('end-sem-numero');
  if (chkSn) chkSn.checked = false;
  const blocoFrete = document.getElementById('checkout-bloco-frete-opcoes');
  if (blocoFrete) blocoFrete.classList.add('hidden');
}

function iniciarPaginaCheckout() {
  const raiz = document.getElementById('pagina-checkout-raiz');
  if (!raiz) return;

  const usuarioLogado = lerUsuarioLogado();
  if (!usuarioLogado) {
    window.location.replace('./conta.html?aba=cadastro&redirect=checkout');
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const etapaUrl = params.get('etapa') || 'identificacao';
  const itens = lerCarrinhoStorage();

  if (itens.length === 0 && etapaUrl !== 'confirmacao') {
    window.location.href = './carrinho.html';
    return;
  }

  // Zera estado anterior e carrega estritamente o que pertence à conta logada atual
  estadoFluxoCheckout = criarEstadoFluxoCheckoutVazio();
  recarregarEstadoSessaoMemoria();
  limparCamposDomCheckout();

  document.getElementById('nfe-email').value = usuarioLogado.email || '';
  if (usuarioLogado.tipoPessoa === 'PJ') {
    alternarTipoPessoaCheckout('PJ');
    document.getElementById('nfe-razao-social').value = usuarioLogado.nome || '';
    document.getElementById('nfe-cnpj').value = usuarioLogado.documento !== '---' ? usuarioLogado.documento : '';
    document.getElementById('nfe-telefone-pj').value = usuarioLogado.whatsapp !== '---' ? usuarioLogado.whatsapp : '';
  } else {
    alternarTipoPessoaCheckout('PF');
    const partesNome = (usuarioLogado.nome || '').trim().split(' ');
    document.getElementById('nfe-nome').value = partesNome[0] || '';
    document.getElementById('nfe-sobrenome').value = partesNome.slice(1).join(' ');
    document.getElementById('nfe-cpf').value = usuarioLogado.documento !== '---' ? usuarioLogado.documento : '';
    document.getElementById('nfe-telefone').value = usuarioLogado.whatsapp !== '---' ? usuarioLogado.whatsapp : '';
    document.getElementById('end-destinatario').value = usuarioLogado.nome || '';
  }

  // Carrega APENAS os endereços salvos desta conta específica
  estadoFluxoCheckout.enderecosSalvos = lerJsonLocal(obterChaveEnderecosUsuarioAtual(), []);

  if (estadoFluxoCheckout.enderecosSalvos.length > 0) {
    const cepCarrinhoLimpo = (estadoCheckoutCarrinho.cep || '').replace(/\D/g, '');
    const enderecoMesmoCep = estadoFluxoCheckout.enderecosSalvos.find(
      e => e.cep.replace(/\D/g, '') === cepCarrinhoLimpo
    );
    const escolhido = enderecoMesmoCep || estadoFluxoCheckout.enderecosSalvos[0];
    estadoFluxoCheckout.idEnderecoSelecionado = escolhido.id;
    renderizarEnderecosSalvosCheckout();
    recalcularFretePorCepCheckout(escolhido.cep);
  } else {
    renderizarEnderecosSalvosCheckout();
    if (estadoCheckoutCarrinho.cep) {
      document.getElementById('end-cep').value = estadoCheckoutCarrinho.cep;
      aoDigitarCepIdentificacao(estadoCheckoutCarrinho.cep, true);
    }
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
    { id: 'pac', nome: ' Econômico (PAC - Correios)', prazo: prazoPac, valor: valorPac }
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
      <label class="flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition ${ativo ? 'border-red-600 bg-red-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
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
  localStorage.setItem(obterChaveEnderecosUsuarioAtual(), JSON.stringify(estadoFluxoCheckout.enderecosSalvos));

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
        class="p-4 rounded-xl border-2 cursor-pointer transition flex items-start justify-between gap-3 ${selecionado ? 'border-red-600 bg-red-50/30' : 'border-slate-200 hover:border-slate-300 bg-white'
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
  localStorage.setItem(obterChaveEnderecosUsuarioAtual(), JSON.stringify(estadoFluxoCheckout.enderecosSalvos));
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

  const novoPedido = {
    numeroPedido: codigoPedido,
    criadoEm: new Date().toISOString(),
    dataFormatada: new Date().toLocaleDateString('pt-BR'),
    contaEmail: lerUsuarioLogado()?.email || estadoFluxoCheckout.dadosFiscais.email,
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

  const chavePedidosConta = obterChavePedidosUsuarioAtual();
  const listaPedidos = lerJsonLocal(chavePedidosConta, []);
  listaPedidos.unshift(novoPedido);
  localStorage.setItem(chavePedidosConta, JSON.stringify(listaPedidos));

  // Esvazia apenas o carrinho e o frete temporário da compra atual (mantém o endereço salvo na conta)
  salvarCarrinhoStorage([]);
  localStorage.removeItem(obterChaveEstadoCheckoutAtual());
  estadoCheckoutCarrinho = criarEstadoCheckoutVazio();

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
    const chaveCopiaCola = `00020126580014BR.GOV.BCB.PIX0136shoppingpecas-pedido-${pedido.numeroPedido.toLowerCase()}5204000053039865802BR5925SHOPPING PECAS COMERC6009SAO PAULO62070503***6304ABCD`;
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

// ============================================================================
// 14. ACOMPANHAMENTO DE PEDIDOS (6 ETAPAS DE ENTREGA EM conta.html)
// ============================================================================
let filtroAtivoMeusPedidos = 'todos';
let pedidosExpandidosConta = new Set();

const DEFINICAO_6_ETAPAS_PADRAO = [
  { slug: 'pagamento_confirmado', titulo: 'Pagamento Confirmado', curto: 'Pagamento' },
  { slug: 'nfe_gerada', titulo: 'Nota Fiscal Gerada', curto: 'NF-e Gerada' },
  { slug: 'pecas_separadas', titulo: 'Peças Separadas', curto: 'Separação' },
  { slug: 'transportadora', titulo: 'Entregue à Transportadora', curto: 'Transportadora' },
  { slug: 'saiu_entrega', titulo: 'Saiu para Entrega', curto: 'Saiu p/ Entrega' },
  { slug: 'entregue', titulo: 'Entregue', curto: 'Entregue' }
];

function normalizarEtapasPedido(pedido) {
  const existentes = Array.isArray(pedido.etapasRastreio) ? pedido.etapasRastreio : [];
  return DEFINICAO_6_ETAPAS_PADRAO.map((padrao, idx) => {
    const salva = existentes.find(e => e.slug === padrao.slug) || existentes[idx];
    return {
      slug: padrao.slug,
      titulo: padrao.titulo,
      curto: padrao.curto,
      concluido: salva ? Boolean(salva.concluido) : idx === 0,
      data: salva?.data || (idx === 0 ? pedido.dataFormatada : null)
    };
  });
}

function obterResumoStatusAtual(etapas) {
  const totalConcluidas = etapas.filter(e => e.concluido).length;
  if (totalConcluidas >= etapas.length) {
    return {
      rotulo: '✓ Entregue',
      classeBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      percentualBarra: 100,
      indiceEmAndamento: -1
    };
  }

  const ultimaConcluida = etapas[Math.max(0, totalConcluidas - 1)];
  return {
    rotulo: `● ${ultimaConcluida.titulo}`,
    classeBadge: 'bg-amber-50 text-amber-800 border-amber-200',
    percentualBarra: Math.round((totalConcluidas / etapas.length) * 100),
    indiceEmAndamento: totalConcluidas // próxima etapa que está sendo processada agora
  };
}

function filtrarStatusMeusPedidos(novoFiltro) {
  filtroAtivoMeusPedidos = novoFiltro;

  document.querySelectorAll('.btn-filtro-pedido').forEach(btn => {
    const ativo = btn.dataset.filtroPed === novoFiltro;
    btn.className = ativo
      ? 'btn-filtro-pedido px-3 py-1.5 rounded-lg text-xs font-extrabold bg-zinc-900 text-white transition cursor-pointer'
      : 'btn-filtro-pedido px-3 py-1.5 rounded-lg text-xs font-bold text-zinc-600 hover:text-zinc-900 transition cursor-pointer';
  });

  renderizarMeusPedidosConta();
}

function alternarAcordeaoPedido(numeroPedido) {
  if (pedidosExpandidosConta.has(numeroPedido)) {
    pedidosExpandidosConta.delete(numeroPedido);
  } else {
    pedidosExpandidosConta.add(numeroPedido);
  }
  renderizarMeusPedidosConta();
}

function renderizarMeusPedidosConta() {
  const containerLista = document.getElementById('lista-meus-pedidos');
  const blocoVazio = document.getElementById('pedidos-estado-vazio');
  const tituloVazio = document.getElementById('pedidos-vazio-titulo');
  const badgeMenu = document.getElementById('menu-contador-pedidos');

  if (!containerLista || !blocoVazio) return;

  const usuario = lerUsuarioLogado();
  if (!usuario) {
    containerLista.innerHTML = '';
    return;
  }

  const todosPedidos = lerJsonLocal(obterChavePedidosUsuarioAtual(), []);
  if (badgeMenu) badgeMenu.textContent = todosPedidos.length;

  // Abre automaticamente o pedido mais recente na primeira visita
  if (todosPedidos.length > 0 && pedidosExpandidosConta.size === 0 && ! containerLista.dataset.jaIniciado) {
    pedidosExpandidosConta.add(todosPedidos[0].numeroPedido);
    containerLista.dataset.jaIniciado = 'true';
  }

  const pedidosFiltrados = todosPedidos.filter(ped => {
    const etapas = normalizarEtapasPedido(ped);
    const entregue = etapas.every(e => e.concluido);
    if (filtroAtivoMeusPedidos === 'andamento') return !entregue;
    if (filtroAtivoMeusPedidos === 'entregues') return entregue;
    return true;
  });

  if (pedidosFiltrados.length === 0) {
    containerLista.innerHTML = '';
    blocoVazio.classList.remove('hidden');
    if (tituloVazio) {
      tituloVazio.textContent = todosPedidos.length === 0
        ? 'Você ainda não possui pedidos realizados.'
        : 'Nenhum pedido encontrado neste filtro.';
    }
    return;
  }

  blocoVazio.classList.add('hidden');

  containerLista.innerHTML = pedidosFiltrados.map(pedido => {
    const etapas = normalizarEtapasPedido(pedido);
    const infoStatus = obterResumoStatusAtual(etapas);
    const expandido = pedidosExpandidosConta.has(pedido.numeroPedido);
    const end = pedido.entrega?.endereco || {};
    const frete = pedido.entrega?.frete || {};
    const qtdPecas = (pedido.itens || []).reduce((acc, i) => acc + (Number(i.quantidade) || 1), 0);

    const nfeLiberada = etapas[1]?.concluido;
    const chaveNfe = pedido.chaveNfe || '3526 1265 5733 8500 0121 5500 1000 0048 2910 0091 8472';

    const rastreioLiberado = etapas[3]?.concluido;
    const codRastreio = pedido.codigoRastreio || `SP${pedido.numeroPedido.replace(/\D/g, '').slice(-6)}891BR`;

    const msgSuporte = encodeURIComponent(
      `Olá! Gostaria de atendimento sobre o meu pedido #${pedido.numeroPedido} (${usuario.email}).`
    );

    const htmlStepper6Etapas = etapas.map((etapa, idx) => {
      const emExecucao = idx === infoStatus.indiceEmAndamento;
      let corBola = 'bg-slate-200 text-zinc-500 border-slate-300';
      let corCard = 'bg-white border-slate-200 text-zinc-400';
      let icone = idx + 1;
      let legendaData = 'Aguardando';

      if (etapa.concluido) {
        corBola = 'bg-emerald-600 text-white border-emerald-600';
        corCard = 'bg-emerald-50/60 border-emerald-200 text-zinc-900';
        icone = '✓';
        legendaData = etapa.data || 'Concluído';
      } else if (emExecucao) {
        corBola = 'bg-red-600 text-white border-red-600 ring-4 ring-red-100';
        corCard = 'bg-red-50/50 border-red-300 text-zinc-900';
        legendaData = 'Em processamento';
      }

      return `
        <div class="rounded-xl border p-3 flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 transition ${corCard}">
          <span class="w-7 h-7 rounded-full border text-xs font-black flex items-center justify-center shrink-0 ${corBola}">
            ${icone}
          </span>
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-extrabold leading-tight">${etapa.curto}</p>
            <p class="text-[10px] opacity-80 truncate mt-0.5">${legendaData}</p>
          </div>
        </div>
      `;
    }).join('');

    const htmlItens = (pedido.itens || []).map(item => `
      <div class="py-2.5 flex items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-3 min-w-0">
          <img src="${resolverCaminho(item.imagem)}" alt="${item.titulo}"
            class="w-12 h-12 rounded-lg border border-slate-200 bg-white object-contain p-1 shrink-0" />
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase text-zinc-400 block">${item.marca || 'Shopping Peças'} • SKU: ${item.sku}</span>
            <a href="./produtos.html?sku=${item.sku}" class="font-bold text-zinc-900 hover:text-red-600 truncate block transition">
              ${item.quantidade}x ${item.titulo}
            </a>
          </div>
        </div>
        <div class="text-right shrink-0">
          <strong class="text-zinc-900 block">${formatarMoedaBRL((Number(item.precoNumerico) || 0) * (Number(item.quantidade) || 1))}</strong>
          <a href="./produtos.html?sku=${item.sku}" class="text-[11px] font-bold text-red-600 hover:underline">Comprar novamente</a>
        </div>
      </div>
    `).join('');

    const todasConcluidas = infoStatus.indiceEmAndamento === -1;

    return `
      <article class="rounded-2xl border ${expandido ? 'border-zinc-300 shadow-sm' : 'border-slate-200'} bg-white overflow-hidden transition">

        <!-- Cabeçalho Clicável do Pedido -->
        <div onclick="alternarAcordeaoPedido('${pedido.numeroPedido}')"
          class="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/80 transition">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-black text-sm text-zinc-900">Pedido #${pedido.numeroPedido}</span>
              <span class="text-xs text-zinc-400">•</span>
              <span class="text-xs font-medium text-zinc-500">Realizado em ${pedido.dataFormatada || '---'}</span>
            </div>
            <p class="text-xs text-zinc-600">
              ${qtdPecas} ${qtdPecas === 1 ? 'item' : 'itens'} • <strong>${formatarMoedaBRL(pedido.pagamento?.valorTotal || 0)}</strong> (${pedido.pagamento?.descricao || 'PIX'})
            </p>
          </div>

          <div class="flex items-center gap-3">
            <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${infoStatus.classeBadge}">
              ${infoStatus.rotulo}
            </span>
            <span class="text-xs font-extrabold text-red-600 select-none">
              ${expandido ? 'Ocultar ▲' : 'Rastrear ▼'}
            </span>
          </div>
        </div>

        <!-- Corpo Expansível com as 6 Etapas -->
        <div class="${expandido ? '' : 'hidden'} border-t border-slate-200 bg-slate-50/50 p-4 sm:p-6 space-y-5">

          <!-- Barra contínua + 6 Cards de Etapa -->
          <div class="space-y-3">
            <div class="flex items-center justify-between text-xs">
              <span class="font-extrabold uppercase tracking-wider text-zinc-700">Progresso da Entrega</span>
              <span class="font-extrabold text-emerald-700">${infoStatus.percentualBarra}% concluído</span>
            </div>

            <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div class="h-full bg-emerald-600 transition-all duration-500 rounded-full" style="width: ${infoStatus.percentualBarra}%"></div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-2.5 pt-1">
              ${htmlStepper6Etapas}
            </div>
          </div>

          <!-- Painel Fiscal (NF-e) e Logístico (Código de Rastreio + Endereço) -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-square-text preview-icon"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 8h8"/><path d="M7 12h10"/><path d="M7 16h6"/></svg> Nota Fiscal Eletrônica (NF-e)</span>
              ${nfeLiberada ? `
                <p class="font-bold text-emerald-700">✓ NF-e Emitida — Shopping Peças Comercial LTDA</p>
                <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  <span class="font-mono text-[11px] text-zinc-600 truncate">${chaveNfe}</span>
                  <button type="button" onclick="copiarTextoRastreio('${chaveNfe}', this)"
                    class="text-[11px] font-extrabold text-red-600 hover:underline shrink-0 cursor-pointer">Copiar Chave</button>
                </div>
              ` : `
                <p class="font-semibold text-zinc-600">Aguardando emissão fiscal na etapa 2.</p>
                <p class="text-[11px] text-zinc-400">Faturamento para Doc: ${pedido.cliente?.documento || usuario.documento}</p>
              `}
            </div>

            <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-truck preview-icon"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> Rastreio e Destino</span>
              ${rastreioLiberado ? `
                <div class="flex items-center justify-between gap-2">
                  <p class="font-bold text-zinc-900">Cód. Rastreio: <span class="font-mono text-red-600">${codRastreio}</span></p>
                  <button type="button" onclick="copiarTextoRastreio('${codRastreio}', this)"
                    class="text-[11px] font-extrabold text-zinc-800 hover:text-red-600 underline cursor-pointer">Copiar</button>
                </div>
              ` : `
                <p class="font-semibold text-zinc-600">${frete.nome || 'Transportadora / Correios'} (${frete.prazo || 'Prazo conforme CEP'})</p>
              `}
              <p class="text-[11px] text-zinc-500 truncate">
                ${end.logradouro || ''}, ${end.numero || ''} — ${end.bairro || ''}, ${end.cidade || ''}/${end.uf || ''} (CEP ${end.cep || ''})
              </p>
            </div>
          </div>

          <!-- Lista das Peças do Pedido -->
          <div class="bg-white border border-slate-200 rounded-xl p-4">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 pb-2 border-b border-slate-100">
              Itens do Pedido
            </p>
            <div class="divide-y divide-slate-100">
              ${htmlItens}
            </div>
          </div>

          <!-- Barra de Ações do Cliente + Simulador de Homologação (Pré-API) -->
          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div class="flex flex-wrap items-center gap-2.5">
              <a href="https://wa.me/5511941209722?text=${msgSuporte}" target="_blank"
                class="bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs px-4 py-2 rounded-xl transition flex items-center gap-1.5">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-circle-question-mark preview-icon"><circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/></svg> Ajuda com este Pedido
              </a>
              <a href="./institucional.html?aba=trocas"
                class="bg-white hover:bg-slate-100 text-zinc-700 border border-slate-300 font-bold text-xs px-4 py-2 rounded-xl transition">
                Trocas e Garantia
              </a>
            </div>

            <!-- Controle de Homologação para testar o avanço das 6 etapas ao vivo -->
            <div class="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
              <span class="text-[10px] font-extrabold uppercase text-amber-900">Teste Homologação:</span>
              ${!todasConcluidas ? `
                <button type="button" onclick="simularAvancoEtapaPedido('${pedido.numeroPedido}')"
                  class="bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold px-2.5 py-1 rounded-lg transition cursor-pointer">
                  Avançar Etapa →
                </button>
              ` : `
                <span class="text-[11px] font-bold text-emerald-700">Fluxo Completo!</span>
              `}
              <button type="button" onclick="resetarEtapasPedido('${pedido.numeroPedido}')"
                class="text-[11px] font-bold text-zinc-600 hover:text-red-600 underline cursor-pointer">
                Resetar
              </button>
            </div>
          </div>

        </div>
      </article>
    `;
  }).join('');
}

function simularAvancoEtapaPedido(numeroPedido) {
  const chave = obterChavePedidosUsuarioAtual();
  const lista = lerJsonLocal(chave, []);
  const pedido = lista.find(p => p.numeroPedido === numeroPedido);
  if (!pedido) return;

  pedido.etapasRastreio = normalizarEtapasPedido(pedido);
  const proxima = pedido.etapasRastreio.find(e => !e.concluido);
  if (!proxima) return;

  const agora = new Date().toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  proxima.concluido = true;
  proxima.data = agora;
  pedido.statusAtual = proxima.slug;

  if (proxima.slug === 'nfe_gerada' && !pedido.chaveNfe) {
    pedido.chaveNfe = '3526 1265 5733 8500 0121 5500 1000 0048 2910 0091 8472';
  }
  if (proxima.slug === 'transportadora' && !pedido.codigoRastreio) {
    pedido.codigoRastreio = `SP${Math.floor(100000000 + Math.random() * 899999999)}BR`;
  }

  localStorage.setItem(chave, JSON.stringify(lista));
  pedidosExpandidosConta.add(numeroPedido);
  renderizarMeusPedidosConta();
}

function resetarEtapasPedido(numeroPedido) {
  const chave = obterChavePedidosUsuarioAtual();
  const lista = lerJsonLocal(chave, []);
  const pedido = lista.find(p => p.numeroPedido === numeroPedido);
  if (!pedido) return;

  pedido.statusAtual = 'pagamento_confirmado';
  pedido.etapasRastreio = DEFINICAO_6_ETAPAS_PADRAO.map((etapa, idx) => ({
    slug: etapa.slug,
    titulo: etapa.titulo,
    concluido: idx === 0,
    data: idx === 0 ? pedido.dataFormatada : null
  }));

  localStorage.setItem(chave, JSON.stringify(lista));
  pedidosExpandidosConta.add(numeroPedido);
  renderizarMeusPedidosConta();
}

function copiarTextoRastreio(texto, botao) {
  navigator.clipboard.writeText(texto);
  const original = botao.textContent;
  botao.textContent = '✓ Copiado!';
  setTimeout(() => { botao.textContent = original; }, 1600);
}

// ============================================================================
// 15. INICIALIZAÇÃO GERAL (Sempre no final do arquivo após todos os blocos)
// ============================================================================
function sincronizarEstadoGlobalPortal() {
  recarregarEstadoSessaoMemoria();
  atualizarDropdownContaNavbar();
  atualizarInterfaceCarrinho();
  renderizarPaginaConta();
}

window.addEventListener('pageshow', sincronizarEstadoGlobalPortal);
window.addEventListener('storage', sincronizarEstadoGlobalPortal);

recarregarEstadoSessaoMemoria();
configurarDropdownContaGlobal();
criarGavetaCarrinhoGlobal();
atualizarInterfaceCarrinho();
renderizarPaginaConta();
iniciarPaginaInstitucional();
iniciarPaginaCheckout();

// ============================================================================
// 16. BANNER LGPD MINIMALISTA + WHATSAPP FLUTUANTE INTELIGENTE (ANTI-POLUIÇÃO)
// ============================================================================
const CHAVE_STORAGE_LGPD = 'shopping_pecas_lgpd_aceito';

function iniciarBannerLgpdMinimalista() {
  // Se o cliente já aceitou uma vez, não cria nenhum elemento na tela
  if (localStorage.getItem(CHAVE_STORAGE_LGPD) === 'sim') return false;
  if (document.getElementById('banner-lgpd-portal')) return true;

  const rotaPrivacidade = estaEmSubpasta
    ? './institucional.html?aba=privacidade'
    : './pages/institucional.html?aba=privacidade';

  const banner = document.createElement('aside');
  banner.id = 'banner-lgpd-portal';
  banner.setAttribute('aria-label', 'Aviso de Cookies e Privacidade');
  banner.className =
    'fixed bg-zinc-950 text-zinc-300 border border-zinc-800 rounded-2xl shadow-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs';

  // Posicionamento blindado (z-index 45 fica abaixo da gaveta do carrinho e menus z-60/70)
  banner.style.left = '16px';
  banner.style.right = '';
  banner.style.bottom = '16px';
  banner.style.maxWidth = '680px';
  banner.style.margin = '0 auto';
  banner.style.zIndex = '45';

  banner.innerHTML = `
    <p class="leading-relaxed">
      Usamos cookies essenciais e armazenamento local para manter seu carrinho, sessão e segurança em conformidade com a
      <a href="${rotaPrivacidade}" class="text-white font-bold underline hover:text-red-400 transition">
        Política de Privacidade e LGPD
      </a>.
    </p>
    <button type="button" onclick="aceitarCookiesLgpdPortal()"
      class="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer shrink-0">
      Entendi e Aceitar
    </button>
  `;

  document.body.appendChild(banner);
  return true;
}

function aceitarCookiesLgpdPortal() {
  localStorage.setItem(CHAVE_STORAGE_LGPD, 'sim');

  const banner = document.getElementById('banner-lgpd-portal');
  if (banner) banner.remove();

  // Desce suavemente o botão de WhatsApp para o canto padrão após fechar o aviso
  const btnWhats = document.getElementById('whatsapp-flutuante-portal');
  if (btnWhats) btnWhats.style.bottom = '20px';
}

function abrirAtendimentoContextualWhatsApp() {
  let textoMensagem = 'Olá! Estou navegando no site da Shopping Peças e gostaria de atendimento.';

  const tituloProduto = document.getElementById('produto-titulo')?.textContent?.trim();
  const boxIndisponivel = document.getElementById('box-produto-indisponivel');

  if (tituloProduto && tituloProduto !== 'Carregando produto...' && (!boxIndisponivel || boxIndisponivel.classList.contains('hidden'))) {
    const skuUrl = new URLSearchParams(window.location.search).get('sku');
    const codLimpo = skuUrl ? ` (Cód. ${String(skuUrl).replace(/APK[-\s]*/gi, '').trim()})` : '';
    textoMensagem = `Olá! Estou vendo o item "${tituloProduto}"${codLimpo} no site Shopping Peças e tenho uma dúvida técnica.`;
  } else if (document.getElementById('grid-catalogo')) {
    const tituloCat = document.getElementById('catalogo-titulo')?.textContent?.trim() || 'Catálogo';
    textoMensagem = `Olá! Estou consultando "${tituloCat}" no site da Shopping Peças e preciso de ajuda com uma peça.`;
  }

  window.open(`https://wa.me/5511941209722?text=${encodeURIComponent(textoMensagem)}`, '_blank', 'noopener,noreferrer');
}

function iniciarWhatsAppFlutuanteDiscreto(lgpdVisivelAgora) {
  // Regra Anti-Poluição: Nunca exibe no Carrinho nem no Checkout para não distrair o fechamento
  const emFunilDePagamento =
    Boolean(document.getElementById('pagina-carrinho-raiz')) ||
    Boolean(document.getElementById('pagina-checkout-raiz'));

  if (emFunilDePagamento || document.getElementById('whatsapp-flutuante-portal')) return;

  const botao = document.createElement('button');
  botao.id = 'whatsapp-flutuante-portal';
  botao.type = 'button';
  botao.title = 'Dúvida na aplicação ou Cotação B2B? Fale no WhatsApp';
  botao.setAttribute('aria-label', 'Atendimento técnico via WhatsApp');
  botao.onclick = abrirAtendimentoContextualWhatsApp;

  botao.className =
    'group fixed bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-lg flex items-center justify-center gap-2 transition cursor-pointer';

  // z-index 40: fica sempre atrás da gaveta do carrinho, menu mobile e autocomplete
  botao.style.right = '2rem';
  botao.style.bottom = lgpdVisivelAgora ? '65px' : '20px';
  botao.style.height = '3rem';
  botao.style.padding = '1rem 1.5rem';
  botao.style.zIndex = '40';
  botao.style.transition = 'bottom 0.25s ease, background-color 0.2s ease, transform 0.2s ease';

  botao.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 shrink-0">
      <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
    <span class="hidden md:inline text-xs font-extrabold tracking-wide pr-0.5">
      Dúvida Técnica?
    </span>
  `;

  document.body.appendChild(botao);
}

// Inicializa os dois recursos leves sem bloquear a renderização da vitrine
const bannerLgpdAtivo = iniciarBannerLgpdMinimalista();
iniciarWhatsAppFlutuanteDiscreto(bannerLgpdAtivo);

// ============================================================================
// 17. MENU MOBILE MINIMALISTA (+ / -) NO RODAPÉ
// ============================================================================
// Se quiser aplicar o mesmo estilo também na coluna de categorias do rodapé,
// basta incluir 'categorias' ou 'departamentos' nesta lista:
const COLUNAS_ACORDEAO_FOOTER = ['institucional'];

function injetarEstiloAcordeaoFooter() {
  if (document.getElementById('estilo-acordeao-footer')) return;

  const style = document.createElement('style');
  style.id = 'estilo-acordeao-footer';
  style.textContent = `
    @media (max-width: 767px) {
      .footer-acordeao-bloco {
        border-top: 1px solid rgba(255, 255, 255, 0.12);
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      }
      .footer-acordeao-bloco + .footer-acordeao-bloco {
        border-top: 0;
      }
      .footer-acordeao-gatilho {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 18px 0;
        margin-bottom: 0 !important;
        color: #ef4444 !important; /* Cor de destaque Shopping Peças (troque por #ffffff se preferir branco) */
        font-size: 0.95rem;
        font-weight: 700;
        cursor: pointer;
        user-select: none;
      }
      .footer-acordeao-corpo {
        display: grid;
        grid-template-rows: 0fr;
        opacity: 0;
        transition: grid-template-rows 0.26s ease, opacity 0.2s ease;
      }
      .footer-acordeao-corpo.aberto {
        grid-template-rows: 1fr;
        opacity: 1;
      }
      .footer-acordeao-interno {
        overflow: hidden;
      }
      .footer-acordeao-interno ul {
        padding: 4px 0 18px 0;
      }
      .footer-acordeao-interno li + li {
        margin-top: 0 !important;
      }
      .footer-acordeao-interno a {
        display: block;
        padding: 9px 0;
        font-size: 0.875rem;
        color: #e4e4e7;
      }
      .footer-icone-vertical {
        transform-origin: center;
        transition: transform 0.22s ease, opacity 0.2s ease;
      }
      .footer-acordeao-gatilho[aria-expanded="true"] .footer-icone-vertical {
        transform: scaleY(0);
        opacity: 0;
      }
    }
    @media (min-width: 768px) {
      .footer-acordeao-icone {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function iniciarAcordeaoInstitucionalFooter() {
  const titulosFooter = [...document.querySelectorAll('footer h4')];
  const alvos = titulosFooter.filter(h4 =>
    COLUNAS_ACORDEAO_FOOTER.includes(h4.textContent.trim().toLowerCase())
  );

  if (alvos.length === 0) return;
  injetarEstiloAcordeaoFooter();

  alvos.forEach(titulo => {
    const colunaPai = titulo.parentElement;
    const listaLinks = colunaPai?.querySelector('ul');
    if (!colunaPai || !listaLinks || titulo.dataset.acordeaoAtivo) return;

    titulo.dataset.acordeaoAtivo = 'true';
    colunaPai.classList.add('footer-acordeao-bloco');

    const wrapperCorpo = document.createElement('div');
    wrapperCorpo.className = 'footer-acordeao-corpo';

    const wrapperInterno = document.createElement('div');
    wrapperInterno.className = 'footer-acordeao-interno';

    listaLinks.parentNode.insertBefore(wrapperCorpo, listaLinks);
    wrapperInterno.appendChild(listaLinks);
    wrapperCorpo.appendChild(wrapperInterno);

    const textoOriginal = titulo.textContent.trim();
    titulo.classList.add('footer-acordeao-gatilho');
    titulo.setAttribute('role', 'button');
    titulo.setAttribute('tabindex', '0');
    titulo.setAttribute('aria-expanded', 'false');

    // Ícone fino "+" que recolhe o traço vertical para virar "−" ao abrir
    titulo.innerHTML = `
      <span>${textoOriginal}</span>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
        class="footer-acordeao-icone w-4 h-4 text-zinc-300 shrink-0">
        <line x1="5" y1="12" x2="19" y2="12" />
        <line class="footer-icone-vertical" x1="12" y1="5" x2="12" y2="19" />
      </svg>
    `;

    const alternarMenu = () => {
      if (window.innerWidth >= 768) return;
      const vaiAbrir = !wrapperCorpo.classList.contains('aberto');
      wrapperCorpo.classList.toggle('aberto', vaiAbrir);
      titulo.setAttribute('aria-expanded', String(vaiAbrir));
    };

    titulo.addEventListener('click', alternarMenu);
    titulo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        alternarMenu();
      }
    });
  });
}

iniciarAcordeaoInstitucionalFooter();