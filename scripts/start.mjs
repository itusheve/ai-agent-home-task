import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { assertDockerRunning } from './check-docker.mjs';
import { ensureDependencies } from './ensure-deps.mjs';

const root = path.resolve(import.meta.dirname, '..');
const serverDir = path.join(root, 'apps/server');
const webDir = path.join(root, 'apps/web');

function step(label, command, args, cwd) {
  console.log(`\n→ ${label}`);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(`\n${label} failed.`);
    process.exit(result.status ?? 1);
  }
}

ensureDependencies();
assertDockerRunning();
step('Starting Postgres (Docker)', 'docker', ['compose', 'up', '-d', '--wait'], root);
step(
  'Applying database migrations',
  process.execPath,
  ['--import', 'tsx', 'src/db/migrate-cli.ts'],
  serverDir,
);
step(
  'Building the web app',
  process.execPath,
  [path.join(webDir, 'node_modules/vite/bin/vite.js'), 'build'],
  webDir,
);

console.log('\n→ Starting the app on http://localhost:3000 (Ctrl+C to stop)\n');
const server = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
  cwd: serverDir,
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code, signal) => process.exit(code ?? (signal ? 0 : 1)));
