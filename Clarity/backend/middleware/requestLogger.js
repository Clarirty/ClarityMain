import { randomUUID } from 'node:crypto';

/**
 * Una línea JSON por petición (id, método, ruta sin consulta, resultado, duración, IP), fácil de
 * filtrar en cualquier plataforma de logs. El id viaja en la cabecera `X-Request-Id` para poder
 * cruzar un error visto por una persona con su línea en el log. En pruebas no escribe nada.
 */
// La ruta sin consulta y sin el token de invitación: ese token vale 14 días y no debe quedar en los logs.
export const loggablePath = url => url.split('?')[0].replace(/(\/accept-invite\/)[^/]+/, '$1:token');

export function requestLogger(req, res, next) {
  const id = randomUUID();
  const startedAt = process.hrtime.bigint();
  res.set('X-Request-Id', id);

  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        id,
        method: req.method,
        path: loggablePath(req.originalUrl),
        status: res.statusCode,
        ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6),
        ip: req.ip,
        actor: req.auth?.userId ?? null,
      })
    );
  });
  next();
}
