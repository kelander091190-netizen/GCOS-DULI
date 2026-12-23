// Run against a disposable Postgres cluster. Refuse to reuse a running server.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseEnv } from 'node:util';
for (const port of [55440, 3102, 3111]) {
  const probe = createServer().listen(port, '127.0.0.1');
  await once(probe, 'listening');
  await new Promise((done) => probe.close(done));
}
const root = mkdtempSync(join(tmpdir(), 'gcos-e2e-'));
const env = {
  ...process.env,
  WEB_PORT: '3111',
  API_PORT: '3102',
  TEST_URL: 'http://127.0.0.1:3111',
  TEST_API: 'http://127.0.0.1:3102/api',
  GCOS_TEST_FIXTURES: '1',
  GCOS_AI_ENABLED: '0',
  COOKIE_SECURE: '0',
};
delete env.DATABASE_URL;
const cluster = (...args) =>
  execFileSync(process.execPath, [resolve('scripts/studio-db.mjs'), ...args], {
    cwd: root,
    env,
    stdio: 'inherit',
  });
async function run(entry) {
  const child = spawn(process.execPath, [entry], { env, stdio: 'inherit' });
  const [code] = await once(child, 'exit');
  if (code !== 0) throw Error(entry + ' failed');
}
async function scenario(enabled) {
  env.GCOS_SANDBOX = enabled ? '1' : '0';
  env.TEST_DISABLED = enabled ? '0' : '1';
  const cmd = enabled ? ['scripts/studio.mjs', 'start'] : ['apps/api/dist/studio/main.js'];
  const server = spawn(process.execPath, cmd, { env, stdio: 'inherit' });
  const ended = once(server, 'exit');
  try {
    const base = enabled ? env.TEST_URL + '/api' : env.TEST_API;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null || server.signalCode) throw Error('service exited');
      await sleep(250);
      const result = await fetch(base + '/state', { signal: AbortSignal.timeout(3000) }).catch(
        () => null,
      );
      if (result?.ok && (await result.json()).sandbox === enabled) {
        await run('tests/studio-api.cjs');
        if (enabled) await run('tests/studio-flows.cjs');
        return;
      }
    }
    throw Error('startup timeout');
  } finally {
    server.kill('SIGTERM');
    await ended;
  }
}
try {
  cluster();
  env.DATABASE_URL = parseEnv(
    readFileSync(join(root, '.var/studio/local.env'), 'utf8'),
  ).DATABASE_URL;
  await scenario(false);
  await scenario(true);
} finally {
  cluster('stop');
  rmSync(root, { recursive: true, force: true });
}
