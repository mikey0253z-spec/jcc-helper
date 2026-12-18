# 铲奕局 · 金铲铲作战台

玩家自制的《金铲铲之战》非官方作战工具。**不提供自动对局、稳赢保证或账号代练**；阵容、英雄、装备、羁绊、海克斯、图标与公告来自腾讯官方公开资料，本站负责结构化整理、计算与展示。

> 技术栈：Next.js 16（App Router / React 19）+ TypeScript + 自定义设计系统；账号与互动使用 Node.js 内置 SQLite；PWA + Canvas 分享图；无第三方 UI 框架。

## 功能

| 模块 | 说明 |
|---|---|
| 首页 | 赛季信息栏、导航栏 App 下载入口、精选官方攻略轮播、官方公告、横向精选阵容表、快捷入口 |
| 官方阵容库 | 横向阵容表；按阵容/英雄/羁绊/拼音/首字母搜索；评级、标签、热门羁绊、仅官方阵容码筛选；排序与筛选状态写入 URL |
| 阵容详情 | 4×7 棋盘与阶段站位、羁绊、核心弈子与出装、官方运营攻略、海克斯、追三与替换、掌盟阵容码复制（`【金铲铲】`+6 位码）；支持阵容对比、对局模式、Canvas 分享图 |
| 智能推荐 | 快速/进阶双模式；输入阶段、回合、等级、金币、血量、英雄、装备、海克斯、已解锁与预定；输出匹配分、理由、缺口、装备/拿牌优先级、作战卡与候选阵容；支持同行竞争输入 |
| 官方阵容码 | 只收录官方攻略里真实存在的 6 位掌盟阵容码；复制格式按官方为 `【金铲铲】`+短码，复制后到掌上英雄联盟 App 查看并应用；1408px 英雄横幅 + 紧凑卡片（麦穗排名、完整英雄组成、主 C 装备、复制组合控件、收藏、五档玩家评价）；搜索（含英雄/拼音/赛季/阵容码）、动态评级筛选、四种排序并写入 URL；移动端纵向布局；收藏快照支持跨赛季兜底；收藏页已改用 v3 收藏管理行（内嵌可展开评价） |
| 官方公告 | 公告分类、搜索、正文懒加载、`?id=` 深链；页内「版本解读」标签按公告原文提取可确认调整并关联官方阵容；旧 `/patches` 地址重定向兼容 |
| 图鉴 | 英雄（属性/技能/费用/羁绊）、装备合成矩阵、羁绊分级、海克斯；支持拼音搜索与定位聚焦；英雄「需要解锁」查询与本地「本局已解锁」标记 |
| 收藏与账号 | 收藏阵容、本局预定（≤4 套）、收藏阵容码；本机与登录账号同步；邮箱验证码登录/注册合一、可选设置密码；登录/注册在当前页以弹窗完成，成功后即时刷新登录状态；自动根据邮箱生成头像（QQ 邮箱使用 QQ 头像，其他邮箱使用 Gravatar 并带首字母兜底）；独立个人中心 `/me`（英雄横幅、收藏/预定/阵容码/消息四个数据入口、最近收藏与阵容码、本局预定卡片与「开始智能推荐」、账号设置分区、退出登录确认）；v3 个人中心相关页：我的收藏（三标签、阵容筛选、四槽预定、跨赛季快照、内嵌评价）、账号设置弹窗（资料/安全/同步/密码、移动端底部抽屉）、消息中心（未读/展开/全部已读/刷新与空态）、意见反馈（校验/提交/失败状态）、隐私说明（五章节、移动端折叠）；深浅主题与 360–1920 响应式 |
| 对比与对局模式 | 最多 3 套阵容对比（评级、英雄、核心羁绊、主C装备、共同散件、运营节奏等）；详情页可切换前期/中期/后期查看站位与操作 |
| PWA | manifest、Service Worker、离线外壳；`/api/*` 不缓存 |
| Android App | 站内直链下载的 WebView 客户端（包名 `com.syuii.chanyiju`）；开屏动画、App 设置、返回顶部、冷启动检查更新、分享图保存；与站点共用账号和邮箱头像 |

### 范围说明

- 不实现「史密奇 9 羁绊」求解与 D 牌概率。
- 暂不提供 iOS 安装包；Android 安装包通过站内直链下载，并支持应用内检查更新。
- 没有独立后台管理系统；数据刷新使用命令行或 `scripts/sync-if-changed.mjs`。
- 未配置 SMTP 时，验证码会直接显示在登录界面，仅可用于本地体验；公开部署前请配置 SMTP。

## 设计基准

全站布局、颜色、圆角、间距与组件约定见 [DESIGN.md](DESIGN.md)。当前视觉基准是独立首页与新版顶部导航外壳：

- 桌面端 76px 顶部横向导航，无左侧固定侧栏；
- 默认浅色主题，支持深浅切换，偏好保存于 `localStorage['yice-theme']`；
- 页面底色 `#F6F8FB`、品牌色 `#008D77`、正文色 `#152236`。
- 收藏、账号设置、反馈、消息与隐私说明的 v3 版式约定见 `DESIGN.md` 第 12 节。

## 官方数据来源与口径

| 数据 | 来源 |
|---|---|
| 当前赛季、赛季页签、阵容文件入口 | `https://jcc.qq.com/data-js/basicConfig.js` |
| 版本索引 | `https://game.gtimg.cn/images/lol/act/jkzlk/js/config/versiondataconfig.js` |
| 英雄 / 羁绊 / 装备 / 海克斯 | `https://game.gtimg.cn/images/lol/act/jkzlk/js/...` |
| 官方阵容 | `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/lineupJson/...` |
| 阵容标签 | `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/tagJson/tag.json` |
| 图标 / 原画 | 官方数据中 `picture`、`heroPaint`、`icon` 指向的 `game.gtimg.cn` 资源 |
| 官方公告 | `https://apps.game.qq.com/cmc/cross` 与 `/cmc/complexDetail` |
| 官网 | `https://jcc.qq.com/` |

- 官方缺失的字段保持隐藏（对局统计、海克斯评级与适用回合等），不会用推测值补齐。
- 英雄「需要解锁」条件为非腾讯官方补充数据（原始来源：金铲铲大数据 jcc.datatft.com，经 `scripts/build-hero-unlocks.mjs` 映射到官方英雄 ID），页面已标注，以游戏内为准；其中也包含部分 7 费英雄的真实费用覆盖。
- 同步结果写入 `public/data/`：各赛季 `<slug>.json`、`seasons.json`、`notices.json`、`sync-report.json`、`hero-unlocks.json`。这些快照随仓库提交，便于离线构建、测试与首次启动；线上同步后会更新这些文件，但不自动提交回 Git。
- 推荐分数、作战卡动作、共同需求与分享图排版是本站算法与设计；输入数据与攻略原文来自官方。

## 快速开始

要求 **Node.js 24+**（使用内置 `node:sqlite`）。

```bash
npm ci                # 或 npm install
cp .env.example .env.local
npm run sync:data     # 可选：重新抓取官方数据与公告
npm run dev           # http://localhost:3000
```

生产构建：

```bash
npm run build
npm run start         # http://localhost:3000
```

说明：

- `next.config.ts` 关闭了构建内 TypeScript 检查（`typescript.ignoreBuildErrors: true`），每次改动后请单独运行 `npm run typecheck`。
- 项目没有 lint 脚本。
- 同步官方数据后会修改 `public/data/` 下的快照文件；这些文件仍在 Git 跟踪中，提交前请确认变化是否符合预期。

### 环境变量

复制 [.env.example](.env.example) 为 `.env.local`，不要把 `.env.local` 提交到仓库。

| 变量 | 说明 |
|---|---|
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | 登录验证码邮件；推荐 SSL 465 端口 |
| `SMTP_FROM` | 发件人，格式为 `显示名 <邮箱地址>` |
| `OTP_PEPPER` | 验证码哈希密钥，部署时使用随机长字符串 |
| `ADMIN_EMAILS` | 管理员登录邮箱，多个用逗号分隔；只有这些账号能看到并执行「官方数据刷新」 |
| `SYNC_INTERNAL_TOKEN` | 服务器内部同步脚本调用 `/api/official/refresh` 的随机令牌；请求时通过 `x-chanyiju-internal-token` 请求头传递 |
| `YICE_DB_PATH` | SQLite 数据库路径，默认 `data/yice.db` |

未配置 SMTP 时，登录接口会返回 `devCode` 并在页面显示验证码；仅适用于本地开发，公开站点必须先完成 SMTP 配置。

数据库默认位于 `data/yice.db`（WAL 模式），首次使用自动创建。`data/` 下的数据库与运行状态文件、`.env.local` 已在 `.gitignore` 中忽略。

## Android App

安卓安装包在站内直链下载：`/downloads/chanyiju-android-latest.apk`，入口在页脚「安卓 App」和「我的 → 下载安卓 App」。

- 包名 `com.syuii.chanyiju`，应用名「铲奕局」，当前版本 1.0.4。
- 使用 Android WebView 加载 `https://jcc.syuii.com/`，不内置页面代码，站内更新即时生效。
- 启动时播放开屏动画（可点击跳过，可在 App 设置中关闭）；右下角有 App 设置按钮。
- 页面向下滚动后显示「返回顶部」按钮，可在 App 设置中开启或关闭。
- App 设置内可查看当前版本、自动检查更新状态，并手动检查更新。
- App 每次冷启动后立即检查 `/downloads/android-update.json`；后续回到前台按 10 分钟节流检查。有新版本时弹窗，用户确认后在线下载并调起系统安装器。
- App 端轻触英雄头像不弹出详情提示，网页端保持原行为。
- App 内注入专属现代主题（薄荷青配色、渐变圆角按钮、卡片、玻璃悬浮底栏），网页端仍保持原风格；原生设置、更新与权限弹窗同步采用现代样式。
- 最低 Android 8.0（API 26）；站外链接用系统浏览器打开；返回键优先网页后退；分享图可保存到系统下载目录（Android 10+）。
- 构建方式、签名说明、更新清单与发布流程见 [android/README.md](android/README.md)。
- 签名密钥由维护者保存在仓库外；升级同一 App 必须复用同一把密钥。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器，端口 3000 |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务器，端口 3000 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | 数据完整性、搜索、羁绊计算、推荐与作战卡等测试（离线运行） |
| `npm run sync:data` | 全量同步腾讯官方数据、公告与校验报告 |
| `npm run sync:unlocks` | 同步第三方英雄解锁条件（失败时保留已有数据） |

### 数据更新

- `npm run sync:data` 是完整同步：重新抓取基础配置、各赛季英雄/羁绊/装备/海克斯/阵容、公告，并重建 `public/data`。
- `scripts/sync-if-changed.mjs` 是轻量检测脚本：检查基础配置、版本配置、标签、各赛季阵容与最新公告；只有内容变化时才调用本机 `POST /api/official/refresh`，由接口完成全量同步并刷新页面缓存。适合每 20 分钟由 cron 调用：

```cron
*/20 * * * * node /path/to/chanyiju/scripts/sync-if-changed.mjs >> /var/log/chanyiju-sync-check.log 2>&1
```

  脚本读写 `data/sync-watch-state.json`，并使用 `data/sync-check.lock` 防止重叠；默认请求 `http://127.0.0.1:3100/api/official/refresh`，可通过 `CHANYIJU_REFRESH_URL` 修改。它会从 `.env.local` 读取 `SYNC_INTERNAL_TOKEN` 并放入 `x-chanyiju-internal-token` 请求头。
- `/api/official/refresh` 需要管理员账号（`ADMIN_EMAILS` 中的登录邮箱）的会话，或服务器内部令牌；未登录返回 401，非管理员返回 403。非管理员的「我的」页面不会显示刷新按钮。公网部署仍建议使用 HTTPS 与反向代理保护。

## 部署

通用要求：Node.js 24、可持久化的 `data/`、可写的 `public/data/`、设置 `.env.local`，并让服务常驻（如 systemd / PM2）。生产启动命令示例：

```bash
node node_modules/next/dist/bin/next start -p 3000 -H 127.0.0.1
```

建议由 Nginx 等反向代理提供 HTTPS，并保持应用端口仅监听本机。

仓库提供两个发布脚本：

- [scripts/deploy-server.sh](scripts/deploy-server.sh)：在服务器上以 root 运行的一键发布脚本。执行备份数据库、备份 `public/data`、停止服务、`git fetch/reset`、按需 `npm ci`、`sync:data`、`typecheck`、`test`、`build`、启动服务与 `/api/health` 检查；构建失败会恢复旧 `.next` 并尝试重启。默认使用 `/www/wwwroot/chanyiju`、用户 `chanyiju`、systemd 服务 `chanyiju`、Node `/opt/node24/bin`、端口 3100，可通过环境变量 `APP_DIR`、`RUN_USER`、`SERVICE`、`NODE_BIN`、`PORT`、`LOG_FILE` 等覆盖。
- [scripts/deploy.ps1](scripts/deploy.ps1)：Windows 本地发布入口，先 `git push`，再 SSH 执行服务器脚本。服务器地址不再写死在仓库里，需通过参数或环境变量提供：

```powershell
pwsh -File .\scripts\deploy.ps1 -Server root@your-server
# 或
$env:CHANYIJU_SERVER = 'root@your-server'
pwsh -File .\scripts\deploy.ps1
```

可选参数：`-Branch`（默认 `main`）、`-RemoteAppDir`（默认 `/www/wwwroot/chanyiju`，也可用环境变量 `CHANYIJU_REMOTE_APP_DIR` 覆盖）。脚本不保存 SSH 密码，登录方式需事先可用。

部署脚本与定时任务依赖的服务器辅助脚本（数据库备份、每日全量同步、解锁数据同步）由运维环境单独维护，不随本仓库分发。

## 目录结构

```text
src/
├─ app/                         页面与 API 路由（App Router）
│  ├─ page.tsx                  首页
│  ├─ lineups/                  官方阵容库与详情
│  ├─ recommend/                智能推荐与作战卡
│  ├─ compare/                  阵容对比
│  ├─ codes/                    官方阵容码
│  ├─ notices/                  官方公告与版本解读
│  ├─ codex/                    英雄 / 装备 / 羁绊 / 海克斯图鉴
│  ├─ favorites/                我的收藏
│  ├─ me/ inbox/ feedback/ privacy/
│  ├─ api/                      认证、同步、投票、消息、反馈等接口
│  └─ styles/                   样式层
├─ components/                  外壳、首页、棋盘、推荐、图鉴、分享图等组件
└─ lib/                         数据读取、搜索、推荐、数据库、邮件等
scripts/
├─ sync-official.mjs            腾讯官方数据同步
├─ build-hero-unlocks.mjs       第三方英雄解锁条件同步
├─ sync-if-changed.mjs          轻量变更检测（20 分钟 cron）
├─ deploy-server.sh             服务器一键发布
└─ deploy.ps1                   Windows 本地发布入口
public/
├─ data/                        官方数据快照
├─ brand/ icons/                品牌与 PWA 图标
└─ sw.js                        Service Worker
tests/                          数据与算法测试
db/schema.sql                   数据库结构参考
api/openapi.yaml                API 契约参考
DESIGN.md                       设计规范
```

`db/schema.sql` 与 `api/openapi.yaml` 是结构参考，不是当前运行时的直接依赖。

## 开发约定

- 视觉与布局改动前先读 [DESIGN.md](DESIGN.md)，不要回退首页、顶部导航、阵容横向表、详情页头图与推荐页既有布局。
- 数据刷新后先运行 `npm run typecheck`、`npm test`、`npm run build`；测试与 `public/data/sync-report.json` 联动，不要重新写死官方版本号、阵容数量或赛季数量。
- 测试、截图脚本或浏览器验证不要污染 `data/yice.db`；涉及账号、投票、反馈的操作请做接口拦截或先备份。
- 不要提交 `.env.local`、`data/` 下的数据库与运行状态文件、`node_modules`、`.next` 和本地验证截图。

## 声明

铲奕局是玩家自制的非官方工具，与腾讯及《金铲铲之战》官方无关。官方资料与游戏素材的权利归原权利方所有；使用本项目前请自行确认数据与素材的使用许可。推荐结果是辅助决策，不构成上分或胜负保证。
