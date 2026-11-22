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
