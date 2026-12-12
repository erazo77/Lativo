const API_URL = window.getApiUrl();
const CART_STORAGE_KEY = 'store-cart';
const MAX_QUANTITY = 12;
let cart = loadCart();
let whatsappNumber = '573000000000';

const cartItems = document.getElementById('cart-items');
const cartStoreName = document.getElementById('cart-store-name');
const cartStoreLogo = document.getElementById('cart-store-logo');
const cartBrandFallback = document.getElementById('cart-brand-fallback');
const cartHeaderCount = document.getElementById('cart-header-count');
const navCartCount = document.getElementById('header-cart-count');
const clearCartButton = document.getElementById('clear-cart');
const checkoutButton = document.getElementById('checkout-button');
const checkoutSection = document.getElementById('checkout-section');
const closeCheckoutButton = document.getElementById('close-checkout');
const orderForm = document.getElementById('order-form');
const orderFormMessage = document.getElementById('order-form-message');
const orderChatButton = document.getElementById('order-chat-button');
const notification = document.getElementById('cart-page-notification');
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
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  renderCart();
}

async function removeUnavailableCartItems() {
  try {
    const response = await fetch(`${API_URL}/products`, { cache: 'no-store' });
    const products = await response.json();
    if (!response.ok || !Array.isArray(products)) return;
    const activeProductIds = new Set(products.map((product) => String(product.id)));
    const previousCount = cart.length;
    cart = cart.filter((item) => activeProductIds.has(String(item.productId)));
    if (cart.length !== previousCount) {
      saveCart();
      showNotification('Se retiró del carrito un producto que ya no está disponible.');
    }
  } catch (error) {
    console.warn('No se pudo verificar la disponibilidad del carrito:', error.message);
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const basePath = API_URL.replace('/api', '');
  return `${basePath}/${String(url).replace(/^\/+/, '')}`;
}

function formatMoney(value, currency = 'COP') {
  const normalizedCurrency = ['COP', 'USD', 'EUR'].includes(currency) ? currency : 'COP';
  return new Intl.NumberFormat(normalizedCurrency === 'USD' ? 'en-US' : normalizedCurrency === 'EUR' ? 'de-DE' : 'es-CO', {
    style: 'currency',
    currency: normalizedCurrency,
    minimumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2,
    maximumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2
  }).format(Number(value) || 0);
}

function getItemCount() {
  return cart.reduce((total, item) => total + Number(item.quantity || 0), 0);
}

function getSubtotal() {
  return cart.reduce((total, item) => total + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);
}

function getShippingSummary() {
  const freeShippingItems = cart.filter((item) => item.freeShipping);
  if (!freeShippingItems.length) return '<span>Se confirma por WhatsApp</span>';
  if (freeShippingItems.length === cart.length) {
    return '<span class="free-shipping-label"><span aria-hidden="true">🚚</span> Envío gratis</span>';
  }
  return '<span class="shipping-by-product">Envío gratis en productos seleccionados</span>';
}

function showNotification(message) {
  if (!notification) return;
  notification.textContent = message;
  notification.hidden = false;
  window.clearTimeout(showNotification.timeoutId);
  showNotification.timeoutId = window.setTimeout(() => { notification.hidden = true; }, 2600);
}

function renderCart() {
  const itemCount = getItemCount();
  const subtotal = getSubtotal();
  const currency = cart[0]?.currency || 'COP';
  document.getElementById('summary-items').textContent = String(itemCount);
  document.getElementById('summary-subtotal').textContent = formatMoney(subtotal, currency);
  document.getElementById('summary-total').textContent = formatMoney(subtotal, currency);
  document.getElementById('summary-shipping').innerHTML = getShippingSummary();
  cartHeaderCount.textContent = itemCount ? `${itemCount} artículo${itemCount === 1 ? '' : 's'} en tu carrito` : 'Tu carrito está vacío';
  if (navCartCount) navCartCount.textContent = String(itemCount);
  clearCartButton.hidden = !cart.length;
  checkoutButton.disabled = !cart.length;

  if (!cart.length) {
    cartItems.innerHTML = `
      <div class="cart-page-empty">
        <span class="cart-empty-icon" aria-hidden="true">🛒</span>
        <h3>Tu carrito está vacío</h3>
        <p>Explora la tienda y agrega los productos que quieras comprar.</p>
      </div>`;
    checkoutSection.hidden = true;
    return;
  }

  cartItems.innerHTML = cart.map((item, index) => `
    <article class="cart-page-item">
      <div class="cart-page-item-media">
        ${item.imageUrl ? `<img src="${escapeHtml(resolveMediaUrl(item.imageUrl))}" alt="${escapeHtml(item.name)} - ${escapeHtml(item.imageLabel || 'Vista seleccionada')}">` : '<span aria-hidden="true">--</span>'}
      </div>
      <div class="cart-page-item-details">
        <div class="cart-page-item-heading">
          <div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.slug || 'Sin referencia')}</p><p>${escapeHtml(item.sizeLabel || 'Sin talla')}</p><p>Estilo: ${escapeHtml(item.imageLabel || `Vista ${item.imageIndex || 1}`)}</p><span class="cart-item-shipping ${item.freeShipping ? 'is-free' : 'is-pending'}">${item.freeShipping ? '<span aria-hidden="true">🚚</span> Envío gratis' : 'Envío por confirmar'}</span></div>
          <strong>${formatMoney(Number(item.price) * item.quantity, item.currency)}</strong>
        </div>
        <div class="cart-page-item-footer">
          <span>${formatMoney(item.price, item.currency)} por unidad</span>
          <div class="cart-page-quantity" aria-label="Cantidad de ${escapeHtml(item.name)}">
            <button type="button" data-action="decrease" data-index="${index}" aria-label="Disminuir cantidad">−</button>
            <strong>${item.quantity}</strong>
            <button type="button" data-action="increase" data-index="${index}" aria-label="Aumentar cantidad">+</button>
          </div>
          <button type="button" class="cart-page-remove" data-action="remove" data-index="${index}">Eliminar</button>
        </div>
      </div>
    </article>`).join('');
}

async function loadSettings() {
  try {
    const [storeResponse, whatsappResponse] = await Promise.all([
      fetch(`${API_URL}/settings/store`),
      fetch(`${API_URL}/settings/whatsapp`)
    ]);
    const storeData = await storeResponse.json().catch(() => ({}));
    const whatsappData = await whatsappResponse.json().catch(() => ({}));
    if (storeData.storeName) {
      cartStoreName.textContent = storeData.storeName;
      document.title = `Carrito | ${storeData.storeName}`;
    }
    if (storeData.storeLogoUrl && cartStoreLogo) {
      cartStoreLogo.src = resolveMediaUrl(storeData.storeLogoUrl);
      cartStoreLogo.alt = `Logo de ${storeData.storeName || 'la tienda'}`;
      cartStoreLogo.hidden = false;
      if (cartBrandFallback) cartBrandFallback.hidden = true;
      cartStoreLogo.addEventListener('error', () => {
        cartStoreLogo.hidden = true;
        if (cartBrandFallback) cartBrandFallback.hidden = false;
      }, { once: true });
    }
    const number = String(whatsappData.number || '').replace(/\D/g, '');
    if (/^\d{8,15}$/.test(number)) whatsappNumber = number;
  } catch (error) {
    console.warn('No se pudo cargar la configuración de la tienda:', error.message);
  }
}

function openCheckout() {
  if (!cart.length) return;
  checkoutSection.hidden = false;
  checkoutSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('customer-name')?.focus();
}

function closeCheckout() {
  checkoutSection.hidden = true;
  orderFormMessage.textContent = '';
}

function buildWhatsAppMessage(orderData) {
  const lines = cart.map((item) =>
    `🛍️ *${item.name}*\n` +
    `🏷️ *Referencia:* ${item.slug || 'Sin referencia'}\n` +
    `🖼️ *Estilo seleccionado:* ${item.imageLabel || `Vista ${item.imageIndex || 1}`}\n` +
    (item.imageUrl ? `🔗 *Imagen:* ${resolveMediaUrl(item.imageUrl)}\n` : '') +
    `📦 *Variante:* ${item.sizeLabel || 'Sin especificar'}\n` +
    `🔢 *Cantidad:* ${item.quantity}\n` +
    `💰 *Subtotal:* ${formatMoney(Number(item.price) * item.quantity, item.currency)}`
  ).join('\n\n');
  return `¡Hola! 👋 Me gustaría solicitar este pedido.\n\n${lines}\n\n` +
    `🧾 *Total:* ${formatMoney(getSubtotal(), cart[0]?.currency)}\n\n` +
    `👤 *Nombre:* ${orderData.name}\n📱 *Teléfono:* ${orderData.phone}\n✉️ *Correo:* ${orderData.email}\n` +
    `🏙️ *Ciudad:* ${orderData.city}\n📍 *Dirección:* ${orderData.address}`;
}

async function registerOrder(orderData) {
  const response = await fetch(`${API_URL}/orders/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: cart.map((item) => ({ product_id: item.productId, size_id: item.sizeId, quantity: item.quantity })),
      customer_name: orderData.name,
      customer_phone: orderData.phone,
      customer_email: orderData.email,
      city: orderData.city,
      shipping_address: orderData.address
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo registrar el pedido');
}

cartItems.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const item = cart[Number(button.dataset.index)];
  if (!item) return;
  if (button.dataset.action === 'remove') cart.splice(Number(button.dataset.index), 1);
  if (button.dataset.action === 'decrease') item.quantity -= 1;
  if (button.dataset.action === 'increase') item.quantity = Math.min(MAX_QUANTITY, item.quantity + 1);
  cart = cart.filter((cartItem) => cartItem.quantity > 0);
  saveCart();
});

clearCartButton.addEventListener('click', () => {
  cart = [];
  saveCart();
  showNotification('El carrito fue vaciado.');
});
checkoutButton.addEventListener('click', openCheckout);
closeCheckoutButton.addEventListener('click', closeCheckout);
checkoutSection.addEventListener('click', (event) => {
  if (event.target === checkoutSection) closeCheckout();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !checkoutSection.hidden) closeCheckout();
});

orderForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(orderForm);
  const orderData = {
    name: String(formData.get('customer_name') || '').trim(),
    phone: String(formData.get('customer_phone') || '').trim(),
    email: String(formData.get('customer_email') || '').trim().toLowerCase(),
    city: String(formData.get('shipping_city') || '').trim(),
    address: String(formData.get('shipping_address') || '').trim()
  };
  const cityPattern = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]{1,79}$/;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (orderData.name.length < 2 || !/^\d{10}$/.test(orderData.phone) || !emailPattern.test(orderData.email) || !cityPattern.test(orderData.city) || orderData.address.length < 8) {
    orderFormMessage.textContent = 'Completa correctamente todos los datos de entrega.';
    return;
  }
  orderChatButton.disabled = true;
  orderFormMessage.textContent = 'Guardando pedido...';
  try {
    await registerOrder(orderData);
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(buildWhatsAppMessage(orderData))}`;
    localStorage.removeItem(CART_STORAGE_KEY);
    cart = [];
    window.location.href = whatsappUrl;
  } catch (error) {
    orderFormMessage.textContent = error.message || 'No se pudo registrar el pedido.';
  } finally {
    orderChatButton.disabled = false;
  }
});

renderCart();
loadSettings();
removeUnavailableCartItems();
