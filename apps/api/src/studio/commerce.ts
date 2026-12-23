import { sandboxEntry } from './sandbox';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { DB, Actor, found, check, assertVersion, requireRole, audit } from './db';
import { validateBlocks } from '../website/block-registry';
import { isAllowedServiceOrderTransition } from '../fulfillment/fulfillment.state-machine';
export const key = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/);
const text = z.string().trim().min(1).max(120);
export const builtin = (id: string) => /^0{25}[1-8]$/.test(id);
export const product = z.object({
  id: key,
  name: text,
  pic: key,
  kind: z.enum(['数字下载', '定制服务', '在线课程', '预约服务', '会员订阅', '授权码']),
  minor: z.number().int().positive().max(1000000000),
  currency: z.enum(['USD', 'HKD', 'CNY', 'EUR', 'JPY']),
  desc: z.string().max(5000),
  active: z.boolean(),
  cta: text,
  download: key.optional(),
  revision: z.number().int().default(0),
});
const draft = z.object({
  name: text,
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  style: z.enum(['链接树', '专业建站', 'AI 建站']),
  pages: z
    .array(
      z.object({
        name: text,
        blocks: z
          .array(
            z.object({
              id: z.string().max(64),
              v: z.number().int().optional(),
              type: z.enum(['text', 'hero', 'image', 'button', 'product_card']),
              props: z.record(z.string().max(5000)),
            }),
          )
          .max(100),
      }),
    )
    .min(1)
    .max(30),
});
export const site = z.object({
  id: key,
  revision: z.number().int().default(0),
  draft,
  action: z.enum([
    'draft',
    'publish',
    'unpublish',
    'submit',
    'withdraw',
    'approve',
    'block',
    'restore',
  ]),
});
export async function ownedMedia(
  db: DB,
  a: Actor,
  id: string,
  image = false,
  privateDelivery = false,
) {
  if (builtin(id)) return;
  const media = found(
    (
      await db.query('SELECT mime FROM assets WHERE id=$1 AND owner=$2 AND private_delivery=$3', [
        id,
        a.id,
        privateDelivery,
      ])
    ).rows[0],
  );
  if (image) check(media.mime.startsWith('image/'), '封面必须为图片');
}
export async function saveProduct(db: DB, a: Actor, body: unknown) {
  const { revision, ...p } = product.parse(body);
  if (a.role === 'admin') {
    const r = await db.query(
      'UPDATE products SET blocked=$1, revision=revision+1 WHERE id=$2 AND revision=$3 RETURNING id',
      [!p.active, p.id, revision],
    );
    found(r.rows[0]);
    return audit(db, a, p.active ? 'product.restore' : 'product.block', p.id);
  }
  requireRole(a, 'merchant');
  await ownedMedia(db, a, p.pic, true);
  if (p.download) {
    check(
      p.kind === '数字下载' && !builtin(p.download) && p.download !== p.pic,
      '请使用单独的交付文件',
    );
    await ownedMedia(db, a, p.download, false, true);
  }
  if (!revision)
    await db.query('INSERT INTO products(id,owner,doc) VALUES($1,$2,$3)', [p.id, a.id, p]);
  else {
    const row = found(
      (
        await db.query('SELECT revision FROM products WHERE id=$1 AND owner=$2 FOR UPDATE', [
          p.id,
          a.id,
        ])
      ).rows[0],
    );
    assertVersion(row.revision, revision);
    await db.query('UPDATE products SET doc=$2,revision=revision+1 WHERE id=$1', [p.id, p]);
  }
  await audit(db, a, 'product.save', p.id);
}
export async function saveSite(db: DB, a: Actor, body: unknown) {
  const { id, draft: d, revision, action } = site.parse(body);
  const admin = a.role === 'admin';
  if (admin) check(['approve', 'block', 'restore'].includes(action));
  else {
    requireRole(a, 'merchant');
    check(!['approve', 'block', 'restore'].includes(action));
  }
  if (!revision) check(action === 'draft');
  const row = revision
    ? found(
        (
          await db.query('SELECT * FROM sites WHERE id=$1 AND (owner=$2 OR $3) FOR UPDATE', [
            id,
            a.id,
            admin,
          ])
        ).rows[0],
      )
    : null;
  assertVersion(row?.revision || 0, revision);
  if (!admin) check(!row?.blocked, '站点已由平台停用');
  const publish = action === 'publish';
  if (action === 'draft' || publish) {
    const products = new Set<string>(),
      images = new Set<string>();
    for (const page of d.pages) {
      const result = validateBlocks(page.blocks);
      if (publish) check(page.blocks.length > 0, '页面不能为空');
      for (const b of page.blocks) {
        if (b.type === 'product_card') {
          check(
            Object.keys(b.props).every((k) => ['layout', 'productId'].includes(k)),
            '商品卡不能设置价格',
          );
          if (publish) key.parse(b.props.productId);
        }
        if (b.type === 'button' || b.type === 'hero') {
          const href = b.props.href;
          check(href === '/' || (/^https:\/\//i.test(href) && URL.canParse(href)), '按钮链接无效');
        }
      }
      result.productRefs.forEach((p) => products.add(p.productId));
      result.fileRefs.forEach((f) => images.add(f.fileId));
    }
    const ps = (
      await db.query(
        "SELECT id FROM products WHERE owner=$1 AND id=ANY($2) AND ($3 OR (NOT blocked AND doc->>'active'='true'))",
        [a.id, [...products], !publish],
      )
    ).rows;
    check(ps.length === products.size, '引用的商品不存在或不可售');
    const uploads = [...images].filter((i) => !builtin(i));
    check(
      (
        await db.query(
          "SELECT id FROM assets WHERE owner=$1 AND id=ANY($2) AND NOT private_delivery AND mime LIKE 'image/%'",
          [a.id, uploads],
        )
      ).rowCount === uploads.length,
      '站点素材不可用',
    );
    if (!row) await db.query('INSERT INTO sites(id,owner,draft) VALUES($1,$2,$3)', [id, a.id, d]);
    else
      await db.query(
        "UPDATE sites SET draft=$2,revision=revision+1,live=live OR $3,listing=CASE WHEN $3 THEN '未申请' ELSE listing END WHERE id=$1",
        [id, d, publish],
      );
    if (publish)
      await db.query(
        'INSERT INTO releases(site,revision,content,products,images) VALUES($1,$2,$3,$4,$5)',
        [id, revision + 1, d, [...products], [...images]],
      );
  } else {
    if (action === 'approve') check(row.live && !row.blocked && row.listing === '待审核');
    if (action === 'submit') check(row.live && !row.blocked);
    await db.query(
      'UPDATE sites SET live=$2,listing=$3,blocked=$4,revision=revision+1 WHERE id=$1',
      [
        id,
        action === 'unpublish' ? false : row.live,
        action === 'approve' ? '已入选' : action === 'submit' ? '待审核' : '未申请',
        action === 'block',
      ],
    );
  }
  await audit(db, a, 'site.' + action, id);
}
export const checkout = z.object({
  shop: key,
  product: key,
  requestId: key,
  via: z.string().uuid().optional(),
  minor: z.number().int(),
  currency: text,
});
export async function buy(db: DB, a: Actor, input: unknown) {
  requireRole(a, 'buyer');
  check(process.env.GCOS_SANDBOX === '1', '支付渠道未启用');
  const b = checkout.parse(input);
  await db.query('SELECT id FROM members WHERE id=$1 FOR UPDATE', [a.id]);
  const prior = (
    await db.query('SELECT * FROM purchases WHERE customer=$1 AND request_id=$2', [
      a.id,
      b.requestId,
    ])
  ).rows[0];
  if (prior) {
    check(
      prior.shop === b.shop &&
        prior.item.id === b.product &&
        prior.item.minor === b.minor &&
        prior.item.currency === b.currency,
      '请求编号已被使用',
    );
    return prior.id;
  }
  const row = found(
    (
      await db.query(
        `SELECT p.doc,p.owner FROM sites s JOIN current_releases r ON r.site=s.id JOIN products p ON p.id=ANY(r.products) AND p.owner=s.owner WHERE s.id=$1 AND p.id=$2 AND NOT p.blocked AND p.doc->>'active'='true' FOR SHARE OF p,s`,
        [b.shop, b.product],
      )
    ).rows[0],
  );
  const item = product.parse(row.doc);
  check(item.minor === b.minor && item.currency === b.currency, '价格已变，请刷新后确认');
  const id = randomUUID();
  await db.query(
    `INSERT INTO purchases(id,shop,owner,customer,item,state,request_id,source_job)
    VALUES ($1,$2,$3,$4,$5,$6,$7,
      (SELECT j.id FROM jobs j JOIN posts p ON p.id=j.post
       WHERE j.id=$8 AND j.state='SUCCEEDED' AND p.owner=$3 AND p.doc->>'product'=$9))`,
    [
      id,
      b.shop,
      row.owner,
      a.id,
      item,
      item.download ? '已完成' : '待履约',
      b.requestId,
      b.via || null,
      item.id,
    ],
  );
  await sandboxEntry(db, 'payment', row.owner, id, item);
  await audit(db, a, 'sandbox.paid', id);
  return id;
}
const transition = z.object({
  id: z.string().uuid(),
  status: text,
  reason: z.string().trim().max(500).nullish(),
  delivery: z.string().trim().max(2000).nullish(),
});
export async function move(db: DB, a: Actor, input: unknown) {
  check(process.env.GCOS_SANDBOX === '1', '当前未开启测试订单操作');
  const { id, status, reason, delivery } = transition.parse(input);
  const order = found(
    (
      await db.query(
        'SELECT * FROM purchases WHERE id=$1 AND (owner=$2 OR customer=$2 OR $3) FOR UPDATE',
        [id, a.id, a.role === 'admin'],
      )
    ).rows[0],
  );
  const current = order.state;
  const buyer = a.id === order.customer,
    merchant = a.id === order.owner,
    admin = a.role === 'admin';
  if (current === status) return;
  const workflow = {
    待履约: 'NOT_STARTED',
    进行中: 'IN_PROGRESS',
    待验收: 'DELIVERED',
    已完成: 'COMPLETED',
  } as const;
  const from = workflow[current as keyof typeof workflow],
    to = workflow[status as keyof typeof workflow];
  const service =
    from &&
    to &&
    isAllowedServiceOrderTransition(from, to) &&
    (status === '已完成' ? buyer : merchant);
  const refund =
    (buyer &&
      ['待履约', '进行中', '待验收', '已完成'].includes(current) &&
      status === '退款申请' &&
      !!reason) ||
    (current === '退款申请' && (merchant || admin) && ['已退款', '退款争议'].includes(status)) ||
    (current === '退款争议' && admin && status === '已退款');
  check(service || refund, '当前身份或订单状态不允许该操作');
  if (status === '待验收') check(delivery, '请填写交付说明');
  if (status === '已退款') await sandboxEntry(db, 'refund', order.owner, id, order.item);
  await db.query(
    'UPDATE purchases SET state=$2,reason=coalesce($3,reason),delivery=coalesce($4,delivery) WHERE id=$1',
    [id, status, status === '退款申请' ? reason : null, status === '待验收' ? delivery : null],
  );
  await audit(db, a, 'order.' + status, id);
}
