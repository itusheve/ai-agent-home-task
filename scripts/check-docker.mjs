// Fails fast with a readable message instead of a cryptic compose error.
import { spawnSync } from 'node:child_process';

const result = spawnSync('docker', ['info'], { stdio: 'ignore' });

if (result.error || result.status !== 0) {
  console.error(
    '\nDocker is not running (or not installed).\n' +
      'Start Docker Desktop (or the Docker daemon) and run the command again.\n',
  );
  process.exit(1);
}
