# GCOS · 全球创作者商业操作系统

新版入口为简体中文创作者官网、品牌独立站、商户工作台、买家中心和平台后台。账号、站点、订单、文件、消息和队列保存在 PostgreSQL。交易与社媒采用隔离沙箱，不扣款、不向真实平台发帖。

[运行和验收说明](docs/studio/README.md) · [官网](docs/studio/screens/home.jpg) · [建站器](docs/studio/screens/editor.jpg) · [商户](docs/studio/screens/merchant.jpg) · [分发](docs/studio/screens/distribution.jpg) · [平台](docs/studio/screens/platform.jpg)

## 从空数据库开始

使用普通系统用户。已验证 Node.js 24、pnpm 10.28.2、PostgreSQL 16、含 libx264 的 FFmpeg 和 FFprobe。确保 `initdb`、`pg_ctl`、`ffmpeg`、`ffprobe` 都在 PATH 中。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build:studio
pnpm start:local
```

打开浏览器访问本机 3000 端口。首次启动将创建仅监听回环地址的开发数据库，数据和随机密码保存在被 Git 忽略的 `.var/studio/` 下。再次执行 `pnpm start:local` 保留原有数据。按 Ctrl+C 停止应用，执行 `pnpm db:stop` 停止开发数据库。请勿将本地沙箱连同真实交易或私密客户数据一起部署。

**已有 PostgreSQL** 时，使用独立空数据库，在根目录的 `.env.local` 设置 `DATABASE_URL`。登录角色需要持有 `studio` 架构或拥有创建此架构的权限。仅在隔离测试环境中设 `GCOS_SANDBOX=1`。完成构建后用 `pnpm start` 启动。自有数据库默认关闭沙箱，旧库和旧会话不会自动迁入。

**开发模式** 先启动数据库，再运行 `pnpm dev`。新版前端支持热更新，后端改动需重新启动。请勿同时在同一目录执行生产构建和开发服务器。

## 验收路径

1. 访问 `/register` 注册商户，在商品管理创建商品。数字下载可单独上传交付文件。定制服务支持接单、提交交付说明和买家验收。
2. 在 `/dashboard/website/new` 选择链接树、专业建站或 AI 建站，绑定商品并发布。复制站点链接。需要出现在发现页时，另行提交审核。
3. 在另一个浏览器会话注册买家，打开站点链接。留言、提交测试订单、收取文件或验收服务。商户可查看留言、履约、处理退款或转交平台。
4. 在 `/dashboard/channels` 添加测试账号。在素材库上传作品，从 AI 创作中心或自然流量分发创建多渠道任务。逐账号调整文案和比例，提交后查看回执、下载成品、打开追踪链接并检查统计。
5. 平台账号仅能在服务器上创建。使用下方 Bash 命令输入 14 至 128 位密码，将示例邮箱替换为操作人的邮箱。随后从 `/login` 登录并进入 `/platform`。已存在的账号不会被提权。

```bash
read -rs -p "管理员密码 " GCOS_ADMIN_PASSWORD
echo
GCOS_ADMIN_PASSWORD="$GCOS_ADMIN_PASSWORD" pnpm studio:admin operator@example.com
unset GCOS_ADMIN_PASSWORD
```

## 验证

```sh
pnpm typecheck
pnpm lint
pnpm test:studio
pnpm test:stack
```

`test:stack` 在构建后运行。请先停止同端口的应用与本地数据库。该命令使用独立临时数据库，覆盖沙箱关闭与开启、HTTP 接口和 Chromium 多角色浏览器流程。可用 `CHROMIUM_PATH` 指定浏览器可执行文件。

## 仓库结构

| 路径 | 用途 |
| --- | --- |
| apps/studio | 新版 Next.js 官网、品牌站、编辑器和三类用户界面 |
| apps/api/src/studio | NestJS 启动入口，账号、交易、权限、媒体、模型和查询 |
| apps/api/studio.sql | 独立 studio 架构的初始化与增量变更 |
| apps/api/src | 沿用的认证算法、建站校验、履约状态机、支付和渠道适配器等 |
| apps/web | 原版 Next.js 界面与共用 W3 编辑器实现 |
| packages/shared | 金额、币种及共享逻辑 |
| apps/worker、infrastructure | 原有队列服务与存量迁移，保留给旧入口使用 |
| docs/studio | 接口说明、验收边界、截图和需求文档 |

[原工程说明](docs/studio/legacy-readme.md) 记录初期工程基线。原有脚本与历史报告保留。商业支付、结算、社交授权、视频生成、配音、广告、法律签章与身份核验仍需独立接入和审批。
