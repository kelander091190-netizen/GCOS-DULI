if (process.env.GCOS_TEST_FIXTURES !== '1' || !process.env.DATABASE_URL)
  throw Error('Use a dedicated test DB and set GCOS_TEST_FIXTURES=1');
const { randomBytes } = require('node:crypto'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { execFileSync } = require('node:child_process');
const base = process.env.TEST_API || 'http://127.0.0.1:3102/api';
const key = () => randomBytes(13).toString('hex').toUpperCase(),
  fixture = (n) => String(n).padStart(26, '0');
function agent() {
  let cookie = '';
  return async (path, body, expected = 200, delivery = false, mime = 'image/png') => {
    const r = await fetch(base + '/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'x-purpose': delivery ? 'delivery' : 'asset',
        'x-gcos': 'studio',
        'Content-Type': Buffer.isBuffer(body) ? mime : 'application/json',
        cookie,
      },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    if (r.status !== expected && !(expected === 200 && r.status === 201))
      throw Error(path + ': ' + r.status + ' ' + (await r.text()).slice(0, 200));
    if (path.startsWith('file/') && r.ok) return Buffer.from(await r.arrayBuffer());
    return r.json();
  };
}
async function run() {
  const password = key(),
    email = key() + '@example.com',
    admin = agent(),
    buyer = agent(),
    merchant = agent(),
    other = agent(),
    guest = agent();
  execFileSync(process.execPath, ['apps/api/dist/studio/admin.js', email], {
    env: { ...process.env, GCOS_ADMIN_PASSWORD: password },
  });
  await admin('auth/login', { email, password });
  for (const [a, role] of [
    [buyer, 'buyer'],
    [merchant, 'merchant'],
    [other, 'merchant'],
  ])
    await a('auth/register', {
      role,
      name: 'test ' + role,
      password,
      email: key() + '@example.com',
    });
  await guest('act/product', {}, 401);
  const pic = key(),
    download = key(),
    png = fs.readFileSync('apps/studio/public/folio.png');
  await merchant('upload/' + pic, png);
  await merchant('upload/' + download, png, 200, true);
  await guest('file/asset/' + pic, undefined, 404);
  const product = {
    id: key(),
    name: '摄影',
    pic,
    kind: '数字下载',
    minor: 1299,
    currency: 'USD',
    desc: '',
    active: true,
    cta: '购买',
    download,
  };
  await merchant('act/product', { ...product, pic: download, download: undefined }, 404);
  await merchant('act/product', { ...product, pic: fixture(1), download: pic }, 404);
  await merchant('act/product', product);
  await other('act/product', { ...product, revision: 1 }, 404);
  const id = key(),
    draft = {
      name: 'studio',
      color: '#123456',
      style: '专业建站',
      pages: [
        {
          name: '首页',
          blocks: [
            {
              id: 'hero',
              type: 'hero',
              props: {
                imageFileId: pic,
                title: 'Test',
                href: '/',
                label: '浏览',
                layout: 'left',
              },
            },
            {
              id: 'p',
              type: 'product_card',
              props: { productId: product.id, layout: 'card' },
            },
          ],
        },
      ],
    };
  const site = { id, action: 'draft', draft };
  await merchant('act/site', site);
  await merchant('act/site', { ...site, action: 'publish', revision: 1 });
  await merchant('act/site', { ...site, revision: 1 }, 409);
  await merchant('act/site', { ...site, action: 'submit', revision: 2 });
  await merchant('act/site', { ...site, action: 'approve', revision: 3 }, 400);
  await admin('act/site', { ...site, action: 'approve', revision: 3 });
  assert.ok((await guest('state')).catalog.some((s) => s.id === id));
  assert.equal((await guest('site/' + id)).products[0].download, undefined);
  assert.ok((await guest('file/asset/' + pic)).equals(png));
  await buyer('file/asset/' + download, undefined, 404);
  const cart = {
    shop: id,
    product: product.id,
    minor: 1299,
    currency: 'USD',
    requestId: key(),
  };
  if (process.env.TEST_DISABLED === '1') {
    assert.equal((await buyer('state')).sandbox, false);
    await buyer('act/checkout', cart, 400);
    assert.equal((await buyer('state')).orders.length, 0);
    await merchant(
      'act/post',
      {
        id: key(),
        title: 'closed',
        asset: pic,
        when: new Date().toISOString(),
        product: '',
        accounts: [{ id: 'test', name: 'test', channel: 'TikTok' }],
        variants: {
          test: { caption: 'closed', ratio: '9:16', language: '中文' },
        },
      },
      400,
    );
    assert.deepEqual((await merchant('state')).posts, []);
    console.log('Sandbox disabled: checkout + channel scheduling unavailable');
    return;
  }
  await admin('act/site', { ...site, revision: 4, action: 'block' });
  await guest('site/' + id, undefined, 404);
  await buyer('act/checkout', cart, 404);
  await merchant('act/site', { ...site, revision: 5, action: 'publish' }, 400);
  await admin('act/site', { ...site, revision: 5, action: 'restore' });
  await buyer('act/checkout', { ...cart, minor: 1 }, 400);
  await Promise.all([buyer('act/checkout', cart), buyer('act/checkout', cart)]);
  const orders = (await buyer('state')).orders;
  assert.equal(orders.length, 1);
  const order = orders[0].id;
  assert.equal((await merchant('state')).entries.length, 1);
  assert.match((await merchant('state')).entries[0].reference, /^mockpay_/);
  await other('file/delivery/' + order, undefined, 404);
  assert.ok((await buyer('file/delivery/' + order)).equals(png));
  await buyer('act/order', { id: order, status: '退款申请', reason: 'test' });
  await Promise.all([1, 2].map(() => merchant('act/order', { id: order, status: '已退款' })));
  const entries = (await merchant('state')).entries;
  assert.equal(entries.filter((e) => e.kind === 'refund').length, 1);
  assert.match(entries.find((e) => e.kind === 'refund').reference, /^mockref_/);
  await buyer('file/delivery/' + order, undefined, 404);
  assert.equal(
    (await merchant('state')).entries.reduce((n, e) => n + Number(e.minor), 0),
    0,
  );
  await buyer('act/message', { site: id, body: 'hello' });
  assert.equal((await other('state')).messages.length, 0);
  console.log(
    'Sessions, roles, publication, revisions, delivery, concurrent checkout, refund, messages passed',
  );
  const accounts = ['TikTok', 'Instagram'].map((channel) => ({
    channel,
    id: key(),
    name: channel,
  }));
  await merchant('act/profile', {
    name: 'test',
    accounts,
    models: ['a', 'b', 'c', 'd', 'e'],
    tasks: [],
    likes: [],
    contract: false,
    campaigns: [],
    paymentMode: 0,
  });
  const p = {
    id: key(),
    title: 'post',
    asset: pic,
    when: new Date().toISOString(),
    accounts,
    product: product.id,
    variants: Object.fromEntries(
      accounts.map((a) => [a.id, { caption: '发布测试', ratio: '9:16', language: '中文' }]),
    ),
  };
  await merchant('act/post', { ...p, asset: download }, 404);
  await merchant('act/post', p);
  for (let i = 0; i < 35; i++) {
    const post = (await merchant('state')).posts[0];
    if (post.status === '测试完成') {
      assert.equal(post.jobs.length, 2);
      const bytes = await merchant('file/job/' + post.jobs[0].id);
      assert.equal(bytes[0], 255);
      await other('file/job/' + post.jobs[0].id, undefined, 404);
      console.log('PostgreSQL job queue + FFmpeg + mock channel receipts passed');
      const video = execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=duration=0.8:size=320x240:rate=15',
        '-pix_fmt',
        'yuv420p',
        '-c:v',
        'libx264',
        '-movflags',
        'frag_keyframe+empty_moov',
        '-f',
        'mp4',
        'pipe:1',
      ]);
      const asset = key();
      await merchant('upload/' + asset, video, 200, false, 'video/mp4');
      const clip = {
        ...p,
        id: key(),
        asset,
        when: new Date(Date.now() + 1600).toISOString(),
        accounts: accounts.slice(0, 1),
      };
      const saved = await merchant('act/post', clip);
      assert.equal(saved.posts[0].jobs[0].state, 'QUEUED');
      const job = saved.posts[0].jobs[0].id;
      for (let n = 0; n < 40; n++) {
        const entry = (await merchant('state')).posts[0];
        if (entry.status === '测试完成') break;
        if (entry.status === '需处理') throw Error(JSON.stringify(entry.jobs));
        await new Promise((r) => setTimeout(r, 900));
      }
      const result = await merchant('file/job/' + job);
      const dims = execFileSync(
        'ffprobe',
        [
          '-loglevel',
          'error',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=width,height',
          '-of',
          'csv=p=0',
          'pipe:0',
        ],
        { input: result, encoding: 'utf8' },
      );
      assert.equal(dims.trim(), '540,960');
      console.log('Scheduled video upload + 540x960 MP4 download passed');
      await merchant('auth/logout', {});
      assert.equal((await merchant('state')).role, '');
      return;
    }
    if (post.status === '需处理') throw Error(JSON.stringify(post.jobs));
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw Error('Worker timeout');
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
