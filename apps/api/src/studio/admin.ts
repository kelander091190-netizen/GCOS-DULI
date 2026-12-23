import { z } from 'zod';
import { init, pool, tx } from './db';
import { hashPassword, normalizeEmail } from '../auth/crypto';
async function admin() {
  const email = normalizeEmail(process.argv[2] || ''),
    password = process.env.GCOS_ADMIN_PASSWORD;
  if (
    !z.string().email().max(254).safeParse(email).success ||
    !password ||
    password.length < 14 ||
    password.length > 128
  )
    throw Error('Provide a valid email and GCOS_ADMIN_PASSWORD (14 to 128 characters)');
  await init();
  const passwordHash = await hashPassword(password);
  await tx(async (db) => {
    const result = await db.query(
      "INSERT INTO members(email,password_hash,role,name) VALUES ($1,$2,'admin','平台管理员') ON CONFLICT DO NOTHING",
      [email, passwordHash],
    );
    if (!result.rowCount) throw Error('Email already in use. No changes made.');
  });
  console.log('Admin created');
}
admin()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
