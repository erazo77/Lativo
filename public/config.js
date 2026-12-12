/*
 * Configuración pública de la vitrina.
 *
 * Desarrollo local: no cambies nada; usa http://localhost:3001/api.
 * Producción en el mismo dominio que el backend: no cambies nada; usa /api.
 * Producción con la API en otro hosting: escribe su URL completa en apiUrl.
 * Ejemplo: apiUrl: 'https://mi-api.ejemplo.com/api'
 */
window.APP_CONFIG = {
  apiUrl: ''
};

window.getApiUrl = function getApiUrl() {
  const configuredUrl = String(window.APP_CONFIG?.apiUrl || '').trim();
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');

  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3001/api'
    : '/api';
};
