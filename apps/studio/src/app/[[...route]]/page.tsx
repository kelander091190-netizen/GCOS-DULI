'use client';
import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Home, Header, Gallery, Footer, Access, Help } from '@/components/home';
import { Editor, SiteNew, Sites, Storefront } from '@/components/sites';
import { Overview, Shell, Products, Orders, Other } from '@/components/workspace';
import {
  AI,
  Assets,
  Accounts,
  Analytics,
  Composer,
  Distribution,
  Inbox,
} from '@/components/growth';
import { Empty, useStore, destination } from '@/components/ui';

function Route() {
  const path = usePathname(),
    [, area, slug = '', id] = path.split('/');
  const query = useSearchParams(),
    task = query.get('task') || '',
    asset = query.get('asset') || '';
  const { data, ready } = useStore();
  if (path === '/') return <Home />;
  if (area === 'discover')
    return (
      <>
        <Header />
        <Gallery full />
        <Footer />
      </>
    );
  if (area === 'help') return <Help />;
  if (!ready) return <div className="empty">正在连接工作区…</div>;
  if (area === 'login' || area === 'register') return <Access register={area === 'register'} />;
  const required =
    area === 'dashboard' || area === 'editor'
      ? 'merchant'
      : area === 'orders'
        ? 'buyer'
        : area === 'platform'
          ? 'admin'
          : '';
  if (required && !data.role) return <Access register={false} />;
  if (required && data.role !== required)
    return (
      <>
        <Header />
        <Empty
          text="当前账号无权访问此工作区"
          href={destination(data.role)}
          action="进入我的工作区"
        />
        <Access register={false} embedded />
      </>
    );
  if (area === 'orders') return <Orders buyer />;
  if (area === 'creator' || area === 'site')
    return <Storefront id={slug} example={area === 'creator'} />;
  if (area === 'editor') {
    const site = data.sites.find((s) => s.id === slug);
    return site ? (
      <Editor site={site} />
    ) : (
      <Empty text="未找到站点草稿" href="/dashboard/website" action="返回建站中心" />
    );
  }
  const platform = area === 'platform';
  const missing = <Empty text="未找到页面" href="/" action="返回首页" />;
  if (!platform && area !== 'dashboard') return missing;
  function workspace() {
    if (slug === '') return <Overview platform={platform} />;
    if (slug === 'orders' || slug === 'risk')
      return <Orders id={id} platform={platform} risk={slug === 'risk'} />;
    if (slug === 'products') return <Products platform={platform} id={id} />;
    if (!platform) {
      if (slug === 'website') return id === 'new' ? <SiteNew taskId={task} /> : <Sites />;
      if (slug === 'ai') return <AI />;
      if (slug === 'assets') return <Assets />;
      if (slug === 'channels') return <Accounts />;
      if (slug === 'inbox') return <Inbox />;
      if (slug === 'analytics') return <Analytics />;
      if (slug === 'media') {
        const post = data.posts.find((x) => x.id === id);
        return !id ? (
          <Distribution />
        ) : post || id === 'new' ? (
          <Composer post={post} asset={asset} task={data.tasks.find((x) => x.id === task)} />
        ) : (
          missing
        );
      }
    }
    return (platform
      ? ['merchants', 'stores', 'tasks', 'finance', 'settings']
      : ['finance', 'customers', 'settings', 'contracts', 'ads']
    ).includes(slug) ? (
      <Other platform={platform} slug={slug} />
    ) : (
      missing
    );
  }
  return <Shell platform={platform}>{workspace()}</Shell>;
}
export default function Page() {
  const path = usePathname();
  return (
    <Suspense fallback={<div className="empty">GCOS</div>}>
      <Route key={path} />
    </Suspense>
  );
}
