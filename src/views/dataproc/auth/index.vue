
<template>
  <section class="link-workspace">
    <el-row class="workspace-container">
      <!-- ==================== 第一栏：公司 ==================== -->
      <el-card class="panel corp-panel" :body-style="bodyStyle">
        <header class="panel-header">
          <span class="panel-title">🏢 公司</span>
          <el-button type="primary" size="small" icon="Plus" circle @click="corpDialogRef?.open()"
                     v-hasPermi="['auth:corp:add']"/>
        </header>
        <nav class="panel-search">
          <el-input v-model="corpFilter" placeholder="搜索公司..." clearable prefix-icon="Search" size="small"/>
        </nav>
        <el-scrollbar class="panel-body" v-loading="corpLoading">
          <article v-for="corp in filteredCorps" :key="corp.id" class="list-item"
                   :class="{ active: selectedCorp?.id === corp.id }" @click="selectCorp(corp)">
            <el-row class="item-main" justify="space-between" align="middle">
              <span class="item-name">{{ corp.corpName }}</span>
              <!-- 显示该公司下的应用数量 -->
              <el-tag size="small" type="info">{{ getAppsByCorp(corp.id).length }} 应用</el-tag>
            </el-row>
            <el-text class="item-sub" truncated>{{ corp.corpId }}</el-text>
            <el-space class="item-actions">
              <el-button link type="primary" icon="Edit" size="small" @click.stop="handleEditCorp(corp)"
                         v-hasPermi="['auth:corp:edit']"/>
              <el-button link type="danger" icon="Delete" size="small" @click.stop="handleDeleteCorp(corp)"
                         v-hasPermi="['auth:corp:remove']"/>
            </el-space>
          </article>
          <el-empty v-if="filteredCorps.length === 0" description="暂无公司" :image-size="60"/>
        </el-scrollbar>
        <!-- 选中公司后底部展示详情 -->
        <footer class="panel-footer" v-if="selectedCorp">
          <el-descriptions :column="1" size="small" class="detail-info">
            <el-descriptions-item label="标识">{{ selectedCorp.corpId }}</el-descriptions-item>
            <el-descriptions-item label="地址">{{ selectedCorp.baseUrl }}</el-descriptions-item>
            <el-descriptions-item label="类型">{{ selectedCorp.apiType }}</el-descriptions-item>
          </el-descriptions>
        </footer>
      </el-card>

      <!-- ==================== 第二栏：应用 ==================== -->
      <!-- 依赖：需先选中公司才能操作，新增时传入 selectedCorp.id 作为 corpId -->
      <el-card class="panel app-panel" :body-style="bodyStyle">
        <header class="panel-header">
          <span class="panel-title">📱 应用</span>
          <el-button type="primary" size="small" icon="Plus" circle @click="appDialogRef?.open(selectedCorp?.id)"
                     :disabled="!selectedCorp" v-hasPermi="['auth:info:add']"/>
        </header>
        <nav class="panel-search">
          <el-input v-model="appFilter" placeholder="搜索应用..." clearable prefix-icon="Search" size="small"/>
        </nav>
        <el-scrollbar class="panel-body" v-loading="appLoading">
          <article v-for="app in filteredApps" :key="app.id" class="list-item"
                   :class="{ active: selectedApp?.id === app.id }" @click="selectApp(app)">
            <el-row class="item-main" justify="space-between" align="middle">
              <span class="item-name">{{ app.appName }}</span>
              <!-- 显示该应用下的接口定义数量 -->
              <el-tag size="small" type="info">{{ getDefsByApp(app.id).length }} 接口</el-tag>
            </el-row>
            <el-text class="item-sub" truncated>{{ app.appKey }}</el-text>
            <el-space class="item-actions">
              <el-button link type="primary" icon="Edit" size="small" @click.stop="handleEditApp(app)"
                         v-hasPermi="['auth:info:edit']"/>
              <el-button link type="danger" icon="Delete" size="small" @click.stop="handleDeleteApp(app)"
                         v-hasPermi="['auth:info:remove']"/>
            </el-space>
          </article>
          <el-empty v-if="!selectedCorp" description="请先选择公司" :image-size="60"/>
          <el-empty v-else-if="filteredApps.length === 0" description="暂无应用" :image-size="60"/>
        </el-scrollbar>
        <!-- 选中应用后底部展示详情 -->
        <footer class="panel-footer" v-if="selectedApp">
          <el-descriptions :column="1" size="small" class="detail-info">
            <el-descriptions-item label="Key">{{ selectedApp.appKey }}</el-descriptions-item>
            <el-descriptions-item label="加密">{{ selectedApp.encryptType }}</el-descriptions-item>
            <el-descriptions-item label="认证">{{ selectedApp.authConfig }}</el-descriptions-item>
          </el-descriptions>
        </footer>
      </el-card>

      <!-- ==================== 第三栏：接口定义 ==================== -->
      <!-- 依赖：需先选中应用才能操作 -->
      <!-- 子组件：definition.vue 内嵌编辑器，通过 ref 调用 openAdd/openEdit -->
      <el-card class="panel def-panel" :body-style="bodyStyle">
        <header class="panel-header">
          <span class="panel-title">🔌 接口定义</span>
          <el-button type="primary" size="small" icon="Plus" @click="handleAddDef" :disabled="!selectedApp"
                     v-hasPermi="['auth:definition:add']">新增
          </el-button>
        </header>
        <nav class="panel-search">
          <el-input v-model="defFilter" placeholder="搜索接口..." clearable prefix-icon="Search" size="small"/>
        </nav>
        <!-- HTTP 方法筛选工具栏 -->
        <section class="def-toolbar" v-if="selectedApp">
          <el-radio-group v-model="methodFilter" size="small">
            <el-radio-button value="">全部</el-radio-button>
            <el-radio-button value="GET">GET</el-radio-button>
            <el-radio-button value="POST">POST</el-radio-button>
            <el-radio-button value="PUT">PUT</el-radio-button>
            <el-radio-button value="DELETE">DELETE</el-radio-button>
          </el-radio-group>
        </section>
        <el-scrollbar class="panel-body def-body" v-loading="defLoading">
          <article v-for="def in filteredDefs" :key="def.id" class="def-item"
                   :class="{ active: selectedDef?.id === def.id }" @click="selectDef(def)">
            <el-tag :type="methodTagType(def.requestMethod)" size="small" effect="dark" class="method-tag">
              {{ def.requestMethod }}
            </el-tag>
            <el-text class="def-url" truncated>{{ def.apiUrl }}</el-text>
            <el-text class="def-name" truncated>{{ def.apiName }}</el-text>
            <el-space class="def-actions">
              <el-button link type="primary" icon="Edit" size="small" @click.stop="handleEditDef(def)"
                         v-hasPermi="['auth:definition:edit']"/>
              <el-button link type="danger" icon="Delete" size="small" @click.stop="handleDeleteDef(def)"
                         v-hasPermi="['auth:definition:remove']"/>
            </el-space>
          </article>
          <el-empty v-if="!selectedApp" description="请先选择应用" :image-size="60"/>
          <el-empty v-else-if="filteredDefs.length === 0" description="暂无接口定义" :image-size="60"/>
        </el-scrollbar>

        <!-- 接口定义编辑器子组件（新增/编辑复用） -->
        <!-- @success: 保存成功后刷新接口定义列表 -->
        <!-- @cancel: 取消编辑时清除选中状态 -->
        <Definition ref="defEditorRef" @success="loadDefs" @cancel="selectedDef = null"/>
      </el-card>
    </el-row>

    <!-- 公司对话框（挂在顶层避免被面板 overflow 裁剪） -->
    <CorpDialog ref="corpDialogRef" @success="loadCorps"/>
    <!-- 应用对话框 -->
    <AppDialog ref="appDialogRef" @success="loadApps"/>
  </section>
</template>

<script setup lang="ts" name="ApWorkspace">
/**
 * API 模块：src/api/dataproc/auth/corp.ts     → listCorp, delCorp
 *           src/api/dataproc/auth/app.ts      → listApp, delApp
 *           src/api/dataproc/auth/definition.ts → listDefinition, delDefinition
 *
 * 子组件：
 *   ./corpDialog.vue   - 公司新增/编辑（defineExpose: open, openEdit）
 *   ./appDialog.vue    - 应用新增/编辑（defineExpose: open, openEdit）
 *   ./definition.vue   - 接口定义编辑器（defineExpose: openAdd, openEdit, showEditor）
 *
 * 类型定义：
 *   src/types/api/dataproc/auth/corp.ts    → ApiCorp
 *   src/types/api/dataproc/auth/info.ts    → ApiApp
 *   src/types/api/dataproc/auth/definition.ts → Definition
 */
import {listCorp, delCorp} from "@/api/dataproc/auth/corp"
import {listApp, delApp} from "@/api/dataproc/auth/app"
import {listDefinition, delDefinition} from "@/api/dataproc/auth/definition"
import CorpDialog from "./corpDialog.vue"
import AppDialog from "./appDialog.vue"
import Definition from "./definition.vue"

const {proxy} = getCurrentInstance() as any

// el-card body 样式：去掉内边距，使用 flex 列布局
const bodyStyle = { padding: '0', display: 'flex', flexDirection: 'column', flex: '1' }

// ==================== 子组件 ref ====================
const corpDialogRef = ref()   // CorpDialog 实例
const appDialogRef = ref()    // AppDialog 实例
const defEditorRef = ref()    // Definition 编辑器实例

// ==================== 加载状态 ====================
const corpLoading = ref(false)
const appLoading = ref(false)
const defLoading = ref(false)

// ==================== 搜索/筛选关键字 ====================
const corpFilter = ref('')     // 公司搜索关键字（匹配 corpName / corpId）
const appFilter = ref('')      // 应用搜索关键字（匹配 appName / appKey）
const defFilter = ref('')      // 接口搜索关键字（匹配 apiName / apiUrl）
const methodFilter = ref('')   // HTTP 方法筛选（GET/POST/PUT/DELETE，空=全部）

// ==================== 数据列表 ====================
// 一次性加载全部数据（pageSize: 1000），前端过滤
const corpList = ref<any[]>([])
const appList = ref<any[]>([])
const defList = ref<any[]>([])

// ==================== 当前选中项（三栏联动） ====================
const selectedCorp = ref<any>(null)  // 选中公司 → 过滤应用列表
const selectedApp = ref<any>(null)   // 选中应用 → 过滤接口定义列表
const selectedDef = ref<any>(null)   // 选中接口 → 打开编辑器

// ==================== 计算属性：前端过滤 ====================

/** 公司列表过滤（按名称或标识关键字） */
const filteredCorps = computed(() => {
  if (!corpFilter.value) return corpList.value
  const kw = corpFilter.value.toLowerCase()
  return corpList.value.filter((c: any) => c.corpName?.toLowerCase().includes(kw) || c.corpId?.toLowerCase().includes(kw))
})

/** 应用列表过滤（先按选中公司过滤，再按关键字） */
const filteredApps = computed(() => {
  if (!selectedCorp.value) return []
  let apps = appList.value.filter((a: any) => a.corpId === selectedCorp.value?.id)
  if (appFilter.value) {
    const kw = appFilter.value.toLowerCase()
    apps = apps.filter((a: any) => a.appName?.toLowerCase().includes(kw) || a.appKey?.toLowerCase().includes(kw))
  }
  return apps
})

/** 接口定义列表过滤（先按选中应用过滤，再按 HTTP 方法和关键字） */
const filteredDefs = computed(() => {
  if (!selectedApp.value) return []
  let defs = defList.value.filter((d: any) => d.appId === selectedApp.value?.id)
  if (methodFilter.value) defs = defs.filter((d: any) => d.requestMethod === methodFilter.value)
  if (defFilter.value) {
    const kw = defFilter.value.toLowerCase()
    defs = defs.filter((d: any) => d.apiName?.toLowerCase().includes(kw) || d.apiUrl?.toLowerCase().includes(kw))
  }
  return defs
})

// ==================== 工具函数 ====================

/** 获取指定公司下的应用列表（用于显示应用数量标签） */
const getAppsByCorp = (corpId: any) => appList.value.filter((a: any) => a.corpId === corpId)

/** 获取指定应用下的接口定义列表（用于显示接口数量标签） */
const getDefsByApp = (appId: any) => defList.value.filter((d: any) => d.appId === appId)

/** 根据 HTTP 方法返回对应 el-tag 类型颜色 */
const methodTagType = (m: any) => ({
  GET: 'success',     // 绿色
  POST: '',           // 默认蓝
  PUT: 'warning',     // 橙色
  DELETE: 'danger'    // 红色
} as Record<string, string>)[m || ''] || 'info'

// ==================== 数据加载（一次性获取全量，前端过滤） ====================

/** 加载公司列表 */
function loadCorps() {
  corpLoading.value = true
  listCorp({pageNum: 1, pageSize: 1000} as any).then((res: any) => {
    corpList.value = res.rows
  }).finally(() => {
    corpLoading.value = false
  })
}

/** 加载应用列表 */
function loadApps() {
  appLoading.value = true
  listApp({pageNum: 1, pageSize: 1000} as any).then((res: any) => {
    appList.value = res.rows
  }).finally(() => {
    appLoading.value = false
  })
}

/** 加载接口定义列表 */
function loadDefs() {
  defLoading.value = true
  listDefinition({pageNum: 1, pageSize: 1000} as any).then((res: any) => {
    defList.value = res.rows
  }).finally(() => {
    defLoading.value = false
  })
}

// ==================== 三栏选择联动 ====================

/** 选中公司 → 清空下级选择 */
function selectCorp(corp: any) {
  selectedCorp.value = corp
  selectedApp.value = null
  selectedDef.value = null
}

/** 选中应用 → 清空下级选择 */
function selectApp(app: any) {
  selectedApp.value = app
  selectedDef.value = null
}

/** 选中接口定义 → 打开编辑器（传入 baseUrl 用于显示完整 URL） */
function selectDef(def: any) {
  selectedDef.value = def
  defEditorRef.value?.openEdit(def, selectedCorp.value?.baseUrl)
}

// ==================== 公司 CRUD ====================

function handleEditCorp(corp: any) {
  corpDialogRef.value?.openEdit(corp)
}

/** 删除公司 → 确认后调用 API → 刷新列表 → 若删除的是当前选中项则清空联动 */
function handleDeleteCorp(corp: any) {
  proxy.$modal.confirm(`是否确认删除公司"${corp.corpName}"？`).then(() => delCorp(corp.id)).then(() => {
    proxy.$modal.msgSuccess('删除成功')
    loadCorps()
    if (selectedCorp.value?.id === corp.id) {
      selectedCorp.value = null;
      selectedApp.value = null;
      selectedDef.value = null
    }
  }).catch(() => {
  })
}

// ==================== 应用 CRUD ====================

function handleEditApp(app: any) {
  appDialogRef.value?.openEdit(app)
}

/** 删除应用 → 确认后调用 API → 刷新列表 → 若删除的是当前选中项则清空联动 */
function handleDeleteApp(app: any) {
  proxy.$modal.confirm(`是否确认删除应用"${app.appName}"？`).then(() => delApp(app.id)).then(() => {
    proxy.$modal.msgSuccess('删除成功')
    loadApps()
    if (selectedApp.value?.id === app.id) {
      selectedApp.value = null;
      selectedDef.value = null
    }
  }).catch(() => {
  })
}

// ==================== 接口定义 CRUD ====================

/** 新增接口定义 → 传入当前应用 ID 和公司 baseUrl */
function handleAddDef() {
  selectedDef.value = null
  defEditorRef.value?.openAdd(selectedApp.value?.id, selectedCorp.value?.baseUrl)
}

/** 编辑接口定义 → 复用 selectDef（会打开编辑器） */
function handleEditDef(def: any) {
  selectDef(def)
}

/** 删除接口定义 → 确认后调用 API → 刷新列表 */
function handleDeleteDef(def: any) {
  proxy.$modal.confirm(`是否确认删除接口"${def.apiName}"？`).then(() => delDefinition(def.id)).then(() => {
    proxy.$modal.msgSuccess('删除成功')
    loadDefs()
    if (selectedDef.value?.id === def.id) {
      selectedDef.value = null
    }
  }).catch(() => {
  })
}

// ==================== 初始化 ====================
onMounted(() => {
  loadCorps();
  loadApps();
  loadDefs()
})

</script>

<style lang="scss" scoped>
$link-radius: 8px;

.link-workspace {
  height: calc(100vh - 130px);
  padding: 0;
  overflow: hidden;
}

.workspace-container {
  height: 100%;
  display: flex;
  gap: 12px;
  padding: 12px;
}

// ============================================================
// 面板通用
// ============================================================
.panel {
  border-radius: $link-radius;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  :deep(.el-card__body) {
    padding: 0;
    display: flex;
    flex-direction: column;
    flex: 1;
    overflow: hidden;
  }
}

// 三栏宽度分配
.corp-panel {
  flex: 0 0 260px;
  min-width: 260px;
}

.app-panel {
  flex: 0 0 280px;
  min-width: 280px;
}

.def-panel {
  flex: 1;
  min-width: 0;
}

// ============================================================
// 面板头部
// ============================================================
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  flex-shrink: 0;
}

.panel-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.3px;
  display: flex;
  align-items: center;
  gap: 4px;
}

// ============================================================
// 搜索栏
// ============================================================
.panel-search {
  padding: 8px 12px;
  flex-shrink: 0;

  :deep(.el-input) {
    --el-input-height: 30px;

    .el-input__wrapper {
      border-radius: 6px;
    }
  }
}

// ============================================================
// 列表面板体（公司 & 应用共用）
// ============================================================
.panel-body {
  flex: 1;
  overflow: hidden;

  :deep(.el-scrollbar__view) {
    padding: 6px 8px;
  }
}

.list-item {
  position: relative;
  padding: 10px 12px;
  margin-bottom: 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.18s ease;
  border: 1px solid transparent;

  &:hover {
    .item-actions {
      opacity: 1;
      pointer-events: auto;
    }
  }

  &.active {
    .item-name {
      font-weight: 600;
    }

    .item-actions {
      opacity: 1;
      pointer-events: auto;
    }

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 6px;
      bottom: 6px;
      width: 3px;
      border-radius: 0 3px 3px 0;
    }
  }
}

.item-main {
  margin-bottom: 4px;
}

.item-name {
  font-size: 13px;
  font-weight: 500;
  transition: color 0.15s;
  flex: 1;
  min-width: 0;
}

.item-sub {
  display: block;
  font-size: 12px;
  font-family: Consolas, 'SF Mono', monospace;
  padding-left: 0;
}

.item-actions {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s;
  background: inherit;
  padding-left: 12px;
}

// ============================================================
// 面板底部详情
// ============================================================
.panel-footer {
  flex-shrink: 0;
  padding: 10px 14px;
  max-height: 140px;
  overflow-y: auto;

  :deep(.el-descriptions) {
    .el-descriptions__label {
      font-size: 12px;
      font-weight: 400;
      width: 50px !important;
    }

    .el-descriptions__content {
      font-size: 12px;
      font-weight: 500;
      font-family: Consolas, 'SF Mono', monospace;
    }
  }
}

// ============================================================
// 第三栏：接口定义
// ============================================================
.def-toolbar {
  padding: 8px 12px;
  flex-shrink: 0;

  :deep(.el-radio-group) {
    display: flex;
    gap: 0;

    .el-radio-button {
      .el-radio-button__inner {
        padding: 4px 12px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.3px;
        border-radius: 4px !important;
        border: none !important;
        box-shadow: none !important;
        transition: all 0.15s;
      }

      &:not(:last-child) {
        margin-right: 2px;
      }

      &:first-child .el-radio-button__inner,
      &:last-child .el-radio-button__inner {
        border-radius: 4px !important;
      }
    }
  }
}

.def-body {
  :deep(.el-scrollbar__view) {
    padding: 6px 8px;
  }
}

.def-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 3px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.18s ease;
  border: 1px solid transparent;

  &:hover {
    .def-actions {
      opacity: 1;
      pointer-events: auto;
    }
  }

  &.active {
    .def-name {
      font-weight: 600;
    }

    .def-actions {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

.method-tag {
  flex-shrink: 0;
  font-size: 10px !important;
  font-weight: 700 !important;
  letter-spacing: 0.5px;
  min-width: 52px;
  text-align: center;
  border-radius: 3px !important;
  padding: 0 6px !important;
  height: 20px;
  line-height: 20px !important;
}

.def-url {
  font-size: 12px;
  font-family: Consolas, 'SF Mono', monospace;
  flex: 1;
  min-width: 0;
  max-width: 45%;
}

.def-name {
  font-size: 12px;
  flex: 1;
  min-width: 0;
}

.def-actions {
  flex-shrink: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s;
  margin-left: auto;
}

// ============================================================
// 空状态
// ============================================================
:deep(.el-empty) {
  padding: 30px 0;

  .el-empty__description p {
    font-size: 12px;
  }
}

// ============================================================
// 加载状态
// ============================================================
:deep(.el-loading-mask) {
  border-radius: 6px;
}

// ============================================================
// 滚动条美化
// ============================================================
:deep(.el-scrollbar__bar) {
  &.is-horizontal {
    display: none;
  }
}
</style>