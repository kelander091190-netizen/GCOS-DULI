// Optional development cluster. Never stops or changes a user-supplied database.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
const { Client } = createRequire(new URL('../apps/api/package.json', import.meta.url))('pg');
const folder = resolve('.var/studio');
const data = join(folder, 'data');
const config = join(folder, 'local.env');
const pwfile = join(folder, 'init-password');
const port = 55440;
const auth = () => randomBytes(24).toString('hex');
const ctl = (...args) => execFileSync('pg_ctl', ['-D', data, ...args], { stdio: 'inherit' });
if (process.argv[2] === 'stop') {
  if (existsSync(config) && existsSync(join(data, 'postmaster.pid')))
    ctl('-m', 'fast', '-w', 'stop');
  process.exit(0);
}
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
if (process.env.DATABASE_URL)
  throw new Error('DATABASE_URL is already set. Use pnpm start with that database.');
if (process.getuid?.() === 0) throw new Error('Run PostgreSQL as an ordinary user.');
for (const bin of ['pg_ctl', 'initdb']) execFileSync(bin, ['--version']);
mkdirSync(folder, { recursive: true, mode: 0o700 });
if (!existsSync(join(data, 'PG_VERSION'))) {
  if (!existsSync(pwfile)) writeFileSync(pwfile, auth(), { flag: 'wx', mode: 0o600 });
  execFileSync(
    'initdb',
    [
      '-D',
      data,
      '--locale=C',
      '--encoding=UTF8',
      '-U',
      'studio_init',
      '--pwfile=' + pwfile,
      '--auth=scram-sha-256',
    ],
    { stdio: 'inherit' },
  );
}
if (spawnSync('pg_ctl', ['-D', data, 'status']).status !== 0) {
  ctl('-o', '-p ' + port + ' -h 127.0.0.1 -k ""', '-l', join(folder, 'server.log'), '-w', 'start');
}
if (!existsSync(config)) {
  const db = new Client({
    host: '127.0.0.1',
    port,
    user: 'studio_init',
    password: readFileSync(pwfile, 'utf8'),
    database: 'postgres',
  });
  await db.connect();
  try {
    const secret = auth();
    // The only interpolated value consists of locally generated hexadecimal digits.
    await db.query('BEGIN');
    await db.query(
      "CREATE ROLE studio_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '" + secret + "'",
    );
    await db.query('CREATE SCHEMA studio AUTHORIZATION studio_app');
    await db.query('COMMIT');
    writeFileSync(
      config,
      'DATABASE_URL=postgresql://studio_app:' +
        secret +
        '@127.0.0.1:' +
        port +
        '/postgres\nGCOS_SANDBOX=1\n',
      { flag: 'wx', mode: 0o600 },
    );
  } finally {
    await db.end();
  }
}
process.loadEnvFile(config);
const check = new Client({ connectionString: process.env.DATABASE_URL });
await check.connect();
try {
  await check.query('SELECT 1');
  console.log('Studio local PostgreSQL ready on loopback port ' + port);
} finally {
  await check.end();
}
