// Runs several independent instances against one Postgres, to demonstrate that the app is
// stateless and that concurrent workers coordinate only through the database:
//   api-1 on :3000, api-2 on :3001 (APP_ROLE=api) and worker-1, worker-2 (APP_ROLE=worker).
// Open either port; sessions, conversations and schedules are shared. Ctrl+C stops all.
import { spawn } from 'node:child_process';
import path from 'node:path';

const serverDir = path.resolve(import.meta.dirname, '../apps/server');
const tsxCli = path.join(serverDir, 'node_modules/tsx/dist/cli.mjs');

const API_PORTS = [3000, 3001];
const trustedOrigins = API_PORTS.map((port) => `http://localhost:${port}`).join(',');

const instances = [
  ...API_PORTS.map((port, i) => ({
    name: `api-${i + 1}`,
    env: { APP_ROLE: 'api', PORT: String(port) },
  })),
  // Workers serve only health endpoints, on their own ports.
  { name: 'worker-1', env: { APP_ROLE: 'worker', PORT: '3010' } },
  { name: 'worker-2', env: { APP_ROLE: 'worker', PORT: '3011' } },
];

const children = instances.map(({ name, env }) => {
  const child = spawn(process.execPath, [tsxCli, 'src/main.ts'], {
    cwd: serverDir,
    env: { ...process.env, TRUSTED_ORIGINS: trustedOrigins, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = (stream, out) =>
    stream.on('data', (chunk) => {
      for (const line of chunk.toString().split('\n').filter(Boolean))
        out.write(`[${name}] ${line}\n`);
    });
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.on('exit', (code, signal) => {
    console.log(`[${name}] exited (${signal ?? code})`);
    stopAll();
  });
  return child;
});

let stopping = false;
function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
}
process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
