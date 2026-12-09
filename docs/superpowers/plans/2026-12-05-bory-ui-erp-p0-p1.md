# Bory-UI ERP 设计系统与采购订单改造（P0 + P1）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 bory-ui 现有 RuoYi 工业风令牌整体切换到文档调色板（#1D4ED8），落地 6 个 Erp 组件、全局键盘流与 DEV 组件预览页，并用采购订单模板页验证“全页编辑 + 单一表格引擎”的完整链路。

**Architecture:** 先重建唯一色源 `tokens.scss` 并同步运行时主题（Element Plus 变量、暗色混合基准、设置面板默认色），再引入组件层（类型 → 适配器 → 表格/布局/查询页/审计/看板），最后改造采购订单：列表页由 `ErpQueryListPage` 包住现有 `DataTable + Pagination`，编辑页走隐藏动态路由 + 全页主从布局，不改后端菜单与权限数据。

**Tech Stack:** Vue 3.5 + TypeScript + Vite 6 + Element Plus 2.14 + Pinia + vue-router 4 + sass-embedded；RuoYi-Vue3 基础工程；无测试框架，不使用任何新 npm 依赖。

**Spec:** `/Users/bennie.zou/Desktop/benerp/bory-ui/docs/superpowers/specs/2026-12-05-bory-ui-erp-refactor-design.md`

## Global Constraints

- 不新增 npm 依赖、不引入测试框架；验证只用 `npm run build:prod` 和浏览器手工检查（仓库无 `tsconfig.json`，`npm run type-check` 不可用，见 ledger R10）。
- 十六进制色值只允许出现在 `src/assets/styles/tokens.scss`；本次改动/新建的组件样式必须引用 `t.$*` 或 `var(--erp-*)`，不得写死色值。
- 暗色模式必须可用：浅色/暗色两套 `--erp-*` 值同时维护，`theme.ts` 暗色混合基准改为新页面底色。
- 不修改后端菜单/权限数据；编辑页只使用 `hidden` 动态路由与前端 `permissions` 过滤。
- 不改动与本计划无关的未提交内容；不执行 `git stash` / `git reset --hard` / `git checkout --`；只有用户明确同意后才可提交，且只提交本计划涉及的文件。
- 不接入 `ErpCodeRuleConfig`；后端没有的审批流/看板接口不得伪造业务 UI（DEV 预览页的 mock 仅限 `/dev/erp-kit`）。
- 保持现有 API 函数签名不变；ERP 组件通过 `src/components/Erp/adapters/` 适配项目接口。
- Element Plus 全局默认尺寸改为 `small`，右上角字体档位（`applyFontSize`）继续生效。
- 所有新建 Vue 文件使用 `<script setup lang="ts">`，沿用项目 2 空格缩进、单引号、无分号风格。
- 交付源码目录：`/Users/bennie.zou/Downloads/src`（`components/Erp/*`、`directives/enterNext.ts`、`composables/useErpHotkeys.ts`）。

---

## File Structure

**Create**

- `src/components/Erp/types/editable-table.ts` — 可编辑表格列/行/物料/库存查询类型
- `src/components/Erp/types/master-detail.ts` — 单据头字段、状态印章类型
- `src/components/Erp/types/query-list.ts` — 查询列表筛选/列/分页类型
- `src/components/Erp/types/audit-timeline.ts` — 审批节点 / 审计日志类型
- `src/components/Erp/types/role-dashboard.ts` — 角色看板 KPI/待办/预警类型
- `src/components/Erp/adapters/materialStock.ts` — 物料分页与批量库存适配器
- `src/components/Erp/MaterialSelectorDialog.vue` — 物料选择弹窗
- `src/components/Erp/ErpEditableTable.vue` — 明细行可编辑表格
- `src/components/Erp/ErpMasterDetailLayout.vue` — 全页单据主从布局
- `src/components/Erp/ErpQueryListPage.vue` — 查询列表页壳（重建于 DataTable + Pagination 之上）
- `src/components/Erp/ErpAuditTimeline.vue` — 审批进度 + 操作审计时间线
- `src/components/Erp/ErpRoleDashboard.vue` — 角色工作台
- `src/directive/common/enterNext.ts` — Enter/Shift+Enter 焦点流转指令
- `src/composables/useErpHotkeys.ts` — Alt+S / Alt+N 全局快捷键
- `src/dev/erp-kit.vue` — DEV 组件预览页
- `src/views/purchase/order/edit.vue` — 采购订单全页编辑器

**Modify**

- `src/assets/styles/tokens.scss` — 文档调色板 + 新密度 + 新语义变量（唯一色源）
- `src/assets/styles/element-overrides.scss` — 主按钮/焦点环/分页/弹窗等对齐新令牌
- `src/assets/styles/layout.scss` — 菜单选中底色改用新语义变量
- `src/utils/theme.ts` — 暗色混合基准 `#0B1220`，柔化基准 `#111C2E`
- `src/utils/echartsTheme.ts` — 图表兜底色值同步新调色板
- `src/store/modules/settings.ts` — 默认/历史主题迁移到 `#1D4ED8`
- `src/layout/components/Settings/index.vue` — 主题预设色更新
- `src/directive/index.ts` — 注册 `v-enter-next`
- `src/main.ts` — Element Plus 默认尺寸 `small`
- `src/permission.ts` — DEV 白名单加入 `/dev/erp-kit`
- `src/router/index.ts` — 新增 DEV 预览路由 + 隐藏采购订单编辑路由
- `src/views/purchase/order/index.vue` — 列表页迁移到 `ErpQueryListPage`

---

## Task 0: 预检与基线（不改代码）

**Files:**
- Read: 仓库 git 状态、基线类型检查

**Interfaces:**
- Consumes: 无
- Produces: 一份“已有未提交改动清单 + 基线错误清单”，供后续任务判断“是否引入了新问题”

- [ ] **Step 1: 记录工作区状态**

Run:
```bash
cd /Users/bennie.zou/Desktop/benerp/bory-ui
git status --porcelain
git log --oneline -5
```

Expected: 能看到已有的字典/资产/站点/编号规则等未提交改动；本计划新建的 `docs/superpowers/plans/` 目录也在未跟踪列表。不得对它们执行 stash、reset、checkout 或删除。

- [ ] **Step 2: 跑基线编译检查**

本仓库没有 `tsconfig.json`，`npm run type-check`（vue-tsc）只会打印帮助并以 1 退出；基线改用生产构建（ledger R10）：

Run:
```bash
npm run build:prod
```

Expected: 记录退出码；后续任务的验收标准是“构建通过且不新增报错”。

- [ ] **Step 3: 确认后端可达性（决定 P1 浏览器验证范围）**

Run:
```bash
curl -s -o /dev/null -w '%{http_code}\n' --max-time 3 http://localhost:8080/
```

Expected: `000`（后端未启动）或某个 HTTP 状态码。若为 `000`，P1 的业务页只做静态检查 + DEV 预览页验证，并在最终汇报里明确“列表/编辑页未连后端实测”。

- [ ] **Step 4: 与用户确认改动边界（提交闸门）**

向用户汇报：已有未提交文件与计划文件是否冲突；本计划只新增 `src/components/Erp/**`、`src/dev/**`、`src/views/purchase/order/edit.vue`，并修改上表列出的配置/样式/两个采购订单文件。说明“除非你明确要求，我不会提交任何文件”。得到确认后再进入 Task 1。

---

## Task 1: 设计令牌与运行时主题重建

**Files:**
- Modify: `src/assets/styles/tokens.scss`（整文件替换）
- Modify: `src/assets/styles/element-overrides.scss`
- Modify: `src/assets/styles/layout.scss:59-74`
- Modify: `src/utils/theme.ts:17-31`
- Modify: `src/utils/echartsTheme.ts:28-57`
- Modify: `src/store/modules/settings.ts:36-39`
- Modify: `src/layout/components/Settings/index.vue:142`

**Interfaces:**
- Consumes: 无
- Produces: SCSS 变量 `$accent-600 = #1D4ED8`、CSS 变量 `--erp-accent/-page-bg/-surface*/-border*/-text*/-success*/-warning*/-danger*/-info*`、新增 `--erp-menu-active-bg`、`--erp-focus-ring`、`--erp-on-accent`、`--erp-overlay`、`--erp-shadow-sm`、`--erp-shadow-lg`，尺寸 `$h-control:28px`、`$h-search:28px`、`$h-compact:24px`、`$row-height:28px`

- [ ] **Step 1: 整文件替换 `tokens.scss`**

用下面内容完整覆盖 `src/assets/styles/tokens.scss`：

```scss
// =============================================================
// tokens.scss —— Bory ERP 设计令牌（唯一色值来源）
// 调色板来源：docs/superpowers/specs/2026-12-05-bory-ui-erp-refactor-design.md
// 页面 <style scoped> 中禁止出现十六进制色值，只能引用本文件
//
// 语义色分两层：
//   1) 中性色与状态色的 SCSS 变量指向 --erp-* CSS 变量，业务样式照原样引用；
//   2) 文件末尾 :root 定义浅色值，html.dark 定义深色值，切主题自动跟随。
// 品牌结构色（$brand-*）与交互色（$accent-*）固定，不随主题翻转。
// =============================================================

// ---------- 品牌 / 结构色（固定） ----------
$brand-900: #0B1220;        // 深色底、遮罩基准
$brand-800: #0F172A;        // 顶栏 / 侧栏
$brand-700: #1E293B;        // 深色 hover
$brand-600: #334155;        // 深色 active / 次级深色

$white: #FFFFFF;            // Sass color.mix 需要编译期颜色（CSS 变量不可用于 mix）

// ---------- 交互色（固定） ----------
$accent-700: #1E40AF;
$accent-600: #1D4ED8;       // 主按钮、链接、focus、选中描边
$accent-500: #3B82F6;
$accent-100: #DBEAFE;
$accent-50:  #EFF6FF;

// ---------- 中性色（随主题翻转） ----------
$page-bg:      var(--erp-page-bg);     // 页面背景 / 标签栏
$surface:      var(--erp-surface);     // 表格、表单、卡片、面板
$surface-2:    var(--erp-surface-2);   // 表头、工具条
$surface-3:    var(--erp-surface-3);   // 行分隔线、浅填充

$border:        var(--erp-border);
$border-strong: var(--erp-border-strong);
$border-light:  var(--erp-border-light);

$text-1: var(--erp-text-1);            // 主文字
$text-2: var(--erp-text-2);            // 次要文字 / 表头
$text-3: var(--erp-text-3);            // 辅助文字
$text-4: var(--erp-text-4);            // 占位 / 禁用

// 强调文字：标题、编码、链接强调
$heading: var(--erp-heading);
$code:    var(--erp-code);
$accent:  var(--erp-accent);

// ---------- 状态色（随主题翻转） ----------
$success: var(--erp-success);
$success-bg: var(--erp-success-bg);
$success-border: var(--erp-success-border);

$warning: var(--erp-warning);
$warning-bg: var(--erp-warning-bg);
$warning-border: var(--erp-warning-border);

$danger: var(--erp-danger);
$danger-bg: var(--erp-danger-bg);
$danger-border: var(--erp-danger-border);

$info: var(--erp-info);
$info-bg: var(--erp-info-bg);
$info-border: var(--erp-info-border);

// ---------- 尺寸规格 ----------
$radius: 3px;               // 常规控件
$radius-sm: 2px;            // 标签、小控件
$radius-card: 4px;          // 卡片、面板、弹窗

$h-control: 28px;           // 标准表单控件
$h-search: 28px;            // 查询条件控件
$h-compact: 24px;           // 表格工具条 / 小型筛选
$h-btn: 28px;

$row-height: 28px;          // 表格行高
$header-height: 32px;       // 表头高度

// 字号：运行时 CSS 变量，随右上角「字体大小」设置切换（见 utils/fontSize.ts）
// 档位：较大 15/13/12 ｜ 默认 13/12/11.5 ｜ 稍小 12/11.5/11
$font-base: var(--erp-font-base, 13px);
$font-sm:   var(--erp-font-sm, 12px);
$font-xs:   var(--erp-font-xs, 11.5px);
$font-mono: ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", monospace;
$font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB",
  "Microsoft YaHei", "Segoe UI", sans-serif;

// ---------- 结构尺寸 ----------
$sidebar-width: 224px;
$navbar-height: 56px;
$tabs-height: 32px;
$menu-1st-height: 36px;
$menu-2nd-height: 34px;

// ---------- 层级 ----------
$z-mask: 700;
$z-loading: 800;

// =============================================================
// 主题变量：浅色（:root）与深色（html.dark）
// 只在这里出现十六进制色值
// =============================================================
:root {
  --erp-page-bg:   #F1F5F9;
  --erp-surface:   #FFFFFF;
  --erp-surface-2: #F8FAFC;
  --erp-surface-3: #E9EEF4;

  --erp-border:        #CBD5E1;
  --erp-border-strong: #94A3B8;
  --erp-border-light:  #E2E8F0;

  --erp-text-1: #0F172A;
  --erp-text-2: #334155;
  --erp-text-3: #64748B;
  --erp-text-4: #94A3B8;

  --erp-heading: #0F172A;
  --erp-code:    #1E3A8A;
  --erp-accent:  #1D4ED8;

  --erp-success:        #059669;
  --erp-success-bg:     #ECFDF5;
  --erp-success-border: #A7F3D0;

  --erp-warning:        #D97706;
  --erp-warning-bg:     #FFFBEB;
  --erp-warning-border: #FDE68A;

  --erp-danger:        #DC2626;
  --erp-danger-bg:     #FEF2F2;
  --erp-danger-border: #FECACA;

  --erp-info:        #1D4ED8;
  --erp-info-bg:     #EFF6FF;
  --erp-info-border: #BFDBFE;

  --erp-row-hover: #F8FAFC;
  --erp-tab-hover: #E2E8F0;
  --erp-mask: rgba(241, 245, 249, .62);
  --erp-scrollbar: #CBD5E1;
  --erp-scrollbar-hover: #94A3B8;

  --erp-menu-active-bg: rgba(29, 78, 216, .18);
  --erp-focus-ring: rgba(29, 78, 216, .15);
  --erp-on-accent: #FFFFFF;
  --erp-overlay: rgba(15, 23, 42, .50);
  --erp-shadow-sm: 0 2px 6px -1px rgba(15, 23, 42, .08);
  --erp-shadow-lg: 0 12px 32px rgba(15, 23, 42, .18);

  // 字号档位默认值（默认档）；较大/稍小由 utils/fontSize.ts 写入 html 根节点
  --erp-font-base: 13px;
  --erp-font-sm:   12px;
  --erp-font-xs:   11.5px;
}

// 深色：深蓝灰底，与侧栏 #0F172A 同一色系，避免纯黑割裂
html.dark {
  --erp-page-bg:   #0B1220;
  --erp-surface:   #111C2E;
  --erp-surface-2: #16233A;
  --erp-surface-3: #1C2A42;

  --erp-border:        #334155;
  --erp-border-strong: #475569;
  --erp-border-light:  #1E293B;

  --erp-text-1: #E2E8F0;
  --erp-text-2: #CBD5E1;
  --erp-text-3: #94A3B8;
  --erp-text-4: #64748B;

  --erp-heading: #F1F5F9;
  --erp-code:    #93C5FD;
  --erp-accent:  #60A5FA;

  --erp-success:        #34D399;
  --erp-success-bg:     rgba(5, 150, 105, .15);
  --erp-success-border: rgba(5, 150, 105, .36);

  --erp-warning:        #FBBF24;
  --erp-warning-bg:     rgba(217, 119, 6, .15);
  --erp-warning-border: rgba(217, 119, 6, .36);

  --erp-danger:        #F87171;
  --erp-danger-bg:     rgba(220, 38, 38, .15);
  --erp-danger-border: rgba(220, 38, 38, .36);

  --erp-info:        #60A5FA;
  --erp-info-bg:     rgba(29, 78, 216, .15);
  --erp-info-border: rgba(29, 78, 216, .36);

  --erp-row-hover: #16233A;
  --erp-tab-hover: #1C2A42;
  --erp-mask: rgba(8, 14, 24, .68);
  --erp-scrollbar: #334155;
  --erp-scrollbar-hover: #475569;

  --erp-menu-active-bg: rgba(59, 130, 246, .20);
  --erp-focus-ring: rgba(96, 165, 250, .22);
  --erp-on-accent: #FFFFFF;
  --erp-overlay: rgba(0, 0, 0, .60);
  --erp-shadow-sm: 0 2px 8px rgba(0, 0, 0, .35);
  --erp-shadow-lg: 0 14px 36px rgba(0, 0, 0, .55);
}
```

- [ ] **Step 2: 对齐 `element-overrides.scss` 的控件高度与注释**

把第 14 行注释改成：

```scss
// 交互主色（文档主色，同时用于按钮与链接）
```

把：

```scss
  --el-component-size-large: 36px;
```

改成：

```scss
  --el-component-size-large: 32px;
```

- [ ] **Step 3: 主按钮改用文档主色**

把第 85-96 行整块：

```scss
// 主按钮：工业深蓝（与链接/focus 用的 primary 区分开）
.el-button--primary {
  --el-button-bg-color: #{t.$brand-800};
  --el-button-border-color: #{t.$brand-800};
  --el-button-hover-bg-color: #{t.$brand-700};
  --el-button-hover-border-color: #{t.$brand-700};
  --el-button-active-bg-color: #{t.$brand-600};
  --el-button-active-border-color: #{t.$brand-600};
  --el-button-disabled-bg-color: #{color.mix(#ffffff, t.$brand-800, 45%)};
  --el-button-disabled-border-color: #{color.mix(#ffffff, t.$brand-800, 45%)};
  font-weight: 500;
}
```

替换成：

```scss
// 主按钮：文档主色 #1D4ED8（hover 提亮、active 压深）
.el-button--primary {
  --el-button-bg-color: #{t.$accent-600};
  --el-button-border-color: #{t.$accent-600};
  --el-button-hover-bg-color: #{t.$accent-500};
  --el-button-hover-border-color: #{t.$accent-500};
  --el-button-active-bg-color: #{t.$accent-700};
  --el-button-active-border-color: #{t.$accent-700};
  --el-button-disabled-bg-color: #{color.mix(t.$white, t.$accent-600, 45%)};
  --el-button-disabled-border-color: #{color.mix(t.$white, t.$accent-600, 45%)};
  font-weight: 500;
}
```

- [ ] **Step 4: 大号按钮与焦点环对齐新令牌**

把：

```scss
.el-button--large { height: 36px; }
```

改成：

```scss
.el-button--large { height: 32px; }
```

把两处（`el-input__wrapper.is-focus...` 与 `.el-select .el-select__wrapper.is-focused`）：

```scss
  box-shadow: 0 0 0 1px t.$accent-600 inset, 0 0 0 2px rgba(40, 120, 168, .12);
```

改成：

```scss
  box-shadow: 0 0 0 1px t.$accent-600 inset, 0 0 0 2px var(--erp-focus-ring);
```

- [ ] **Step 5: 弹窗、遮罩、分页对齐新令牌**

把 `.el-dialog` 中的：

```scss
  box-shadow: 0 12px 32px rgba(19, 36, 52, .18);
```

改成：

```scss
  box-shadow: var(--erp-shadow-lg);
```

把：

```scss
.el-overlay { background-color: rgba(19, 36, 52, .50); }
```

改成：

```scss
.el-overlay { background-color: var(--erp-overlay); }
```

把分页当前页：

```scss
    &.is-active {
      background: t.$brand-800;
      border-color: t.$brand-800;
      color: #fff;
    }
```

改成：

```scss
    &.is-active {
      background: t.$accent-600;
      border-color: t.$accent-600;
      color: var(--erp-on-accent);
    }
```

- [ ] **Step 6: 暗色覆盖对齐新令牌**

把 `html.dark .el-button--primary` 中：

```scss
    --el-button-disabled-bg-color: rgba(40, 120, 168, .32);
    --el-button-disabled-border-color: rgba(40, 120, 168, .32);
```

改成：

```scss
    --el-button-disabled-bg-color: rgba(59, 130, 246, .32);
    --el-button-disabled-border-color: rgba(59, 130, 246, .32);
```

把朴素主按钮的：

```scss
    --el-button-bg-color: rgba(74, 155, 201, .12);
    --el-button-border-color: rgba(74, 155, 201, .40);
```

改成：

```scss
    --el-button-bg-color: rgba(96, 165, 250, .12);
    --el-button-border-color: rgba(96, 165, 250, .40);
```

把：

```scss
  .el-overlay { background-color: rgba(0, 0, 0, .60); }
  .el-dialog { box-shadow: 0 12px 32px rgba(0, 0, 0, .55); }
```

改成：

```scss
  .el-overlay { background-color: var(--erp-overlay); }
  .el-dialog { box-shadow: var(--erp-shadow-lg); }
```

把暗色焦点环：

```scss
    box-shadow: 0 0 0 1px var(--erp-accent) inset, 0 0 0 2px rgba(74, 155, 201, .18);
```

改成：

```scss
    box-shadow: 0 0 0 1px var(--erp-accent) inset, 0 0 0 2px var(--erp-focus-ring);
```

把暗色分页当前页（`var(--erp-accent)` 是亮蓝 #60A5FA，白字对比不足）：

```scss
  .el-pagination .el-pager li.is-active {
    background: var(--erp-accent);
    border-color: var(--erp-accent);
    color: #fff;
  }
```

改成：

```scss
  .el-pagination .el-pager li.is-active {
    background: #{t.$accent-600};
    border-color: #{t.$accent-600};
    color: var(--erp-on-accent);
  }
```

- [ ] **Step 7: 菜单选中底色改用语义变量**

把 `src/assets/styles/layout.scss:59-74` 中的：

```scss
  .el-menu-item.is-active {
    background: rgba(40, 120, 168, .16) !important;
```

改成：

```scss
  .el-menu-item.is-active {
    background: var(--erp-menu-active-bg) !important;
```

- [ ] **Step 8: 更新运行时主题的暗色混合基准**

把 `src/utils/theme.ts`：

```ts
/** 暗色下混色基准 = 页面底色，保证 light-N 逐级贴向背景而不是趋白 */
const DARK_MIX_BASE = '#0E1720'
```

改成：

```ts
/** 暗色下混色基准 = 页面底色，保证 light-N 逐级贴向背景而不是趋白 */
const DARK_MIX_BASE = '#0B1220'
```

把：

```ts
export function softenPrimaryForDark(theme: string): string {
  return mixHexColors(theme, '#16212D', 0.34)
}
```

改成：

```ts
export function softenPrimaryForDark(theme: string): string {
  return mixHexColors(theme, '#111C2E', 0.34)
}
```

- [ ] **Step 9: 同步 ECharts 兜底调色板**

把 `src/utils/echartsTheme.ts` 的 `FALLBACK` 对象整体替换为：

```ts
const FALLBACK: Record<'light' | 'dark', TokenFallback> = {
  light: {
    '--erp-accent': '#1D4ED8',
    '--erp-success': '#059669',
    '--erp-warning': '#D97706',
    '--erp-danger': '#DC2626',
    '--erp-heading': '#0F172A',
    '--erp-code': '#1E3A8A',
    '--erp-text-1': '#0F172A',
    '--erp-text-2': '#334155',
    '--erp-text-3': '#64748B',
    '--erp-surface': '#FFFFFF',
    '--erp-border': '#CBD5E1',
    '--erp-border-strong': '#94A3B8'
  },
  dark: {
    '--erp-accent': '#60A5FA',
    '--erp-success': '#34D399',
    '--erp-warning': '#FBBF24',
    '--erp-danger': '#F87171',
    '--erp-heading': '#F1F5F9',
    '--erp-code': '#93C5FD',
    '--erp-text-1': '#E2E8F0',
    '--erp-text-2': '#CBD5E1',
    '--erp-text-3': '#94A3B8',
    '--erp-surface': '#111C2E',
    '--erp-border': '#334155',
    '--erp-border-strong': '#475569'
  }
}
```

- [ ] **Step 10: 主题设置默认值与历史迁移改为 `#1D4ED8`**

把 `src/store/modules/settings.ts`：

```ts
      // 历史默认值 #409EFF 统一迁移为工业风主色，避免旧 localStorage 覆盖设计令牌
      theme: !storageSetting.theme || String(storageSetting.theme).toUpperCase() === '#409EFF'
        ? '#2878A8'
        : storageSetting.theme,
```

改成：

```ts
      // 历史默认值（Element 蓝 / 旧工业蓝）统一迁移为文档主色，避免旧 localStorage 覆盖设计令牌
      theme: !storageSetting.theme || ['#409EFF', '#2878A8'].includes(String(storageSetting.theme).toUpperCase())
        ? '#1D4ED8'
        : storageSetting.theme,
```

- [ ] **Step 11: 设置面板预设色更新**

把 `src/layout/components/Settings/index.vue:142`：

```ts
const predefineColors = ref<string[]>(["#409EFF", "#ff4500", "#ff8c00", "#ffd700", "#90ee90", "#00ced1", "#1e90ff", "#c71585"])
```

改成：

```ts
const predefineColors = ref<string[]>(["#1D4ED8", "#1E40AF", "#3B82F6", "#059669", "#D97706", "#DC2626", "#0F172A", "#64748B"])
```

- [ ] **Step 12: 验证令牌与运行时引用**

Run:
```bash
npm run build:prod
grep -n "1D4ED8\|0B1220\|111C2E" src/assets/styles/tokens.scss src/utils/theme.ts src/store/modules/settings.ts
grep -n "menu-active-bg\|focus-ring\|on-accent\|erp-overlay" src/assets/styles/tokens.scss src/assets/styles/element-overrides.scss src/assets/styles/layout.scss
```

Expected: 构建退出码 0；新色值与新变量均能命中。

---

## Task 2: 全局键盘流与 Element 默认尺寸

**Files:**
- Create: `src/directive/common/enterNext.ts`
- Modify: `src/directive/index.ts`
- Create: `src/composables/useErpHotkeys.ts`
- Modify: `src/main.ts:83-89`

**Interfaces:**
- Consumes: 无
- Produces: 全局指令 `v-enter-next`（绑定值 `EnterNextOptions | (() => void)`），组合式函数 `useErpHotkeys(options)`（`onSave/onNew/canSave/canNew/extraBindings/allowInInput`）

- [ ] **Step 1: 复制 Enter 焦点流转指令**

Run:
```bash
mkdir -p src/directive/common src/composables
cp /Users/bennie.zou/Downloads/src/directives/enterNext.ts src/directive/common/enterNext.ts
```

Expected: 文件存在，内容包含 `export const vEnterNext` 与 `event.isComposing` 判断（IME 组合输入时不触发）。

- [ ] **Step 2: 注册 `v-enter-next`**

把 `src/directive/index.ts` 改成：

```ts
import { App } from 'vue'
import hasRole from './permission/hasRole'
import hasPermi from './permission/hasPermi'
import copyText from './common/copyText'
import vEnterNext from './common/enterNext'

export default function directive(app: App){
  app.directive('hasRole', hasRole)
  app.directive('hasPermi', hasPermi)
  app.directive('copyText', copyText)
  app.directive('enter-next', vEnterNext)
}
```

- [ ] **Step 3: 复制快捷键组合式函数并补 IME 守卫**

Run:
```bash
cp /Users/bennie.zou/Downloads/src/composables/useErpHotkeys.ts src/composables/useErpHotkeys.ts
```

然后在该文件的 `handleKeyDown` 开头：

```ts
  const handleKeyDown = async (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (!allowInInput && isEditableElement(event.target)) return;
```

改成：

```ts
  const handleKeyDown = async (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (event.isComposing) return;
    if (!allowInInput && isEditableElement(event.target)) return;
```

同时把监听挂载改为幂等 `attach/detach`，并在 `onActivated` / `onDeactivated` 上切换（keep-alive 缓存页不会 unmount，避免 Alt+S 在多页同时触发）。

- [ ] **Step 4: Element Plus 全局默认尺寸改为 small**

把 `src/main.ts`：

```ts
app.use(ElementPlus, {
  locale: locale,
  // 支持 large、default、small
  size: Cookies.get('size') || 'default'
})
```

改成：

```ts
// 顶部同时删除已不再使用的 `import Cookies from 'js-cookie'`
app.use(ElementPlus, {
  locale: locale,
  // ERP 工业风固定紧凑档；右上角「字体大小」只调 --erp-font-*，不反向覆盖 Element 尺寸
  size: 'small'
})
```

- [ ] **Step 5: 验证**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0，无新增错误。`v-enter-next` 尚未被模板使用属正常。

---

## Task 3: Erp 类型与 API 适配器

**Files:**
- Create: `src/components/Erp/types/editable-table.ts`
- Create: `src/components/Erp/types/master-detail.ts`
- Create: `src/components/Erp/types/query-list.ts`
- Create: `src/components/Erp/types/audit-timeline.ts`
- Create: `src/components/Erp/types/role-dashboard.ts`
- Create: `src/components/Erp/adapters/materialStock.ts`

**Interfaces:**
- Consumes: `listMaterial`、`pageStock`、`Material`、`InventoryBalance`、`StockQueryParams`
- Produces: `ErpMaterialItem.baseUnitId?`、`ErpDetailRow.materialId/unitId/unitName?`、`createMaterialFetcher(): (q: ErpMaterialQuery) => Promise<ErpMaterialPageResult>`、`createBatchStockFetcher(): (q: ErpBatchStockQuery) => Promise<ErpBatchStockResult>`

- [ ] **Step 1: 复制 5 个类型文件**

Run:
```bash
mkdir -p src/components/Erp/types src/components/Erp/adapters
cp /Users/bennie.zou/Downloads/src/components/Erp/types/editable-table.ts src/components/Erp/types/
cp /Users/bennie.zou/Downloads/src/components/Erp/types/master-detail.ts src/components/Erp/types/
cp /Users/bennie.zou/Downloads/src/components/Erp/types/query-list.ts src/components/Erp/types/
cp /Users/bennie.zou/Downloads/src/components/Erp/types/audit-timeline.ts src/components/Erp/types/
cp /Users/bennie.zou/Downloads/src/components/Erp/types/role-dashboard.ts src/components/Erp/types/
```

- [ ] **Step 2: 适配 `editable-table.ts` 的字段命名与物料单位**

把：

```ts
export interface ErpMaterialItem {
  id: string | number;
  materialCode: string;
  materialName: string;
  spec?: string;
  unit?: string;
  categoryName?: string;
  warehouseName?: string;
  availableStock: number;
  defaultPrice?: number;
  [key: string]: unknown;
}
```

改成：

```ts
export interface ErpMaterialItem {
  id: string | number;
  materialCode: string;
  materialName: string;
  spec?: string;
  unit?: string;
  /** 基本计量单位 ID（物料主档 baseUnitId） */
  baseUnitId?: string;
  /** 基本计量单位名称（物料主档 baseUnitName） */
  baseUnitName?: string;
  categoryName?: string;
  warehouseName?: string;
  availableStock: number;
  defaultPrice?: number;
  [key: string]: unknown;
}
```

把：

```ts
export interface ErpMaterialQuery {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  categoryCode?: string;
  warehouseCode?: string;
}
```

改成：

```ts
export interface ErpMaterialQuery {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  categoryId?: string;
  warehouseSiteId?: string;
}
```

把：

```ts
export interface ErpBatchStockQuery {
  warehouseCode?: string;
  materialCodes: string[];
  materialIds: Array<string | number>;
}
```

改成：

```ts
export interface ErpBatchStockQuery {
  warehouseSiteId?: string;
  materialCodes: string[];
  materialIds: Array<string | number>;
}
```

把：

```ts
export interface ErpDetailRow {
  _rowId: string;
  materialCode?: string;
  materialName?: string;
  spec?: string;
  unit?: string;
  availableStock?: number;
  quantity?: number;
  unitPrice?: number;
  amount?: number;
  [key: string]: unknown;
}
```

改成：

```ts
export interface ErpDetailRow {
  _rowId: string;
  materialId?: string | number;
  materialCode?: string;
  materialName?: string;
  spec?: string;
  unit?: string;
  unitId?: string;
  unitName?: string;
  availableStock?: number;
  quantity?: number;
  unitPrice?: number;
  amount?: number;
  [key: string]: unknown;
}
```

- [ ] **Step 3: 新建物料 / 库存适配器**

创建 `src/components/Erp/adapters/materialStock.ts`：

```ts
import { listMaterial } from '@/api/material/info'
import { pageStock } from '@/api/inv/stock'
import type { MaterialQueryParams } from '@/types/api/material/info'
import type {
  ErpBatchStockItem,
  ErpBatchStockQuery,
  ErpBatchStockResult,
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery
} from '@/components/Erp/types/editable-table'

/**
 * 物料分页适配器：
 * - 项目 Material 接口无可用库存/默认价，这里显式给 0 / undefined，由表格按仓库再取库存；
 * - 关键字启发式：纯编码字符按 materialCode 查，其余（中文/混合）按 materialName 查。
 */
export function createMaterialFetcher() {
  return async (query: ErpMaterialQuery): Promise<ErpMaterialPageResult> => {
    const params: MaterialQueryParams = {
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
    const keyword = (query.keyword ?? '').trim()
    if (keyword) {
      if (/^[A-Za-z0-9._-]+$/.test(keyword)) params.materialCode = keyword
      else params.materialName = keyword
    }
    if (query.categoryId) params.categoryId = query.categoryId

    const res = await listMaterial(params)
    const list: ErpMaterialItem[] = (res.rows ?? []).map((m) => ({
      id: m.id ?? '',
      materialCode: m.materialCode ?? '',
      materialName: m.materialName ?? '',
      spec: m.specModel,
      unit: m.baseUnitName,
      baseUnitId: m.baseUnitId,
      baseUnitName: m.baseUnitName,
      availableStock: 0
    }))
    return { list, total: res.total ?? 0 }
  }
}

/**
 * 批量库存适配器：
 * 库存分页接口不支持按物料集合过滤，这里按 500 条/页扫描后在客户端按物料聚合。
 * 最多扫描 20 页（10000 行），避免极端情况下无限翻页；超出部分不计入可用量。
 */
export function createBatchStockFetcher() {
  return async (query: ErpBatchStockQuery): Promise<ErpBatchStockResult> => {
    const codeSet = new Set(query.materialCodes)
    const idSet = new Set(query.materialIds.map((id) => String(id)))
    const aggregated = new Map<string, ErpBatchStockItem>()
    const pageSize = 500
    let pageNum = 1
    let total = 0

    do {
      const res = await pageStock({
        pageNum,
        pageSize,
        warehouseSiteId: query.warehouseSiteId,
        onlyInStock: true
      })
      const rows = res.rows ?? []
      total = res.total ?? 0

      for (const row of rows) {
        const idMatched = row.materialId !== undefined && idSet.has(String(row.materialId))
        const codeMatched = row.materialCode !== undefined && codeSet.has(row.materialCode)
        if (!idMatched && !codeMatched) continue

        const key = String(row.materialId ?? row.materialCode ?? '')
        const current = aggregated.get(key)
        const available = Number(row.availableQty ?? 0)
        if (current) {
          current.availableStock += available
        } else {
          aggregated.set(key, {
            materialId: row.materialId,
            materialCode: row.materialCode,
            availableStock: available,
            warehouseName: row.warehouseName
          })
        }
      }
      pageNum += 1
    } while ((pageNum - 1) * pageSize < total && pageNum <= 20)

    return Array.from(aggregated.values())
  }
}
```

- [ ] **Step 4: 验证**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0，无新增错误。若 `MaterialQueryParams` 不含 `categoryId`，按项目实际字段（`categoryId`）修正后重跑。

---

## Task 4: 物料选择器 / 可编辑表格 / 主从布局组件

**Files:**
- Create: `src/components/Erp/MaterialSelectorDialog.vue`
- Create: `src/components/Erp/ErpEditableTable.vue`
- Create: `src/components/Erp/ErpMasterDetailLayout.vue`

**Interfaces:**
- Consumes: Task 3 类型与适配器；`v-enter-next`
- Produces: 三个组件，props/emits/expose 与交付源码一致，唯一命名变化：`warehouseCode → warehouseSiteId`、`categoryCode → categoryId`；`MaterialSelectorDialog` 新增 `showStock?: boolean`（默认 true）

- [ ] **Step 1: 复制三个组件**

Run:
```bash
cp /Users/bennie.zou/Downloads/src/components/Erp/MaterialSelectorDialog.vue src/components/Erp/
cp /Users/bennie.zou/Downloads/src/components/Erp/ErpEditableTable.vue src/components/Erp/
cp /Users/bennie.zou/Downloads/src/components/Erp/ErpMasterDetailLayout.vue src/components/Erp/
```

- [ ] **Step 2: 物料选择器字段重命名**

在 `MaterialSelectorDialog.vue` 内执行替换（Edit 的 `replace_all`）：

1. 把 `warehouseCode` 全部替换为 `warehouseSiteId`（props 定义、默认值、`loadData` 传参各一处）。
2. 把 `categoryCode` 全部替换为 `categoryId`（`query` 初始化、`handleReset`、模板 `v-model` 各一处）。

- [ ] **Step 3: 物料选择器新增库存可见性开关**

在 Props 中：

```ts
  categoryOptions?: ErpSelectOption[];
  warehouseCode?: string;
  multiple?: boolean;
  initialKeyword?: string;
```

改成（注意此时上一步已把 `warehouseCode` 改为 `warehouseSiteId`）：

```ts
  categoryOptions?: ErpSelectOption[];
  warehouseSiteId?: string;
  multiple?: boolean;
  initialKeyword?: string;
  /** 是否展示仓库/可用库存列；采购订单无仓库上下文时传 false */
  showStock?: boolean;
```

在 `withDefaults` 中追加：

```ts
  showStock: true,
```

把模板中的仓库列与可用库存列都加上 `v-if="showStock"`：

```vue
      <el-table-column v-if="showStock" prop="warehouseName" label="仓库" width="110" show-overflow-tooltip />
      <el-table-column v-if="showStock" prop="availableStock" label="可用库存" width="115" align="right">
```

把物料编码单元格：

```vue
          <span class="font-mono font-medium text-slate-900">{{ row.materialCode }}</span>
```

改成：

```vue
          <span class="material-code">{{ row.materialCode }}</span>
```

- [ ] **Step 4: 可编辑表格字段重命名**

在 `ErpEditableTable.vue` 内执行替换（Edit 的 `replace_all`）：

1. `warehouseCode` → `warehouseSiteId`（Props、默认值、emit 负载字段、`effectiveWarehouse` 取值、两处 `fetchBatchStock` / `fetchMaterials` 查询对象、watch getter、模板 `refreshAllStock(...)` 参数）。
2. 模板 `warehouse-code` → `warehouse-site-id`（传给物料选择器）。

- [ ] **Step 5: 可编辑表格在无库存上下文时隐藏库存动作**

把：

```ts
const canRefreshStock = computed(() => Boolean(props.fetchBatchStock || props.fetchMaterials));
```

改成：

```ts
const canRefreshStock = computed(() =>
  Boolean(props.fetchBatchStock || (props.fetchMaterials && props.showAvailableStock))
);
```

- [ ] **Step 6: 物料选择器接入库存开关**

把模板中的：

```vue
      :category-options="materialCategoryOptions"
      :warehouse-code="warehouseCode"
```

改成（注意上一步已把 kebab 改为 `warehouse-site-id`，此处统一为最终形态）：

```vue
      :category-options="materialCategoryOptions"
      :warehouse-site-id="warehouseSiteId"
      :show-stock="showAvailableStock"
```

- [ ] **Step 7: 主从布局支持任意业务表单类型 + Enter 流转**

把 `ErpMasterDetailLayout.vue`：

```ts
export interface ErpMasterFormData { [key: string]: unknown; }
```

改成：

```ts
export interface ErpMasterFormData { [key: string]: any; }
```

把主表表单：

```vue
        <el-form ref="formRef" :model="modelValue" :rules="mergedRules" label-width="92px" label-position="right" size="small" class="erp-compact-grid-form">
```

改成：

```vue
        <el-form ref="formRef" v-enter-next :model="modelValue" :rules="mergedRules" label-width="92px" label-position="right" size="small" class="erp-compact-grid-form">
```

- [ ] **Step 8: 可编辑表格样式去色值**

把 `ErpEditableTable.vue` 的整个 `<style scoped lang="scss">...</style>` 替换为：

```scss
<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-editable-table { border: 1px solid var(--erp-border); border-radius: t.$radius; background-color: var(--erp-surface); }
.erp-table-toolbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px; background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .toolbar-left { display: flex; align-items: center; gap: 8px; }
  .toolbar-right { display: flex; align-items: center; gap: 10px; }
  .refresh-status { font-size: t.$font-sm; font-weight: 500; color: var(--erp-accent); }
  .shortcut-tip { display: inline-flex; align-items: center; gap: 4px; font-size: t.$font-sm; color: var(--erp-text-3); }
}
.tabular-nums { font-variant-numeric: tabular-nums; }
.is-required::before { content: '*'; color: var(--erp-danger); margin-right: 3px; }
.erp-amount-cell { font-weight: 600; color: var(--erp-heading); }
.erp-readonly-cell { color: var(--erp-text-2); }
.erp-stock-cell { font-weight: 600; &.is-stock-ok { color: var(--erp-success); } &.is-stock-shortage, &.is-stock-empty { color: var(--erp-danger); } }
.erp-cell-editor { width: 100%; &.is-invalid :deep(.el-input__wrapper) { box-shadow: 0 0 0 1px var(--erp-danger) inset !important; background-color: var(--erp-danger-bg); } }
.erp-number-input { width: 100%; :deep(.el-input__inner) { text-align: right; } }
:deep(.el-table__cell) { padding: 2px 6px !important; }
:deep(.el-table__footer-wrapper .cell) { font-weight: 600; color: var(--erp-heading); font-variant-numeric: tabular-nums; }
</style>
```

- [ ] **Step 9: 物料选择器样式去色值**

把 `MaterialSelectorDialog.vue` 的整个 `<style scoped lang="scss">...</style>` 替换为：

```scss
<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.filter-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
.footer-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; }
.selected-hint { font-size: t.$font-sm; color: var(--erp-text-3); }
.tabular-nums { font-variant-numeric: tabular-nums; }
.stock-badge { font-weight: 600; &.is-positive { color: var(--erp-success); } &.is-zero { color: var(--erp-danger); } }
.material-code { font-family: t.$font-mono; font-weight: 500; color: var(--erp-heading); }
</style>
```

- [ ] **Step 10: 主从布局样式去色值**

把 `ErpMasterDetailLayout.vue` 的整个 `<style scoped lang="scss">...</style>` 替换为：

```scss
<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-master-detail-layout { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); min-height: 100%; }
.erp-sticky-header {
  position: sticky; z-index: 20; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  min-height: 40px; padding: 5px 10px; background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  box-shadow: var(--erp-shadow-sm);
  .header-left, .header-right, .doc-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .doc-title { font-size: calc(var(--erp-font-base) + 1px); font-weight: 700; color: var(--erp-heading); }
  .doc-no { font-size: t.$font-sm; font-weight: 600; color: var(--erp-info); background-color: var(--erp-info-bg); border: 1px solid var(--erp-info-border); padding: 1px 6px; border-radius: t.$radius-sm; }
}
.erp-status-pill {
  display: inline-flex; align-items: center; height: 20px; padding: 0 7px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm; border: 1px solid transparent;
  &.is-draft { color: var(--erp-text-2); background-color: var(--erp-surface-3); border-color: var(--erp-border); }
  &.is-pending { color: var(--erp-warning); background-color: var(--erp-warning-bg); border-color: var(--erp-warning-border); }
  &.is-approved { color: var(--erp-info); background-color: var(--erp-info-bg); border-color: var(--erp-info-border); }
  &.is-completed { color: var(--erp-success); background-color: var(--erp-success-bg); border-color: var(--erp-success-border); }
  &.is-danger { color: var(--erp-danger); background-color: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
}
.erp-master-section, .erp-detail-section { background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.section-bar {
  display: flex; align-items: center; justify-content: space-between; height: 30px; padding: 0 10px; background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .section-title-group { display: inline-flex; align-items: center; gap: 6px; }
  .section-icon { color: var(--erp-accent); font-size: 14px; }
  .section-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
}
.master-body-wrapper { position: relative; padding: 10px 12px 6px; }
.erp-status-stamp {
  position: absolute; top: 8px; right: 24px; z-index: 5; pointer-events: none; transform: rotate(-14deg); opacity: 0.85; user-select: none;
  .stamp-inner { border: 2px solid currentColor; border-radius: t.$radius; padding: 2px 10px; outline: 1px dashed currentColor; outline-offset: -4px; }
  .stamp-text { font-size: 14px; font-weight: 800; letter-spacing: 2px; line-height: 22px; }
  &.is-draft { color: var(--erp-text-3); } &.is-pending { color: var(--erp-warning); } &.is-approved { color: var(--erp-info); } &.is-completed { color: var(--erp-success); } &.is-danger { color: var(--erp-danger); }
}
.erp-compact-grid-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 12px; }
@media (max-width: 1200px) { .erp-compact-grid-form { grid-template-columns: repeat(2, minmax(0, 1fr)); } .grid-cell { grid-column: span 1 !important; } }
.compact-form-item { margin-bottom: 4px !important; }
.readonly-field-box { width: 100%; min-height: 24px; line-height: 22px; padding: 0 8px; font-size: t.$font-sm; color: var(--erp-text-2); background-color: var(--erp-surface-2); border: 1px solid var(--erp-border-light); border-radius: t.$radius-sm; }
.detail-body-wrapper { padding: 8px 10px 10px; }
.font-mono-code { font-family: t.$font-mono; }
.tabular-nums { font-variant-numeric: tabular-nums; }
.w-full { width: 100%; }
</style>
```

- [ ] **Step 11: 验证**

Run:
```bash
npm run build:prod
grep -rn "warehouseCode\|categoryCode" src/components/Erp
grep -rn "#[0-9A-Fa-f]\{6\}" src/components/Erp --include="*.vue" | grep -v "mock" || true
```

Expected: 构建通过；第一个 grep 无输出；第二个 grep 在三个 Vue 文件中无输出（Task 5/6 组件尚未创建不影响）。

---

## Task 5: 查询列表页壳重建（DataTable + Pagination）

**Files:**
- Create: `src/components/Erp/ErpQueryListPage.vue`（完整新文件）

**Interfaces:**
- Consumes: `DataTable`、`Pagination`、Task 3 `query-list` 类型
- Produces: 组件 `ErpQueryListPage`，props 与交付版一致（新增 `docNoField?: string`），事件 `selection-change/doc-click/drawer-open/drawer-close/query-change`，expose `search/handleReset/openDetailDrawer/closeDetailDrawer`

- [ ] **Step 1: 写入完整组件**

创建 `src/components/Erp/ErpQueryListPage.vue`：

```vue
<script setup lang="ts" generic="T">
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Close, Refresh, Search, Setting } from '@element-plus/icons-vue'
import DataTable from '@/components/DataTable/index.vue'
import Pagination from '@/components/Pagination/index.vue'
import type { ErpColumn, StatusOption, StatusTone } from '@/components/DataTable/types'
import type {
  ErpFilterField,
  ErpListColumn,
  ErpListPageResponse,
  ErpListQueryParams,
  ErpStatusTagConfig
} from './types/query-list'

interface Props {
  title?: string
  storageKey: string
  filterFields?: ErpFilterField[]
  primaryFilterCount?: number
  columns: ErpListColumn[]
  fetchList?: (query: ErpListQueryParams) => Promise<ErpListPageResponse<T>>
  rows?: T[]
  totalCount?: number
  loading?: boolean
  pageSizes?: number[]
  defaultPageSize?: number
  showSelection?: boolean
  showActionColumn?: boolean
  actionColumnWidth?: number | string
  showSummary?: boolean
  drawerTitle?: string
  drawerSize?: string | number
  openDrawerOnDocClick?: boolean
  docNoField?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  filterFields: () => [],
  primaryFilterCount: 3,
  fetchList: undefined,
  rows: () => [],
  totalCount: 0,
  loading: false,
  pageSizes: () => [20, 50, 100, 200],
  defaultPageSize: 20,
  showSelection: true,
  showActionColumn: true,
  actionColumnWidth: 130,
  showSummary: true,
  drawerTitle: '单据详情',
  drawerSize: '76%',
  openDrawerOnDocClick: true,
  docNoField: 'docNo'
})

const emit = defineEmits<{
  (e: 'selection-change', rows: T[]): void
  (e: 'doc-click', row: T, column: ErpListColumn): void
  (e: 'drawer-open', row: T): void
  (e: 'drawer-close'): void
  (e: 'query-change', params: ErpListQueryParams): void
}>()

type ColumnState = { visible: boolean; fixed?: 'left' | 'right' }

const filterModel = ref<Record<string, any>>({})
const pageNum = ref(1)
const pageSize = ref(props.defaultPageSize)
const sortState = ref<{ prop: string; order: 'ascending' | 'descending' | null }>({ prop: '', order: null })
const internalRows = ref<T[]>([])
const internalTotal = ref(0)
const internalLoading = ref(false)
const selectedRows = ref<T[]>([])
const drawerVisible = ref(false)
const activeRow = ref<T | null>(null)
const showAdvanced = ref(false)
const columnPanelVisible = ref(false)
const columnState = ref<Record<string, Partial<ColumnState>>>({})

const COLUMN_TYPE_MAP: Record<NonNullable<ErpListColumn['type']>, ErpColumn['type']> = {
  text: 'text',
  docNo: 'code',
  status: 'status',
  number: 'number',
  money: 'money',
  date: 'date'
}

const TONE_MAP: Record<ErpStatusTagConfig['theme'], StatusTone> = {
  draft: 'mute',
  pending: 'warn',
  approved: 'info',
  completed: 'ok',
  danger: 'bad'
}

function initFilterModel(): void {
  const model: Record<string, any> = {}
  for (const field of props.filterFields) {
    model[field.prop] = field.type === 'daterange' ? [] : undefined
  }
  filterModel.value = model
}

function defaultColumnState(): Record<string, ColumnState> {
  const state: Record<string, ColumnState> = {}
  for (const col of props.columns) {
    state[col.prop] = { visible: col.visible !== false, fixed: col.fixed === 'left' || col.fixed === 'right' ? col.fixed : undefined }
  }
  return state
}

function loadColumnState(): void {
  const state = defaultColumnState()
  try {
    const raw = localStorage.getItem(props.storageKey)
    if (raw) {
      const saved = JSON.parse(raw) as Record<string, Partial<ColumnState>>
      for (const col of props.columns) {
        if (saved[col.prop]) {
          state[col.prop] = {
            visible: saved[col.prop].visible !== false,
            fixed: saved[col.prop].fixed === 'left' || saved[col.prop].fixed === 'right' ? saved[col.prop].fixed : undefined
          }
        }
      }
    }
  } catch {
    // 本地配置损坏时回退默认列状态
  }
  columnState.value = state
}

function persistColumnState(): void {
  try {
    localStorage.setItem(props.storageKey, JSON.stringify(columnState.value))
  } catch {
    // localStorage 不可用时仅保留内存态
  }
}

function setColumnVisible(prop: string, visible: boolean): void {
  const current = columnState.value[prop] ?? {}
  columnState.value = { ...columnState.value, [prop]: { ...current, visible } }
}

function setColumnFixed(prop: string, fixed?: 'left' | 'right'): void {
  const current = columnState.value[prop] ?? { visible: true }
  columnState.value = { ...columnState.value, [prop]: { ...current, fixed } }
}

function resetColumns(): void {
  columnState.value = defaultColumnState()
}

const primaryFilterFields = computed<ErpFilterField[]>(() => {
  const explicit = props.filterFields.filter((field) => field.primary)
  return explicit.length > 0 ? explicit : props.filterFields.slice(0, props.primaryFilterCount)
})

const advancedFilterFields = computed<ErpFilterField[]>(() => {
  const primarySet = new Set(primaryFilterFields.value.map((field) => field.prop))
  return props.filterFields.filter((field) => !primarySet.has(field.prop))
})

const renderedFilterFields = computed<ErpFilterField[]>(() =>
  showAdvanced.value
    ? [...primaryFilterFields.value, ...advancedFilterFields.value]
    : primaryFilterFields.value
)

const visibleColumns = computed<ErpListColumn[]>(() =>
  props.columns.filter((col) => columnState.value[col.prop]?.visible !== false)
)

function toStatusMap(col: ErpListColumn): Record<string | number, StatusOption> | undefined {
  if (!col.statusMap) return undefined
  const map: Record<string | number, StatusOption> = {}
  for (const [key, config] of Object.entries(col.statusMap)) {
    map[key] = { text: config.label, tone: TONE_MAP[config.theme] }
  }
  return map
}

const tableColumns = computed<ErpColumn[]>(() => {
  const cols: ErpColumn[] = visibleColumns.value.map((col) => {
    const fixed = columnState.value[col.prop]?.fixed
    return {
      prop: col.prop,
      label: col.label,
      width: col.width,
      minWidth: col.minWidth,
      align: col.align,
      type: COLUMN_TYPE_MAP[col.type ?? 'text'],
      fixed: fixed === 'left' || fixed === 'right' ? fixed : undefined,
      sortable: col.sortable,
      statusMap: toStatusMap(col)
    }
  })
  cols.unshift({
    prop: '__index',
    label: '序号',
    width: 54,
    type: 'index',
    align: 'center',
    indexBase: (pageNum.value - 1) * pageSize.value
  })
  return cols
})

const displayRows = computed<T[]>(() => (props.fetchList ? internalRows.value : props.rows))
const displayTotal = computed<number>(() => (props.fetchList ? internalTotal.value : props.totalCount || displayRows.value.length))
const displayLoading = computed<boolean>(() => props.loading || internalLoading.value)

const summaryCells = computed(() =>
  visibleColumns.value
    .filter((col) => col.summary === 'sum')
    .map((col) => {
      const total = displayRows.value.reduce((sum, row) => sum + Number((row as any)?.[col.prop] ?? 0), 0)
      return { prop: col.prop, label: col.label, total, precision: col.precision ?? 2, prefix: col.prefix ?? '' }
    })
)

const activeDocNo = computed<string>(() => {
  if (!activeRow.value) return ''
  return String((activeRow.value as any)?.[props.docNoField] ?? '')
})

function fieldWidth(field: ErpFilterField): string {
  if (typeof field.width === 'number') return `${field.width}px`
  return field.width ?? '160px'
}

function buildQueryParams(): ErpListQueryParams {
  const params: Record<string, any> = {
    pageNum: pageNum.value,
    pageSize: pageSize.value
  }
  for (const field of props.filterFields) {
    const value = filterModel.value[field.prop]
    if (field.type === 'daterange') {
      if (Array.isArray(value) && value.length === 2) {
        params[`${field.prop}Start`] = value[0]
        params[`${field.prop}End`] = value[1]
      }
      continue
    }
    if (value === '' || value === null || value === undefined) continue
    params[field.prop] = value
  }
  if (sortState.value.prop && sortState.value.order) {
    params.sortField = sortState.value.prop
    params.sortOrder = sortState.value.order
  }
  return params as ErpListQueryParams
}

function emitQueryChange(): void {
  emit('query-change', buildQueryParams())
}

async function executeFetch(): Promise<void> {
  const fetcher = props.fetchList
  if (!fetcher) return
  internalLoading.value = true
  try {
    const res = await fetcher(buildQueryParams())
    internalRows.value = res.list ?? []
    internalTotal.value = res.total ?? 0
  } catch {
    internalRows.value = []
    internalTotal.value = 0
  } finally {
    internalLoading.value = false
  }
}

function search(): void {
  pageNum.value = 1
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleReset(): void {
  initFilterModel()
  pageNum.value = 1
  sortState.value = { prop: '', order: null }
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleSortChange(payload: { prop: string; order: string | null }): void {
  sortState.value = {
    prop: payload.prop,
    order: payload.order === 'ascending' || payload.order === 'descending' ? payload.order : null
  }
  pageNum.value = 1
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

// 页码/页大小由下方 Pagination 的 v-model 同步，此处仅触发查询；
// 若回写事件载荷，Pagination 内部 clamp 页码时载荷携带旧值，会导致切 pageSize 后页码回弹
function handlePagination(): void {
  emitQueryChange()
  if (props.fetchList) executeFetch()
}

function handleSelectionChange(rows: any[]): void {
  selectedRows.value = rows as T[]
  emit('selection-change', rows as T[])
}

function handleDocNoClick(row: T, column: ErpListColumn): void {
  activeRow.value = row
  emit('doc-click', row, column)
  if (props.openDrawerOnDocClick) drawerVisible.value = true
}

function openDetailDrawer(row: T): void {
  activeRow.value = row
  drawerVisible.value = true
  emit('drawer-open', row)
}

function closeDetailDrawer(): void {
  drawerVisible.value = false
  emit('drawer-close')
}

function resolveStatus(value: unknown, col: ErpListColumn): ErpStatusTagConfig {
  return col.statusMap?.[String(value)] ?? { label: String(value ?? '—'), theme: 'draft' }
}

function formatCellValue(value: unknown, col: ErpListColumn): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  const digits = col.precision ?? (col.type === 'money' ? 2 : undefined)
  const text = digits === undefined
    ? num.toLocaleString('zh-CN')
    : num.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${col.prefix ?? ''}${text}`
}

function formatSummary(value: number, precision: number, prefix: string): string {
  return `${prefix}${value.toLocaleString('zh-CN', { minimumFractionDigits: precision, maximumFractionDigits: precision })}`
}

loadColumnState()
initFilterModel()

watch(columnState, persistColumnState, { deep: true })
watch(() => props.storageKey, loadColumnState)

onMounted(() => {
  if (props.fetchList) executeFetch()
})

defineExpose({ search, handleReset, openDetailDrawer, closeDetailDrawer })
</script>

<template>
  <div class="erp-query-list-page">
    <section class="erp-filter-card">
      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item v-for="field in renderedFilterFields" :key="field.prop" :label="field.label" class="filter-item">
          <el-input
            v-if="field.type === 'text'"
            v-model="filterModel[field.prop]"
            :placeholder="field.placeholder ?? `请输入${field.label}`"
            :style="{ width: fieldWidth(field) }"
            clearable
            @keyup.enter="search"
          />
          <el-input-number
            v-else-if="field.type === 'number'"
            v-model="filterModel[field.prop]"
            :controls="false"
            :style="{ width: fieldWidth(field) }"
            @keyup.enter="search"
          />
          <el-select
            v-else-if="field.type === 'select'"
            v-model="filterModel[field.prop]"
            :placeholder="field.placeholder ?? `请选择${field.label}`"
            :style="{ width: fieldWidth(field) }"
            clearable
            filterable
          >
            <el-option v-for="opt in field.options ?? []" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-date-picker
            v-else-if="field.type === 'daterange'"
            v-model="filterModel[field.prop]"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :style="{ width: fieldWidth(field) }"
          />
          <el-date-picker
            v-else-if="field.type === 'date'"
            v-model="filterModel[field.prop]"
            type="date"
            value-format="YYYY-MM-DD"
            :placeholder="field.placeholder ?? `请选择${field.label}`"
            :style="{ width: fieldWidth(field) }"
          />
        </el-form-item>

        <el-form-item class="filter-actions">
          <el-button type="primary" :icon="Search" @click="search">查询</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
          <el-button v-if="advancedFilterFields.length > 0" link type="primary" @click="showAdvanced = !showAdvanced">
            {{ showAdvanced ? '收起高级' : '高级筛选' }}
            <el-icon><component :is="showAdvanced ? ArrowUp : ArrowDown" /></el-icon>
          </el-button>
        </el-form-item>
      </el-form>
    </section>

    <section class="erp-table-card">
      <div class="erp-list-toolbar">
        <div class="toolbar-left">
          <span class="list-title">{{ title }}</span>
          <span class="list-total tabular-nums">共 {{ displayTotal }} 条</span>
          <slot name="toolbar-left" />
        </div>
        <div class="toolbar-right">
          <slot name="toolbar-right" />
          <el-button size="small" :icon="Setting" @click="columnPanelVisible = true">列设置</el-button>
        </div>
      </div>

      <DataTable
        :columns="tableColumns"
        :data="displayRows"
        :loading="displayLoading"
        :row-height="28"
        :selectable="showSelection"
        :operation-width="actionColumnWidth"
        row-key="id"
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
      >
        <template v-for="col in visibleColumns" :key="col.prop" #[`col-${col.prop}`]="scope">
          <slot :name="`col-${col.prop}`" :row="scope.row" :value="scope.value" :index="scope.index" :column="col">
            <button
              v-if="col.isDocNo || col.type === 'docNo'"
              type="button"
              class="erp-doc-link"
              @click.stop="handleDocNoClick(scope.row, col)"
            >
              {{ scope.value ?? '—' }}
            </button>
            <span v-else-if="col.type === 'status'" class="erp-status-badge" :class="`is-${resolveStatus(scope.value, col).theme}`">
              {{ resolveStatus(scope.value, col).label }}
            </span>
            <span v-else-if="col.type === 'money' || col.type === 'number'" class="tabular-nums" :class="{ 'money-bold': col.type === 'money' }">
              {{ formatCellValue(scope.value, col) }}
            </span>
            <span v-else>{{ scope.value ?? '—' }}</span>
          </slot>
        </template>

        <template v-if="showActionColumn" #operation="{ row }">
          <slot name="row-actions" :row="row" :open-drawer="() => openDetailDrawer(row)">
            <el-button link type="primary" @click="openDetailDrawer(row)">详情</el-button>
          </slot>
        </template>
      </DataTable>

      <div v-if="showSummary && summaryCells.length > 0" class="erp-summary-bar">
        <span class="summary-label">本页合计</span>
        <span v-for="cell in summaryCells" :key="cell.prop" class="summary-cell">
          {{ cell.label }}：
          <strong class="tabular-nums">{{ formatSummary(cell.total, cell.precision, cell.prefix) }}</strong>
        </span>
      </div>

      <div class="erp-pagination-bar">
        <div class="pagination-info">已选 {{ selectedRows.length }} 条</div>
        <Pagination
          v-model:page="pageNum"
          v-model:limit="pageSize"
          :total="displayTotal"
          :page-sizes="pageSizes"
          @pagination="handlePagination"
        />
      </div>
    </section>

    <el-dialog v-model="columnPanelVisible" title="列设置" width="380px" append-to-body>
      <div class="col-setting-list">
        <div v-for="col in columns" :key="col.prop" class="col-setting-row">
          <el-checkbox
            :model-value="columnState[col.prop]?.visible !== false"
            :disabled="columnState[col.prop]?.visible !== false && visibleColumns.length <= 1"
            @update:model-value="(val) => setColumnVisible(col.prop, Boolean(val))"
          >
            {{ col.label }}
          </el-checkbox>
          <div class="fixed-btns">
            <button type="button" class="mini-fixed-btn" :class="{ active: !columnState[col.prop]?.fixed }" @click="setColumnFixed(col.prop)">无</button>
            <button type="button" class="mini-fixed-btn" :class="{ active: columnState[col.prop]?.fixed === 'left' }" @click="setColumnFixed(col.prop, 'left')">左</button>
            <button type="button" class="mini-fixed-btn" :class="{ active: columnState[col.prop]?.fixed === 'right' }" @click="setColumnFixed(col.prop, 'right')">右</button>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="resetColumns">恢复默认</el-button>
        <el-button type="primary" @click="columnPanelVisible = false">完成</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="drawerVisible" :size="drawerSize" :with-header="false" append-to-body destroy-on-close @closed="activeRow = null">
      <div class="drawer-container">
        <div class="drawer-topbar">
          <div class="drawer-title-group">
            <span class="drawer-main-title">{{ drawerTitle }}</span>
            <span v-if="activeDocNo" class="drawer-doc-no">{{ activeDocNo }}</span>
          </div>
          <div class="drawer-topbar-actions">
            <slot name="drawer-header-actions" :row="activeRow" />
            <el-button size="small" :icon="Close" @click="closeDetailDrawer">关闭</el-button>
          </div>
        </div>
        <div class="drawer-content">
          <slot name="drawer" :row="activeRow" />
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-query-list-page { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); }
.erp-filter-card, .erp-table-card { background-color: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.erp-filter-card { padding: 8px 10px 2px; }
.filter-form { display: flex; flex-wrap: wrap; align-items: flex-start; }
.filter-item { margin-right: 10px !important; margin-bottom: 6px !important; }
.filter-actions { margin-bottom: 6px !important; margin-right: 0 !important; }
.erp-list-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px;
  background-color: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .toolbar-left, .toolbar-right { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .list-title { font-size: t.$font-base; font-weight: 700; color: var(--erp-heading); margin-right: 4px; }
  .list-total { font-size: t.$font-sm; color: var(--erp-text-3); }
}
.col-setting-list { max-height: 300px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.col-setting-row { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px; }
.fixed-btns { display: inline-flex; gap: 4px; }
.mini-fixed-btn {
  width: 20px; height: 18px; font-size: t.$font-xs; border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  background: var(--erp-surface); color: var(--erp-text-2); cursor: pointer;
  &.active { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); }
}
.erp-doc-link { padding: 0; border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-sm; font-weight: 600; text-decoration: underline; cursor: pointer; }
.erp-status-badge {
  display: inline-flex; align-items: center; height: 19px; padding: 0 6px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm; border: 1px solid transparent;
  &.is-draft { color: var(--erp-text-2); background: var(--erp-surface-3); border-color: var(--erp-border); }
  &.is-pending { color: var(--erp-warning); background: var(--erp-warning-bg); border-color: var(--erp-warning-border); }
  &.is-approved { color: var(--erp-info); background: var(--erp-info-bg); border-color: var(--erp-info-border); }
  &.is-completed { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
  &.is-danger { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
}
.money-bold { font-weight: 600; color: var(--erp-heading); }
.tabular-nums { font-variant-numeric: tabular-nums; }
.erp-summary-bar {
  display: flex; align-items: center; flex-wrap: wrap; gap: 14px; padding: 5px 10px;
  background: var(--erp-surface-2); border-top: 1px solid var(--erp-border-light); font-size: t.$font-sm; color: var(--erp-text-2);
  .summary-label { font-weight: 600; color: var(--erp-heading); }
  .summary-cell strong { color: var(--erp-heading); }
}
.erp-pagination-bar { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: var(--erp-surface-2); border-top: 1px solid var(--erp-border-light); .pagination-info { font-size: t.$font-sm; color: var(--erp-text-2); } }
.drawer-container { display: flex; flex-direction: column; height: 100%; background: var(--erp-page-bg); }
.drawer-topbar {
  display: flex; align-items: center; justify-content: space-between; height: 42px; padding: 0 14px; background: var(--erp-surface); border-bottom: 1px solid var(--erp-border);
  .drawer-title-group, .drawer-topbar-actions { display: flex; align-items: center; gap: 8px; }
  .drawer-main-title { font-size: calc(var(--erp-font-base) + 1px); font-weight: 700; color: var(--erp-heading); }
  .drawer-doc-no { font-size: t.$font-sm; font-weight: 600; color: var(--erp-info); background: var(--erp-info-bg); padding: 1px 6px; border-radius: t.$radius-sm; }
}
.drawer-content { flex: 1; overflow-y: auto; padding: 10px 12px; }
</style>
```

- [ ] **Step 2: 验证**

Run:
```bash
npm run build:prod
grep -n "#[0-9A-Fa-f]\{6\}" src/components/Erp/ErpQueryListPage.vue || true
```

Expected: 构建通过；grep 无输出。

---

## Task 6: 审批时间线与角色看板组件

**Files:**
- Create: `src/components/Erp/ErpAuditTimeline.vue`
- Create: `src/components/Erp/ErpRoleDashboard.vue`

**Interfaces:**
- Consumes: Task 3 `audit-timeline`、`role-dashboard` 类型；Element Plus 表格
- Produces: 组件 props/emits 与交付源码完全一致；仅样式改为令牌引用

- [ ] **Step 1: 复制两个组件**

Run:
```bash
cp /Users/bennie.zou/Downloads/src/components/Erp/ErpAuditTimeline.vue src/components/Erp/
cp /Users/bennie.zou/Downloads/src/components/Erp/ErpRoleDashboard.vue src/components/Erp/
```

- [ ] **Step 2: 时间线样式去色值**

把 `ErpAuditTimeline.vue` 的整个 `<style scoped lang="scss">...</style>` 替换为：

```scss
<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-audit-timeline { display: flex; flex-direction: column; gap: 8px; }
.audit-section-card { background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.section-header {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; min-height: 32px; padding: 4px 10px;
  background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .header-left, .filter-controls { display: flex; align-items: center; gap: 8px; }
  .section-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
  .section-count { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.approval-flow-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; padding: 10px; }
.approval-node-card {
  border: 1px solid var(--erp-border); border-left-width: 3px; border-radius: t.$radius-sm; padding: 7px 9px; background: var(--erp-surface); cursor: pointer;
  &.is-approved { border-left-color: var(--erp-success); .node-status-pill { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); } }
  &.is-pending { border-left-color: var(--erp-warning); background: var(--erp-warning-bg); .node-status-pill { color: var(--erp-warning); background: var(--erp-warning-bg); border-color: var(--erp-warning-border); } }
  &.is-rejected { border-left-color: var(--erp-danger); .node-status-pill { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); } }
  &.is-skipped, &.is-waiting { border-left-color: var(--erp-border-strong); .node-status-pill { color: var(--erp-text-2); background: var(--erp-surface-3); border-color: var(--erp-border); } }
  .node-top-row, .node-meta-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
  .node-left { display: flex; align-items: center; gap: 6px; }
  .node-step-badge { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; font-size: 10px; font-weight: 700; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-2); }
  .node-name { font-size: t.$font-sm; font-weight: 700; color: var(--erp-text-1); }
  .node-status-pill { font-size: 10px; font-weight: 600; padding: 0 5px; line-height: 16px; border-radius: t.$radius-sm; border: 1px solid transparent; }
  .node-meta-row { font-size: t.$font-xs; color: var(--erp-text-2); }
  .node-time { font-size: t.$font-xs; color: var(--erp-text-3); }
  .node-comment { margin-top: 4px; padding-top: 4px; border-top: 1px dashed var(--erp-border-light); font-size: t.$font-xs; color: var(--erp-text-2); }
}
.empty-audit-box { padding: 20px; text-align: center; font-size: t.$font-sm; color: var(--erp-text-3); }
.timeline-list { padding: 10px 12px; }
.timeline-item { display: flex; gap: 10px; cursor: pointer; &:last-child .axis-line { display: none; } }
.timeline-axis {
  display: flex; flex-direction: column; align-items: center; width: 22px; flex-shrink: 0;
  .axis-dot {
    display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: t.$radius-sm;
    color: var(--erp-on-accent); font-size: t.$font-xs; background: var(--erp-text-3);
    &.cat-approve { background: var(--erp-success); }
    &.cat-reject { background: var(--erp-danger); }
    &.cat-update { background: t.$accent-600; }
    &.cat-create { background: var(--erp-success); }
  }
  .axis-line { flex: 1; width: 1px; min-height: 14px; background: var(--erp-border); margin: 3px 0; }
}
.timeline-content { flex: 1; padding-bottom: 12px; min-width: 0; }
.log-header-line {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;
  .log-title-group, .log-right-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .log-cat-badge {
    font-size: t.$font-xs; font-weight: 700; padding: 1px 6px; border-radius: t.$radius-sm; border: 1px solid transparent;
    &.cat-approve { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
    &.cat-reject { color: var(--erp-danger); background: var(--erp-danger-bg); border-color: var(--erp-danger-border); }
    &.cat-update { color: var(--erp-info); background: var(--erp-info-bg); border-color: var(--erp-info-border); }
    &.cat-create { color: var(--erp-success); background: var(--erp-success-bg); border-color: var(--erp-success-border); }
  }
  .log-operator { font-size: t.$font-sm; font-weight: 600; color: var(--erp-text-1); .operator-role { font-weight: 400; color: var(--erp-text-3); } }
  .source-tag { font-size: 10px; padding: 0 4px; line-height: 16px; color: var(--erp-text-2); background: var(--erp-surface-3); border-radius: t.$radius-sm; }
  .toggle-diff-btn { border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-xs; font-weight: 600; cursor: pointer; padding: 0; }
  .log-time { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.log-remark { margin-top: 4px; font-size: t.$font-sm; color: var(--erp-text-2); }
.field-diff-table {
  margin-top: 6px; border: 1px solid var(--erp-border-light); border-radius: t.$radius-sm; overflow: hidden; font-size: t.$font-xs;
  .diff-thead, .diff-row { display: grid; grid-template-columns: 130px minmax(90px, 1fr) 24px minmax(90px, 1fr); align-items: center; gap: 6px; padding: 4px 8px; }
  .diff-thead { background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light); font-weight: 600; color: var(--erp-text-2); }
  .diff-row { background: var(--erp-surface); border-bottom: 1px solid var(--erp-border-light); &:last-child { border-bottom: none; } }
  .field-name { font-weight: 600; color: var(--erp-text-1); }
  .col-arrow { text-align: center; color: var(--erp-text-3); font-weight: 700; }
  .old-val { color: var(--erp-danger); background: var(--erp-danger-bg); padding: 1px 5px; border-radius: t.$radius-sm; text-decoration: line-through; }
  .new-val { color: var(--erp-success); background: var(--erp-success-bg); padding: 1px 5px; border-radius: t.$radius-sm; font-weight: 600; }
}
.tabular-nums { font-variant-numeric: tabular-nums; }
</style>
```

- [ ] **Step 3: 角色看板样式去色值**

把 `ErpRoleDashboard.vue` 的整个 `<style scoped lang="scss">...</style>` 替换为：

```scss
<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-role-dashboard { display: flex; flex-direction: column; gap: 8px; background-color: var(--erp-page-bg); }
.dashboard-top-bar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px; background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  .role-switcher-group, .role-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .role-label { font-size: t.$font-sm; font-weight: 600; color: var(--erp-text-2); }
  .role-pill-btn {
    display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; font-size: t.$font-sm; color: var(--erp-text-2); background: var(--erp-surface-2); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; cursor: pointer;
    &.is-active { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); font-weight: 600; .role-badge { background: var(--erp-on-accent); color: t.$accent-600; } }
  }
  .role-badge { font-size: 10px; padding: 0 4px; line-height: 15px; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-2); }
}
.erp-panel { background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; }
.panel-header {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; min-height: 32px; padding: 4px 10px; background: var(--erp-surface-2); border-bottom: 1px solid var(--erp-border-light);
  .panel-title-wrap { display: inline-flex; align-items: center; gap: 6px; }
  .alert-icon { color: var(--erp-danger); }
  .panel-title { font-size: t.$font-sm; font-weight: 700; color: var(--erp-heading); }
  .panel-subtitle { font-size: t.$font-xs; color: var(--erp-text-3); }
  .count-chip { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; font-size: t.$font-xs; font-weight: 700; color: var(--erp-info); background: var(--erp-info-bg); border: 1px solid var(--erp-info-border); border-radius: t.$radius-sm; }
}
.quick-actions-grid { display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 10px; }
.quick-action-card {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; font-size: t.$font-sm; border-radius: t.$radius-sm; border: 1px solid var(--erp-border); background: var(--erp-surface); color: var(--erp-text-1); cursor: pointer;
  &.is-primary { background: t.$accent-600; border-color: t.$accent-600; color: var(--erp-on-accent); font-weight: 600; .qa-shortcut { background: var(--erp-on-accent); color: t.$accent-600; } }
  .qa-shortcut { font-size: 10px; padding: 0 4px; line-height: 15px; border-radius: t.$radius-sm; background: var(--erp-surface-3); color: var(--erp-text-3); }
}
.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.kpi-card {
  background: var(--erp-surface); border: 1px solid var(--erp-border); border-top: 3px solid var(--erp-accent); border-radius: t.$radius-sm; padding: 8px 12px;
  &.theme-success { border-top-color: var(--erp-success); } &.theme-warning { border-top-color: var(--erp-warning); } &.theme-danger { border-top-color: var(--erp-danger); }
  .kpi-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
  .kpi-label { font-size: t.$font-xs; font-weight: 600; color: var(--erp-text-3); }
  .kpi-trend {
    font-size: t.$font-xs; font-weight: 600; padding: 0 5px; border-radius: t.$radius-sm;
    &.trend-up { color: var(--erp-success); background: var(--erp-success-bg); }
    &.trend-down { color: var(--erp-warning); background: var(--erp-warning-bg); }
    &.trend-flat { color: var(--erp-text-2); background: var(--erp-surface-3); }
  }
  .kpi-value-row { display: flex; align-items: baseline; gap: 4px; }
  .kpi-value { font-size: 20px; font-weight: 700; line-height: 24px; color: var(--erp-heading); }
  .kpi-unit { font-size: t.$font-xs; color: var(--erp-text-3); }
}
.main-workspace-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.todo-filter-tabs, .alert-switch-group { display: inline-flex; align-items: center; gap: 4px; }
.mini-tab, .alert-tab-btn {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 7px; font-size: t.$font-xs; color: var(--erp-text-2); background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm; cursor: pointer;
  &.is-active { background: var(--erp-info-bg); border-color: var(--erp-accent); color: var(--erp-accent); font-weight: 600; }
}
.doc-link { padding: 0; border: none; background: transparent; color: var(--erp-accent); font-size: t.$font-sm; font-weight: 600; text-decoration: underline; cursor: pointer; }
.urgent-tag { display: inline-block; margin-right: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; line-height: 15px; color: var(--erp-on-accent); background: var(--erp-danger); border-radius: t.$radius-sm; }
.shortage-badge { display: inline-block; padding: 0 5px; font-size: t.$font-xs; font-weight: 700; color: var(--erp-danger); background: var(--erp-danger-bg); border: 1px solid var(--erp-danger-border); border-radius: t.$radius-sm; }
.delivery-day-tag {
  display: inline-flex; align-items: center; gap: 2px; padding: 0 5px; font-size: t.$font-xs; font-weight: 600; border-radius: t.$radius-sm;
  &.is-overdue { color: var(--erp-danger); background: var(--erp-danger-bg); border: 1px solid var(--erp-danger-border); }
  &.is-urgent { color: var(--erp-warning); background: var(--erp-warning-bg); border: 1px solid var(--erp-warning-border); }
  &.is-normal { color: var(--erp-success); background: var(--erp-success-bg); border: 1px solid var(--erp-success-border); }
}
.font-mono-code { font-family: t.$font-mono; }
.tabular-nums { font-variant-numeric: tabular-nums; }
</style>
```

- [ ] **Step 4: 替换看板模板里的 Tailwind 残留类**

`ErpRoleDashboard.vue` 模板中共有 3 处未定义的 Tailwind 工具类，逐个替换：

1. 第 193 行待办面板标题图标：

```vue
<el-icon class="text-blue-700"><Stamp /></el-icon>
```

改成：

```vue
<el-icon class="todo-icon"><Stamp /></el-icon>
```

2. 第 215 行预警面板标题图标：

```vue
<el-icon class="text-red-600"><WarningFilled /></el-icon>
```

改成：

```vue
<el-icon class="alert-icon"><WarningFilled /></el-icon>
```

3. 第 222 行物料编码单元格同时挂载了两个未定义类，去掉 `font-medium` 保留等宽类：

```vue
<span class="font-mono-code font-medium">{{ row.materialCode }}</span>
```

改成：

```vue
<span class="font-mono-code">{{ row.materialCode }}</span>
```

并在 Step 3 写入的样式中补充图标色（放在 `.panel-header` 规则内）：

```scss
  .todo-icon { color: var(--erp-accent); }
  .alert-icon { color: var(--erp-danger); }
```

（Step 3 的样式已含 `.alert-icon`，补充 `.todo-icon` 一行即可，不要重复定义。）

- [ ] **Step 5: 验证**

Run:
```bash
npm run build:prod
grep -rn "#[0-9A-Fa-f]\{6\}" src/components/Erp --include="*.vue" || true
```

Expected: 构建通过；grep 无输出。

---

## Task 7: DEV 组件预览页与免登录路由

**Files:**
- Create: `src/dev/erp-kit.vue`
- Modify: `src/router/index.ts:92-93`
- Modify: `src/permission.ts:15`

**Interfaces:**
- Consumes: 6 个 Erp 组件、`applyFontSize`、`useSettingsStore`
- Produces: DEV-only 路由 `/dev/erp-kit`，不进入生产构建；无需 token/后端

- [ ] **Step 1: 创建预览页**

创建 `src/dev/erp-kit.vue`：

```vue
<script setup lang="ts" name="ErpKitPreview">
import { ElMessage } from 'element-plus'
import { Moon, Sunny } from '@element-plus/icons-vue'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import ErpMasterDetailLayout from '@/components/Erp/ErpMasterDetailLayout.vue'
import ErpEditableTable from '@/components/Erp/ErpEditableTable.vue'
import MaterialSelectorDialog from '@/components/Erp/MaterialSelectorDialog.vue'
import ErpAuditTimeline from '@/components/Erp/ErpAuditTimeline.vue'
import ErpRoleDashboard from '@/components/Erp/ErpRoleDashboard.vue'
import { applyFontSize } from '@/utils/fontSize'
import useSettingsStore from '@/store/modules/settings'
import useAppStore from '@/store/modules/app'
import type { ErpListColumn, ErpFilterField, ErpListRow } from '@/components/Erp/types/query-list'
import type { ErpHeaderField } from '@/components/Erp/types/master-detail'
import type {
  ErpDetailRow,
  ErpEditableColumn,
  ErpMaterialItem,
  ErpMaterialPageResult,
  ErpMaterialQuery,
  ErpBatchStockQuery,
  ErpBatchStockResult
} from '@/components/Erp/types/editable-table'
import type { ErpApprovalNode, ErpAuditLogItem } from '@/components/Erp/types/audit-timeline'
import type { ErpDashboardPayload, ErpQuickActionItem } from '@/components/Erp/types/role-dashboard'

const settingsStore = useSettingsStore()
const fontTier = ref<'large' | 'default' | 'small'>('default')

function toggleTheme(): void {
  settingsStore.toggleTheme()
}

function changeFontTier(tier: 'large' | 'default' | 'small'): void {
  fontTier.value = tier
  applyFontSize(tier)
}

const MOCK_MATERIALS: ErpMaterialItem[] = [
  { id: '60', materialCode: 'MAT-0001', materialName: '伺服电机', spec: '1.5kW / 220V', unit: '台', baseUnitId: '1', availableStock: 12, defaultPrice: 1250 },
  { id: '61', materialCode: 'MAT-0002', materialName: '减速机', spec: 'RV-40', unit: '台', baseUnitId: '1', availableStock: 3, defaultPrice: 860 },
  { id: '62', materialCode: 'MAT-0003', materialName: '铝合金型材', spec: '4040 / 6m', unit: '根', baseUnitId: '2', availableStock: 48, defaultPrice: 95 }
]

async function mockFetchMaterials(query: ErpMaterialQuery): Promise<ErpMaterialPageResult> {
  const kw = (query.keyword ?? '').trim().toLowerCase()
  const filtered = MOCK_MATERIALS.filter((m) =>
    !kw || m.materialCode.toLowerCase().includes(kw) || m.materialName.toLowerCase().includes(kw)
  )
  const start = (query.pageNum - 1) * query.pageSize
  return { list: filtered.slice(start, start + query.pageSize), total: filtered.length }
}

async function mockFetchBatchStock(_query: ErpBatchStockQuery): Promise<ErpBatchStockResult> {
  return MOCK_MATERIALS.map((m) => ({
    materialId: m.id,
    materialCode: m.materialCode,
    availableStock: m.availableStock,
    warehouseName: '主仓'
  }))
}

interface MockOrder extends ErpListRow {
  poNo: string
  supplierName: string
  orderDate: string
  deliveryDate: string
  totalAmount: number
  auditStatus: string
  poStatus: string
}

const mockRows: MockOrder[] = [
  { id: '1', poNo: 'PO202612050001', supplierName: '苏州精密机械有限公司', orderDate: '2026-12-01', deliveryDate: '2026-12-15', totalAmount: 128000, auditStatus: '2', poStatus: '1' },
  { id: '2', poNo: 'PO202612050002', supplierName: '宁波自动化元件厂', orderDate: '2026-12-03', deliveryDate: '2026-12-20', totalAmount: 46350.5, auditStatus: '1', poStatus: '0' }
]

const mockFilterFields: ErpFilterField[] = [
  { prop: 'poNo', label: '订单号', type: 'text', primary: true, width: 180 },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'select',
    primary: true,
    width: 130,
    options: [
      { label: '草稿', value: '0' },
      { label: '待审批', value: '1' },
      { label: '已审批', value: '2' }
    ]
  },
  { prop: 'orderDate', label: '下单日期', type: 'daterange', width: 240 }
]

const mockColumns: ErpListColumn[] = [
  { prop: 'poNo', label: '订单号', type: 'docNo', width: 190 },
  { prop: 'supplierName', label: '供应商', minWidth: 200 },
  { prop: 'orderDate', label: '下单日期', type: 'date', width: 110 },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', width: 110 },
  { prop: 'totalAmount', label: '含税金额', type: 'money', width: 130, summary: 'sum' },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'status',
    width: 110,
    align: 'center',
    statusMap: {
      '0': { label: '草稿', theme: 'draft' },
      '1': { label: '待审批', theme: 'pending' },
      '2': { label: '已审批', theme: 'approved' }
    }
  },
  { prop: 'poStatus', label: '执行状态', type: 'text', width: 110 }
]

const detailForm = ref<Record<string, any>>({
  supplierId: '1',
  orderDate: '2026-12-05',
  deliveryDate: '2026-12-20',
  currency: 'CNY',
  taxRate: 13,
  paymentDays: 30,
  remark: 'DEV 预览数据'
})

const headerFields: ErpHeaderField[] = [
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    required: true,
    options: [
      { label: '苏州精密机械有限公司', value: '1' },
      { label: '宁波自动化元件厂', value: '2' }
    ]
  },
  { prop: 'orderDate', label: '下单日期', type: 'date', required: true },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', required: true },
  { prop: 'currency', label: '结算币种', type: 'text' },
  { prop: 'taxRate', label: '默认税率%', type: 'number', precision: 2 },
  { prop: 'paymentDays', label: '账期(天)', type: 'number', precision: 0 },
  { prop: 'remark', label: '备注', type: 'textarea', span: 2, rows: 1 }
]

const lines = ref<ErpDetailRow[]>([
  { _rowId: 'row_1', materialCode: 'MAT-0001', materialName: '伺服电机', spec: '1.5kW / 220V', unit: '台', availableStock: 12, quantity: 2, unitPrice: 1250, amount: 2500 },
  { _rowId: 'row_2', materialCode: 'MAT-0002', materialName: '减速机', spec: 'RV-40', unit: '台', availableStock: 3, quantity: 1, unitPrice: 860, amount: 860 }
])

const lineColumns: ErpEditableColumn[] = [
  { prop: 'materialCode', label: '物料', type: 'material', minWidth: 240, required: true },
  { prop: 'spec', label: '规格型号', minWidth: 150, editable: false },
  { prop: 'quantity', label: '数量', type: 'number', width: 110, precision: 2, required: true },
  { prop: 'unitPrice', label: '单价', type: 'number', width: 110, precision: 2 },
  { prop: 'amount', label: '金额', width: 120, summary: 'sum' }
]

const materialDialogVisible = ref(false)

const approvalNodes: ErpApprovalNode[] = [
  { nodeId: 'n1', nodeName: '采购主管', stepOrder: 1, status: 'approved', approverName: '张伟', approverRole: '采购经理', actionTime: '2026-12-05 09:20', durationText: '1小时' },
  { nodeId: 'n2', nodeName: '财务审核', stepOrder: 2, status: 'pending', approverName: '李娜', approverRole: '财务主管' },
  { nodeId: 'n3', nodeName: '总经理', stepOrder: 3, status: 'waiting' }
]

const auditLogs: ErpAuditLogItem[] = [
  {
    id: 'l1',
    category: 'create',
    actionTitle: '创建单据',
    operatorName: '王强',
    operatorRole: '采购员',
    operateTime: '2026-12-05 08:40',
    sourceChannel: 'Web',
    remark: '根据采购申请创建采购订单'
  },
  {
    id: 'l2',
    category: 'update',
    actionTitle: '修改单价',
    operatorName: '王强',
    operatorRole: '采购员',
    operateTime: '2026-12-05 09:02',
    fieldChanges: [
      { fieldProp: 'unitPrice', fieldLabel: '含税单价', oldValue: 1200, newValue: 1250, isNumeric: true, precision: 2, prefix: '¥' }
    ]
  },
  {
    id: 'l3',
    category: 'approve',
    actionTitle: '审批通过',
    operatorName: '张伟',
    operatorRole: '采购经理',
    operateTime: '2026-12-05 09:20',
    remark: '同意采购'
  }
]

const quickActions: ErpQuickActionItem[] = [
  { key: 'qa1', label: '新建采购订单', docTypeCode: 'PO', roles: ['supply_chain'], buttonType: 'primary', shortcut: 'Alt+N' },
  { key: 'qa2', label: '库存查询', docTypeCode: 'STOCK', roles: ['supply_chain', 'warehouse_qc'] }
]

const dashboardData: ErpDashboardPayload = {
  kpis: [
    { key: 'todo', label: '待我审批', value: 6, unit: '单', trend: '+2', trendType: 'up', theme: 'warning' },
    { key: 'overdue', label: '逾期交期', value: 3, unit: '单', trend: '-1', trendType: 'down', theme: 'danger' },
    { key: 'stock', label: '库存预警', value: 12, unit: '项', trend: '持平', trendType: 'flat', theme: 'primary' },
    { key: 'amount', label: '本月采购额', value: '128.6', unit: '万', trend: '+8.2%', trendType: 'up', theme: 'success' }
  ],
  todos: [
    { id: 't1', docType: '采购订单', docTypeCode: 'PO', docNo: 'PO202612050001', summary: '伺服电机紧急采购', applicant: '王强', createTime: '2026-12-05 08:40', amount: 128000, urgent: true, waitingHours: 5 },
    { id: 't2', docType: '采购订单', docTypeCode: 'PO', docNo: 'PO202612050002', summary: '自动化元件补库', applicant: '赵敏', createTime: '2026-12-05 10:10', amount: 46350.5, waitingHours: 2 }
  ],
  stockAlerts: [
    { id: 's1', materialCode: 'MAT-0001', materialName: '伺服电机', warehouseName: '主仓', availableStock: 3, safetyStock: 10, shortageQty: 7, unit: '台' }
  ],
  deliveryAlerts: [
    { id: 'd1', docNo: 'PO202612050001', partnerName: '苏州精密机械有限公司', direction: 'inbound', deliveryDate: '2026-12-06', remainDays: 1, progressPct: 40, riskLevel: 'urgent' }
  ]
}

onBeforeUnmount(() => applyFontSize(useAppStore().size))
</script>

<template>
  <div class="erp-kit-page">
    <div class="kit-topbar">
      <div class="kit-title-group">
        <span class="kit-title">ERP 组件预览</span>
        <span class="kit-subtitle">DEV only · /dev/erp-kit</span>
      </div>
      <div class="kit-actions">
        <el-button-group size="small">
          <el-button :type="fontTier === 'large' ? 'primary' : 'default'" @click="changeFontTier('large')">较大</el-button>
          <el-button :type="fontTier === 'default' ? 'primary' : 'default'" @click="changeFontTier('default')">默认</el-button>
          <el-button :type="fontTier === 'small' ? 'primary' : 'default'" @click="changeFontTier('small')">稍小</el-button>
        </el-button-group>
        <el-button size="small" :icon="settingsStore.isDark ? Sunny : Moon" @click="toggleTheme">
          {{ settingsStore.isDark ? '浅色' : '深色' }}
        </el-button>
      </div>
    </div>

    <section class="kit-section">
      <h3 class="kit-section-title">1. 查询列表页壳（DataTable + Pagination）</h3>
      <ErpQueryListPage
        title="采购订单"
        storage-key="dev-erp-kit-list"
        :filter-fields="mockFilterFields"
        :columns="mockColumns"
        :rows="mockRows"
        :total-count="mockRows.length"
        :show-action-column="false"
        :open-drawer-on-doc-click="false"
        @doc-click="(row) => ElMessage.info(`打开单据：${row.poNo}`)"
      />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">2. 全页主从布局 + 可编辑明细</h3>
      <ErpMasterDetailLayout
        v-model="detailForm"
        doc-title="采购订单"
        doc-no="PO202612050001"
        status="draft"
        :header-fields="headerFields"
        :show-nav-pager="false"
        :show-approve="false"
        :show-print="false"
        header-section-title="订单主信息"
        detail-section-title="订单明细"
        @back="ElMessage.info('返回列表')"
        @save="ElMessage.success('保存草稿（预览）')"
      >
        <template #detail>
          <ErpEditableTable
            v-model="lines"
            :columns="lineColumns"
            :fetch-materials="mockFetchMaterials"
            :fetch-batch-stock="mockFetchBatchStock"
            :material-category-options="[]"
            height="360"
          />
        </template>
      </ErpMasterDetailLayout>
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">3. 物料选择弹窗</h3>
      <el-button type="primary" plain @click="materialDialogVisible = true">打开物料选择器</el-button>
      <MaterialSelectorDialog
        v-model="materialDialogVisible"
        :fetch-materials="mockFetchMaterials"
        :show-stock="true"
        @confirm="(items) => ElMessage.success(`已选择 ${items.length} 条物料`)"
      />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">4. 审批进度 + 操作审计</h3>
      <ErpAuditTimeline :approval-nodes="approvalNodes" :audit-logs="auditLogs" />
    </section>

    <section class="kit-section">
      <h3 class="kit-section-title">5. 角色工作台</h3>
      <ErpRoleDashboard
        :quick-actions="quickActions"
        :dashboard-data="dashboardData"
        @quick-create="(action) => ElMessage.info(`快速新建：${action.label}`)"
        @todo-open="(row) => ElMessage.info(`打开待办：${row.docNo}`)"
        @todo-approve="(row) => ElMessage.success(`审批：${row.docNo}`)"
        @stock-replenish="(row) => ElMessage.info(`补货：${row.materialCode}`)"
        @delivery-open="(row) => ElMessage.info(`打开交期：${row.docNo}`)"
      />
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-kit-page { min-height: 100vh; padding: 10px 12px 24px; background: var(--erp-page-bg); }
.kit-topbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; padding: 8px 12px;
  background: var(--erp-surface); border: 1px solid var(--erp-border); border-radius: t.$radius-sm;
  .kit-title-group { display: flex; align-items: baseline; gap: 8px; }
  .kit-title { font-size: calc(var(--erp-font-base) + 3px); font-weight: 700; color: var(--erp-heading); }
  .kit-subtitle { font-size: t.$font-xs; color: var(--erp-text-3); }
  .kit-actions { display: flex; align-items: center; gap: 8px; }
}
.kit-section { margin-bottom: 14px; }
.kit-section-title { margin: 0 0 6px; font-size: t.$font-sm; font-weight: 700; color: var(--erp-text-2); }
</style>
```

- [ ] **Step 2: 注册 DEV-only 路由**

在 `src/router/index.ts` 的 `constantRoutes` 数组末尾（`/user` 条目之后、`]` 之前，约第 92 行）加入：

```ts
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/erp-kit',
          component: () => import('@/dev/erp-kit.vue'),
          hidden: true,
          meta: { title: 'ERP 组件预览' }
        }
      ]
    : []),
```

插入后该数组最后一段形如：

```ts
  {
    path: '/user',
    component: Layout,
    hidden: true,
    redirect: 'noredirect',
    children: [
      {
        path: 'profile/:activeTab?',
        component: () => import('@/views/system/user/profile/index.vue'),
        name: 'Profile',
        meta: { title: '个人中心', icon: 'user' }
      }
    ]
  },
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/erp-kit',
          component: () => import('@/dev/erp-kit.vue'),
          hidden: true,
          meta: { title: 'ERP 组件预览' }
        }
      ]
    : []),
]
```

- [ ] **Step 3: DEV 白名单免登录**

把 `src/permission.ts`：

```ts
const whiteList = ['/login', '/register']
```

改成：

```ts
const whiteList = ['/login', '/register']
if (import.meta.env.DEV) whiteList.push('/dev/erp-kit')
```

- [ ] **Step 4: 验证预览页可构建**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0，无新增错误。若 mock 数据结构与组件 props 类型不匹配，vue-tsc 会在此步暴露，按报错补齐 mock 字段（不得删减组件 prop 类型）。

---

## Task 8: P0 验证与提交闸门

**Files:**
- 只读验证；不新增文件

**Interfaces:**
- Consumes: Task 1-7 全部产物
- Produces: P0 验收结论 + 可选的提交清单

- [ ] **Step 1: 生产构建**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0；构建产物写入 `dist/`。

- [ ] **Step 2: 启动 DEV 服务并手工验收**

Run:
```bash
npm run dev -- --port 5173
```

打开 `http://localhost:5173/dev/erp-kit`（免登录），逐项检查：

1. 顶栏切换“深色/浅色”，所有面板、表头、状态标签、按钮均无不可读文字；主色为蓝色系 `#1D4ED8`（深色下链接为亮蓝）。
2. 切换“较大/默认/稍小”，表格/表单/按钮字号同步变化。
3. 查询列表：筛选、查询、重置、分页、列设置（显隐/左右固定/恢复默认）、合计条、单据号点击事件、行选中计数均可用。
4. 主从布局：表头字段必填校验、Enter 在字段间前进、Shift+Enter 后退；主表收起/展开；明细表 Enter 逐格前进、末格追加行、Alt+N 追加行；物料选择器检索、分页、双击带入；可用库存列与“刷新库存”正常。
5. 审计时间线：分类筛选、搜索、字段变更展开/收起；审批节点状态颜色。
6. 角色看板：角色切换、快捷动作、KPI、待办、库存/交期预警切换。
7. 浏览器控制台无报错。

- [ ] **Step 3: 检查无硬编码色值**

Run:
```bash
grep -rn "#[0-9A-Fa-f]\{3,8\}" src/components/Erp --include="*.vue" | grep -v "materialCode\|mock" || true
grep -rn "#[0-9A-Fa-f]\{6\}" src/dev/erp-kit.vue || true
```

Expected: 无输出。

- [ ] **Step 4: 确认生产构建不暴露预览入口**

Run:
```bash
grep -R "dev/erp-kit" dist --include="*.js" | head -5 || true
```

Expected: 无输出（DEV 分支被 `import.meta.env.DEV` 常量折叠）。若出现引用，说明路由条件未被裁剪，需把 DEV 路由改为 `vite` 的 `import.meta.env.DEV` 判断后重新构建确认。

- [ ] **Step 5: 提交闸门（仅用户明确要求时执行）**

向用户汇报 P0 验收结果，并列出本阶段文件清单。**只有用户明确说“提交”后**才执行：

```bash
git add src/assets/styles/tokens.scss src/assets/styles/element-overrides.scss src/assets/styles/layout.scss \
  src/utils/theme.ts src/utils/echartsTheme.ts src/store/modules/settings.ts src/layout/components/Settings/index.vue \
  src/directive/index.ts src/directive/common/enterNext.ts src/composables/useErpHotkeys.ts src/main.ts \
  src/components/Erp src/dev src/router/index.ts src/permission.ts
git commit -m "feat(erp): rebuild design tokens and Erp component kit"
```

注意：`git add src/components/Erp` 会包含本次任务创建的组件与类型，不会包含用户已有的资产/字典改动。

---

## Task 9: 采购订单隐藏编辑路由

**Files:**
- Modify: `src/router/index.ts:96`（`dynamicRoutes` 数组末尾）

**Interfaces:**
- Consumes: Task 5/4 组件（路由只负责加载页面）
- Produces: 路由 `/purchase/order-edit` 与 `/purchase/order-edit/:id?`，名称 `PurchaseOrderEdit`，权限 `purchase:order:add` / `purchase:order:edit`

- [ ] **Step 1: 在 `dynamicRoutes` 末尾增加隐藏路由**

在 `src/router/index.ts` 的 `dynamicRoutes` 数组最后一个条目之后加入：

```ts
  {
    path: '/purchase/order-edit',
    component: Layout,
    hidden: true,
    permissions: ['purchase:order:add', 'purchase:order:edit'],
    children: [
      {
        path: ':id?',
        component: () => import('@/views/purchase/order/edit.vue'),
        name: 'PurchaseOrderEdit',
        meta: { title: '采购订单编辑', activeMenu: '/purchase/order', noCache: true }
      }
    ]
  }
```

- [ ] **Step 2: 验证路由类型**

Run:
```bash
npm run build:prod
```

Expected: 仅报 `edit.vue` 尚不存在（Task 10 会创建）。若报权限字段类型错误，把 `permissions` 放在父路由（与现有 `/system/user-auth` 条目相同位置）。

---

## Task 10: 采购订单全页编辑器

**Files:**
- Create: `src/views/purchase/order/edit.vue`

**Interfaces:**
- Consumes: `ErpMasterDetailLayout`、`ErpEditableTable`、`createMaterialFetcher`、`useErpHotkeys`、`listMaterialCategoryOptions`、`listPurchaseSupplierOptions`、`listPurchaseUnitOptions`、`addOrder/updateOrder/getOrder`
- Produces: 页面 `PurchaseOrderEdit`；路由返回列表；Alt+S 保存、Alt+N 追加明细行；`warehouseSiteId` 不传、库存列关闭

- [ ] **Step 1: 创建页面**

创建 `src/views/purchase/order/edit.vue`：

```vue
<script setup lang="ts" name="PurchaseOrderEdit">
import { ElMessage } from 'element-plus'
import type { PurchaseOrder, PurchaseOrderItem } from '@/types/api/purchase/order'
import type { Supplier } from '@/types/api/supplier/info'
import type { PurchaseUnitOption } from '@/api/purchase/option'
import type {
  ErpDetailRow,
  ErpEditableColumn,
  ErpMaterialItem,
  ErpSelectOption
} from '@/components/Erp/types/editable-table'
import type { ErpDocStatus, ErpHeaderField, ErpStatusStampConfig } from '@/components/Erp/types/master-detail'
import { addOrder, getOrder, updateOrder } from '@/api/purchase/order'
import { listPurchaseSupplierOptions, listPurchaseUnitOptions } from '@/api/purchase/option'
import { listMaterialCategoryOptions } from '@/api/material/info'
import { createMaterialFetcher } from '@/components/Erp/adapters/materialStock'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import { checkPermi } from '@/utils/permission'
import ErpMasterDetailLayout from '@/components/Erp/ErpMasterDetailLayout.vue'
import ErpEditableTable from '@/components/Erp/ErpEditableTable.vue'

const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance()!
const { erp_doc_audit_status, erp_asset_category } = useDict('erp_doc_audit_status', 'erp_asset_category')

const orderId = computed(() => String(route.params.id ?? ''))
const isEdit = computed(() => orderId.value !== '')
const docTitle = computed(() => (isEdit.value ? '采购订单' : '新增采购订单'))

const loading = ref(false)
const saving = ref(false)
const form = ref<PurchaseOrder>(createEmptyForm())
const lines = ref<ErpDetailRow[]>([])
const supplierOptions = ref<Supplier[]>([])
const unitOptions = ref<PurchaseUnitOption[]>([])
const materialCategoryOptions = ref<ErpSelectOption[]>([])
const layoutRef = ref<InstanceType<typeof ErpMasterDetailLayout> | null>(null)
const tableRef = ref<InstanceType<typeof ErpEditableTable> | null>(null)

const fetchMaterials = createMaterialFetcher()

const ASSET_FLAG_OPTIONS: ErpSelectOption[] = [
  { label: '否', value: '0' },
  { label: '是', value: '1' }
]

const AUDIT_STATUS_KEY: Record<string, ErpDocStatus> = {
  '0': 'draft',
  '1': 'pending',
  '2': 'approved',
  '3': 'rejected'
}

const AUDIT_STATUS_THEME: Record<string, ErpStatusStampConfig['theme']> = {
  '0': 'draft',
  '1': 'pending',
  '2': 'approved',
  '3': 'danger'
}

const auditStatusCode = computed(() => String(form.value.auditStatus ?? '0'))
const editable = computed(() => !isEdit.value || auditStatusCode.value === '0' || auditStatusCode.value === '3')
const status = computed<ErpDocStatus>(() => AUDIT_STATUS_KEY[auditStatusCode.value] ?? 'draft')

const statusMap = computed<Partial<Record<ErpDocStatus, ErpStatusStampConfig>>>(() => {
  const map: Partial<Record<ErpDocStatus, ErpStatusStampConfig>> = {}
  for (const item of erp_doc_audit_status.value ?? []) {
    const key = AUDIT_STATUS_KEY[item.value]
    if (!key) continue
    map[key] = { label: item.label, theme: AUDIT_STATUS_THEME[item.value] ?? 'draft' }
  }
  return map
})

const headerFields = computed<ErpHeaderField[]>(() => [
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    span: 1,
    required: true,
    options: supplierOptions.value.map((s) => ({
      label: s.supplierName ?? s.supplierCode ?? '-',
      value: s.id ?? ''
    }))
  },
  { prop: 'orderDate', label: '下单日期', type: 'date', span: 1, required: true },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', span: 1, required: true },
  { prop: 'currency', label: '结算币种', type: 'text', span: 1, placeholder: 'CNY' },
  { prop: 'taxRate', label: '默认税率%', type: 'number', span: 1, precision: 2 },
  { prop: 'paymentDays', label: '账期(天)', type: 'number', span: 1, precision: 0 },
  { prop: 'remark', label: '备注', type: 'textarea', span: 2, rows: 1, placeholder: '采购说明、交付要求等' }
])

const unitSelectOptions = computed<ErpSelectOption[]>(() =>
  unitOptions.value.map((item) => ({ label: item.label, value: item.value }))
)

const assetCategoryOptions = computed<ErpSelectOption[]>(() =>
  (erp_asset_category.value ?? []).map((item) => ({ label: item.label, value: item.value }))
)

const lineColumns = computed<ErpEditableColumn[]>(() => {
  const cols: ErpEditableColumn[] = [
    { prop: 'materialCode', label: '物料', type: 'material', minWidth: 240, required: true },
    { prop: 'spec', label: '规格型号', minWidth: 150, editable: false },
    { prop: 'unitId', label: '单位', type: 'select', width: 110, options: unitSelectOptions.value, required: true },
    { prop: 'orderQty', label: '订购数量', type: 'number', width: 120, precision: 3, min: 0, required: true },
    { prop: 'unitPrice', label: '含税单价', type: 'number', width: 120, precision: 2, min: 0 },
    { prop: 'taxRate', label: '税率%', type: 'number', width: 100, precision: 2, min: 0 },
    { prop: 'assetFlag', label: '资产类', type: 'select', width: 100, options: ASSET_FLAG_OPTIONS },
    { prop: 'assetCategory', label: '资产大类', type: 'select', width: 140, options: assetCategoryOptions.value },
    { prop: 'amount', label: '含税金额', width: 120, summary: 'sum' },
    { prop: 'deliveryDate', label: '行交货', type: 'date', width: 145 }
  ]
  if (isEdit.value) {
    cols.splice(cols.length - 1, 0, { prop: 'receivedQty', label: '已收货', type: 'number', width: 100, editable: false })
  }
  return cols
})

let rowSeed = 0

function nextRowId(): string {
  rowSeed += 1
  return `po_line_${Date.now().toString(36)}_${rowSeed}`
}

function formatToday(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function createEmptyForm(): PurchaseOrder {
  return {
    currency: 'CNY',
    taxRate: 13,
    paymentDays: 30,
    orderDate: formatToday(),
    deliveryDate: formatToday(),
    items: []
  }
}

function toDetailRow(item: PurchaseOrderItem): ErpDetailRow {
  const qty = Number(item.orderQty ?? 0)
  const price = Number(item.unitPrice ?? 0)
  return {
    _rowId: nextRowId(),
    id: item.id,
    materialId: item.materialId,
    materialCode: item.materialCode ?? '',
    materialName: item.materialName ?? '',
    spec: item.specModel ?? '',
    unit: item.unitName ?? '',
    unitId: item.unitId,
    unitName: item.unitName,
    orderQty: qty,
    unitPrice: price,
    taxRate: item.taxRate ?? form.value.taxRate ?? 13,
    deliveryDate: item.deliveryDate,
    receivedQty: item.receivedQty,
    assetFlag: item.assetFlag ?? '0',
    assetCategory: item.assetCategory,
    amount: Math.round((qty * price + Number.EPSILON) * 100) / 100
  }
}

function createDefaultRow(): Partial<ErpDetailRow> {
  return {
    orderQty: 1,
    unitPrice: 0,
    taxRate: form.value.taxRate ?? 13,
    assetFlag: '0',
    deliveryDate: form.value.deliveryDate
  }
}

function mapMaterialToRow(material: ErpMaterialItem, currentRow: ErpDetailRow): Partial<ErpDetailRow> {
  return {
    materialId: material.id,
    materialCode: material.materialCode,
    materialName: material.materialName,
    spec: material.spec ?? '',
    unit: material.unit ?? '',
    unitId: material.baseUnitId ?? currentRow.unitId,
    unitName: material.baseUnitName ?? material.unit ?? currentRow.unitName
  }
}

function loadOptions(): void {
  listPurchaseSupplierOptions()
    .then((res) => { supplierOptions.value = res.data ?? [] })
    .catch(() => {})
  listPurchaseUnitOptions()
    .then((res) => { unitOptions.value = res.data ?? [] })
    .catch(() => {})
  listMaterialCategoryOptions()
    .then((res) => {
      materialCategoryOptions.value = (res.data ?? [])
        .filter((item) => item.value !== undefined)
        .map((item) => ({ label: item.label ?? item.value ?? '', value: item.value ?? '' }))
    })
    .catch(() => {})
}

async function loadOrder(): Promise<void> {
  if (!isEdit.value) {
    form.value = createEmptyForm()
    lines.value = [toDetailRow({ orderQty: 1, unitPrice: 0, taxRate: 13, assetFlag: '0' })]
    return
  }
  loading.value = true
  try {
    const res = await getOrder(orderId.value)
    const data = res.data
    if (!data) {
      proxy?.$modal.msgError('采购订单不存在')
      router.replace('/purchase/order')
      return
    }
    form.value = { ...data, items: data.items ?? [] }
    lines.value = (data.items ?? []).map(toDetailRow)
  } catch {
    router.replace('/purchase/order')
  } finally {
    loading.value = false
  }
}

function validateItems(): string | null {
  if (lines.value.length === 0) return '请至少添加一条明细'
  for (let i = 0; i < lines.value.length; i++) {
    const row = lines.value[i]
    if (!row.materialId) return `第 ${i + 1} 行请选择物料`
    if (!row.unitId) return `第 ${i + 1} 行请选择计量单位`
    if (row.assetFlag === '1' && !row.assetCategory) return `第 ${i + 1} 行已选择资产类，请选择资产大类`
    if (!row.orderQty || Number(row.orderQty) <= 0) return `第 ${i + 1} 行订购数量必须大于 0`
    if (Number(row.orderQty) < Number(row.receivedQty || 0)) return `第 ${i + 1} 行订购数量不能小于已收货数量`
  }
  return null
}

function toPayload(): PurchaseOrder {
  return {
    id: form.value.id,
    version: form.value.version,
    supplierId: form.value.supplierId,
    orderDate: form.value.orderDate,
    deliveryDate: form.value.deliveryDate,
    currency: form.value.currency || 'CNY',
    taxRate: form.value.taxRate ?? 13,
    paymentDays: form.value.paymentDays ?? 30,
    remark: form.value.remark,
    items: lines.value.map((row, index) => ({
      id: row.id as string | undefined,
      lineNo: (index + 1) * 10,
      materialId: row.materialId as string | undefined,
      unitId: row.unitId as string | undefined,
      orderQty: Number(row.orderQty ?? 0),
      unitPrice: Number(row.unitPrice ?? 0),
      taxRate: Number(row.taxRate ?? form.value.taxRate ?? 13),
      deliveryDate: (row.deliveryDate as string | undefined) || form.value.deliveryDate,
      assetFlag: String(row.assetFlag ?? '0'),
      assetCategory: row.assetFlag === '1' ? (row.assetCategory as string | undefined) : undefined
    }))
  }
}

async function handleSave(): Promise<void> {
  if (!editable.value || saving.value) return
  const headerValid = await layoutRef.value?.validateHeader()
  if (headerValid === false) return
  if (tableRef.value && !tableRef.value.validateRows()) return
  const message = validateItems()
  if (message) {
    ElMessage.warning(message)
    return
  }
  saving.value = true
  try {
    const payload = toPayload()
    if (payload.id) await updateOrder(payload)
    else await addOrder(payload)
    proxy?.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
    await router.push('/purchase/order')
  } catch {
    // 请求拦截器已提示错误，保留当前编辑态
  } finally {
    saving.value = false
  }
}

function handleBack(): void {
  router.push('/purchase/order')
}

useErpHotkeys({
  onSave: () => handleSave(),
  canSave: () => editable.value && !saving.value,
  onNew: () => { if (editable.value) tableRef.value?.addRow(true) },
  canNew: () => editable.value
})

onMounted(async () => {
  if (isEdit.value && !checkPermi(['purchase:order:edit'])) {
    proxy?.$modal.msgError('没有采购订单编辑权限')
    router.replace('/purchase/order')
    return
  }
  if (!isEdit.value && !checkPermi(['purchase:order:add'])) {
    proxy?.$modal.msgError('没有采购订单新增权限')
    router.replace('/purchase/order')
    return
  }
  loadOptions()
  await loadOrder()
})
</script>

<template>
  <div v-loading="loading" class="order-edit-page">
    <ErpMasterDetailLayout
      ref="layoutRef"
      v-model="form"
      :doc-title="docTitle"
      :doc-no="form.poNo"
      :status="status"
      :status-map="statusMap"
      :header-fields="headerFields"
      :readonly="!editable"
      :saving="saving"
      :show-nav-pager="false"
      :show-save="true"
      :show-approve="false"
      :show-unapprove="false"
      :show-print="false"
      header-section-title="订单主信息"
      detail-section-title="订单明细"
      @back="handleBack"
      @save="handleSave"
    >
      <template #detail>
        <ErpEditableTable
          ref="tableRef"
          v-model="lines"
          :columns="lineColumns"
          :readonly="!editable"
          quantity-field="orderQty"
          unit-price-field="unitPrice"
          amount-field="amount"
          :show-available-stock="false"
          :auto-refresh-stock-on-warehouse-change="false"
          :create-default-row="createDefaultRow"
          :fetch-materials="fetchMaterials"
          :material-category-options="materialCategoryOptions"
          :map-material-to-row="mapMaterialToRow"
          height="calc(100vh - 390px)"
        />
      </template>
    </ErpMasterDetailLayout>
  </div>
</template>

<style scoped lang="scss">
.order-edit-page { min-height: 100%; }
</style>
```

- [ ] **Step 2: 验证类型**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0。重点检查：

- `v-model="form"` 与布局的 `ErpMasterFormData` 兼容（Task 4 已把索引签名改为 `any`）。
- `toDetailRow({ orderQty: 1, ... })` 作为 `PurchaseOrderItem` 传入不报错（PurchaseOrderItem 全字段可选）。
- `row.id as string | undefined`、`row.materialId as string | undefined` 的窄化无 TS 错误。

---

## Task 11: 采购订单列表页迁移到 `ErpQueryListPage`

**Files:**
- Modify: `src/views/purchase/order/index.vue`（整文件替换）

**Interfaces:**
- Consumes: `ErpQueryListPage`、`useErpHotkeys`、现有 `listOrder/approveOrder/closeOrder/delOrder`、`OrderDetailDrawer`
- Produces: 列表页 `PurchaseOrder`；`query-change` 驱动服务端分页；`doc-click` 打开详情；`onActivated` 回列表后刷新

- [ ] **Step 1: 整文件替换列表页**

用下面内容完整覆盖 `src/views/purchase/order/index.vue`：

```vue
<script setup lang="ts" name="PurchaseOrder">
/**
 * 采购订单列表页
 *
 * - 查询/列配置/分页由 ErpQueryListPage 统一承载（内部复用 DataTable + Pagination）
 * - 新增/修改跳转全页编辑路由，保存返回后 onActivated 刷新
 * - 审批/关闭/删除保持原有后端契约与按钮权限
 */
import type { PurchaseOrder, PurchaseOrderQueryParams } from '@/types/api/purchase/order'
import type { Supplier } from '@/types/api/supplier/info'
import type { ErpFilterField, ErpListColumn, ErpListQueryParams } from '@/components/Erp/types/query-list'
import { approveOrder, closeOrder, delOrder, listOrder } from '@/api/purchase/order'
import { listPurchaseSupplierOptions } from '@/api/purchase/option'
import { checkPermi } from '@/utils/permission'
import { useErpHotkeys } from '@/composables/useErpHotkeys'
import ErpQueryListPage from '@/components/Erp/ErpQueryListPage.vue'
import OrderDetailDrawer from './OrderDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const router = useRouter()
const { erp_doc_audit_status, erp_po_status } = useDict('erp_doc_audit_status', 'erp_po_status')

const list = ref<PurchaseOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const loading = ref(false)
const total = ref(0)
const detailDrawerRef = ref()
const query = reactive<PurchaseOrderQueryParams>({
  pageNum: 1,
  pageSize: 20
})

const filterFields = computed<ErpFilterField[]>(() => [
  { prop: 'poNo', label: '订单号', type: 'text', primary: true, width: 180 },
  {
    prop: 'supplierId',
    label: '供应商',
    type: 'select',
    primary: true,
    width: 200,
    options: supplierOptions.value.map((s) => ({
      label: s.supplierName ?? s.supplierCode ?? '-',
      value: s.id ?? ''
    }))
  },
  {
    prop: 'auditStatus',
    label: '审批状态',
    type: 'select',
    primary: true,
    width: 130,
    options: (erp_doc_audit_status.value ?? []).map((item) => ({ label: item.label, value: item.value }))
  },
  {
    prop: 'poStatus',
    label: '执行状态',
    type: 'select',
    primary: true,
    width: 130,
    options: (erp_po_status.value ?? []).map((item) => ({ label: item.label, value: item.value }))
  }
])

const columns: ErpListColumn[] = [
  { prop: 'poNo', label: '订单号', type: 'docNo', width: 190, sortable: 'custom' },
  { prop: 'supplierName', label: '供应商', minWidth: 180 },
  { prop: 'orderDate', label: '下单日期', type: 'date', width: 110 },
  { prop: 'deliveryDate', label: '约定交货', type: 'date', width: 110 },
  { prop: 'totalAmount', label: '含税金额', type: 'money', width: 130, precision: 2 },
  { prop: 'untaxedAmount', label: '不含税金额', type: 'money', width: 130, precision: 2 },
  { prop: 'auditStatus', label: '审批状态', type: 'status', width: 110, align: 'center' },
  { prop: 'poStatus', label: '执行状态', type: 'status', width: 110, align: 'center' }
]

function editable(row: PurchaseOrder): boolean {
  return row.auditStatus === '0' || row.auditStatus === '3'
}

function closable(row: PurchaseOrder): boolean {
  return row.poStatus !== '3'
}

function getList(): void {
  loading.value = true
  listOrder(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQueryChange(params: ErpListQueryParams): void {
  query.pageNum = Number(params.pageNum ?? 1)
  query.pageSize = Number(params.pageSize ?? 20)
  query.poNo = (params.poNo as string) || undefined
  query.supplierId = (params.supplierId as string) || undefined
  query.auditStatus = (params.auditStatus as string) || undefined
  query.poStatus = (params.poStatus as string) || undefined
  query.orderByColumn = (params.sortField as string) || undefined
  query.isAsc = params.sortOrder === 'ascending' ? 'asc' : params.sortOrder === 'descending' ? 'desc' : undefined
  getList()
}

function handleAdd(): void {
  router.push('/purchase/order-edit')
}

function handleUpdate(row: PurchaseOrder): void {
  router.push(`/purchase/order-edit/${row.id}`)
}

function handleDetail(row: PurchaseOrder): void {
  detailDrawerRef.value?.open(row.id)
}

function handleApprove(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认审批生效采购订单「${row.poNo}」？生效后即可按明细收货。`)
    .then(() => approveOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已生效')
      getList()
    })
    .catch(() => {})
}

function handleClose(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认关闭采购订单「${row.poNo}」？关闭后不再允许收货与作废收货单。`)
    .then(() => closeOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已关闭')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: PurchaseOrder): void {
  proxy.$modal
    .confirm(`是否确认删除采购订单「${row.poNo}」？已存在收货记录的订单不允许删除。`)
    .then(() => delOrder(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

listPurchaseSupplierOptions()
  .then((res) => { supplierOptions.value = res.data || [] })
  .catch(() => {})

getList()

let skipFirstActivate = true
onActivated(() => {
  if (skipFirstActivate) {
    skipFirstActivate = false
    return
  }
  getList()
})

useErpHotkeys({
  onNew: () => handleAdd(),
  canNew: () => checkPermi(['purchase:order:add'])
})
</script>

<template>
  <div class="app-container">
    <ErpQueryListPage
      title="采购订单"
      storage-key="purchase-order-list"
      :filter-fields="filterFields"
      :columns="columns"
      :rows="list"
      :total-count="total"
      :loading="loading"
      :page-sizes="[20, 50, 100, 200]"
      :default-page-size="20"
      :show-selection="false"
      :show-action-column="true"
      :action-column-width="330"
      :show-summary="false"
      :open-drawer-on-doc-click="false"
      @query-change="handleQueryChange"
      @doc-click="handleDetail"
    >
      <template #toolbar-right>
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['purchase:order:add']">新增</el-button>
      </template>

      <template #col-auditStatus="{ row }">
        <dict-tag :options="erp_doc_audit_status" :value="row.auditStatus" />
      </template>

      <template #col-poStatus="{ row }">
        <dict-tag :options="erp_po_status" :value="row.poStatus" />
      </template>

      <template #row-actions="{ row }">
        <el-button link type="primary" icon="View" @click="handleDetail(row)" v-hasPermi="['purchase:order:query']">详情</el-button>
        <el-button
          v-if="editable(row)"
          link
          type="primary"
          icon="Edit"
          @click="handleUpdate(row)"
          v-hasPermi="['purchase:order:edit']"
        >
          修改
        </el-button>
        <el-button
          v-if="editable(row)"
          link
          type="success"
          icon="Select"
          @click="handleApprove(row)"
          v-hasPermi="['purchase:order:approve']"
        >
          审批
        </el-button>
        <el-button
          v-if="closable(row)"
          link
          type="warning"
          icon="CircleClose"
          @click="handleClose(row)"
          v-hasPermi="['purchase:order:close']"
        >
          关闭
        </el-button>
        <el-button
          v-if="editable(row)"
          link
          type="danger"
          icon="Delete"
          @click="handleDelete(row)"
          v-hasPermi="['purchase:order:remove']"
        >
          删除
        </el-button>
      </template>
    </ErpQueryListPage>

    <OrderDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
```

- [ ] **Step 2: 验证类型**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0。重点检查：

- `ErpQueryListPage` 的泛型 `T` 由 `rows: PurchaseOrder[]` 推断成功，`@doc-click="handleDetail"` 参数兼容。
- `row` 在 `#row-actions` / `#col-*` 插槽内被推断为 `any`（DataTable 插槽类型），调用 `editable(row)` 不报错。
- `dict-tag` 全局组件可解析。

---

## Task 12: P1 回归验证与提交闸门

**Files:**
- 只读验证；不新增文件

**Interfaces:**
- Consumes: Task 9-11
- Produces: P1 验收结论；明确列出因后端不可达而未实测的项

- [ ] **Step 1: 生产构建**

Run:
```bash
npm run build:prod
```

Expected: 退出码 0。

- [ ] **Step 2: 后端可达时做浏览器端到端**

若 Task 0 的 `curl` 返回非 `000`：

1. `npm run dev -- --port 5173`，登录系统。
2. 打开 `/purchase/order`：
   - 筛选订单号/供应商/审批状态/执行状态，查询、重置、分页均能命中后端；
   - 列设置显隐/左右固定持久化（刷新后仍保留）；
   - 双击/点击订单号与“详情”按钮打开原有 `OrderDetailDrawer`；
   - 新增按钮进入 `/purchase/order-edit`；修改按钮进入 `/purchase/order-edit/{id}`；审批/关闭/删除流程与改造前一致。
3. 编辑页新增：
   - 供应商/日期必填校验；Enter/Shift+Enter 在表头字段间流转；
   - 明细“检索物料”能取到真实物料，双击带入编码/名称/规格/单位，单价为 0 时手工填写；
   - 资产类选“是”后资产大类必填；切换“否”后保存 payload 不带资产大类；
   - Alt+S 触发保存（草稿/驳回状态），Alt+N 追加明细行；
   - 保存成功回到列表并刷新，新单号出现。
4. 编辑页修改：
   - 已收货行只读，订购数量不得小于已收货数量；
   - 修改后保存，`version` 回传，冲突时后端 409 提示可见；
   - 只读（已审批）订单进入编辑页时明细全只读、保存按钮隐藏。
5. 浏览器控制台无报错。

- [ ] **Step 3: 后端不可达时的替代验证**

若 Task 0 的 `curl` 为 `000`：

1. 用 `npm run dev -- --port 5173` 打开 `/dev/erp-kit`，重点验证与采购订单同构的组件行为（Task 8 Step 2 的 3/4 项）。
2. 用 `npm run build:prod` 证明路由/组件/类型全部可编译。
3. 在最终汇报中明确：“采购订单列表/编辑页未连后端实测，以下流程仅静态验证：保存入库、审批后只读、版本冲突、列表刷新”。

- [ ] **Step 4: 提交闸门（仅用户明确要求时执行）**

向用户汇报 P1 验收结果，列出：

- 新增：`src/views/purchase/order/edit.vue`
- 修改：`src/views/purchase/order/index.vue`、`src/router/index.ts`

用户确认提交后执行：

```bash
git add src/views/purchase/order/edit.vue src/views/purchase/order/index.vue src/router/index.ts
git commit -m "feat(purchase): migrate order list and full-page editor to Erp kit"
```

不要提交 `docs/`、`auto-imports.d.ts` 或用户已有的资产/字典改动。

---

## Self-Review（计划自检结果）

**1. Spec 覆盖**

| Spec 要求 | 对应任务 |
| --- | --- |
| 文档调色板 / 唯一色源 / 暗色派生 | Task 1 |
| 密度（控件 28/查询 28/紧凑 24/行 28/表头 32） | Task 1、4、5 |
| Element 默认尺寸 small + 字体档位保留 | Task 2 |
| `v-enter-next` + `useErpHotkeys` + IME 守卫 | Task 2、4、10 |
| Erp 类型层 + 物料/库存适配器 | Task 3 |
| ErpEditableTable / MaterialSelectorDialog / ErpMasterDetailLayout | Task 4 |
| ErpQueryListPage 重建于 DataTable + Pagination，保留 props/events/expose | Task 5 |
| ErpAuditTimeline / ErpRoleDashboard（不接假业务数据） | Task 6、7（仅 DEV mock） |
| DEV `/dev/erp-kit` 预览，生产不暴露 | Task 7、8 |
| 采购订单列表迁移 + 全页编辑隐藏路由 + 权限 | Task 9-11 |
| 回归清单（校验/审批/关闭/删除/版本/快捷键） | Task 12 |
| 不改后端菜单，不新增依赖 | Global Constraints + Task 0 |

**2. 占位符扫描**

本计划不含 “TBD / TODO / 稍后实现 / 类似上文” 等占位内容；所有新增文件均给出完整代码，所有修改点均给出精确替换文本。

**3. 类型一致性检查**

- `warehouseCode → warehouseSiteId`、`categoryCode → categoryId` 在类型、适配器、三个组件、DEV mock 中保持同名。
- `ErpMaterialItem.baseUnitId` 在适配器 → `mapMaterialToRow` → 采购订单 `unitId` 链路一致。
- `ErpMasterFormData` 索引签名改为 `any`，保证 `PurchaseOrder` 可双向 v-model。
- `ErpListQueryParams.sortOrder` 传 `'ascending' | 'descending'`，与类型定义一致。
- `ErpQueryListPage` 的 `fetchList` 返回 `ErpListPageResponse<T>`；采购订单使用外部 `rows` 模式，不依赖该签名。

**已知偏差（已在实现中处理）**

- 交付版 `ErpQueryListPage` 自带 `el-table` 与抽屉；本计划按 spec 改为 `DataTable + Pagination`，因此不再内置行双击事件；采购订单保留下拉按钮与单号点击打开既有详情抽屉。
- 交付版 `ErpEditableTable` 单元格 `padding: 4px 6px` 在 28px 行高下会挤压输入框，本计划改为 `2px 6px`（24px 控件 + 4px 内边距 = 28px）。
- `ErpQueryListPage.showSummary` 从“表格合计行”改为“表格下方本页合计条”，因为 DataTable 目前不支持 footer 汇总；采购订单传 `false`，不影响现有页面。
