import { waitUntil } from '@vercel/functions';
import { createAccessRequestService } from '../backend/services/accessRequestService.js';
import { notifyAccessRequest } from '../backend/services/accessRequestNotifier.js';
import { clientIp, handleAccessRequest } from '../backend/services/accessRequestHttp.js';
import { createWindowLimiter } from '../backend/utils/windowLimiter.js';

// En una función de Vercel lo que sigue corriendo después de responder se congela: el aviso por correo se
// registra con `waitUntil` para que termine de enviarse aunque la respuesta ya haya salido.
const service = createAccessRequestService({
  notify: (request) => {
    const sending = notifyAccessRequest(request);
    waitUntil(sending.catch(() => {}));
    return sending;
  },
});

// Mismo tope que la ruta de Express (5 por hora y por IP), pero por instancia: la función no comparte memoria entre
// instancias. El tope total por hora contra la base (accessRequestService) cubre lo que este no puede.
const limiter = createWindowLimiter({ limit: 5, windowMs: 60 * 60 * 1000 });

export default async function handler(req, res) {
  const { status, body, headers } = await handleAccessRequest({ method: req.method, headers: req.headers, body: req.body, ip: clientIp(req.headers, req.socket?.remoteAddress) }, { service, limiter });
  for (const [name, value] of Object.entries(headers ?? {})) res.setHeader(name, value);
  res.status(status).json(body);
}
