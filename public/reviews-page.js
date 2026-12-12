const API_URL = window.getApiUrl();
const reviewsSection = document.getElementById('reviews-page-section');
const reviewsSummary = document.getElementById('reviews-summary');
const reviewsList = document.getElementById('reviews-list');
const reviewForm = document.getElementById('review-form');
const reviewRating = document.getElementById('review-rating');
const reviewFormMessage = document.getElementById('review-form-message');
const storeNameElement = document.getElementById('reviews-store-name');
const storeLogoElement = document.getElementById('reviews-store-logo');
const reviewsDots = document.getElementById('reviews-carousel-dots');
let selectedRating = 0;
let selectedSlug = '';

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
function resolveMediaUrl(url) { return url && /^https?:\/\//i.test(url) ? url : `${API_URL.replace('/api', '')}/${String(url || '').replace(/^\/+/, '')}`; }
function formatDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(date); }
function reviewInitials(name) { return String(name || 'Cliente').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'C'; }
function avatarHue(name) { return [...String(name || 'Cliente')].reduce((total, char) => total + char.charCodeAt(0), 0) % 360; }
function reviewCard(review) { const name = String(review.reviewer_name || 'Cliente'); const rating = Math.min(5, Math.max(1, Number(review.rating) || 0)); const date = formatDate(review.created_at); const productName = String(review.product_name || 'Producto de la tienda'); return `<article class="review-card"><header class="review-card-header"><span class="review-avatar" style="--review-avatar-hue: ${avatarHue(name)}" aria-hidden="true">${escapeHtml(reviewInitials(name))}</span><div class="reviewer-details"><strong>${escapeHtml(name)}</strong><span class="reviewer-label">Sobre ${escapeHtml(productName)}</span></div><span class="review-card-rating" aria-label="${rating} de 5 estrellas">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</span></header><p>“${escapeHtml(review.comment)}”</p><footer class="review-card-footer"><span class="review-date">${date ? `Publicado el ${date}` : 'Opinión publicada'}</span><span class="review-badge">Experiencia real</span></footer></article>`; }
function updateReviewsCarousel() { if (!reviewsList) return; const cards = [...reviewsList.querySelectorAll('.review-card')]; const previous = document.querySelector('[data-reviews-direction="previous"]'); const next = document.querySelector('[data-reviews-direction="next"]'); const update = () => { const maxScroll = reviewsList.scrollWidth - reviewsList.clientWidth; const canScroll = cards.length > 1 && maxScroll > 4; if (previous) previous.disabled = !canScroll || reviewsList.scrollLeft < 4; if (next) next.disabled = !canScroll || reviewsList.scrollLeft >= maxScroll - 4; if (reviewsDots) { const active = cards.reduce((closest, card, index) => Math.abs(card.offsetLeft - reviewsList.scrollLeft) < Math.abs(cards[closest].offsetLeft - reviewsList.scrollLeft) ? index : closest, 0); reviewsDots.querySelectorAll('button').forEach((dot, index) => { dot.classList.toggle('is-active', index === active); dot.setAttribute('aria-current', String(index === active)); }); } }; if (reviewsDots) reviewsDots.innerHTML = cards.length > 1 ? cards.map((_, index) => `<button type="button" aria-label="Ir a la opinión ${index + 1}" aria-current="false"></button>`).join('') : ''; reviewsDots?.querySelectorAll('button').forEach((dot, index) => dot.addEventListener('click', () => cards[index]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' }))); reviewsList.onscroll = update; window.requestAnimationFrame(update); }
document.addEventListener('click', (event) => { const control = event.target.closest('[data-reviews-direction]'); if (!control || !reviewsList) return; const card = reviewsList.querySelector('.review-card'); reviewsList.scrollBy({ left: (card?.offsetWidth || 280) * (control.dataset.reviewsDirection === 'next' ? 1 : -1), behavior: 'smooth' }); });
function setRating(value) { selectedRating = Number(value) || 0; reviewRating.querySelectorAll('[data-rating]').forEach((button) => { const active = Number(button.dataset.rating) <= selectedRating; button.classList.toggle('is-selected', active); button.setAttribute('aria-checked', String(Number(button.dataset.rating) === selectedRating)); }); }
function renderReviews(reviews) {
  const list = Array.isArray(reviews) ? reviews : [];
  const count = list.length;
  const average = count ? list.reduce((total, review) => total + (Number(review.rating) || 0), 0) / count : 0;
  reviewsSummary.innerHTML = `<strong>${average ? average.toFixed(1) : '--'}</strong><span class="review-stars">${'★'.repeat(Math.round(average))}${'☆'.repeat(5 - Math.round(average))}</span><small>${count} opinión${count === 1 ? '' : 'es'}</small>`;
  reviewsList.innerHTML = count ? list.map(reviewCard).join('') : '<p class="reviews-empty">Aún no hay opiniones publicadas. Sé la primera persona en compartir su experiencia.</p>';
  updateReviewsCarousel();
  reviewsSection.hidden = false;
}
async function loadPage() {
  try {
    const [productsResponse, settingsResponse, reviewsResponse] = await Promise.all([fetch(`${API_URL}/products`, { cache: 'no-store' }), fetch(`${API_URL}/settings/store`, { cache: 'no-store' }), fetch(`${API_URL}/reviews`, { cache: 'no-store' })]);
    const products = await productsResponse.json(); const settings = await settingsResponse.json().catch(() => ({})); const reviews = await reviewsResponse.json().catch(() => []);
    if (!productsResponse.ok) throw new Error(products.error || 'No se pudo cargar el catálogo');
    if (!reviewsResponse.ok) throw new Error(reviews.error || 'No se pudieron cargar las opiniones');
    if (settings.storeName) { storeNameElement.textContent = settings.storeName; document.title = `Opiniones | ${settings.storeName}`; }
    if (settings.storeLogoUrl) { storeLogoElement.src = resolveMediaUrl(settings.storeLogoUrl); storeLogoElement.alt = `Logo de ${settings.storeName || 'la tienda'}`; storeLogoElement.hidden = false; }
    const requestedSlug = new URLSearchParams(window.location.search).get('product') || products[0]?.slug;
    selectedSlug = products.some((product) => product.slug === requestedSlug) ? requestedSlug : products[0]?.slug || '';
    document.getElementById('reviews-page-title').textContent = 'Opiniones de nuestros clientes';
    renderReviews(reviews);
  } catch (error) { reviewsSection.hidden = false; reviewsList.innerHTML = `<p class="reviews-empty">${escapeHtml(error.message || 'No se pudieron cargar las opiniones.')}</p>`; }
}
reviewRating.addEventListener('click', (event) => { const button = event.target.closest('[data-rating]'); if (button) setRating(button.dataset.rating); });
reviewRating.addEventListener('mouseover', (event) => { const button = event.target.closest('[data-rating]'); if (button) reviewRating.querySelectorAll('[data-rating]').forEach((star) => star.classList.toggle('is-preview', Number(star.dataset.rating) <= Number(button.dataset.rating))); });
reviewRating.addEventListener('mouseleave', () => reviewRating.querySelectorAll('[data-rating]').forEach((star) => star.classList.remove('is-preview')));
reviewForm.addEventListener('submit', async (event) => { event.preventDefault(); if (!selectedRating || !selectedSlug) { reviewFormMessage.textContent = 'Selecciona un producto y una calificación.'; return; } const formData = new FormData(reviewForm); const button = reviewForm.querySelector('button[type="submit"]'); button.disabled = true; reviewFormMessage.textContent = 'Enviando tu opinión...'; try { const response = await fetch(`${API_URL}/products/${encodeURIComponent(selectedSlug)}/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reviewer_name: String(formData.get('reviewer_name') || '').trim(), reviewer_email: String(formData.get('reviewer_email') || '').trim(), rating: selectedRating, comment: String(formData.get('comment') || '').trim() }) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || 'No se pudo enviar la opinión'); reviewForm.reset(); setRating(0); reviewFormMessage.textContent = data.message || 'Tu opinión quedó pendiente de revisión.'; } catch (error) { reviewFormMessage.textContent = error.message; } finally { button.disabled = false; } });
loadPage();
