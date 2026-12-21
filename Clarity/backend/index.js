import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

// Un solo .env para todo el proyecto, ubicado en Clarity/.env (no en Clarity/backend/.env).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { default: app } = await import('./app.js');
const { startBankWorker } = await import('./services/diagnostic/banks/bankWorkerBootstrap.js');

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`Servidor backend ejecutándose en el puerto ${PORT}`);
});

// Generación de bancos de preguntas en segundo plano (ver DISENO_EXAMENES_AUTOMATICOS.md).
const bankWorker = startBankWorker();

// Apagado ordenado: deja de aceptar peticiones y espera al trabajo en curso (si no termina, el arrendamiento lo libera).
let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} recibido: apagando...`);
  server.close();
  bankWorker.stop().finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 15000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Una promesa rechazada sin manejar mata el proceso en Node 15+: se registra y el servidor sigue atendiendo a todos.
process.on('unhandledRejection', (reason) => {
  console.error('[BACKEND] unhandledRejection:', reason instanceof Error ? reason.stack : reason);
});
