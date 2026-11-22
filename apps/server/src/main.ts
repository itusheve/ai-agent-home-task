import { loadEnv } from './config/env.ts';
import { createDatabase } from './db/client.ts';
import { buildApp } from './http/app.ts';

const env = loadEnv();
const database = createDatabase(env.DATABASE_URL);

const runsApi = env.APP_ROLE === 'api' || env.APP_ROLE === 'all';
const app = runsApi ? await buildApp({ env, database }) : undefined;

if (app) {
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

// Graceful shutdown: stop accepting requests, then release DB connections.
let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down...`);
  await app?.close();
  await database.pool.end();
  process.exit(0);
}
process.on('SIGINT', (signal) => void shutdown(signal));
process.on('SIGTERM', (signal) => void shutdown(signal));
