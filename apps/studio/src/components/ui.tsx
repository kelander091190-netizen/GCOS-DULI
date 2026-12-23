'use client';
import {
  useState,
  useEffect,
  useContext,
  createContext,
  useRef,
  ReactNode,
  SetStateAction,
} from 'react';
import Link from 'next/link';
import { X, ArrowRight, Check, Box } from 'lucide-react';
import { Data, empty, fileId, channels } from '@/lib/model';
import { usePathname } from 'next/navigation';
type Context = {
  data: Data;
  set: (change: SetStateAction<Data>) => Promise<boolean>;
  act: (cmd: string, body: unknown) => Promise<boolean>;
  refresh: () => Promise<void>;
  ready: boolean;
  notify: (s: string) => void;
};
const State = createContext<Context>(null!);
export const useStore = () => useContext(State);
export async function api<T>(path: string, body?: unknown, delivery = false): Promise<T> {
  const file = body instanceof File;
  const r = await fetch('/api/' + path, {
    cache: 'no-store',
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'x-gcos': 'studio',
      'Content-Type': file ? body.type : 'application/json',
      ...(file
        ? {
            'x-purpose': delivery ? 'delivery' : 'asset',
            'x-name': encodeURIComponent(body.name),
          }
        : {}),
    },
    body: file ? body : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw Error(data?.message || '服务暂时不可用 (' + r.status + ')');
  return data;
}
export function destination(role: string) {
  return role === 'merchant'
    ? '/dashboard'
    : role === 'admin'
      ? '/platform'
      : role === 'buyer'
        ? '/orders'
        : '/login';
}
export async function logout() {
  await api('auth/logout', {});
  location.assign('/');
}
export function Provider({ children }: { children: ReactNode }) {
  const [data, apply] = useState(empty),
    [message, notify] = useState(''),
    [ready, loaded] = useState(false),
    [error, warn] = useState('');
  const generation = useRef(0),
    path = usePathname();
  async function refresh() {
    const seq = ++generation.current;
    try {
      const res = await api<Partial<Data>>('state');
      if (seq === generation.current) {
        apply({ ...empty(), ...res });
        loaded(true);
        warn('');
      }
    } catch {
      warn('连接服务器失败');
    }
  }
  useEffect(() => {
    void refresh();
  }, [path]);
  useEffect(() => {
    const id = setTimeout(() => notify(''), 3600);
    return () => clearTimeout(id);
  }, [message]);
  async function act(name: string, body: unknown) {
    const seq = ++generation.current;
    try {
      const result = await api<Partial<Data>>('act/' + name, body);
      if (seq === generation.current) apply({ ...empty(), ...result });
      else await refresh();
      return true;
    } catch (e) {
      notify((e as Error).message);
      return false;
    }
  }
  async function set(change: SetStateAction<Data>) {
    const next = typeof change === 'function' ? change(data) : change;
    if (next.sites !== data.sites) {
      const site = next.sites.find((s) => !data.sites.includes(s));
      if (!site) return false;
      const old = data.sites.find((s) => s.id === site.id);
      const action =
        site.versions.length > (old?.versions.length || 0)
          ? 'publish'
          : old?.live && !site.live
            ? data.role === 'admin'
              ? 'block'
              : 'unpublish'
            : site.listing !== old?.listing
              ? site.listing === '待审核'
                ? 'submit'
                : site.listing === '已入选'
                  ? 'approve'
                  : 'withdraw'
              : 'draft';
      return act('site', { ...site, action });
    }
    if (next.products !== data.products)
      return act(
        'product',
        next.products.find((p) => !data.products.includes(p)),
      );
    if (next.orders !== data.orders)
      return act(
        'order',
        next.orders.find((o) => !data.orders.includes(o)),
      );
    if (next.identity !== data.identity) return act('identity', {});
    if (next.reviews !== data.reviews) {
      const i = next.reviews.findIndex((s, i) => s !== data.reviews[i]);
      return act('review', {
        id: data.merchants[i].id,
        status: next.reviews[i],
      });
    }
    if (next.posts !== data.posts && next.accounts === data.accounts) {
      const post = next.posts.find((p) => !data.posts.includes(p));
      if (post)
        return act('post', {
          ...post,
          when: post.when ? new Date(post.when).toISOString() : '',
        });
      return act(
        'delete-post',
        data.posts.find((p) => !next.posts.includes(p)),
      );
    }
    if (!data.role) {
      notify('请先登录');
      return false;
    }
    const { accounts, campaigns, models, contract, likes, name, tasks, paymentMode } = next;
    return act('profile', {
      accounts,
      campaigns,
      models,
      contract,
      likes,
      name,
      tasks,
      paymentMode,
    });
  }
  return (
    <State.Provider value={{ data, set, act, notify, ready, refresh }}>
      {children}
      {(message || error) && (
        <div role="status" className="toast">
          {message || error} {error && <button onClick={refresh}>重试</button>}
        </div>
      )}
    </State.Provider>
  );
}
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="GCOS 首页">
      <svg viewBox="0 0 40 40" width="37" height="37" fill="none">
        <path
          d="M35 13A16 16 0 1 0 36 23H21"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d="M13 24a8 8 0 0 1 13-9" stroke="currentColor" strokeWidth="4.5" />
      </svg>
      GCOS
    </Link>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function files(id: string, file?: File): Promise<File | undefined> {
  if (file) return api('upload/' + id, file).then(() => file);
  return fetch('/api/file/asset/' + encodeURIComponent(id)).then(async (r) => {
    if (!r.ok) return;
    const b = await r.blob();
    return new File([b], id, { type: b.type });
  });
}
export function Art({
  id,
  cls = '',
  label = '',
  play = false,
}: {
  id: string | number;
  cls?: string;
  label?: string;
  play?: boolean;
}) {
  const i = typeof id === 'number' ? id : Number(id) - 1;
  const atlas = Number.isInteger(i) && i >= 0 && i < 8;
  const [media, show] = useState<{ url: string; video: boolean }>();
  useEffect(() => {
    if (atlas) return;
    let url = '',
      off = false;
    show(undefined);
    files(String(id))
      .then((f) => {
        if (f && !off) {
          url = URL.createObjectURL(f);
          show({ url, video: f.type.startsWith('video') });
        }
      })
      .catch(() => {});
    return () => {
      off = true;
      URL.revokeObjectURL(url);
    };
  }, [id, atlas]);
  return (
    <span role="img" aria-label={label} className={'art ' + cls}>
      {atlas ? (
        <img
          src={i >= 4 ? '/folio2.png' : '/folio.png'}
          style={{
            left: i % 2 ? '-101%' : '-1%',
            top: i % 4 >= 2 ? '-101%' : '-1%',
          }}
          alt=""
          draggable={false}
        />
      ) : media?.video ? (
        <video src={media.url} controls={play} muted playsInline />
      ) : media ? (
        <img src={media.url} className="single" alt={label} />
      ) : (
        <Box />
      )}
    </span>
  );
}
export function Picker({
  value,
  onChange,
  video = false,
}: {
  value: string;
  onChange: (id: string) => void;
  video?: boolean;
}) {
  const { data } = useStore();
  return (
    <div className="picker">
      {[
        ...data.assets.filter((a) => !a.private && (video || !a.video)),
        ...Array.from({ length: 8 }, (_, i) => ({
          id: fileId(i),
          name: '示例素材 ' + (i + 1),
        })),
      ].map((a) => (
        <button
          type="button"
          className={value === a.id ? 'chosen' : ''}
          key={a.id}
          aria-label={a.name}
          onClick={() => onChange(a.id)}
        >
          <Art id={a.id} />
          {value === a.id && <Check size={16} />}
        </button>
      ))}
    </div>
  );
}
export function Social({ name }: { name: string }) {
  const i = channels.indexOf(name);
  return (
    <span className={'social s' + i} aria-label={name}>
      {i === 0 ? (
        <svg viewBox="0 0 24 24" width="76%" fill="none" stroke="white" strokeWidth="2">
          <rect x="2" y="2" width="20" height="20" rx="6" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="18" cy="6" r=".55" />
        </svg>
      ) : i === 1 ? (
        'f'
      ) : i === 2 ? (
        <svg viewBox="0 0 24 24" width="79%" fill="white">
          <path d="M13 2h4a5 5 0 0 0 5 5v4a10 10 0 0 1-5-1.4V16a7 7 0 1 1-8-7v4a3 3 0 1 0 4 3Z" />
        </svg>
      ) : i === 3 ? (
        '▶'
      ) : (
        '𝕏'
      )}
    </span>
  );
}
export function Empty({ text, href, action }: { text: string; href?: string; action?: string }) {
  return (
    <div className="empty">
      <Box />
      <p>{text}</p>
      {href && (
        <Link href={href} className="link">
          {action}
          <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
export function saveFile(data: unknown, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  a.download = name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
