const API_URL = window.getApiUrl();
const catalogGrid = document.getElementById('catalog-page-grid');
const catalogStoreName = document.getElementById('catalog-store-name');
const catalogStoreLogo = document.getElementById('catalog-store-logo');
const categoryList = document.getElementById('catalog-category-list');
const categorySelect = document.getElementById('catalog-category-select');
const resultsTitle = document.getElementById('catalog-results-title');
const resultsCount = document.getElementById('catalog-results-count');

const CATEGORY_CONFIG = {
  shoes: { label: 'Calzado', icon: '◈' }, shirts: { label: 'Playeras', icon: '◐' }, pants: { label: 'Pantalones', icon: '◇' }, tech: { label: 'Tecnología', icon: '⌁' }, fashion: { label: 'Moda y accesorios', icon: '✦' }, electronics: { label: 'Electrónica', icon: '◉' }, computers: { label: 'Computación', icon: '▣' }, phones: { label: 'Celulares y tablets', icon: '▤' }, audio: { label: 'Audio', icon: '◌' }, home: { label: 'Hogar', icon: '⌂' }, furniture: { label: 'Muebles', icon: '▤' }, appliances: { label: 'Electrodomésticos', icon: '◫' }, beauty: { label: 'Belleza y cuidado personal', icon: '✿' }, health: { label: 'Salud', icon: '✚' }, sports: { label: 'Deportes y fitness', icon: '◒' }, toys: { label: 'Juguetes y juegos', icon: '★' }, baby: { label: 'Bebés y niños', icon: '♡' }, automotive: { label: 'Automóviles y motocicletas', icon: '◉' }, tools: { label: 'Herramientas', icon: '⌘' }, pets: { label: 'Mascotas', icon: '♧' }, groceries: { label: 'Alimentos y bebidas', icon: '◒' }, books: { label: 'Libros y papelería', icon: '▤' }, office: { label: 'Oficina', icon: '▥' }, jewelry: { label: 'Joyería y relojes', icon: '✧' }, garden: { label: 'Jardín', icon: '❋' }, travel: { label: 'Viajes', icon: '⌁' }, services: { label: 'Servicios', icon: '◎' }, other: { label: 'Otros', icon: '•' }
};

let products = [];
let activeCategory = new URLSearchParams(window.location.search).get('category') || '';

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
function resolveMediaUrl(url) { return !url ? '' : /^https?:\/\//i.test(url) ? url : `${API_URL.replace('/api', '')}/${String(url).replace(/^\/+/, '')}`; }
function categoryOf(product) { const category = String(product.category || 'shoes').toLowerCase(); return CATEGORY_CONFIG[category] ? category : 'other'; }
function availableCategories() { return Object.keys(CATEGORY_CONFIG).filter((category) => products.some((product) => categoryOf(product) === category)); }

function renderCategoryControls() {
  const categories = availableCategories();
  if (activeCategory && !categories.includes(activeCategory)) activeCategory = '';
  const options = [{ value: '', label: 'Todas las categorías', icon: '✦', count: products.length }, ...categories.map((value) => ({ value, ...CATEGORY_CONFIG[value], count: products.filter((product) => categoryOf(product) === value).length }))];
  categoryList.innerHTML = options.map((option) => `<button class="catalog-category-button${option.value === activeCategory ? ' is-active' : ''}" type="button" data-category="${option.value}" aria-pressed="${String(option.value === activeCategory)}"><span class="catalog-category-icon" aria-hidden="true">${option.icon}</span><span>${escapeHtml(option.label)}</span><small>${option.count}</small></button>`).join('');
  categorySelect.innerHTML = options.map((option) => `<option value="${option.value}">${escapeHtml(option.label)} (${option.count})</option>`).join('');
  categorySelect.value = activeCategory;
}

function renderProducts() {
  const filteredProducts = activeCategory ? products.filter((product) => categoryOf(product) === activeCategory) : products;
  const activeLabel = activeCategory ? CATEGORY_CONFIG[activeCategory].label : 'Todos los productos';
  resultsTitle.textContent = activeLabel;
  resultsCount.textContent = `${filteredProducts.length} producto${filteredProducts.length === 1 ? '' : 's'}`;
  catalogGrid.innerHTML = filteredProducts.length ? filteredProducts.map((product) => {
    const image = product.images?.[0]?.image_url || product.image_1_url || '';
    return `<a class="catalog-page-card" href="index.html?product=${encodeURIComponent(product.slug)}"><span class="catalog-page-card-media">${image ? `<img src="${escapeHtml(resolveMediaUrl(image))}" alt="${escapeHtml(product.name)}">` : '<span>Sin imagen</span>'}</span><span class="catalog-page-card-body"><strong>${escapeHtml(product.name)}</strong><span>Ver producto</span></span></a>`;
  }).join('') : '<p class="page-empty">No hay productos en esta categoría.</p>';
}

function setCategory(category) {
  activeCategory = CATEGORY_CONFIG[category] ? category : '';
  const url = new URL(window.location.href);
  if (activeCategory) url.searchParams.set('category', activeCategory); else url.searchParams.delete('category');
  history.replaceState(null, '', url);
  renderCategoryControls();
  renderProducts();
}

categoryList.addEventListener('click', (event) => { const button = event.target.closest('[data-category]'); if (button) setCategory(button.dataset.category); });
categorySelect.addEventListener('change', () => setCategory(categorySelect.value));

async function loadCatalog() {
  try {
    const [productsResponse, settingsResponse] = await Promise.all([fetch(`${API_URL}/products`, { cache: 'no-store' }), fetch(`${API_URL}/settings/store`, { cache: 'no-store' })]);
    products = await productsResponse.json();
    const settings = await settingsResponse.json().catch(() => ({}));
    if (!productsResponse.ok) throw new Error(products.error || 'No se pudo cargar el catálogo');
    if (settings.storeName) { catalogStoreName.textContent = settings.storeName; document.title = `Productos | ${settings.storeName}`; }
    if (settings.storeLogoUrl) { catalogStoreLogo.src = resolveMediaUrl(settings.storeLogoUrl); catalogStoreLogo.alt = `Logo de ${settings.storeName || 'la tienda'}`; catalogStoreLogo.hidden = false; }
    renderCategoryControls();
    renderProducts();
  } catch (error) {
    catalogGrid.innerHTML = `<p class="page-empty">${escapeHtml(error.message || 'No se pudo cargar el catálogo.')}</p>`;
  }
}

loadCatalog();
