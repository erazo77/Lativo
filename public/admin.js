const API_URL = window.getApiUrl();
const fetchWithCredentials = (input, options = {}) => window.fetch(input, { ...options, credentials: 'include' });
const fetch = fetchWithCredentials;
const form = document.getElementById('product-form');
const table = document.getElementById('products-table');
const status = document.getElementById('catalog-status');
const message = document.getElementById('form-message');
const cancelEdit = document.getElementById('cancel-edit');
const imageFilesInput = document.getElementById('image-files');
const imagePreviews = document.getElementById('image-previews');
const additionalImageFilesInput = document.getElementById('additional-image-files');
const additionalImagePreviews = document.getElementById('additional-image-previews');
const additionalContentTextInput = document.getElementById('additional-content-text');
const videoFileInput = document.getElementById('video-file');
const videoPreview = document.getElementById('video-preview');
const modelFileInput = document.getElementById('model_file');
const modelPreview = document.getElementById('model-preview');
const notificationModal = document.getElementById('notification-modal');
const notificationTitle = document.getElementById('notification-title');
const notificationText = document.getElementById('notification-text');
const notificationLabel = document.getElementById('notification-label');
const notificationIcon = document.getElementById('notification-icon');
const deleteModal = document.getElementById('delete-modal');
const deleteProductName = document.getElementById('delete-product-name');
const deleteDescription = document.getElementById('delete-description');
const deleteImpact = document.getElementById('delete-impact');
const deleteCancel = document.getElementById('delete-cancel');
const deleteConfirm = document.getElementById('delete-confirm');
const actionModal = document.getElementById('action-modal');
const actionTitle = document.getElementById('action-title');
const actionText = document.getElementById('action-text');
const actionCancel = document.getElementById('action-cancel');
const actionConfirm = document.getElementById('action-confirm');
const providerModal = document.getElementById('provider-modal');
const providerModalContent = document.getElementById('provider-modal-content');
const providerModalClose = document.getElementById('provider-modal-close');
const submitButton = form.querySelector('button[type="submit"]');
const sizesGrid = document.getElementById('sizes-grid');
const sizesStatus = document.getElementById('sizes-status');
const whatsappNumberInput = document.getElementById('whatsapp-number');
const storeSettingsForm = document.getElementById('settings-form');
const storeNameInput = document.getElementById('store-name');
const storeLogoFileInput = document.getElementById('store-logo-file');
const removeStoreLogoInput = document.getElementById('remove-store-logo');
const storeLogoPreview = document.getElementById('store-logo-preview');
const adminStoreName = document.getElementById('admin-store-name');
const adminStoreLogo = document.getElementById('admin-store-logo');
const adminStoreLogoFallback = document.getElementById('admin-store-logo-fallback');
const adminPageTitle = document.getElementById('admin-page-title');
const adminLogoutButton = document.getElementById('admin-logout');
const adminCreateForm = document.getElementById('admin-create-form');
const adminCreateMessage = document.getElementById('admin-create-message');
const productCurrencyInput = document.getElementById('product-currency');
const promoDaysInput = document.getElementById('promo-days');
const promoHoursInput = document.getElementById('promo-hours');
const promoMinutesInput = document.getElementById('promo-minutes');
const promoSecondsInput = document.getElementById('promo-seconds');
const promoPercentageInput = document.getElementById('promo-percentage');
const freeShippingInput = document.getElementById('free-shipping');
const promoEnabledInput = document.getElementById('promo-enabled');
const storeSettingsMessage = document.getElementById('store-settings-message');
const saveStoreSettingsButton = document.getElementById('save-settings');
const storeTypeInput = document.getElementById('store-type');
const storeTypeControl = document.getElementById('store-type-control');
const sizesLegend = document.getElementById('sizes-legend');
const productCategoryFilter = document.getElementById('product-category-filter');
const productSearchInput = document.getElementById('product-search');
const adminLayout = document.querySelector('.admin-layout');
const adminNavLinks = document.querySelectorAll('[data-admin-section]');
const adminPanels = document.querySelectorAll('[data-admin-panel]');
const reviewsTable = document.getElementById('reviews-admin-table');
const reviewsStatus = document.getElementById('reviews-admin-status');
const reviewsStatusFilter = document.getElementById('reviews-status-filter');
const refreshReviewsButton = document.getElementById('refresh-reviews');
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function isSupportedImageFile(file) {
  const extension = `.${String(file?.name || '').split('.').pop().toLowerCase()}`;
  return IMAGE_EXTENSIONS.includes(extension) || IMAGE_MIME_TYPES.includes(file?.type || '');
}

function clearPendingImageSelection() {
  selectedImageFiles = [];
  selectedAdditionalImageFiles = [];
  imageFilesInput.value = '';
  additionalImageFilesInput.value = '';
  renderImagePreviews();
  renderAdditionalImagePreviews();
}

function setActiveAdminSection(section) {
  const validSections = ['products', 'orders', 'reviews', 'settings'];
  const activeSection = validSections.includes(section) ? section : 'products';

  adminPanels.forEach((panel) => {
    panel.hidden = panel.dataset.adminPanel !== activeSection;
  });
  adminNavLinks.forEach((link) => {
    const isActive = link.dataset.adminSection === activeSection;
    link.classList.toggle('is-active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  adminLayout?.classList.toggle('show-orders', activeSection === 'orders');
  adminLayout?.classList.toggle('show-reviews', activeSection === 'reviews');
  adminLayout?.classList.toggle('show-settings', activeSection === 'settings');
}

adminNavLinks.forEach((link) => {
  link.addEventListener('click', () => {
    const section = link.dataset.adminSection;
    setActiveAdminSection(section);
    history.replaceState(null, '', `#${section}`);
  });
});

window.addEventListener('hashchange', () => {
  setActiveAdminSection(window.location.hash.slice(1));
});

function isPromoEnabled(value) {
  return value === true || value === 1 || value === '1';
}

function splitPromoDuration(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return {
    days: Math.floor(safeSeconds / 86400),
    hours: Math.floor((safeSeconds % 86400) / 3600),
    minutes: Math.floor((safeSeconds % 3600) / 60),
    seconds: safeSeconds % 60
  };
}

function setPromoDurationInputs(totalSeconds) {
  const duration = splitPromoDuration(totalSeconds);
  promoDaysInput.value = duration.days;
  promoHoursInput.value = duration.hours;
  promoMinutesInput.value = duration.minutes;
  promoSecondsInput.value = duration.seconds;
}
const ordersTable = document.getElementById('orders-table');
const ordersStatus = document.getElementById('orders-status');
const ordersStatusFilter = document.getElementById('orders-status-filter');
const refreshOrdersButton = document.getElementById('refresh-orders');
const notificationStorageKey = 'admin-notification';
let productPendingDeletion = null;
let productDeletionImpact = null;
let actionConfirmationResolver = null;
let productBeingEdited = null;
let products = [];
let selectedImageFiles = [];
let selectedAdditionalImageFiles = [];
let selectedVideoFile = null;
let currentStoreType = 'shoes';
let currentStoreLogoUrl = '';
let providerModalTrigger = null;
const STORE_TYPE_CONFIG = {
  shoes: { label: 'Zapatillas', stockLabel: 'Tallas disponibles y stock', statusUnit: 'pares', orderLabel: 'Talla', values: ['35', '36', '37', '38', '39', '40', '41', '42'] },
  shirts: { label: 'Playeras', stockLabel: 'Tallas de playera y stock', statusUnit: 'unidades', orderLabel: 'Talla', values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  pants: { label: 'Pantalones', stockLabel: 'Tallas de pantalón y stock', statusUnit: 'unidades', orderLabel: 'Talla', values: ['28', '30', '32', '34', '36', '38', '40', '42'] },
  tech: { label: 'Tecnología', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  fashion: { label: 'Moda y accesorios', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  electronics: { label: 'Electrónica', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  computers: { label: 'Computación', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  phones: { label: 'Celulares y tablets', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  audio: { label: 'Audio', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  home: { label: 'Hogar', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  furniture: { label: 'Muebles', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  appliances: { label: 'Electrodomésticos', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  beauty: { label: 'Belleza y cuidado personal', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  health: { label: 'Salud', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  sports: { label: 'Deportes y fitness', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  toys: { label: 'Juguetes y juegos', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  baby: { label: 'Bebés y niños', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  automotive: { label: 'Automóviles y motocicletas', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  tools: { label: 'Herramientas', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  pets: { label: 'Mascotas', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  groceries: { label: 'Alimentos y bebidas', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  books: { label: 'Libros y papelería', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  office: { label: 'Oficina', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  jewelry: { label: 'Joyería y relojes', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  garden: { label: 'Jardín', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  travel: { label: 'Viajes', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  services: { label: 'Servicios', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] },
  other: { label: 'Otros', stockLabel: 'Unidades disponibles', statusUnit: 'unidades', orderLabel: 'Unidad', values: ['unidad'] }
};
const orderStatusLabels = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  shipped: 'Enviado',
  completed: 'Completado',
  cancelled: 'Cancelado'
};

const fields = ['product_id', 'name', 'slug', 'price', 'currency', 'model_3d_url', 'description', 'provider_name', 'provider_product_url', 'provider_whatsapp', 'active'];

if (productCategoryFilter) {
  productCategoryFilter.innerHTML = '<option value="">Todas</option>' + Object.entries(STORE_TYPE_CONFIG)
    .map(([value, config]) => `<option value="${value}">${config.label}</option>`)
    .join('');
}

function getStoreTypeConfig(storeType = currentStoreType) {
  return STORE_TYPE_CONFIG[storeType] || STORE_TYPE_CONFIG.shoes;
}

function detectStoreTypeFromSizes(sizes = []) {
  const savedValues = [...new Set((sizes || []).map((size) => String(size.size_value || '').trim()).filter(Boolean))];
  if (!savedValues.length) return currentStoreType;
  const match = Object.entries(STORE_TYPE_CONFIG).find(([, config]) =>
    savedValues.every((value) => config.values.includes(value))
  );
  return match ? match[0] : currentStoreType;
}

function renderSizeInputs(storeType = currentStoreType, savedSizes = []) {
  currentStoreType = STORE_TYPE_CONFIG[storeType] ? storeType : 'shoes';
  const config = getStoreTypeConfig();
  const savedValues = new Map((savedSizes || []).map((size) => [String(size.size_value), Math.max(0, Number(size.stock) || 0)]));
  if (sizesLegend) sizesLegend.textContent = config.stockLabel;
  sizesGrid.innerHTML = config.values.map((size) => `
    <label>${currentStoreType === 'tech' ? 'Stock' : `Talla ${size}`}<input type="number" min="0" step="1" value="${savedValues.get(size) || 0}" data-size="${size}" aria-label="Stock ${currentStoreType === 'tech' ? 'de unidades' : `talla ${size}`}"></label>
  `).join('');
  updateSizesStatus([...sizesGrid.querySelectorAll('[data-size]')].map((input) => ({ stock: input.value })));
}

renderSizeInputs();

sizesGrid.addEventListener('input', () => {
  updateSizesStatus([...sizesGrid.querySelectorAll('[data-size]')].map((input) => ({ stock: input.value })));
});

function updateSizesStatus(sizes = []) {
  const configuredSizes = sizes.filter((size) => Number(size.stock) > 0);
  const totalStock = configuredSizes.reduce((total, size) => total + Number(size.stock), 0);
  if (!sizesStatus) return;
  sizesStatus.textContent = configuredSizes.length
    ? `${configuredSizes.length} opción(es) configurada(s) · ${totalStock} ${getStoreTypeConfig().statusUnit} en stock`
    : 'Sin opciones con stock guardado';
}

function createSlug(name) {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function showMessage(text, type = '', notification = {}) {
  const isFinalMessage = type === 'success' || type === 'error';
  message.textContent = isFinalMessage ? '' : text;
  message.className = `form-message ${isFinalMessage ? '' : type}`;
  if (isFinalMessage) showNotification(text, type, notification);
}

function showNotification(text, type, notification = {}) {
  if (!notificationModal) return;
  const title = notification.title || (type === 'error' ? 'No se pudo completar la operación' : 'Resultado de la operación');
  const label = notification.label || (type === 'error' ? 'Error' : 'Resultado');
  try {
    sessionStorage.setItem(notificationStorageKey, JSON.stringify({ text, type, title, label }));
  } catch (error) {
    console.warn('No se pudo persistir la notificación:', error.message);
  }
  notificationModal.hidden = false;
  notificationModal.classList.toggle('is-error', type === 'error');
  notificationLabel.textContent = label;
  notificationTitle.textContent = title;
  notificationText.textContent = text;
  notificationIcon.textContent = type === 'error' ? '!' : '✓';
}

function closeNotification() {
  try {
    sessionStorage.removeItem(notificationStorageKey);
  } catch (error) {
    console.warn('No se pudo limpiar la notificación persistida:', error.message);
  }
  notificationModal.hidden = true;
}

function openDeleteModal(product) {
  closeNotification();
  productPendingDeletion = product;
  productDeletionImpact = null;
  deleteProductName.textContent = product.name;
  deleteDescription.textContent = 'Esta acción elimina permanentemente todos los datos y archivos del producto.';
  deleteImpact.textContent = 'Pedidos relacionados: consultando… Carritos: se quitará al volver a cargar la tienda.';
  deleteConfirm.disabled = false;
  deleteConfirm.textContent = 'Eliminar definitivamente';
  deleteConfirm.classList.add('button-danger');
  deleteConfirm.classList.remove('button-primary');
  deleteModal.hidden = false;
  deleteConfirm.focus();
  loadProductDeletionImpact(product);
}

function closeDeleteModal() {
  deleteModal.hidden = true;
  productPendingDeletion = null;
  productDeletionImpact = null;
}

function formatDeleteImpact(impact) {
  const orderCount = Number(impact?.orderCount) || 0;
  const reviewCount = Number(impact?.reviewCount) || 0;
  const orderLabel = `${orderCount} pedido${orderCount === 1 ? '' : 's'}`;
  const reviewLabel = `${reviewCount} reseña${reviewCount === 1 ? '' : 's'}`;
  return {
    description: 'Esta acción elimina permanentemente todos los datos y archivos del producto.',
    impact: `Pedidos relacionados: ${orderLabel}. Carritos: se quitará al volver a cargar la tienda. También se borrarán ${reviewLabel}, tallas, imágenes, video y modelo o render 3D.`,
    confirmLabel: 'Eliminar definitivamente'
  };
}

function renderProductDeletionImpact(impact) {
  const presentation = formatDeleteImpact(impact);
  deleteDescription.textContent = presentation.description;
  deleteImpact.textContent = presentation.impact;
  deleteConfirm.textContent = presentation.confirmLabel;
  deleteConfirm.classList.add('button-danger');
  deleteConfirm.classList.remove('button-primary');
  deleteConfirm.disabled = false;
}

async function loadProductDeletionImpact(product) {
  try {
    const response = await fetch(`${API_URL}/admin/products/${product.id}/deletion-impact`);
    const impact = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(impact, 'No se pudo comprobar el impacto de la eliminación'));
    if (productPendingDeletion?.id !== product.id) return;
    productDeletionImpact = impact;
    renderProductDeletionImpact(impact);
  } catch (error) {
    if (productPendingDeletion?.id !== product.id) return;
    deleteImpact.textContent = 'Pedidos relacionados: no se pudieron consultar. Carritos: se quitará al volver a cargar la tienda.';
  }
}

function requestActionConfirmation(title, text, confirmLabel) {
  closeNotification();
  actionTitle.textContent = title;
  actionText.textContent = text;
  actionConfirm.textContent = confirmLabel;
  actionModal.hidden = false;
  actionConfirm.focus();
  return new Promise((resolve) => {
    actionConfirmationResolver = resolve;
  });
}

function resolveActionConfirmation(value) {
  actionModal.hidden = true;
  if (actionConfirmationResolver) actionConfirmationResolver(value);
  actionConfirmationResolver = null;
}

function getApiError(data, fallback) {
  return [data?.error, data?.details].filter(Boolean).join(': ') || fallback;
}

async function readApiJson(response, fallback = 'El servidor devolvió una respuesta inválida') {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${fallback} (HTTP ${response.status})`);
  }
}

function getNetworkError(error, context) {
  if (error instanceof TypeError && /failed to fetch/i.test(error.message)) {
    return `No se pudo ${context}. Verifica que el servidor esté activo en http://localhost:3001 y vuelve a intentarlo.`;
  }
  return error.message || `No se pudo completar ${context}.`;
}

async function requireAdminSession() {
  const response = await fetchWithCredentials(`${API_URL}/admin/auth/me`);
  if (response.ok) return true;
  window.location.replace('index.html');
  return false;
}

adminLogoutButton?.addEventListener('click', async () => {
  adminLogoutButton.disabled = true;
  try {
    await fetchWithCredentials(`${API_URL}/admin/auth/logout`, { method: 'POST' });
  } finally {
    window.location.replace('index.html');
  }
});

if (notificationModal) {
  notificationModal.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-notification]')) closeNotification();
  });
}

deleteCancel.addEventListener('click', closeDeleteModal);
deleteModal.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-delete]')) closeDeleteModal();
});

deleteConfirm.addEventListener('click', async () => {
  const product = productPendingDeletion;
  const impact = productDeletionImpact;
  if (!product) return;
  deleteConfirm.disabled = true;
  try {
    const response = await fetch(`${API_URL}/admin/products/${product.id}/permanent`, { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo eliminar el producto'));
    closeDeleteModal();
    const orderCount = Number(data.ordersRemoved ?? impact?.orderCount) || 0;
    showMessage(orderCount
      ? `Producto, archivos y ${orderCount} pedido${orderCount === 1 ? '' : 's'} relacionado(s) eliminados permanentemente.`
      : 'Producto y archivos eliminados permanentemente.', 'success', {
      label: 'Eliminación completada',
      title: 'Producto eliminado'
    });
    await loadProducts();
  } catch (error) {
    closeDeleteModal();
    showMessage(getNetworkError(error, 'la eliminación del producto'), 'error', {
      label: 'Error de eliminación',
      title: 'No se pudo eliminar el producto'
    });
  }
});

actionCancel.addEventListener('click', () => resolveActionConfirmation(false));
actionModal.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-action]')) resolveActionConfirmation(false);
});
actionConfirm.addEventListener('click', () => resolveActionConfirmation(true));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && notificationModal && !notificationModal.hidden) closeNotification();
  if (event.key === 'Escape' && providerModal && !providerModal.hidden) closeProviderModal();
});

let savedNotification = null;
try {
  savedNotification = sessionStorage.getItem(notificationStorageKey);
} catch (error) {
  console.warn('No se pudo leer la notificación persistida:', error.message);
}
if (savedNotification) {
  try {
    const notification = JSON.parse(savedNotification);
    if (notification?.text && (notification.type === 'success' || notification.type === 'error')) {
      showNotification(notification.text, notification.type, {
        title: notification.title === 'Operación completada' ? 'Resultado de la operación' : notification.title,
        label: notification.label === 'Operación completada' ? 'Resultado' : notification.label
      });
    } else {
      sessionStorage.removeItem(notificationStorageKey);
    }
  } catch (error) {
    try {
      sessionStorage.removeItem(notificationStorageKey);
    } catch (storageError) {
      console.warn('No se pudo limpiar una notificación inválida:', storageError.message);
    }
    console.error('No se pudo restaurar la notificación:', error);
  }
}

function resetForm({ clearMessage = true } = {}) {
  form.reset();
  productBeingEdited = null;
  if (storeTypeControl) storeTypeControl.hidden = false;
  if (storeTypeInput) storeTypeInput.disabled = false;
  delete form.dataset.existingModelUrl;
  delete form.dataset.existingImages;
  delete form.dataset.existingVideo;
  delete form.dataset.existingAdditionalImages;
  document.getElementById('product-db-id').value = '';
  document.getElementById('active').checked = true;
  setPromoDurationInputs(0);
  promoPercentageInput.value = 0;
  freeShippingInput.checked = false;
  promoEnabledInput.checked = false;
  additionalContentTextInput.value = '';
  selectedAdditionalImageFiles = [];
  additionalImageFilesInput.value = '';
  additionalImagePreviews.innerHTML = '';
  renderSizeInputs();
  document.getElementById('form-title').textContent = 'Crear producto';
  document.getElementById('submit-label').textContent = 'Guardar todo';
  imagePreviews.innerHTML = '';
  videoPreview.innerHTML = '';
    if (modelFileInput) modelFileInput.value = '';
    renderModelPreview();
  updateSizesStatus([]);
  selectedImageFiles = [];
  selectedVideoFile = null;
  imageFilesInput.value = '';
  cancelEdit.hidden = true;
  if (clearMessage) showMessage('');
}

imageFilesInput.addEventListener('change', () => {
  const incomingFiles = [...imageFilesInput.files];
  const invalidFile = incomingFiles.find((file) => !isSupportedImageFile(file));
  if (invalidFile) {
    imageFilesInput.value = '';
    showMessage(`El archivo "${invalidFile.name}" no es una imagen compatible. Usa JPG, PNG, WEBP o AVIF.`, 'error');
    return;
  }
  const files = [...selectedImageFiles, ...incomingFiles];
  const uniqueFiles = files.filter((file, index, allFiles) =>
    allFiles.findIndex((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified) === index
  );
  if (uniqueFiles.length > 5) {
    showMessage('Selecciona máximo 5 imágenes.', 'error');
    imageFilesInput.value = '';
    return;
  }
  selectedImageFiles = uniqueFiles;
  renderImagePreviews();
});

function renderAdditionalImagePreviews() {
  const existingImages = JSON.parse(form.dataset.existingAdditionalImages || '[]');
  const savedMarkup = existingImages.map((url, index) => `
    <figure class="saved-media"><img src="${escapeHtml(resolveMediaUrl(url))}" alt="Contenido adicional ${index + 1}"><button type="button" data-remove-saved-additional="${index}" aria-label="Eliminar imagen adicional ${index + 1}">X</button><figcaption>Guardada ${index + 1}</figcaption></figure>`).join('');
  const pendingMarkup = selectedAdditionalImageFiles.map((file, index) => `
    <figure class="pending-media"><img src="${URL.createObjectURL(file)}" alt="Vista previa adicional"><button type="button" data-remove-additional-pending="${index}" aria-label="Quitar imagen adicional">X</button><figcaption>Nueva: ${escapeHtml(file.name)}</figcaption></figure>`).join('');
  additionalImagePreviews.innerHTML = savedMarkup + pendingMarkup;
}

additionalImageFilesInput?.addEventListener('change', () => {
  const incomingFiles = [...additionalImageFilesInput.files];
  const invalidFile = incomingFiles.find((file) => !isSupportedImageFile(file));
  if (invalidFile) {
    additionalImageFilesInput.value = '';
    showMessage(`El archivo "${invalidFile.name}" no es una imagen compatible. Usa JPG, PNG, WEBP o AVIF.`, 'error');
    return;
  }
  const files = [...selectedAdditionalImageFiles, ...incomingFiles];
  const uniqueFiles = files.filter((file, index, allFiles) =>
    allFiles.findIndex((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified) === index
  );
  const existingImages = JSON.parse(form.dataset.existingAdditionalImages || '[]');
  if (uniqueFiles.length + existingImages.length > 5) {
    showMessage('El contenido adicional admite máximo 5 imágenes.', 'error');
    additionalImageFilesInput.value = '';
    return;
  }
  selectedAdditionalImageFiles = uniqueFiles;
  renderAdditionalImagePreviews();
});

additionalImagePreviews?.addEventListener('click', (event) => {
  const savedButton = event.target.closest('[data-remove-saved-additional]');
  if (savedButton) {
    const existingImages = JSON.parse(form.dataset.existingAdditionalImages || '[]');
    existingImages.splice(Number(savedButton.dataset.removeSavedAdditional), 1);
    form.dataset.existingAdditionalImages = JSON.stringify(existingImages);
    renderAdditionalImagePreviews();
    return;
  }
  const button = event.target.closest('[data-remove-additional-pending]');
  if (!button) return;
  selectedAdditionalImageFiles.splice(Number(button.dataset.removeAdditionalPending), 1);
  const transfer = new DataTransfer();
  selectedAdditionalImageFiles.forEach((file) => transfer.items.add(file));
  additionalImageFilesInput.files = transfer.files;
  additionalImageFilesInput.dispatchEvent(new Event('change'));
});

function renderImagePreviews() {
  const existingImages = JSON.parse(form.dataset.existingImages || '[]');
  const savedMarkup = existingImages.map((url, index) => `
    <figure class="saved-media">
      <img src="${escapeHtml(resolveMediaUrl(url))}" alt="Imagen guardada ${index + 1}">
      <button type="button" data-remove-saved-image="${index}" aria-label="Eliminar imagen ${index + 1}">X</button>
      <figcaption>Guardada ${index + 1}</figcaption>
    </figure>`).join('');
  const pendingMarkup = selectedImageFiles.map((file, index) => {
    const url = URL.createObjectURL(file);
    return `<figure class="pending-media"><img src="${url}" alt="Vista previa de ${escapeHtml(file.name)}"><button type="button" data-remove-pending="${index}" aria-label="Quitar imagen">X</button><figcaption>Nueva: ${escapeHtml(file.name)}</figcaption></figure>`;
  }).join('');
  imagePreviews.innerHTML = savedMarkup + pendingMarkup;
}

function renderVideoPreview(url) {
  videoPreview.innerHTML = url
    ? `<video controls muted preload="metadata" src="${escapeHtml(resolveMediaUrl(url))}"></video><small>Video guardado</small>`
    : '';
}

function renderPendingVideoPreview(file) {
  videoPreview.innerHTML = file
    ? `<video controls muted src="${URL.createObjectURL(file)}"></video><small>Nuevo: ${escapeHtml(file.name)}</small>`
    : '';
}

function renderModelPreview(file = null) {
  if (!modelPreview) return;
  if (file) {
    modelPreview.innerHTML = `
      <span class="model-thumbnail" aria-hidden="true">3D</span>
      <span class="model-preview-name">${escapeHtml(file.name)}</span>
      <button type="button" class="model-remove" data-remove-model aria-label="Quitar modelo 3D">Quitar</button>`;
    return;
  }
  const savedModelUrl = form.dataset.existingModelUrl || '';
  modelPreview.innerHTML = savedModelUrl
    ? `<span class="model-thumbnail" aria-hidden="true">3D</span><span class="model-preview-name">${escapeHtml(savedModelUrl.split('/').pop())}</span><button type="button" class="model-remove" data-remove-model aria-label="Quitar modelo 3D">Quitar</button>`
    : '';
}

modelFileInput?.addEventListener('change', () => {
  const file = modelFileInput.files[0];
  if (!file) return renderModelPreview();
  if (!/\.glb$/i.test(file.name)) {
    modelFileInput.value = '';
    renderModelPreview();
    showMessage('El modelo debe ser un archivo .glb. Selecciona otro archivo.', 'error');
    return;
  }
  renderModelPreview(file);
});

modelPreview?.addEventListener('click', (event) => {
  if (!event.target.closest('[data-remove-model]')) return;
  const hasNewModel = Boolean(modelFileInput?.files.length);
  if (modelFileInput) modelFileInput.value = '';
  if (!hasNewModel) delete form.dataset.existingModelUrl;
  renderModelPreview();
});

imagePreviews.addEventListener('click', (event) => {
  const savedButton = event.target.closest('[data-remove-saved-image]');
  if (savedButton) {
    const existingImages = JSON.parse(form.dataset.existingImages || '[]');
    existingImages.splice(Number(savedButton.dataset.removeSavedImage), 1);
    form.dataset.existingImages = JSON.stringify(existingImages);
    renderImagePreviews();
    return;
  }
  const button = event.target.closest('[data-remove-pending]');
  if (!button) return;
  selectedImageFiles.splice(Number(button.dataset.removePending), 1);
  const transfer = new DataTransfer();
  selectedImageFiles.forEach((file) => transfer.items.add(file));
  imageFilesInput.files = transfer.files;
  imageFilesInput.dispatchEvent(new Event('change'));
});

videoFileInput.addEventListener('change', () => {
  const file = videoFileInput.files[0];
  selectedVideoFile = file || null;
  renderPendingVideoPreview(file);
});

function editProduct(product) {
  productBeingEdited = product;
  cancelEdit.hidden = false;
  const productStoreType = STORE_TYPE_CONFIG[product.category]
    ? product.category
    : detectStoreTypeFromSizes(product.sizes || []);
  if (storeTypeInput) storeTypeInput.value = productStoreType;
  if (storeTypeControl) storeTypeControl.hidden = true;
  if (storeTypeInput) storeTypeInput.disabled = true;
  selectedImageFiles = [];
  selectedAdditionalImageFiles = [];
  selectedVideoFile = null;
  imagePreviews.innerHTML = '';
  imageFilesInput.value = '';
  videoFileInput.value = '';
  videoPreview.innerHTML = '';
  additionalImageFilesInput.value = '';
  additionalImagePreviews.innerHTML = '';

  document.getElementById('product-db-id').value = product.id;
  form.dataset.existingModelUrl = product.model_3d_url || '';
  form.dataset.existingImages = JSON.stringify([
    product.image_1_url, product.image_2_url, product.image_3_url,
    product.image_4_url, product.image_5_url
  ].filter(Boolean));
  form.dataset.existingVideo = product.video_url || '';
  form.dataset.existingAdditionalImages = JSON.stringify([
    product.additional_image_1_url,
    product.additional_image_2_url,
    product.additional_image_3_url,
    product.additional_image_4_url,
    product.additional_image_5_url
  ].filter(Boolean));
  renderModelPreview();
    renderImagePreviews();
    renderVideoPreview(form.dataset.existingVideo);
  productCurrencyInput.value = ['COP', 'USD', 'EUR'].includes(product.currency)
    ? product.currency
    : 'COP';
  fields.forEach((field) => {
    const input = document.getElementById(field.replace(/_/g, '-')) || document.getElementById(field);
    if (!input) return;
    if (field === 'active') input.checked = Boolean(product[field]);
    else if (field === 'price') input.value = Number.isFinite(Number(product[field]))
      ? formatPriceInputDisplay(Number(product[field]), product.currency)
      : '';
    else input.value = product[field] ?? '';
  });
  productCurrencyInput.value = ['COP', 'USD', 'EUR'].includes(product.currency)
    ? product.currency
    : 'COP';
  const priceInput = document.getElementById('price');
  if (Number.isFinite(Number(product.price))) {
    priceInput.value = formatPriceInputDisplay(Number(product.price), productCurrencyInput.value);
  }
  setPromoDurationInputs(product.promo_duration_seconds || 0);
  promoPercentageInput.value = Number(product.promo_percentage) || 0;
  freeShippingInput.checked = isPromoEnabled(product.free_shipping);
  promoEnabledInput.checked = isPromoEnabled(product.promo_enabled);
  additionalContentTextInput.value = product.additional_content_text || '';
  renderAdditionalImagePreviews();
  renderSizeInputs(productStoreType, product.sizes || []);
  document.getElementById('form-title').textContent = 'Editar producto';
  document.getElementById('submit-label').textContent = 'Actualizar producto';
  showMessage('');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;

  const cleaned = String(url).replace(/^\/+/, '');
  const basePath = `${API_URL.replace('/api', '')}`;
  
  if (cleaned.startsWith('images/') || cleaned.startsWith('uploads/') || cleaned.startsWith('renders/')) {
    return `${basePath}/${cleaned}`;
  }
  
  return `${basePath}/${cleaned}`;
}

function renderStoreLogoPreview(url) {
  if (!storeLogoPreview) return;
  const resolvedUrl = resolveMediaUrl(url);
  currentStoreLogoUrl = url || '';
  storeLogoPreview.innerHTML = resolvedUrl
    ? `<img src="${escapeHtml(resolvedUrl)}" alt="Logo actual de la tienda">`
    : 'Aún no has configurado un logo.';
}

function renderAdminHeaderLogo(url, storeName = '') {
  const resolvedUrl = resolveMediaUrl(url);
  if (!adminStoreLogo || !adminStoreLogoFallback) return;
  if (!resolvedUrl) {
    adminStoreLogo.hidden = true;
    adminStoreLogo.removeAttribute('src');
    adminStoreLogoFallback.hidden = false;
    adminStoreLogoFallback.textContent = String(storeName || 'B').trim().charAt(0).toUpperCase() || 'B';
    return;
  }
  adminStoreLogo.src = resolvedUrl;
  adminStoreLogo.alt = `Logo de ${storeName || 'la tienda'}`;
  adminStoreLogo.hidden = false;
  adminStoreLogoFallback.hidden = true;
  adminStoreLogo.onerror = () => renderAdminHeaderLogo('', storeName);
}

function renderProducts() {
  const selectedCategory = productCategoryFilter?.value || '';
  const searchTerm = String(productSearchInput?.value || '').trim().toLocaleLowerCase();
  const normalizedSearchTerm = searchTerm.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const filteredProducts = products.filter((product) => {
    const matchesCategory = !selectedCategory || resolveProductStoreType(product) === selectedCategory;
    const searchableText = [product.name, product.product_id, product.slug]
      .map((value) => String(value || '').toLocaleLowerCase())
      .map((value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
      .join(' ');
    return matchesCategory && (!normalizedSearchTerm || searchableText.includes(normalizedSearchTerm));
  });
  const hasFilters = Boolean(selectedCategory || normalizedSearchTerm);
  status.textContent = filteredProducts.length
    ? `${filteredProducts.length} producto(s)${hasFilters ? ' encontrados' : ' registrados'}`
    : hasFilters ? 'No se encontraron productos' : 'No hay productos registrados';
  table.innerHTML = filteredProducts.map((product) => {
    return `
    <tr>
      <td class="product-cell">
        <span class="admin-product-thumb">
          ${(() => {
            const imageUrl = [product.image_1_url, product.image_2_url, product.image_3_url, product.image_4_url, product.image_5_url]
              .find(Boolean);
            return imageUrl
              ? `<img src="${escapeHtml(resolveMediaUrl(imageUrl))}" alt="${escapeHtml(product.name)}">`
              : '<span aria-hidden="true">--</span>';
          })()}
        </span>
        <span class="product-cell-copy"><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.product_id)}</small></span>
      </td>
      <td>${formatPrice(product.price, product.currency)}</td>
      <td>${renderProductSizes(product.sizes, resolveProductStoreType(product))}</td>
      <td><span class="status ${product.active ? 'status-on' : 'status-off'}">${product.active ? 'Activo' : 'Inactivo'}</span></td>
      <td class="actions">
        <button class="table-action provider-action ${product.provider_name ? 'has-provider' : ''}" data-action="toggle-provider" data-id="${product.id}" type="button" aria-haspopup="dialog" title="${product.provider_name ? 'Ver proveedor y stock' : 'Verificar proveedor y stock'}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5 12 6l8 4.5v8A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-8Zm0 0 8 4.5 8-4.5M8 12.75v4.5m8-4.5v4.5"/></svg><span class="sr-only">${product.provider_name ? 'Ver proveedor y stock' : 'Verificar proveedor y stock'}</span>
        </button>
        <button class="table-action" data-action="edit" data-id="${product.id}" type="button">Editar</button>
        <button class="table-action ${product.active ? 'danger' : ''}" data-action="toggle-active" data-id="${product.id}" type="button">${product.active ? 'Desactivar' : 'Activar'}</button>
        <button class="table-action danger" data-action="delete" data-id="${product.id}" type="button">Eliminar</button>
        ${product.active ? `<a class="table-action link-action" href="index.html?product=${encodeURIComponent(product.slug)}">Ver</a>` : ''}
      </td>
    </tr>`;
  }).join('');
}

productCategoryFilter?.addEventListener('change', renderProducts);
productSearchInput?.addEventListener('input', renderProducts);

function getStockUnit(storeType, sizes = []) {
  const configuredUnit = getStoreTypeConfig(storeType).statusUnit;
  if (STORE_TYPE_CONFIG[storeType]) return configuredUnit;

  const normalizedType = String(storeType || '').trim().toLowerCase();
  const unitCategories = new Set([
    'tech', 'electronics', 'computers', 'phones', 'audio', 'home', 'furniture',
    'appliances', 'beauty', 'health', 'sports', 'toys', 'baby', 'automotive',
    'tools', 'pets', 'groceries', 'books', 'office', 'jewelry', 'garden',
    'travel', 'services', 'fashion', 'other'
  ]);
  if (unitCategories.has(normalizedType)) return 'unidades';

  const sizeValues = new Set((sizes || []).map((size) => String(size.size_value || '').trim().toLowerCase()));
  if (sizeValues.has('unidad')) return 'unidades';
  return 'unidades';
}

function resolveProductStoreType(product) {
  const category = String(product?.category || '').trim().toLowerCase();
  const detectedType = detectStoreTypeFromSizes(product?.sizes || []);
  if (category && category !== 'shoes') return category;
  return detectedType;
}

function renderProductSizes(sizes, storeType) {
  const stockUnit = getStockUnit(storeType, sizes);
  const configuredSizes = Array.isArray(sizes)
    ? sizes.filter((size) => Number.isFinite(Number(size.stock)) && Number(size.stock) >= 0)
    : [];
  if (!configuredSizes.length) return `<span class="stock-empty">Sin ${stockUnit}</span>`;

  const totalStock = configuredSizes.reduce((total, size) => total + Number(size.stock), 0);
  const sizeLabels = configuredSizes.map((size) =>
    `<span class="stock-size">${escapeHtml(size.size_value)}: <strong>${Number(size.stock)}</strong></span>`
  ).join('');
  return `<div class="stock-list">${sizeLabels}<small>Total: ${totalStock} ${stockUnit}</small></div>`;
}

function renderProviderDetails(product) {
  const providerName = String(product.provider_name || '').trim();
  const providerUrl = String(product.provider_product_url || '').trim();
  const whatsapp = String(product.provider_whatsapp || '').replace(/\D/g, '');
  const hasProviderData = Boolean(providerName || providerUrl || whatsapp);
  const stockMarkup = renderProductSizes(product.sizes, resolveProductStoreType(product));

  return `
    <section class="provider-details" aria-label="Proveedor e inventario de ${escapeHtml(product.name)}">
      <div class="provider-details-heading">
        <span class="provider-details-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 10.5 12 6l8 4.5v8A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-8Zm0 0 8 4.5 8-4.5M8 12.75v4.5m8-4.5v4.5"/></svg></span>
        <div><strong>Proveedor e inventario</strong><small>${escapeHtml(product.name)}</small></div>
      </div>
      <div class="provider-detail-grid">
        <div class="provider-contact">
          <span class="provider-detail-label">Proveedor</span>
          ${hasProviderData ? `
            <strong>${escapeHtml(providerName || 'Sin nombre registrado')}</strong>
            <div class="provider-contact-links">
              ${providerUrl ? `<a href="${escapeHtml(providerUrl)}" target="_blank" rel="noopener noreferrer">Abrir producto del proveedor</a>` : ''}
              ${whatsapp ? `<a href="https://wa.me/${whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp: ${escapeHtml(whatsapp)}</a>` : ''}
            </div>` : '<p>Este producto aún no tiene datos de proveedor.</p>'}
        </div>
        <div class="provider-stock">
          <span class="provider-detail-label">Stock actual</span>
          ${stockMarkup}
        </div>
        <button class="table-action provider-edit-action" data-action="edit" data-id="${product.id}" type="button">Editar proveedor</button>
      </div>
    </section>`;
}

function openProviderModal(product, trigger) {
  if (!providerModal || !providerModalContent) return;
  providerModalTrigger = trigger || null;
  providerModalContent.innerHTML = renderProviderDetails(product);
  providerModal.hidden = false;
  requestAnimationFrame(() => providerModalClose?.focus());
}

function closeProviderModal() {
  if (!providerModal || providerModal.hidden) return;
  providerModal.hidden = true;
  if (providerModalContent) providerModalContent.innerHTML = '';
  providerModalTrigger?.focus();
  providerModalTrigger = null;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function formatPrice(value, currency = 'COP') {
  const amount = Number(value);
  const normalizedCurrency = ['COP', 'USD', 'EUR'].includes(currency) ? currency : 'COP';
  if (!Number.isFinite(amount)) return normalizedCurrency === 'COP' ? '$0 COP' : `${normalizedCurrency} 0.00`;
  return new Intl.NumberFormat(normalizedCurrency === 'USD' ? 'en-US' : normalizedCurrency === 'EUR' ? 'de-DE' : 'es-CO', {
    style: 'currency', currency: normalizedCurrency,
    minimumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2,
    maximumFractionDigits: normalizedCurrency === 'COP' ? 0 : 2
  }).format(amount);
}

function parsePrice(value, currency = 'COP') {
  const rawValue = String(value ?? '').trim().replace(/\s/g, '');
  if (currency !== 'COP') {
    const amount = Number(rawValue.replace(',', '.').replace(/[^\d.]/g, ''));
    return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : NaN;
  }
  const normalizedValue = rawValue.replace(/\D/g, '');
  if (!normalizedValue) return NaN;
  const amount = Number(normalizedValue);
  return Number.isSafeInteger(amount) ? amount : NaN;
}

function formatPriceInput(value, currency = 'COP') {
  if (currency !== 'COP') return String(value ?? '').replace(/[^\d.,]/g, '').replace(',', '.');
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatPriceInputDisplay(value, currency = 'COP') {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return currency === 'COP' ? formatPriceInput(Math.round(amount), currency) : amount.toFixed(2);
}

document.getElementById('price').addEventListener('input', (event) => {
  const input = event.currentTarget;
  const currency = productCurrencyInput.value;
  if (currency !== 'COP') {
    input.value = formatPriceInput(input.value, currency);
    return;
  }
  const selectionStart = input.selectionStart || 0;
  const digitCountBeforeCursor = input.value.slice(0, selectionStart).replace(/\D/g, '').length;
  input.value = formatPriceInput(input.value);
  let cursor = 0;
  let digitsSeen = 0;
  while (cursor < input.value.length && digitsSeen < digitCountBeforeCursor) {
    if (/\d/.test(input.value[cursor])) digitsSeen += 1;
    cursor += 1;
  }
  input.setSelectionRange(cursor, cursor);
});

productCurrencyInput.addEventListener('change', () => {
  const priceInput = document.getElementById('price');
  priceInput.inputMode = productCurrencyInput.value === 'COP' ? 'numeric' : 'decimal';
  priceInput.placeholder = productCurrencyInput.value === 'COP' ? '249.900' : '2499.99';
  priceInput.value = formatPriceInputDisplay(parsePrice(priceInput.value, productCurrencyInput.value), productCurrencyInput.value);
});

document.getElementById('price').addEventListener('blur', (event) => {
  const input = event.currentTarget;
  const amount = parsePrice(input.value, productCurrencyInput.value);
  if (Number.isFinite(amount)) input.value = formatPriceInputDisplay(amount, productCurrencyInput.value);
});

async function loadProducts() {
  status.textContent = 'Cargando productos...';
  try {
    const response = await fetch(`${API_URL}/admin/products`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No se pudieron cargar los productos');
    products = data;
    renderProducts();
  } catch (error) {
    status.textContent = error.message;
    table.innerHTML = '';
  }
}

function formatOrderDate(value) {
  if (!value) return 'Fecha no disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return date.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatOrderNumber(orderNumber, fallbackId = '') {
  const digits = String(orderNumber || fallbackId).replace(/\D/g, '');
  const shortNumber = (digits || String(fallbackId || '0')).slice(-7).padStart(7, '0');
  return `ORD-${shortNumber}`;
}

function normalizeCustomerWhatsApp(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  // Los teléfonos colombianos guardados sin prefijo reciben el código de país.
  if (digits.length === 10 && digits.startsWith('3')) digits = `57${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : '';
}

function buildOrderConfirmationWhatsAppUrl(order) {
  const phone = normalizeCustomerWhatsApp(order.customer_phone);
  if (!phone) return '';

  const storeName = adminStoreName?.textContent?.trim() || 'nuestra tienda';
  const itemLabel = getStoreTypeConfig().orderLabel;
  const message = [
    `Hola ${order.customer_name || ''}, te escribimos de ${storeName}.`,
    '',
    `Recibimos tu pedido ${formatOrderNumber(order.order_number, order.id)}:`,
    `Producto: ${order.product_name || `Producto #${order.product_id}`}`,
    `${itemLabel}: ${order.size_value || 'Sin especificar'}`,
    `Cantidad: ${Number(order.quantity) || 0}`,
    `Total: ${formatPrice(order.total_price)}`,
    '',
    '¿Nos confirmas si deseas continuar con este pedido?'
  ].join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function orderContactIcons(phone, whatsappUrl) {
  if (!phone) return '';
  const phoneIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.62 10.79a15.46 15.46 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24 11.12 11.12 0 0 0 3.49.56 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.57 21 3 13.43 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.12 11.12 0 0 0 .56 3.49 1 1 0 0 1-.24 1.02z"/></svg>';
  const whatsappIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5zm-8-6.5a6.5 6.5 0 0 0-5.55 9.88l-.88 2.35 2.42-.8A6.5 6.5 0 1 0 12 5zm3.8 8.26c-.2.56-1.14 1.03-1.56 1.08-.4.04-.92.06-1.48-.12-.34-.11-.78-.26-1.34-.5-2.35-1.02-3.88-3.4-4-3.56-.12-.16-.96-1.28-.96-2.44s.6-1.73.82-1.97c.2-.23.53-.33.84-.33h.6c.2 0 .46-.07.72.54.26.62.88 2.13.96 2.29.08.15.13.34.03.55-.1.2-.15.34-.3.52-.15.18-.32.4-.46.53-.15.15-.3.3-.13.6.17.3.76 1.25 1.64 2.03 1.13 1 2.08 1.32 2.38 1.47.3.15.48.13.66-.08.18-.22.76-.89.96-1.2.2-.3.4-.25.67-.15.28.1 1.77.84 2.07.99.3.15.5.23.57.35.07.12.07.7-.13 1.26z"/></svg>';
  return `<span class="order-contact-actions"><a class="order-contact-icon order-call-link" href="tel:+${phone}" title="Llamar al cliente" aria-label="Llamar al cliente">${phoneIcon}</a><a class="order-contact-icon order-whatsapp-link" href="${whatsappUrl}" target="_blank" rel="noopener noreferrer" title="Enviar confirmación por WhatsApp" aria-label="Enviar confirmación por WhatsApp">${whatsappIcon}</a></span>`;
}

function renderOrders(orders) {
  ordersStatus.textContent = orders.length
    ? `${orders.length} pedido(s)${ordersStatusFilter.value ? ` ${orderStatusLabels[ordersStatusFilter.value].toLowerCase()}(s)` : ''}`
    : 'No hay pedidos para este filtro';
  ordersTable.innerHTML = orders.map((order) => {
    const normalizedPhone = normalizeCustomerWhatsApp(order.customer_phone);
    const whatsappUrl = buildOrderConfirmationWhatsAppUrl(order);
    const phoneContent = normalizedPhone && whatsappUrl
      ? `<span>${escapeHtml(order.customer_phone)}</span>${orderContactIcons(normalizedPhone, whatsappUrl)}`
      : escapeHtml(order.customer_phone || 'Sin teléfono');
    return `
    <tr>
      <td><strong class="order-number">${escapeHtml(formatOrderNumber(order.order_number, order.id))}</strong><small>${formatOrderDate(order.created_at)}</small></td>
      <td><strong>${escapeHtml(order.customer_name || 'Cliente sin nombre')}</strong><div class="order-meta">${phoneContent}<br>${escapeHtml(order.customer_email || 'Sin correo')}</div></td>
      <td class="order-detail"><strong>${escapeHtml(order.city || 'Sin ciudad')}</strong><br>${escapeHtml(order.shipping_address || 'Sin dirección')}</td>
      <td>${escapeHtml(order.product_name || `Producto #${order.product_id}`)}</td>
      <td class="order-detail">${getStoreTypeConfig().orderLabel}: ${escapeHtml(order.size_value || 'Sin especificar')}<br>Cantidad: ${Number(order.quantity) || 0}<br><span class="stock-state ${order.stock_applied ? 'stock-state-applied' : ''}">${order.stock_applied ? 'Stock descontado' : 'Stock pendiente'}</span></td>
      <td>${formatPrice(order.total_price)}</td>
      <td>${renderOrderStatusSelect(order)}</td>
    </tr>`;
  }).join('');
}

function renderOrderStatusSelect(order) {
  const currentStatus = orderStatusLabels[order.status] ? order.status : 'pending';
  return `<select class="order-status status-${currentStatus}" data-order-id="${Number(order.id)}" data-previous-status="${currentStatus}" aria-label="Estado del pedido ${escapeHtml(formatOrderNumber(order.order_number, order.id))}">
    ${Object.entries(orderStatusLabels).map(([value, label]) => `<option value="${value}" ${value === currentStatus ? 'selected' : ''}>${label}</option>`).join('')}
  </select>`;
}

async function loadOrders() {
  ordersStatus.textContent = 'Cargando pedidos...';
  try {
    const filter = ordersStatusFilter.value;
    const query = filter ? `?status=${encodeURIComponent(filter)}` : '';
    const response = await fetch(`${API_URL}/admin/orders${query}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(data, 'No se pudieron cargar los pedidos'));
    renderOrders(data);
  } catch (error) {
    ordersStatus.textContent = getNetworkError(error, 'cargar los pedidos');
    ordersTable.innerHTML = '';
  }
}

async function updateOrderStatus(select) {
  const orderId = select.dataset.orderId;
  const previousStatus = select.dataset.previousStatus;
  const nextStatus = select.value;
  select.disabled = true;
  try {
    const response = await fetch(`${API_URL}/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo actualizar el pedido'));
    select.dataset.previousStatus = nextStatus;
    select.className = `order-status status-${nextStatus}`;
    ordersStatus.textContent = nextStatus === 'cancelled'
      ? 'Pedido cancelado y stock repuesto.'
      : ['confirmed', 'shipped', 'completed'].includes(nextStatus)
        ? 'Estado actualizado y stock descontado.'
        : 'Estado del pedido actualizado.';
    await Promise.all([loadOrders(), loadProducts()]);
  } catch (error) {
    select.value = previousStatus;
    const errorMessage = getNetworkError(error, 'actualizar el pedido');
    ordersStatus.textContent = errorMessage;
    showMessage(errorMessage, 'error', {
      label: 'No se actualizó el stock',
      title: 'No se pudo cambiar el estado'
    });
  } finally {
    select.disabled = false;
  }
}

function formatReviewAdminDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '--' : new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(date);
}

function renderAdminReviews(reviews = []) {
  if (!reviewsTable) return;
  reviewsTable.innerHTML = reviews.length
    ? reviews.map((review) => `<tr><td><strong>${escapeHtml(review.product_name)}</strong><small>${escapeHtml(review.product_slug)}</small></td><td><strong>${escapeHtml(review.reviewer_name)}</strong><small>${escapeHtml(review.reviewer_email || 'Sin correo')}</small></td><td><span class="admin-review-stars">${'★'.repeat(Number(review.rating))}${'☆'.repeat(5 - Number(review.rating))}</span></td><td class="review-comment-cell">${escapeHtml(review.comment)}</td><td>${formatReviewAdminDate(review.created_at)}</td><td><span class="review-status review-status-${escapeHtml(review.status)}">${review.status === 'approved' ? 'Publicado' : review.status === 'rejected' ? 'Rechazado' : 'Pendiente'}</span></td><td><div class="review-actions"><button class="button button-quiet" type="button" data-review-action="approve" data-review-id="${review.id}" ${review.status === 'approved' ? 'disabled' : ''}>Publicar</button><button class="button button-quiet" type="button" data-review-action="reject" data-review-id="${review.id}" ${review.status === 'rejected' ? 'disabled' : ''}>Rechazar</button><button class="button button-danger" type="button" data-review-action="delete" data-review-id="${review.id}">Eliminar</button></div></td></tr>`).join('')
    : '<tr><td colspan="7" class="table-empty">No hay opiniones con este filtro.</td></tr>';
}

async function loadReviews() {
  if (!reviewsStatus || !reviewsTable) return;
  reviewsStatus.textContent = 'Cargando opiniones...';
  try {
    const statusFilter = reviewsStatusFilter?.value || '';
    const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    const response = await fetch(`${API_URL}/admin/reviews${query}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(data, 'No se pudieron cargar las opiniones'));
    renderAdminReviews(data);
    reviewsStatus.textContent = `${data.length} opinión${data.length === 1 ? '' : 'es'} encontrada${data.length === 1 ? '' : 's'}.`;
  } catch (error) {
    reviewsStatus.textContent = getNetworkError(error, 'cargar las opiniones');
    reviewsTable.innerHTML = '';
  }
}

async function updateReviewStatus(id, status) {
  const response = await fetch(`${API_URL}/admin/reviews/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(getApiError(data, 'No se pudo actualizar la opinión'));
}

reviewsTable?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-review-action]');
  if (!button) return;
  const action = button.dataset.reviewAction;
  const id = button.dataset.reviewId;
  try {
    if (action === 'delete') {
      const confirmed = await requestActionConfirmation('Eliminar opinión', 'Esta opinión se eliminará definitivamente.', 'Eliminar opinión');
      if (!confirmed) return;
      const response = await fetch(`${API_URL}/admin/reviews/${id}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(getApiError(data, 'No se pudo eliminar la opinión'));
    } else {
      await updateReviewStatus(id, action === 'approve' ? 'approved' : 'rejected');
    }
    await loadReviews();
  } catch (error) {
    showMessage(getNetworkError(error, 'actualizar la opinión'), 'error', { label: 'Error de moderación', title: 'No se actualizó la opinión' });
  }
});

async function loadWhatsAppSettings() {
  try {
    const response = await fetch(`${API_URL}/settings/whatsapp`);
    const data = await readApiJson(response, 'No se recibió JSON de configuración');
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo cargar la configuración de WhatsApp'));
    whatsappNumberInput.value = data.number || '';
  } catch (error) {
    storeSettingsMessage.textContent = getNetworkError(error, 'la configuración de WhatsApp');
    storeSettingsMessage.className = 'form-message error';
  }
}

async function loadStoreSettings() {
  try {
    const response = await fetch(`${API_URL}/settings/store`);
    const data = await readApiJson(response, 'La API de configuración no está actualizada');
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo cargar la configuración de la tienda'));
    storeNameInput.value = data.storeName || '';
    renderStoreLogoPreview(data.storeLogoUrl || '');
    if (removeStoreLogoInput) removeStoreLogoInput.checked = false;
    renderAdminHeaderLogo(data.storeLogoUrl || '', data.storeName || '');
    const loadedStoreType = productBeingEdited
      ? (STORE_TYPE_CONFIG[productBeingEdited.category] ? productBeingEdited.category : detectStoreTypeFromSizes(productBeingEdited.sizes || []))
      : 'shoes';
    if (storeTypeInput) storeTypeInput.value = loadedStoreType;
    renderSizeInputs(loadedStoreType, productBeingEdited?.sizes || []);
    if (adminStoreName) adminStoreName.textContent = data.storeName || '';
    if (adminPageTitle) adminPageTitle.textContent = data.storeName ? `Admin | ${data.storeName}` : 'Admin';
  } catch (error) {
    storeSettingsMessage.textContent = getNetworkError(error, 'cargar la configuración de la tienda');
    storeSettingsMessage.className = 'form-message error';
  }
}

storeSettingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const storeName = storeNameInput.value.trim();
  const storeType = storeTypeInput?.value || 'shoes';
  const number = whatsappNumberInput.value.replace(/\D/g, '');
  if (storeName && (storeName.length < 2 || storeName.length > 80)) {
    storeSettingsMessage.textContent = 'Si escribes un nombre, debe tener entre 2 y 80 caracteres.';
    storeSettingsMessage.className = 'form-message error';
    return;
  }
  if (!/^\d{8,15}$/.test(number)) {
    storeSettingsMessage.textContent = 'Ingresa un número de WhatsApp válido con código de país.';
    storeSettingsMessage.className = 'form-message error';
    return;
  }
  saveStoreSettingsButton.disabled = true;
  storeSettingsMessage.textContent = 'Guardando configuración...';
  storeSettingsMessage.className = 'form-message';
  try {
    let storeLogoUrl = removeStoreLogoInput?.checked ? '' : currentStoreLogoUrl;
    const logoFile = storeLogoFileInput?.files?.[0];
    if (logoFile) {
      storeSettingsMessage.textContent = 'Subiendo logo...';
      const uploadData = new FormData();
      uploadData.append('logo', logoFile);
      const uploadResponse = await fetch(`${API_URL}/admin/upload-store-logo`, { method: 'POST', body: uploadData });
      const uploadDataResult = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok || !uploadDataResult.url) {
        throw new Error(getApiError(uploadDataResult, 'No se pudo subir el logo'));
      }
      storeLogoUrl = uploadDataResult.url;
    }
    const storeResponse = await fetch(`${API_URL}/admin/settings/store`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeName, storeType, storeLogoUrl })
    });
    const storeData = await storeResponse.json().catch(() => ({}));
    if (!storeResponse.ok) throw new Error(getApiError(storeData, 'No se pudo guardar la configuración'));
    const whatsappResponse = await fetch(`${API_URL}/admin/settings/whatsapp`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number })
    });
    const whatsappData = await whatsappResponse.json().catch(() => ({}));
    if (!whatsappResponse.ok) throw new Error(getApiError(whatsappData, 'No se pudo guardar el número de WhatsApp'));
    storeNameInput.value = storeData.storeName || '';
    renderStoreLogoPreview(storeData.storeLogoUrl || '');
    if (storeLogoFileInput) storeLogoFileInput.value = '';
    if (removeStoreLogoInput) removeStoreLogoInput.checked = false;
    if (storeTypeInput) storeTypeInput.value = storeData.storeType || storeType;
    renderSizeInputs(storeData.storeType || storeType);
    if (adminStoreName) adminStoreName.textContent = storeData.storeName || '';
    renderAdminHeaderLogo(storeData.storeLogoUrl || '', storeData.storeName || '');
    if (adminPageTitle) adminPageTitle.textContent = storeData.storeName ? `Admin | ${storeData.storeName}` : 'Admin';
    whatsappNumberInput.value = whatsappData.number;
    storeSettingsMessage.textContent = 'Configuración guardada correctamente.';
    storeSettingsMessage.className = 'form-message success';
    showNotification('Los cambios de configuración se guardaron correctamente.', 'success', {
      label: 'Configuración actualizada',
      title: 'Cambios guardados'
    });
  } catch (error) {
    storeSettingsMessage.textContent = getNetworkError(error, 'guardar la configuración');
    storeSettingsMessage.className = 'form-message error';
  } finally {
    saveStoreSettingsButton.disabled = false;
  }
});

adminCreateForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(adminCreateForm);
  const password = String(formData.get('password') || '');
  const confirmation = String(formData.get('password_confirmation') || '');
  const submitButton = adminCreateForm.querySelector('button[type="submit"]');
  if (password !== confirmation) {
    adminCreateMessage.textContent = 'Las contraseñas no coinciden.';
    adminCreateMessage.className = 'form-message error';
    return;
  }
  submitButton.disabled = true;
  adminCreateMessage.textContent = 'Creando administrador...';
  adminCreateMessage.className = 'form-message';
  try {
    const response = await fetch(`${API_URL}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: String(formData.get('name') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        password
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo crear el administrador'));
    adminCreateForm.reset();
    adminCreateMessage.textContent = 'Administrador creado correctamente.';
    adminCreateMessage.className = 'form-message success';
    showNotification('El nuevo administrador fue creado correctamente.', 'success', {
      label: 'Administrador creado',
      title: 'Cambios guardados'
    });
  } catch (error) {
    adminCreateMessage.textContent = getNetworkError(error, 'crear el administrador');
    adminCreateMessage.className = 'form-message error';
  } finally {
    submitButton.disabled = false;
  }
});

storeTypeInput?.addEventListener('change', () => {
  renderSizeInputs(storeTypeInput.value);
});

async function saveSizes(productId, sizes, storeType = currentStoreType) {
  const response = await fetch(`${API_URL}/admin/products/${productId}/sizes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sizes, storeType })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(getApiError(data, 'No se pudieron guardar las tallas'));
}

async function uploadProductMedia() {
  const imageFiles = selectedImageFiles.length
    ? [...selectedImageFiles]
    : [...(imageFilesInput.files || [])];
  const videoFile = selectedVideoFile || videoFileInput.files[0] || null;
  const existingImages = JSON.parse(form.dataset.existingImages || '[]');
  const imageUrls = [...existingImages];

  if (imageUrls.length + imageFiles.length > 5) {
    throw new Error('Puedes guardar máximo 5 imágenes por producto');
  }

  for (const file of imageFiles) {
    if (!file || !file.name) throw new Error('Una imagen seleccionada no es válida');
    const uploadData = new FormData();
    uploadData.append('media', file);
    const response = await fetch(`${API_URL}/admin/upload-media`, { method: 'POST', body: uploadData });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) throw new Error(getApiError(result, 'No se pudo subir una imagen'));
    imageUrls.push(result.url);
  }

  if (!imageUrls.length) {
    throw new Error('Debes seleccionar al menos una imagen del producto');
  }

  const mediaPayload = {};
  imageUrls.forEach((url, index) => { mediaPayload[`image_${index + 1}_url`] = url; });
  if (videoFile) {
    if (!videoFile.name) throw new Error('El video seleccionado no es válido');
    const uploadData = new FormData();
    uploadData.append('media', videoFile);
    const response = await fetch(`${API_URL}/admin/upload-media`, { method: 'POST', body: uploadData });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) throw new Error(getApiError(result, 'No se pudo subir el video'));
    mediaPayload.video_url = result.url;
  } else if (form.dataset.existingVideo) {
    mediaPayload.video_url = form.dataset.existingVideo;
  }
  const existingAdditionalImages = JSON.parse(form.dataset.existingAdditionalImages || '[]');
  const additionalImageUrls = [...existingAdditionalImages];
  for (const file of selectedAdditionalImageFiles) {
    const uploadData = new FormData();
    uploadData.append('media', file);
    const response = await fetch(`${API_URL}/admin/upload-media`, { method: 'POST', body: uploadData });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) throw new Error(getApiError(result, 'No se pudo subir una imagen adicional'));
    additionalImageUrls.push(result.url);
  }
  additionalImageUrls.forEach((url, index) => { mediaPayload[`additional_image_${index + 1}_url`] = url; });
  mediaPayload.additional_content_text = additionalContentTextInput.value.trim();

  return mediaPayload;
}

function clearSelectedMediaState() {
  selectedImageFiles = [];
  selectedVideoFile = null;
  imagePreviews.innerHTML = '';
  imageFilesInput.value = '';
  videoFileInput.value = '';
  videoPreview.innerHTML = '';
}

async function saveProductProvider(productId, payload) {
  const response = await fetch(`${API_URL}/admin/products/${productId}/provider`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider_name: String(payload.provider_name || '').trim(),
      provider_product_url: String(payload.provider_product_url || '').trim(),
      provider_whatsapp: String(payload.provider_whatsapp || '').trim()
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(getApiError(data, 'No se pudieron guardar los datos del proveedor'));
  return data;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.getElementById('product-db-id').value;
  const payload = Object.fromEntries(new FormData(form).entries());
  delete payload.model_file;
  if (!String(payload.name || '').trim()) {
    showMessage('Escribe el nombre del producto.', 'error');
    return;
  }
  // El slug y el identificador público siempre acompañan al nombre,
  // también cuando se está actualizando un producto existente.
  payload.slug = createSlug(payload.name);
  payload.product_id = payload.slug;
  payload.price = parsePrice(payload.price, payload.currency);
  const priceIsValid = payload.currency === 'COP'
    ? Number.isSafeInteger(payload.price) && payload.price >= 0
    : Number.isFinite(payload.price) && payload.price >= 0 && Math.round(payload.price * 100) === payload.price * 100;
  if (!priceIsValid) {
    showMessage(payload.currency === 'COP'
      ? 'Escribe un precio entero válido, por ejemplo 249900.'
      : 'Escribe un precio válido con máximo dos decimales, por ejemplo 2499.99.', 'error');
    return;
  }
  const promoDays = Number(promoDaysInput.value);
  const promoHours = Number(promoHoursInput.value);
  const promoMinutes = Number(promoMinutesInput.value);
  const promoSeconds = Number(promoSecondsInput.value);
  const promoDurationSeconds = promoDays * 86400 + promoHours * 3600 + promoMinutes * 60 + promoSeconds;
  const promoEnabled = promoEnabledInput.checked;
  const promoPercentage = Number(promoPercentageInput.value);
  if (!Number.isSafeInteger(promoDays) || promoDays < 0 || promoDays > 30 || !Number.isSafeInteger(promoHours) || promoHours < 0 || promoHours > 23 || !Number.isSafeInteger(promoMinutes) || promoMinutes < 0 || promoMinutes > 59 || !Number.isSafeInteger(promoSeconds) || promoSeconds < 0 || promoSeconds > 59 || promoDurationSeconds > 2592000 || (promoEnabled && promoDurationSeconds < 1)) {
    showMessage('Define una duración válida entre 1 segundo y 30 días para activar la promoción.', 'error');
    return;
  }
  if (!Number.isSafeInteger(promoPercentage) || promoPercentage < 0 || promoPercentage > 100) {
    showMessage('Usa un descuento entre 0% y 100%.', 'error');
    return;
  }
  payload.promoDurationSeconds = promoDurationSeconds;
  payload.promoPercentage = promoPercentage;
  payload.freeShipping = freeShippingInput.checked;
  payload.promoEnabled = promoEnabled;
  payload.active = document.getElementById('active').checked;
  payload.model_3d_url = '';
  payload.video_url = '';
  const configuredSizes = [...sizesGrid.querySelectorAll('[data-size]')].map((input) => ({
    size_value: input.dataset.size,
    stock: Math.max(0, Math.floor(Number(input.value) || 0))
  }));
  payload.category = storeTypeInput?.value || currentStoreType;
  if (!selectedImageFiles.length && !imageFilesInput.files.length && !JSON.parse(form.dataset.existingImages || '[]').length) {
    showMessage('Debes seleccionar al menos una imagen del producto.', 'error');
    return;
  }
  delete payload.undefined;

  const endpoint = id ? `${API_URL}/admin/products/${id}` : `${API_URL}/admin/products`;
  const method = id ? 'PATCH' : 'POST';
  let saveStage = 'guardar los datos del producto';
  try {
    submitButton.disabled = true;
    showMessage('Guardando producto...', '');
    const modelFile = document.getElementById('model_file').files[0];
    if (modelFile) {
      saveStage = 'subir el modelo 3D';
      showMessage('Subiendo modelo 3D...', '');
      const uploadData = new FormData();
      uploadData.append('model', modelFile);
      const uploadResponse = await fetch(`${API_URL}/admin/upload-model`, { method: 'POST', body: uploadData });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(getApiError(uploadResult, `Error HTTP ${uploadResponse.status} al subir el modelo`));
      payload.model_3d_url = uploadResult.url;
    }
    if (!payload.model_3d_url && id) payload.model_3d_url = form.dataset.existingModelUrl || '';
    saveStage = 'subir las imágenes o el video';
    showMessage('Subiendo imágenes y video...', '');
    Object.assign(payload, await uploadProductMedia());
    saveStage = 'guardar los datos del producto';
    const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) throw new Error(getApiError(data, 'No se pudo guardar el producto'));

    saveStage = 'guardar los datos del proveedor';
    await saveProductProvider(data.id, payload);

    saveStage = 'guardar las tallas y el stock';
    await saveSizes(data.id, configuredSizes.filter((size) => size.stock > 0), currentStoreType);
    await loadProducts();

    clearSelectedMediaState();
    resetForm();
    showMessage(`${id ? 'Producto actualizado' : 'Producto creado'} correctamente.`, 'success', {
      label: id ? 'Actualización completada' : 'Guardado completado',
      title: id ? 'Producto actualizado' : 'Producto creado'
    });
  } catch (error) {
    if (/subir las imágenes|subir las imágenes y el video/i.test(saveStage)) {
      clearPendingImageSelection();
    }
    showMessage(`${id ? 'No se actualizó' : 'No se creó'} el producto: ${getNetworkError(error, saveStage)}`, 'error', {
      label: id ? 'Error de actualización' : 'Error de guardado',
      title: id ? 'No se pudo actualizar' : 'No se pudo crear'
    });
  } finally {
    submitButton.disabled = false;
  }
});

table.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const product = products.find((item) => item.id === Number(button.dataset.id));
  if (!product) return;
  if (button.dataset.action === 'toggle-provider') {
    openProviderModal(product, button);
    return;
  }
  if (button.dataset.action === 'edit') editProduct(product);
  if (button.dataset.action === 'toggle-active') {
    const nextActive = !Boolean(product.active);
    const action = nextActive ? 'activar' : 'desactivar';
    const confirmed = await requestActionConfirmation(
      `${nextActive ? 'Activar' : 'Desactivar'} producto`,
      `¿Quieres ${action} "${product.name}"?`,
      nextActive ? 'Activar producto' : 'Desactivar producto'
    );
    if (!confirmed) return;
    try {
      const response = await fetch(`${API_URL}/admin/products/${product.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: nextActive })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(getApiError(data, `No se pudo ${action} el producto`));
      const statusLabel = nextActive ? 'activado' : 'desactivado';
      showMessage(`Producto ${statusLabel} correctamente.`, 'success', {
        label: 'Cambio de estado completado',
        title: `Producto ${statusLabel}`
      });
      await loadProducts();
    } catch (error) {
      showMessage(getNetworkError(error, `${action} el producto`), 'error', {
        label: 'Error de cambio de estado',
        title: `No se pudo ${action} el producto`
      });
    }
  }
  if (button.dataset.action === 'delete') {
    openDeleteModal(product);
  }
});

providerModal?.addEventListener('click', (event) => {
  if (event.target.closest('[data-close-provider]')) {
    closeProviderModal();
    return;
  }
  const editButton = event.target.closest('[data-action="edit"]');
  if (!editButton) return;
  const product = products.find((item) => item.id === Number(editButton.dataset.id));
  if (!product) return;
  closeProviderModal();
  editProduct(product);
});

document.getElementById('refresh-products').addEventListener('click', loadProducts);
cancelEdit.addEventListener('click', resetForm);
ordersStatusFilter.addEventListener('change', loadOrders);
refreshOrdersButton.addEventListener('click', loadOrders);
reviewsStatusFilter?.addEventListener('change', loadReviews);
refreshReviewsButton?.addEventListener('click', loadReviews);
ordersTable.addEventListener('change', (event) => {
  const select = event.target.closest('.order-status');
  if (select) updateOrderStatus(select);
});

storeLogoFileInput?.addEventListener('change', () => {
  const logoFile = storeLogoFileInput.files?.[0];
  if (!logoFile) {
    renderStoreLogoPreview(currentStoreLogoUrl);
    return;
  }
  if (removeStoreLogoInput) removeStoreLogoInput.checked = false;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    if (!storeLogoPreview) return;
    storeLogoPreview.innerHTML = `<img src="${escapeHtml(String(reader.result || ''))}" alt="Vista previa del nuevo logo">`;
  });
  reader.readAsDataURL(logoFile);
});
removeStoreLogoInput?.addEventListener('change', () => {
  if (removeStoreLogoInput.checked) {
    if (storeLogoFileInput) storeLogoFileInput.value = '';
    if (storeLogoPreview) storeLogoPreview.textContent = 'El logo se eliminará al guardar.';
  } else {
    renderStoreLogoPreview(currentStoreLogoUrl);
  }
});
async function initializeAdmin() {
  try {
    if (!await requireAdminSession()) return;
    setActiveAdminSection(window.location.hash.slice(1));
    loadProducts();
    loadOrders();
    loadReviews();
    loadWhatsAppSettings();
    loadStoreSettings();
  } catch (error) {
    window.location.replace('index.html');
  }
}

initializeAdmin();
