import './globals.css';
import './workspace.css';
import './studio.css';
import { Provider } from '@/components/ui';
export const metadata = {
  title: 'GCOS · 全球创作者商业操作系统',
  description: '创建品牌独立站，售卖数字商品与服务，管理内容分发。',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
