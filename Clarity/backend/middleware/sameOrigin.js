/**
 * Defensa contra CSRF para las escrituras: si el navegador dice desde qué origen viene la petición
 * (cabecera `Origin`, que siempre manda en POST/PUT/PATCH/DELETE entre sitios) y no es el de la app,
 * se rechaza. La cookie de sesión ya es `SameSite=Lax`; esto cubre además el caso de sitios hermanos
 * (subdominios del mismo sitio), donde `Lax` no protege. Sin `Origin` ni `Sec-Fetch-Site: cross-site` (herramientas, pruebas, servidor a
 * servidor) la petición pasa: esas no las dispara un navegador con la cookie de otra persona.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const sameOriginWrites = (appUrl) => {
  const allowed = new URL(appUrl).origin;
  return (req, res, next) => {
    const origin = req.headers.origin;
    // `Sec-Fetch-Site` lo pone el navegador y la página no lo puede cambiar: "cross-site" es una escritura que
    // otro sitio disparó, venga o no con `Origin`.
    if (req.headers['sec-fetch-site'] === 'cross-site' && origin !== allowed && !SAFE_METHODS.has(req.method)) return res.status(403).json({ error: 'Origen no permitido.' });
    if (SAFE_METHODS.has(req.method) || !origin || origin === allowed) return next();
    return res.status(403).json({ error: 'Origen no permitido.' });
  };
};
