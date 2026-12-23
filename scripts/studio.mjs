import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync } from 'node:fs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
if (!process.env.DATABASE_URL && existsSync('.var/studio/local.env'))
  process.loadEnvFile('.var/studio/local.env');
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required; see README.md');
if (process.argv[2] === 'admin') {
  process.argv.splice(2, 1);
  await import('../apps/api/dist/studio/admin.js');
} else {
  const api = spawn(process.execPath, ['apps/api/dist/studio/main.js'], {
    stdio: 'inherit',
  });
  let web,
    stopped = false;
  function stop(code) {
    if (stopped) return;
    stopped = true;
    api.kill();
    web?.kill();
    process.exitCode = code;
  }
  api.once('exit', (code) => stop(code || 1));
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => stop(0));
  const port = process.env.API_PORT || 3102;
  let ready = false;
  for (let n = 0; n < 80 && !stopped; n++) {
    await sleep(250);
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/api/health');
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
  }
  if (!ready) {
    stop(1);
    throw Error('API failed to start');
  }
  if (!stopped) {
    web = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', process.argv[2], '-p', process.env.WEB_PORT || '3000'],
      { cwd: 'apps/studio', stdio: 'inherit' },
    );
    const [code] = await once(web, 'exit');
    stop(code || 0);
  }
}
