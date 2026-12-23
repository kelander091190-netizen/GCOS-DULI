if (process.env.GCOS_TEST_FIXTURES !== '1' || !process.env.DATABASE_URL)
  throw Error('Use a dedicated test DB and set GCOS_TEST_FIXTURES=1');
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const base = process.env.TEST_URL || 'http://localhost:3000';
const id = randomUUID().slice(0, 8),
  pw = randomUUID();
const errors = [];
let p;
async function screen(name) {
  if (process.env.GCOS_CAPTURE !== '1') return;
  await p.waitForTimeout(600);
  await p.screenshot({
    path: 'docs/studio/screens/' + name + '.jpg',
    quality: 86,
    animations: 'disabled',
  });
}
const go = async (path) => {
    await p.goto(base + path);
    await p.waitForSelector('h1, .editor, .storePage');
  },
  btn = (name) => p.getByRole('button', { name, exact: true }).first().click(),
  link = (name) => p.getByRole('link', { name, exact: true }).first().click(),
  fill = (name, s) => p.getByLabel(name).first().fill(s),
  see = (text) => p.getByText(text, { exact: true }).first().waitFor(),
  stored = async () => (await p.request.get(base + '/api/state')).json();
async function user(browser, role) {
  p = await browser.newPage({ viewport: { width: 1350, height: 860 } });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  const email = role + id + '@example.com';
  if (role === 'admin')
    execFileSync(process.execPath, ['apps/api/dist/studio/admin.js', email], {
      env: { ...process.env, GCOS_ADMIN_PASSWORD: pw },
    });
  if (role === 'merchant' && process.env.GCOS_CAPTURE === '1') {
    await go('/');
    await screen('home');
  }
  await go(role === 'admin' ? '/login' : '/register');
  if (role !== 'admin') {
    if (role === 'buyer') await btn('买家');
    await fill('显示名称', role + id);
  }
  await fill('邮箱', email);
  await fill('密码', pw);
  await btn(role === 'admin' ? '登录' : '注册并进入');
  await p.waitForURL(base + { admin: '/platform', buyer: '/orders', merchant: '/dashboard' }[role]);
  await see(role === 'admin' ? '平台概览' : role === 'buyer' ? '我的订单' : '你好，' + role + id);
  return p;
}
async function run(browser) {
  const m = await user(browser, 'merchant');
  await go('/dashboard/settings');
  await btn('提交平台审核');
  await see('商户认证 · 待审核');
  await go('/dashboard/products/new');
  await p.getByLabel('商品类型').selectOption('定制服务');
  await fill('商品名称', '雪山预设');
  await fill('价格', '31.50');
  await btn('保存商品');
  await see('雪山预设');
  await go('/dashboard/website/new');
  await p.getByRole('button', { name: /AI 建站/ }).click();
  await fill('站点名称', '桦树摄影' + id);
  await fill('描述你的品牌', '冬季摄影与旅行');
  await btn('生成本地示例并编辑');
  await see('图层顺序');
  await fill('主标题', '冬日光影');
  await btn('手机画布');
  await btn('文本');
  await fill('文本内容', '补充介绍');
  await btn('撤销');
  await btn('重做');
  await btn('保存草稿');
  await see('草稿已保存');
  await p.reload();
  await see('冬日光影');
  await see('补充介绍');
  await screen('editor');
  await btn('发布站点');
  await link('查看站点');
  await p.waitForURL(base + '/site/*');
  await see('冬日光影');
  const site = (await stored()).sites[0].id;
  await go('/dashboard/website');
  await btn('申请加入发现页');
  await see('待审核 · 撤回');
  const admin = await user(browser, 'admin');
  await screen('platform');
  await go('/platform/merchants');
  const target = p.locator('.cardRow').filter({ hasText: 'merchant' + id });
  await target.getByText('通过申请').click();
  await target.getByText('已通过').waitFor();
  await go('/platform/stores');
  await p
    .locator('.cardRow')
    .filter({ hasText: '桦树摄影' + id })
    .getByText('通过发现审核')
    .click();
  await p
    .locator('.cardRow')
    .filter({ hasText: '桦树摄影' + id })
    .getByText(/已入选/)
    .waitFor();
  console.log('Merchant + admin: product, editor, publication, review OK');
  const b = await user(browser, 'buyer');
  await go('/discover');
  await see('桦树摄影' + id);
  await p.getByText('桦树摄影' + id, { exact: true }).click();
  await see('冬日光影');
  await p.getByPlaceholder('询问商品或服务').fill('hello');
  await btn('发送站内留言');
  await see('已发送，前往买家中心查看回复');
  await btn('立即购买');
  await btn('前往结账');
  await btn('提交测试订单');
  await p.waitForURL(base + '/orders');
  await see('我的订单');
  await see('雪山预设');
  const order = (await stored()).orders[0];
  assert.equal(order.item.minor, 3150);
  p = m;
  await go('/dashboard/orders/' + order.id);
  await btn('接单并开始履约');
  await see('进行中');
  await btn('处理详情');
  await fill('交付说明', '已发送交付资料');
  await btn('标记已交付');
  await see('待验收');
  await go('/dashboard/inbox');
  await see('hello');
  await p.getByPlaceholder('输入回复').fill('thank you');
  await btn('发送回复');
  await see('thank you');
  p = b;
  await go('/orders');
  await see('thank you');
  await btn('处理详情');
  await btn('确认验收');
  await see('已完成');
  await btn('处理详情');
  await p.getByPlaceholder('填写退款原因').fill('测试');
  await btn('申请模拟退款');
  await see('退款申请');
  p = admin;
  await go('/platform/orders/' + order.id);
  await btn('模拟同意退款');
  await p.locator('.orderRow').filter({ hasText: order.id }).getByText('已退款').waitFor();
  p = m;
  assert.equal((await stored()).orders[0].status, '已退款');
  console.log('Buyer + merchant + admin: messages, sandbox checkout, service, refund OK');
  await go('/dashboard/assets');
  await p.locator('input[type=file]').setInputFiles('apps/studio/public/folio.png');
  await see('folio.png');
  await p.reload();
  await see('folio.png');
  await p.locator('img.single').first().waitFor();
  await go('/dashboard/channels');
  for (const c of ['Instagram', 'Facebook', 'TikTok']) {
    await p.getByLabel('社媒平台').selectOption(c);
    await p.getByPlaceholder('输入测试账号昵称').fill('@' + c);
    await btn('添加测试账号');
    await see('@' + c);
  }
  await go('/dashboard/ai');
  await fill('作品主题', '摄影手记');
  await fill('创作要求', '短视频');
  await p.getByLabel('视频生成模型').selectOption('Seedance');
  await p.waitForFunction(
    () => document.querySelector('[aria-label="视频生成模型"]').value === 'Seedance',
  );
  await screen('ai');
  await btn('创建任务');
  await btn('确认并保存');
  await link('进入分发编辑器');
  await see('新建分发');
  await btn('编辑 TikTok @TikTok');
  await fill('渠道文案', '短视频版');
  await btn('编辑 Facebook @Facebook');
  assert.notEqual(await p.getByLabel('渠道文案').inputValue(), '短视频版');
  await p.getByLabel('关联商品').selectOption({ index: 1 });
  await screen('distribution');
  await btn('立即测试分发');
  await see('摄影手记');
  await p.getByText('下载成品', { exact: true }).nth(2).waitFor({ timeout: 35000 });
  const post = (await stored()).posts[0];
  assert.equal(post.jobs.length, 3);
  await go('/dashboard/analytics');
  await link('追踪链接');
  await see('冬日光影');
  await p.waitForTimeout(400);
  assert.ok((await stored()).visits.some((v) => v.job));
  const tracked = p.url();
  const source = new URL(tracked).searchParams.get('via');
  assert.ok(source);
  p = b;
  await go('/orders');
  await btn('退出登录');
  await p.waitForURL(base + '/');
  await p.goto(tracked);
  await link('登录');
  await fill('邮箱', 'buyer' + id + '@example.com');
  await fill('密码', pw);
  await btn('登录');
  await p.waitForURL(tracked);
  await btn('立即购买');
  await btn('前往结账');
  await btn('提交测试订单');
  await p.waitForURL(base + '/orders');
  const traced = (await stored()).orders[0];
  assert.equal(traced.via, source);
  p = m;
  await go('/dashboard/analytics');
  await see('USD 31.50');
  p = b;
  await p.locator('.orderRow').filter({ hasText: traced.id }).getByText('处理详情').click();
  await p.getByPlaceholder('填写退款原因').fill('重复下单');
  await btn('申请模拟退款');
  await see('退款申请');
  p = m;
  await go('/dashboard/orders/' + traced.id);
  await btn('模拟同意退款');
  await p.locator('.orderRow').filter({ hasText: traced.id }).getByText('已退款').waitFor();
  await go('/dashboard/analytics');
  await see('USD 0.00');
  console.log(
    'Asset + workflow + 3 channel renders + attribution across login, sale and refund OK',
  );
  await go('/dashboard');
  await screen('merchant');
  await go('/dashboard/products/new');
  await fill('商品名称', '拍摄手册');
  await fill('价格', '9.99');
  const pdf = Buffer.from('%PDF-1.4\n%fixture\n%%EOF');
  await p.getByLabel('上传私密交付文件').setInputFiles({
    name: 'guide.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await see('已上传私密交付文件，请保存商品');
  await btn('保存商品');
  await see('拍摄手册');
  await go('/dashboard/website/new');
  await p.getByRole('button', { name: /链接树/ }).click();
  await fill('站点名称', '摄影手册链接');
  await btn('创建并进入编辑器');
  await see('图层顺序');
  await btn('发布站点');
  await link('查看站点');
  await p.waitForURL(base + '/site/*');
  await see('拍摄手册');
  const share = p.url();
  p = b;
  await p.goto(share);
  await btn('立即购买');
  await btn('前往结账');
  await btn('提交测试订单');
  await p.waitForURL(base + '/orders');
  await see('拍摄手册');
  await p.locator('.orderRow').filter({ hasText: '拍摄手册' }).getByText('处理详情').click();
  const href = await p.getByText('下载已购文件').getAttribute('href');
  const result = await p.request.get(base + href);
  assert.ok(result.ok() && (await result.body()).equals(pdf));
  console.log('Link tree + private download via buyer session OK');
  p = m;
  await p.setViewportSize({ width: 375, height: 812 });
  for (const url of [
    '/',
    '/dashboard',
    '/dashboard/ai',
    '/dashboard/website/new',
    '/dashboard/media/new',
    '/editor/' + site,
    '/dashboard/analytics',
    '/dashboard/inbox',
    '/dashboard/channels',
    '/dashboard/products',
    '/dashboard/orders',
    '/dashboard/settings',
    '/dashboard/finance',
    '/dashboard/customers',
    '/dashboard/contracts',
    '/dashboard/ads',
    '/help',
    '/site/' + site,
  ]) {
    await go(url);
    await p.waitForTimeout(150);
    if (url === '/') await screen('phone');
    const overflow = await p.evaluate(() => document.body.scrollWidth - innerWidth);
    if (overflow > 1) errors.push(url + ' overflow ' + overflow);
  }
  assert.deepEqual(errors, []);
  console.log('Mobile pages OK');
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  });
  try {
    await run(browser);
  } catch (e) {
    console.log(errors, p.url(), (await p.locator('body').innerText()).slice(-500));
    throw e;
  } finally {
    await browser.close();
  }
})();
