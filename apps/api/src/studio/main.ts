import 'reflect-metadata';
import {
  Module,
  Controller,
  Get,
  Post,
  Req,
  Res,
  Body,
  Param,
  UnauthorizedException,
  HttpException,
  BadRequestException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import express, { Request, Response, NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  generateSessionToken,
  hashToken,
  normalizeEmail,
  hashPassword,
  verifyPassword,
} from '../auth/crypto';
import { init, tx, pool, actor, check, requireRole, found, bad, audit } from './db';
import { buy, move, saveSite, saveProduct, key, builtin } from './commerce';
import { tick, savePost, prefs, verifyFile } from './runtime';
import { generate } from './ai';
import { snapshot, storefront } from './state';
const login = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128),
  role: z.enum(['merchant', 'buyer']).optional(),
  name: z.string().trim().min(1).max(40).optional(),
});
const uuid = z.string().uuid();
const guarded = async <T>(fn: () => Promise<T>) => {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof z.ZodError)
      throw new BadRequestException('请检查字段 ' + err.issues[0].path.join('.'));
    if (err instanceof HttpException) throw err;
    console.error(
      'Request failed',
      err instanceof Error ? err.name : 'unknown',
      (err as { code?: string }).code,
    );
    throw new HttpException('请求暂时无法完成，请刷新后重试', 500);
  }
};
@Controller('api')
class Api {
  @Get('health') async health() {
    await pool.query('SELECT 1');
    return { ready: true };
  }
  @Post('auth/:mode') async auth(
    @Param('mode') mode: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return guarded(async () => {
      const token = generateSessionToken();
      const role = await tx(async (db) => {
        await db.query('DELETE FROM sessions WHERE digest=$1', [hashToken(req.cookies.sid || '')]);
        if (mode === 'logout') return '';
        const p = login.parse(body),
          email = normalizeEmail(p.email);
        let user;
        if (mode === 'register') {
          check(p.name && p.role, '需要名称与账号类型');
          user = (
            await db.query(
              'INSERT INTO members(email,password_hash,name,role) VALUES ($1,$2,$3,$4) RETURNING id,role',
              [email, await hashPassword(p.password), p.name, p.role],
            )
          ).rows[0];
        } else {
          check(mode === 'login');
          user = (
            await db.query('SELECT id,role,password_hash FROM members WHERE email=$1', [email])
          ).rows[0];
          if (!user || !(await verifyPassword(p.password, user.password_hash)))
            throw new UnauthorizedException('邮箱或密码不正确');
        }
        await db.query(
          "INSERT INTO sessions(digest,member,expires) VALUES ($1,$2,now()+interval '7 days')",
          [hashToken(token), user.id],
        );
        return user.role;
      });
      res.cookie('sid', role ? token : '', {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE === '1',
        sameSite: 'lax',
        maxAge: role ? 604800000 : 0,
        path: '/',
      });
      return { role };
    });
  }
  @Get('state') state(@Req() req: Request) {
    return guarded(() => tx(async (db) => snapshot(db, await actor(db, req, true))));
  }
  @Get('site/:id') site(@Param('id') id: string) {
    return guarded(() => tx((db) => storefront(db, key.parse(id))));
  }
  @Post('generate') generateText(@Body() body: unknown, @Req() req: Request) {
    return guarded(async () => {
      const a = await tx((db) => actor(db, req));
      requireRole(a, 'merchant');
      return generate(body);
    });
  }
  @Post('visit') visit(@Body() body: unknown) {
    return guarded(() =>
      tx(async (db) => {
        const b = z.object({ site: key, job: uuid.optional() }).parse(body);
        await db.query(
          `INSERT INTO visits(site,job) SELECT site,j.id FROM current_releases r LEFT JOIN (SELECT j.id,p.doc FROM jobs j JOIN posts p ON j.post=p.id WHERE j.id=$2 AND j.state='SUCCEEDED') j ON j.doc->>'product'=ANY(r.products) WHERE site=$1`,
          [b.site, b.job || null],
        );
        return { ok: true };
      }),
    );
  }
  @Post('act/:name') action(
    @Param('name') name: string,
    @Req() req: Request,
    @Body() body: Record<string, unknown>,
  ) {
    return guarded(() =>
      tx(async (db) => {
        const a = await actor(db, req);
        switch (name) {
          case 'site':
            await saveSite(db, a, body);
            break;
          case 'product':
            await saveProduct(db, a, body);
            break;
          case 'checkout':
            await buy(db, a, body);
            break;
          case 'order':
            await move(db, a, body);
            break;
          case 'profile': {
            const { name: display, ...profile } = prefs.parse(body);
            await db.query('UPDATE members SET name=$2,profile=$3 WHERE id=$1', [
              a.id,
              display,
              profile,
            ]);
            break;
          }
          case 'identity': {
            requireRole(a, 'merchant');
            await db.query(
              "UPDATE members SET identity='待审核' WHERE id=$1 AND identity IN ('未提交','退回补充')",
              [a.id],
            );
            await audit(db, a, 'identity.submit', a.id);
            break;
          }
          case 'review': {
            requireRole(a, 'admin');
            const b = z.object({ id: uuid, status: z.enum(['退回补充', '已通过']) }).parse(body);
            found(
              (
                await db.query(
                  "UPDATE members SET identity=$1 WHERE id=$2 AND role='merchant' AND identity='待审核' RETURNING id",
                  [b.status, b.id],
                )
              ).rows[0],
            );
            await audit(db, a, 'identity.' + b.status, b.id);
            break;
          }
          case 'post':
            await savePost(db, a, body);
            break;
          case 'delete-post': {
            requireRole(a, 'merchant');
            found(
              (
                await db.query(
                  'DELETE FROM posts WHERE owner=$1 AND id=$2 AND revision=$3 RETURNING id',
                  [a.id, key.parse(body.id), z.number().int().parse(body.revision)],
                )
              ).rows[0],
            );
            break;
          }
          case 'retry': {
            check(process.env.GCOS_SANDBOX === '1', '分发沙箱未开启');
            requireRole(a, 'merchant');
            found(
              (
                await db.query(
                  "UPDATE jobs j SET state='QUEUED',attempt=0,detail=null,due=now() FROM posts p WHERE j.post=p.id AND p.owner=$1 AND j.id=$2 AND state IN ('FAILED','DEAD_LETTER') RETURNING j.id",
                  [a.id, uuid.parse(body.id)],
                )
              ).rows[0],
            );
            break;
          }
          case 'message': {
            const m = z
              .object({
                site: key,
                customer: uuid.optional(),
                body: z.string().trim().min(1).max(2000),
              })
              .parse(body);
            if (a.role === 'buyer') {
              found(
                (await db.query('SELECT site FROM current_releases WHERE site=$1', [m.site]))
                  .rows[0],
              );
              m.customer = a.id;
            } else {
              requireRole(a, 'merchant');
              found(
                (
                  await db.query(
                    'SELECT m.id FROM messages m JOIN sites s ON m.site=s.id WHERE m.site=$1 AND customer=$2 AND s.owner=$3 LIMIT 1',
                    [m.site, m.customer, a.id],
                  )
                ).rows[0],
              );
            }
            await db.query('INSERT INTO messages(site,customer,author,body) VALUES ($1,$2,$3,$4)', [
              m.site,
              m.customer,
              a.id,
              m.body,
            ]);
            break;
          }
          default:
            bad('未知操作');
        }
        return snapshot(db, await actor(db, req));
      }),
    );
  }
  @Post('upload/:id') upload(@Req() req: Request, @Param('id') id: string) {
    return guarded(async () => {
      const a = await tx((db) => actor(db, req));
      requireRole(a, 'merchant');
      key.parse(id);
      check(!builtin(id));
      check(Buffer.isBuffer(req.body), '无效文件');
      const name = z
        .string()
        .min(1)
        .max(240)
        .parse(decodeURIComponent(String(req.headers['x-name'] || 'asset')));
      const mime = String(req.headers['content-type']);
      const delivery = req.headers['x-purpose'] === 'delivery';
      if (delivery && mime === 'application/pdf')
        check(req.body.subarray(0, 5).toString() === '%PDF-', '无效 PDF');
      else if (delivery && mime === 'application/zip')
        check(req.body.subarray(0, 4).toString('hex') === '504b0304', '无效 ZIP');
      else await verifyFile(mime, req.body);
      await pool.query(
        'INSERT INTO assets(id,owner,name,mime,bytes,private_delivery) VALUES($1,$2,$3,$4,$5,$6)',
        [id, a.id, name, mime, req.body, delivery],
      );
      return { id };
    });
  }
  @Get('file/:kind/:id') async download(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return guarded(async () => {
      const f = await tx(async (db) => {
        const a = await actor(db, req, true);
        if (kind === 'asset')
          return found(
            (
              await db.query(
                `SELECT bytes,mime FROM assets a WHERE a.id=$1 AND NOT a.private_delivery AND (owner=$2 OR $3 OR EXISTS (SELECT FROM current_releases r WHERE a.id=ANY(r.images) OR EXISTS (SELECT FROM products p WHERE p.id=ANY(r.products) AND p.doc->>'pic'=a.id AND NOT p.blocked AND p.doc->>'active'='true')))`,
                [key.parse(id), a?.id, a?.role === 'admin'],
              )
            ).rows[0],
          );
        check(a, '请先登录');
        if (kind === 'delivery')
          return found(
            (
              await db.query(
                "SELECT bytes,mime FROM purchases p JOIN assets a ON a.id=p.item->>'download' AND p.owner=a.owner AND a.private_delivery WHERE p.id=$1 AND p.customer=$2 AND p.state='已完成'",
                [uuid.parse(id), a.id],
              )
            ).rows[0],
          );
        check(kind === 'job');
        return found(
          (
            await db.query(
              "SELECT result AS bytes,mime FROM jobs j JOIN posts p ON j.post=p.id WHERE j.id=$1 AND p.owner=$2 AND j.state='SUCCEEDED'",
              [uuid.parse(id), a.id],
            )
          ).rows[0],
        );
      });
      res.type(f.mime);
      if (kind !== 'asset') res.attachment('GCOS-' + id + '.' + f.mime.split('/')[1]);
      res.send(f.bytes);
    });
  }
}
@Module({ controllers: [Api] })
class App {}
async function start() {
  await init();
  const app = await NestFactory.create(App, { bodyParser: false });
  const limit = rateLimit({
    windowMs: 60000,
    limit: 250,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (
      req.method !== 'GET' &&
      (req.headers['x-gcos'] !== 'studio' || req.headers['sec-fetch-site'] === 'cross-site')
    )
      return res.sendStatus(403);
    next();
  });
  app.use(limit);
  app.use('/api/generate', rateLimit({ windowMs: 60000, limit: 8 }));
  app.use('/api/auth', rateLimit({ windowMs: 60000, limit: 30 }));
  app.use('/api/upload', express.raw({ type: () => true, limit: '20mb' }));
  app.use(express.json({ limit: '1mb' }));
  await app.listen(Number(process.env.API_PORT || 3102), '127.0.0.1');
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await tick();
    } catch (e) {
      console.error('Job failed', (e as Error).name);
    } finally {
      running = false;
    }
  }, 1500);
}
void start();
