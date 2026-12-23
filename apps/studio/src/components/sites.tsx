'use client';
import { useState, useEffect, useRef, ReactNode, CSSProperties } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Plus,
  Monitor,
  Smartphone,
  Eye,
  Undo2,
  Redo2,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Type,
  Package,
  PanelTop,
  Sparkles,
  ShoppingBag,
  Link2,
  History,
  Check,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { Art, Modal, useStore, Picker, Empty, saveFile, api } from './ui';
import {
  Site,
  Draft,
  Product,
  creators,
  productAt,
  price,
  block,
  design,
  problems,
  fileId,
  newId,
} from '@/lib/model';
import { BlockNode } from '@/lib/w3';
import { updateProps, removeNode, reid } from '@/lib/w3';
import { Header } from './home';

const modes = ['专业建站', '链接树', 'AI 建站'];
const intro = [
  '自由组合页面、商品和品牌内容。',
  '适合社交主页的轻量移动站点。',
  '用品牌简介生成可编辑的本地示例。',
];
const colors = ['#2656f6', '#111827', '#01755b', '#d95a2b', '#8040d3'];
function Palette({ value, change }: { value: string; change: (c: string) => void }) {
  return (
    <div className="row palette">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          style={{ background: c }}
          aria-label={c}
          onClick={() => change(c)}
        >
          {value === c && <Check size={17} />}
        </button>
      ))}
      <input
        aria-label="自选颜色"
        type="color"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  );
}

export function SiteNew({ taskId }: { taskId?: string }) {
  const { data, set } = useStore(),
    router = useRouter(),
    task = data.tasks.find((t) => t.id === taskId);
  const [mode, M] = useState(task ? 2 : 0),
    [name, N] = useState(task?.title || ''),
    [brief, B] = useState(task?.outputs[0] || ''),
    [pic, I] = useState(task?.asset || fileId(0)),
    [color, C] = useState(colors[0]),
    [prod, P] = useState(data.products.find((p) => p.active)?.id || '');
  const doc = design(name || '你的品牌名称', brief, pic, prod, modes[mode], color);
  return (
    <div className="stack">
      <h1>创建品牌站点</h1>
      <div className="grid3">
        {[PanelTop, Link2, Sparkles].map((Icon, i) => (
          <button
            key={i}
            onClick={() => M(i)}
            className={'panel option ' + (mode === i ? 'selected' : '')}
          >
            <Icon />
            <h3>{modes[i]}</h3>
            <p>{intro[i]}</p>
          </button>
        ))}
      </div>
      <div className="split">
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const id = newId();
            if (
              !(await set({
                ...data,
                sites: [{ id, draft: doc, versions: [], live: false }, ...data.sites],
              }))
            )
              return;
            router.push('/editor/' + id);
          }}
        >
          <label>
            站点名称
            <input
              maxLength={32}
              placeholder="例如 林野摄影"
              value={name}
              onChange={(e) => N(e.target.value)}
              required
              pattern=".*\S.*"
            />
          </label>
          <label>
            {mode === 2 ? '描述你的品牌、受众和建站目标' : '品牌简介'}
            <textarea
              maxLength={320}
              required={mode === 2}
              placeholder="例如 我是旅行摄影师，想展示作品并售卖旅行摄影预设。"
              value={brief}
              onChange={(e) => B(e.target.value)}
            />
          </label>
          {mode === 2 && (
            <p className="hint">
              {data.aiReady.includes(data.models[0].toUpperCase())
                ? '可在 AI 创作中心生成简介 · '
                : '未调用外部模型 · '}
              本地模板将根据输入生成首页、作品集和关于我。
              <Link className="link" href="/dashboard/ai">
                配置工作流
              </Link>
            </p>
          )}
          <label>
            关联商品
            <select value={prod} onChange={(e) => P(e.target.value)}>
              <option value="">稍后添加</option>
              {data.products
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label>品牌颜色</label>
          <Palette value={color} change={C} />
          <label>封面图片</label>
          <Picker value={pic} onChange={I} />
          <button className="btn primary">
            {mode === 2 ? '生成本地示例并编辑' : '创建并进入编辑器'}
            <ArrowRight size={17} />
          </button>
        </form>
        <div className="panel previewCard">
          <h3>站点预览</h3>
          <Canvas doc={doc} products={data.products} compact />
        </div>
      </div>
    </div>
  );
}
export function Sites() {
  const { data, set, notify } = useStore(),
    [history, H] = useState(''),
    site = data.sites.find((s) => s.id === history);
  function replace(updated: Site) {
    return set({
      ...data,
      sites: data.sites.map((s) => (s.id === updated.id ? updated : s)),
    });
  }
  return (
    <div className="stack">
      <div className="between">
        <h1>建站中心</h1>
        <Link className="btn primary" href="/dashboard/website/new">
          <Plus size={17} />
          新建站点
        </Link>
      </div>
      <div className="grid3">
        {data.sites.map((s) => (
          <article className="panel stack siteItem" key={s.id}>
            <Art
              id={String(
                s.draft.pages[0].blocks.find((b) => b.type === 'hero')?.props.imageFileId ||
                  fileId(0),
              )}
            />
            <div className="between">
              <h3>{s.draft.name}</h3>
              <span className="tag">{s.blocked ? '平台已停用' : s.live ? '已发布' : '草稿'}</span>
            </div>
            <p>
              {s.draft.style} · {s.draft.pages.length} 个页面 · {s.versions.length} 个版本
            </p>
            <div className="row wrapRow">
              <Link href={'/editor/' + s.id} className="btn primary">
                编辑网站
              </Link>
              {s.live && !s.blocked && (
                <Link href={'/site/' + s.id} className="btn">
                  查看站点 <ExternalLink size={15} />
                </Link>
              )}
              <button
                className="icon"
                title="版本与发布管理"
                aria-label="版本与发布管理"
                onClick={() => H(s.id)}
              >
                <History />
              </button>
            </div>
            {s.live && !s.blocked && (
              <div className="between wrapRow">
                <button
                  className="link"
                  onClick={async () => {
                    if (
                      !(await replace({
                        ...s,
                        listing:
                          s.listing === '已入选' || s.listing === '待审核' ? '未申请' : '待审核',
                      }))
                    )
                      return;
                    notify(
                      s.listing === '已入选' || s.listing === '待审核'
                        ? '已撤回'
                        : '已提交至平台后台的站点管理',
                    );
                  }}
                >
                  {s.listing === '已入选'
                    ? '退出发现页'
                    : s.listing === '待审核'
                      ? '待审核 · 撤回'
                      : '申请加入发现页'}
                </button>
                <button
                  className="link"
                  onClick={async () => {
                    const url = location.origin + '/site/' + s.id;
                    try {
                      await navigator.clipboard.writeText(url);
                      notify('已复制站点链接');
                    } catch {
                      prompt('复制链接', url);
                    }
                  }}
                >
                  复制站点链接
                </button>
              </div>
            )}
          </article>
        ))}
        <Link href="/dashboard/website/new" className="panel addSite">
          <Plus />
          新建品牌独立站
        </Link>
      </div>
      {site && (
        <Modal title="版本与发布管理" close={() => H('')}>
          <div className="stack">
            <button className="btn" onClick={() => saveFile(site.draft, site.draft.name)}>
              导出草稿 JSON
            </button>
            {site.live && !site.blocked && (
              <button
                className="btn"
                onClick={async () => {
                  if (
                    !(await replace({
                      ...site,
                      live: false,
                      listing: '未申请',
                    }))
                  )
                    return;
                  notify('已停止对外访问');
                  H('');
                }}
              >
                取消发布
              </button>
            )}
            {site.versions.map((v, i) => (
              <div key={i} className="between cardRow">
                <div>
                  V{site.versions.length - i} · {v.content.name}
                  <p>{v.at}</p>
                </div>
                <button
                  className="link"
                  onClick={async () => {
                    if (confirm('用该版本覆盖当前草稿？已发布内容不变。')) {
                      if (!(await replace({ ...site, draft: v.content }))) return;
                      H('');
                      notify('草稿已恢复');
                    }
                  }}
                >
                  恢复为草稿
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

type CanvasProps = {
  doc: Draft;
  products: Product[];
  compact?: boolean;
  active?: number;
  go?: (n: number) => void;
  edit?: (b: BlockNode, content: ReactNode, i: number) => ReactNode;
  buy?: (p: Product) => void;
};
function Canvas({ doc, products, compact, active, go, edit, buy }: CanvasProps) {
  const [sample, showSample] = useState<Product>(),
    [local, L] = useState(0),
    index = active ?? local;
  const shop = () => document.querySelector('.shopTarget')?.scrollIntoView({ behavior: 'smooth' });
  const link = doc.style === '链接树';
  function render(b: BlockNode) {
    const p = b.props,
      t = (k: string) => String(p[k] ?? '');
    const cta = (
      <a
        className="storeBtn"
        href={
          edit || compact
            ? undefined
            : t('href') === '/'
              ? '#shop'
              : /^https:\/\/[^\s]+$/i.test(t('href'))
                ? t('href')
                : undefined
        }
        onClick={(e) => {
          if (!edit && !compact && t('href') === '/') {
            e.preventDefault();
            shop();
          }
        }}
      >
        {t('label')} <ArrowRight size={16} />
      </a>
    );
    switch (b.type) {
      case 'hero':
        return (
          <div
            className="storeHero"
            style={{
              textAlign: t('layout') === 'centered' ? 'center' : 'left',
            }}
          >
            <Art id={t('imageFileId')} />
            <div>
              <h1>{t('title')}</h1>
              <p>{t('subtitle')}</p>
              {!link && t('label') && cta}
            </div>
          </div>
        );
      case 'text':
        return (
          <p className="storeText" style={{ textAlign: t('align') as CSSProperties['textAlign'] }}>
            {t('text')}
          </p>
        );
      case 'button':
        return <div className="storeLink">{cta}</div>;
      case 'image':
        return <Art cls="storePic" id={t('fileId')} label={t('alt')} />;
      case 'product_card': {
        const product = products.find((x) => x.id === p.productId && x.active);
        if (!product) return <div className="empty shopTarget">暂无在售商品</div>;
        return (
          <div className={'storeProduct shopTarget ' + (p.layout === 'wide' ? 'wide' : '')}>
            <Art id={product.pic} />
            <div>
              <small>{product.kind}</small>
              <h3>{product.name}</h3>
              <b>{price(product)}</b>
            </div>
            <button onClick={() => (buy ? buy(product) : showSample(product))} className="storeBtn">
              {product.cta}
            </button>
          </div>
        );
      }
    }
  }
  return (
    <div
      className={'canvas ' + (link ? 'linkTree' : '')}
      style={{ '--accent': doc.color } as CSSProperties}
    >
      <div className="storeNav">
        <b>{doc.name}</b>
        <div className="row">
          {doc.pages.map((p, i) => (
            <button
              key={i}
              className={i === index ? 'link' : ''}
              onClick={() => (go ? go(i) : L(i))}
            >
              {p.name}
            </button>
          ))}
          {!edit && !compact && (
            <Link href="/orders" title="我的订单">
              <ShoppingBag size={18} />
            </Link>
          )}
        </div>
      </div>
      {doc.pages[index]?.blocks.map((b, i) =>
        edit ? edit(b, render(b), i) : <div key={b.id}>{render(b)}</div>,
      )}
      {sample && (
        <Modal title="商品预览" close={() => showSample(undefined)}>
          <div className="stack">
            <h3>{sample.name}</h3>
            <p>{sample.desc}</p>
            <b>{price(sample)}</b>
            <p>前往已发布的站点可体验结账。</p>
          </div>
        </Modal>
      )}
      <div className="powered">
        Powered by <Link href="/">GCOS</Link> · 品牌独立站
      </div>
    </div>
  );
}

const blocks = [
  ['hero', '封面横幅', PanelTop],
  ['text', '文本', Type],
  ['image', '图片', ImageIcon],
  ['button', '链接按钮', Link2],
  ['product_card', '商品卡', Package],
] as const;
const titleOf = (b: BlockNode) => blocks.find((x) => x[0] === b.type)?.[1];
export function Editor({ site }: { site: Site }) {
  const { set, data } = useStore();
  const [doc, D] = useState(site.draft),
    [past, U] = useState<Draft[]>([]),
    [future, R] = useState<Draft[]>([]);
  const [page, G] = useState(0),
    [sel, S] = useState(0),
    [mobile, M] = useState(doc.style === '链接树'),
    [preview, V] = useState(false),
    [status, T] = useState(''),
    [tab, A] = useState('画布'),
    [release, P] = useState(false);
  const drag = useRef<number | null>(null);
  useEffect(() => {
    if (JSON.stringify(doc) === JSON.stringify(site.draft)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [doc, site.draft]);
  const list = doc.pages[page].blocks,
    b = list[sel];
  function change(d: Draft) {
    U([...past.slice(-59), doc]);
    R([]);
    D(d);
    T('未保存');
  }
  function update(tree: BlockNode[]) {
    change({
      ...doc,
      pages: doc.pages.map((p, i) => (i === page ? { ...p, blocks: tree } : p)),
    });
  }
  function patch(k: string, v: string) {
    update(updateProps(list, b.id!, { [k]: v }));
  }
  function reorder(i: number, j: number) {
    if (j < 0 || j >= list.length || i === j) return;
    const a = [...list];
    a.splice(j, 0, ...a.splice(i, 1));
    update(a);
    S(j);
  }
  async function save(live = false) {
    if (live) {
      const issue = problems(doc, data.products);
      if (issue) {
        T(issue);
        return;
      }
    }
    const versions = live
      ? [{ at: new Date().toLocaleString('zh-CN'), content: doc }, ...site.versions]
      : site.versions;
    if (
      !(await set({
        ...data,
        sites: data.sites.map((x) =>
          x.id === site.id
            ? {
                ...site,
                draft: doc,
                versions,
                listing: live ? '未申请' : site.listing,
                live: live || site.live,
              }
            : x,
        ),
      }))
    )
      return;
    T('草稿已保存');
    if (live) P(true);
  }
  function add(type: string) {
    const props: Record<string, string> = {};
    if (type === 'product_card') props.productId = data.products.find((p) => p.active)?.id || '';
    if (type === 'image') props.fileId = fileId(3);
    if (type === 'hero') props.imageFileId = fileId(0);
    const tree = [...list];
    tree.splice(sel + 1, 0, block(type, props));
    update(tree);
    S(Math.min(sel + 1, tree.length - 1));
    A('属性');
  }
  function history(back: boolean) {
    const stack = back ? past : future;
    if (!stack.length) return;
    const d = stack.at(-1)!;
    if (back) {
      U(past.slice(0, -1));
      R([...future, doc]);
    } else {
      R(future.slice(0, -1));
      U([...past, doc]);
    }
    D(d);
    G(Math.min(page, d.pages.length - 1));
    S(0);
    T('未保存');
  }
  function input(key: string, label: string, area = false) {
    const props = {
      value: String(b.props[key] ?? ''),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        patch(key, e.target.value),
    };
    return (
      <label>
        {label}
        {area ? <textarea {...props} /> : <input {...props} />}
      </label>
    );
  }
  const canvas = (
    <Canvas
      doc={doc}
      active={page}
      go={(i) => {
        G(i);
        S(0);
      }}
      products={data.products}
      edit={
        preview
          ? undefined
          : (item, node, i) => (
              <div
                key={item.id}
                className={'editBlock ' + (i === sel ? 'focused' : '')}
                onClick={() => {
                  S(i);
                  A('属性');
                }}
              >
                {node}
              </div>
            )
      }
    />
  );
  return (
    <div className={'editor ' + (preview ? 'previewing' : '')}>
      <div className="editTop between">
        <div className="row">
          <Link
            className="icon"
            href="/dashboard/website"
            onClick={(e) => {
              if (
                JSON.stringify(doc) !== JSON.stringify(site.draft) &&
                !confirm('尚未保存，确定离开？')
              )
                e.preventDefault();
            }}
          >
            <ChevronLeft />
          </Link>
          <b>{doc.name || '未命名'}</b>
        </div>
        <div className="row">
          {!preview && (
            <>
              <button
                aria-label="撤销"
                className="icon"
                disabled={!past.length}
                onClick={() => history(true)}
              >
                <Undo2 />
              </button>
              <button
                aria-label="重做"
                className="icon"
                disabled={!future.length}
                onClick={() => history(false)}
              >
                <Redo2 />
              </button>
            </>
          )}
          <button
            aria-label="桌面画布"
            className={'icon ' + (!mobile ? 'picked' : '')}
            onClick={() => M(false)}
          >
            <Monitor />
          </button>
          <button
            aria-label="手机画布"
            className={'icon ' + (mobile ? 'picked' : '')}
            onClick={() => M(true)}
          >
            <Smartphone />
          </button>
        </div>
        <div className="row">
          <button className="btn" onClick={() => V(!preview)}>
            <Eye size={16} />
            {preview ? '退出预览' : '预览'}
          </button>
          {!preview && (
            <>
              <button className="btn" onClick={() => save()}>
                保存草稿
              </button>
              <button className="btn primary" onClick={() => save(true)}>
                发布站点
              </button>
            </>
          )}
        </div>
      </div>
      {!preview && (
        <div className="tabs mobile">
          {['组件', '画布', '属性'].map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => A(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {status && (
        <div className="editStatus" role="status">
          {status}
        </div>
      )}
      <div className="editLayout" data-tab={tab}>
        {!preview && (
          <aside className="stack">
            <h3>页面管理</h3>
            <select
              aria-label="切换页面"
              value={page}
              onChange={(e) => {
                G(+e.target.value);
                S(0);
              }}
            >
              {doc.pages.map((p, i) => (
                <option key={i} value={i}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              className="btn"
              onClick={() => {
                change({
                  ...doc,
                  pages: [
                    ...doc.pages,
                    {
                      name: '页面 ' + (doc.pages.length + 1),
                      blocks: [block('text')],
                    },
                  ],
                });
                G(doc.pages.length);
                S(0);
              }}
            >
              <Plus size={15} />
              添加页面
            </button>
            <h3>添加组件</h3>
            <div className="components">
              {blocks.map(([type, label, Icon]) => (
                <button key={type} onClick={() => add(type)}>
                  <Icon size={20} />
                  {label}
                </button>
              ))}
            </div>
            <h3>图层顺序</h3>
            <div>
              {list.map((item, i) => (
                <button
                  draggable
                  key={item.id}
                  className={'layer ' + (i === sel ? 'picked' : '')}
                  onDragStart={() => (drag.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (drag.current !== null) reorder(drag.current, i);
                    drag.current = null;
                  }}
                  onClick={() => {
                    S(i);
                    A('属性');
                  }}
                >
                  <GripVertical size={15} />
                  {titleOf(item)}
                </button>
              ))}
            </div>
          </aside>
        )}
        <main>
          <div className={mobile ? 'narrow' : ''}>{canvas}</div>
        </main>
        {!preview && (
          <aside className="stack">
            <h3>站点样式</h3>
            <label>
              品牌名称
              <input
                maxLength={32}
                value={doc.name}
                onChange={(e) => change({ ...doc, name: e.target.value })}
              />
            </label>
            <Palette value={doc.color} change={(color) => change({ ...doc, color })} />
            <label>
              页面名称
              <input
                maxLength={20}
                value={doc.pages[page].name}
                onChange={(e) =>
                  change({
                    ...doc,
                    pages: doc.pages.map((p, i) =>
                      i === page ? { ...p, name: e.target.value } : p,
                    ),
                  })
                }
              />
            </label>
            {page > 0 && (
              <button
                className="link"
                onClick={() => {
                  change({
                    ...doc,
                    pages: doc.pages.filter((_, i) => i !== page),
                  });
                  G(0);
                  S(0);
                }}
              >
                删除当前页
              </button>
            )}
            {b && (
              <>
                <h3>{titleOf(b)}属性</h3>
                <div className="row">
                  {[ArrowUp, ArrowDown, Copy, Trash2].map((Icon, i) => (
                    <button
                      key={i}
                      className="icon"
                      title={['上移', '下移', '复制', '删除'][i]}
                      onClick={() => {
                        if (i < 2) reorder(sel, sel + (i === 0 ? -1 : 1));
                        if (i === 2) {
                          const a = [...list];
                          a.splice(sel + 1, 0, reid(b));
                          update(a);
                          S(sel + 1);
                        }
                        if (i === 3) {
                          update(removeNode(list, b.id!).tree);
                          S(Math.max(0, sel - 1));
                        }
                      }}
                    >
                      <Icon />
                    </button>
                  ))}
                </div>
                {b.type === 'hero' && (
                  <>
                    {input('title', '主标题')}
                    {input('subtitle', '副标题', true)}
                  </>
                )}
                {b.type === 'text' && input('text', '文本内容', true)}
                {['text', 'hero'].includes(b.type) && (
                  <label>
                    对齐方式
                    <select
                      value={String(b.props[b.type === 'text' ? 'align' : 'layout'])}
                      onChange={(e) =>
                        patch(b.type === 'text' ? 'align' : 'layout', e.target.value)
                      }
                    >
                      <option value="left">左对齐</option>
                      <option value={b.type === 'text' ? 'center' : 'centered'}>居中</option>
                    </select>
                  </label>
                )}
                {['image', 'hero'].includes(b.type) && (
                  <Picker
                    value={String(b.props[b.type === 'image' ? 'fileId' : 'imageFileId'])}
                    onChange={(v) => patch(b.type === 'image' ? 'fileId' : 'imageFileId', v)}
                  />
                )}
                {b.type === 'image' && input('alt', '替代文字')}
                {(b.type === 'button' || (b.type === 'hero' && doc.style !== '链接树')) && (
                  <>
                    {input('label', '按钮文案')}
                    {input('href', '链接（/ 跳转至商品）')}
                  </>
                )}
                {b.type === 'product_card' && (
                  <>
                    <label>
                      绑定商品
                      <select
                        value={String(b.props.productId)}
                        onChange={(e) => patch('productId', e.target.value)}
                      >
                        <option value="">请选择</option>
                        {data.products
                          .filter((p) => p.active)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      布局
                      <select
                        value={String(b.props.layout)}
                        onChange={(e) => patch('layout', e.target.value)}
                      >
                        <option value="card">紧凑</option>
                        <option value="wide">大图</option>
                      </select>
                    </label>
                    <small>售价和上架状态跟随商品中心。</small>
                  </>
                )}
              </>
            )}
          </aside>
        )}
      </div>
      {release && (
        <Modal title="品牌站点已发布" close={() => P(false)}>
          <div className="stack">
            <p>当前服务内可通过链接访问。要加入发现页，请在建站中心为新版本申请审核。</p>
            <Link className="btn primary" href={'/site/' + site.id}>
              查看站点 <ExternalLink size={16} />
            </Link>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Storefront({ id, example }: { id: string; example: boolean }) {
  const { data, act } = useStore(),
    router = useRouter();
  const [view, V] = useState<{ doc: Draft; products: Product[] }>(),
    [failed, F] = useState(false),
    [item, I] = useState<Product>(),
    [confirm, C] = useState(false),
    [busy, B] = useState(false),
    [message, M] = useState(''),
    [sent, S] = useState(false);
  const source = useSearchParams().get('via') || '';
  const via = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(source) ? source : undefined;
  const login = '/login?next=' + encodeURIComponent('/site/' + id + (via ? '?via=' + via : ''));
  const requestId = useRef(''),
    visited = useRef(false);
  useEffect(() => {
    if (example) return;
    api<{ doc: Draft; products: Product[] }>('site/' + encodeURIComponent(id))
      .then((v) => {
        V(v);
        if (visited.current) return;
        visited.current = true;
        void api('visit', { site: id, job: via }).catch(() => {});
      })
      .catch(() => F(true));
  }, [example, id, via]);
  const c = creators[+id];
  if (failed || (example && !c))
    return (
      <>
        <Header />
        <Empty text="当前站点未发布或不可用" href="/discover" action="返回发现页" />
      </>
    );
  if (!example && !view) return <div className="empty">正在加载品牌站点…</div>;
  const products = example ? [productAt(+id)] : view!.products;
  const doc = example ? design(c[0], c[4], fileId(c[3]), products[0].id) : view!.doc;
  return (
    <div className="storePage">
      <div className="between">
        <Link href="/discover">
          <ChevronLeft size={16} />
          发现创作者
        </Link>
        <span>
          {example ? '作品示例 · 仅供浏览' : data.sandbox ? '沙箱结账 · 不扣款' : '未启用支付'}
        </span>
        <Link
          href={
            data.role
              ? data.role === 'merchant'
                ? '/dashboard'
                : data.role === 'admin'
                  ? '/platform'
                  : '/orders'
              : login
          }
        >
          {data.role ? (data.role === 'buyer' ? '我的订单' : '返回工作区') : '登录'}
        </Link>
      </div>
      <Canvas
        doc={doc}
        products={products}
        buy={(p) => {
          requestId.current = newId();
          I(p);
        }}
      />
      {!example && data.role === 'buyer' && (
        <div className="panel stack">
          <h3>联系商户</h3>
          <textarea
            placeholder="询问商品或服务"
            value={message}
            onChange={(e) => M(e.target.value)}
          />
          <button
            className="btn"
            disabled={!message.trim()}
            onClick={async () => {
              if (await act('message', { site: id, body: message })) {
                S(true);
                M('');
              }
            }}
          >
            发送站内留言
          </button>
          {sent && (
            <Link href="/orders" className="link">
              已发送，前往买家中心查看回复
            </Link>
          )}
        </div>
      )}
      {item && (
        <Modal
          title={confirm ? '确认测试订单' : '商品详情'}
          close={() => {
            I(undefined);
            C(false);
          }}
        >
          <div className="stack">
            <Art id={item.pic} cls="detailArt" />
            <h2>{item.name}</h2>
            <p>{item.desc}</p>
            <div className="between">
              <span>
                {item.kind} · {doc.name}
              </span>
              <b>{price(item)}</b>
            </div>
            {example ? (
              <p>示例作品不参与交易。请从发现页选择商户发布的品牌站点。</p>
            ) : data.role !== 'buyer' ? (
              <Link className="btn primary" href={login}>
                登录买家账号
              </Link>
            ) : !data.sandbox ? (
              <p>尚未启用支付</p>
            ) : (
              <>
                {confirm && (
                  <div className="hint">
                    买家 {data.name} · 沙箱支付不会产生实际扣款。
                    {item.kind === '数字下载'
                      ? '根据商品配置自动或人工交付。'
                      : '等待商户提供服务。'}
                  </div>
                )}
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm) {
                      C(true);
                      return;
                    }
                    B(true);
                    const ok = await act('checkout', {
                      shop: id,
                      product: item.id,
                      minor: item.minor,
                      currency: item.currency,
                      requestId: requestId.current,
                      via,
                    });
                    B(false);
                    if (ok) {
                      I(undefined);
                      router.push('/orders');
                    }
                  }}
                >
                  {confirm ? '提交测试订单' : '前往结账'}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
