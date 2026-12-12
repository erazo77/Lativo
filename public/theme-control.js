(function initializeThemeControl() {
  const themeToggle = document.getElementById('theme-toggle');
  const cartCount = document.getElementById('header-cart-count');

  function updateCartCount() {
    if (!cartCount) return;
    try {
      const cart = JSON.parse(localStorage.getItem('store-cart') || '[]');
      const itemCount = Array.isArray(cart)
        ? cart.reduce((total, item) => total + Math.max(0, Number(item?.quantity) || 0), 0)
        : 0;
      cartCount.textContent = String(itemCount);
    } catch {
      cartCount.textContent = '0';
    }
  }

  function applyTheme(theme) {
    const isLightTheme = theme === 'light';
    document.documentElement.dataset.theme = isLightTheme ? 'light' : 'dark';
    if (!themeToggle) return;
    themeToggle.setAttribute('aria-pressed', String(isLightTheme));
    themeToggle.setAttribute('aria-label', isLightTheme ? 'Activar modo noche' : 'Activar modo día');
    const icon = themeToggle.querySelector('.theme-toggle-icon');
    if (icon) icon.textContent = isLightTheme ? '☾' : '☀';
  }

  let savedTheme = 'light';
  try {
    savedTheme = localStorage.getItem('store-theme') || 'light';
  } catch {
    // Usa el tema claro durante esta visita si el almacenamiento está bloqueado.
  }
  applyTheme(savedTheme);
  updateCartCount();

  window.addEventListener('storage', (event) => {
    if (event.key === 'store-cart') updateCartCount();
  });

  themeToggle?.addEventListener('click', () => {
    const nextTheme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(nextTheme);
    try {
      localStorage.setItem('store-theme', nextTheme);
    } catch {
      // El tema permanece activo durante esta visita.
    }
  });
})();
