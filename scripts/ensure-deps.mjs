import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const isInstalled = () =>
  ['node_modules/.modules.yaml', 'apps/server/node_modules', 'apps/web/node_modules'].every((p) =>
    existsSync(path.join(root, p)),
  );

export function ensureDependencies() {
  if (isInstalled()) return;
  console.log('Installing dependencies with pnpm (via corepack)...');
  const result = spawnSync(
    'corepack',
    ['pnpm', 'install', '--frozen-lockfile', '--config.confirmModulesPurge=false'],
    {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
    },
  );
  if (result.error || result.status !== 0) {
    console.error(
      '\nCould not install dependencies. corepack ships with Node.js 24; check `corepack --version`.\n',
    );
    process.exit(result.status ?? 1);
  }
}

const runByNpm = process.env.npm_config_user_agent?.startsWith('npm/') ?? false;

if (import.meta.main && (process.argv[2] !== '--when-npm' || runByNpm)) ensureDependencies();
