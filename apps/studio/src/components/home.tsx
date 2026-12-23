'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Menu,
  X,
  Heart,
  ShoppingBag,
  Globe2,
  Sparkles,
  PanelsTopLeft,
  Send,
  Package,
  Search,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Compass,
} from 'lucide-react';
import { Art, Logo, Social, useStore, Empty, api, destination, logout } from './ui';
import { creators, channels } from '@/lib/model';

const features = [
  {
    name: '品牌建站',
    desc: '从链接树到多页面独立站，用组件搭建你的创作空间。',
    icon: PanelsTopLeft,
    path: 'website',
  },
  {
    name: '数字商品',
    desc: '将作品、课程和专业服务变成可分享的商品卡。',
    icon: Package,
    path: 'products',
  },
  {
    name: 'AI 创作',
    desc: '把脚本、视频、字幕和配音编排到同一个工作流。',
    icon: Sparkles,
    path: 'ai',
  },
  {
    name: '内容分发',
    desc: '一份素材，按不同社交平台调整文案、画幅与排期。',
    icon: Send,
    path: 'media',
  },
];
export function Header() {
  const path = usePathname(),
    [menu, M] = useState(false),
    [more, F] = useState(false),
    { data } = useStore();
  return (
    <header className="header">
      <div className="wrap between">
        <Logo />
        <nav className={menu ? 'opened' : ''}>
          <Link className={path === '/' ? 'current' : ''} href="/">
            首页
          </Link>
          <div className="featureMenu">
            <button onClick={() => F(!more)} aria-expanded={more}>
              产品功能 <ChevronDown size={15} />
            </button>
            {more && (
              <>
                <button className="dismiss" aria-label="收起" onClick={() => F(false)} />
                <div className="popover">
                  {features.map((f) => (
                    <Link key={f.name} href={'/dashboard/' + f.path}>
                      <f.icon size={19} />
                      {f.name}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
          <Link href="/discover" className={path === '/discover' ? 'current' : ''}>
            发现创作者
          </Link>
          <Link href="/help">帮助中心</Link>
        </nav>
        <div className="row">
          <Link className="login" href={data.user ? destination(data.role) : '/login'}>
            {data.user ? '我的账号' : '登录'}
          </Link>
          <Link className="btn primary" href={data.role ? destination(data.role) : '/dashboard'}>
            进入工作台 <ArrowUpRight size={17} />
          </Link>
          <button aria-label="导航" className="mobile icon" onClick={() => M(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
function Showcase() {
  const [slide, S] = useState(0);
  const [brand, , title, id] = creators[[4, 0, 3][slide]];
  return (
    <div className="showcase">
      <div className="dotfield" />
      <div className="browser">
        <div className="bar">
          <i />
          <i />
          <i />
          <small>
            <LockKeyhole size={11} />
            {['noah', 'miadesign', 'yiyu'][slide]}.gcos.site
          </small>
        </div>
        <div className="miniNav">
          <b>
            <svg width="25" height="22" viewBox="0 0 30 23" fill="currentColor">
              <path d="M0 21 11 2l3 5-8 14ZM10 21 20 4l10 17Z" />
            </svg>
            {brand}
          </b>
          <span>首页 作品集 商店 关于</span>
          <ShoppingBag size={15} />
        </div>
        <Link href={'/creator/' + [4, 0, 3][slide]} className="heroPhoto">
          <Art key={id} id={id} label={title} />
          <div>
            <small>
              {['TRAVEL & PHOTOGRAPHY', '3D ART & DESIGN', 'ART & ILLUSTRATION'][slide]}
            </small>
            <h2>{['Into the Wild', 'Liquid Forms', 'Coastlines'][slide]}</h2>
            <span>
              探索作品 <ArrowRight size={12} />
            </span>
          </div>
        </Link>
      </div>
      <Link className="popSell" href={'/creator/' + [4, 0, 3][slide]}>
        <span className="bag">
          <ShoppingBag size={21} />
        </span>
        <div>
          <small>
            数字商品 <span>· 示例</span>
          </small>
          <strong>{['旅行摄影预设', '流光材质包', '插画课程'][slide]}</strong>
        </div>
        <b>${[49, 39, 59][slide]}</b>
      </Link>
      <Link href="/dashboard/media/new" className="popShare">
        <span>
          <Send size={15} /> 多平台分发
        </span>
        <div className="row">
          {[channels[0], channels[2], channels[1], channels[3]].map((c) => (
            <Social key={c} name={c} />
          ))}
        </div>
      </Link>
      <svg
        className="rays"
        width="52"
        height="56"
        fill="none"
        viewBox="0 0 52 56"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="4"
      >
        <path d="M21 42 4 37M27 30 13 12M39 24 38 5" />
      </svg>
      <div className="slides">
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            aria-label={'展示作品 ' + (i + 1)}
            className={slide === i ? 'on' : ''}
            onClick={() => S(i)}
          />
        ))}
      </div>
    </div>
  );
}
export function Gallery({ full = false }: { full?: boolean }) {
  const { data, set, notify } = useStore();
  const [cat, C] = useState('全部'),
    [q, Q] = useState(''),
    [offset, O] = useState(0);
  const localSites = data.catalog.filter(
    (s) => full && cat === '全部' && s.content.name.toLowerCase().includes(q.toLowerCase()),
  );
  const options = ['全部', '摄影', '3D 设计', '插画', '音乐', '建筑', '设计', '已收藏'];
  const matches = creators
    .map((_, i) => i)
    .filter(
      (i) =>
        (cat === '全部' ||
          creators[i][1] === cat ||
          (cat === '已收藏' && data.likes.includes(i))) &&
        creators[i].join('').toLowerCase().includes(q.toLowerCase()),
    );
  const list = full ? matches : Array.from({ length: 4 }, (_, i) => (offset + i) % 8);
  return (
    <section className={'wrap gallery ' + (full ? 'discover' : '')}>
      {full ? (
        <>
          <h1>发现创作者</h1>
          <p>探索独立创作者的品牌站、数字作品与服务。</p>
          <div className="filters between">
            <div className="tabs">
              {options.map((c) => (
                <button key={c} className={c === cat ? 'active' : ''} onClick={() => C(c)}>
                  {c}
                </button>
              ))}
            </div>
            <label className="search">
              <Search size={17} />
              <input placeholder="搜索创作者、作品" value={q} onChange={(e) => Q(e.target.value)} />
            </label>
          </div>
        </>
      ) : (
        <div className="between">
          <h2>精选创作者</h2>
          <div className="row">
            <Link href="/discover" className="link">
              查看全部 <ArrowRight size={16} />
            </Link>
            <button aria-label="上一组" className="circle" onClick={() => O((offset + 7) % 8)}>
              <ChevronLeft size={16} />
            </button>
            <button aria-label="下一组" className="circle" onClick={() => O((offset + 1) % 8)}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="galleryGrid">
        {localSites.map((s) => {
          const d = s.content;
          return (
            <article key={s.id}>
              <Link href={'/site/' + s.id}>
                <Art
                  id={String(
                    d.pages[0].blocks.find((b) => b.type === 'hero')?.props.imageFileId || '1',
                  )}
                />
                <div className="between">
                  <h3>{d.name}</h3>
                  <span>品牌站点</span>
                </div>
                <p>查看品牌独立站</p>
              </Link>
            </article>
          );
        })}
        {list.map((i) => {
          const [name, category, title, id] = creators[i],
            liked = data.likes.includes(i);
          return (
            <article key={i}>
              <Link href={'/creator/' + i}>
                <Art id={id} label={title} />
                <div className="between">
                  <h3>{name}</h3>
                  <span>{category}</span>
                </div>
                <p>{title}</p>
              </Link>
              <button
                className={'heart ' + (liked ? 'liked' : '')}
                aria-label={(liked ? '取消收藏' : '收藏') + name}
                onClick={async () => {
                  if (
                    !(await set({
                      ...data,
                      likes: liked ? data.likes.filter((l) => l !== i) : [...data.likes, i],
                    }))
                  )
                    return;
                  notify(liked ? '已取消收藏' : '已保存至发现页的「已收藏」');
                }}
              >
                <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
              </button>
            </article>
          );
        })}
      </div>
      {!list.length && !localSites.length && <Empty text="暂无符合条件的创作者" />}
      <small className="fine">示例作品与虚构创作者，仅用于体验。</small>
    </section>
  );
}
export function Home() {
  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="wrap heroGrid">
            <div className="intro">
              <div className="eyebrow">
                <Globe2 size={17} />
                全球创作者商业操作系统
              </div>
              <h1>
                把你的创作，
                <br />
                变成
                <em>
                  全球生意
                  <svg viewBox="0 0 285 20" preserveAspectRatio="none">
                    <path d="M3 16Q95 -3 279 8Q290 9 278 12Q127 7 6 20Z" fill="currentColor" />
                  </svg>
                </em>
                。
              </h1>
              <p>
                搭建品牌独立站，售卖数字商品与服务。
                <br />从 AI 内容创作到多平台分发，一个工作台全搞定。
              </p>
              <div className="row">
                <Link className="btn primary" href="/dashboard/website/new">
                  开始建站 <ArrowRight size={19} />
                </Link>
                <Link href="/discover" className="btn">
                  <Compass size={18} /> 发现创作者
                </Link>
              </div>
            </div>
            <Showcase />
          </div>
        </section>
        <Gallery />
        <section id="features" className="features wrap">
          <h2>一个工作台，串联创作与经营</h2>
          <div className="galleryGrid">
            {features.map((f) => (
              <Link href={'/dashboard/' + f.path} key={f.name}>
                <f.icon />
                <h3>
                  {f.name}
                  <ArrowUpRight size={18} />
                </h3>
                <p>{f.desc}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
export function Footer() {
  return (
    <footer className="wrap between">
      <Logo />
      <Link href="/orders">买家中心</Link>
      <Link href="/dashboard">商户后台</Link>
      <Link href="/platform">平台后台</Link>
      <Link href="/help">帮助中心</Link>
    </footer>
  );
}
export function Access({ register, embedded = false }: { register: boolean; embedded?: boolean }) {
  const query = useSearchParams(),
    path = usePathname();
  const next = query.get('next') || path;
  const [role, R] = useState(
    next.startsWith('/site/') || next === '/orders' ? 'buyer' : 'merchant',
  );
  const [error, E] = useState(''),
    [busy, B] = useState(false);
  const { data } = useStore();
  const href = (register ? '/login' : '/register') + '?next=' + encodeURIComponent(next);
  return (
    <>
      {!embedded && <Header />}
      <main className="auth">
        <form
          className="stack panel"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            B(true);
            E('');
            const values = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const res = await api<{ role: string }>('auth/' + (register ? 'register' : 'login'), {
                ...values,
                role,
              });
              const root = destination(res.role);
              const safe =
                /^\/(site|dashboard|platform|editor|orders)(\/[a-z0-9_-]+)*(?:\?via=[0-9a-f-]{36})?$/i.test(
                  next,
                ) &&
                (next.startsWith('/site/') ||
                  next.startsWith(root) ||
                  (res.role === 'merchant' && next.startsWith('/editor/')));
              location.assign(safe ? next : root);
            } catch (e) {
              E((e as Error).message);
              B(false);
            }
          }}
        >
          <h1>{register ? '创建 GCOS 账号' : '登录 GCOS'}</h1>
          {data.role && (
            <button type="button" className="link" onClick={logout}>
              退出当前账号 · {data.user}
            </button>
          )}
          {register && (
            <>
              <div className="tabs">
                {['merchant', 'buyer'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => R(r)}
                    className={role === r ? 'active' : ''}
                  >
                    {r === 'merchant' ? '创作者商户' : '买家'}
                  </button>
                ))}
              </div>
              <label>
                显示名称
                <input name="name" required maxLength={35} />
              </label>
            </>
          )}
          <label>
            邮箱
            <input name="email" required type="email" autoComplete="email" />
          </label>
          <label>
            密码
            <input
              name="password"
              required
              minLength={10}
              maxLength={128}
              type="password"
              placeholder="至少 10 个字符"
              autoComplete={register ? 'new-password' : 'current-password'}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="btn primary">
            {register ? '注册并进入' : '登录'} <ArrowRight size={17} />
          </button>
          <Link className="link" href={href}>
            {register ? '已有账号？登录' : '创建账号'}
          </Link>
        </form>
      </main>
    </>
  );
}
export function Help() {
  return (
    <>
      <Header />
      <main className="wrap help stack">
        <h1>帮助中心</h1>
        {[
          [
            '如何创建品牌独立站？',
            '进入建站中心，选择链接树、专业建站或 AI 建站。编辑区块后点「发布站点」，再从站点列表查看已发布版本。',
            '/dashboard/website',
          ],
          [
            '如何体验客户下单？',
            '登录买家账号，在真实商户发布的站点选择商品。开启沙箱时可提交测试订单，无实际扣款。示例作品仅供浏览。',
            '/discover',
          ],
          [
            '能否用 AI 生成内容？',
            '默认使用模板。若运营方配置文本模型，可在交接单中确认后调用。视频与配音步骤为计划。',
            '/dashboard/ai',
          ],
          [
            '内容会发到我的社交账号吗？',
            '不会。当前支持云端草稿、定时转码和按渠道导出。没有连接任何真实社媒平台。',
            '/dashboard/media',
          ],
          [
            '数据存在哪里？',
            '数据和上传素材保存到服务器数据库。发布后的图片可公开访问，请使用有权分享的素材。',
            '/dashboard/settings',
          ],
        ].map(([q, a, url]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
            <Link className="link" href={url}>
              前往体验 →
            </Link>
          </details>
        ))}
      </main>
      <Footer />
    </>
  );
}
