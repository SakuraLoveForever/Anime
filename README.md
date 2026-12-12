# 追番管理器

管理番剧与影视清单：多源搜索、DeepSeek Flash 信息补全、多封面切换与云端同步。

片库界面提供常显搜索、分类与收藏夹上下文、状态计数筛选、批量操作，以及可通过触屏和键盘使用的剧集进度入口。保留七套主题、精简视图与减少动态效果支持；低频的 AI 和封面整理操作集中在「片库工具」。

[在线使用](https://anime-tracker-0ptb.onrender.com/) · [本地启动](#本地启动) · [AI 设置](#ai-设置) · [部署](#部署与保活)

## 预览

以下保留原有预览素材，为改版前界面；实际界面以本地运行版本为准。

<img width="2504" height="1355" alt="image" src="https://github.com/user-attachments/assets/26cadcc8-7ea4-46b1-9d9a-1473e48b2ee8" />

https://github.com/user-attachments/assets/27c50817-ea57-45ab-ba78-b9cfc36e9bcf

## 功能

- **清单管理**：待看 / 正在看 / 已看完、集数进度、分类、标签、排序与精简视图。
- **快速添加**：手动录入、批量添加、Bangumi / MyAnimeList / AniList 搜索及链接解析。
- **Flash 补全**：生成中文简介、分类、评分、标签与集数；支持单条补全、批量补齐缺失信息和重新分类。
- **封面管理**：搜索多张封面、上传自定义图片、切换主封面；优先加载可见卡片。
- **智能推荐**：根据清单中的类型与评分匹配作品，使用 Jikan 数据，无需 AI Key。
- **数据与交互**：本地多账号、Supabase 云端同步、JSON 导入 / 导出、多主题与平滑动效。

## 本地启动

安装 [Node.js 20+](https://nodejs.org/)，下载或克隆项目后，双击 **`start.bat`**。脚本自动安装依赖、启动服务并打开浏览器。

也可在项目根目录运行：

```bash
git clone https://github.com/SakuraLoveForever/Anime.git
cd Anime
npm install
npm start
```

访问 <http://localhost:3456/>。无需前端构建；保持终端运行，按 `Ctrl+C` 停止。

- 未配置 Supabase 时，可在登录入口注册本地账号，各账号数据独立。
- 本地账号保存在当前浏览器；清除浏览器数据或换设备前，请在「设置 → 数据管理」导出 JSON。
- 导入会覆盖当前数据；云端模式下会同步到云端。

## AI 设置

打开「设置」，填入 [DeepSeek API Key](https://platform.deepseek.com/api_keys)，点击「测试 API 连接」，成功后保存。

- DeepSeek 仅使用 **`deepseek-flash`**，跟随官方最新 Flash；旧模型设置自动统一为 Flash，不再切换或回退到 Chat / Pro / 实验模型。
- 信息补全、重新分类与连接测试统一采用**非思考模式**，适配短文本输出，减少等待。
- 当前 AI 流程只发送文字，不上传封面。图片由 AniList 和网络图片搜索获取；Flash 本身支持图片输入，不代表本项目已接入图片识别。
- 添加时用「AI 填充」；「片库工具」中的「一键 AI 补全」只补缺失信息；卡片的 AI 补全按钮会重新补全并覆盖对应信息。
- Key 保存在本地浏览器；云端登录后也会保存到个人 Supabase 设置。AI 请求经后端转发到 DeepSeek。导出的备份包含设置与 Key，请妥善保管。

模型与参数以 [官方模型文档](https://api-docs.deepseek.com/quick_start/pricing/) 和 [思考模式文档](https://api-docs.deepseek.com/guides/thinking_mode/) 为准。

## 部署与保活

Node.js 服务启动命令为 `npm start`，端口读取 `PORT`（默认 `3456`），健康检查路径为 `/health`。

使用 Supabase 云端账号与同步时：

1. 新项目在 SQL Editor 执行 [supabase-schema.sql](supabase-schema.sql)，创建表与按用户隔离的 RLS 策略。
2. 为后端配置 `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`。`service_role` 仅用于后端，勿放入前端或公开仓库。
3. 网页通过 `/api/config` 获取公开连接信息；注册 / 登录云端账号后同步数据。已有本地数据会在首次登录时合并。

已有数据库若缺少模型字段，在 SQL Editor 执行：

```sql
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS api_model text DEFAULT 'deepseek-flash';
ALTER TABLE user_settings ALTER COLUMN api_model SET DEFAULT 'deepseek-flash';
```

旧行无需批量修改，应用读取 DeepSeek 设置时统一使用 Flash。

### GitHub Actions 保活

仓库内置 `render-keepalive.yml`（每 5 分钟请求 `/health`）与 `supabase-keepalive.yml`（每 12 小时只读查询），均支持手动运行。失败请求最多尝试 3 次，日志不输出密钥或响应正文。

在仓库 **Settings → Secrets and variables → Actions** 配置：

| Secret | 用途 |
| --- | --- |
| `SUPABASE_URL` | Supabase 项目 URL |
| `SUPABASE_ANON_KEY` | anon / publishable key；不要使用 service_role / secret key |
| `RENDER_HEALTH_URL` | 可选；默认使用上方在线地址的 `/health` |

保活是尽力而为：Render 免费实例无流量 15 分钟会休眠，workspace 每月共享 750 小时；Actions 定时任务可能延迟或丢弃，公开仓库 60 天无活动会自动停用；Supabase Free 低活动项目仍可能暂停，已暂停时需在 Dashboard 恢复。它们不提供全天在线保证，也不会自动升级付费方案。详见 [Render](https://render.com/docs/free)、[GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)、[Supabase](https://supabase.com/docs/guides/deployment/going-into-prod)。

## 常见问题与测试

- **后端未连接 / 首次打开较慢**：等待实例唤醒；页面会自动检测并重试，也可点击连接状态重试。
- **本地连接被拒绝**：重新运行 `start.bat` 或 `npm start`；确认 Node.js 已安装、端口 `3456` 未被旧服务占用。
- **封面延迟**：图片源与代理网络会影响速度；卡片会优先尝试原图，慢响应时尝试后端图片代理。

```bash
npm test
```

## 项目结构

无需前端构建服务器，继续使用 `npm start` 或双击 `start.bat`。`npm run dev` 使用 Node 自带的 watch 模式。页面、脚本与样式由同一个 Express 服务提供，不引入新的框架或运行时依赖。

- `index.html`：页面结构与显式脚本加载顺序；`public/app.css`：片库布局与组件样式；`public/components.css`：编辑器、设置和其他弹窗样式。
- `js/library-core.js`：无 DOM、网络和存储依赖的筛选、排序、上下文计数、分类与观看进度规则。列表与局部进度更新使用同一套规则。
- `js/app-state.js`、`data-store.js`：应用状态、原有浏览器存储键、数据迁移与云端写入；`auth.js`：本地/云端账号与账号切换。
- `js/library-view.js`、`shell.js`：列表呈现、搜索、导航、主题和键盘交互；`library-actions.js`：批量操作、收藏夹及可访问的进度面板。
- `js/backend.js`、`sources.js`、`discovery.js`、`editor.js`、`settings.js`：后端检测、来源管理、信息发现与补全、编目和设置；`bootstrap.js`：启动流程。
- `server.js`：启动入口；`server/app.js`：不自动监听端口的应用工厂；`server/routes/`：按业务划分的路由；`server/storage.js`、`auth.js`、`catalog.js`、`ai.js`：存储、认证、解析和 AI 服务。
- `design-system/anime/MASTER.md`：布局、视觉、组件与可访问性规范；`MOTION.md`：既有动效与减少动态效果规则。

静态资源只开放页面和必要的前端资源，不再直接开放整个项目目录。浏览器通过精确路径 `/vendor/supabase.js` 加载已安装依赖中的 Supabase UMD 包，离线片库启动无需请求 CDN；云端认证与同步仍需要网络及正确配置。

### 浏览器回归

这些脚本需要外部提供的 Playwright，不要求将其加入生产依赖。设置 `NODE_PATH` 指向包含 Playwright 的 `node_modules`，可用 `BROWSER_EXE` 指定已安装的 Chromium 系浏览器，然后**逐个运行**：

```bash
node scripts/check-library.cjs
node scripts/check-motion.cjs
node scripts/check-flash.cjs
node scripts/check-covers.cjs
```

本地脚本使用隔离浏览器上下文、合成清单和模拟 API，不读取真实用户浏览器数据，不请求云端账户。截图和报告位于 `logs/library`、`logs/motion`、`logs/flash`、`logs/covers`。`check-live-covers.cjs` 是另一个需要公开网络的线上部署检查，不属于本地离线回归。
