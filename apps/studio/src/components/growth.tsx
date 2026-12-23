'use client';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  CalendarDays,
  Trash2,
  ArrowRight,
  Clapperboard,
  Globe2,
  Languages,
  Mic2,
  FilePen,
  Upload,
  Eye,
  ChevronRight,
  ChevronLeft,
  Link2,
  Sparkles,
} from 'lucide-react';
import { Art, useStore, Social, Modal, Empty, Picker, saveFile, files, api } from './ui';
import {
  steps,
  providers,
  channels,
  Task,
  Account,
  Post,
  Variant,
  Asset,
  fileId,
  newId,
} from '@/lib/model';

import { buildDailyTrend } from '@/lib/media-analytics.logic';
import { minorToDecimalString } from '@/lib/money';
import { Metric, Conversations } from './workspace';

const media = '/dashboard/media';
export function Assets() {
  const { data, refresh, notify } = useStore(),
    ref = useRef<HTMLInputElement>(null);
  const [query, Q] = useState(''),
    [preview, P] = useState<Asset>(),
    [busy, B] = useState(false);
  async function upload(file: File) {
    if (
      !['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(file.type) ||
      file.size > 20 * 1024 ** 2
    ) {
      notify('请选择 20 MB 以内的 JPG、PNG、WebP、MP4 或 WebM');
      return;
    }
    const id = newId();
    B(true);
    try {
      await files(id, file);
      await refresh();
      notify('素材已上传');
    } catch (e) {
      notify((e as Error).message);
    } finally {
      B(false);
    }
  }
  const list = [
    ...data.assets.filter((a) => !a.private),
    ...[
      '旷野旅人',
      '流光材质',
      '落日节奏',
      '山野夏日',
      '海边漫游',
      '空间构成',
      '时尚人像',
      '花间物语',
    ].map((name, i) => ({ id: fileId(i), name, video: false })),
  ].filter((a) => a.name.includes(query));
  return (
    <div className="stack">
      <div className="between">
        <h1>素材库</h1>
        <button className="btn primary" disabled={busy} onClick={() => ref.current?.click()}>
          <Upload size={16} />
          上传素材
        </button>
        <input
          hidden
          type="file"
          ref={ref}
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = '';
          }}
        />
      </div>
      <p>
        选择自制图片或三分钟以内的成片，原文件保存在服务器。用于已发布页面的图片会公开。单个文件上限
        20 MB。
      </p>
      <input
        className="query"
        value={query}
        onChange={(e) => Q(e.target.value)}
        placeholder="搜索素材名称"
      />
      <div className="grid3">
        {list.map((a) => (
          <div key={a.id} className="panel stack">
            <button onClick={() => P(a)}>
              <Art cls="detailArt" id={a.id} />
            </button>
            <b>{a.name}</b>
            <div className="between">
              <small>{a.video ? '视频' : '图片'}</small>
              <button className="link" onClick={() => P(a)}>
                预览
              </button>
              <Link className="link" href={media + '/new?asset=' + a.id}>
                发起分发 <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        ))}
      </div>
      {preview && (
        <Modal title={preview.name} close={() => P(undefined)}>
          <Art play cls="detailArt" id={preview.id} />
        </Modal>
      )}
    </div>
  );
}

const flowIcons = [Globe2, FilePen, Clapperboard, Languages, Mic2];
export function AI() {
  const { data, set } = useStore(),
    [task, T] = useState<Task>(),
    [generating, J] = useState(false),
    [mode, M] = useState('创作短片'),
    [title, H] = useState(''),
    [prompt, P] = useState(''),
    [asset, A] = useState(fileId(0)),
    [lang, L] = useState('英语'),
    [voice, V] = useState('自然讲述'),
    [err, E] = useState('');
  const [enabled, F] = useState([1, 2, 3, 4]);
  const site = mode === '品牌建站',
    ids = site ? [0] : enabled;

  async function create() {
    if (!title.trim() || !prompt.trim()) {
      E('请输入主题和创作要求');
      return;
    }
    const result = [
      title + ' · ' + prompt,
      '开场｜' + title + '\n主体｜' + prompt + '\n结尾｜欢迎来我的品牌站探索更多作品。',
      '镜头 1 · 素材特写 → 镜头 2 · ' + title + ' → 镜头 3 · 作品展示',
      '目标语言：' + lang + '。待翻译原稿：' + prompt,
      '音色：' + voice + '，语言：' + lang + '。请确认录音及使用授权。',
    ];
    const t: Task = {
      id: newId(),
      title,
      prompt,
      language: lang,
      asset,
      steps: ids.map((i) => steps[i] + ' · ' + data.models[i]),
      outputs: ids.map((i) => result[i]),
      status: '待确认',
    };
    if (!(await set({ ...data, tasks: [t, ...data.tasks] }))) return;
    T(t);
    E('');
  }
  async function commit(t: Task) {
    if (
      await set({
        ...data,
        tasks: data.tasks.map((a) => (a.id === t.id ? t : a)),
      })
    )
      T(t);
  }
  async function generate(t: Task, i: number) {
    const [job, model] = t.steps[i].split(' · ');
    if (!confirm('向 ' + model + ' 发送本步骤文本？服务商可能计费。')) return;
    J(true);
    try {
      const r = await api<{ text: string }>('generate', {
        provider: model.toUpperCase(),
        job,
        title: t.title,
        prompt: job === '翻译字幕' ? t.outputs[0] : t.prompt,
        language: t.language || lang,
      });
      T({
        ...t,
        outputs: t.outputs.map((v, k) => (k === i ? r.text : v)),
        status: '待确认',
      });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      J(false);
    }
  }
  return (
    <div className="stack">
      <div className="titleRow">
        <h1>AI 创作中心</h1>
        <p>编排创作步骤，指定每一步的模型，并检查交接内容。</p>
      </div>
      <div className="hint">
        {data.aiReady.length
          ? '已配置 ' + data.aiReady.join('、') + '。请在交接单中逐步确认模型调用。'
          : '模型未启用。当前使用可编辑的规则模板。'}{' '}
        视频生成和配音仅编排计划，不进行合成。
      </div>
      <div className="split">
        <div className="panel stack">
          <div className="tabs">
            {['创作短片', '品牌建站'].map((s) => (
              <button
                className={s === mode ? 'active' : ''}
                onClick={() => {
                  M(s);
                  if (s === '品牌建站' && data.assets.some((a) => a.id === asset && a.video))
                    A(fileId(0));
                }}
                key={s}
              >
                {s}
              </button>
            ))}
          </div>
          <label>
            {site ? '品牌名称' : '作品主题'}
            <input
              value={title}
              maxLength={32}
              placeholder={site ? '输入品牌名称' : '例如 冰岛摄影日记'}
              onChange={(e) => H(e.target.value)}
            />
          </label>
          <label>
            创作要求
            <textarea
              value={prompt}
              maxLength={320}
              placeholder="描述目标受众、内容和风格"
              onChange={(e) => P(e.target.value)}
            />
          </label>
          <label>选择参考素材</label>
          <Picker value={asset} onChange={A} video={!site} />
          {!site && (
            <div className="split">
              <label>
                目标语言
                <select value={lang} onChange={(e) => L(e.target.value)}>
                  {['英语', '简体中文', '日语', '西班牙语', '法语'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                配音风格
                <select value={voice} onChange={(e) => V(e.target.value)}>
                  <option>自然讲述</option>
                  <option>活力旁白</option>
                  <option>沉稳解说</option>
                </select>
              </label>
            </div>
          )}
        </div>
        <div className="panel stack">
          <h3>服务商协作流程</h3>
          {steps.map((s, i) => {
            const Icon = flowIcons[i];
            return (
              (site ? i === 0 : i > 0) && (
                <div className="between flow" key={i}>
                  <label className="row">
                    {i > 1 && (
                      <input
                        type="checkbox"
                        checked={ids.includes(i)}
                        onChange={(e) =>
                          F(
                            e.target.checked
                              ? [...enabled, i].sort()
                              : enabled.filter((v) => v !== i),
                          )
                        }
                      />
                    )}
                    <Icon size={19} />
                    {s}
                  </label>
                  <select
                    aria-label={s + '模型'}
                    disabled={!ids.includes(i)}
                    value={data.models[i]}
                    onChange={(e) =>
                      set({
                        ...data,
                        models: data.models.map((m, j) => (j === i ? e.target.value : m)),
                      })
                    }
                  >
                    {providers[i].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              )
            );
          })}
          <small>流程配置自动保存在工作区。可关闭不需要的步骤。</small>
          {err && <p role="alert">{err}</p>}
          <button className="btn primary" onClick={create}>
            <Sparkles size={17} />
            创建任务
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>任务记录</h3>
        {!data.tasks.length && <Empty text="填写创作要求，生成第一份任务" />}
        {data.tasks.map((t) => (
          <button className="between full cardRow" key={t.id} onClick={() => T(t)}>
            <span className="row">
              <Art id={t.asset} />
              {t.title}
            </span>
            <small>
              {t.status} <ChevronRight size={15} />
            </small>
          </button>
        ))}
      </div>
      {task && (
        <Modal title={task.title} close={() => T(undefined)}>
          <div className="stack">
            <p>任务交接单 · 可修改各步骤的计划。分发将使用原素材和第一步文案。</p>
            {task.steps.map((s, i) => (
              <label key={s}>
                {i + 1}. {s}
                {data.aiReady.includes(s.split(' · ')[1]?.toUpperCase()) && (
                  <button disabled={generating} className="link" onClick={() => generate(task, i)}>
                    调用模型
                  </button>
                )}
                <textarea
                  value={task.outputs[i]}
                  onChange={(e) =>
                    T({
                      ...task,
                      status: '待确认',
                      outputs: task.outputs.map((v, j) => (j === i ? e.target.value : v)),
                    })
                  }
                />
              </label>
            ))}
            <button className="btn" onClick={() => saveFile(task, 'workflow')}>
              导出交接单
            </button>
            {task.status === '待确认' ? (
              <button
                className="btn primary"
                disabled={task.outputs.some((v) => !v.trim())}
                onClick={() => commit({ ...task, status: '已确认' })}
              >
                确认并保存
              </button>
            ) : task.steps[0].startsWith('站点') ? (
              <Link className="btn primary" href={'/dashboard/website/new?task=' + task.id}>
                交给建站器
              </Link>
            ) : (
              <Link className="btn primary" href={media + '/new?task=' + task.id}>
                进入分发编辑器
              </Link>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Accounts() {
  const { data, set } = useStore(),
    [name, N] = useState(''),
    [channel, C] = useState(channels[0]);
  return (
    <div className="stack">
      <h1>社媒账号</h1>
      <p>测试账号用于排期、转码和沙箱分发，不会请求登录或获取授权。</p>
      <form
        className="panel row wrapRow"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          set({
            ...data,
            accounts: [...data.accounts, { name: name.trim(), channel, id: newId() }],
          });
          N('');
        }}
      >
        <select
          className="query"
          aria-label="社媒平台"
          value={channel}
          onChange={(e) => C(e.target.value)}
        >
          {channels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          className="query"
          required
          value={name}
          maxLength={32}
          onChange={(e) => N(e.target.value)}
          placeholder="输入测试账号昵称"
        />
        <button
          className="btn primary"
          disabled={data.accounts.some((a) => a.channel === channel && a.name === name.trim())}
        >
          添加测试账号
        </button>
      </form>
      <div className="panel">
        {data.accounts.map((a) => (
          <div className="between cardRow" key={a.id}>
            <div className="row">
              <Social name={a.channel} />
              <div>
                <b>{a.name}</b>
                <p>{a.channel} · 未连接</p>
              </div>
            </div>
            <button
              className="link"
              onClick={() => {
                if (data.posts.some((p) => p.accounts.some((x) => x.id === a.id))) {
                  alert('请先在分发列表移除引用此账号的内容');
                  return;
                }
                if (confirm('移除账号？'))
                  set({
                    ...data,
                    accounts: data.accounts.filter((x) => x.id !== a.id),
                  });
              }}
            >
              移除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
function preset(a: Account, caption: string): Variant {
  return {
    caption,
    language: '简体中文',
    ratio:
      (
        {
          Instagram: '4:5',
          TikTok: '9:16',
          YouTube: '16:9',
          Facebook: '1:1',
        } as Record<string, string>
      )[a.channel] || '16:9',
  };
}
export function Composer({ post, task, asset }: { post?: Post; task?: Task; asset?: string }) {
  const { data, set, notify } = useStore(),
    router = useRouter();
  const [accounts, A] = useState(post?.accounts || data.accounts.slice(0, 3)),
    [focus, F] = useState(accounts[0]?.id || ''),
    [title, T] = useState(post?.title || task?.title || ''),
    [pic, I] = useState(post?.asset || task?.asset || asset || fileId(0)),
    [caption, C] = useState(post?.source || task?.outputs[0] || ''),
    [when, W] = useState(
      post?.when
        ? new Date(Date.parse(post.when) - new Date(post.when).getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : '',
    ),
    [product, P] = useState(post?.product || '');
  const [variants, V] = useState<Record<string, Variant>>(
    post?.variants || Object.fromEntries(accounts.map((a) => [a.id, preset(a, caption)])),
  );
  const current = accounts.find((a) => a.id === focus),
    v = variants[focus];
  function patch(p: Partial<Variant>) {
    V({ ...variants, [focus]: { ...v, ...p } });
  }
  function toggle(a: Account) {
    if (accounts.some((x) => x.id === a.id)) {
      const next = accounts.filter((x) => x.id !== a.id);
      A(next);
      if (a.id === focus) F(next[0]?.id || '');
    } else {
      A([...accounts, a]);
      F(a.id);
      if (!variants[a.id]) V({ ...variants, [a.id]: preset(a, caption) });
    }
  }
  async function save(schedule: boolean, now = false) {
    if (!title.trim() || !accounts.length) {
      notify('请输入作品名称并选择账号');
      return;
    }
    if (schedule && accounts.some((a) => !variants[a.id].caption.trim())) {
      notify('请为所有账号填写文案');
      return;
    }
    if (schedule && !now && (!when || new Date(when).getTime() <= Date.now())) {
      notify('请选择未来的本地时间');
      return;
    }
    if (product && !data.products.some((p) => p.id === product && p.active)) {
      notify('关联商品已下架，请重新选择');
      return;
    }
    const next: Post = {
      source: caption,
      id: post?.id || newId(),
      title,
      accounts,
      asset: pic,
      product,
      when: schedule ? (now ? new Date().toISOString() : when) : '',
      revision: post?.revision,
      variants: Object.fromEntries(accounts.map((a) => [a.id, variants[a.id]])),
      status: schedule ? '已排期' : '草稿',
    };
    if (
      !(await set({
        ...data,
        posts: [next, ...data.posts.filter((p) => p.id !== next.id)],
      }))
    )
      return;
    notify(schedule ? '已提交至测试队列' : '草稿已保存');
    router.push(media);
  }
  return (
    <div className="stack">
      <div className="between">
        <h1>{post ? '编辑分发' : '新建分发'}</h1>
        <Link className="link" href={media}>
          返回分发列表
        </Link>
      </div>
      <div className="split wide">
        <div className="stack">
          <div className="panel stack">
            <h3>01 母稿与素材</h3>
            <label>
              作品名称
              <input
                placeholder="仅用于内部识别"
                maxLength={80}
                value={title}
                onChange={(e) => T(e.target.value)}
              />
            </label>
            <div className="between">
              <label>选择图片或视频</label>
              <Link className="link" href="/dashboard/assets" target="_blank">
                素材库 ↗
              </Link>
            </div>
            <Picker value={pic} onChange={I} video />
            <label>
              母稿文案
              <textarea
                value={caption}
                placeholder="填写各渠道共用的文案"
                onChange={(e) => C(e.target.value)}
              />
            </label>
            <button
              className="btn"
              disabled={!caption.trim()}
              onClick={() => {
                if (
                  accounts.some((a) => variants[a.id].caption) &&
                  !confirm('覆盖当前已选渠道的文案？')
                )
                  return;
                V({
                  ...variants,
                  ...Object.fromEntries(
                    accounts.map((a) => [a.id, { ...variants[a.id], caption }]),
                  ),
                });
                notify('已同步到选中账号');
              }}
            >
              同步至所选账号
            </button>
            <label>
              关联商品
              <select value={product} onChange={(e) => P(e.target.value)}>
                <option value="">不关联</option>
                {data.products
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="panel stack">
            <h3>02 选择分发账号</h3>
            <div className="row wrapRow">
              {data.accounts.map((a) => (
                <button
                  key={a.id}
                  className={
                    'btn ' +
                    (accounts.includes(a) || accounts.some((x) => x.id === a.id) ? 'targeted' : '')
                  }
                  onClick={() => toggle(a)}
                >
                  <Social name={a.channel} />
                  {a.name}
                </button>
              ))}
            </div>
            {!data.accounts.length && (
              <Link className="link" href="/dashboard/channels">
                添加测试账号
              </Link>
            )}
            <label>
              排期时间
              <input type="datetime-local" value={when} onChange={(e) => W(e.target.value)} />
            </label>
            <small>
              {data.sandbox
                ? '按设备时区保存。服务器到时按画幅转码并生成测试回执，不会对外发帖。'
                : '沙箱未启用，仅支持保存草稿。'}
            </small>
          </div>
        </div>
        <div className="panel stack postPreview">
          <h3>03 逐账号编辑</h3>
          <div className="row wrapRow">
            {accounts.map((a) => (
              <button
                key={a.id}
                title={a.channel + ' ' + a.name}
                aria-label={'编辑 ' + a.channel + ' ' + a.name}
                className={'icon ' + (focus === a.id ? 'targeted' : '')}
                onClick={() => F(a.id)}
              >
                <Social name={a.channel} />
              </button>
            ))}
          </div>
          {current && v ? (
            <>
              <b>
                {current.channel} · {current.name}
              </b>
              <div
                style={{
                  aspectRatio: v.ratio.replace(':', '/'),
                  width: v.ratio === '9:16' ? 'min(160px,100%)' : 'min(265px,100%)',
                  margin: 'auto',
                }}
              >
                <Art play cls="frame" id={pic} />
              </div>
              <div className="split">
                <label>
                  画幅
                  <select value={v.ratio} onChange={(e) => patch({ ratio: e.target.value })}>
                    {['9:16', '4:5', '1:1', '16:9'].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  语言标记
                  <select value={v.language} onChange={(e) => patch({ language: e.target.value })}>
                    {['简体中文', '繁体中文', '英语', '日语', '西班牙语'].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                渠道文案
                <textarea
                  placeholder="仅修改当前账号"
                  value={v.caption}
                  onChange={(e) => patch({ caption: e.target.value })}
                />
              </label>
              <small>{v.caption.length} 字符 · 预览为中心裁切，提交后可下载转码成品</small>
            </>
          ) : (
            <Empty text="请选择至少一个账号" />
          )}
          <div className="row wrapRow">
            <button className="btn" onClick={() => save(false)}>
              保存草稿
            </button>
            <button disabled={!data.sandbox} className="btn primary" onClick={() => save(true)}>
              <CalendarDays size={16} />
              添加排期
            </button>
            <button disabled={!data.sandbox} className="btn" onClick={() => save(true, true)}>
              立即测试分发
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export function Distribution() {
  const { data, set, act, refresh } = useStore(),
    [filter, F] = useState('全部'),
    [view, V] = useState('列表'),
    [date, D] = useState(new Date()),
    [day, H] = useState(0);
  useEffect(() => {
    const due = data.posts
      .filter((p) => p.jobs?.some((j) => j.state === 'QUEUED' || j.state === 'RETRY_WAIT'))
      .map((p) => Date.parse(p.when));
    if (!data.sandbox || !due.length) return;
    const timer = setTimeout(
      refresh,
      Math.min(60000, Math.max(4500, Math.min(...due) - Date.now() + 2000)),
    );
    return () => clearTimeout(timer);
  }, [data.posts, data.sandbox]);
  const month = date.getMonth(),
    year = date.getFullYear();
  const onDay = (d: number) =>
    data.posts.filter(
      (p) => p.when && new Date(p.when).toDateString() === new Date(year, month, d).toDateString(),
    );
  const posts =
    view === '列表'
      ? data.posts.filter((p) => filter === '全部' || p.status === filter)
      : day
        ? onDay(day)
        : data.posts.filter(
            (p) =>
              p.when &&
              new Date(p.when).getMonth() === month &&
              new Date(p.when).getFullYear() === year,
          );
  return (
    <div className="stack">
      <div className="between wrapRow">
        <h1>自然流量分发</h1>
        <Link className="btn primary" href={media + '/new'}>
          <Plus size={17} />
          新建分发
        </Link>
      </div>
      <div className="grid3">
        <Metric name="测试账号" value={data.accounts.length} icon={Globe2} />
        <Metric name="内容草稿" value={data.posts.filter((p) => !p.when).length} icon={FilePen} />
        <Metric
          name="已排期"
          value={data.posts.filter((p) => p.status === '已排期').length}
          icon={CalendarDays}
        />
      </div>
      <div className="between">
        <div className="tabs">
          {['列表', '日历'].map((v) => (
            <button key={v} className={v === view ? 'active' : ''} onClick={() => V(v)}>
              {v}
            </button>
          ))}
        </div>
        <Link href="/dashboard/channels" className="link">
          管理账号 <ArrowRight size={15} />
        </Link>
      </div>
      {view === '日历' && (
        <div className="panel stack">
          <div className="between">
            <h3>
              {year} 年 {month + 1} 月
            </h3>
            <div className="row">
              {[-1, 1].map((i) => (
                <button
                  className="icon"
                  key={i}
                  onClick={() => {
                    D(new Date(year, month + i, 1));
                    H(0);
                  }}
                >
                  {i < 0 ? <ChevronLeft /> : <ChevronRight />}
                </button>
              ))}
            </div>
          </div>
          <div className="calendar">
            {Array.from('日一二三四五六').map((x) => (
              <small key={x}>{x}</small>
            ))}
            {Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => (
              <button
                style={{
                  gridColumn: i === 0 ? new Date(year, month, 1).getDay() + 1 : undefined,
                }}
                className={day === i + 1 ? 'picked' : ''}
                key={i}
                onClick={() => H(day === i + 1 ? 0 : i + 1)}
              >
                {i + 1}
                {onDay(i + 1).length > 0 && <b> · {onDay(i + 1).length}</b>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="panel stack">
        {view === '列表' && (
          <div className="tabs">
            {['全部', '草稿', '已排期', '测试完成', '需处理'].map((s) => (
              <button key={s} className={s === filter ? 'active' : ''} onClick={() => F(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {posts.map((p) => (
          <div className="cardRow between wrapRow" key={p.id}>
            <div className="row">
              <Art id={p.asset} />
              <div>
                <b>{p.title}</b>
                <p>
                  {p.when ? new Date(p.when).toLocaleString('zh-CN') + ' · ' + p.status : '草稿'}
                </p>
              </div>
            </div>
            <div className="stack">
              {p.jobs?.map((j) => (
                <div key={j.id} className="row wrapRow">
                  <Social name={p.accounts.find((a) => a.id === j.account)?.channel || ''} />
                  <small>
                    {
                      {
                        QUEUED: '等待执行',
                        RETRY_WAIT: '等待重试',
                        DEAD_LETTER: '重试已用尽',
                        SUCCEEDED: '沙箱成功',
                        FAILED: '处理失败',
                      }[j.state]
                    }{' '}
                    · {j.detail || '暂无回执'}
                  </small>
                  {j.state === 'SUCCEEDED' && (
                    <a className="link" href={'/api/file/job/' + j.id}>
                      下载成品
                    </a>
                  )}
                  {['FAILED', 'DEAD_LETTER'].includes(j.state) && (
                    <button className="link" onClick={() => act('retry', { id: j.id })}>
                      单独重试
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="row">
              {!p.jobs?.length && p.accounts.map((a) => <Social key={a.id} name={a.channel} />)}
            </div>
            <div className="row">
              <Link href={media + '/' + p.id} className="link">
                编辑
              </Link>
              <button
                className="link"
                onClick={() =>
                  saveFile(
                    {
                      ...p,
                      assetName: data.assets.find((a) => a.id === p.asset)?.name || '内置示例',
                    },
                    'distribution',
                  )
                }
              >
                导出 JSON
              </button>
              {p.status === '已排期' && (
                <button
                  onClick={() =>
                    set({
                      ...data,
                      posts: data.posts.map((x) =>
                        x === p ? { ...x, status: '草稿', when: '' } : x,
                      ),
                    })
                  }
                >
                  取消排期
                </button>
              )}
              <button
                aria-label="删除"
                className="icon"
                onClick={() => {
                  if (confirm('删除这份分发记录？'))
                    set({ ...data, posts: data.posts.filter((x) => x !== p) });
                }}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
        {!posts.length && (
          <Empty
            text="暂无内容。可以从素材库选择作品，或开始一份新母稿。"
            href={media + '/new'}
            action="创建分发内容"
          />
        )}
      </div>
    </div>
  );
}
export function Analytics() {
  const { data, refresh } = useStore();
  const [filters, F] = useState({ channel: '', account: '', title: '' });
  const [days, period] = useState(7);
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.now() - 86400000 * (days - i - 1)).toISOString().slice(0, 10),
  );
  const visits = data.visits.filter((v) => v.date >= dates[0]);
  const orders = data.orders.filter((o) => o.via && o.at.slice(0, 10) >= dates[0]);
  const all = data.posts.flatMap(
    (p) =>
      p.jobs?.map((j) => {
        const a = p.accounts.find((a) => a.id === j.account)!;
        const site = data.sites.find(
          (s) =>
            s.live &&
            !s.blocked &&
            s.versions[0].content.pages.some((page) =>
              page.blocks.some((b) => b.props.productId === p.product),
            ),
        );
        return {
          channel: a.channel,
          account: a.name,
          title: p.title,
          job: j.id,
          state: j.state,
          site: site?.id,
          orders: orders.filter((o) => o.via === j.id).length,
          count: visits.filter((v) => v.job === j.id).reduce((sum, v) => sum + v.count, 0),
        };
      }) || [],
  );
  const rows = all.filter((r) =>
    (Object.keys(filters) as (keyof typeof filters)[]).every(
      (k) => !filters[k] || r[k] === filters[k],
    ),
  );
  const jobs = new Set(rows.map((r) => r.job));
  const attributed = orders.filter((o) => o.via && jobs.has(o.via));
  const trend = buildDailyTrend(
    dates,
    visits
      .filter((v) => jobs.has(v.job))
      .map((v) => ({ day: v.date, visits: v.count, impressions: 0, clicks: 0 })),
    [],
    attributed.map((o) => ({ day: o.at.slice(0, 10), orders: 1, revenue_minor: 0 })),
  );
  const peak = Math.max(1, ...trend.flatMap((d) => [d.visits, d.orders]));
  const totals = Array.from(new Set(attributed.map((o) => o.item.currency))).map((currency) => {
    const sales = attributed.filter((o) => o.item.currency === currency && o.status !== '已退款');
    return (
      currency +
      ' ' +
      minorToDecimalString(
        sales.reduce((sum, o) => sum + o.item.minor, 0),
        currency,
      )
    );
  });
  return (
    <div className="stack">
      <div className="between">
        <h1>数据分析</h1>
        <button className="btn" onClick={refresh}>
          刷新统计
        </button>
      </div>
      <p>
        统计最近 {days} 个 UTC
        自然日的站内访问，重复打开会重复计数。渠道曝光和互动需要官方授权，当前没有这些数据。
      </p>
      <div className="grid3">
        {(['channel', 'account', 'title'] as const).map((k, i) => (
          <select
            key={k}
            aria-label={k}
            value={filters[k]}
            onChange={(e) => F({ ...filters, [k]: e.target.value })}
          >
            <option value="">全部{['平台', '账号', '作品'][i]}</option>
            {Array.from(new Set(all.map((r) => r[k]))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <div className="grid3">
        <Metric name="分发任务" value={rows.length} icon={Clapperboard} />
        <Metric
          name="沙箱成功"
          value={rows.filter((r) => r.state === 'SUCCEEDED').length}
          icon={Link2}
        />
        <Metric name="渠道链接到站" value={rows.reduce((s, r) => s + r.count, 0)} icon={Eye} />
      </div>
      <section className="panel stack">
        <div className="between wrapRow">
          <h3>追踪链接转化</h3>
          <div className="tabs">
            {[7, 14, 30].map((n) => (
              <button key={n} className={days === n ? 'active' : ''} onClick={() => period(n)}>
                {n} 天
              </button>
            ))}
          </div>
        </div>
        <div className="between wrapRow">
          <span>
            测试订单 <strong>{attributed.length}</strong> 笔
          </span>
          <span>
            扣除已退款订单后 <strong>{totals.join(' · ') || '暂无金额'}</strong>
          </span>
        </div>
        <div className="trafficLegend">
          <span>到站访问</span>
          <span>测试订单</span>
        </div>
        <div className="trafficPlot">
          {trend.map((d) => (
            <div key={d.day} title={d.day + ' · ' + d.visits + ' 次访问 · ' + d.orders + ' 笔订单'}>
              <i style={{ height: (100 * d.visits) / peak + '%' }} />
              <i style={{ height: (100 * d.orders) / peak + '%' }} />
            </div>
          ))}
        </div>
        <div className="between">
          <small>{dates[0]}</small>
          <small>{dates[days - 1]}</small>
        </div>
        <small>
          仅统计从追踪链接进入后下单的关联商品。订单按下单日统计，销售额按币种区分。沙箱记录不代表实际收入。
        </small>
      </section>
      <div className="panel">
        <div className="between">
          <h3>内容与追踪链接</h3>
          <button
            className="btn"
            onClick={() =>
              saveFile(
                {
                  days,
                  rows,
                  totals,
                  trend: trend.map(({ day, visits, orders }) => ({ day, visits, orders })),
                },
                'traffic',
              )
            }
          >
            导出统计
          </button>
        </div>
        {rows.map((r) => (
          <div className="between cardRow wrapRow" key={r.job}>
            <span className="row">
              <Social name={r.channel} />
              {r.title} · {r.account}
            </span>
            <small>
              {r.count} 次访问 · {r.orders} 笔订单
            </small>
            {r.state === 'SUCCEEDED' && r.site ? (
              <Link className="link" href={'/site/' + r.site + '?via=' + r.job}>
                追踪链接
              </Link>
            ) : (
              <small>需成功分发并关联已发布商品</small>
            )}
          </div>
        ))}
        {!rows.length && (
          <Empty text="还没有匹配的分发记录" href={media + '/new'} action="新建分发" />
        )}
      </div>
    </div>
  );
}
export function Inbox() {
  return (
    <div className="stack">
      <h1>互动收件箱</h1>
      <div className="hint">这里展示买家在品牌站点发送的留言。社交平台的评论和私信尚未授权。</div>
      <Conversations />
    </div>
  );
}
