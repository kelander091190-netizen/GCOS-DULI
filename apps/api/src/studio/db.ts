import { Pool, PoolClient } from 'pg';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { hashToken } from '../auth/crypto';
import type { Request } from 'express';
export type DB = PoolClient;
export type Actor = {
  id: string;
  role: 'buyer' | 'merchant' | 'admin';
  name: string;
  identity: string;
  profile: Record<string, unknown>;
};
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required');
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  options: '-c search_path=studio -c statement_timeout=15000',
  max: 12,
});
export async function tx<T>(fn: (db: DB) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (e) {
    await db.query('ROLLBACK');
    if ((e as { code?: string }).code === '23505')
      throw new ConflictException('记录已存在，请刷新后重试');
    throw e;
  } finally {
    db.release();
  }
}
export async function init() {
  await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(22034851)');
    await db.query(readFileSync(resolve(__dirname, '../../studio.sql'), 'utf8'));
    await db.query('DELETE FROM sessions WHERE expires<=now()');
  });
}
export const bad = (msg: string): never => {
  throw new BadRequestException(msg);
};
export function check(condition: unknown, msg = '请求无效'): asserts condition {
  if (!condition) bad(msg);
}
export function found<T>(row: T | undefined): T {
  if (!row) throw new NotFoundException('记录不存在或不可访问');
  return row;
}
export function assertVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ConflictException('记录已更新，请刷新后再编辑');
}
export async function actor(db: DB, req: Request, optional = false): Promise<Actor> {
  const digest = hashToken(req.cookies.sid || '');
  const a = (
    await db.query<Actor>(
      'SELECT m.id,m.role,m.name,m.identity,m.profile FROM sessions s JOIN members m ON m.id=s.member WHERE digest=$1 AND expires>now()',
      [digest],
    )
  ).rows[0];
  if (!optional && !a) throw new UnauthorizedException('请先登录');
  return a;
}
export function requireRole(a: Actor, role: Actor['role']) {
  if (a.role !== role) throw new ForbiddenException('此账号没有操作权限');
}
export async function audit(db: DB, a: Actor, action: string, id: string) {
  await db.query('INSERT INTO audit(actor,action,target) VALUES ($1,$2,$3)', [a.id, action, id]);
}
