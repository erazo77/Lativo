import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader';
import { OrbitControls } from 'three/addons/controls/OrbitControls';

const API_URL = window.getApiUrl();
const PHONE_NUMBER = '573000000000';
let whatsappNumber = PHONE_NUMBER;
let storeSettings = { storeName: '', storeType: 'shoes' };
const STORE_TYPE_CONFIG = {
  shoes: { label: 'Talla', optionSuffix: ' COL', orderLabel: 'Talla' },
  shirts: { label: 'Talla', optionSuffix: '', orderLabel: 'Talla' },
  pants: { label: 'Talla', optionSuffix: '', orderLabel: 'Talla' },
  tech: { label: 'Disponibilidad', optionSuffix: '', orderLabel: 'Presentación' }
};

function getStoreTypeConfig() {
  return STORE_TYPE_CONFIG[storeSettings.storeType] || STORE_TYPE_CONFIG.shoes;
}

async function readApiJson(response, fallback = 'El servidor devolvió una respuesta inválida') {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${fallback} (HTTP ${response.status})`);
  }
}

function isPromoEnabled(value) {
  return value === true || value === 1 || value === '1';
}

// DOM Elements
const threeViewer = document.getElementById('three-viewer');
const imageViewer = document.getElementById('image-viewer');
const videoViewer = document.getElementById('video-viewer');
const viewerCard = document.querySelector('.viewer-card');
const sliderThumbnails = document.getElementById('slider-thumbnails');
const socialProofToast = document.getElementById('social-proof-toast');
const socialProofName = document.getElementById('social-proof-name');
const socialProofProduct = document.getElementById('social-proof-product');
const storeVisitors = document.getElementById('store-visitors');
const storeVisitorsCount = document.getElementById('store-visitors-count');
let thumbButtons = [];
const quantityValue = document.getElementById('quantity-value');
const orderTotalValue = document.getElementById('order-total-value');
const selectionMessage = document.getElementById('selection-message');
const descriptionToggle = document.getElementById('description-toggle');
const descriptionModal = document.getElementById('description-modal');
const descriptionModalText = document.getElementById('description-modal-text');
const descriptionModalLogo = document.getElementById('description-modal-logo');
const descriptionModalLogoFallback = document.getElementById('description-modal-logo-fallback');
const additionalContentSlider = document.getElementById('additional-content-slider');
const additionalContentImage = document.getElementById('additional-content-image');
const additionalContentCounter = document.getElementById('additional-content-counter');
const additionalContentThumbnails = document.getElementById('additional-content-thumbnails');
let additionalContentImages = [];
let additionalContentImageIndex = 0;
const quantityButtons = document.querySelectorAll('.qty-btn');
const productCatalog = document.getElementById('product-catalog');
const catalogShowcase = document.querySelector('.catalog-showcase');
const imageLightbox = document.getElementById('image-lightbox');
const imageLightboxView = document.getElementById('image-lightbox-view');
const themeToggle = document.getElementById('theme-toggle');
const cartButton = document.getElementById('cart-button');
const headerCartButton = document.getElementById('header-cart-button');
const cartCount = document.getElementById('cart-count');
const headerCartCount = document.getElementById('header-cart-count');
const adminLoginModal = document.getElementById('admin-login-modal');
const adminLoginForm = document.getElementById('admin-login-form');
const adminLoginMessage = document.getElementById('admin-login-message');
const cartSummary = document.getElementById('cart-summary');
const cartSection = document.getElementById('cart-section');
const closeCartSectionButton = document.getElementById('close-cart-section');
const cartNotification = document.getElementById('cart-notification');
const cartNotificationText = document.getElementById('cart-notification-text');
const reviewsSection = document.getElementById('reviews-section');
const reviewsSummary = document.getElementById('reviews-summary');
const reviewsList = document.getElementById('reviews-list');
const reviewForm = document.getElementById('review-form');
const reviewRating = document.getElementById('review-rating');
const reviewFormMessage = document.getElementById('review-form-message');
let selectedReviewRating = 0;
const siteNavLinks = document.querySelectorAll('.site-nav-link');

siteNavLinks.forEach((link) => {
  link.addEventListener('click', () => {
    closeProductOverlays();
    siteNavLinks.forEach((item) => item.classList.toggle('is-active', item === link));
  });
});
const CART_STORAGE_KEY = 'store-cart';

function enableCarouselWheelScroll(element) {
  if (!element) return;
  element.addEventListener('wheel', (event) => {
    const canScrollHorizontally = element.scrollWidth > element.clientWidth + 1;
    if (!canScrollHorizontally || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;

    const previousScroll = element.scrollLeft;
    element.scrollLeft += event.deltaY;
    if (element.scrollLeft !== previousScroll) event.preventDefault();
  }, { passive: false });
}

enableCarouselWheelScroll(sliderThumbnails);
enableCarouselWheelScroll(productCatalog);

function applyTheme(theme) {
  const isLightTheme = theme === 'light';
  document.documentElement.dataset.theme = isLightTheme ? 'light' : 'dark';
  if (!themeToggle) return;
  themeToggle.setAttribute('aria-pressed', String(isLightTheme));
  themeToggle.setAttribute('aria-label', isLightTheme ? 'Activar modo noche' : 'Activar modo día');
  themeToggle.querySelector('.theme-toggle-icon').textContent = isLightTheme ? '☾' : '☀';
}

try {
  applyTheme(localStorage.getItem('store-theme') || 'light');
} catch {
  applyTheme('light');
}

themeToggle?.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(nextTheme);
  try {
    localStorage.setItem('store-theme', nextTheme);
  } catch {
    // La preferencia solo se conserva durante esta visita si el navegador bloquea el almacenamiento.
  }
});

async function loadWhatsAppSettings() {
  try {
    const response = await fetch(`${API_URL}/settings/whatsapp`);
    const data = await readApiJson(response, 'No se recibió JSON de WhatsApp');
    if (!response.ok) throw new Error(data.error || 'No se pudo cargar el número de WhatsApp');
    const configuredNumber = String(data.number || '').replace(/\D/g, '');
    if (/^\d{8,15}$/.test(configuredNumber)) whatsappNumber = configuredNumber;
  } catch (error) {
    console.warn('No se pudo cargar el número de WhatsApp configurado:', error.message);
  }
}

async function loadStoreSettings() {
  try {
    const response = await fetch(`${API_URL}/settings/store`);
    const data = await readApiJson(response, 'La API de configuración no está actualizada');
    if (!response.ok) throw new Error(data.error || 'No se pudo cargar la configuración de la tienda');
    storeSettings = data;
    const storeNameDisplay = document.getElementById('store-name-display');
    if (storeNameDisplay) storeNameDisplay.textContent = data.storeName || '';
    updateStoreLogo(data.storeLogoUrl, data.storeName);
    if (descriptionModalLogo && data.storeLogoUrl) {
      descriptionModalLogo.src = resolveMediaUrl(data.storeLogoUrl);
      descriptionModalLogo.alt = `Logo de ${data.storeName || 'la tienda'}`;
      descriptionModalLogo.hidden = false;
      if (descriptionModalLogoFallback) descriptionModalLogoFallback.hidden = true;
      descriptionModalLogo.addEventListener('error', () => {
        descriptionModalLogo.hidden = true;
        if (descriptionModalLogoFallback) descriptionModalLogoFallback.hidden = false;
      }, { once: true });
    }
    document.title = data.storeName || 'Tienda';
    if (currentProduct) updateProductUI(currentProduct);
    updateOrderTotal();
    updatePromoTimer();
  } catch (error) {
    console.warn('No se pudo cargar la configuración de la tienda:', error.message);
  }
}

function updateStoreLogo(logoUrl, storeName) {
  const storeLogo = document.getElementById('store-logo');
  const resolvedUrl = resolveMediaUrl(logoUrl);
  if (!storeLogo) return;

  if (!resolvedUrl) {
    storeLogo.hidden = true;
    storeLogo.removeAttribute('src');
    return;
  }

  storeLogo.src = resolvedUrl;
  storeLogo.alt = `Logo de ${storeName || 'la tienda'}`;
  storeLogo.hidden = false;
  storeLogo.onerror = () => {
    storeLogo.hidden = true;
  };
}

// Estado de la aplicación
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 12;
let selectedQuantity = 1;
let selectedStock = MAX_QUANTITY;
let shoeModel = null;
let currentProduct = null;
let selectedProductImage = null;
let cart = loadCart();
let socialProofProducts = [];
let socialProofTimer = null;
let socialProofHideTimer = null;
let socialProofDelayIndex = 0;
let storeVisitorsTimer = null;
const STORE_VISITORS_DELAYS = [5000, 8000, 11000, 14000];

function updateStoreVisitors() {
  if (!storeVisitors || !storeVisitorsCount) return;
  const visitors = Math.floor(Math.random() * 37) + 8;
  storeVisitorsCount.textContent = String(visitors);
  storeVisitors.classList.remove('is-updating');
  void storeVisitors.offsetWidth;
  storeVisitors.classList.add('is-updating');

  window.clearTimeout(storeVisitorsTimer);
  const delay = STORE_VISITORS_DELAYS[Math.floor(Math.random() * STORE_VISITORS_DELAYS.length)];
  storeVisitorsTimer = window.setTimeout(updateStoreVisitors, delay);
}
const SOCIAL_PROOF_NAMES = ['Camila', 'Mateo', 'Valentina', 'Samuel', 'Sofía', 'Daniel', 'Laura', 'Felipe', 'Juliana', 'Andrés'];
const SOCIAL_PROOF_DELAYS = [3000, 6000, 9000, 12000];

function showSocialProof() {
  if (!socialProofToast || !socialProofProducts.length) return;
  const name = SOCIAL_PROOF_NAMES[Math.floor(Math.random() * SOCIAL_PROOF_NAMES.length)];
  const product = socialProofProducts[Math.floor(Math.random() * socialProofProducts.length)];
  if (!name || !product?.name) return;

  socialProofName.textContent = name;
  socialProofProduct.textContent = product.name;
  socialProofToast.hidden = false;
  socialProofToast.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => socialProofToast.classList.add('is-visible'));

  window.clearTimeout(socialProofHideTimer);
  socialProofHideTimer = window.setTimeout(() => {
    socialProofToast.classList.remove('is-visible');
    socialProofToast.setAttribute('aria-hidden', 'true');
  }, 2300);
}

function scheduleNextSocialProof() {
  if (!socialProofProducts.length) return;
  window.clearTimeout(socialProofTimer);
  const delay = SOCIAL_PROOF_DELAYS[socialProofDelayIndex];
  socialProofDelayIndex = (socialProofDelayIndex + 1) % SOCIAL_PROOF_DELAYS.length;
  socialProofTimer = window.setTimeout(() => {
    showSocialProof();
    scheduleNextSocialProof();
  }, delay);
}

function startSocialProof(products) {
  if (!socialProofToast) return;
  socialProofProducts = (Array.isArray(products) ? products : [])
    .filter((product) => String(product?.name || '').trim());
  window.clearTimeout(socialProofTimer);
  window.clearTimeout(socialProofHideTimer);
  socialProofToast.classList.remove('is-visible');
  socialProofToast.hidden = !socialProofProducts.length;
  socialProofToast.setAttribute('aria-hidden', String(!socialProofProducts.length));
  if (!socialProofProducts.length) return;
  socialProofDelayIndex = 0;
  scheduleNextSocialProof();
}

function loadCart() {
  try {
    const savedCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(savedCart)) return [];
    const mergedItems = new Map();
    savedCart
      .filter((item) => item?.productId && item?.sizeId && Number(item.quantity) > 0)
      .forEach((item) => {
        const normalizedItem = { ...item, quantity: Math.min(MAX_QUANTITY, Number(item.quantity) || 0) };
        const key = getCartItemKey(normalizedItem);
        const existingItem = mergedItems.get(key);
        if (existingItem) {
          const mergedQuantity = Math.min(MAX_QUANTITY, existingItem.quantity + normalizedItem.quantity);
          Object.assign(existingItem, normalizedItem, { key, quantity: mergedQuantity });
        } else {
          mergedItems.set(key, { ...normalizedItem, key });
        }
      });
    return [...mergedItems.values()];
  } catch {
    return [];
  }
}

function getCartItemKey(item) {
  const styleKey = `style-${item.imageIndex || item.imageUrl || 1}`;
  return `${String(item.productId)}:${String(item.sizeId)}:${styleKey}`;
}

function saveCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (error) {
    console.warn('No se pudo guardar el carrito:', error.message);
  }
  renderCart();
}

function removeUnavailableCartItems(activeProducts) {
  const activeProductIds = new Set(activeProducts.map((product) => String(product.id)));
  const previousCount = cart.length;
  cart = cart.filter((item) => activeProductIds.has(String(item.productId)));
  if (cart.length !== previousCount) saveCart();
}

function getCartTotal() {
  return cart.reduce((total, item) => total + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);
}

function formatCartMoney(value, currency) {
  const amount = Number(value) || 0;
  const normalizedCurrency = ['COP', 'USD', 'EUR'].includes(currency) ? currency : 'COP';
  return new Intl.NumberFormat(normalizedCurrency === 'USD' ? 'en-US' : normalizedCurrency === 'EUR' ? 'de-DE' : 'es-CO', {
    style: 'currency', currency: normalizedCurrency,
    minimumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2,
    maximumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2
  }).format(amount);
}

function renderCart() {
  const itemCount = cart.reduce((total, item) => total + Number(item.quantity || 0), 0);
  if (cartCount) cartCount.textContent = String(itemCount);
  if (headerCartCount) headerCartCount.textContent = String(itemCount);
  if (!cartSummary) return;
  if (!cart.length) {
    cartSummary.innerHTML = `
      <div class="cart-empty">
        <span class="cart-empty-icon" aria-hidden="true">🛒</span>
        <strong>Tu carrito está vacío</strong>
        <p>Agrega productos desde la vitrina para comenzar tu pedido.</p>
        <button type="button" class="cart-continue-button" data-close-cart-section>Seguir comprando</button>
      </div>`;
    if (orderForm) orderForm.hidden = true;
    return;
  }
  const currency = cart[0].currency || 'COP';
  cartSummary.innerHTML = `
    <div class="cart-items-column">
      <div class="cart-items-heading"><span>Producto</span><span>${itemCount} artículo${itemCount === 1 ? '' : 's'}</span></div>
      ${cart.map((item, index) => `
        <article class="cart-item">
          <div class="cart-item-media">
            ${item.imageUrl ? `<img src="${escapeHtml(resolveMediaUrl(item.imageUrl))}" alt="${escapeHtml(item.name)}">` : '<span aria-hidden="true">--</span>'}
          </div>
          <div class="cart-item-main">
            <div class="cart-item-copy">
              <strong>${escapeHtml(item.name)}</strong>
              <small>Referencia: ${escapeHtml(item.slug || 'Sin referencia')}</small>
              <small>${escapeHtml(item.sizeLabel || 'Sin talla')}</small>
            </div>
            <div class="cart-item-pricing"><small>${formatCartMoney(item.price, item.currency)} c/u</small><strong>${formatCartMoney(item.price * item.quantity, item.currency)}</strong></div>
            <div class="cart-item-footer">
              <div class="cart-item-actions" aria-label="Cantidad de ${escapeHtml(item.name)}">
                <button type="button" data-cart-action="decrease" data-cart-index="${index}" aria-label="Disminuir cantidad">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-cart-action="increase" data-cart-index="${index}" aria-label="Aumentar cantidad">+</button>
              </div>
              <button type="button" class="cart-remove-button" data-cart-action="remove" data-cart-index="${index}">Eliminar</button>
            </div>
          </div>
        </article>`).join('')}
    </div>
    <aside class="cart-summary-panel">
      <h3>Resumen del pedido</h3>
      <div><span>Subtotal</span><strong>${formatCartMoney(getCartTotal(), currency)}</strong></div>
      <div><span>Envío</span><span>Se confirma por WhatsApp</span></div>
      <div class="cart-grand-total"><span>Total</span><strong>${formatCartMoney(getCartTotal(), currency)}</strong></div>
      <button type="button" class="btn-primary cart-checkout-button" data-open-checkout>Pedir por WhatsApp</button>
      <small class="cart-summary-note">Podrás completar tus datos de entrega en el siguiente paso.</small>
    </aside>`;
  if (orderForm) orderForm.hidden = true;
}

function showCartNotification(productName) {
  if (!cartNotification) return;
  if (cartNotificationText) cartNotificationText.textContent = `${productName} se agregó a tu carrito.`;
  cartNotification.hidden = false;
  window.clearTimeout(showCartNotification.timeoutId);
  showCartNotification.timeoutId = window.setTimeout(() => {
    cartNotification.hidden = true;
  }, 2800);
}

function showSelectionMessage(message) {
  if (!selectionMessage) return;
  selectionMessage.textContent = message;
  selectionMessage.hidden = false;
}

function addCurrentProductToCart() {
  if (!currentProduct?.id) {
    showSelectionMessage('Selecciona un producto antes de agregarlo al carrito.');
    return false;
  }
  if (!selectedProductImage?.url) {
    showSelectionMessage('Selecciona un estilo antes de agregar el producto.');
    return false;
  }
  const sizeSelect = document.getElementById('size-select');
  const selectedOption = sizeSelect?.selectedOptions[0];
  if (!selectedOption?.value) {
    showSelectionMessage('Selecciona una talla antes de agregar el producto.');
    return false;
  }
  const imageUrl = selectedProductImage?.url || currentProduct.images?.[0]?.image_url || currentProduct.image_1_url || '';
  const imageIndex = selectedProductImage?.index || 1;
  const key = getCartItemKey({
    productId: currentProduct.id,
    sizeId: selectedOption.value,
    imageUrl,
    imageIndex
  });
  const existingItem = cart.find((item) => item.key === key);
  const nextQuantity = Math.min(MAX_QUANTITY, (existingItem?.quantity || 0) + selectedQuantity);
  const item = {
    key,
    productId: currentProduct.id,
    slug: currentProduct.slug,
    name: currentProduct.name,
    price: Number(currentProduct.price) || 0,
    currency: currentProduct.currency || 'COP',
    sizeId: selectedOption.value,
    sizeLabel: selectedOption.textContent,
    quantity: nextQuantity,
    imageUrl,
    imageLabel: selectedProductImage?.label || currentProduct.images?.[0]?.alt_text || 'Vista principal',
    imageIndex,
    freeShipping: isPromoEnabled(currentProduct.free_shipping)
  };
  if (existingItem) Object.assign(existingItem, item);
  else cart.push(item);
  saveCart();
  showCartNotification(currentProduct.name);
  return true;
}

function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('data:image/')) return url;

  const cleaned = String(url).replace(/^\/+/, '');
  const basePath = `${API_URL.replace('/api', '')}`;

  if (cleaned.startsWith('images/') || cleaned.startsWith('uploads/') || cleaned.startsWith('renders/')) {
    return `${basePath}/${cleaned}`;
  }

  return `${basePath}/${cleaned}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function bustUrlCache(url) {
  if (!url) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${Date.now()}`;
}

async function resolveModelUrlForDisplay(url) {
  // Cada producto administra su propio modelo. No se prueban modelos antiguos
  // fuera de uploads/images/models para evitar solicitudes 404 en la vitrina.
  const candidates = [url].filter(Boolean);

  for (const candidate of candidates) {
    const resolvedUrl = resolveMediaUrl(candidate);
    if (!resolvedUrl) continue;

    try {
      const response = await fetch(resolvedUrl, { method: 'HEAD' });
      if (response.ok) return resolvedUrl;
    } catch (error) {
      console.warn('⚠️ Modelo no disponible, probando siguiente fallback:', resolvedUrl, error.message);
    }
  }

  return '';
}

// ==================== SCENE SETUP ====================
const scene = new THREE.Scene();
scene.background = null;
scene.fog = null;

const camera = new THREE.PerspectiveCamera(35, threeViewer.clientWidth / threeViewer.clientHeight, 0.1, 1000);
camera.position.set(0, 0.35, 2.7);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(threeViewer.clientWidth, threeViewer.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.setClearColor(0x000000, 0);
threeViewer.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.enableZoom = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 4.5;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI - 0.25;
controls.minDistance = 1.5;
controls.maxDistance = 5;
controls.target.set(0, 0.12, 0);
controls.update();

// ==================== LIGHTS ====================
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd9d1c9, 1.9);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(2.5, 3.2, 3);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xdfe9ff, 0.9);
fillLight.position.set(-2.5, 1.5, 2.2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xfff0d9, 1.2);
rimLight.position.set(-1.8, 2.3, -2.5);
scene.add(rimLight);

// ==================== FUNCIONES DE CARGA ====================
async function loadShoeModel() {
  if (!currentProduct) return null;

  const configuredModelUrl = String(currentProduct.model_3d_url || '').trim();
  if (!configuredModelUrl) return null;

  const modelUrl = await resolveModelUrlForDisplay(configuredModelUrl);
  if (!modelUrl) {
    console.warn('⚠️ El modelo 3D configurado no está disponible:', configuredModelUrl);
    return null;
  }

  return new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        console.log('✅ Modelo 3D cargado exitosamente');
        resolve(gltf.scene);
      },
      undefined,
      (error) => {
        console.error('❌ Error cargando el modelo:', error);
        resolve(null);
      }
    );
  });
}

function centerModelInViewer(model) {
  if (!model) return;

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxDimension = Math.max(size.x, size.y, size.z) || 1;
  const isResponsiveViewport = window.matchMedia('(max-width: 767px)').matches;
  const targetScale = (isResponsiveViewport ? 1.15 : 1.35) / maxDimension;

  model.scale.setScalar(targetScale);
  model.position.set(
    -center.x * targetScale,
    -center.y * targetScale,
    -center.z * targetScale
  );

  const verticalOffset = isResponsiveViewport ? 0.04 : 0.06;
  model.position.y += size.y * targetScale * verticalOffset;
  model.rotation.x = 0.06;
  model.rotation.y = Math.PI * 0.35;
  model.rotation.z = -0.08;

  controls.target.set(0, 0, 0);
  controls.update();
}

// ==================== OBTENER DATOS DEL BACKEND ====================
async function fetchProduct(slug) {
  try {
    const response = await fetch(`${API_URL}/products/${slug}`, { cache: 'no-store' });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.error || `Error HTTP ${response.status}`);
    }
    
    const product = await response.json();
    currentProduct = product;
    selectedProductImage = null;
    if (selectionMessage) selectionMessage.hidden = true;
    
    console.log('✅ Producto cargado:', product.name);
    return product;
  } catch (error) {
    console.error('❌ Error fetching product:', error);
    return null;
  }
}

function formatReviewDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function renderReviews(product) {
  if (!reviewsSection || !reviewsSummary || !reviewsList) return;
  const summary = product.review_summary || { count: 0, average: 0 };
  const count = Number(summary.count) || 0;
  const average = Number(summary.average) || 0;
  reviewsSummary.innerHTML = `<strong>${average ? average.toFixed(1) : '--'}</strong><span class="review-stars" aria-label="${average} de 5 estrellas">${'★'.repeat(Math.round(average))}${'☆'.repeat(5 - Math.round(average))}</span><small>${count} opinión${count === 1 ? '' : 'es'}</small>`;
  reviewsList.innerHTML = count
    ? (product.reviews || []).map((review) => `<article class="review-card"><div class="review-card-top"><strong>${escapeHtml(review.reviewer_name)}</strong><span>${'★'.repeat(Number(review.rating))}${'☆'.repeat(5 - Number(review.rating))}</span></div><p>${escapeHtml(review.comment)}</p><small>${formatReviewDate(review.created_at)}</small></article>`).join('')
    : '<p class="reviews-empty">Aún no hay opiniones publicadas. Sé la primera persona en compartir su experiencia.</p>';
  reviewsSection.hidden = false;
}

function setReviewRating(value) {
  selectedReviewRating = Number(value) || 0;
  reviewRating?.querySelectorAll('[data-rating]').forEach((button) => {
    const active = Number(button.dataset.rating) <= selectedReviewRating;
    button.classList.toggle('is-selected', active);
    button.setAttribute('aria-checked', String(Number(button.dataset.rating) === selectedReviewRating));
  });
}

reviewRating?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-rating]');
  if (button) setReviewRating(button.dataset.rating);
});

reviewRating?.addEventListener('mouseover', (event) => {
  const button = event.target.closest('[data-rating]');
  if (!button) return;
  reviewRating.querySelectorAll('[data-rating]').forEach((star) => {
    star.classList.toggle('is-preview', Number(star.dataset.rating) <= Number(button.dataset.rating));
  });
});

reviewRating?.addEventListener('mouseleave', () => {
  reviewRating.querySelectorAll('[data-rating]').forEach((star) => star.classList.remove('is-preview'));
});

reviewForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!currentProduct?.slug) return;
  if (!selectedReviewRating) {
    reviewFormMessage.textContent = 'Selecciona una calificación antes de enviar.';
    return;
  }
  const formData = new FormData(reviewForm);
  const submitButton = reviewForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  reviewFormMessage.textContent = 'Enviando tu opinión...';
  try {
    const response = await fetch(`${API_URL}/products/${encodeURIComponent(currentProduct.slug)}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewer_name: String(formData.get('reviewer_name') || '').trim(),
        reviewer_email: String(formData.get('reviewer_email') || '').trim(),
        rating: selectedReviewRating,
        comment: String(formData.get('comment') || '').trim()
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo enviar la opinión');
    reviewForm.reset();
    setReviewRating(0);
    reviewFormMessage.textContent = data.message || 'Tu opinión quedó pendiente de revisión.';
  } catch (error) {
    reviewFormMessage.textContent = error.message || 'No se pudo enviar la opinión.';
  } finally {
    submitButton.disabled = false;
  }
});

async function loadProductCatalog(selectedSlug) {
  if (!productCatalog) {
    try {
      const response = await fetch(`${API_URL}/products`, { cache: 'no-store' });
      const products = await response.json();
      if (!response.ok) throw new Error(products.error || `Error HTTP ${response.status}`);
      removeUnavailableCartItems(products);
      return products.some((product) => product.slug === selectedSlug) ? selectedSlug : products[0]?.slug || '';
    } catch (error) {
      console.error('❌ Error resolviendo producto inicial:', error);
      return selectedSlug;
    }
  }

  try {
    const response = await fetch(`${API_URL}/products`, { cache: 'no-store' });
    const products = await response.json();
    if (!response.ok) throw new Error(products.error || `Error HTTP ${response.status}`);
    removeUnavailableCartItems(products);
    startSocialProof(products);

    const productsWithMedia = products.map((product) => ({
      ...product,
      coverImage: product.images?.[0]?.image_url || product.image_1_url || ''
    }));

    productCatalog.innerHTML = productsWithMedia.map((product, index) => {
      const coverImage = product.coverImage ? resolveMediaUrl(product.coverImage) : '';
      const coverClass = getImageVariantClass(coverImage);
      return `<article class="product-card${product.slug === selectedSlug ? ' is-selected' : ''}" data-product-slug="${escapeHtml(product.slug)}" tabindex="0" role="button" aria-pressed="${product.slug === selectedSlug}">
        <span class="product-card-media">${coverImage ? `<img class="${coverClass}" src="${escapeHtml(coverImage)}" alt="${escapeHtml(product.name)}">` : '<span class="product-card-placeholder">Sin imagen</span>'}</span>
        <span class="product-card-name">${escapeHtml(product.name)}</span>
        <span class="product-card-action">Ver producto</span>
      </article>`;
    }).join('');
    catalogShowcase?.classList.toggle('is-empty', productsWithMedia.length === 0);
    const activeSlug = products.some((product) => product.slug === selectedSlug)
      ? selectedSlug
      : products[0]?.slug || '';
    productCatalog.querySelectorAll('.product-card').forEach((card) => {
      const openProduct = () => {
        window.location.search = `?product=${encodeURIComponent(card.dataset.productSlug)}`;
      };
      card.addEventListener('click', openProduct);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openProduct();
        }
      });
    });
    productCatalog.querySelector(`[data-product-slug="${CSS.escape(activeSlug)}"]`)
      ?.classList.add('is-selected');
    return activeSlug;
  } catch (error) {
    catalogShowcase?.classList.add('is-empty');
    productCatalog.innerHTML = '<span class="catalog-loading">Catálogo no disponible</span>';
    console.error('❌ Error cargando catálogo:', error);
    return selectedSlug;
  }
}

async function initializeProductFromAPI() {
  closeProductOverlays();
  const querySlug = new URLSearchParams(window.location.search).get('product');
  const requestedSlug = await loadProductCatalog(querySlug || '');
  if (!requestedSlug) {
    document.getElementById('product-title').textContent = 'Catálogo vacío';
    document.getElementById('product-price').textContent = '--';
    document.querySelector('.description').textContent = 'Agrega un producto desde el administrador para verlo aquí.';
    sliderThumbnails.innerHTML = '';
    hideAllMedia();
    return;
  }

  const product = await fetchProduct(requestedSlug);
  
  if (!product) {
    console.error('No se pudo cargar el producto');
    return;
  }

  clearLoadedModel();
  hideAllMedia();

  updateProductUI(product);
  renderReviews(product);

  const initialRenderUrl = String(product.model_3d_url || '').trim();
  if (!initialRenderUrl) {
    const initialVideoButton = document.querySelector('.thumb-card[data-media="video"]');
    const initialImageButton = document.querySelector('.thumb-card[data-media="image"]');
    if (initialVideoButton) {
      showVideo(initialVideoButton, initialVideoButton.dataset.videoSrc || '', initialVideoButton.dataset.posterSrc || '');
    } else if (initialImageButton) {
      showImage(initialImageButton, initialImageButton.dataset.imageSrc || '');
    }
  }

  // Cargar modelo 3D
  const loadedModel = await loadShoeModel();
  if (loadedModel) {
    shoeModel = loadedModel;
  } else {
    console.info('Este producto no tiene un modelo 3D disponible.');
    bindThumbEvents();
    const firstVideoButton = document.querySelector('.thumb-card[data-media="video"]');
    const firstImageButton = document.querySelector('.thumb-card[data-media="image"]');
    if (firstVideoButton) {
      showVideo(firstVideoButton, firstVideoButton.dataset.videoSrc || '', firstVideoButton.dataset.posterSrc || '');
    } else if (firstImageButton) {
      showImage(firstImageButton, firstImageButton.dataset.imageSrc || '');
    }
    return;
  }

  centerModelInViewer(shoeModel);
  scene.add(shoeModel);

  bindThumbEvents();

  // Mostrar 3D por defecto
  const renderButton = document.querySelector('.thumb-card[data-media="3d"]');
  if (renderButton) show3D(renderButton);
}

function isKnownDefaultPlaceholderUrl(url) {
  if (!url) return false;
  const normalized = String(url).replace(/^\/+/, '').toLowerCase().trim();
  const defaults = [
    'images/top view.png',
    'images/j1-medial.png',
    'images/j1-lateral.png',
    'images/j1-front.png',
    'images/j1-back.png',
    'top view.png',
    'j1-medial.png',
    'j1-lateral.png',
    'j1-front.png',
    'j1-back.png'
  ];
  return defaults.includes(normalized) || defaults.includes(`/${normalized}`);
}

function getFallbackImagesForProduct(product) {
  const slug = String(product?.slug || '').toLowerCase();
  const fallbackLabels = ['Vista superior', 'Vista medial', 'Vista lateral', 'Vista frontal', 'Vista trasera'];

  if (!slug || slug.includes('air-jordan') || slug.includes('aj1')) {
    return fallbackLabels.map((label, index) => ({
      image_url: createPlaceholderDataUrl(label),
      alt_text: `Vista ${index + 1}`
    }));
  }

  return [];
}

function syncThumbButtons() {
  thumbButtons = [...document.querySelectorAll('.thumb-card')];
}

function renderSlider(product) {
  if (!sliderThumbnails) return;

  const images = Array.isArray(product?.images)
    ? product.images
        .filter((image) => image && image.image_url)
        .map((image) => ({
          ...image,
          image_url: resolveMediaUrl(image.image_url)
        }))
        .filter((image) => image.image_url)
    : [];
  const videoUrl = product?.video_url ? resolveMediaUrl(product.video_url) : '';
  const modelUrl = String(product?.model_3d_url || '').trim();

  const renderThumb = modelUrl ? `
    <button type="button" class="thumb-card media-card active" data-media="3d">
      <span class="media-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" role="img" aria-label="Render 3D">
          <path d="M12 2.5 4.5 6v12L12 21.5l7.5-3.5V6L12 2.5Zm0 2.2 5.1 2.4L12 9.5 6.9 7.1 12 4.7Zm-5.5 4.1 4.5 2.1v7.2l-4.5-2.1V8.8Zm6.5 9.3v-7.2l4.5-2.1v7.2l-4.5 2.1Z"/>
        </svg>
      </span>
      <span class="media-label">Render</span>
    </button>
  ` : '';

  const videoThumb = videoUrl ? `
    <button type="button" class="thumb-card media-card" data-media="video" data-video-src="${bustUrlCache(videoUrl)}" data-poster-src="${product?.image_poster || ''}">
      <span class="media-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" role="img" aria-label="Reel de video">
          <path d="M7 5.5c-1.1 0-2 .9-2 2v9c0 1.1.9 2 2 2h8.5c1.1 0 2-.9 2-2v-9c0-1.1-.9-2-2-2H7Zm9.5 3.3 3-1.5v9.4l-3-1.5v-6.4Zm-8.4 1.1 5.6 3.4-5.6 3.4v-6.8Z"/>
        </svg>
      </span>
      <span class="media-label">Reel</span>
    </button>
  ` : '';

  const imageThumbs = images.slice(0, 5).map((image, index) => {
    const imageUrl = resolveMediaUrl(image.image_url);
    const cachedUrl = bustUrlCache(imageUrl);
    const imageLabel = image.alt_text || `Vista ${index + 1}`;
    const imageClass = getImageVariantClass(cachedUrl);
    return `
      <button type="button" class="thumb-card" data-media="image" data-image-src="${cachedUrl}" data-image-index="${index + 1}" data-image-label="${escapeHtml(imageLabel)}" title="${escapeHtml(imageLabel)}" aria-label="${escapeHtml(imageLabel)}">
        <img class="${imageClass}" src="${cachedUrl}" alt="${escapeHtml(imageLabel)}">
      </button>
    `;
  }).join('');

  sliderThumbnails.innerHTML = `${renderThumb}${videoThumb}${imageThumbs}`;
  syncThumbButtons();
  bindThumbEvents();
}

function getImageVariantClass(url = '') {
  const normalized = String(url).split('?')[0].toLowerCase();
  return /\.png(?:$|[?#])/i.test(normalized) ? 'image-media--png' : 'image-media--jpg';
}

function applyImageVariantClass(element, url = '') {
  if (!element) return;
  element.classList.remove('image-media--png', 'image-media--jpg');
  element.classList.add(getImageVariantClass(url));
}

function formatMoney(value) {
  const currency = ['COP', 'USD', 'EUR'].includes(currentProduct?.currency)
    ? currentProduct.currency
    : 'COP';
  const amount = Number(value) || 0;
  if (currency === 'USD') {
    const formattedAmount = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
    return `US$${formattedAmount}`;
  }
  const locale = currency === 'USD' ? 'en-US' : currency === 'EUR' ? 'de-DE' : 'es-CO';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'COP' ? 0 : 2,
    maximumFractionDigits: currency === 'COP' ? 0 : 2
  }).format(amount);
}

function getProductPricePresentation(product) {
  const price = Number(product?.price);
  const hasServerPresentation = typeof product?.promo_active !== 'undefined';
  const percentage = Math.min(100, Math.max(0, Math.floor(Number(product?.promo_percentage) || 0)));
  const promotionActive = hasServerPresentation
    ? product.promo_active === true || product.promo_active === 1 || product.promo_active === '1'
    : isPromoEnabled(product?.promo_enabled) && Number(product?.promo_duration_seconds) > 0 && percentage > 0;
  const savings = Number(product?.promo_discount_amount);
  const originalPrice = Number(product?.promo_original_price);
  const calculatedSavings = Number.isFinite(price) && promotionActive ? price * (percentage / 100) : 0;

  return {
    promotionActive,
    savings: Number.isFinite(savings) && promotionActive ? savings : calculatedSavings,
    originalPrice: Number.isFinite(originalPrice) && promotionActive ? originalPrice : price + calculatedSavings
  };
}

function getOrderTotal() {
  const unitPrice = Number(currentProduct?.price);
  return Number.isFinite(unitPrice) ? unitPrice * selectedQuantity : 0;
}

function updateOrderTotal() {
  if (orderTotalValue) orderTotalValue.textContent = formatMoney(getOrderTotal());
}

function updateProductUI(product) {
  // Actualizar título y precio
  const titleEl = document.getElementById('product-title');
  const priceEl = document.getElementById('product-price');
  const descriptionEl = document.querySelector('.description');

  if (titleEl) titleEl.textContent = product.name;
  const promoBanner = document.querySelector('.promo-banner');
  const pricePresentation = getProductPricePresentation(product);
  if (promoBanner) promoBanner.hidden = !pricePresentation.promotionActive;
  const promoTag = document.querySelector('.promo-tag');
  if (promoTag) promoTag.textContent = `AHORRA ${Number(product.promo_percentage) || 0}%`;
  const shippingBadge = document.querySelector('.shipping-badge');
  if (shippingBadge) shippingBadge.hidden = !isPromoEnabled(product.free_shipping);
  if (priceEl) {
    const amount = Number(product.price);
    const currentPrice = Number.isFinite(amount) ? amount : 0;
    priceEl.classList.toggle('has-discount', pricePresentation.promotionActive);
    priceEl.replaceChildren();

    if (pricePresentation.promotionActive) {
      const beforePrice = document.createElement('span');
      beforePrice.className = 'price-before';
      beforePrice.textContent = `Antes ${formatMoney(pricePresentation.originalPrice)}`;
      const finalPrice = document.createElement('span');
      finalPrice.className = 'price-current';
      finalPrice.textContent = formatMoney(currentPrice);
      const savings = document.createElement('span');
      savings.className = 'price-savings';
      savings.textContent = `Ahorras ${formatMoney(pricePresentation.savings)}`;
      priceEl.append(beforePrice, finalPrice, savings);
    } else {
      priceEl.textContent = formatMoney(currentPrice);
    }
  }
  updateOrderTotal();
  if (descriptionEl) {
    const description = String(product.description || '').trim();
    additionalContentImages = Array.isArray(product.additional_content_images) ? product.additional_content_images : [];
    const additionalText = String(product.additional_content_text || '').trim();
    const hasAdditionalContent = Boolean(additionalText || additionalContentImages.length);
    descriptionEl.textContent = description;
    descriptionEl.hidden = !description;
    descriptionEl.classList.toggle('is-collapsed', Boolean(description));
    if (descriptionToggle) {
      descriptionToggle.hidden = !hasAdditionalContent;
      descriptionToggle.textContent = 'Ver más';
      descriptionToggle.setAttribute('aria-expanded', 'false');
      requestAnimationFrame(() => {
        if (currentProduct !== product || !description) return;
        const descriptionHasOverflow = descriptionEl.scrollHeight > descriptionEl.clientHeight + 1;
        descriptionToggle.hidden = !(hasAdditionalContent || descriptionHasOverflow);
      });
    }
  }

  renderSlider(product);

  const sizeSelect = document.getElementById('size-select');
  if (sizeSelect) {
    const storeTypeConfig = getStoreTypeConfig();
    const sizeGroup = sizeSelect.closest('.option-group');
    const sizeLabel = sizeGroup?.querySelector('label');
    if (sizeLabel) sizeLabel.textContent = storeTypeConfig.label;
    const availableSizes = (product.sizes || [])
      .filter((size) => Number(size.stock) > 0)
      .map((size) => `<option value="${size.id}" data-stock="${Number(size.stock)}">${size.size_value}${storeTypeConfig.optionSuffix}</option>`)
      .join('');
    sizeSelect.innerHTML = availableSizes || `<option value="">Sin ${storeTypeConfig.label.toLowerCase()} disponibles</option>`;
    sizeSelect.disabled = !availableSizes;
    const isUnitOnlyProduct = (product.sizes || []).length > 0
      && (product.sizes || []).every((size) => String(size.size_value).trim().toLowerCase() === 'unidad');
    if (sizeGroup) sizeGroup.hidden = storeSettings.storeType === 'tech' || isUnitOnlyProduct;
    selectedStock = availableSizes ? Number(sizeSelect.selectedOptions[0]?.dataset.stock || MAX_QUANTITY) : 0;
    selectedQuantity = Math.min(selectedQuantity, Math.min(MAX_QUANTITY, selectedStock || MAX_QUANTITY));
    quantityValue.textContent = String(selectedQuantity);
  }

}

descriptionToggle?.addEventListener('click', () => {
  const descriptionEl = document.querySelector('.description');
  if (!descriptionEl || !descriptionModal) return;
  closeImageLightbox();
  descriptionModalText.innerHTML = formatAdditionalContent(`${descriptionEl.textContent.trim()}${currentProduct?.additional_content_text ? `\n\n${currentProduct.additional_content_text}` : ''}`);
  additionalContentImages = getAdditionalContentImages(currentProduct);
  additionalContentImageIndex = 0;
  renderAdditionalContentImage();
  descriptionModal.hidden = false;
});

function formatAdditionalContent(value) {
  const escaped = escapeHtml(String(value || '').trim());
  if (!escaped) return '<p class="additional-content-empty">No hay información adicional disponible.</p>';
  const lines = escaped.split(/\r?\n/);
  const blocks = [];
  let listItems = [];
  const flushList = () => {
    if (!listItems.length) return;
    blocks.push(`<ul>${listItems.map((item) => `<li>${formatInlineContent(item)}</li>`).join('')}</ul>`);
    listItems = [];
  };
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) { flushList(); return; }
    if (/^[-*] /.test(trimmed)) { listItems.push(trimmed.slice(2)); return; }
    flushList();
    if (trimmed.startsWith('### ')) blocks.push(`<h3>${formatInlineContent(trimmed.slice(4))}</h3>`);
    else if (trimmed.startsWith('## ')) blocks.push(`<h4>${formatInlineContent(trimmed.slice(3))}</h4>`);
    else if (trimmed.startsWith('> ')) blocks.push(`<blockquote>${formatInlineContent(trimmed.slice(2))}</blockquote>`);
    else splitLongParagraph(trimmed).forEach((paragraph) => {
      blocks.push(`<p>${formatInlineContent(paragraph)}</p>`);
    });
  });
  flushList();
  return blocks.join('');
}

function splitLongParagraph(value, maxLength = 190) {
  if (value.length <= maxLength) return [value];
  const sentences = value.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [value];
  const paragraphs = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim()) paragraphs.push(current.trim());
    current = '';
  };

  sentences.forEach((sentence) => {
    const normalizedSentence = sentence.trim();
    if (!normalizedSentence) return;
    if (current && `${current} ${normalizedSentence}`.length > maxLength) pushCurrent();
    if (normalizedSentence.length <= maxLength) {
      current = current ? `${current} ${normalizedSentence}` : normalizedSentence;
      return;
    }

    const words = normalizedSentence.split(/\s+/);
    words.forEach((word) => {
      if (current && `${current} ${word}`.length > maxLength) pushCurrent();
      current = current ? `${current} ${word}` : word;
    });
  });
  pushCurrent();
  return paragraphs;
}

function formatInlineContent(value) {
  return value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<strong>$1</strong>');
}

function renderAdditionalContentImage() {
  if (!additionalContentSlider || !additionalContentImage || !additionalContentThumbnails) return;
  additionalContentSlider.hidden = !additionalContentImages.length;
  additionalContentThumbnails.hidden = !additionalContentImages.length;
  if (!additionalContentImages.length) return;
  additionalContentSlider.dataset.count = String(additionalContentImages.length);
  additionalContentSlider.querySelectorAll('[data-additional-direction]').forEach((button) => {
    button.hidden = additionalContentImages.length < 2;
  });
  const image = additionalContentImages[additionalContentImageIndex];
  additionalContentImage.src = resolveMediaUrl(image.image_url);
  additionalContentImage.alt = image.alt_text || 'Contenido adicional';
  if (additionalContentCounter) additionalContentCounter.textContent = `${additionalContentImageIndex + 1} / ${additionalContentImages.length}`;
  additionalContentThumbnails.innerHTML = additionalContentImages.map((item, index) => `
    <button type="button" class="additional-content-thumbnail${index === additionalContentImageIndex ? ' is-active' : ''}" data-additional-index="${index}" aria-label="Ver imagen adicional ${index + 1}" aria-pressed="${index === additionalContentImageIndex}">
      <img src="${escapeHtml(resolveMediaUrl(item.image_url))}" alt="">
    </button>`).join('');
  additionalContentThumbnails.querySelector('.is-active')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
}

function getAdditionalContentImages(product) {
  if (Array.isArray(product?.additional_content_images) && product.additional_content_images.length) {
    return product.additional_content_images.filter((item) => item?.image_url);
  }
  return [1, 2, 3, 4, 5].map((index) => ({
    image_url: product?.[`additional_image_${index}_url`],
    alt_text: `Contenido adicional ${index}`
  })).filter((item) => item.image_url);
}

additionalContentSlider?.addEventListener('click', (event) => {
  const direction = event.target.closest('[data-additional-direction]')?.dataset.additionalDirection;
  const thumbnail = event.target.closest('[data-additional-index]');
  if (thumbnail) {
    additionalContentImageIndex = Number(thumbnail.dataset.additionalIndex) || 0;
    renderAdditionalContentImage();
    return;
  }
  if (!direction || !additionalContentImages.length) return;
  const delta = direction === 'next' ? 1 : -1;
  additionalContentImageIndex = (additionalContentImageIndex + delta + additionalContentImages.length) % additionalContentImages.length;
  renderAdditionalContentImage();
});

additionalContentThumbnails?.addEventListener('click', (event) => {
  const thumbnail = event.target.closest('[data-additional-index]');
  if (!thumbnail) return;
  additionalContentImageIndex = Number(thumbnail.dataset.additionalIndex) || 0;
  renderAdditionalContentImage();
});

let additionalContentTouchStartX = 0;
additionalContentImage?.addEventListener('touchstart', (event) => {
  additionalContentTouchStartX = event.touches[0]?.clientX || 0;
}, { passive: true });
additionalContentImage?.addEventListener('touchend', (event) => {
  const delta = (event.changedTouches[0]?.clientX || 0) - additionalContentTouchStartX;
  if (Math.abs(delta) < 40 || additionalContentImages.length < 2) return;
  additionalContentImageIndex = (additionalContentImageIndex + (delta < 0 ? 1 : -1) + additionalContentImages.length) % additionalContentImages.length;
  renderAdditionalContentImage();
}, { passive: true });

document.addEventListener('keydown', (event) => {
  if (!descriptionModal || descriptionModal.hidden || !additionalContentImages.length) return;
  if (event.key === 'ArrowRight') {
    additionalContentImageIndex = (additionalContentImageIndex + 1) % additionalContentImages.length;
    renderAdditionalContentImage();
  }
  if (event.key === 'ArrowLeft') {
    additionalContentImageIndex = (additionalContentImageIndex - 1 + additionalContentImages.length) % additionalContentImages.length;
    renderAdditionalContentImage();
  }
});

function closeDescriptionModal() {
  if (descriptionModal) descriptionModal.hidden = true;
  closeImageLightbox();
}

function closeProductOverlays() {
  closeDescriptionModal();
  closeImageLightbox();
}

descriptionModal?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-description]')) closeDescriptionModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && descriptionModal && !descriptionModal.hidden) closeDescriptionModal();
});

document.getElementById('size-select')?.addEventListener('change', (event) => {
  if (selectionMessage) selectionMessage.hidden = true;
  selectedStock = Number(event.target.selectedOptions[0]?.dataset.stock || 0);
  selectedQuantity = Math.min(selectedQuantity, Math.min(MAX_QUANTITY, selectedStock || MAX_QUANTITY));
  quantityValue.textContent = String(selectedQuantity);
  updateOrderTotal();
});

// ==================== FUNCIONES DE MEDIA ====================
function bindThumbEvents() {
  thumbButtons.forEach((button) => {
    button.onclick = () => showProductMedia(button);
  });
}

function hideAllMedia() {
  if (threeViewer) threeViewer.style.display = 'none';
  if (imageViewer) imageViewer.style.display = 'none';
  if (videoViewer) {
    videoViewer.pause();
    videoViewer.style.display = 'none';
  }
}

function clearLoadedModel() {
  if (!shoeModel) return;
  scene.remove(shoeModel);
  shoeModel.traverse((child) => {
    if (!child.isMesh) return;
    child.geometry?.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => material?.dispose());
  });
  shoeModel = null;
}

function setActiveThumb(selectedElement) {
  thumbButtons.forEach((thumb) => {
    thumb.classList.remove('active');
    thumb.querySelector('.thumb-image-id')?.remove();
  });
  if (!selectedElement) return;
  selectedElement.classList.add('active');
  syncActiveThumbnailPosition(selectedElement);
}

function syncActiveThumbnailPosition(selectedElement) {
  if (!isMobileViewport() || !sliderThumbnails?.contains(selectedElement)) return;
  const railBounds = sliderThumbnails.getBoundingClientRect();
  const itemBounds = selectedElement.getBoundingClientRect();
  const targetLeft = sliderThumbnails.scrollLeft
    + itemBounds.left
    - railBounds.left
    - (sliderThumbnails.clientWidth - itemBounds.width) / 2;
  const maxScrollLeft = Math.max(0, sliderThumbnails.scrollWidth - sliderThumbnails.clientWidth);
  sliderThumbnails.scrollTo({
    left: Math.max(0, Math.min(targetLeft, maxScrollLeft)),
    behavior: 'smooth'
  });
}

function setSelectedProductImage(element, imageSrc) {
  if (!element || !imageSrc) return;
  if (selectionMessage) selectionMessage.hidden = true;
  const imageIndex = Number(element.dataset.imageIndex) || 1;
  selectedProductImage = {
    index: imageIndex,
    label: element.dataset.imageLabel || `Vista ${imageIndex}`,
    url: imageSrc
  };
  const badge = document.createElement('span');
  badge.className = 'thumb-image-id';
  element.appendChild(badge);
}

function show3D(element) {
  setActiveThumb(element);
  selectedProductImage = null;
  hideAllMedia();
  if (threeViewer) threeViewer.style.display = 'block';
}

function showImage(element, imageSrc) {
  setActiveThumb(element);
  setSelectedProductImage(element, imageSrc);
  hideAllMedia();
  if (imageViewer) {
    imageViewer.src = bustUrlCache(imageSrc);
    imageViewer.alt = selectedProductImage.label;
    applyImageVariantClass(imageViewer, imageSrc);
    imageViewer.style.display = 'block';
  }
}

function showProductMedia(button) {
  if (!button) return false;
  const mediaType = button.dataset.media;

  if (mediaType === '3d') {
    show3D(button);
    return true;
  }

  if (mediaType === 'video') {
    showVideo(button, button.dataset.videoSrc || '', button.dataset.posterSrc || '');
    return true;
  }

  if (mediaType === 'image' && button.dataset.imageSrc) {
    showImage(button, button.dataset.imageSrc);
    return true;
  }

  return false;
}

let viewerSwipeStartX = 0;
let viewerSwipeStartY = 0;
let viewerSwipeActive = false;
let ignoreViewerClickUntil = 0;
let thumbnailRailTouchStartX = 0;
let thumbnailRailTouchStartScrollLeft = 0;

function isMobileViewport() {
  return window.matchMedia('(max-width: 767px)').matches;
}

function showAdjacentProductMedia(direction) {
  const mediaButtons = thumbButtons.filter((button) => ['3d', 'video', 'image'].includes(button.dataset.media));
  if (mediaButtons.length < 2) return false;

  const activeIndex = mediaButtons.findIndex((button) => button.classList.contains('active'));
  const nextIndex = activeIndex < 0
    ? (direction > 0 ? 0 : mediaButtons.length - 1)
    : (activeIndex + direction + mediaButtons.length) % mediaButtons.length;
  return showProductMedia(mediaButtons[nextIndex]);
}

viewerCard?.addEventListener('touchstart', (event) => {
  if (!isMobileViewport() || event.touches.length !== 1) return;
  viewerSwipeStartX = event.touches[0].clientX;
  viewerSwipeStartY = event.touches[0].clientY;
  viewerSwipeActive = true;
}, { passive: true });

viewerCard?.addEventListener('touchend', (event) => {
  if (!isMobileViewport() || !viewerSwipeActive) return;
  const touch = event.changedTouches[0];
  const deltaX = touch.clientX - viewerSwipeStartX;
  const deltaY = touch.clientY - viewerSwipeStartY;
  viewerSwipeStartX = 0;
  viewerSwipeStartY = 0;
  viewerSwipeActive = false;

  if (Math.abs(deltaX) < 45 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
  if (showAdjacentProductMedia(deltaX < 0 ? 1 : -1)) {
    ignoreViewerClickUntil = Date.now() + 450;
  }
}, { passive: true });

viewerCard?.addEventListener('touchcancel', () => {
  viewerSwipeStartX = 0;
  viewerSwipeStartY = 0;
  viewerSwipeActive = false;
}, { passive: true });

function wrapThumbnailRail(direction, startedAtEdge) {
  if (!sliderThumbnails || !isMobileViewport()) return;
  const maxScrollLeft = sliderThumbnails.scrollWidth - sliderThumbnails.clientWidth;
  if (maxScrollLeft <= 0 || !startedAtEdge) return;

  if (direction < 0) {
    sliderThumbnails.scrollLeft = 0;
  } else if (direction > 0) {
    sliderThumbnails.scrollLeft = maxScrollLeft;
  }
}

sliderThumbnails?.addEventListener('touchstart', (event) => {
  if (!isMobileViewport() || event.touches.length !== 1) return;
  thumbnailRailTouchStartX = event.touches[0].clientX;
  thumbnailRailTouchStartScrollLeft = sliderThumbnails.scrollLeft;
}, { passive: true });

sliderThumbnails?.addEventListener('touchend', (event) => {
  if (!isMobileViewport() || !thumbnailRailTouchStartX) return;
  const deltaX = event.changedTouches[0].clientX - thumbnailRailTouchStartX;
  const startScrollLeft = thumbnailRailTouchStartScrollLeft;
  thumbnailRailTouchStartX = 0;
  thumbnailRailTouchStartScrollLeft = 0;
  if (Math.abs(deltaX) < 25) return;

  const maxScrollLeft = sliderThumbnails.scrollWidth - sliderThumbnails.clientWidth;
  const startedAtEdge = deltaX < 0
    ? startScrollLeft >= maxScrollLeft - 8
    : startScrollLeft <= 8;
  wrapThumbnailRail(deltaX, startedAtEdge);
}, { passive: true });

sliderThumbnails?.addEventListener('touchcancel', () => {
  thumbnailRailTouchStartX = 0;
  thumbnailRailTouchStartScrollLeft = 0;
}, { passive: true });

function openImageLightbox(image = imageViewer) {
  if (!image?.src || !imageLightbox || !imageLightboxView) return;
  imageLightboxView.src = image.src;
  imageLightboxView.alt = image.alt || 'Imagen ampliada del producto';
  applyImageVariantClass(imageLightboxView, image.src);
  imageLightbox.hidden = false;
}

function closeImageLightbox() {
  if (imageLightbox) imageLightbox.hidden = true;
}

imageViewer?.addEventListener('click', (event) => {
  if (Date.now() < ignoreViewerClickUntil) {
    event.preventDefault();
    return;
  }
  openImageLightbox();
});
videoViewer?.addEventListener('click', (event) => {
  if (Date.now() < ignoreViewerClickUntil) {
    event.preventDefault();
    return;
  }
  if (videoViewer.paused) videoViewer.play().catch(() => {});
  else videoViewer.pause();
});
additionalContentImage?.addEventListener('click', (event) => {
  event.stopPropagation();
  openImageLightbox(additionalContentImage);
});
imageLightbox?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-lightbox]')) closeImageLightbox();
});
document.querySelectorAll('[data-close-lightbox]').forEach((closeTrigger) => {
  closeTrigger.addEventListener('click', closeImageLightbox);
});
imageLightboxView?.addEventListener('click', (event) => event.stopPropagation());

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && imageLightbox && !imageLightbox.hidden) closeImageLightbox();
});

window.addEventListener('pagehide', closeProductOverlays);

function showVideo(element, videoSrc, posterSrc) {
  setActiveThumb(element);
  selectedProductImage = null;
  hideAllMedia();
  if (videoViewer) {
    videoViewer.muted = true;
    videoViewer.autoplay = true;
    videoViewer.loop = true;
    videoViewer.setAttribute('muted', '');
    videoViewer.setAttribute('autoplay', '');
    videoViewer.setAttribute('loop', '');
    videoViewer.src = bustUrlCache(videoSrc);
    videoViewer.poster = posterSrc ? bustUrlCache(posterSrc) : '';
    videoViewer.style.display = 'block';
    videoViewer.load();
    videoViewer.play().catch(() => {});
  }
}

// ==================== CANTIDAD ====================
function updateQuantity(nextValue) {
  selectedQuantity = Math.min(MAX_QUANTITY, selectedStock || MAX_QUANTITY, Math.max(MIN_QUANTITY, nextValue));
  quantityValue.textContent = String(selectedQuantity);
  updateOrderTotal();
}

quantityButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const delta = button.dataset.action === 'increment' ? 1 : -1;
    updateQuantity(selectedQuantity + delta);
  });
});

// ==================== TIMER DE PROMO ====================
const daysEl = document.getElementById('promo-days');
const hoursEl = document.getElementById('promo-hours');
const minutesEl = document.getElementById('promo-minutes');
const secondsEl = document.getElementById('promo-seconds');
function updatePromoTimer() {
  const durationSeconds = Math.max(1, Math.floor(Number(currentProduct?.promo_duration_seconds) || 1));
  let startedAt = Date.parse(currentProduct?.promo_started_at || '');
  if (!Number.isFinite(startedAt)) {
    startedAt = Date.now();
    if (currentProduct) currentProduct.promo_started_at = new Date(startedAt).toISOString();
  }

  // La promoción se repite en ciclos con la duración definida en Administración.
  // Ejemplo: una promoción de 3 días vuelve a iniciar en 3 días al terminar cada ciclo.
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const remainingSeconds = durationSeconds - (elapsedSeconds % durationSeconds);
  const days = String(Math.floor(remainingSeconds / 86400)).padStart(2, '0');
  const hours = String(Math.floor((remainingSeconds % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(remainingSeconds % 60).padStart(2, '0');

  if (daysEl) daysEl.textContent = days;
  if (hoursEl) hoursEl.textContent = hours;
  if (minutesEl) minutesEl.textContent = minutes;
  if (secondsEl) secondsEl.textContent = seconds;
}

updatePromoTimer();
setInterval(updatePromoTimer, 1000);

// ==================== WhatsApp ====================
async function registerCartOrder(orderData) {
  const response = await fetch(`${API_URL}/orders/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: cart.map((item) => ({
        product_id: item.productId,
        size_id: item.sizeId,
        quantity: item.quantity,
        total_price: (Number(item.price) || 0) * (Number(item.quantity) || 0)
      })),
      customer_name: orderData.customerName,
      customer_phone: orderData.customerPhone,
      customer_email: orderData.customerEmail,
      city: orderData.city,
      shipping_address: orderData.shippingAddress
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `No se pudo registrar el pedido (HTTP ${response.status})`);
  }
  return data.order_numbers || [];
}

const orderModal = document.getElementById('order-modal');
const orderForm = document.getElementById('order-form');
const orderFormMessage = document.getElementById('order-form-message');
const orderChatButton = document.getElementById('order-chat-button');

renderCart();

window.addEventListener('storage', (event) => {
  if (event.key !== CART_STORAGE_KEY) return;
  cart = loadCart();
  renderCart();
});

window.addEventListener('pageshow', () => {
  cart = loadCart();
  renderCart();
});

function closeOrderModal() {
  if (orderModal) orderModal.hidden = true;
  if (orderFormMessage) orderFormMessage.textContent = '';
}

function openOrderModal() {
  if (orderForm) orderForm.hidden = false;
  const orderTitle = document.getElementById('order-dialog-title');
  if (orderTitle) orderTitle.textContent = 'Datos de entrega';
  if (orderModal) orderModal.hidden = false;
}

function openCartSection() {
  renderCart();
  if (!cartSection) return;
  cartSection.hidden = false;
  cartSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeCartSection() {
  if (cartSection) cartSection.hidden = true;
}

function buildWhatsAppMessage(orderData) {
  const storeTypeConfig = getStoreTypeConfig();
  const lines = cart.map((item) =>
    `🛍️ *${item.name}*\n` +
    `🏷️ *Referencia:* ${item.slug}\n` +
    `${storeTypeConfig.orderLabel === 'Talla' ? '👕' : '📦'} *${storeTypeConfig.orderLabel}:* ${item.sizeLabel}\n` +
    `🔢 *Cantidad:* ${item.quantity}\n` +
    `💰 *Subtotal:* ${formatCartMoney((Number(item.price) || 0) * item.quantity, item.currency)}`
  ).join('\n\n');
  return `¡Hola! 👋 Me gustaría solicitar este pedido, por favor. 🛍️\n\n` +
    lines + '\n\n' +
    `🧾 *Total:* ${formatCartMoney(getCartTotal(), cart[0]?.currency)}\n\n` +
    `👤 *Nombre:* ${orderData.customerName}\n` +
    `📱 *Teléfono:* ${orderData.customerPhone}\n` +
    `✉️ *Correo:* ${orderData.customerEmail}\n` +
    `🏙️ *Ciudad:* ${orderData.city}\n` +
    `📍 *Dirección de envío:* ${orderData.shippingAddress}\n\n` +
    `¿Podrían confirmar la disponibilidad y ayudarme con el pedido? 🙏`;
}

document.getElementById('btn-whatsapp')?.addEventListener('click', () => {
  addCurrentProductToCart();
});

cartButton?.addEventListener('click', () => {
  window.location.href = 'cart.html';
});

headerCartButton?.addEventListener('click', () => {
  window.location.href = 'cart.html';
});

function closeAdminLoginModal() {
  if (adminLoginModal) adminLoginModal.hidden = true;
  if (adminLoginMessage) adminLoginMessage.textContent = '';
  adminLoginForm?.reset();
}

function getAdminPanelUrl() {
  // Cuando la vitrina se abre desde Live Server u otro puerto local, la cookie
  // administrativa pertenece a la API. El panel debe abrirse en ese mismo
  // origen para que el navegador pueda enviar la sesión.
  if (/^https?:\/\//i.test(API_URL)) {
    const apiUrl = new URL(API_URL);
    apiUrl.pathname = apiUrl.pathname.replace(/\/api\/?$/, '/') + 'admin.html';
    apiUrl.search = '';
    apiUrl.hash = '';
    return apiUrl.toString();
  }
  return 'admin.html';
}

async function requestAdminAccess() {
  if (!adminLoginModal) return;
  try {
    const response = await fetch(`${API_URL}/admin/auth/me`, { credentials: 'include' });
    if (response.ok) {
      window.location.assign(getAdminPanelUrl());
      return;
    }
  } catch {
    // Si la comprobación falla, se muestra el formulario para que el usuario pueda reintentar.
  }

  adminLoginModal.hidden = false;
  adminLoginForm?.querySelector('input[name="email"]')?.focus();
}

if (new URLSearchParams(window.location.search).get('admin-login') === '1') {
  const adminLoginUrl = new URL(window.location.href);
  adminLoginUrl.searchParams.delete('admin-login');
  window.history.replaceState({}, '', adminLoginUrl);
  requestAdminAccess();
}

adminLoginModal?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-admin-login]')) closeAdminLoginModal();
});

adminLoginForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitButton = adminLoginForm.querySelector('button[type="submit"]');
  const formData = new FormData(adminLoginForm);
  submitButton.disabled = true;
  adminLoginMessage.textContent = 'Validando credenciales...';
  try {
    const response = await fetch(`${API_URL}/admin/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: String(formData.get('email') || '').trim(),
        password: String(formData.get('password') || '')
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo iniciar sesión');
    window.location.assign(getAdminPanelUrl());
  } catch (error) {
    adminLoginMessage.textContent = error.message || 'No se pudo iniciar sesión';
  } finally {
    submitButton.disabled = false;
  }
});

closeCartSectionButton?.addEventListener('click', closeCartSection);

cartSummary?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-cart-section]')) {
    closeCartSection();
    return;
  }
  const actionButton = event.target.closest('[data-cart-action]');
  if (!actionButton) return;
  const index = Number(actionButton.dataset.cartIndex);
  const item = cart[index];
  if (!item) return;
  if (actionButton.dataset.cartAction === 'remove') cart.splice(index, 1);
  if (actionButton.dataset.cartAction === 'decrease') item.quantity -= 1;
  if (actionButton.dataset.cartAction === 'increase') item.quantity = Math.min(MAX_QUANTITY, item.quantity + 1);
  cart = cart.filter((cartItem) => cartItem.quantity > 0);
  saveCart();
});

cartSummary?.addEventListener('click', (event) => {
  if (!event.target.closest('[data-open-checkout]')) return;
  if (!cart.length) return;
  openOrderModal();
  document.getElementById('customer-name')?.focus();
});

orderModal?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-order-modal]')) closeOrderModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && orderModal && !orderModal.hidden) closeOrderModal();
});

orderForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(orderForm);
  const orderData = {
    customerName: String(formData.get('customer_name') || '').trim(),
    customerPhone: String(formData.get('customer_phone') || '').trim(),
    customerEmail: String(formData.get('customer_email') || '').trim().toLowerCase(),
    city: String(formData.get('shipping_city') || '').trim(),
    shippingAddress: String(formData.get('shipping_address') || '').trim(),
  };

  const cityPattern = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]{1,79}$/;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (orderData.customerName.length < 2) {
    orderFormMessage.textContent = 'Escribe tu nombre completo.';
    document.getElementById('customer-name')?.focus();
    return;
  }
  if (!/^\d{10}$/.test(orderData.customerPhone)) {
    orderFormMessage.textContent = 'Ingresa un número de teléfono de exactamente 10 dígitos.';
    document.getElementById('customer-phone')?.focus();
    return;
  }
  if (!emailPattern.test(orderData.customerEmail) || orderData.customerEmail.length > 160) {
    orderFormMessage.textContent = 'Ingresa un correo electrónico válido, por ejemplo: tu-correo@ejemplo.com.';
    document.getElementById('customer-email')?.focus();
    return;
  }
  if (!cityPattern.test(orderData.city)) {
    orderFormMessage.textContent = 'Ingresa una ciudad válida.';
    document.getElementById('shipping-city')?.focus();
    return;
  }
  if (orderData.shippingAddress.length < 8) {
    orderFormMessage.textContent = 'Escribe una dirección de envío completa.';
    document.getElementById('shipping-address')?.focus();
    return;
  }

  orderChatButton.disabled = true;
  orderFormMessage.textContent = 'Guardando pedido...';
  try {
    if (!cart.length) {
      orderFormMessage.textContent = 'Agrega al menos un producto al carrito.';
      return;
    }
    await registerCartOrder(orderData);
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(buildWhatsAppMessage(orderData))}`;
    closeOrderModal();
    orderForm.reset();
    cart = [];
    saveCart();
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  } catch (error) {
    orderFormMessage.textContent = error.message || 'No se pudo guardar el pedido. Intenta nuevamente.';
  } finally {
    orderChatButton.disabled = false;
  }
});

// ==================== ANIMATION LOOP ====================
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

// ==================== RESIZE ====================
window.addEventListener('resize', () => {
  camera.aspect = threeViewer.clientWidth / threeViewer.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(threeViewer.clientWidth, threeViewer.clientHeight);
});

// ==================== INICIALIZAR ====================
window.addEventListener('DOMContentLoaded', () => {
  console.log('Iniciando la vitrina con API...');
  updateStoreVisitors();
  loadWhatsAppSettings();
  loadStoreSettings();
  initializeProductFromAPI();
});

// Health check
fetch(`${API_URL}/health`)
  .then(r => r.json())
  .then(data => console.log('✅ API conectada:', data.status))
  .catch(e => console.warn('⚠️ API no disponible (¿olviste ejecutar npm start en backend?)', e));
