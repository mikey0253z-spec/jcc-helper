# 铲奕局 · 金铲铲作战台

玩家自制的《金铲铲之战》非官方作战工具。阵容、英雄、装备、羁绊、海克斯、图标与公告全部来自腾讯官方公开资料，本站只负责结构化整理、计算与展示，不补造游戏数值。

> 技术栈：Next.js 16（App Router / React 19）+ TypeScript + 自定义设计系统；账号与互动使用 Node.js 内置 SQLite；PWA + Canvas 分享图；无第三方 UI 框架或样式模板。

---

## 已实现功能

| 模块 | 说明 |
|---|---|
| 官方数据同步 | `scripts/sync-official.mjs` 抓取官网 `basicConfig.js`、版本索引、英雄/羁绊/装备/海克斯/阵容数据与官方公告，生成版本化快照 |
| 赛季切换 | 当前官网启用的 4 个赛季：S20 棱彩音乐盛典、大橘大利、英雄联盟传奇、时空裂痕 |
| 独立首页 | 保留独立首页：当前赛季数据规模、快捷入口、官方精选阵容、最新公告、数据来源与版本 |
| 官方阵容库 | 43 套 S20 官方阵容；关键词/拼音/首字母搜索、评级/标签/羁绊/阵容码筛选、排序；官方评级与作者 |
| 阵容详情 | 4×7 成型棋盘、阶段站位切换、羁绊、核心弈子与出装、8 类官方运营攻略、装备方案、海克斯、追三与替换、官方阵容码复制 |
| 英雄与图鉴 | 英雄属性/技能/相关阵容弹窗；装备列表与合成矩阵；羁绊分级与持有者；海克斯效果；支持拼音搜索与定位聚焦 |
| 智能推荐与作战卡 | 输入阶段/回合/等级/金币/血量/英雄/装备/海克斯/已解锁/预定；输出匹配分、分项评分、理由、缺口、阶段路线、装备优先级、拿牌优先级、追三进度与共同需求 |
| 官方阵容码 | 只收录官方攻略里真实存在的阵容码；五档玩家投票（可取消）、排行、复制、收藏；投票按账号或匿名浏览器标识计票 |
| 官方公告 | 48 条官网公告，分类/搜索/单列手风琴；正文服务端白名单清洗后展示，保留官网原文链接；页头顶部标签可切换到版本解读（`/notices?tab=patches`），旧 `/patches` 地址重定向兼容 |
| 我的收藏 | 收藏阵容、本局预定（最多 4 套）、收藏的官方阵容码；未登录保存在本机，登录后按条目时间合并同步 |
| 账号 | 邮箱验证码登录/注册合一；可选设置密码并用邮箱 + 密码登录；昵称；退出；站内消息；反馈；游客可用全部核心功能 |
| 分享图 | 阵容详情页 Canvas 生成 1080×1920 长图（标题、评级、棋盘、装备、羁绊、攻略摘录、官方阵容码），支持系统分享或下载 PNG |
| PWA | manifest、Service Worker；已访问页面与官方数据快照支持离线打开；不缓存 `/api/*` |
| 隐私 | 隐私说明页；不接入第三方广告或行为追踪脚本 |

### 本次未包含

- **史密奇 9 羁绊求解、D 牌概率**：按你的要求跳过。
- **Android 原生壳 / 应用商店分发**：当前提供 PWA；Capacitor 壳与原生壳更新留待后续。
- **独立的后台管理系统、运营看板、邮件批量触达**：当前没有 `/admin` 后台；数据刷新通过 `npm run sync:data`（可交给定时任务），反馈入库后在数据库 `feedback` 表。
- **邮件服务**：需要部署时配置 SMTP；未配置时验证码直接显示在登录框中，方便本地体验。

---

## 官方数据来源

全部内容数据与图标都来自腾讯：

| 数据 | 来源 |
|---|---|
| 当前赛季、赛季页签、阵容文件入口 | `https://jcc.qq.com/data-js/basicConfig.js` |
| 版本索引 | `https://game.gtimg.cn/images/lol/act/jkzlk/js/config/versiondataconfig.js` |
| 英雄 / 羁绊 / 装备 / 海克斯 | `https://game.gtimg.cn/images/lol/act/jkzlk/js/<mode>/<version>-<season>/{chess,trait,race,job,equip,hex}.js` |
| 官方阵容 | `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/lineupJson/.../lineup_detail_total.json` |
| 阵容标签 | `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/tagJson/tag.json` |
| 图标 / 原画 | 官方数据中 `picture`、`heroPaint`、`icon` 等字段指向的 `https://game.gtimg.cn/...` 资源 |
| 官方公告 | `https://apps.game.qq.com/cmc/cross` 与 `/cmc/complexDetail` |
| 官网 | `https://jcc.qq.com/` |

当前快照（同步于 2026-12-15）：

- 当前赛季 S20 棱彩音乐盛典，官方资料版本 `19.19.2`
- 官方阵容 43 套、可购买英雄 94 位、装备 172 件、羁绊 49 个、海克斯 364 个
- 4 个启用赛季全部同步成功
- 官方公告 48 条（正文已清洗）
- 校验报告：[public/data/sync-report.json](public/data/sync-report.json)
- 来源与版本索引：[public/data/seasons.json](public/data/seasons.json)

> 智能推荐分数、作战卡的“这一步做什么”、共同需求与分享图排版是本站算法与设计；输入的数据与攻略原文仍是官方数据。官方资料与游戏素材的权利归原权利方所有；正式公开部署前请确认素材与数据的使用许可。

---

## 快速开始

要求：**Node.js 24+**（使用内置 `node:sqlite`）。本机验证环境为 Node v24.11.1。

```bash
npm install
npm run sync:data     # 可选：重新抓取官方数据与公告（每日或版本更新后执行）
npm run dev           # http://localhost:3000
```

生产运行：

```bash
npm run build
npm run start         # http://localhost:3000
```

> 当前环境为受限 Windows 沙箱，安装时使用了 `npm install --ignore-scripts`，构建器使用线程池；`next.config.ts` 中的 `workerThreads: true`、`cpus: 1` 与 `typescript.ignoreBuildErrors` 是针对该环境做的配置，类型检查请单独执行 `npm run typecheck`。在普通部署机上不会再遇到沙箱子进程限制。

### 环境变量

复制 `.env.example` 为 `.env.local` 并按需填写：

| 变量 | 说明 |
|---|---|
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | 配置后通过邮件发送登录验证码；未配置时验证码显示在登录框下方 |
| `OTP_PEPPER` | 验证码哈希使用的服务端密钥，部署时请填写随机长字符串 |
| `YICE_DB_PATH` | SQLite 数据库路径，默认 `data/yice.db` |

其他说明：

- 登录 Cookie：`yice_session`，HttpOnly、SameSite=Lax；HTTPS 部署时自动带 Secure。
- 匿名票：未登录用户投官方阵容码时设置 `yice_vid` 匿名 Cookie；登录时服务端把匿名票迁移到账号。
- 数据库表：`users`、`otps`、`sessions`、`sync_items`、`votes`、`inbox`、`inbox_reads`、`feedback`。删除 `data/yice.db` 可重置本地账号数据。

---

## 常用脚本

| 命令 | 作用 |
|---|---|
| `npm run sync:data` | 同步腾讯官方数据、公告与校验报告 |
| `npm run dev` | 开发服务器 |
| `npm run build` | 生产构建（含 149 个阵容详情静态页） |
| `npm run start` | 启动生产服务器 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | 数据完整性、拼音搜索、羁绊计算、推荐算法等 10 项测试（离线运行） |

---

## 目录结构

```text
src/
├─ app/
│  ├─ page.tsx                        今日战情首页
│  ├─ lineups/                        官方阵容库 / 详情
│  ├─ codex/                          英雄、装备、羁绊、海克斯图鉴
│  ├─ recommend/                      智能推荐与作战卡
│  ├─ codes/                          官方阵容码与投票
│  ├─ notices/                        官方公告
│  ├─ favorites/                      我的收藏
│  ├─ me/                             账号、同步、消息、反馈
│  ├─ privacy/                        隐私说明
│  ├─ manifest.ts                     PWA manifest
│  ├─ styles/                         原创页面样式
│  └─ api/                            认证、同步、投票、消息、反馈接口
├─ components/                        外壳、卡片、棋盘、推荐台、图鉴、分享图等
└─ lib/
   ├─ data.ts                         服务端官方快照读取
   ├─ display.ts                      展示格式化
   ├─ lineup-search.ts                搜索与羁绊计算
   ├─ recommend.ts                    推荐与作战卡算法
   ├─ db.ts                           SQLite 与账号/同步/投票/消息
   ├─ http.ts                         Cookie、验证码、密码哈希
   └─ mail.ts                         SMTP 发送（可选）
scripts/sync-official.mjs             官方数据同步脚本
public/data/                          官方数据快照与公告
public/sw.js                          PWA Service Worker
tests/official-data.test.ts           数据与算法测试
db/schema.sql                         规划版 PostgreSQL 基线（云托管演进参考）
api/openapi.yaml                      规划版 OpenAPI 契约（云托管演进参考）
```

> 当前可运行版本使用 SQLite 以做到开箱即用；`db/schema.sql` 与 `api/openapi.yaml` 是后续迁移 PostgreSQL / 拆服务时的设计基线，不是当前运行时的直接依赖。

---

## 已完成的验证

- `npm run typecheck` 通过
- `npm test`：10/10 通过（官方快照完整性、图标全部来自 `game.gtimg.cn`、阵容引用关系、公告清洗、拼音/首字母搜索、羁绊计算、推荐排序与解释、低血量预警、空输入降级）
- `npm run build` 通过：首页、阵容库、阵容详情、图鉴、推荐、阵容码、公告、收藏、账号、隐私、manifest、API 路由均成功生成
- 生产服务器冒烟：17 个页面路由均返回 200（不存在路径返回 404）
- 接口流程冒烟：邮箱验证码注册/登录 → 收藏同步 → 匿名/账号投票 → 站内消息已读 → 反馈 → 退出登录全部通过
- 受限环境内浏览器内核受沙箱管道的系统级限制，未能启动自动化截图；页面已完成 SSR 渲染、HTML 结构与响应式样式核查

---

## 设计说明

- 品牌与界面为原创「铲奕局」：默认浅色，可在顶栏切换深色模式；不采用营销式大标题、英文小标签、渐变、嵌套胶囊或卡片彩条。
- 外壳对齐对标结构：236px 侧栏、1180px 两栏折叠、820px 移动顶栏与底部 Tab；图鉴拆分为 `/codex/heroes`、`/codex/items`、`/codex/traits`、`/codex/hexes`。
- 棋盘按官方与对标站规范实现：7×4 六边形格、交错行、费用色描边、核心弈子高亮与底部装备图标；阶段切换同时刷新站内羁绊。
- 字体采用系统字体栈：正文 14px、页头 26/700、卡片标题 15/650、阵容卡标题 16/650、移动端表单 16px；阵容码/数字使用等宽与等宽数字特性。
- 悬停与反馈：整卡悬停轻抬；阵容卡/棋盘/图鉴/推荐支持单例富文本提示（英雄/装备/海克斯/羁绊）；Toast 底部居中、2.2 秒；投票、预定、收藏采用先更新后确认/失败回滚。
- 不复制对标站的代码、页面结构、Logo、文案或图标资产。
- 图标全部直接引用腾讯官方 CDN，未在本地重绘或替换为推断图标。
- 搜索与推荐使用本站自写逻辑；推荐权重与阶段路线在界面中标注为算法输出。
