(() => {
  const fallbackIcon = './LOGO_BIGGERS.gif';

  function resolveMediaUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    const apiUrl = window.getApiUrl?.() || '/api';
    return `${apiUrl.replace('/api', '')}/${String(url).replace(/^\/+/, '')}`;
  }

  function setFavicon(url) {
    const iconUrl = url || fallbackIcon;
    let icon = document.querySelector('link[data-dynamic-favicon]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      icon.dataset.dynamicFavicon = 'true';
      document.head.appendChild(icon);
    }
    icon.type = 'image/png';
    icon.href = iconUrl;
  }

  async function loadDynamicFavicon() {
    setFavicon(fallbackIcon);
    if (!window.getApiUrl) return;
    try {
      const response = await fetch(`${window.getApiUrl()}/settings/store`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return;
      if (data.storeLogoUrl) setFavicon(resolveMediaUrl(data.storeLogoUrl));
    } catch (error) {
      console.warn('No se pudo cargar el favicon dinámico:', error.message);
    }
  }

  loadDynamicFavicon();
})();
