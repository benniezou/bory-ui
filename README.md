# bory-ui · 企业管理系统前端

BORY 企业管理系统的前端工程（基于 RuoYi-Vue3 脚手架风格演进），Vue 3 + TypeScript + Element Plus，
覆盖系统管理与 ERP 各业务域页面：物料/BOM 主数据、采购、库存、生产与计划（MRP/PMC）、委外、
质量（QMS）、资产/设备/模具、客户与销售、项目、财务、数据处理、站点等。

配套后端：`bory`（Spring Boot 多模块工程），开发环境默认运行在 `http://localhost:8080`。

## 技术栈

| 分类 | 选型 |
| --- | --- |
| 框架 | Vue 3.5.46（Composition API + `<script setup>`） |
| 语言 | TypeScript 5.9.3 |
| 构建 | Vite 6.4.6（`vite/plugins` 统一装配插件） |
| UI | Element Plus 2.14.4 + `@element-plus/icons-vue` |
| 状态/路由 | Pinia 3.0.4、Vue Router 4.6.5 |
| 请求 | Axios 1.21.1 |
| 图表/编辑器 | ECharts 6.1.0、Vue Quill（富文本）、Vue Cropper（头像裁剪） |
| 样式 | Sass（sass-embedded） |

## 快速开始

环境要求：Node.js ≥ 20（本机验证使用 Node 24）、npm。

```bash
npm install
npm run dev        # 启动开发服务器：http://localhost:80（自动打开浏览器）
```

开发代理写在 `vite.config.ts`：`/dev-api` → `http://localhost:8080`，转发时去掉 `/dev-api` 前缀；
`/v3/api-docs`（springdoc）也走同一代理。

> 后端换端口（例如本机用 8082）时，改 `vite.config.ts` 顶部的 `baseUrl` 常量即可。

### 环境文件

| 文件 | 用途 |
| --- | --- |
| `.env.development` | 开发环境：`VITE_APP_TITLE`（浏览器标题）、`VITE_APP_ENV`、`VITE_APP_BASE_API`（默认 `/dev-api`） |
| `.env.staging` | 预发布构建（`npm run build:stage`） |
| `.env.production` | 生产构建（`npm run build:prod`） |

### 构建与门禁

```bash
npm run build:prod     # 生产构建，产物在 dist/
npm run build:stage    # 预发布构建
npm run preview        # 本地预览构建产物
npm run type-check     # vue-tsc --noEmit 类型门禁
```

> `type-check` 目前存在少量历史基线报错（FormInstance 命名空间、泛型组件等）。
> 合入前要求：不新增类型错误；新增 API 字段必须同步补 `src/types/api/**` 声明。

## 目录结构

```text
src/
├── api/            # 按业务域拆分的接口封装（asset、purchase、qms、system、site…）
├── views/          # 页面，目录与后端 Controller 分包基本一一对应
├── components/     # 通用组件（分页、字典标签、导入对话框、扩展面板等）
├── composables/    # 组合式函数
├── directive/      # 指令（v-hasPermi 权限控制等）
├── layout/         # 布局与导航框架
├── router/         # 静态/动态路由与守卫
├── store/          # Pinia（用户、权限、字典、标签页等）
├── types/api/      # 与后端 DTO 对应的 TS 类型（手工同步，springdoc 生成在计划中）
├── utils/          # 请求、下载、校验、日期等工具
└── settings.ts     # 系统标题等运行期设置
vite/               # 构建插件装配
```

## 业务域与页面（`src/views/`）

| 域 | 说明 |
| --- | --- |
| `system` / `monitor` | 系统管理（用户/角色/菜单/字典/参数/公告）与监控（在线用户、操作日志、缓存、服务器） |
| `material` / `md` / `site` | 物料主档、BOM、图纸；站点/厂房档案 |
| `purchase` / `supplier` | 采购协议/订单/收料/申请/寻源；供应商主档 |
| `inv` | 库存：入库/出库/调拨/盘点/预留 |
| `production` / `pmc` / `outsource` / `pm` | 生产工单与检验、MRP 与排程齐套、委外订单、项目管理 |
| `qms` | 质量：检验项目/方案、巡检、NCR/CAPA、冻结 |
| `asset` / `eam` / `tooling` | 资产台账与折旧、设备点检保养维修、模具寿命与使用 |
| `customer` / `sales` | 客户主档（地址/银行/联系人/合约）与销售订单/发货 |
| `fms` | 财务看板 |
| `dispatch` | 数据处理（SQL 视图与调度入口） |

## 开发约定

1. **权限**：按钮级用 `v-hasPermi="['域:资源:动作']"`，与后端 `@PreAuthorize`、`sys_menu` 权限串三处一致。
2. **字典**：选项统一走 `useDict(...)` 与 `<dict-tag>`，字典值由后端「字典管理」维护，前端不硬编码。
3. **类型**：`src/types/api/**` 与后端 DTO 手工同步；字段改名时前后端同批修改（后续由 springdoc 生成替代）。
4. **接口**：统一走 `src/utils/request.ts`（携带 Token、统一错误提示）；新接口先封装进 `src/api/<域>/`。
5. **组件复用**：资产类页面复用 `ItExtensionPanel` 等扩展面板，不在页面内重复造表单。
6. **提交纪律**：不提交本地 `.env.*.local`、不提交 `dist/`；验证以真实浏览器点检为准，不以「编译通过」当验收。

## 相关仓库

- 后端：`bory`（本机工作区 `~/Desktop/bory`），默认端口 8080。
- 目录中的 `docs/` 为本地辅助资料，不属于构建产物。

## 许可证

见 [LICENSE](./LICENSE)。
