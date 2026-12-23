import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { z } from 'zod';
import { Actor, DB, tx, requireRole, found, check, assertVersion, bad, audit } from './db';
import { ownedMedia, key, builtin } from './commerce';
import {
  MockChannelAdapter,
  ChannelAdapterRegistry,
} from '../media/channel-adapter/channel-adapter.registry';
const channels = new ChannelAdapterRegistry(new MockChannelAdapter());
import { decideDistributionOutcome } from '../media/distribution.logic';
const run = promisify(execFile);
const account = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,50}$/),
  channel: z.enum(['Instagram', 'TikTok', 'Facebook', 'YouTube', 'X']),
  name: z.string().trim().min(1).max(45),
});
const task = z.object({
  id: key,
  language: z.string().max(16).optional(),
  title: z.string().max(120),
  asset: key,
  prompt: z.string().max(1000),
  steps: z.array(z.string().max(120)).min(1).max(8),
  outputs: z.array(z.string().max(5000)).max(8),
  status: z.string().max(40),
});
export const prefs = z.object({
  models: z.array(z.string().max(80)).length(5),
  accounts: z.array(account).max(50),
  tasks: z.array(task).max(200),
  campaigns: z.array(z.string().max(300)).max(200),
  contract: z.boolean(),
  paymentMode: z.number().int().min(0).max(3),
  likes: z.array(z.number().int().min(0).max(7)).max(8),
  name: z.string().trim().min(1).max(40),
});
const ratio = z.enum(['4:5', '1:1', '9:16', '16:9']);
const post = z.object({
  id: key,
  title: z.string().trim().min(1).max(80),
  asset: key,
  source: z.string().max(5000).optional(),
  product: z.union([key, z.literal('')]),
  when: z.string().max(36),
  accounts: z.array(account).min(1).max(12),
  variants: z.record(
    z.object({
      language: z.string().max(24),
      ratio,
      caption: z.string().max(5000),
    }),
  ),
  revision: z.number().int().default(0),
});
export async function savePost(db: DB, a: Actor, input: unknown) {
  requireRole(a, 'merchant');
  const { revision, ...p } = post.parse(input);
  await ownedMedia(db, a, p.asset);
  if (p.product)
    found(
      (
        await db.query(
          "SELECT id FROM products WHERE owner=$1 AND id=$2 AND NOT blocked AND doc->>'active'='true'",
          [a.id, p.product],
        )
      ).rows[0],
    );
  const due = p.when ? new Date(p.when) : null;
  if (due) check(process.env.GCOS_SANDBOX === '1', '分发沙箱未开启');
  if (due)
    check(
      Number.isFinite(due.getTime()) && due.getTime() > Date.now() - 60000,
      '排期已过，请重新选择',
    );
  const accounts = z.array(account).parse(a.profile.accounts || []);
  check(new Set(p.accounts.map((t) => t.id)).size === p.accounts.length, '重复账号');
  for (const item of p.accounts) {
    check(
      accounts.some((t) => t.id === item.id && t.channel === item.channel && t.name === item.name),
      '请先添加分发账号',
    );
    check(
      p.variants[item.id] && (!due || p.variants[item.id].caption.trim()),
      '请为各账号填写文案',
    );
  }
  if (revision) {
    const old = found(
      (
        await db.query('SELECT revision FROM posts WHERE owner=$1 AND id=$2 FOR UPDATE', [
          a.id,
          p.id,
        ])
      ).rows[0],
    );
    assertVersion(old.revision, revision);
    await db.query('DELETE FROM jobs WHERE post=$1', [p.id]);
    await db.query('UPDATE posts SET doc=$2,due=$3,revision=revision+1 WHERE id=$1', [
      p.id,
      p,
      due,
    ]);
  } else
    await db.query('INSERT INTO posts(id,owner,doc,due) VALUES ($1,$2,$3,$4)', [
      p.id,
      a.id,
      p,
      due,
    ]);
  if (due)
    for (const item of p.accounts)
      await db.query('INSERT INTO jobs(post,account,due) VALUES($1,$2,$3)', [p.id, item.id, due]);
  await audit(db, a, due ? 'post.schedule' : 'post.draft', p.id);
}
const formats: Record<string, [string, string]> = {
  'image/jpeg': ['jpeg_pipe', 'jpg'],
  'image/png': ['png_pipe', 'png'],
  'image/webp': ['webp_pipe', 'webp'],
  'video/mp4': ['mov', 'mp4'],
  'video/webm': ['matroska', 'webm'],
};
async function temp<T>(fn: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(tmpdir(), 'gcos-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export async function verifyFile(mime: string, data: Buffer) {
  check(Object.hasOwn(formats, mime) && data.length > 0, '仅支持 JPG、PNG、WebP、MP4 和 WebM');
  const [fmt, ext] = formats[mime];
  const magic =
    ext === 'jpg'
      ? data.subarray(0, 3).toString('hex') === 'ffd8ff'
      : ext === 'png'
        ? data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : ext === 'webp'
          ? data.toString('ascii', 8, 12) === 'WEBP'
          : ext === 'mp4'
            ? data.toString('ascii', 4, 8) === 'ftyp'
            : data.subarray(0, 4).toString('hex') === '1a45dfa3';
  check(magic, '文件格式与内容不符');
  await temp(async (dir) => {
    const path = join(dir, 'input.' + ext);
    await writeFile(path, data);
    try {
      const { stdout } = await run(
        'ffprobe',
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-f',
          fmt,
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=width,height:format=duration',
          '-of',
          'json',
          path,
        ],
        { timeout: 12000 },
      );
      const info = JSON.parse(stdout),
        v = info.streams[0];
      check(v.width * v.height > 0 && v.width * v.height <= 25000000);
      if (mime.startsWith('video'))
        check(+info.format.duration > 0 && +info.format.duration <= 180);
    } catch {
      bad('无法识别素材，图片请限制在 2500 万像素内，视频请限制在 180 秒内');
    }
  });
}
const sizes = {
  '1:1': '720:720',
  '9:16': '540:960',
  '4:5': '720:900',
  '16:9': '960:540',
};
async function render(db: DB, owner: string, id: string, shape: z.infer<typeof ratio>) {
  return temp(async (dir) => {
    let input = '',
      crop = '',
      video = false,
      fmt = 'png_pipe';
    if (builtin(id)) {
      const i = Number(id) - 1;
      input = resolve(__dirname, '../../../studio/public/' + (i < 4 ? 'folio.png' : 'folio2.png'));
      crop = 'crop=iw/2-4:ih/2-4:iw/2*' + (i % 2) + '+2:ih/2*' + (i % 4 < 2 ? 0 : 1) + '+2,';
    } else {
      const asset = found(
        (await db.query('SELECT bytes,mime FROM assets WHERE owner=$1 AND id=$2', [owner, id]))
          .rows[0],
      );
      video = asset.mime.startsWith('video');
      fmt = formats[asset.mime][0];
      input = join(dir, 'source.' + formats[asset.mime][1]);
      await writeFile(input, asset.bytes);
    }
    const size = sizes[shape],
      out = join(dir, video ? 'out.mp4' : 'out.jpg');
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-threads',
        '2',
        '-protocol_whitelist',
        'file',
        '-f',
        fmt,
        '-i',
        input,
        '-vf',
        crop + 'scale=' + size + ':force_original_aspect_ratio=increase,crop=' + size + ',setsar=1',
        '-map_metadata',
        '-1',
        '-threads',
        '2',
        ...(video
          ? [
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-pix_fmt',
              'yuv420p',
              '-c:a',
              'aac',
              '-movflags',
              '+faststart',
            ]
          : ['-frames:v', '1', '-q:v', '3']),
        out,
      ],
      { timeout: 100000 },
    );
    return {
      bytes: await readFile(out),
      mime: video ? 'video/mp4' : 'image/jpeg',
    };
  });
}
// Sandbox adapter has no network side effects. A rollback also releases the job for recovery.
export async function tick() {
  if (process.env.GCOS_SANDBOX !== '1') return false;
  return tx(async (db) => {
    const job = (
      await db.query(
        `SELECT j.*,p.owner,p.doc FROM jobs j JOIN posts p ON p.id=j.post WHERE j.state IN ('QUEUED','RETRY_WAIT') AND j.due<=now() ORDER BY j.due FOR UPDATE OF j SKIP LOCKED LIMIT 1`,
      )
    ).rows[0];
    if (!job) return false;
    const doc = post.parse(job.doc),
      v = doc.variants[job.account],
      account = doc.accounts.find((c) => c.id === job.account)!;
    const attempt = job.attempt + 1,
      now = new Date();
    const publish = await found(channels.get('mock_social_feed') ?? undefined).publish({
      distributionId: job.id,
      attemptNo: attempt,
      tenantId: job.owner,
      caption: v.caption,
      asset: null,
      channelAccountRef: {
        id: account.id,
        displayName: account.name,
        providerCode: 'mock_social_feed',
        status: 'CONNECTED',
        externalAccountRef: null,
        grantedScopes: ['publish'],
        authMode: 'MOCK',
      },
    });
    const outcome = decideDistributionOutcome({
      publish,
      attemptCount: attempt,
      maxAttempts: 3,
      now,
    });
    let output;
    if (outcome.status === 'SUCCEEDED') {
      try {
        output = await render(db, job.owner, doc.asset, v.ratio);
      } catch {
        await db.query(
          "UPDATE jobs SET state='FAILED',attempt=$2,detail='转码失败，请检查素材或 FFmpeg' WHERE id=$1",
          [job.id, attempt],
        );
        return true;
      }
    }
    await db.query(
      'UPDATE jobs SET state=$2,attempt=$3,detail=$4,due=$5,result=$6,mime=$7 WHERE id=$1',
      [
        job.id,
        outcome.status,
        attempt,
        outcome.errorCode || publish.platformPostRef,
        outcome.nextAttemptAt || now,
        output?.bytes,
        output?.mime,
      ],
    );
    return true;
  });
}
