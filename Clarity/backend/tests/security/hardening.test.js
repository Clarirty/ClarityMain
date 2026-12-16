import { MulterError } from 'multer';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import app from '../../app.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { HttpError, sendRouteError } from '../../utils/httpErrors.js';
import { authAs, state } from '../helpers/fakes.js';

const fakeResponse = () => {
  const res = { headersSent: false };
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};

describe('H-09 cabeceras de seguridad', () => {
  it('responde con las cabeceras de helmet y sin x-powered-by', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('H-23 endpoint de diagnóstico', () => {
  it('session-debug ya no existe', async () => {
    const res = await request(app).get('/api/auth/session-debug');
    expect(res.status).toBe(404);
  });
});

describe('H-07 límite de peticiones', () => {
  it('las rutas públicas de autenticación responden 429 al excederse', async () => {
    const statuses = [];
    for (let attempt = 0; attempt < 110; attempt += 1) {
      const res = await request(app).get('/api/auth/accept-invite/token-de-prueba');
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 50).every((status) => status === 200)).toBe(true);
    expect(statuses).toContain(429);
  });

  it('el 429 explica el motivo en JSON', async () => {
    let last;
    for (let attempt = 0; attempt < 110; attempt += 1) {
      last = await request(app).get('/api/auth/accept-invite/token-de-prueba');
    }
    expect(last.status).toBe(429);
    expect(last.body.error).toMatch(/demasiados/i);
  });
});

describe('H-07 tamaño de las peticiones', () => {
  it('rechaza con 413 un cuerpo grande en rutas que no lo necesitan', async () => {
    authAs.admin();
    const res = await request(app).put('/api/templates/user_welcome').send({ body: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.error).toBeDefined();
  });

  it('sigue aceptando adjuntos grandes en tickets', async () => {
    authAs.employee();
    const attachment = `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(750_000)]).toString('base64')}`;
    const res = await request(app)
      .post('/api/tickets')
      .send({ title: 'Captura', description: 'Con imagen', attachment_url: attachment });
    expect(res.status).toBe(201);
  });
});

describe('H-18 manejo central de errores', () => {
  it('un JSON mal formado responde 400 sin detalles internos', async () => {
    authAs.admin();
    const res = await request(app)
      .put('/api/templates/user_welcome')
      .set('Content-Type', 'application/json')
      .send('{"body": ');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/JSON|position|token|stack/i);
  });

  it('un error inesperado responde 500 genérico y no revela el mensaje', () => {
    const res = fakeResponse();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    errorHandler(new Error('connection to db-prod-01 refused'), { method: 'GET', url: '/x' }, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('db-prod-01');
  });

  it('un archivo demasiado grande responde 413', () => {
    const res = fakeResponse();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    errorHandler(new MulterError('LIMIT_FILE_SIZE'), { method: 'POST', url: '/x' }, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(413);
  });

  it('un error del cliente se registra en una línea; solo los errores internos llevan traza completa', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    errorHandler(Object.assign(new Error('request entity too large'), { status: 413 }), { method: 'PUT', url: '/x' }, fakeResponse(), vi.fn());
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0].join(' ')).not.toMatch(/\n\s+at /);

    errorHandler(new Error('fallo interno'), { method: 'GET', url: '/y' }, fakeResponse(), vi.fn());
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0].join(' ')).toMatch(/\n\s+at /);
  });

  it('delega si la respuesta ya empezó', () => {
    const res = fakeResponse();
    res.headersSent = true;
    const next = vi.fn();
    const error = new Error('tarde');
    errorHandler(error, { method: 'GET', url: '/x' }, res, next);
    expect(next).toHaveBeenCalledWith(error);
  });
});

describe('H-18 las rutas no devuelven mensajes de la base de datos', () => {
  const dbError = { data: null, error: { message: 'relation "public.tabla_secreta" does not exist', code: '42P01' } };

  it.each(['/api/courses', '/api/templates', '/api/dashboard/metrics', '/api/taxonomy'])('GET %s', async (path) => {
    authAs.admin();
    state.defaultResult = dbError;
    const res = await request(app).get(path);
    expect(JSON.stringify(res.body)).not.toContain('tabla_secreta');
  });
});

describe('H-18 sendRouteError', () => {
  it('muestra el mensaje de los errores de negocio (HttpError o status 4xx)', () => {
    const res = fakeResponse();
    sendRouteError(res, new HttpError(409, 'La habilidad ya existe.'));
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'La habilidad ya existe.' });

    const conflict = Object.assign(new Error('Otro revisor decidió primero.'), { status: 409 });
    const res2 = fakeResponse();
    sendRouteError(res2, conflict);
    expect(res2.json).toHaveBeenCalledWith({ error: 'Otro revisor decidió primero.' });
  });

  it('oculta cualquier otro error y usa el mensaje de respaldo', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = fakeResponse();
    sendRouteError(res, new Error('relation "x" does not exist'), 'No pudimos cargar los cursos.');
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'No pudimos cargar los cursos.' });

    const res2 = fakeResponse();
    sendRouteError(res2, Object.assign(new Error('detalle'), { status: 500 }));
    expect(JSON.stringify(res2.json.mock.calls)).not.toContain('detalle');
  });
});
