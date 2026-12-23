'use client';
import { ReactNode, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Store,
  Users,
  Package,
  ShoppingBag,
  Images,
  Sparkles,
  Send,
  MessagesSquare,
  BarChart3,
  Wallet,
  ShieldCheck,
  Settings,
  ChevronRight,
  ArrowRight,
  ArrowUpRight,
  Plus,
  Globe2,
  Menu,
  X,
  FileSignature,
  Radio,
  ChartNoAxesCombined,
  Clock,
  ShieldAlert,
  UserRound,
  ChevronDown,
  Search,
  Clapperboard,
} from 'lucide-react';
import { api, logout, Logo, Art, Empty, useStore, Modal, Picker, saveFile } from './ui';
import { newId, fileId, Product, price, Order } from '@/lib/model';
import { decimalStringToMinor, minorToDecimalString } from '@/lib/money';
import { Header } from './home';

type Nav = [string, string, typeof Store];
const merchant: Nav[] = [
  ['', '工作台', LayoutDashboard],
  ['website', '建站中心', Globe2],
  ['products', '商品管理', Package],
  ['orders', '订单与履约', ShoppingBag],
  ['customers', '客户管理', Users],
  ['contracts', '合同中心', FileSignature],
  ['assets', '素材库', Images],
  ['ai', 'AI 创作中心', Sparkles],
  ['media', '自然流量分发', Send],
  ['channels', '社媒账号', Radio],
  ['inbox', '互动收件箱', MessagesSquare],
  ['analytics', '数据分析', BarChart3],
  ['ads', '广告投放', ChartNoAxesCombined],
  ['finance', '资金中心', Wallet],
  ['risk', '退款与争议', ShieldCheck],
  ['settings', '商户设置', Settings],
];
const admin: Nav[] = [
  ['', '平台概览', LayoutDashboard],
  ['merchants', '商户审核', Users],
  ['stores', '站点管理', Globe2],
  ['products', '商品审核', Package],
  ['orders', '全站订单', ShoppingBag],
  ['risk', '退款与争议', ShieldAlert],
  ['finance', '交易对账', Wallet],
  ['tasks', '内容任务', Clapperboard],
  ['settings', '服务配置', Settings],
];
export function Shell({ children, platform = false }: { children: ReactNode; platform?: boolean }) {
  const [menu, M] = useState(false),
    [switcher, S] = useState(false),
    [search, Q] = useState(false),
    [term, T] = useState('');
  const path = usePathname(),
    nav = platform ? admin : merchant,
    root = platform ? '/platform' : '/dashboard';
  const { data } = useStore();
  const current = nav.find(
    ([slug]) =>
      path === root + (slug ? '/' + slug : '') ||
      (slug && path.startsWith(root + '/' + slug + '/')),
  );
  const navLink = ([slug, name, Icon]: Nav) => (
    <Link
      className={current?.[0] === slug ? 'chosen' : ''}
      href={root + (slug ? '/' + slug : '')}
      key={slug}
    >
      <Icon size={18} />
      {name}
    </Link>
  );
  return (
    <div className="shell">
      {menu && <button onClick={() => M(false)} className="overlay" aria-label="关闭菜单" />}
      <aside className={menu ? 'open' : ''}>
        <div className="between">
          <Logo />
          <button className="mobile icon" onClick={() => M(false)}>
            <X />
          </button>
        </div>
        <button className="account between" onClick={() => S(true)}>
          <span className="row">
            {platform ? <ShieldCheck /> : <Art id={0} />}
            <strong>{platform ? '平台运营' : data.name}</strong>
          </span>
          <ChevronDown size={16} />
        </button>
        <nav>
          {nav.map((item, i) => (
            <div key={item[0]}>
              {[0, 6, 13].includes(i) && (
                <small>
                  {platform
                    ? i
                      ? '系统'
                      : '运营管理'
                    : i === 0
                      ? '商店经营'
                      : i === 6
                        ? '创作与增长'
                        : '财务与设置'}
                </small>
              )}
              {navLink(item)}
            </div>
          ))}
        </nav>
      </aside>
      <main>
        <div className="workspaceTop between">
          <div className="row">
            <button aria-label="打开菜单" className="mobile icon" onClick={() => M(true)}>
              <Menu />
            </button>
            <button onClick={() => S(true)}>{platform ? '平台后台' : '商户后台'}</button>
            <ChevronRight size={14} />
            <strong>{current?.[1]}</strong>
          </div>
          <div className="row">
            <span className="tag">{data.sandbox ? '交易沙箱' : '支付未连接'}</span>
            <button className="icon" aria-label="搜索工作台" onClick={() => Q(true)}>
              <Search />
            </button>
            <Link href="/discover" className="explore">
              发现广场 <ArrowUpRight size={15} />
            </Link>
            <button className="avatar" title="切换身份" onClick={() => S(true)}>
              {(data.user || data.name)[0]}
            </button>
          </div>
        </div>
        <section className="work">{children}</section>
      </main>
      {switcher && (
        <Modal close={() => S(false)} title="账号与工作区">
          <div className="stack">
            <p>工作区访问权限由当前登录身份决定。</p>
            <button className="btn" onClick={logout}>
              退出登录
            </button>
            {[
              ['商户工作台', '/dashboard'],
              ['平台管理后台', '/platform'],
              ['买家订单中心', '/orders'],
              ['返回官网', '/'],
            ].map(([n, u]) => (
              <Link className="between cardRow" href={u} key={u} onClick={() => S(false)}>
                {n}
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
        </Modal>
      )}
      {search && (
        <Modal close={() => Q(false)} title="搜索功能">
          <input
            autoFocus
            placeholder="输入功能名称"
            value={term}
            onChange={(e) => T(e.target.value)}
          />
          <nav>
            {nav.filter((x) => x[1].toLowerCase().includes(term.toLowerCase())).map(navLink)}
          </nav>
        </Modal>
      )}
    </div>
  );
}
export function Metric({
  name,
  value,
  icon: Icon,
}: {
  name: string;
  value: ReactNode;
  icon: typeof Store;
}) {
  return (
    <div className="panel metric">
      <div className="between">
        <span>{name}</span>
        <Icon size={17} />
      </div>
      <strong>{value}</strong>
    </div>
  );
}
export function Overview({ platform = false }: { platform?: boolean }) {
  const { data } = useStore(),
    root = platform ? '/platform' : '/dashboard';
  const orders = data.orders.filter((o) => platform || !o.shop.startsWith('sample-'));
  const awaiting = orders.filter((o) => o.status === '待履约').length;
  const tasks = platform
    ? [
        [data.reviews.filter((r) => r === '待审核').length, '商户待审核', 'merchants'],
        [orders.filter((o) => o.status === '退款申请').length, '待处理退款', 'risk'],
        [data.tasks.length, '创作任务', 'tasks'],
      ]
    : [
        [awaiting, '订单待履约', 'orders'],
        [data.products.filter((x) => !x.active).length, '未上架商品', 'products'],
        [data.posts.filter((p) => p.status === '草稿').length, '分发草稿', 'media'],
      ];
  return (
    <div className="stack">
      <div className="between titleRow">
        <div>
          <h1>{platform ? '平台概览' : '你好，' + (data.user || data.name)}</h1>
          <p>{platform ? '管理商户、订单和服务接入。' : '查看你的店铺动态与创作进展。'}</p>
        </div>
        <Link
          className="btn primary"
          href={platform ? '/platform/merchants' : '/dashboard/media/new'}
        >
          {platform ? '审核商户' : '新建分发'}
          {platform ? <ArrowRight size={17} /> : <Plus size={17} />}
        </Link>
      </div>
      <div className="grid4">
        <Metric
          name={platform ? '注册商户' : '已发布站点'}
          value={platform ? data.merchants.length : data.sites.filter((s) => s.live).length}
          icon={Globe2}
        />
        <Metric name="测试订单" value={orders.length} icon={ShoppingBag} />
        <Metric name="待履约" value={awaiting} icon={Clock} />
        <Metric
          name="待退款审核"
          value={orders.filter((o) => o.status === '退款申请').length}
          icon={ShieldCheck}
        />
      </div>
      {!platform && (
        <div className="grid4 shortcuts">
          {[
            ['website', '编辑站点', Globe2],
            ['products/new', '创建商品', Package],
            ['ai', 'AI 创作', Sparkles],
            ['assets', '上传素材', Images],
          ].map(([u, n, I]) => {
            const Icon = I as typeof Store;
            return (
              <Link key={String(u)} className="panel row" href={'/dashboard/' + u}>
                <Icon size={20} />
                {String(n)}
                <ChevronRight size={16} />
              </Link>
            );
          })}
        </div>
      )}
      <div className="split wide">
        <Chart />
        <div className="panel">
          <h3>待办事项</h3>
          {tasks.map(([count, name, slug]) => (
            <Link className="between cardRow" key={slug} href={root + '/' + slug}>
              <span className="row">
                <Clock size={16} />
                {name}
              </span>
              <span>
                {count} <ChevronRight size={15} />
              </span>
            </Link>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="between">
          <h3>近期订单</h3>
          <Link className="link" href={root + '/orders'}>
            查看全部 <ArrowRight size={15} />
          </Link>
        </div>
        <OrderRows rows={orders.slice(0, 4)} open={null} root={root} />
      </div>
    </div>
  );
}
export function Chart() {
  const { data } = useStore();
  const [days, D] = useState(7);
  const values = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.now() - (days - i - 1) * 86400000).toISOString().slice(0, 10);
    return data.visits.filter((v) => v.date === date).reduce((sum, v) => sum + v.count, 0);
  });
  const pts = values.map((v, i) => [
    (i * 560) / (values.length - 1),
    134 - (120 * v) / Math.max(1, ...values),
  ]);
  const line = pts
    .map(([x, y], i) =>
      i
        ? 'C' +
          (x + pts[i - 1][0]) / 2 +
          ' ' +
          pts[i - 1][1] +
          ' ' +
          (x + pts[i - 1][0]) / 2 +
          ' ' +
          y +
          ' ' +
          x +
          ' ' +
          y
        : 'M0 ' + y,
    )
    .join(' ');
  return (
    <div className="panel chart">
      <div className="between">
        <h3>
          站点访问量 <small>UTC</small>
        </h3>
        <select aria-label="访问周期" value={days} onChange={(e) => D(+e.target.value)}>
          <option value="7">近 7 天</option>
          <option value="14">近 14 天</option>
        </select>
      </div>
      <b>{values.reduce((x, y) => x + y).toLocaleString('en-US')}</b>
      <svg viewBox="0 0 560 140" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#3c69fb" stopOpacity=".24" />
            <stop offset="1" stopColor="#3c69fb" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[30, 75, 120].map((y) => (
          <path key={y} d={'M0 ' + y + 'H560'} stroke="#e4e9f0" strokeDasharray="5" />
        ))}
        <path d={line + ' V140 H0Z'} fill="url(#fill)" />
        <path d={line} fill="none" stroke="#3866f7" strokeWidth="3" />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4" strokeWidth="2" stroke="#3866f7" fill="white">
            <title>{values[i]} 次访问</title>
          </circle>
        ))}
      </svg>
      <div className="between">
        <small>{days - 1} 天前</small>
        <small>今天</small>
      </div>
    </div>
  );
}
function OrderRows({
  rows,
  open,
  root,
}: {
  rows: Order[];
  open: ((o: Order) => void) | null;
  root: string;
}) {
  return (
    <>
      {rows.map((o) => (
        <div key={o.id} className="orderRow cardRow">
          <div className="row">
            <Art id={o.item.pic} />
            <div>
              <strong>{o.item.name}</strong>
              <p>
                {o.id} · {o.buyer}
              </p>
            </div>
          </div>
          <span>{price(o.item)}</span>
          <span className="tag">{o.status}</span>
          {open ? (
            <button className="link" onClick={() => open(o)}>
              处理详情
            </button>
          ) : (
            <Link href={root + '/orders/' + o.id} className="link">
              查看
            </Link>
          )}
        </div>
      ))}
      {!rows.length && <Empty text="暂无订单" />}
    </>
  );
}
export function Orders({
  buyer = false,
  platform = false,
  risk = false,
  id,
}: {
  buyer?: boolean;
  platform?: boolean;
  risk?: boolean;
  id?: string;
}) {
  const { data, set, notify } = useStore(),
    [focus, F] = useState(id || ''),
    [q, Q] = useState(''),
    [category, C] = useState('全部'),
    [reason, R] = useState(''),
    [delivery, L] = useState('');
  const rows = data.orders.filter(
    (o) =>
      (platform || buyer || !o.shop.startsWith('sample-')) && (!risk || o.status.includes('退款')),
  );
  const o = rows.find((x) => x.id === focus);
  async function status(s: string) {
    if (!o) return;
    if (
      !(await set({
        ...data,
        orders: data.orders.map((x) =>
          x === o
            ? {
                ...x,
                status: s,
                delivery,
                reason: reason || x.reason || undefined,
              }
            : x,
        ),
      }))
    )
      return;
    L('');
    F('');
    R('');
    notify('订单状态已更新');
  }
  const view = (
    <div className="stack">
      <div className="between">
        <h1>{buyer ? '我的订单' : risk ? '退款与争议' : platform ? '全站订单' : '订单与履约'}</h1>
        <button className="btn" onClick={() => saveFile(rows, 'orders')}>
          导出订单
        </button>
      </div>
      <p>沙箱订单不产生真实扣款。下载与履约状态由服务器记录。</p>
      <div className="panel">
        <div className="filters between">
          <div className="tabs">
            {['全部', ...Array.from(new Set(rows.map((o) => o.status)))].map((s) => (
              <button key={s} onClick={() => C(s)} className={category === s ? 'active' : ''}>
                {s}
              </button>
            ))}
          </div>
          <input
            className="query"
            placeholder="搜索订单、商品或客户"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </div>
        <OrderRows
          rows={rows.filter(
            (o) =>
              (category === '全部' || category === o.status) &&
              [o.id, o.item.name, o.buyer].join('').toLowerCase().includes(q.toLowerCase()),
          )}
          open={(x) => F(x.id)}
          root=""
        />
      </div>
      {o && (
        <Modal
          title={o.id}
          close={() => {
            F('');
            R('');
          }}
        >
          <div className="stack">
            <h3>{o.item.name}</h3>
            <p>
              {o.at} · {o.buyer}
            </p>
            <div className="between">
              <b>{price(o.item)}</b>
              <span className="tag">{o.status}</span>
            </div>
            <p>交付类型 · {o.item.kind}</p>
            {o.reason && <p>退款原因 · {o.reason}</p>}
            {buyer && ['待履约', '进行中', '已完成', '待验收'].includes(o.status) && (
              <>
                <textarea
                  placeholder="填写退款原因"
                  value={reason}
                  onChange={(e) => R(e.target.value)}
                />
                <button
                  className="btn"
                  disabled={!reason.trim()}
                  onClick={() => status('退款申请')}
                >
                  申请模拟退款
                </button>
              </>
            )}
            {buyer && o.downloadable && o.status === '已完成' && (
              <a href={'/api/file/delivery/' + o.id} className="btn primary">
                下载已购文件
              </a>
            )}
            {o.delivery && <div className="hint">交付说明 · {o.delivery}</div>}
            {!buyer && !platform && o.status === '待履约' && (
              <button className="btn primary" onClick={() => status('进行中')}>
                接单并开始履约
              </button>
            )}
            {!buyer && !platform && o.status === '进行中' && (
              <label>
                交付说明
                <textarea value={delivery} onChange={(e) => L(e.target.value)} maxLength={2000} />
              </label>
            )}
            {!buyer && !platform && o.status === '进行中' && delivery.trim() && (
              <button className="btn primary" onClick={() => status('待验收')}>
                标记已交付
              </button>
            )}
            {buyer && o.status === '待验收' && (
              <button className="btn primary" onClick={() => status('已完成')}>
                确认验收
              </button>
            )}
            {!buyer && o.status === '退款申请' && (
              <div className="row">
                <button className="btn primary" onClick={() => status('已退款')}>
                  模拟同意退款
                </button>
                <button className="btn" onClick={() => status('退款争议')}>
                  转入争议
                </button>
              </div>
            )}
            {platform && o.status === '退款争议' && (
              <button className="btn" onClick={() => status('已退款')}>
                模拟裁定退款
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
  return buyer ? (
    <>
      <Header />
      <main className="wrap help stack">
        <button className="link" onClick={logout}>
          退出登录
        </button>
        {view}
        <Conversations />
      </main>
    </>
  ) : (
    view
  );
}

export function Products({ id, platform = false }: { id?: string; platform?: boolean }) {
  const { data, set, notify } = useStore(),
    router = useRouter(),
    [q, Q] = useState('');
  const p = data.products.find((v) => v.id === id);
  const { refresh } = useStore();
  const [uploading, U] = useState(false);
  async function upload(file: File) {
    if (!file.size || file.size > 20 * 1024 * 1024) {
      notify('请选择非空且不超过 20 MB 的文件');
      return;
    }
    const fid = newId();
    U(true);
    try {
      await api('upload/' + fid, file, true);
      await refresh();
      D((prev) => ({ ...prev, download: fid }));
      notify('已上传私密交付文件，请保存商品');
    } catch (e) {
      notify((e as Error).message);
    } finally {
      U(false);
    }
  }
  const [draft, D] = useState<Product>(
    p || {
      name: '',
      desc: '',
      cta: '立即购买',
      currency: 'USD',
      minor: 0,
      kind: '数字下载',
      id: '',
      pic: fileId(1),
      active: true,
    },
  );
  const [amt, A] = useState(p ? minorToDecimalString(p.minor, p.currency)! : '');
  const parsed = decimalStringToMinor(amt, draft.currency);
  if (id && id !== 'new' && !p) return <Empty text="商品不存在" />;
  if (id)
    return (
      <div className="stack">
        <h1>{p ? '编辑商品卡' : '创建商品'}</h1>
        <div className="split">
          <form
            className="panel stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!draft.name.trim() || !draft.cta.trim() || !parsed.ok || parsed.amountMinor < 1) {
                notify('请检查名称、按钮文字及金额');
                return;
              }
              const item = {
                ...draft,
                download: draft.kind === '数字下载' ? draft.download : undefined,
                minor: parsed.amountMinor,
                id: p?.id || newId(),
              };
              if (
                !(await set({
                  ...data,
                  products: p
                    ? data.products.map((v) => (v === p ? item : v))
                    : [item, ...data.products],
                }))
              )
                return;
              router.push('/dashboard/products');
              notify('已保存商品');
            }}
          >
            <label>
              商品名称
              <input
                value={draft.name}
                required
                maxLength={70}
                onChange={(e) => D({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              商品类型
              <select value={draft.kind} onChange={(e) => D({ ...draft, kind: e.target.value })}>
                {['数字下载', '预约服务', '在线课程', '定制服务', '会员订阅', '授权码'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <div className="split">
              <label>
                售卖币种
                <select
                  value={draft.currency}
                  onChange={(e) => D({ ...draft, currency: e.target.value })}
                >
                  {['USD', 'HKD', 'EUR', 'CNY', 'JPY'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                价格
                <input
                  placeholder="输入金额"
                  inputMode="decimal"
                  required
                  value={amt}
                  onChange={(e) => A(e.target.value)}
                />
              </label>
            </div>
            <label>
              商品描述
              <textarea
                value={draft.desc}
                onChange={(e) => D({ ...draft, desc: e.target.value })}
              />
            </label>
            <label>
              购买按钮
              <input
                required
                maxLength={18}
                value={draft.cta}
                onChange={(e) => D({ ...draft, cta: e.target.value })}
              />
            </label>
            {draft.kind === '数字下载' && (
              <label>
                自动交付文件
                <select
                  value={draft.download || ''}
                  onChange={(e) => D({ ...draft, download: e.target.value || undefined })}
                >
                  <option value="">手动交付</option>
                  {data.assets
                    .filter((a) => a.private)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
                <small>仅买家在订单完成后可下载。支持 PDF、ZIP、图片或视频，最大 20 MB。</small>
                <input
                  type="file"
                  disabled={uploading}
                  aria-label="上传私密交付文件"
                  accept="application/pdf,application/zip,image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <label>选择封面</label>
            <Picker value={draft.pic} onChange={(pic) => D({ ...draft, pic })} />
            <label className="row">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => D({ ...draft, active: e.target.checked })}
              />
              保存时上架
            </label>
            <button disabled={uploading} className="btn primary">
              {uploading ? '正在上传…' : '保存商品'}
            </button>
          </form>
          <div className="panel stack previewCard">
            <h3>商品卡预览</h3>
            <Art cls="detailArt" id={draft.pic} />
            <h2>{draft.name || '商品名称'}</h2>
            <p>{draft.desc}</p>
            <b>{parsed.ok ? price({ ...draft, minor: parsed.amountMinor }) : '—'}</b>
            <span className="btn primary">{draft.cta}</span>
          </div>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <div className="between">
        <h1>{platform ? '商品审核' : '商品管理'}</h1>
        {!platform && (
          <Link className="btn primary" href="/dashboard/products/new">
            <Plus size={16} />
            创建商品
          </Link>
        )}
      </div>
      <input
        className="query"
        placeholder="搜索商品"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="grid3">
        {data.products
          .filter((p) => p.name.includes(q))
          .map((p) => (
            <div className="panel stack" key={p.id}>
              <Art cls="detailArt" id={p.pic} />
              <div className="between">
                <span className="tag">
                  {p.blocked ? '平台已限制' : p.active ? '已上架' : '已下架'}
                </span>
                <small>{p.kind}</small>
              </div>
              <h3>{p.name}</h3>
              <b>{price(p)}</b>
              <div className="row">
                {!platform && (
                  <Link className="btn" href={'/dashboard/products/' + p.id}>
                    编辑商品卡
                  </Link>
                )}
                <button
                  className="btn"
                  onClick={() =>
                    set({
                      ...data,
                      products: data.products.map((x) =>
                        x === p ? { ...x, active: platform ? !!p.blocked : !p.active } : x,
                      ),
                    })
                  }
                >
                  {platform ? (p.blocked ? '解除限制' : '限制销售') : p.active ? '下架' : '上架'}
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
export function Other({ slug, platform }: { slug: string; platform: boolean }) {
  const { data, set, notify, act } = useStore(),
    [name, N] = useState(data.name),
    [contract, C] = useState(false),
    [filter, F] = useState('全部');
  const rows = data.orders.filter((o) => platform || !o.shop.startsWith('sample-'));
  const title = (platform ? admin : merchant).find((t) => t[0] === slug)?.[1];
  function decide(i: number, v: string) {
    set({ ...data, reviews: data.reviews.map((r, k) => (i === k ? v : r)) });
  }
  const modes = [
    ['平台卖方 · 限制支付方式', '需要完成身份审核、商品准入、平台转售授权和渠道核准。'],
    ['商户直接销售', '企业 KYB 或适用的个人资质、受益人核验及收单申请。'],
    ['平台卖方 · 追偿与保证金', '另需渠道书面批准、追偿协议和合规保证金安排。'],
    ['商户自有收银台', '验证收银台账号、查单、通知和退款同步能力。'],
  ];
  const services = [
    ['Airwallex', '主支付'],
    ['Stripe', '备用支付'],
    ['OpenAI / DeepSeek', '文案与规划'],
    ['MiniMax / Seedance', '视频生成'],
    ['Meta / TikTok', '社媒发布'],
    ['Google Ads / Meta Ads / TikTok Ads', '广告投放'],
  ];
  return (
    <div className="stack">
      <h1>{title}</h1>
      {slug === 'finance' && !platform && (
        <div className="panel stack">
          <h3>收款方案预览</h3>
          <div className="split">
            {modes.map(([name, text], i) => (
              <button
                key={i}
                className={'panel option ' + ((data.paymentMode ?? 0) === i ? 'selected' : '')}
                onClick={() => set({ ...data, paymentMode: i })}
              >
                <strong>{name}</strong>
                <p>{text}</p>
              </button>
            ))}
          </div>
          <small>只保存工作区偏好。模拟审核不会开通支付或改变卖方身份。</small>
        </div>
      )}
      {slug === 'finance' && (
        <>
          <div className="grid3">
            {Array.from(new Set(rows.map((o) => o.item.currency))).map((currency) => (
              <Metric
                name={'已完成模拟订单额 · ' + currency}
                icon={Wallet}
                key={currency}
                value={minorToDecimalString(
                  rows
                    .filter((o) => o.status === '已完成' && o.item.currency === currency)
                    .reduce((n, o) => n + o.item.minor, 0),
                  currency,
                )}
              />
            ))}
          </div>
          <div className="panel stack">
            <p>支付和结算渠道未连接。可提现余额、实际手续费及对账结果不可用。</p>
            <button className="btn" onClick={() => saveFile(rows, 'transactions')}>
              导出订单明细
            </button>
            <OrderRows rows={rows} open={null} root={platform ? '/platform' : '/dashboard'} />
          </div>
        </>
      )}
      {slug === 'customers' && (
        <div className="panel">
          {Array.from(new Set(rows.map((o) => o.buyer))).map((b) => (
            <div className="between cardRow" key={b}>
              <span className="row">
                <UserRound size={17} />
                {b}
              </span>
              <span>{rows.filter((o) => o.buyer === b).length} 笔订单</span>
              <button
                className="link"
                onClick={() =>
                  saveFile(
                    rows.filter((o) => o.buyer === b),
                    'customer',
                  )
                }
              >
                导出记录
              </button>
            </div>
          ))}
        </div>
      )}
      {slug === 'merchants' && (
        <div className="panel">
          <div className="tabs">
            {['全部', '待审核', '已通过', '退回补充'].map((t) => (
              <button className={filter === t ? 'active' : ''} key={t} onClick={() => F(t)}>
                {t}
              </button>
            ))}
          </div>
          {data.merchants.map(
            ({ name: n, id }, i) =>
              (filter === '全部' || data.reviews[i] === filter) && (
                <div key={id} className="between cardRow wrapRow">
                  <div className="row">{n}</div>
                  <span className="tag">{data.reviews[i]}</span>
                  <div className="row">
                    <button
                      className="link"
                      disabled={data.reviews[i] !== '待审核'}
                      onClick={() => decide(i, '已通过')}
                    >
                      通过申请
                    </button>
                    <button
                      disabled={data.reviews[i] !== '待审核'}
                      onClick={() => decide(i, '退回补充')}
                    >
                      退回补充
                    </button>
                  </div>
                </div>
              ),
          )}
          <p className="fine">平台审核不会自动开通支付权限。</p>
        </div>
      )}
      {slug === 'stores' && (
        <div className="panel">
          {data.sites.map((s) => (
            <div className="between cardRow wrapRow" key={s.id}>
              <b>{s.live ? s.versions[0].content.name : s.draft.name}</b>
              <span>{s.blocked ? '已停用' : s.live ? s.listing : '草稿'}</span>
              {s.live && !s.blocked && (
                <Link className="link" href={'/site/' + s.id}>
                  查看站点
                </Link>
              )}
              {s.listing === '待审核' && (
                <button
                  className="btn primary"
                  onClick={() => act('site', { ...s, action: 'approve' })}
                >
                  通过发现审核
                </button>
              )}
              <button
                className="btn"
                onClick={() => act('site', { ...s, action: s.blocked ? 'restore' : 'block' })}
              >
                {s.blocked ? '恢复访问' : '停止访问'}
              </button>
            </div>
          ))}
          {!data.sites.length && <Empty text="暂无商户站点" />}
        </div>
      )}
      {slug === 'finance' && (
        <div className="panel">
          <h3>沙箱流水</h3>
          {data.entries.map((e) => (
            <div className="between cardRow" key={e.purchase + e.kind}>
              <span>
                {e.purchase} · {e.reference} · {e.kind === 'payment' ? '收款' : '退款'}
              </span>
              <b>
                {e.currency} {minorToDecimalString(+e.minor, e.currency)}
              </b>
            </div>
          ))}
        </div>
      )}
      {platform && slug === 'settings' && (
        <div className="panel">
          <h3>最近审计记录</h3>
          {data.events.map((e, i) => (
            <div className="between cardRow wrapRow" key={i}>
              {e.action} · {e.target}
              <small>{new Date(e.created).toLocaleString()}</small>
            </div>
          ))}
        </div>
      )}
      {slug === 'contracts' && (
        <div className="panel stack">
          <div className="between">
            <h3>创作者服务合同 · 示例</h3>
            <span className="tag">{data.contract ? '已模拟确认' : '待确认'}</span>
          </div>
          <p>用于预览服务范围、交付约定与合同确认过程，无外部签章和法律效力。</p>
          <button className="btn" onClick={() => C(true)}>
            查看条款
          </button>
        </div>
      )}
      {contract && (
        <Modal title="服务约定示例" close={() => C(false)}>
          <div className="stack">
            <p>
              服务方提供一次线上摄影指导。双方确认时间后开始，交付课程记录后由客户验收。若服务无法按约履行，可从订单申请售后。
            </p>
            <p>仅用于流程演示，不构成真实合同。</p>
            <button
              className="btn primary"
              onClick={() => {
                set({ ...data, contract: true });
                C(false);
              }}
            >
              模拟确认
            </button>
          </div>
        </Modal>
      )}
      {slug === 'settings' && (
        <>
          {!platform && (
            <div className="panel stack">
              <label>
                工作区名称
                <input maxLength={28} value={name} onChange={(e) => N(e.target.value)} />
              </label>
              <button
                disabled={!name.trim()}
                className="btn primary"
                onClick={async () => {
                  if (!(await set({ ...data, name }))) return;
                  notify('工作区名称已保存');
                }}
              >
                保存
              </button>
              <div className="between">
                <h3>商户认证 · {data.identity}</h3>
                <button
                  className="btn"
                  disabled={!['未提交', '退回补充'].includes(data.identity)}
                  onClick={() => set({ ...data, identity: '待审核' })}
                >
                  提交平台审核
                </button>
              </div>
            </div>
          )}
          <div className="panel">
            <h3>服务连接状态</h3>
            {services.map(([s, t]) => (
              <div key={s} className="between cardRow">
                <span>
                  {s}
                  <p>{t}</p>
                </span>
                <span className="tag">
                  {s.startsWith('OpenAI') && data.aiReady.length
                    ? '已配置 ' + data.aiReady.join('、')
                    : '未连接'}
                </span>
              </div>
            ))}
            <small>第三方权限和密钥由服务端管理。</small>
          </div>
        </>
      )}
      {slug === 'tasks' && (
        <div className="panel">
          {[...data.tasks, ...data.posts].map((t) => (
            <div className="between cardRow" key={t.id}>
              {t.title}
              <small>{t.status}</small>
            </div>
          ))}
          {!data.tasks.length && !data.posts.length && (
            <Empty text="尚无创作或分发任务" href="/dashboard/ai" action="创建示例任务" />
          )}
        </div>
      )}
      {slug === 'ads' && (
        <div className="panel stack">
          <h3>广告计划草稿</h3>
          <p>仅规划日预算，不连接媒体账号，不会产生广告费用。</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              set({
                ...data,
                campaigns: [
                  ...data.campaigns,
                  f.get('name') + ' · ' + f.get('channel') + ' · USD ' + f.get('budget') + '/天',
                ],
              });
              e.currentTarget.reset();
            }}
          >
            <label>
              计划名称
              <input required name="name" />
            </label>
            <label>
              平台
              <select name="channel">
                <option>Google Ads</option>
                <option>Meta Ads</option>
                <option>TikTok Ads</option>
              </select>
            </label>
            <label>
              每日预算（USD）
              <input required type="number" min="1" name="budget" />
            </label>
            <button className="btn primary">保存草稿</button>
          </form>
          {data.campaigns.map((c, i) => (
            <div key={i} className="cardRow">
              {c}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Conversations() {
  const { data, act, refresh } = useStore(),
    [message, M] = useState(''),
    [id, I] = useState('');
  const threads = Array.from(new Map(data.messages.map((m) => [m.site + m.customer, m])).entries());
  const key = id || threads[0]?.[0];
  const list = data.messages.filter((m) => m.site + m.customer === key);
  return (
    <div className="stack">
      <div className="between">
        <h2>站内消息</h2>
        <button className="btn" onClick={refresh}>
          刷新
        </button>
      </div>
      {threads.length ? (
        <div className="split">
          <div className="panel">
            {threads.map(([k, m]) => (
              <button
                key={k}
                className={'cardRow full row ' + (k === key ? 'link' : '')}
                onClick={() => {
                  I(k);
                  M('');
                }}
              >
                <MessagesSquare size={18} />
                <span>
                  {m.author}
                  <p>{m.body.slice(0, 48)}</p>
                </span>
              </button>
            ))}
          </div>
          <div className="panel stack">
            {list.map((m) => (
              <div className={m.mine ? 'hint' : 'cardRow'} key={m.id}>
                <small>
                  {m.author} · {new Date(m.created).toLocaleString()}
                </small>
                <p>{m.body}</p>
              </div>
            ))}
            <textarea
              value={message}
              maxLength={2000}
              placeholder="输入回复"
              onChange={(e) => M(e.target.value)}
            />
            <button
              className="btn primary"
              disabled={!message.trim()}
              onClick={async () => {
                if (
                  await act('message', {
                    site: list[0].site,
                    customer: list[0].customer,
                    body: message,
                  })
                )
                  M('');
              }}
            >
              发送回复
            </button>
          </div>
        </div>
      ) : (
        <Empty text="还没有站点留言" />
      )}
    </div>
  );
}
