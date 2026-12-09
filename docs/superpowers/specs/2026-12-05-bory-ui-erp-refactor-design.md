# Bory-UI 工业级 ERP 界面改善设计（全量改造）

- 日期：2026-12-05
- 状态：设计已确认，待实施规划
- 参考：《Bory-UI-ERP 前端架构与组件详细设计方案（v1.0）》+ `Downloads/src` 交付组件
- 目标工程：`/Users/bennie.zou/Desktop/benerp/bory-ui`（RuoYi-Vue3 基座的 ERP 管理端）

## 1. 背景与目标

bory-ui 已具备完整业务模块（采购、库存、生产、委外、销售、质检、资产、工装、调度、主数据、系统管理，共 226 个 Vue 文件、约 140 个业务页面）和一套自建的工业风 token 体系，但业务页面仍以「RuoYi 式列表 + 弹窗表单 + 详情抽屉」为主，信息密度、开单效率与流程协同感不足。

本次改善的目标：

1. 按设计文档落地**紧凑高密度工业界面**（控件 28px、表格行 28px、硬朗小圆角、等宽数字）。
2. 建设**统一组件层**：高密度查询列表壳、全页单据主从布局、类 Excel 可编辑明细表、物料远程选择、角色工作台、审批时间线、键盘流。
3. **全量改造**全部业务页面的交互形态与视觉密度，系统/监控页仅样式跟随。
4. 全程保留暗色模式与字号档位能力，不新增 npm 依赖、不依赖后端菜单调整。

## 2. 决策记录（2026-12-05）

| 决策 | 结论 |
|---|---|
| 落地形态 | 全量改造（分 4 批覆盖全部业务页面） |
| 设计 Token | 改用文档配色（#1D4ED8 工业蓝 + 冷灰），作为唯一色值来源 |
| 暗色模式 | 保留，按文档浅色体系推导一套暗色值 |
| 整体方案 | 方案 A：统一组件层 + 分阶段全量迁移（拒绝双轨、拒绝纯换肤） |
| 编码规则组件 | 不集成 `ErpCodeRuleConfig`（现有 `views/system/number/rule/designer.vue` + `api/system/number.ts` 为后端驱动、带版本/发布/日志，能力更强） |

## 3. 现状事实（设计依据）

- 设计 token：`src/assets/styles/tokens.scss` 为唯一色值来源，配套 `element-overrides.scss`、`business.scss`、`layout.scss`、`legacy-pages.scss`（存量页面兜底）；支持 `html.dark` 与字号三档（`utils/fontSize.ts`）。
- 既有共享组件：`DataTable`（列配置驱动、tone 映射、树形）、`SearchPanel`、`FormSection`、`Pagination`，其中 DataTable 仅被 8 个系统/监控页使用，业务页仍用原生 el-table。
- 业务页面模式：`index.vue` 列表 + `XxxFormDialog.vue` 弹窗编辑 + `XxxDetailDrawer.vue` 详情抽屉；明细行在弹窗内用原生 el-table 编辑。
- 路由：RuoYi 后端动态菜单 + 前端 `constantRoutes` / `dynamicRoutes`（后者按 permissions 过滤注册），可在前端静态注册隐藏编辑页路由，无需改后端菜单。
- 后端缺口：无审批节点/字段变更日志接口；仅库存工作台有 summary/todo 聚合接口；无物料批量库存查询端点（`pageStock` 支持按仓库 + 物料模糊分页）。
- 交付组件（`Downloads/src`，共 3100 行）：组件内硬编码 228 处十六进制色值、未走项目 token，且与项目既有组件能力重叠（列表页 / 编码规则）。
- 环境：`localhost:8080` 后端当前不可达；可运行 `vite`、`vue-tsc`、`vite build`。

## 4. 设计系统规范

### 4.1 Token 体系（重建 `tokens.scss`）

固定结构色：

| Token | 值 | 用途 |
|---|---|---|
| `$brand-900` | `#0B1220` | 侧栏最深底色 |
| `$brand-800` | `#0F172A` | 侧栏 / 结构底色 |
| `$brand-700` | `#1E293B` | 结构 hover |
| `$brand-600` | `#334155` | 结构次级 |
| `$accent-700` | `#1E40AF` | 主色 pressed |
| `$accent-600` | `#1D4ED8` | 主品牌 / 主按钮 / 链接 / 焦点 |
| `$accent-500` | `#3B82F6` | 主色 hover / 暗色主色 |
| `$accent-100` | `#DBEAFE` | 选中浅底 |
| `$accent-50` | `#EFF6FF` | 极浅底 |

主题变量（浅色 `:root` / 暗色 `html.dark`）：

| 变量 | 浅色 | 暗色 |
|---|---|---|
| `--erp-page-bg` | `#F1F5F9` | `#0B1220` |
| `--erp-surface` | `#FFFFFF` | `#111C2E` |
| `--erp-surface-2` | `#F8FAFC` | `#16233A` |
| `--erp-surface-3` | `#E9EEF4` | `#1C2A42` |
| `--erp-border` | `#CBD5E1` | `#334155` |
| `--erp-border-strong` | `#94A3B8` | `#475569` |
| `--erp-border-light` | `#E2E8F0` | `#1E293B` |
| `--erp-text-1` | `#0F172A` | `#E2E8F0` |
| `--erp-text-2` | `#334155` | `#CBD5E1` |
| `--erp-text-3` | `#64748B` | `#94A3B8` |
| `--erp-text-4` | `#94A3B8` | `#64748B` |
| `--erp-heading` | `#0F172A` | `#F1F5F9` |
| `--erp-code` | `#1E3A8A` | `#93C5FD` |
| `--erp-accent` | `#1D4ED8` | `#60A5FA` |
| `--erp-success` / bg / border | `#059669` / `#ECFDF5` / `#A7F3D0` | `#34D399` / `rgba(5,150,105,.15)` / `rgba(5,150,105,.36)` |
| `--erp-warning` / bg / border | `#D97706` / `#FFFBEB` / `#FDE68A` | `#FBBF24` / `rgba(217,119,6,.15)` / `rgba(217,119,6,.36)` |
| `--erp-danger` / bg / border | `#DC2626` / `#FEF2F2` / `#FECACA` | `#F87171` / `rgba(220,38,38,.15)` / `rgba(220,38,38,.36)` |
| `--erp-info` / bg / border | `#1D4ED8` / `#EFF6FF` / `#BFDBFE` | `#60A5FA` / `rgba(29,78,216,.15)` / `rgba(29,78,216,.36)` |
| `--erp-row-hover` | `#F8FAFC` | `#16233A` |
| `--erp-tab-hover` | `#E2E8F0` | `#1E293B` |
| `--erp-mask` | `rgba(241,245,249,.62)` | `rgba(8,14,24,.68)` |
| `--erp-scrollbar` / hover | `#CBD5E1` / `#94A3B8` | `#334155` / `#475569` |

约束：十六进制色值只允许出现在 `tokens.scss`；页面与组件样式一律引用 token（沿用项目既有纪律）。

### 4.2 密度与排版

| 项 | 现值 | 新值 |
|---|---|---|
| 表单控件高 `$h-control` | 32px | **28px** |
| 查询控件 `$h-search` | 30px | **28px** |
| 紧凑控件 / 小按钮 `$h-compact` | 26px | **24px** |
| 按钮高 `$h-btn` | 32px | **28px** |
| 表格数据行 `$row-height` | 34px | **28px** |
| 表头 `$header-height` | 32px | 32px（不变） |
| 表格单元格内边距 | — | **4px 8px** |
| 圆角 | 3/2/4px | 不变（已符合文档） |
| 字号 | 13/12/11.5px | 不变（保留三档缩放） |
| 侧栏 / 顶栏 / 标签页 / 菜单尺寸 | 200/56/32/36·34 | 侧栏 224→200px（2026-12-05 反馈） |

排版规则：金额、单价、数量、库存、序号强制 `font-variant-numeric: tabular-nums`；单据号/物料编码统一等宽字体栈（复用 `$font-mono`，`.erp-code`）。

可编辑明细表默认行高 28px；若输入控件在 28px 行内视觉拥挤，允许页面级通过组件 `rowHeight` prop 覆盖为 30px（不改全局）。

> 实现备注（2026-12-05，P0 定稿）：Element Plus 全局尺寸采用 `small` 档（控件高 24px），与上表「表单控件 28px」存在档位差异。因 Element 无 28px 预设，若全局覆盖 `--el-component-size` 需全站视觉回归，而当前浏览器视口不可用无法验收，故 P0 保留 24px 紧凑档，28px 目标以行高/间距 token 逼近；后续恢复可视化验收后可统一上调并复核。台账裁决 R20。

### 4.3 连带文件

- `element-overrides.scss`：主色 `#1D4ED8`（暗色 `#3B82F6`），`--el-component-size` 28px、小号 24px，表格行高/表头/内边距覆盖，圆角维持小值，暗色通过 `html.dark` 适配。
- `business.scss`：`.erp-tag` 状态色映射到新语义色（info/ok/warn/bad/mute），`.erp-code`、数字列样式沿用类名不改页面。
- `layout.scss`：侧栏日间默认白底（`theme-light`，沿用白色侧栏），暗色模式固定石板深色（`$brand-800`）；菜单激活态用主色浅底；侧栏宽度 200px。
- `utils/theme.ts`：`DARK_MIX_BASE` 改为 `#0B1220`，暗色柔化基准改为 `#111C2E`，与新 token 对齐。
- `legacy-pages.scss`：不改，继续兜底未迁移页面（token 自动换色）。

## 5. 组件层设计

### 5.1 目录与职责

```
src/components/Erp/
  ErpQueryListPage.vue        列表页壳（组合 DataTable + Pagination + 筛选区 + 列设置 + 抽屉插槽）
  ErpMasterDetailLayout.vue   全页单据布局（吸顶操作栏 / 状态印章 / 4 列紧凑表单）
  ErpEditableTable.vue        类 Excel 可编辑明细表
  MaterialSelectorDialog.vue  物料远程搜索弹窗
  ErpAuditTimeline.vue        审批节点与操作审计时间线（适配器驱动）
  ErpRoleDashboard.vue        角色化工作台（首页 v2）
  adapters/materialStock.ts   现有 API → 组件 props 适配器
  types/                      组件类型定义（移植并适配现有类型风格）
src/composables/useErpHotkeys.ts   Alt+S 保存 / Alt+N 新增
src/directive/common/enterNext.ts  v-enter-next 全局指令
```

### 5.2 整合决策

1. **单一表格引擎**：`ErpQueryListPage` 内部复用现有 `DataTable` + `Pagination`，不引入第二套表格实现。新增能力：默认展示 3 项高频筛选 + 可折叠高级筛选、列显隐与左右固定（localStorage 持久化，key 为页面唯一 `storageKey`）、单号列（`docNo`）点击滑出详情抽屉、工具栏插槽。现有 8 个系统页继续直接使用 DataTable，不强制迁移。
2. **单据编辑改全页**：单据类页面的新建/编辑从弹窗升级为全页路由页，使用 `ErpMasterDetailLayout`；路由注册到 `src/router/index.ts` 的 `dynamicRoutes`（`hidden: true` + `permissions` 校验），不改后端菜单。列表页保留并升级详情抽屉。主数据类页面保留抽屉/弹窗表单，仅做紧凑化与列配置化。
3. **键盘流全局化**：`v-enter-next` 在 `src/directive/index.ts` 全局注册（Enter 下一控件、Shift+Enter 反向、Textarea `Ctrl/Cmd+Enter` 跳出、下拉弹层展开时优先选值）；`useErpHotkeys` 按页面绑定 Alt+S/Alt+N，防重复触发，只读/已审核状态自动禁用。
4. **数据适配层隔离后端**：
   - `createMaterialFetcher()`：基于 `listMaterial`（分页；关键字为编码样式时查 `materialCode`，否则查 `materialName`，含中文时优先名称），映射为组件 `fetchMaterials` 出参 `{ rows, total }`；同时提供 `listMaterialOptions` 的 200 条下拉数据源复用。
   - `createBatchStockFetcher()`：基于 `pageStock` 按 `warehouseSiteId` 拉取（pageSize 500 分页聚合），客户端按 `materialId` 汇总 `availableQty`（=在库-预留-冻结）；无仓库上下文的单据（如采购订单）默认不启用库存列。该实现为过渡方案，后端批量库存端点纳入建议清单。
5. **审批时间线**：组件保留，`P4` 前不上屏（无后端接口，不展示假数据 UI）；接口就绪后通过适配器接线。
6. **角色工作台**：优先接入库存工作台 `getDashboardSummary/getDashboardTodo`；待办块按角色使用各单据列表接口的待审过滤（查询后聚合展示）；无数据的 KPI 块空态降级。四角色（SCM/MRP/WMS/OPS）配置化。
7. **样式纪律**：所有 Erp 组件样式重写为 token 引用，消灭 228 处硬编码 hex；支持暗色与字号档位；不新增 npm 依赖。

### 5.3 组件契约（关键行为）

- `ErpEditableTable`：保留交付版能力（Enter/Shift+Enter 单元格跳转、末行末格自动增行、数量×单价实时重算与汇总、库存列低于需求标红、仓库变更批量刷新库存并做请求序号防竞态、物料弹窗多选带入、只读模式）。属性语义对齐项目数据模型：仓库上下文字段定为 `warehouseSiteId`（交付版 `warehouseCode` 重命名），`fetchMaterials`/`fetchBatchStock` 由适配器注入。
- `ErpMasterDetailLayout`：吸顶操作栏（返回、标题 + 单号胶囊、状态标签、上一张/下一张、保存/审核/反审核/打印插槽）；右上角斜向状态印章（draft/pending/approved/completed/rejected 可映射）；4/2/1 列响应式表单插槽；暴露 `validateHeader()`。
- `MaterialSelectorDialog`：防抖搜索、分类过滤、批量多选、带入映射回调（`mapMaterialToRow`）。
- `ErpQueryListPage`：props 对齐交付版（columns/data/loading/total/查询模型/`storageKey`），内部改用 DataTable；事件保留 `query`/`reset`/`row-click` 等语义。
- `v-enter-next`：跳过 disabled/readonly/hidden 控件；聚焦时滚动入视口；与 Element Plus 弹层组件（select/date-picker）协同。
- `useErpHotkeys({ onSave, onNew, canSave, canNew })`：Alt+S / Alt+N，`preventDefault`，忽略输入法组合态。

## 6. 页面迁移蓝图（全量）

### 6.1 页面原型分类

| 类型 | 说明 | 处理方式 |
|---|---|---|
| A 单据类 | 列表 + 新建/编辑 + 详情，明细子表 | 列表壳 + 全页主从编辑 + 详情抽屉 + 快捷键 |
| B 主数据类 | 主档 CRUD，无明细流程 | 列表壳 + 抽屉/弹窗表单（紧凑化），列配置化 |
| C 工作台 | 首页、库存看板 | 角色工作台 / 看板对齐 |
| D 系统/监控/工具 | RuoYi 系统管理、监控、Swagger、代码生成 | 仅样式跟随，不结构改造 |

### 6.2 批次计划与范围

**P0 · 基础层**（独立提交，便于回滚）

- 重建 tokens / element-overrides / business / layout / theme.ts
- 组件层落位与样式重写、适配器、全局指令与 composables、`main.ts` 接入（Element 默认 `size: 'small'`，用户选择器仍可覆盖）
- DEV-only 预览路由 `/dev/erp-kit`（`import.meta.env.DEV` 守卫，不进生产包），用 mock 数据展示 6 个组件明/暗两套
- 验收：`vue-tsc --noEmit` 0 错误、`vite build` 成功；登录页/首页/8 个 DataTable 页/暗色切换走查

**P1 · 模板页：采购订单（purchase/order）**

- 列表 → `ErpQueryListPage`；编辑 → 全页 `ErpMasterDetailLayout` + `ErpEditableTable`（物料弹窗、金额汇总、键盘流；不启用库存列）；详情抽屉保留；Alt+S/N 启用
- 反向打磨组件 API，此后批次只套模板
- 验收：新增/修改/删除/审批/关闭/筛选/分页/列设置/暗色/快捷键全功能回归

**P2 · 供应链交易单据（约 30 页，按模块串行）**

- 采购：requisition / receipt / agreement / sourcing（order 已在 P1）
- 库存：receipt / issue / transfer / count（启用库存列 + 仓库联动）
- 生产：order / mrp / inspection
- 委外：order / receipt / issue / return / reconcile
- 销售：order / delivery
- 质检：ncr / inspLot / baseline
- 客户：contract
- 工装：usage / life（使用单与放行审批）
- 验收：按 6.4 每页回归清单逐页通过

**P3 · 主数据与支撑域（约 60+ 页）**

- 物料：info / bom；供应商 info；客户 info；地点 site/info；工装 archive/config；资产 info/repair/inspection/change/scrap/capitalization/depreciation；调度 info/standard/source/api/sqldev；工具 build
- 列表壳 + 抽屉/弹窗表单；原生 el-table 列表逐页替换为列配置驱动
- P3 内的资产/工装单据（维修、点检、变更、报废、放行等）默认沿用抽屉表单，若某页明细需要类 Excel 编辑，再单独升级为全页主从模板
- 验收：CRUD 回归 + 暗色走查

**P4 · 工作台与收尾**

- 首页 → `ErpRoleDashboard`；`inv/dashboard` 对齐；系统/监控仅样式核对
- `ErpAuditTimeline` 接口就绪后接线（本期不接线）
- 清理废弃 Dialog 组件与失效样式；更新 README/开发说明（组件用法、迁移模板）
- 验收：首页角色切换、快捷入口、待办跳转；全站暗色终检；构建产物检查

### 6.3 每页迁移契约（统一模板）

1. 列配置：金额/数量右对齐 + 精度 + `tabular-nums`；状态列统一 tone 映射（沿用现有业务语义映射表）；单号列 `docNo` → 抽屉；操作列固定右侧。
2. 筛选区：默认 3 项高频条件，其余折叠；重置与查询行为不变。
3. 列设置：显隐 + 左右固定，`storageKey` 全项目唯一（模块-页面）。
4. 权限：`v-hasPermi` 指令与 `checkPermi` 逻辑原样保留。
5. 快捷键：列表页 Alt+N 新建；编辑页 Alt+S 保存（状态不允许时禁用）。
6. 详情：抽屉宽度沿用现有（76% 或等价），内容分区（基本信息 / 明细 / 审批状态）。
7. 暗色：页面完成后必须切换暗色走查。

### 6.4 每页回归清单

查询 / 重置 / 分页 / 列设置持久化 / 新建 / 编辑校验 / 明细增删行与键盘跳格 / 审批与反审核 / 关闭或作废 / 详情抽屉 / 权限按钮显隐 / 暗色 / 字号档位 / 快捷键。

## 7. 验证策略

- 每批次：`vue-tsc --noEmit` 0 错误；`vite build`（prod）成功；不引入新依赖。
- 组件视觉：DEV-only `/dev/erp-kit` 预览页（明/暗、字号三档），无后端即可验证。
- 业务页面：需要后端 `localhost:8080`。若可用，逐页浏览器走查并留存截图；若不可用，明确标注「未浏览器验证」的页面清单，不以构建通过代替功能验证。
- 变更隔离：P0 换肤独立提交；页面迁移按模块提交，便于二分回滚。
- 可访问性：状态色在白底/暗底上的文本对比度按 WCAG AA 常用阈值检查；键盘焦点可见。

## 8. 风险与依赖

| 风险 | 应对 |
|---|---|
| 审批时间线无后端接口 | 组件适配器驱动，P4 前不接线；输出后端接口建议 |
| 跨角色 KPI 无聚合接口 | 库存数据先接，其余角色待办用列表接口聚合，KPI 空态降级 |
| 无批量库存端点 | `pageStock` 适配器 + 客户端聚合；量大时建议后端新增批量端点 |
| 全页编辑路由与动态菜单 | `dynamicRoutes` 静态注册 + permissions 校验，不改后端菜单 |
| 全站换色影响存量页面 | P0 独立提交；`legacy-pages.scss` 兜底；逐页暗色走查 |
| 仓库存在未提交改动（编号规则/资产/字典等） | 实施前与用户确认：先提交/暂存，避免冲突 |
| 键盘流与 Element 弹层冲突 | 指令内置规避；每页回归清单覆盖 |
| 28px 行高在可编辑表内拥挤 | 组件 `rowHeight` 可调，页面级覆盖 30px |

## 9. 非目标（Out of Scope）

- 不集成 `ErpCodeRuleConfig`；不改动现有编码规则 designer 的交互与接口。
- 不新增后端接口、不改后端菜单与权限数据。
- 系统/监控/代码生成页不做结构重构（仅样式跟随）。
- 不新增 npm 依赖；不做虚拟滚动（分页列表已满足）。
- 不做国际化改造。
- 不重写已有 8 个系统页的 DataTable 用法。

## 10. 后端建议清单（随实施输出）

1. 审批流接口：单据审批节点列表 + 操作审计日志（含字段新旧值），支撑 `ErpAuditTimeline`。
2. 批量库存查询端点：按仓库 + materialId 集合批量返回可用量，替代 `pageStock` 客户端聚合。
3. 角色工作台聚合接口：按角色返回 KPI + 待办 + 预警，避免前端多接口拼装。
4. 物料统一关键字搜索参数（keyword 同时匹配编码/名称/规格），简化适配器规则。

## 11. 实施规划说明

- 第一份实施计划覆盖 **P0 + P1**（设计系统、组件层、采购订单模板页），验证组件 API 后定稿模板。
- P2、P3、P4 各自生成独立实施计划，按模块串行推进，每批次独立验收与提交。
- 实施前需确认仓库内未提交改动（编号规则/资产/字典等）的处理方式（提交或暂存）。

