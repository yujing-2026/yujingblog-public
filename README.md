# YuJing 的记忆终端 · Astro 博客

基于 [Mizuki](https://github.com/matsuzaka-yuki/Mizuki) 深度定制的 Astro 静态博客，
线上外观为 FlatPaper 纸质皮肤。当前工程用于替换/重建原线上部署。

## 技术栈

- Astro 5 + MDX，Svelte 5 岛屿组件
- Tailwind CSS 4 + 自定义纸质皮肤样式
- Pagefind 站内搜索
- Swup 页面过渡、Expressive Code 代码高亮
- 部署目标：Vercel（静态输出 `dist/`）

## 目录速览

```
src/
  config/           站点配置（siteConfig 等）
  settings/         个人资料 / 主题色 / 导航
  content/posts/    文章（Markdown/MDX，按分类分目录）
  data/             动态、友链、相册等结构化数据
  layouts/          页面布局
  components/       组件
  pages/            路由（含 /admin 在线编辑器）
  styles/           FlatPaper 皮肤样式
public/             静态资源（图片、字体、编辑器前端脚本等）
api/                Vercel Serverless 函数（在线编辑器用）
scripts/            构建前同步、内容生成等脚本
```

## 本地开发

需要 Node.js >= 20 与 pnpm（`packageManager` 已固定为 pnpm@10.18.0）。

```bash
pnpm install
pnpm dev          # 本地开发
pnpm build        # 构建到 dist/（含 Pagefind 索引）
pnpm preview      # 预览构建产物
```

## 环境变量

见 `.env.example`。构建本身只需要内容仓的读取权限，其余都是可选功能用的密钥。

线上（Vercel 项目 `yujingblog-site`）已配置以下变量，production / preview / development 三套环境一致：

| 变量 | 作用 |
| --- | --- |
| `ENABLE_CONTENT_SYNC` | `true`：构建前从内容仓拉取 `content/` 覆盖 `src/content/` |
| `CONTENT_REPO_URL` | 内容仓地址 `https://github.com/yujing-2026/yujingblog-content` |
| `GH_TOKEN` / `EDITOR_GITHUB_TOKEN` | PAT，内容仓读写 + 站点仓只读；内容同步与编辑器共用 |
| `EDITOR_PASSWORD` | 在线编辑器 `/admin.html` 的登录密码 |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` / `CFBED_BASE` / `CFBED_TOKEN` | 图床上传（编辑器插图用） |

本地开发不需要这些：`prebuild` 在非 CI 环境下同步失败只警告不中断。

## 源码仓库

- GitHub（站点源码，公开）：<https://github.com/yujing-2026/yujingblog-public>（`main` 为发布分支；旧私有仓 `yujingblog-site` 保留作历史备份，不再用于部署）
- 内容仓库（私密）：<https://github.com/yujing-2026/yujingblog-content>（`master`）
  - 文章与站点说明只保存在此私有仓库；站点源码仓内的 `src/content/posts/`、`src/content/spec/` 已在 `.gitignore` 中排除，仅在本地构建时由 `scripts/sync-content.js` 同步下来。
- 友链/朋友圈数据：<https://github.com/yujing-2026/Friend-Circle-Lite>（`page` 分支为产物）
- Vercel 项目：`yujing-2026/yujingblog-site`
  （projectId `prj_nZfUNmsUMD3tLNbXHtnUCbzuBaXa`，team `team_jdAeUnnDCdi1ixe4iyWxhtSe`）
- 线上域名：<https://yujingblog.top>（主域名，`siteConfig.siteURL` 与 RSS/sitemap 均用它；
  `www.yujingblog.top` 308 跳转到主域名）

## 发布流程（推送即上线）

采用 Vercel 原生 Git 集成（GitHub App）：`main` 分支一推送，Vercel 自动
构建并发布到生产环境，不需要额外配置 `VERCEL_TOKEN`。

日常发布：改文章 / 改配置 → `git commit` → `git push origin main`，等 Vercel
面板里 Deployment 变绿即可。

> 原先的 `.github/workflows/deploy.yml`（`vercel build` + `deploy --prebuilt`
> 的 Actions 方案）已移除：它绑定的是旧账号的 team/project，且需要长期维护
> 一个 Vercel token。改走原生集成后更省事。

## 构建配置

`vercel.json` 已显式声明：

- `framework: astro`
- `installCommand: pnpm install --no-frozen-lockfile`
- `buildCommand: pnpm build`
- `outputDirectory: dist`
- `env.ENABLE_CONTENT_SYNC = "true"`（构建前同步内容仓，见上表）

`api/` 下的 Serverless 函数（在线编辑器 / GitHub 卡片 / 图床 / Umami）依赖项目设置里的
环境变量，缺变量时会返回 500 并给出明确提示。

## 在线编辑器（/admin.html）

- 入口：<https://yujingblog.top/admin.html>，密码即 `EDITOR_PASSWORD`。
- 登录态是 `editor-auth` 下发的 HMAC 签名 Cookie（`yuj_ed`，30 天）。
- 保存文章 / 页面数据时，编辑器只写**内容仓**（`yujingblog-content`，`master` 分支）；
  站点仓对它只读。内容仓提交不会自动触发 Vercel，必须再在站点仓写一次
  `content-sha.txt`（值 = 内容仓 HEAD）并提交 `chore(content-mirror)`，这次提交才会
  触发 Vercel 重新构建（构建时用 `ENABLE_CONTENT_SYNC=true` 把内容仓拉回 `src/content/`）。
- 这段「镜像提交」只有一个实现：`api/_lib/content-mirror.js` 的 `mirrorContentSha()`，
  幂等（站点记录已等于内容仓 HEAD 时不产生空提交）。两个调用点：
  1. `api/editor-github.js`：**内容仓任何写操作成功后自动调用**（响应头
     `X-Content-Mirror: committed | unchanged | failed` 会告诉前端结果），
     所以前端漏调也不会漏部署；
  2. `api/editor-sync.js`：显式兜底，编辑器「发布状态」页的「⚡ 触发站点构建」按钮调它。
- 因此「保存并发布」= 内容仓 commit + 站点仓镜像 commit + 等 Vercel 变绿。
  判断是否漏部署：`/admin` 的「发布状态」页看「内容同步」是「已同步」还是「待同步」
  （待同步 = 内容仓 HEAD ≠ 站点仓 `content-sha.txt`），点「⚡ 触发站点构建」即可补上。
- 内容仓根目录结构：`content/posts/`、`content/data/` 等；站点仓 `src/content/`
  是构建产物，不要手改。

## 友链状态点 / 朋友圈

两处数据来自 `yujing-2026/Friend-Circle-Lite`（`page` 分支的 `link.json`、`all.json`），
由该仓库的 GitHub Actions 定时生成：

- 仓库需开启 Actions 写权限（Settings → Actions → General → Workflow permissions = Read and write）。
- `conf.yaml` 里 `json_url` 指向 `https://yujingblog.top/friend.json`，
  `author_url` 为 `yujingblog.top`，`rss_subscribe.enable` 关闭。
- 本地重新生成站点侧 `public/friend.json`：
  `node --use-system-ca scripts/gen-friend-json.mjs`（本机证书链需要 `--use-system-ca`）。

## 恢复来源说明

本工程由「历史备份基座 + 线上只读快照」装配并逐页比对恢复：

- 结构：以 2026-10-10 备份为主干，用 2026-10-06 备份补齐缺失文件。
- 外观：以线上 `https://yujingblog.top/` 快照为唯一目标形态，
  逐页做规范化 DOM 比对，主要页面差异已归零。
- 已知无法完全复刻的少量差异：构建期相对时间文案、构建机网络可达性导致的
  友链状态点、相关文章排序中的时间戳抖动。

## 待确认事项

- 文章正文里指向旧账号 `yujing0208` 的仓库链接（`classintra-portable`、
  `iFlytek-C8hPro-AutoFlash`、`-c8hPro-` 等）保持原样，属于历史内容；
  如这些仓库也要迁到 `yujing-2026`，再统一改正文与 frontmatter。

## 迁移验证记录（2026-12-12）

- 构建：139 页 / Pagefind 索引 53 页，Vercel 构建日志 `[prebuild] 内容同步成功`。
- 页面：首页、归档、关于、友链、朋友圈、动态、项目、留言板、标签、分类、时间线、
  更新日志、设备、足迹、技能、追番、笔记本、文章页、标签页、分类页、`/rss.xml`、
  `/robots.txt`、`/sitemap-index.xml`、`/admin.html`、`/friend.json`、
  `/pagefind/pagefind.js` 全部 200（站点未启用分页，`/page/2/` 为 404 属预期）。
- 功能：编辑器登录 / 读内容仓 / 写内容仓（自检文件创建+删除）/ `/api/editor-sync`
  镜像提交均通过；`/api/github-card`、`/api/umami` 返回正常；Twikoo
  （`twikoo.yujingblog.top`）2.0.12 在线；友链 31 张卡片、朋友圈 31 位友邻 / 87 篇文章。
