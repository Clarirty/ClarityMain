import { waitUntil } from '@vercel/functions';
import { createAccessRequestService } from '../backend/services/accessRequestService.js';
import { notifyAccessRequest } from '../backend/services/accessRequestNotifier.js';
import { handleAccessRequest } from '../backend/services/accessRequestHttp.js';

// En una función de Vercel lo que sigue corriendo después de responder se congela: el aviso por correo se
// registra con `waitUntil` para que termine de enviarse aunque la respuesta ya haya salido.
const service = createAccessRequestService({
  notify: (request) => {
    const sending = notifyAccessRequest(request);
    waitUntil(sending.catch(() => {}));
    return sending;
  },
});

export default async function handler(req, res) {
  const { status, body, headers } = await handleAccessRequest(req, { service });
  for (const [name, value] of Object.entries(headers ?? {})) res.setHeader(name, value);
  res.status(status).json(body);
}
