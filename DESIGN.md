# 铲奕局 · 全站设计规范（DESIGN.md）

> 适用范围：`E:\Deepseek\api\金铲铲助手` 全站所有页面、组件、弹窗、移动端与深色模式。
> 视觉基准：新版首页（顶部导航 + 赛季栏 + 精选攻略与公告 + 横向阵容数据表 + 快捷入口 + 页脚）。
> 任何新增页面、功能、组件都必须遵守本文件；如与旧样式文件冲突，以本文件与 `redesign.css`、`unified.css` 为准。

---

## 1. 设计理念

- 关键词：简洁、清爽、精致、专业、高效、层次分明、信息易读。
- 现代轻量化游戏数据工具：保留游戏内容（官方原画、英雄/装备图标、羁绊与海克斯品质色），但使用成熟数据工具的排版与控件。
- 信息优先：先保证可读、可扫、可对比，再考虑装饰。
- 统一但不套模板：每个页面可按功能采用不同内容布局（表格、网格、文章、表单），但颜色、字体、圆角、间距、按钮、卡片、弹窗必须同源。
- **工具定位，辅助决策**：推荐与提示只帮玩家更快看清选项，不替玩家做决定。不因门槛、风险或匹配度低而屏蔽内容或禁止操作（如锁定阵容），把最终取舍留给玩家。
- **一步到位，直达结果**：用户通常一边对局一边单手使用，交互必须简单明确；常用操作一次点击直达结果，尽量少让用户切换页面、展开多层菜单或在多个按钮之间来回跳转。对局中优先保留直接可用的一层操作，复杂设置默认折叠。

### 视觉禁忌

- 不再出现旧版桌面左侧固定导航。
- 不使用厚重阴影、大面积渐变、毛玻璃（精选攻略/详情头图的原画遮罩除外）。
- 不使用过大圆角（卡片 8px、控件 6px）与过多胶囊标签。
- 不嵌套卡片，不为填满空间添加无意义内容。
- 不在每个页面放大型宣传横幅。
- 不改变品牌主色 `#008D77`，不用 Emoji 代替图标，不使用装饰性英文眉题（`.eyebrow` 已全站隐藏）。
- 不为了好看降低信息可读性和操作效率。

### 1.1 品牌资产（2026-12-16 全站更名）

- 站点名称统一为 **铲奕局**；界面、标题、邮件、分享图、PWA 清单不再出现旧名「弈策 / YICE」。
- 原始资产目录：`chanyiju/`；站内资源：
  - 浅色完整 logo：`public/brand/chanyiju.svg`；深色完整 logo：`public/brand/chanyiju-dark.svg`；纯图形：`public/brand/symbol.svg`；应用图标源：`public/brand/app-icon.svg`
  - PWA 图标：`public/icons/icon-192.png`、`public/icons/icon-512.png`
  - favicon：`src/app/icon.svg`；Apple 图标：`src/app/apple-icon.png`
- 使用规则：
  - 顶部导航使用完整 logo，浅色主题用浅色版，`html[data-theme="dark"]` 下用深色版；高度桌面 40px、≤980px 34px、≤820px 30px、≤430px 28px，等比缩放，不拉伸、不改色。
  - 分享图等深色背景场景使用深色完整 logo；应用图标用于 favicon、Apple 图标与 PWA 清单。
  - 技术标识（`yice:*` 本地存储键、`yice-theme`、`yice_session` / `yice_vid` Cookie、`data/yice.db`、`YICE_DB_PATH`）为兼容已有用户数据保留，不属于页面品牌文案。

---

## 2. 主题与 CSS 变量

样式加载顺序（`src/app/layout.tsx`）：

```
globals.css → home.css → lineups.css → codex.css → recommend.css → community.css
→ clean.css → theme.css → shell.css → upgrade.css → redesign.css → unified.css
→ hero-unlock.css → persist.css → compare.css → patches.css → battle-mode.css
→ recommend-v2.css → round2.css → site-account.css → site-nav-app.css → profile-center.css
→ codes-redesign.css
```

- 第二轮新增的图层：`hero-unlock.css`（英雄页需要解锁卡片与解锁条件）、`compare.css`（阵容对比）、`patches.css`（版本解读）、`battle-mode.css`（对局模式弹窗）、`recommend-v2.css`（推荐页快速/进阶重设计）、`round2.css`（图标井、首页细节、移动端安全留白、全站交互收口）。`persist.css` 目前为占位。装备反查功能已整体移除（页面、导航、组件、`reverse.css`、纯函数与单测均删除）。
- 新功能的样式写在对应新图层，通用收口写 `round2.css`；不要改动上述加载顺序。

- `redesign.css`：新版首页与公共外壳（顶部导航、赛季栏、页脚、首页组件、骨架屏）。
- `unified.css`：全站统一层（页面容器、通用控件、各页细节收口）。
- `theme.css`：深浅主题语义变量；默认浅色由 `layout.tsx` 中的内联脚本与 `data-theme="light"` 控制，用户选择持久化在 `localStorage['yice-theme']`（`'dark'` 才进入深色，其余回落到浅色）。

### 2.1 核心颜色（浅色）

| 语义 | 变量 | 数值 |
|---|---|---|
| 页面背景 | `--paper` | `#F6F8FB` |
| 次级底 | `--paper-2` | `#F2F5F9` |
| 内容背景 | `--panel` | `#FFFFFF` |
| 次级面板 | `--panel-2` | `#F8FAFC` |
| 主标题/正文 | `--ink` / `--ink-2` | `#152236` / `#33445C` |
| 次级文字 | `--muted` / `--muted-2` | `#68778C` / `#95A3B6` |
| 分割线 | `--line` / `--line-strong` | `#E3E8EF` / `#CBD5E1` |
| 品牌主色 | `--accent` / `--accent-fill` | `#008D77` |
| 品牌深文字/悬停 | `--accent-dark` / `--accent-fill-hover` | `#00735F` / `#007966` |
| 选中/浅色强调底 | `--accent-soft` | `#DDF4EF` |
| 强调金（主C/收藏） | `--gold` / `--gold-text` | `#C9943C` / `#8A5C17` |
| 警示 | `--signal` | `#D9633C` |

- 功能色仅小面积使用：公告热修浅橙、版本更新浅蓝、评级 S 浅金、A/B/C/D 低饱和淡色、海克斯品质沿用官方白银/黄金/棱彩。
- 深色模式由 `html[data-theme="dark"]` 同一批语义变量控制（`theme.css`），布局结构、圆角、间距不随主题变化。

### 2.2 设计令牌（`unified.css`）

```css
:root {
  --u-radius-card: 8px;      /* 卡片、面板、列表容器、弹窗 */
  --u-radius-control: 6px;   /* 按钮、输入框、搜索框、分段、筛选 chip */
  --u-radius-tag: 4px;       /* 小标签、评级角标、状态徽标 */
  --u-gap-1: 8px;  --u-gap-2: 12px; --u-gap-3: 16px;
  --u-gap-4: 20px; --u-gap-5: 24px; --u-gap-6: 32px;
  --u-title-page: 26px; --u-title-section: 20px; --u-title-card: 16px;
  --u-font-body: 14px; --u-font-small: 12.5px;
  --u-shadow-float: 0 16px 40px rgba(21, 34, 54, 0.16); /* 仅弹层 */
}
```

### 2.3 字号

| 场景 | 字号 | 字重 |
|---|---|---|
| 页面标题 `.page-head h1` | 26px | 700 |
| 首页精选主标题 | 36px（移动 26px） | 800 |
| 模块标题 / 结果头 | 19–22px | 700 |
| 阵容/内容标题 | 16–17px | 600–700 |
| 正文 | 13–14.5px | 400–500 |
| 辅助说明 / 元信息 | 12–13px | 400–500 |

- 字体栈沿用 `--font-sans`：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`。
- 数字、版本号、日期、数量使用等宽/表格数字，避免跳动。

### 2.4 间距

- 页面大模块之间：24–32px（首页实测 24px，内容块 16–20px）。
- 组件/卡片之间：12–20px。
- 卡片内部：16–24px。
- 列表行之间：细分割线 + 10–14px 内边距。

---

## 3. 全站布局

公共外壳在 `src/components/app-shell.tsx`，所有路由（包括子页面、详情页、404）都经它渲染：

```
AppShell
├─ header.site-topnav        桌面端顶部导航，高 76px，白底，底部 1px 分割线（≤820px 隐藏）
├─ div.app-main              主滚动区（独立滚动，内部为纵向 flex）
│  ├─ header.topbar          移动端顶部栏（≤820px 显示）
│  ├─ SeasonBar              赛季信息栏（桌面全站显示；移动端仅首页显示）
│  ├─ main.page-content      业务页面内容（最大宽 1408px，padding 14px 24px 48px）
│  └─ footer.site-footer     单行页脚：声明 + 数据来源 / 腾讯官方资料库 / 意见反馈 / 隐私说明
├─ nav.mobile-tabs           移动端底部 5 Tab（≤820px）
├─ 移动端更多导航面板
├─ TooltipLayer              全站统一 Tooltip
└─ CommandPalette            全站搜索（Ctrl/⌘+K）
```

- 导航高度、位置、内容宽度、背景由 `AppShell` 唯一提供，页面不得自行创建导航。
- 导航高亮通过 `isNavActive(pathname, href)` 自动计算；「游戏图鉴」下拉包含装备合成 / 英雄 / 羁绊 / 海克斯。
- 全站搜索按钮打开现有 `CommandPalette`，支持阵容、英雄、装备、羁绊、海克斯。
- 赛季切换：`SeasonSwitcher` + `SeasonBar`，桌面所有页面可见；移动端非首页由顶栏提供切换。触发器和下拉菜单只显示赛季名称（菜单可保留“当前赛季/历史赛季 · v版本”副文案），不显示 S 编号。
- 页面切换不重建导航；路由级骨架屏为 `src/app/loading.tsx`（`.page-skeleton`）。
- 主题默认浅色，`<html>` 初始 `data-theme="light"` + 内联脚本读取 `yice-theme`，避免闪烁。

### 页面内容宽度约定

| 页面 | 容器 | 最大宽度 |
|---|---|---|
| 首页、官方阵容库、阵容详情、智能推荐、图鉴 | `.page-content` 直接承载 | 1408px |
| 热门阵容码 | `.codes-page` | 1408px（与首页同宽；2026-12-18 重构） |
| 官方公告（公告 / 版本解读） | `.notices-page` | 1080px 居中 |
| 我的收藏 | `.favorites-view` | 1120px 居中 |
| 我的 / 个人中心 | `.me-page` | 1408px（与首页同宽；桌面 69/31 双栏） |
| 站内消息 | `.inbox-page` | 960px 居中 |
| 意见反馈 | `.feedback-page` | 860px 居中 |
| 隐私说明 | `.privacy-page` | 1080px 居中 |
| 阵容对比 | `.compare-page` | 1120px 居中 |

### 响应式断点

| 宽度 | 行为 |
|---|---|
| ≥1440px | 完整桌面布局 |
| 1024–1439px | 收紧导航间距与搜索框；阵容表头像 36px；首页三列仍为 64/36 |
| 821–1023px | 导航精简（搜索/收藏变图标）；阵容表头隐藏，行改为“评级+信息+操作 / 英雄+装备”两行；头像 32–34px |
| ≤820px | 切换移动外壳：隐藏顶栏导航，显示 `topbar` + 底部 5 Tab；首页精选与公告上下排列；表格行三行紧凑排布；快捷入口两列；页脚纵向 |
| ≤430px | 极窄屏进一步收紧（顶栏品牌文字隐藏、搜索等只留图标） |

- 任何宽度都不允许页面或内容区横向溢出（自动化检查项）。
- 移动端长内容（英雄头像行）允许容器内单行横向滚动并隐藏滚动条，不换行、不溢出页面。

---

## 4. 公共组件使用方式

| 组件/功能 | 实现 | 使用规范 |
|---|---|---|
| 顶部导航 | `AppShell` (`src/components/app-shell.tsx`) | 全站唯一，不重复创建；新增一级入口加到 `TOPNAV_PRIMARY` / `CODEX_NAV` |
| 赛季切换 | `SeasonSwitcher` / `SeasonBar` | 不自行改 URL 逻辑，切换走组件 |
| 页面标题 | `.page-head`（h1 + p） | 每页一个 h1；首页 h1 在精选攻略卡内 |
| 返回/面包屑 | `.detail-topline` + `.back-link` | 详情页顶部使用，左侧返回阵容库、右侧赛季与来源 |
| 全站搜索 | `CommandPalette` | 通过顶栏 `.topnav-search` 或 Ctrl/⌘+K 打开 |
| 按钮 | `.btn` / `.btn-primary` / `.btn-sm` / `.icon-action` | 主按钮用于唯一主操作（登录、复制、查看、保存），其余为次级白底按钮；圆角 6px |
| 输入框/搜索 | `.search-box` + `input` | 圆角 6px，聚焦品牌色描边 |
| 分段/标签页 | `.segmented`、`.codex-tabs`、`.home-lineups-tabs` | 圆角 6px/5px；选中态浅绿底 + 品牌深绿字，不用高饱和色块 |
| 筛选器 | `.filter-chip` / `.filter-panel` | 选中 `.is-on`；移动端用 `.filter-summary` 折叠，不得全局强制展开 |
| 下拉选择 | `.season-menu` / `.topnav-dropdown` | 白底、细边、浮动阴影 `--u-shadow-float`；点击外部与 Esc 关闭 |
| 数据表 | `.home-lineup-table` + `.home-lineup-head` + `.home-lineup-row` | 首页与官方阵容库/收藏共用同一行组件样式；列：评级 / 名称+羁绊 / 英雄 / 主C装备 / 操作；行高 84px |
| 评级 | `TierBadge` + `.hl-tier` 覆盖色 | S 浅金、A 淡紫、B 淡蓝、C 灰、D 淡红；深色模式用半透明同色系 |
| 英雄头像 | `GameImage` + `.hl-unit` / `.cost-edge-1..5` | 40px（平板 36/32）圆角 6px，费用色边框，主C金色高亮；必须带 `data-tip="hero:<id>"` |
| 装备图标 | `GameImage` + `.hl-item` | 34px（平板 30–32）圆角 6px；必须带 `data-tip="equip:<id>"` |
| 羁绊标签 | `.trait-chip` / `.trait-card` | 保持游戏羁绊图标与等级色；羁绊页描述关键词 `.trait-kw` 加粗 |
| 收藏/预定 | `LineupCardActions` / `useUserData` | 行内使用 `.hl-actions` 包裹，按钮阻止冒泡；状态来自用户数据上下文 |
| 收藏/预定状态 | `toggleFav` / `togglePlan` / `toggleCodeFav` | 登录用户同步，游客本机保存；不得绕过上下文直接写 localStorage |
| 弹窗 | `.modal-backdrop` + `.modal-card` + `useFocusTrap` | 白底细边圆角 10px 仅弹窗使用；移动端底部 Sheet；Esc/遮罩关闭；焦点锁定 |
| Tooltip | `TooltipLayer` + `data-tip` | 统一由全局层渲染，不在组件内部自建浮层；支持 hero/equip/trait/hex |
| Toast | `useToast()` | 成功/失败/提示统一底部居中；移动端抬到底部导航上方 |
| 空状态 | `.empty-state` | 图标 + 标题 + 说明 + 可选主按钮；白色虚线边卡片，圆角 8px |
| 骨架屏 | `src/app/loading.tsx` + `.page-skeleton` | 路由切换自动展示；新页面长内容可复用 `.skeleton-block` |
| 错误状态 | `error.tsx` / 页面内提示 + 重试按钮 | 加载失败保留上下文并提供重试；公告正文错误有重试 |
| 消息提示 | `.toast` | 文案明确结果，不出现无意义弹层 |
| 分页器 | — | 当前业务均为一次性列表/筛选，无分页；若新增分页统一用 `.segmented` 风格页码 |
| 按钮/图标 | `lucide-react` | 线性图标，尺寸 14–18；不使用 Emoji |

---

## 5. 各页面布局原则

| 路由 | 文件 | 布局要点 |
|---|---|---|
| `/` | `src/app/page.tsx`、`home-hero-carousel.tsx`、`home-lineup-table.tsx` | 赛季栏 → 64/36 双栏（精选轮播 292px / 赛季公告 292px）→ 精选阵容攻略表（筛选 + 5 行 + 查看全部）→ 快捷入口 → 页脚 |
| `/lineups` | `lineups/page.tsx`、`lineup-explorer.tsx` | 页头搜索 → 筛选面板（评级/标签/热门羁绊/仅阵容码）→ 汇总 → 与首页一致的横向阵容表（全量） |
| `/lineups/[season]/[lineup]` | `lineups/[season]/[lineup]/page.tsx` | 返回行 → 深色原画头图（左文右图）→ 左主栏（站位/出装/海克斯等）320px 以上右栏攻略；移动端上下堆叠 |
| `/recommend` | `recommend/page.tsx`、`recommend-workbench.tsx` | 页头操作（范围/新的一局）→ 预定栏 → 移动切换 → 左输入（局面/装备/英雄/海克斯）右结果（结果头、最佳卡、缺口、作战卡、共同需求、候选） |
| `/codes` | `codes/page.tsx`、`codes-explorer.tsx`、`codes/loading.tsx`、`official-codes.tsx` | 1408px：英雄横幅（金克丝原画 + 音乐波形）→ 搜索/评级/只看收藏/排序工具栏 → 阵容码卡片列表（排名、主 C 头像、名称/评级/标签/作者时间、完整英雄头像组、主 C 装备、六位码+复制组合控件、收藏、五档玩家评价、查看阵容）→ 排名说明；移动端为纵向卡片并优先适配单手操作；详见第 11 节 |
| `/notices` | `notices/page.tsx`、`notices-explorer.tsx`、`patches-explorer.tsx` | 居中 1080px：页头标题 + 顶部标签（公告 / 版本解读，默认公告，`?tab=patches` 切换版本解读）→ 公告为 meta（来源/版本/热修/同步）→ 分类+搜索 → 手风琴列表，正文阅读宽度 ≤760px、行高 1.9；版本解读为筛选工具条 → 双列卡片 → 口径说明 |
| `/favorites` | `favorites/page.tsx`、`favorites-view.tsx` | 居中 1120px：页头内 Tab（阵容/预定/阵容码）→ 阵容复用阵容表；阵容码复用热门码卡片/快照卡 |
| `/codex`、`/codex/[tab]` | `codex/page.tsx`、`codex/[tab]/page.tsx`、`codex-explorer.tsx` | 页头（标题+搜索）→ 图鉴 Tab → 工具条 → 内容网格（英雄按费用分组、装备矩阵/列表、羁绊三分组、海克斯品质排序）→ 详情弹窗 |
| `/me` | `me/page.tsx`、`profile-center.tsx`、`profile-favorites.tsx`、`profile-plans.tsx`、`account-dialog.tsx` | 1408px：英雄横幅 + 四个数据入口（同一张卡片）→ 桌面 69/31 双栏（最近收藏/阵容码 ｜ 本局预定 + 开始智能推荐）→ 管理员工具（仅管理员）→ 账号与支持栏；移动端单栏且预定在前；登录/账号设置仍为弹窗 |
| `/inbox` | `inbox-panel.tsx` | 居中 960px：页头 → 消息卡片列表；未登录显示空状态与去登录 |
| `/feedback` | `feedback/page.tsx`、`feedback-form.tsx` | 居中 860px：页头 → 表单卡片（输入框 6px 圆角、主按钮提交） |
| `/privacy` | `privacy/page.tsx` | 居中 1080px：返回链接 → 标题/说明 → 两列要点卡片 → 底部说明 |
| 404 / error | `not-found.tsx`、`error.tsx` | 复用外壳；居中提示 + 返回首页/去阵容库按钮 |
| `/compare` | `compare/page.tsx`、`compare-view.tsx` | 居中 1120px：最多 3 套横向对比表；移动端固定首列、容器内横向滚动；支持替换/移除/清空 |
| `/patches` | `patches/page.tsx` | 旧地址兼容：重定向到 `/notices?tab=patches`（保留合法 `season` 参数） |

---

## 6. 深色模式

- 全部通过语义变量切换，不写两套布局结构。
- 校验对比度：正文 `--ink`、次要 `--muted`、背景 `--paper/--panel` 在深色下沿用 `theme.css` 的暗色定义。
- 首页精选/详情头图始终为深色遮罩 + 白字，不随主题变化。
- 公告热修/版本标签、阵容评级角标在深色下使用半透明同色系背景（见 `redesign.css`、`unified.css`）。
- 主题按钮位于桌面顶栏与移动顶栏；`ThemeToggle` 负责切换并写入 `yice-theme`。

---

## 7. 新增页面 / 组件检查清单

1. 页面内容直接放到 `AppShell` 的 `page-content` 中，不新建导航/侧栏/页脚。
2. 使用语义变量（`var(--panel)`、`var(--line)`、`var(--ink)` 等），禁止硬编码浅色背景或文字色。
3. 容器最大宽度遵循第 3 节约定；列表类页面居中，工具/表格类页面可用满 1408px。
4. 卡片 8px、控件 6px、小标签 4px；不新增圆角 >10px 的常规卡片。
5. 主操作只放一个 `.btn-primary`；行内操作使用 `LineupCardActions` + `.hl-arrow` 模式。
6. 头像/装备/羁绊/海克斯必须使用 `GameImage` 并带 `data-tip`。
7. 弹窗使用 `.modal-backdrop/.modal-card` + `useFocusTrap`，移动端按 Sheet 规则由既有 CSS 处理。
8. 提供加载、空、错误、未登录状态；长列表避免横向溢出。
9. 桌面/移动端均验证：1920、1600、1440、1280、1024、900、768、390px。
10. 新样式优先放入 `src/app/styles/unified.css` 对应分区，避免继续修改旧样式层造成覆盖混乱。第二轮新功能已按模块拆分到 `compare.css` / `patches.css` / `battle-mode.css` / `recommend-v2.css`，通用收口在 `round2.css`；继续新增功能建议沿用同样方式并同步本文件。

---

## 8. 第二轮全站优化补充（2026-12-16）

### 8.1 颜色、图标与对比度
- 官方羁绊图标是白色透明素材：浅色主题不能直接放在白底上。新增变量 `--trait-icon-bg`（浅色 `#33445C`，深色半透明白），用于：
  - 阵容库热门羁绊筛选：`.lineup-explorer .filter-chip .filter-trait-img`（19px 圆形深色图标井，`object-fit: contain`）；
  - 图鉴羁绊卡：`.codex-page .trait-card-icon`；
  - 详情阶段/羁绊标签：`.stage-trait img`。
- 只补背景井，不改官方素材颜色；其它位置（首页精选、详情头图）本身在深色遮罩上，不需要再加底。
- 首页精选轮播遮罩已加深（左侧 0.96 → 右侧 0.04），并给文字加轻微阴影，保证标题/羁绊/按钮在亮色原画上可读。

### 8.2 版本信息口径（全站统一）
| 含义 | 数据来源 | 展示文案 |
|---|---|---|
| 游戏版本 | `season.version` / `lineup.version` | `游戏版本 v19.19.2` |
| 官方阵容资料更新 | `season.lineupTime` / `lineup.time` | `官方阵容资料更新：YYYY-MM-DD` / `攻略更新于 YYYY-MM-DD` |
| 官方棋子/装备数据更新 | `season.chessTime` | `官方棋子/装备数据更新：YYYY-MM-DD` |
| 本机资料库同步时间 | `season.fetchedAt` | `同步于 MM-DD` / `资料库同步于 YYYY-MM-DD` |
| 公告数据同步时间 | `notices.updatedAt` | `公告同步于 M月D日 …` |
| 公告标题里的版本 | `ver` 类公告标题正则 | `最新版本公告 19.1a`（不得写成“当前版本/游戏版本”） |

- 禁止把 `lineup.version` 写成「数据版本」；不再用「官方版本」这种含糊说法。
- 赛季栏、首页、公告页、阵容库、详情页、对局模式均使用同一口径；`SeasonBar` 的 `title` 属性里给出完整的三类更新时间。

### 8.3 状态持久化与导航
- **阵容库 `/lineups`** URL 参数：`season`、`q`、`tier`、`tag`、`trait`、`code=1`、`sort=recent`；默认值不写入。搜索 150ms 防抖；更新用 `window.history.replaceState`，不新增历史、不触发 RSC 往返。赛季切换时保留 `q`/`sort`，`tier`/`tag`/`trait`/`code` 在新赛季无效时自动清理。
- **图鉴 `/codex/[tab]`** URL 参数：`season`、`q`、`focus`（弹窗）、`cost`（英雄）、`itemType`/`itemView=list`（装备）、`augmentLevel`/`onlyRecommended=1`（海克斯）；切换 Tab 时只保留通用 `season`、`q` 与当前 Tab 自身参数。
- **滚动恢复**：记录 `.app-main`（不是 window）的 scrollTop 到 sessionStorage，key 为 `yice:scroll:<pathname?query>`；点击列表行时先同步保存再跳转，避免路由切换时的滚动归位覆盖；返回列表的 80/220/450ms 内二次校正，用户手动滚动即停止校正。
- **浏览器后退/前进**：Next 16 的 history state 含 `renderedSearch`，原生 `replaceState` 写入的筛选 query 在 popstate 时可能被重写。新增 `src/lib/history-entry-search.ts`：用 Navigation API 的当前历史项 key 在 sessionStorage 中记录/找回该历史项的 query（key：`yice:history-search:<scope>`）。列表/图鉴在挂载时和 popstate 时都调用它恢复；新增页面若也用原生 replaceState 保存状态，应复用同一套方案。
- **返回阵容库**：详情页统一使用 `BackToLineups`（`src/components/back-to-lineups.tsx`），从 `yice:lineups:last-search:<slug>` 读取最近一次筛选 query；无记录时回退 `/lineups?season=<slug>`。
- **收藏页**：`LineupExplorer` 传 `syncUrl={false}`，不读写 `/lineups` URL 与滚动记忆，收藏页行为与列表页隔离。

### 8.4 首页与公共组件补充
- 轮播：5.5s 自动播放（悬停/聚焦暂停）；底部圆点、左右箭头、键盘 `←`/`→`；不提供暂停按钮。
  - 自动切换：旧/新画面双层叠放，520ms 平滑淡入淡出（`hero-fade-in` / `hero-fade-out`），旧画面过渡结束后移除，避免切换瞬间露底；
  - 手动切换（左右按钮、键盘方向键、圆点）：按方向位移过渡（`hero-slide-in/out-next/prev`，32px 进入 / 24px 退出，520ms）；
  - 左右按钮保留 `translateY(-50%)` 垂直居中，全局不再对 `button:active` 施加 `transform`，手动切换按压时按钮位置不偏移。
- 首页阵容表新增「最近更新」排序（按官方 `lineup.time` 倒序取 5 套），保留全部 / 新手推荐 / 高手进阶。
- 主C头像：保留费用色边框，再叠加细金色内/外描边 + 右下金色小圆点（`.hl-unit.is-carry`）；普通英雄不加。
- 首页公告：标题下展示官方 `summary` 真实摘要（去掉开头“亲爱的弈士：”，截断 24 字），无摘要时只显示标题；手机端默认只显示最近 2 条，提供「查看更多 N 条」展开（桌面显示 4 条）。
- 预定与收藏：`LineupCardActions` / `LineupActions` 的 `title` 明确区分：预定 =「标记本局要走的阵容，智能推荐可只在预定里看」；收藏 =「保存到我的收藏」。详情页预定按钮文案为「预定本局 / 已预定」。
- `TooltipLayer`：
  - 悬停（鼠标）与点击/轻触（触屏）都可打开；轻触后点击相同元素可关闭，滚动/点击空白消失；
  - 固定定位并按视口四边 clamp，`max-width: min(360px, calc(100vw - 16px))`、`max-height: min(72dvh, 540px)`、内部可滚动；
  - 装备提示补充合成路径的两个散件图标 + 名称（`合成 无用大棒 + 拳套`）；
  - 带 `[data-tip]` 的列表内元素不再触发整行卡片跳转（`AppShell` 的 `onCardClick` 已排除），整行其它位置点击仍可进详情；
  - **不要在同一元素或 `[data-tip]` 的后代上再写原生 `title`**（否则原生浏览器提示会和自定义 Tooltip 同时出现）；需要额外说明时改用 `aria-label`。推荐页英雄/装备/海克斯选择器、同行判断、图鉴羁绊卡、图鉴海克斯卡均已遵循。

### 8.5 智能推荐页（快速 / 进阶）
- 顶部 `快速推荐 / 进阶推荐` 切换；默认快速，UI 模式存 `localStorage['yice:rec:ui:v1']`，也可用 `?mode=quick|advanced` 指定；切换模式不丢已填数据，两模式共用 `RecInput` 与 `rankLineups`。
- 快速模式只展示「我的英雄 / 我的装备 / 我的海克斯」三标签选择器（名称/拼音搜索、英雄费用筛选、图标网格），任意一项即重算；已选条件条常驻并可单项移除/清空手牌。进阶模式保留阶段/回合/等级/金币/血量（默认折叠）、预定阵容（默认紧凑可展开）、挑选预定向导、追三进度、作战卡。
- 桌面：`.rec-workbench.r2-workbench` 为 40/60 两列（`2fr / 3fr`），左列 `position: sticky; top: 12px; max-height: calc(100vh - 100px)` 内部滚动；右列随页面滚动。
- 移动端：`填局面 / 看建议` 切换条吸顶（`top:102px`），已选条件条 `top:152px`；底部固定 `查看推荐结果` 条显示首选名（`bottom: calc(76px + env(safe-area-inset-bottom))`），不压全站底部导航。切回填局面时恢复该面板此前 scrollTop；再次进入看建议恢复上次浏览位置（首次进入滚到结果顶部）。移动端推荐页隐藏 `CompareDock`（避免与底部结果条重叠）。
- 结果区：优先展示 Top3 完整卡片（名称、官方评级、主C与核心装备、英雄组成（已有绿色/缺/关键缺失）、已有成装、可合成装备、关键缺失散件、真实推荐原因、查看详情/预定/对比/收藏/设为当前/查看作战卡）；其余候选可展开。无手牌不出任何百分比，只按官方评级排序并写明「尚未进行个性化匹配」。评分始终来自 `analyzeLineup/rankLineups`。
- 同行判断（仅进阶输入区可编辑，快速模式也应用已保存标记）：`RecInput` 可选字段 `contestedLineupIds?: string[]`（≤4）、`contestedHeroIds?: string[]`（≤5）。惩罚：同行阵容 -0.20；每个被争抢英雄命中 -0.06（上限 -0.30）；单套总折扣上限 -0.50。有手牌时直接扣匹配分；无手牌时 `score` 仍为 `null`，用 `effectiveScore = TIER_RANK[quality] - penalty` 排序。`reasons` 增加 `rival` 类型；`explainCompetitionChange` 对比去标记前后的真实排名变化，`suggestTransitionLineups` 按英雄交集给出至多 3 个转型方向，无变化时明确写「加入标记后排序未变」。

- **专属海克斯门槛排序**：未满足专属海克斯门槛（`augmentGate.gate` 为 `miss` 或 `gone`）的阵容必须保留在结果列表里（不隐藏、不禁止预览或锁定），但排序时排在“无门槛 / 已拿到专属海克斯”的阵容之后，不能占据首位：`rankLineups` 先按门槛分组（0 无门槛或已拿到，1 尚有机会拿到，2 本局已拿不到），组内再按匹配分（无手牌时按官方评级减竞争折扣）→ 官方评级 → `sortId` 排序。同类“条件不满足”的软提示都按此原则处理：降权/后置提示，不硬屏蔽。
- **推荐页对齐与一键锁定（`.yc` 工作台）**：
  - 左右两列顶部卡片顶边必须齐平：左侧“我的手牌”卡片与右侧 `.yc-focus` 卡片从同一 y 开始；右侧顶部标题（官方精选 / 推荐阵容 / 备选预览 / 本局作战卡）放在 `.yc-focus` 卡片内部的 `.yc-focus-head`，不再以独立 header 挂在卡片外。
  - 顶部“本局预定 N/4”按钮保持单行（`inline-flex + nowrap + flex:none`），不被挤成多行。
  - `本局就玩` 只显示文字，不加锁图标；未锁定前不显示锁形标记。
  - 点击 `本局就玩` 后直接显示作战卡（原来的“展开/收起运营路线与追三进度”折叠行已移除），并自动滚动定位到 `.yc-guide`（手机端使用 `scroll-margin-top` 避开吸顶切换条）；重新选择阵容时作战卡随之消失。不要要求用户再点一次展开。
  - `.yc-focus-head` 与头图之间不加分割线；`重新选择阵容 / 回到首选` 使用无边框文本按钮（图标 + 文字 `inline-flex` 单行，悬停浅底）。
  - **桌面端（≥821px）左右列独立滚动**：`.app-main` 在推荐页锁定不整体滚动；`.rec-input-col` 与 `.rec-results-col` 等高、各自 `overflow-y: auto`，左列滚动手牌不影响右列，右列滚动作战卡不影响左列（左列保持不动）。点锁定后的自动定位只作用于右侧滚动区。移动端仍由页面整体滚动（加上吸顶切换条）。
  - **作战卡扁平化**：`.yc-guide` 只作无边框容器，不再套 `panel`；只保留 `.battle-card` 自身一层边框。`.battle-grid`、`.battle-block`、`.battle-phase` 去边框（阶段卡用浅底区分，当前阶段用浅绿底），`.battle-action` 改为左侧 3px 强调线 + 浅色底，`.battle-raw` 去边框，装备行改为行间细分割线而不是一块块小卡片。
  - 英雄头像不再同时带原生 `title` 和 `data-tip`；阵容组成里的英雄头像只保留 `data-tip` 自定义 Tooltip。

### 8.6 阵容对比 /compare
- 入口：阵容库行内 `.lineup-card-actions` 的对比图标、详情页头图操作区的「对比」按钮、推荐 Top3 卡片内的 `CompareButton`；`AppShell` 挂 `CompareDock` 悬浮条（已选 >0 且不在 /compare 时显示）。
- 本地存储 `yice:compare:v1:<seasonSlug>`（阵容 id 数组，最多 3、去重、按赛季隔离）；同页/跨标签页同步。
- 对比字段：评级、难度/标签（只用官方 `tagName`，缺失显示「官方未标注」）、英雄组成（主C金标）、共同英雄（交集）、不同英雄（本套独有）、核心羁绊（生效前 6）、主C装备（board 装备 + carryMain/carryBackup 去重）、共同装备需求（按配方 `item.from` 求所有列共有散件，显示每套最多需要件数）、推荐强化符文（只取 `hexRec`）、成型等级（final 阶段标签解析，失败显示「成型 N 人口」并注明口径）、运营节奏（官方 `dTime` 前 100 字）。
- 每列可 `select` 替换（保持列位置，已在其他列的 id 忽略）与移除；顶部可清空；失效 id 自动忽略并提示。移动端表容器横向滚动，首列 sticky。

### 8.7 对局模式（阵容详情弹窗）
- 详情页头图操作区「对局模式」按钮（`.bm-trigger`）打开 `createPortal` 全屏覆盖层（`role="dialog" aria-label="对局模式"`，z-index 2200，focus trap，Esc/X/遮罩关闭，关闭还原 body overflow）。
- 前期/中期/后期 Tab；棋盘按官方 `stages` 站位（缺失回退 `lineup.board` 并标注），核心英雄/装备/合成路径、推荐强化符文（仅 `hexRec`）、升级节奏、搜牌节点（`parseRollEvents`，默认路线会标注“官方攻略未写明…按常规节奏提示”）、当前阶段操作建议（`analyzeLineup` 按阶段计算）都在一个紧凑面板内，桌面 2 列、移动端单列且站位图与装备优先。
- 不改变路由，退出后详情页状态与滚动位置不变。

### 8.8 版本解读（官方公告页顶部标签）
- 位置：官方公告页 `/notices` 页头标题下方的 `.official-updates-tabs`，两个标签「公告」「版本解读」，默认公告；版本解读地址为 `/notices?tab=patches`，标签保留合法 `season` 参数；旧 `/patches` 地址重定向兼容。
- 纯函数 `extractPatchNotes(notices, season)`：只解析 `ver`/`fix` 公告；按 `——英雄调整/羁绊调整/强化符文调整/装备调整` 及 `【优化与修复】` 分节；实体名精确匹配；只收录带箭头/比例/明确改动表述的行（每实体 ≤6 行）。方向只在文本有明确方向词时判为加强/削弱；数值升降本身不推断方向，无法确认标「调整」；修复需同时包含「修复」和已知实体名。关联官方阵容仅按官方数据计算（英雄登场、装备出现、羁绊激活、符文被推荐），不写强度结论。
- 内容：方向筛选（全部/加强/削弱/调整/修复，带计数）、类型筛选（英雄/装备/羁绊/强化符文）、公告下拉、实体名搜索；每条保留公告标题（链到 `/notices?id=`）、发布时间、官网原文链接、改动原文行与关联官方阵容。meta 行显示条目数、来源公告数与关联赛季（如 `S20 棱彩音乐盛典`）。
- 对齐：两个标签共用同一页头与居中 1080px 容器，页头说明文案为共享文案，正文 `.notices-meta` 与 `.patch-meta` 从相同 x/y 位置开始，切换标签不改变内容起始位置；顶部导航不再保留独立「版本解读」入口。

### 8.9 移动端与全站交互补充
- 移动端：`.app-main` 底部留白 `calc(70px + env(safe-area-inset-bottom))`；`.site-footer` 底部内边距收紧；底部固定元素（推荐结果条、对比 Dock）统一用 76px 安全气泡偏移；首页/顶栏品牌名在 ≤430px 仍显示「铲奕局」。
- 重复信息收口：≤820px 隐藏阵容库 `.explorer-summary`、`.explorer-toolbar .filter-toggle`（只保留 `.filter-summary` 显示条件与数量）与 `.season-bar-right`（来源/同步只保留在页脚或页头）；页脚隐藏「数据来源」标签文字。
- 全站交互统一：`a/button/input/select/textarea/summary/[role=button]` 160ms 过渡；`:focus-visible` 2px 品牌色描边；`button:disabled` / `[aria-disabled=true]` 降低透明度并禁止点击；弹层 `max-height: calc(100dvh - 24px)` + 内部滚动；长阵容名/长英雄名 `overflow-wrap: anywhere`；`prefers-reduced-motion` 关闭动效。
- 骨架屏沿用 `loading.tsx`；新增页面均提供空状态（对比无选择、版本解读无可确认条目、推荐范围内无阵容）。

### 8.10 第二轮检查清单增补
1. 新增带筛选的页面：URL 参数 + 刷新恢复 + `replaceState` 不新增历史 + 浏览器前进/后退恢复（复用 `history-entry-search.ts`）。
2. 白底上出现官方白色羁绊图标时，必须套 `--trait-icon-bg` 图标井。
3. 版本相关文案按 8.2 表格区分含义。
4. 移动端新增固定底部元素必须避开 `mobile-tabs`（bottom ≥ 76px + safe-area），并检查与 `CompareDock` 不重叠。
5. 新增页面/弹层按 1920、1440、1280、768、390、375 宽度在浅色/深色下验证，无页面级横向溢出。
6. 任何“匹配度/竞争/推荐理由”必须能从现有门店算法或官方字段追溯，禁止编造。
7. 新增列表类交互的滚动恢复使用 `.app-main`（不是 window），跳转前同步保存。

---

## 9. 英雄页「需要解锁」信息结构（2026-12-16）

对标 `https://jcc.suishou.icu/#/heroes` 的信息结构与交互，保持简单直接，不新增多层菜单：

- **数据来源**：解锁条件不在腾讯官方 `chess.js` 中，来自第三方整理（金铲铲大数据 jcc.datatft.com，通过 `scripts/build-hero-unlocks.mjs` 映射到官方英雄池 id，输出 `public/data/hero-unlocks.json`）。页面和弹窗必须标注“解锁条件为第三方整理，非腾讯官方资料，以游戏内为准”；只有当前赛季 `mode19-s20` 有数据，旧赛季无数据时保持原有全部英雄视图。
- **英雄页工具栏**：有解锁数据时显示分段筛选 `全部` / `需要解锁 N`（锁图标 + 数量）；`全部` 模式保留原有费用筛选；`需要解锁` 模式隐藏费用筛选，直接展示全部需要解锁的英雄卡。
- **全部视图**：保留原有按费用分组的英雄卡；需要解锁的英雄在头像左上角显示小锁标记（`.hero-lock`），点击仍打开原有英雄详情弹窗。
- **需要解锁视图**：三列卡片（≤1023px 两列、≤640px 单列），每张卡直接包含：
  1. 头像（费用色描边）+ 名称 + `N 费 · 羁绊1 / 羁绊2`；
  2. 解锁条件（锁图标 + 条件原文，`【关键词】` 用品牌色加粗，条件来自 `hero-unlocks.json`）；
  3. `标记本局已解锁` 按钮：点击后变为 `本局已解锁`（浅绿底、`aria-pressed=true`、卡片边框变品牌色），状态按赛季存 `localStorage['yice:hero-unlocked:v1:<seasonSlug>']`，并弹出 Toast。该标记只是本机玩家自己的对局提示，不是账号数据。
  4. 解锁卡片底部显示来源说明（链接到 jcc.datatft.com）。
- **英雄详情弹窗**：打开需要解锁的英雄时，在属性区上方显示同款条件块（“需要解锁：…” + 来源说明），不另外增加按钮或二级页面。
- **URL 状态**：`unlock=1` 作为英雄页筛选参数，与 `q`、`cost` 一起走现有图鉴 URL 同步/刷新/浏览器后退恢复逻辑；`需要解锁` 模式下不写 `cost`。
- **真实费用（7 费）**：官方 `chess.js` 的 `price` 把 4 位英雄记成 5 费，实际为 7 费。`hero-unlocks.json` 同时保存 `cost`（真实费用）与 `slots`；英雄页的费用筛选按钮、分组、卡片角标、解锁卡、详情弹窗依次按真实费用渲染（`7 费英雄 4`：史密奇 / 洛 / 纳什男爵 / 娑娜），`cost=7` 可写入 URL 并在服务端恢复；`cost-7` 使用独立玫红配色（`--cost-color`、`cost-bg-7`、`cost-c7`）。全局英雄悬停提示同样应用该费用覆盖。推荐评分等其它模块仍使用官方 `cost` 字段，不改动算法口径。
- **样式**：全部写在 `src/app/styles/hero-unlock.css`（卡片 8px、按钮 6px、条件文本 12.5px、使用 `--panel/--line/--ink/--ink-2/--muted/--accent/--accent-soft/--gold-text` 语义变量），深浅色均适配。

---

## 10. 个人中心（`/me`，2026-12-18）

以用户提供的深色/浅色设计稿为主要视觉依据，复用现有 `/me` 路由；样式独立写在 `src/app/styles/profile-center.css`（`profile-center.css` 最后加载，`site-account.css`、`site-nav-app.css` 之后），类名统一以 `.pc-` / `.profile-center` 作用域隔离，不改其他页面的布局与视觉。个人中心卡片 12–14px、按钮 6–8px 是本次设计稿明确要求的例外，其余区域继续沿用全站 8px/6px 规范。

### 10.1 入口与结构
- 已登录：桌面顶栏 `.topnav-account-icon` 与移动顶栏 `.topbar-account-user` 均为 `<Link href="/me">`，不再打开账号设置弹窗；在 `/me` 时加 `is-current`，头像增加品牌色细描边（`aria-current="page"`）。
- 未登录：顶栏仍是「登录 / 注册」按钮，打开现有登录弹窗；登录过程中不跳转页面，成功后 `refreshUser()` 即时刷新用户、头像与个人中心；游客的本地收藏、预定与阵容码收藏照常显示。
- 页面结构（不再使用旧 `AccountCenter` / `MeExtras`，两个文件已删除）：
  1. `.pc-profile-card`：`ProfileHero` + `ProfileStats` 合并为一张卡片。
  2. `.pc-main-grid`：最近收藏（阵容 / 阵容码）与「本局预定 + 开始智能推荐」。
  3. `.pc-admin-card`：仅管理员可见的官方数据刷新工具。
  4. `.pc-support`：账号安全 / 意见反馈 / 隐私说明 / 下载安卓 App（App UA 下隐藏）/ 添加到桌面（有 PWA 安装提示时）/ 退出登录或登录。
  5. 退出登录使用站内二次确认弹窗（`.pc-confirm`，ESC/遮罩关闭、焦点锁定、busy 状态）。

### 10.2 英雄横幅与数据入口
- 横幅桌面高 228px、移动 194px，始终为深色；默认背景使用当前赛季官方英雄「金克丝」原画（`splashUrl(season, hero)`，与首页/详情页同一资源规则，缺失时回退首位主 C 原画）；`<img>` 置右 + 左侧深青/深蓝渐变遮罩 + 低透明曲线装饰；图片加载失败保留渐变兜底。禁止使用设计稿截图作背景。
- 头像 110px（移动 72px），沿用 `UserAvatar`（邮箱头像/首字母兜底）；外圈薄荷青细描边，右下绿色在线点。
- 昵称默认「棋逢对手」（未设置昵称时），字号 31px 白色加粗；旁边铅笔图标打开账号设置的「个人资料」分区。
- 邮箱在个人中心只显示脱敏值（`maskEmail`，例如 `14*****78@qq.com`）；v3 账号设置的深色身份头也只显示脱敏邮箱。
- 同步状态来自真实上下文：`syncing` →「正在同步」；否则 `syncError` →「同步失败」；否则 `lastSyncAt` →「已同步」；否则「尚未同步」。同步中图标旋转、按钮禁用并防重复提交。
- 四个数据入口等分排列（桌面图标+标签+数字+箭头，竖向细分隔线；移动四等分上下结构，≤340px 变 2×2）：收藏阵容（当前赛季有效收藏数）、本局预定（N / 4）、收藏阵容码（真实收藏数）、未读消息（`unreadCount`）。链接分别到 `/favorites?season=<slug>&tab=lineups|plans|codes` 与 `/inbox`。

### 10.3 最近收藏与本局预定
- 左侧「最近收藏」默认阵容标签，最多展示最近 3 条有效收藏（`favEntries` 已按收藏时间倒序，按当前赛季阵容过滤）；行内复用官方英雄头像（`.hl-unit` 费用色边框）、主 C 装备（`.hl-item`）与 `TierBadge`；取消收藏只更新状态与数量，不触发行跳转（`data-href` + `stopPropagation`）。
- 阵容码标签最多 3 条：优先匹配当前赛季官方阵容码 `initialCodes`，否则读取本机 `yice:code-cache:v1` 快照；展示名称、相关英雄、码、复制与取消收藏；跨赛季快照只有主 C 信息时展示主 C 头像 + 名称，不编造英雄或码。保留「快照缺失」兜底与对应入口。
- 空状态：阵容 / 阵容码 / 预定均有线性图标、说明与对应入口按钮（阵容库、阵容码页、去预定阵容）。
- 右侧「本局预定」：数量取 `activePlanIds(season.slug)` 中当前赛季有效的 id（最多 4 套，按时间倒序）；卡片 86px，左文右主 C 原画 + 渐变遮罩，展示名称与 3 件主 C 装备；**自然扩展列表，3–4 套全部可见**。底部主按钮「开始智能推荐」链接 `/recommend?season=<slug>&mode=plan`，下方说明数字随实际预定数量变化；无预定时显示空状态并隐藏推荐按钮。
- 推荐页：`RecommendWorkbench` 新增 `initialPlanMode`。仅当 `hydrated && !authLoading` 后读取当前赛季 `activePlanIds`，过滤有效 id 后设置 `plannedLineupIds` 与 `mode: 'plan'`；其他 `RecInput` 字段（英雄、装备、海克斯、阶段、锁定等）保持不变。不得在数据未就绪时误报「还没有预定」；处理只执行一次（ref）。

### 10.4 账号设置弹窗
- 视觉已按 2026-12-18 v3 设计稿统一为「深色身份头 + 三标签页 + 移动端底部抽屉」，详见第 12 节；以下保留数据与交互基线。
- `AccountDialog` 账号模式顶部身份栏展示头像、昵称、脱敏邮箱与「账号设置」标题，三个分区：个人资料（昵称输入、0/12 字数与 2–12 位校验、留空恢复默认昵称）、账号安全（邮箱验证码「使用中」、登录密码「已设置/未设置」；设置/修改密码表单仅在点击后展开，保存后 `refreshUser()`）、数据同步（真实状态、最近同步时间、立即同步按钮）。
- `AuthUiProvider` 的 `openAccount(section?)` 支持 `'profile' | 'security' | 'sync'`；个人中心「账号设置」/铅笔 → `profile`，底部「账号安全」→ `security`。登录弹窗的邮箱验证码、密码登录、ESC、焦点锁定与错误提示均保留。
- `useUserData` 新增：`hasPassword`（来自 `/api/me`）、`syncError`（最近一次同步失败标记）、`syncNow()`（防重复的手动同步）；未改数据库结构。
- 收藏页 `/favorites` 支持 `tab=lineups|plans|codes`（服务端 `initialTab` + 客户端 `replaceState` + `popstate` 读取），刷新、前进/后退都保持正确标签；v3 布局与新增筛选、内嵌评价见第 12 节。

### 10.5 检查清单
1. 勿改其他页面布局/样式；个人中心样式改 `profile-center.css`，热门阵容码样式改 `codes-redesign.css`，收藏/反馈/消息/隐私与账号设置的 v3 样式改 `center-v3.css`；`layout.tsx` 导入顺序保持 `profile-center.css` → `codes-redesign.css` → `center-v3.css` 最后。v3 新选择器和 `.cy-page .lucide-chevron-right` 的显示修正不得扩散到其他页面。
2. 个人中心里所有 `<ChevronRight>` 受旧全局 `.lucide-chevron-right{display:none!important}` 影响；`.profile-center .lucide-chevron-right { display:inline-block!important }` 需要保留，并在 ≤820px 用 `.profile-center .pc-stat-arrow{display:none!important}` 隐藏数据入口箭头。`.cy-page .lucide-chevron-right` 同样在 `center-v3.css` 中单独恢复。
3. 手机端 360/375/390/430、768、1024、1440、1920 无横向溢出；英雄头像行/码行可容器内横向滚动，不撑破页面。
4. 收藏/反馈/消息/隐私与账号设置的 v3 验收脚本为 `research/verify-center-v3.mjs`（接口拦截夹具，写 `research/center-v3-verify/report.json` 与截图），覆盖 360–1920 宽度、深浅主题、空状态、错误态、表单校验、投票回滚。旧 `research/verify-profile-center.mjs` 对应 v3 之前的个人中心基线，其收藏/账号选择器已不适用于当前结构；回归个人中心时优先以新脚本为准。测试不得写入 `data/yice.db`。

---

## 11. 热门阵容码（`/codes`，2026-12-18 重构）

以用户提供的桌面端/移动端深浅色设计稿为主要视觉依据重构；复用 `/me` 的深色英雄横幅、费用色英雄头像、主 C 装备提取与 TooltipLayer 逻辑。样式独立写在 `src/app/styles/codes-redesign.css`（最后加载，作用域 `.codes-page.codes-redesign` / `.codes-explorer.codes-redesign` / `.cc-*`），不影响收藏页与其它页面。页面主体改为 1408px（与首页同宽）。卡片圆角 12px、按钮 6–8px 属本次设计稿明确要求。

### 11.1 入口与组成
- `src/app/codes/page.tsx`：`force-dynamic`；读取 `season/q/tier/fav/sort` 查询参数，调用 `getSeason`、`getSeasonsIndex`、`buildOfficialCodes`、`pickSeasonBannerHero`；`tier`/`sort` 在服务端校验，非法值回退 `all` / `overall`。旧 `page-head` 移除，标题信息由页面内部英雄横幅承担。
- `src/app/codes/loading.tsx`：与真实卡片同尺寸的路由级骨架屏（`.cc-loading`、`.cc-skeleton-hero`、`.cc-skeleton-card`）。
- 页面结构：`CodesHero`（`.cc-hero`）→ `CodesToolbar`（`.cc-toolbar`）→ 卡片列表（`.cc-list` / `.cc-card`）→ 说明栏（`.cc-footer`）。移动端沿用 AppShell 顶栏和底部导航，页面自身不再创建导航。
- 官方无阵容码（当前 `1-s1`）：隐藏工具栏/列表，展示「当前赛季暂未提供官方阵容码」+「查看阵容库」+「切换赛季」下拉（真实赛季列表，不写死固定赛季）。搜索无结果/只看收藏为空分别使用指定文案与「清空搜索与筛选」/「查看全部阵容码」。
- 历史状态：`q`、`tier`、`fav=1`、`sort` 写入 URL（`replaceState` 不增加历史），配合 `history-entry-search.ts` 的 `codes` scope 在刷新、从详情返回、浏览器前进/后退时恢复；`useDebouncedValue(150ms)` 稳定输入后再写入 URL。从详情链接点击前会在捕获阶段再次 `rememberHistorySearch`。

### 11.2 英雄横幅
- 桌面 132px、移动 94px，始终深色；背景为官方金克丝原画（`pickSeasonBannerHero`：优先金克丝，其次最高评级官方阵容主 C，再其次任意有原画的英雄，随赛季数据变化）；图片右侧 + 渐变遮罩 + `mask-image` 左缘渐隐，失败自动落到渐变；中间为自绘 SVG 音乐波形（44 根柱）与流动曲线，低透明度，不遮挡文字。
- 桌面标题「热门阵容码」+ 动态数量标签「官方阵容码 N 套」；移动端显示「N 套官方阵容码」与移动竖排副标题。数量取真实 `initialCodes.length`，不写死。
- 副标题与剪贴板图标提示：复制掌盟阵容码后，在掌上英雄联盟 App 查看并应用。

### 11.3 工具栏
- 搜索：444px×44px（桌面）／整行（移动）；占位「搜阵容名、赛季或阵容码，支持拼音和首字母」；输入有值时显示清空按钮；复用 `textMatches` 并增加英雄名称搜索（子串、去符号子序列、全拼/首字母），保留赛季、阵容码（不区分大小写）搜索。
- 评级：按 `initialCodes` 中实际存在的级别生成「全部 / S 级 / A 级 ...」；没有的级别不显示。
- 只看收藏：真实 checkbox（视觉隐藏 + 自定义方框），复用 `codeFavEntries` / `toggleCodeFav`，支持游客与登录同步；与搜索、评级、排序可组合。
- 排序：按钮 + 自定义 listbox 菜单（Esc/点击外部关闭）；综合排序按服务端综合 `rank`，玩家票数按当前 `total`、官方评级按 `TIER_RANK`、最近更新按 `updatedAt` 倒序，均有稳定次级排序。非综合排序使用当前列表序号（01、02…）并隐藏麦穗，避免误导为综合排名；底部说明随排序切换。
- 筛选不重排 `rank`：综合排序下过滤后的卡片仍显示原始综合名次（1、2、3…）。

### 11.4 阵容码卡片
- 桌面单行网格：排名 58px / 主 C 头像 64px / 信息（最大 280px） / 资产区（`1fr`，英雄组+装备） / 复制组合控件 266px / 收藏 44px；1200–1365px 使用窄桌面尺寸，≤1199px 改为两行（信息+收藏在上，资产+复制在下），≤820px 改为纵向移动布局。所有列的起始位置在不同英雄数量下保持一致。
- 排名：综合排序下前 3 名使用自绘 SVG 麦穗（`cc-rank-1/2/3`，金/银/铜），第 4 名起使用低饱和两位数字（04、05…）；其它排序使用当前序号 `01…` 且无麦穗。
- 主 C 头像使用 `GameImage` + `carryPic/carryName`，失败回退首字母；名称、头像和「查看阵容」都链接到 `/lineups/<seasonSlug>/<lineupId>`。
- 阵容信息：`TierBadge`、17.5px 名称（最多 2 行，title 提供完整标题）、真实 `tagName`（新手推荐薄荷色/高手进阶蓝灰色，其它低饱和）；第二行作者 + 更新日期（`formatTimeText`，不虚构）。
- 英雄组成：由 `buildLineupComposition`（首页、个人中心、阵容码共用）生成**完整**英雄列表（按费用升序稳定排序，保留 `isCarry`）；使用 `.hl-unit` 费用色边框并叠加 `cc-hero-ico` 尺寸；桌面 34px（窄桌面 32px）、移动 24px；保留主 C 金边/圆点；容器内部可横向滚动，不撑破卡片；悬浮复用 `data-tip="hero:<id>"` 的 TooltipLayer。
- 主 C 装备：`carryItemIds` 口径（官方棋盘主 C 装备 + `carryMain` + `carryBackup` 去重后取前 3 件，全部必须在官方 `items` 中存在）；桌面 30px、移动 22px；缺失时显示「暂无装备」，不补造；悬浮 `data-tip="equip:<id>"`。
- 阵容码复制：左侧 `<code>` 显示六位真实码（等宽、20–21px、可手动选择），右侧按钮复制 `formatCodeText(shareCode)`（`【金铲铲】`+短码，官方掌盟口令码格式，不带阵容名）；成功 1.8 秒内切换 CheckCheck +「已复制」+ 浅青成功底色并 Toast「已复制掌盟阵容码，打开掌上英雄联盟 App 查看并应用阵容」；失败保留原状态并提示手动复制；继续使用 `copyText`（Clipboard API + textarea 兜底）。官方数据只提供 6 位掌盟口令码，不能套用长码的 `【阵容码】#名称#实际阵容码` 格式；使用路径是掌上英雄联盟 App，不是游戏内长码导入。
- 收藏：独立星标按钮，调用 `rememberCodeSnapshots` + `toggleCodeFav`；与普通阵容收藏分开存储；收藏/复制/投票都不触发详情跳转。
- 玩家评价：固定 `VOTE_OPTIONS` 五档（夯爆了/顶级/人上人/NPC/拉完了），使用 Flame/Crown/ThumbsUp/Meh/ThumbsDown；默认低饱和按钮 + 对应色调图标；总票数为 0 时五键可点 +「暂无投票」，不渲染进度条/百分比；总票数 > 0 时显示 `verdictFor` 结果、真实人数、各档真实百分比（四舍五入）与细分段比例条，`<details>` 统计入口的 title 与点击弹层列出各档真实票数。选中档位以对应色调高亮并带小勾。复用 `useOfficialCodeVotes` 的乐观更新、逐卡 pending、修改/取消（再次点击提交 `value:null`）、失败回滚与 Toast。
- 排序/搜索/收藏状态不会污染旧 `OfficialCodeCardView`。收藏页 `/favorites` 已于同一日 v3 重构为收藏管理行（阵容/预定/阵容码三标签、内嵌可展开「评价」），不再渲染旧 `OfficialCodeCardView`；热门阵容码页仍只使用 `codes-explorer.tsx` 与 `.cc-*`。

### 11.5 数据扩展
- `OfficialCodeCard` 新增 `heroes: OfficialCodeHero[]`（key、heroId、name、pic、cost、isCarry）与 `items: OfficialCodeItem[]`（id、name、pic）。由服务端 `buildOfficialCodes(season)` 通过 `buildLineupComposition` 一次生成，避免每张卡请求数据；`carryName/carryPic` 等既有字段保持兼容。
- `profile.ts` 抽出 `buildLineupComposition`，并导出 `pickSeasonBannerHero`；`buildProfileSeason` 改为调用后者（当前赛季仍优先金克丝，其它赛季按官方评级回退），不改变个人中心行为。
- 未改投票 API、数据库结构、同步脚本与抓取规则；未引入新依赖。

### 11.6 移动端与响应式
- ≤820px：移动布局，横幅 94px；搜索整行，第二行评级/只看收藏/综合排序；卡片用 grid areas 重排（头像/主信息/收藏 → 英雄+装备 → 复制 → 评价标题/暂无投票/查看阵容 → 五档按钮）；收藏按钮视觉缩小并去掉边框；英雄 24px、装备 22px、复制控件通栏 44px、投票按钮 38px 高；底部为原有 `mobile-tabs`，`app-main` 底部安全留白使最后一张卡可滚到导航上方。
- 360px 下通过 380px 断点进一步缩小头像/字号；测试覆盖 360/375/390/414/430/768/1024/1280/1440/1920，无页面级横向溢出、标题与标签不重叠、按钮文字不被截断。
- 动画 150–220ms；`prefers-reduced-motion` 下关闭过渡/下拉/星星/骨架动画。`cc-hero-ico` 悬停轻微放大；卡片 hover 只变边框，不漂浮。

### 11.7 检查清单
1. 旧全局 `.lucide-chevron-right{display:none!important}` 会影响本页箭头；保留 `.codes-redesign .lucide-chevron-right{display:inline-block!important}`。
2. 收藏页已在 v3 重构中改为 `.cy-page` 收藏管理行，不再使用 `OfficialCodeCardView`；`/favorites` 的实时阵容码行仍通过 `useOfficialCodeVotes` 保留内嵌五档评价、修改、取消与失败回滚（折叠在「评价」按钮中，面板显示档位、票数与占比），完整评价面板与统计仍在 `/codes`。修改 `/codes` 时保持两页投票的独立入口和旧 API 兼容。
3. 新增/修改搜索、排序、卡片组件后，运行 `npm run typecheck`、`npm test`、`npm run build`，并用 `research/verify-codes-redesign.mjs` 验证（投票、收藏、账号同步使用接口拦截夹具，不写数据库）。截图在 `research/codes-redesign-verify/`。
4. 当前官方数据所有阵容码恰好都有 3 件主 C 装备；缺失/不足路径由 `CodeItems` 与 `carryItemIds` 处理，新增测试 `主 C 装备不足三件时按实际数量返回` 覆盖纯函数口径。
5. 不改数据库结构和投票算法；若未来扩展跨赛季快照英雄信息，需另行评审同步/快照结构。

---

## 12. 个人中心相关页 v3 重构（2026-12-18）

视觉依据用户提供的 `E:\GPT\xuanchuansp\chanyiju-center-v3` 设计稿组（桌面/移动、浅色/深色）。范围：`/favorites`（阵容/预定/阵容码，含空态与有数据态）、账号设置弹窗（资料/安全/同步/密码）、`/feedback`、`/inbox`、`/privacy`。复用 AppShell、路由、主题变量、`GameImage`、`TierBadge`、`UserAvatar`、`useFocusTrap`、`useToast`、`useUserData`、`useOfficialCodeVotes` 等；不新增依赖，不改数据库结构、不新增 API 字段。

### 12.1 共享结构与样式
- `src/components/center-hero.tsx`：共享英雄横幅（132px / 移动 94px，始终深色）；收藏页使用当前赛季 `pickSeasonBannerHero` 原画，反馈/消息/隐私使用图标徽章 + 轨道装饰；`CenterHero` 只负责展示，不接管导航。
- `src/app/styles/center-v3.css` 最后由 `layout.tsx` 引入，页面主体样式限定在 `.cy-page` / `.cy-*` / `.cy-account-dialog` 作用域；仅收藏页顶栏激活下划线一条规则作用于 `.site-topnav .topnav-fav.is-active::after`。DOM 仍沿用 AppShell 顶栏、底栏与页脚。桌面主体：收藏页 1408px，反馈/消息/隐私 1200px；移动端 ≤820px。
- 颜色全部使用全站变量（`--paper`、`--panel`、`--ink`、`--muted`、`--line`、`--accent*` 等），深色主题由 `html[data-theme="dark"]` 切换；主按钮、卡片、输入框在深色下均重新验证对比度。
- 恢复 `.cy-page .lucide-chevron-right` 的显示（旧全局隐藏规则），并在移动端沿用安全留白；个人中心相关页的移动底栏「我的」与 `/favorites` 顶栏「我的收藏」显示激活态；`/inbox` 顶栏标题为「消息中心」。

### 12.2 `/favorites`
- 标签：收藏阵容 / 本局预定（最多 4 套）/ 收藏阵容码，保留服务端 `initialTab`、`replaceState` 与 `popstate`；URL 标签在刷新后恢复。
- 顶部横幅展示真实同步状态（同步中/失败/已同步时间）与当前赛季；未登录显示「本机保存」与登录入口；登录后立即同步按钮仍走现有 `syncNow()`。
- 阵容：按收藏时间排序，行内复用主 C 头像、`TierBadge`、羁绊摘要、完整英雄组成与主 C 装备；「预定」/「已预定」与星标即时联动；从空态精选卡片可直接收藏/预定。保留原 `LineupExplorer` 的搜索、评级、标签、羁绊、仅官方阵容码与排序维度，以「筛选」折叠面板呈现；无匹配结果单独给出清空筛选入口。
- 预定：4 槽布局（已用卡+占位卡），取消预定不影响收藏；「开始智能推荐」链接 `/recommend?season=<slug>&mode=plan`；上限仍为 4 套并给出 Toast。
- 阵容码：匹配当前赛季官方阵容码时显示实时行，跨赛季优先读取 `yice:code-cache:v1` 快照；无快照显示缺失说明与取消收藏；复制 `formatCodeText(shareCode)` 的掌盟阵容码并保留已复制状态；实时行保留可展开「评价」（`useOfficialCodeVotes` 五档投票/改票/取消/失败回滚，票数与档位在面板内展示），完整统计仍在 `/codes`；快照与缺失行不提供投票。
- 加载：登录状态读取且无本地数据时显示骨架屏；空状态包括阵容/预定/阵容码三套指定文案、线性图标、真实精选内容（每季节选由当前赛季数据生成，不写死设计稿示例）。
- 移动端：标签/筛选按钮缩为图标；行内英雄头像 31–32px 并保持容器内横向滚动；阵容码行在窄屏下把评价入口收进「查看阵容」下方；360px 无溢出。

### 12.3 账号设置
- 结构：深色身份头（头像、昵称、脱敏邮箱、关闭按钮、轨道装饰）+ 标题「账号设置」+ 三标签 + 内容 + 固定操作底栏；移动端贴底抽屉，最大高度受限且内部滚动。
- 个人资料：`PATCH /api/me { nickname }`，本地 2–12 位校验，`0/12` 计数，留空提交空字符串恢复默认昵称；成功后 `refreshUser()` 刷新头部；失败保留原值并内联提示。
- 账号安全：显示邮箱验证码「使用中」与登录密码「已设置/未设置」；设置/修改密码复用 `POST /api/auth/password { password }`，8–128 位、显示/隐藏切换、成功后 `refreshUser()` 并切回安全页；失败表单不关闭。原有登录弹窗（邮箱验证码/密码登录）结构不变。
- 数据同步：显示真实 `syncing/syncError/lastSyncAt`，最近时间格式为 `MM-DD HH:mm`，三类同步内容与说明保留；「立即同步」调用现有 `syncNow()` 并处理失败状态。
- 入口：个人中心「账号设置」/铅笔进入 `profile`，底部「账号安全」进入 `security`；ESC、关闭按钮、焦点锁定与移动端底部抽屉均可用。

### 12.4 `/feedback`
- `feedback-center.tsx`：共享横幅 + 左表单卡 + 右「怎么描述更清楚？」三条提示与「在哪里看回复？」；已登录给 `/inbox` 入口，未登录提示不关联账号并可打开登录弹窗。
- 表单只提交现有字段 `{ text, contact, route: window.location.pathname }`，不增加分类或任何后端字段；`text` 2–2000 字、`contact` ≤120 字，前端本地校验 + 计数器 + 内联错误；提交中禁用按钮与输入并显示「发送中…」，仅当接口返回成功后才展示成功状态；失败保留内容并提示，双击不会重发。

### 12.5 `/inbox`
- 使用 `GET /api/inbox` 与 `POST /api/inbox/read { ids } | { all: true }`；保留未读圆点/底色、展开正文、全部已读、刷新、站内链接与常用入口。
- 状态：登录状态读取时骨架；首次加载失败错误卡+重试；刷新失败保留旧消息并显示可重试错误条；空消息与无未读分别有空状态；未登录有登录引导。
- 行为：在「未读」筛选下打开未读消息会切回全部并标为已读；标记失败保留未读并提示；全部已读后按钮禁用。
- 移动端：顶栏标题「消息中心」，横幅「站内消息」，刷新文字在窄屏只留图标；适配 360–1920。

### 12.6 `/privacy`
- 五章节：收集哪些信息、不收集的内容、数据如何使用、管理我的数据、第三方服务；桌面左侧目录吸顶 + 联系卡，移动端章节折叠（一次只展开一个）+ 底部「提交反馈」。
- 文案只陈述已核对实现：邮箱与密码哈希、反馈字段、localStorage/sessionStorage 键、匿名投票 Cookie `yice_vid` 365 天、验证码 10 分钟/会话 30 天、过期记录当前无自动清理、无自助注销、Nginx 访问日志与 SQLite 备份由部署运维策略决定、SMTP（当前生产阿里企业邮箱）、QQ/Gravatar 头像、腾讯官方资料库、不接入第三方广告追踪；不写固定保留天数或未实现的自助删除能力。

### 12.7 文件清单
新增：`src/components/center-hero.tsx`、`src/components/feedback-center.tsx`、`src/components/privacy-center.tsx`、`src/app/styles/center-v3.css`。
修改：`src/components/favorites-view.tsx`、`src/components/account-dialog.tsx`、`src/components/feedback-form.tsx`、`src/components/inbox-panel.tsx`、`src/components/app-shell.tsx`、`src/app/favorites/page.tsx`、`src/app/feedback/page.tsx`、`src/app/inbox/page.tsx`、`src/app/privacy/page.tsx`、`src/app/layout.tsx`。
未改 API、数据库结构、同步机制与依赖；反馈字段、`/api/me`、`/api/auth/password`、`/api/sync`、`/api/inbox/read` 的请求/响应保持原样。

### 12.8 验证（2026-12-18）
- `npm run typecheck` 通过；`npm test` 20/20 通过；`npm run build` 通过（Next.js 16.5.2，Turbopack，178 页）。
- 浏览器验收 `research/verify-center-v3.mjs`（Edge 无头，脚本用接口拦截夹具，不写 `data/yice.db`）：**320/320 检查通过，pageErrors=0**。覆盖收藏三标签与空态/有数据/筛选/跨赛季快照/缺失快照/4 套上限/投票与回滚；账号设置昵称、密码、同步、错误态与移动抽屉；反馈校验/提交/失败保留/重置；消息未读、展开、全部已读、刷新失败、首次加载失败、空态与游客；隐私内容事实、目录跳转、移动折叠；360/390/768/1024/1280/1440/1920 六页响应式与深浅主题、既有路由回归。
- 截图在 `research/center-v3-verify/`（含 `w-360/768/1024-*.png`、`account-*.png`、`favorites-*.png`、`dark-mobile-*.png`、`report.json`）与 `research/center-v3-shots/`。
- 与设计稿对照：桌面/移动的深色横幅、三标签、空态、四槽预定、账号弹窗三态、反馈双栏、消息列表与隐私章节结构一致；测试数据用真实账号/本地夹具。
- 本次未提交、未推送、未部署；本地临时验证服务随验证关闭。

### 12.9 已知取舍
- 收藏页的三标签和行结构按设计稿重排；原阵容筛选保留但折叠，原阵容码大卡片改为紧凑行，内嵌评价也折叠到「评价」，面板内显示档位、票数与占比；完整评价面板与统计入口仍在 `/codes`。
- 隐私说明的保存期限仅写到代码可确认的范围（无自动清理/无自助注销），未编造固定清理天数；反馈目前只有站内回复入口，没有自动回复生成。

---

## 13. iPadOS Safari 整行卡片点击约定（2026-12-18）

- **根因**：iPadOS Safari/WebKit 对未被视为可点击或可聚焦的节点（普通 `div`/`article`/`span`）轻触时只派发 `pointerdown → touchstart → pointerup → touchend`，不合成 `click`。全站整行卡片采用 `[data-href]` 加 `AppShell` 的 document 级 click 委托；点击空白、头像、评级徽章等区域时委托回调收不到事件，表现为“点击无反应”。桌面 Chromium 会补发 click，因此既有 Chromium 验收未能发现。
- **约定**：所有依赖整行委托跳转的 `[data-href]` 容器必须带 `tabIndex={0}`，使 WebKit 将其视为可聚焦节点并合成 click；当前已覆盖 `home-lineup-table.tsx`、`lineup-explorer.tsx`、`lineup-card.tsx`、`profile-favorites.tsx`、`favorites-view.tsx` 的阵容行/预定卡/实时阵容码行。键盘 Enter、焦点环、内部按钮/链接与 `[data-tip]` 轻触显示提示的优先级保持不变。
- **验证**：新增 WebKit iPad 触控回归 `research/verify-ipad-touch.mjs`（1024×768、`hasTouch`、`isMobile`、iPad Safari UA），报告 `research/center-v3-verify/ipad-webkit-report.json`；覆盖首页、阵容库、收藏页与个人中心的整行点击、行内按钮防误跳、评价面板和 Tooltip。后续相关改动不能只用 Chromium/Edge 验收。

