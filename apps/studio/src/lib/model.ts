import { buildBlock } from './w3';
import type { BlockNode } from './w3';
import { errorsOnly, validateBlocks } from './w3';
import { minorToDecimalString } from './money';
export const creators = [
  ['Mia Chen', '3D 设计', '流光 · 材质与模型包', 1, '3D 艺术家，探索材质、光线与想象的边界。'],
  ['野川 Yuki', '摄影', '夏日山野 · 旅行摄影预设', 3, '用胶片质感记录路途与山野。'],
  ['Leo Beats', '音乐', '日落时分 · Soul 采样包', 2, '独立制作人，分享节拍和原创采样。'],
  ['一隅绘画室', '插画', '海边漫游 · 插画课程', 4, '把旅行时的色彩画进日常。'],
  ['Noah Studio', '摄影', '旷野系列 · 摄影预设', 0, '行走于山海之间，分享镜头背后的故事。'],
  ['Studio Lin', '建筑', '建筑构图 · 一对一咨询', 5, '研究空间中的光与秩序。'],
  ['Iris Wong', '摄影', '人像摄影 · 线上指导', 6, '用自然光拍摄真实的人物。'],
  ['花间 Hana', '设计', '花艺海报 · 设计模板', 7, '自然色彩与生活美学。'],
] as const;
export const fileId = (n: number) => String(n + 1).padStart(26, '0');
export const newId = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(26)),
    (n) => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[n % 32],
  ).join('');
export type Product = {
  revision?: number;
  blocked?: boolean;
  download?: string;
  id: string;
  name: string;
  pic: string;
  kind: string;
  minor: number;
  currency: string;
  desc: string;
  active: boolean;
  cta: string;
};
export function productAt(i: number): Product {
  const [, , name, n, desc] = creators[i];
  return {
    id: fileId(i + 20),
    name,
    pic: fileId(n),
    kind: [5, 6].includes(i) ? '预约服务' : i === 3 ? '在线课程' : '数字下载',
    minor: [3900, 2900, 1900, 5900, 4900, 9500, 8000, 1800][i],
    currency: 'USD',
    desc,
    active: true,
    cta: '立即购买',
  };
}
export const price = (p: Product) => p.currency + ' ' + minorToDecimalString(p.minor, p.currency);
export type Page = { name: string; blocks: BlockNode[] };
export type Draft = {
  name: string;
  color: string;
  pages: Page[];
  style: string;
};
export type Site = {
  revision?: number;
  blocked?: boolean;
  id: string;
  listing?: '待审核' | '已入选' | '未申请';
  draft: Draft;
  versions: { at: string; content: Draft }[];
  live: boolean;
};
export function block(type: string, props: Record<string, unknown> = {}) {
  const b = buildBlock(type)!;
  return { ...b, props: { ...b.props, ...props } };
}
export function design(
  name: string,
  brief: string,
  pic: string,
  product: string,
  mode = '专业建站',
  color = '#275bfa',
): Draft {
  const link = mode === '链接树';
  const intro = brief || '欢迎来到我的创作空间';
  const blocks = [
    block('hero', {
      title: name,
      subtitle: intro,
      imageFileId: pic,
      label: '探索作品',
      href: '/',
      layout: link ? 'centered' : 'left',
    }),
  ];
  if (link) blocks.push(block('button', { label: '查看精选商品', href: '/' }));
  if (product) blocks.push(block('product_card', { productId: product }));
  if (!link) blocks.push(block('text', { text: intro, align: 'center' }));
  const pages = [{ name: '首页', blocks }];
  if (mode === 'AI 建站')
    pages.push(
      {
        name: '作品集',
        blocks: [
          block('image', { fileId: pic, alt: name }),
          block('text', { text: brief }),
          ...(product ? [block('product_card', { productId: product })] : []),
        ],
      },
      {
        name: '关于我',
        blocks: [block('text', { text: name + ' · ' + intro })],
      },
    );
  return { name, color, pages, style: mode };
}
export function problems(d: Draft, products: Product[]) {
  if (!d.name.trim()) return '请填写站点名称';
  for (const page of d.pages) {
    if (!page.blocks.length || !page.name.trim()) return '请完善页面名称和内容';
    const error = errorsOnly(validateBlocks(page.blocks))[0];
    if (error) return page.name + ' · ' + error.message;
    for (const b of page.blocks) {
      if (
        b.type === 'product_card' &&
        !products.some((p) => p.id === b.props.productId && p.active)
      )
        return '请为商品卡选择已上架商品';
      if (
        ['hero', 'button'].includes(b.type) &&
        !(b.props.href === '/' || /^https:\/\/[^\s]+$/i.test(String(b.props.href)))
      )
        return '链接请使用 https:// 开头的网址或 / 跳至商品';
    }
  }
  return '';
}
export const channels = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'X'];
export type Account = { id: string; channel: string; name: string };
export type Asset = {
  private?: boolean;
  id: string;
  name: string;
  video: boolean;
};
export type Variant = { caption: string; ratio: string; language: string };
export type Post = {
  revision?: number;
  jobs?: {
    id: string;
    account: string;
    state: string;
    detail: string;
    attempt: number;
  }[];
  source?: string;
  id: string;
  title: string;
  asset: string;
  product: string;
  accounts: Account[];
  variants: Record<string, Variant>;
  when: string;
  status: string;
};
export type Order = {
  via?: string;
  delivery?: string;
  downloadable?: boolean;
  customer?: string;
  id: string;
  item: Product;
  status: string;
  buyer: string;
  at: string;
  shop: string;
  reason?: string;
};
export type Task = {
  language?: string;
  id: string;
  title: string;
  prompt: string;
  asset: string;
  steps: string[];
  status: string;
  outputs: string[];
};
export const steps = ['站点规划', '脚本创作', '视频生成', '翻译字幕', '配音合成'];
export const providers = [
  ['OpenAI', 'DeepSeek'],
  ['DeepSeek', 'OpenAI'],
  ['MiniMax', 'Seedance'],
  ['DeepSeek', 'OpenAI'],
  ['ElevenLabs', 'Azure Speech'],
];
export function empty() {
  return {
    assets: [] as Asset[],
    user: '',
    likes: [] as number[],
    posts: [] as Post[],
    tasks: [] as Task[],
    models: providers.map((p) => p[0]),
    campaigns: [] as string[],
    identity: '未提交',
    contract: false,
    paymentMode: 0,
    name: '',
    sites: [] as Site[],
    products: [] as Product[],
    orders: [] as Order[],
    accounts: [] as Account[],
    reviews: [] as string[],
    role: '',
    sandbox: false,
    aiReady: [] as string[],
    catalog: [] as { id: string; content: Draft }[],
    merchants: [] as { name: string; identity: string; id: string }[],
    entries: [] as {
      reference?: string;
      purchase: string;
      currency: string;
      minor: string;
      kind: string;
    }[],
    messages: [] as {
      id: string;
      author: string;
      site: string;
      customer: string;
      mine: boolean;
      body: string;
      created: string;
    }[],
    events: [] as { target: string; action: string; created: string }[],
    visits: [] as { date: string; site: string; job: string; count: number }[],
  };
}
export type Data = ReturnType<typeof empty>;
