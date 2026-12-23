import { enabled } from './ai';
import { DB, Actor, found } from './db';
export async function snapshot(db: DB, a: Actor | undefined) {
  const list = (
    await db.query(
      `SELECT s.id,r.content FROM sites s JOIN current_releases r ON r.site=s.id WHERE s.listing='已入选' ORDER BY r.created DESC LIMIT 200`,
    )
  ).rows;
  const base = {
    catalog: list,
    role: a?.role || '',
    user: a?.name || '',
    sandbox: process.env.GCOS_SANDBOX === '1',
    aiReady: enabled(),
  };
  if (!a) return base;
  const admin = a.role === 'admin';
  const query = async (sql: string, ...args: unknown[]) => (await db.query(sql, args)).rows;
  const scoped = (sql: string) => query(sql, a.id, admin);
  const products = (
    await scoped(
      'SELECT doc,revision,blocked FROM products WHERE owner=$1 OR $2 ORDER BY created DESC',
    )
  ).map((r) => ({
    ...r.doc,
    revision: r.revision,
    blocked: r.blocked,
    active: r.doc.active && !r.blocked,
  }));
  const sites = await scoped(
    `SELECT s.id,draft,live,listing,blocked,revision,coalesce((SELECT json_agg(json_build_object('content',r.content,'at',r.created) ORDER BY revision DESC) FROM releases r WHERE r.site=s.id),'[]') AS versions FROM sites s WHERE owner=$1 OR $2 ORDER BY created DESC`,
  );
  const orders = await scoped(
    `SELECT p.id,shop,source_job AS via,item-'download' AS item,customer,m.name AS buyer,state AS status,p.created AS at,reason,delivery,(item?'download') AS downloadable FROM purchases p JOIN members m ON m.id=p.customer WHERE owner=$1 OR customer=$1 OR $2 ORDER BY p.created DESC`,
  );
  const merchants = admin
    ? await query(
        "SELECT id,name,identity FROM members WHERE role='merchant' ORDER BY created DESC",
      )
    : [];
  const assets = await query(
    "SELECT id,name,mime LIKE 'video/%' AS video, private_delivery AS private FROM assets WHERE owner=$1 ORDER BY created DESC",
    a.id,
  );
  const posts = (
    await scoped(
      `SELECT doc,revision,due,coalesce((SELECT json_agg(json_build_object('id',id,'account',account,'state',state,'detail',detail,'attempt',attempt) ORDER BY account) FROM jobs WHERE post=p.id),'[]') AS jobs FROM posts p WHERE owner=$1 OR $2 ORDER BY created DESC`,
    )
  ).map((r) => ({
    ...r.doc,
    revision: r.revision,
    jobs: r.jobs,
    status: !r.due
      ? '草稿'
      : r.jobs.every((j: { state: string }) => j.state === 'SUCCEEDED')
        ? '测试完成'
        : r.jobs.some((j: { state: string }) => ['FAILED', 'DEAD_LETTER'].includes(j.state))
          ? '需处理'
          : '已排期',
  }));
  const messages = await query(
    `SELECT m.id,m.body,m.customer,m.site,m.created,m.author=$1 AS mine,u.name AS author FROM messages m JOIN sites s ON s.id=m.site JOIN members u ON u.id=m.author WHERE m.customer=$1 OR s.owner=$1 ORDER BY m.created`,
    a.id,
  );
  const visits = await scoped(
    `SELECT to_char(v.visited AT TIME ZONE 'UTC','YYYY-MM-DD') AS date,v.site,v.job,count(*)::int AS count FROM visits v JOIN sites s ON s.id=v.site WHERE (s.owner=$1 OR $2) AND v.visited>=((now() AT TIME ZONE 'UTC')::date-29) AT TIME ZONE 'UTC' GROUP BY 1,2,3`,
  );
  const entries = await scoped(
    `SELECT e.* FROM sandbox_entries e JOIN purchases p ON p.id=e.purchase WHERE p.owner=$1 OR $2 ORDER BY e.created DESC`,
  );
  const events = admin
    ? await query('SELECT action,target,created FROM audit ORDER BY id DESC LIMIT 100')
    : [];
  return {
    ...a.profile,
    ...base,
    products,
    orders,
    sites,
    posts,
    assets,
    merchants,
    entries,
    messages,
    visits,
    events,
    identity: a.identity,
    name: a.name,
    reviews: merchants.map((m) => m.identity),
  };
}
export async function storefront(db: DB, id: string) {
  const r = found(
    (
      await db.query(
        'SELECT r.content,r.products,s.owner FROM current_releases r JOIN sites s ON s.id=r.site WHERE site=$1',
        [id],
      )
    ).rows[0],
  );
  const products = (
    await db.query(
      "SELECT doc-'download' AS item FROM products WHERE owner=$1 AND id=ANY($2) AND NOT blocked AND doc->>'active'='true'",
      [r.owner, r.products],
    )
  ).rows.map((p) => p.item);
  return { doc: r.content, products };
}
