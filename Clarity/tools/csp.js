/**
 * Política de seguridad de contenido (CSP) del frontend. Se inyecta como etiqueta meta en el HTML
 * de producción (no en desarrollo: el servidor de Vite necesita scripts en línea para recargar).
 * Una etiqueta meta no admite `frame-ancestors`; contra el enmarcado hay que usar la cabecera
 * `X-Frame-Options`/`frame-ancestors` en el servidor que sirva el frontend.
 */
export function buildCsp({ apiUrl } = {}) {
  let apiOrigin = null;
  try {
    apiOrigin = apiUrl ? new URL(apiUrl).origin : null;
  } catch {
    apiOrigin = null;
  }

  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'", 'https://www.youtube.com', 'https://s.ytimg.com'],
    // Los estilos en línea los usa React (atributo style) y las fuentes vienen de Google Fonts.
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'blob:', 'https:'],
    'frame-src': ['https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://player.vimeo.com'],
    'connect-src': ["'self'", ...(apiOrigin ? [apiOrigin] : [])],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** Plugin de Vite: añade la etiqueta meta de CSP solo al construir para producción. */
export function cspPlugin({ apiUrl } = {}) {
  return {
    name: 'clarity-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp({ apiUrl }) }, injectTo: 'head-prepend' },
    ],
  };
}
