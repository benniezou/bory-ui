<template>
  <div class="app-container dispatch-page">
    <el-row :gutter="16">
      <!-- 左侧：分组树 -->
      <el-col :span="5">
        <el-card shadow="never" class="tree-card">
          <template #header>
            <div class="card-header">
              <span>调度分组</span>
              <el-button link type="primary" @click="handleAddGroup(null, null)" v-hasPermi="['dispatch:info:add']">
                <el-icon><Plus /></el-icon> 新建
              </el-button>
            </div>
          </template>
          <div class="tree-all" :class="{ active: selectedGroupId === null }" @click="selectGroup(null)">
            <el-icon><Files /></el-icon> 全部调度
          </div>
          <el-tree
            ref="treeRef"
            :data="groupTree"
            :props="{ label: 'name', children: 'children' }"
            node-key="id"
            :expand-on-click-node="false"
            :default-expand-all="true"
            highlight-current
            @node-click="onNodeClick"
          >
            <template #default="{ data }">
              <span class="tree-node">
                <span class="node-label" :title="data.name">{{ data.name }}</span>
                <span class="node-ops">
                  <el-icon @click.stop="handleAddGroup(null, data.id)" v-hasPermi="['dispatch:info:add']"><Plus /></el-icon>
                  <el-icon @click.stop="handleEditGroup(data)" v-hasPermi="['dispatch:info:edit']"><Edit /></el-icon>
                  <el-icon @click.stop="handleDeleteGroup(data)" v-hasPermi="['dispatch:info:remove']"><Delete /></el-icon>
                </span>
              </span>
            </template>
          </el-tree>
        </el-card>
      </el-col>

      <!-- 右侧：卡片列表 -->
      <el-col :span="19">
        <el-card shadow="never">
          <template #header>
            <div class="card-header">
              <span class="title">{{ currentGroupName }}</span>
              <div class="header-ops">
                <el-input v-model="keyword" placeholder="搜索调度名称" clearable size="small" style="width: 180px" @keyup.enter="loadList" />
                <el-button size="small" @click="openFunctionDialog" v-hasPermi="['dispatch:info:list']">
                  <el-icon><MagicStick /></el-icon> 函数库
                </el-button>
                <el-tooltip content="源端加减了字段但下拉里看不到时，清一次表结构缓存即可看到最新列" placement="bottom">
                  <el-button size="small" plain :loading="clearingCache" @click="handleClearCache" v-hasPermi="['dispatch:info:edit']">
                    <el-icon><Refresh /></el-icon> 刷新列缓存
                  </el-button>
                </el-tooltip>
                <el-button type="primary" size="small" @click="handleAddDispatch" v-hasPermi="['dispatch:info:add']">
                  <el-icon><Plus /></el-icon> 新建调度
                </el-button>
              </div>
            </div>
          </template>

          <div v-loading="loading">
            <!-- 统计与快捷筛选工具条 -->
            <div class="list-toolbar">
              <el-radio-group v-model="statusFilter" size="small">
                <el-radio-button value="all">全部 {{ stats.all }}</el-radio-button>
                <el-radio-button value="0">启用 {{ stats.enabled }}</el-radio-button>
                <el-radio-button value="1">暂停 {{ stats.paused }}</el-radio-button>
              </el-radio-group>
              <span class="stat-extra">
                <el-icon><Timer /></el-icon> 含自动调度 {{ stats.withCron }}
              </span>
            </div>
            <el-row :gutter="16">
              <el-col v-for="item in filteredList" :key="item.id" :span="8" class="mb16">
                <el-card shadow="hover" class="dispatch-card" body-style="padding: 14px;">
                  <div class="dc-head">
                    <span class="dc-name" :title="item.name">{{ item.name }}</span>
                    <el-switch
                      v-if="checkPermi(['dispatch:info:edit'])"
                      :model-value="item.status === '0'"
                      :loading="togglingId === item.id"
                      size="small"
                      inline-prompt
                      active-text="启"
                      inactive-text="停"
                      @change="(v: boolean) => toggleStatus(item, !!v)"
                    />
                    <el-tag v-else size="small" :type="item.status === '0' ? 'success' : 'info'">{{ item.status === '0' ? '正常' : '暂停' }}</el-tag>
                  </div>
                  <div class="dc-flow">
                    <span class="flow-src" :title="sourceDesc(item)">{{ sourceDesc(item) }}</span>
                    <el-icon class="flow-arrow"><Right /></el-icon>
                    <span class="flow-dst" :title="item.targetTable">{{ item.targetTable || '-' }}</span>
                  </div>
                  <div class="dc-meta">
                    <el-tag size="small" :type="opTagType(item.operationType)">{{ item.operationType }}</el-tag>
                    <el-tag size="small" :type="item.syncMode === 'INCR' ? 'primary' : 'info'" effect="plain">
                      {{ item.syncMode === 'INCR' ? '增量' : '全量' }}
                    </el-tag>
                    <el-tag
                      v-if="item.operationType !== 'INSERT'"
                      size="small"
                      :type="item.updateKey ? 'success' : 'warning'"
                      effect="plain"
                      :title="item.updateKey ? '已有行按该列匹配，主键不会被改写' : '未指定判重列，将默认用 outkey 匹配（建议在字段映射勾选主键）'"
                    >按 {{ item.updateKey || 'outkey(默认)' }} 判重</el-tag>
                    <span class="dc-cron" :title="item.cronExpression || '未设自动调度'"><el-icon><Timer /></el-icon> {{ cronLabel(item.cronExpression) }}</span>
                  </div>
                  <div class="dc-wm" :title="wmTip(item)">
                    <template v-if="item.syncMode === 'INCR'">
                      <el-icon><Odometer /></el-icon> 按{{ item.wmDataType === 'NUMBER' ? '递增编号' : '日期' }} {{ item.wmColumn || '未选标记列' }} 判断新数据 · 已同步至 {{ item.wmCurrent || item.wmInit || '暂无记录(首次整表)' }}
                      <span v-if="item.lastSyncTime" class="wm-time">· 上次 {{ item.lastSyncTime }}</span>
                    </template>
                    <template v-else>每次整表重搬 {{ item.targetTable || '-' }}</template>
                  </div>
                  <div v-if="item.filterExpr" class="dc-filter" :title="'取数条件：' + item.filterExpr">
                    <el-icon><Filter /></el-icon> 只搬满足条件的行：{{ item.filterExpr }}
                  </div>
                  <div class="dc-no">单号：{{ item.dispatchNo || '-' }}</div>
                  <div class="dc-actions">
                    <el-button type="primary" link size="small" @click="handleEdit(item)" v-hasPermi="['dispatch:info:edit']"><el-icon><Edit /></el-icon> 编辑</el-button>
                    <el-button type="warning" link size="small" :loading="dryRunningId === item.id" @click="handleDryRun(item)" v-hasPermi="['dispatch:info:execute']"><el-icon><MagicStick /></el-icon> 试跑</el-button>
                    <el-button type="success" link size="small" :loading="executingId === item.id" @click="handleExecute(item, false)" v-hasPermi="['dispatch:info:execute']"><el-icon><CaretRight /></el-icon> 执行</el-button>
                    <el-button v-if="item.syncMode === 'INCR'" type="success" link size="small" plain :loading="executingId === item.id" @click="handleExecute(item, true)" v-hasPermi="['dispatch:info:execute']"><el-icon><Refresh /></el-icon> 全量重跑</el-button>
                    <el-button type="info" link size="small" @click="handleLogs(item)" v-hasPermi="['dispatch:info:query']"><el-icon><Document /></el-icon> 日志</el-button>
                    <el-button type="danger" link size="small" @click="handleDelete(item)" v-hasPermi="['dispatch:info:remove']"><el-icon><Delete /></el-icon> 删除</el-button>
                  </div>
                </el-card>
              </el-col>
            </el-row>
            <el-empty v-if="!filteredList.length && !loading" :description="emptyText">
              <el-button v-if="!dispatchList.length" type="primary" @click="handleAddDispatch" v-hasPermi="['dispatch:info:add']">
                <el-icon><Plus /></el-icon> 新建第一个调度
              </el-button>
            </el-empty>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 分组对话框 -->
    <GroupDialog ref="groupDialogRef" @saved="refreshGroups" />
    <!-- 新建/编辑向导 -->
    <DispatchWizard ref="wizardRef" @saved="loadList" />
    <!-- 函数库管理 -->
    <FieldFunctionDialog ref="functionDialogRef" />

    <!-- 执行进度：逐批刷新，可取消 -->
    <el-dialog v-model="progressVisible" title="同步执行进度" width="640px" :close-on-click-modal="false" @closed="stopProgressTimer">
      <template v-if="progress">
        <el-alert :type="runAlertType(progress.status)" :title="progress.message || phaseLabel(progress.phase)" :closable="false" show-icon style="margin-bottom: 14px" />
        <el-progress
          :percentage="progress.percent == null ? 0 : progress.percent"
          :indeterminate="progress.status === '2' && progress.percent == null"
          :duration="8"
          striped
          striped-flow
          :status="runTagType(progress.status) === 'success' ? 'success' : runTagType(progress.status) === 'exception' ? 'exception' : ''"
        />
        <div class="pg-hint" v-if="progress.status === '2' && progress.percent == null">
          源端行数未知，进度按已读取行数展示（攒满一批提交一次）
        </div>
        <el-descriptions :column="3" border size="small" style="margin-top: 14px">
          <el-descriptions-item label="阶段">{{ phaseLabel(progress.phase) }}</el-descriptions-item>
          <el-descriptions-item label="模式">{{ progress.syncMode === 'INCR' ? '增量' : '全量' }}</el-descriptions-item>
          <el-descriptions-item label="批次数">{{ progress.batchCount }}</el-descriptions-item>
          <el-descriptions-item label="已读取">{{ progress.rowsRead }}</el-descriptions-item>
          <el-descriptions-item label="成功">{{ progress.successCount }}</el-descriptions-item>
          <el-descriptions-item label="失败">{{ progress.failCount }}</el-descriptions-item>
          <el-descriptions-item label="速率">{{ progress.ratePerSec ? progress.ratePerSec + ' 行/秒' : '-' }}</el-descriptions-item>
          <el-descriptions-item label="本次起点">{{ progress.wmFrom || '首次' }}</el-descriptions-item>
          <el-descriptions-item label="已同步至">{{ progress.wmTo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="耗时">{{ elapsedLabel(progress.elapsedMs) }}</el-descriptions-item>
        </el-descriptions>
      </template>
      <template #footer>
        <el-button @click="progressVisible = false">关闭</el-button>
        <el-button v-if="progress && progress.status === '2'" type="danger" plain :loading="cancelling" @click="handleCancelRun">取消执行</el-button>
      </template>
    </el-dialog>

    <!-- 试跑执行计划 -->
    <el-dialog v-model="dryRunDialogVisible" title="试跑执行计划（未写入任何数据）" width="720px">
      <el-alert v-if="dryRunResult?.errors?.length" type="error" :closable="false" show-icon style="margin-bottom: 12px">
        <template #title>这些配置问题实跑会整批失败或静默写入空值，改完再试</template>
        <ul class="dry-errs" style="margin: 4px 0 0">
          <li v-for="(e, i) in dryRunResult.errors" :key="'c' + i">{{ e }}</li>
        </ul>
      </el-alert>
      <el-alert v-if="dryRunResult?.warnings?.length" type="warning" :closable="false" show-icon style="margin-bottom: 12px">
        <template #title>提示（不算失败，但有些列不会写值）</template>
        <ul class="dry-errs" style="margin: 4px 0 0">
          <li v-for="(w, i) in dryRunResult.warnings" :key="'w' + i">{{ w }}</li>
        </ul>
      </el-alert>
      <template v-if="dryRunPlan">
        <el-alert :type="dryRunPlan.errors && dryRunPlan.errors.length ? 'warning' : 'success'" :title="dryRunPlan.message" :closable="false" show-icon style="margin-bottom: 12px" />
        <el-descriptions :column="4" border size="small" style="margin-bottom: 12px">
          <el-descriptions-item label="目标表">{{ dryRunPlan.targetTable }}</el-descriptions-item>
          <el-descriptions-item label="操作类型">{{ dryRunPlan.operationType }}</el-descriptions-item>
          <el-descriptions-item label="判重列">{{ dryRunPlan.matchKey || '不需要(INSERT 只增)' }}</el-descriptions-item>
          <el-descriptions-item label="源行数">{{ dryRunPlan.rowCount }}</el-descriptions-item>
          <el-descriptions-item label="预计新增">{{ dryRunPlan.insertCount }}</el-descriptions-item>
          <el-descriptions-item label="预计更新">{{ dryRunPlan.updateCount }}</el-descriptions-item>
          <el-descriptions-item label="跳过">{{ dryRunPlan.skipCount }}</el-descriptions-item>
          <el-descriptions-item label="目标列数">{{ (dryRunPlan.targetColumns || []).length }}</el-descriptions-item>
          <el-descriptions-item label="未知列">{{ (dryRunPlan.unknownColumns || []).join(', ') || '无' }}</el-descriptions-item>
          <el-descriptions-item label="取数条件" :span="2">{{ dryRunPlan.filterExpr || '未设(整表搬)' }}</el-descriptions-item>
          <el-descriptions-item label="主键取值" :span="2">
            {{ dryRunPlan.idFillColumn ? '新增行由引擎生成雪花ID(' + dryRunPlan.idFillColumn + ')' : '沿用库内取值/你的映射' }}
          </el-descriptions-item>
          <el-descriptions-item label="写入策略" :span="2">{{ dryRunPlan.writeStrategy || '—' }}</el-descriptions-item>
        </el-descriptions>
        <div v-if="dryRunPlan.sourceSql" style="margin-bottom: 12px">
          <div style="font-weight: 600; margin-bottom: 4px">本次实际取数 SQL</div>
          <pre class="dry-sql">{{ dryRunPlan.sourceSql }}</pre>
        </div>
        <div v-if="dryRunPlan.sqlSample" style="margin-bottom: 12px">
          <div style="font-weight: 600; margin-bottom: 4px">示例 SQL</div>
          <pre class="dry-sql">{{ dryRunPlan.sqlSample }}</pre>
        </div>
        <div v-if="dryRunPlan.errors && dryRunPlan.errors.length" style="margin-bottom: 12px">
          <div style="font-weight: 600; margin-bottom: 4px">校验问题</div>
          <ul class="dry-errs"><li v-for="(e, i) in dryRunPlan.errors" :key="e + '-' + i">{{ e }}</li></ul>
        </div>
        <div style="font-weight: 600; margin-bottom: 4px">样例行（前 {{ (dryRunPlan.sampleRows || []).length }} 行）</div>
        <el-table :data="dryRunPlan.sampleRows || []" border size="small" max-height="240">
          <el-table-column prop="action" label="动作" width="120" />
          <el-table-column prop="matchKey" label="匹配键" width="140" show-overflow-tooltip />
          <el-table-column label="目标行" show-overflow-tooltip>
            <template #default="{ row }">{{ JSON.stringify(row.row) }}</template>
          </el-table-column>
        </el-table>
      </template>
    </el-dialog>

    <!-- 运行日志 -->
    <el-dialog v-model="logDialogVisible" title="运行日志" width="1080px" @closed="stopLogTimer">
      <el-table :data="logList" border stripe max-height="420" v-loading="logLoading">
        <el-table-column prop="startTime" label="开始时间" width="160" />
        <el-table-column prop="status" label="结果" width="86" align="center">
          <template #default="{ row }"><el-tag size="small" :type="runTagType(row.status)">{{ runLabel(row.status) }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="rowsRead" label="读取" width="76" align="center" />
        <el-table-column prop="successCount" label="成功" width="70" align="center" />
        <el-table-column prop="failCount" label="失败" width="70" align="center" />
        <el-table-column label="批次数" width="70" align="center">
          <template #default="{ row }">{{ row.batchCount ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="同步位置" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.wmFrom || row.wmTo ? (row.wmFrom || '起点') + ' → ' + (row.wmTo || '未推进') : '-' }}</template>
        </el-table-column>
        <el-table-column label="阶段" width="90" align="center">
          <template #default="{ row }">{{ row.phase ? phaseLabel(row.phase) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="executeTime" label="耗时" width="90" align="center">
          <template #default="{ row }">{{ row.executeTime != null ? elapsedLabel(row.executeTime) : '-' }}</template>
        </el-table-column>
        <el-table-column prop="errorMsg" label="信息" min-width="170" show-overflow-tooltip />
        <el-table-column label="操作" width="70" align="center">
          <template #default="{ row }">
            <el-button v-if="row.status === '2'" type="danger" link size="small" @click="handleCancelRow(row)" v-hasPermi="['dispatch:info:execute']">取消</el-button>
            <span v-else class="log-id" :title="'批次 ' + row.id">#</span>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="DispatchInfo">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Edit, Delete, CaretRight, Document, Files, Right, MagicStick, Timer, Odometer, Refresh, Filter } from '@element-plus/icons-vue'
import { checkPermi } from '@/utils/permission'
import { listDispatch, delDispatch, dryRunDispatch, listDispatchLogs, listDispatchGroupTree, delDispatchGroup, updateDispatch, executeDispatchAsync, getDispatchProgress, cancelDispatch, clearDispatchCache } from '@/api/dataproc/dispatch/info'
import { cronLabel } from './cronPresets'
import { listDataSources, listSqlView } from '@/api/dataproc/sqldev/sqldev'
import GroupDialog from './GroupDialog.vue'
import DispatchWizard from './DispatchWizard.vue'
import FieldFunctionDialog from './FieldFunctionDialog.vue'

const loading = ref(false)
const dispatchList = ref<any[]>([])
const dataSources = ref<any[]>([])
/** SQL视图 id → 名称映射（卡片展示来源用，避免直接展示雪花 id） */
const sqlViewNames = ref<Record<string, string>>({})
const groupTree = ref<any[]>([])
const selectedGroupId = ref<number | null>(null)
const keyword = ref('')
const statusFilter = ref<'all' | '0' | '1'>('all')
const executingId = ref<number | null>(null)
const togglingId = ref<number | null>(null)
const clearingCache = ref(false)

const groupDialogRef = ref<any>(null)
const wizardRef = ref<any>(null)
const functionDialogRef = ref<any>(null)

// ===== 异步执行进度 =====
const progressVisible = ref(false)
const progress = ref<any>(null)
const progressBatchId = ref<number | string | null>(null)
const cancelling = ref(false)
let progressTimer: number | undefined = undefined
let logTimer: number | undefined = undefined
const dryRunDialogVisible = ref(false)
const dryRunPlan = ref<any>(null)
const dryRunResult = ref<any>(null)
const dryRunningId = ref<number | null>(null)
const logDialogVisible = ref(false)
const logLoading = ref(false)
const logList = ref<any[]>([])
const logMappingId = ref<number | null>(null)

const currentGroupName = computed(() => {
  if (selectedGroupId.value === null) return '全部调度'
  const found = findGroup(groupTree.value, selectedGroupId.value)
  return found ? found.name : '全部调度'
})

// 当前分组(含子孙)下的调度项，作为统计与二次筛选的基础
const groupFilteredList = computed(() => {
  const ids = selectedGroupId.value === null ? null : collectSubtreeIds(groupTree.value, selectedGroupId.value)
  return dispatchList.value.filter((item: any) => !ids || ids.has(item.groupId as number))
})

// 汇总统计：总数/启用/暂停/含自动调度
const stats = computed(() => {
  const list = groupFilteredList.value
  let enabled = 0
  let paused = 0
  let withCron = 0
  for (const it of list) {
    if (it.status === '0') enabled++
    else paused++
    if (it.cronExpression) withCron++
  }
  return { all: list.length, enabled, paused, withCron }
})

// 分组 + 状态 + 关键字联合筛选后的展示列表
const filteredList = computed(() => {
  const kw = keyword.value.trim()
  return groupFilteredList.value.filter((item: any) => {
    const inStatus = statusFilter.value === 'all' || item.status === statusFilter.value
    const inKw = !kw || (item.name || '').includes(kw)
    return inStatus && inKw
  })
})

// 空状态提示文案：区分“首次使用/当前分组空/筛选无结果”，降低新手上手门槛
const emptyText = computed(() => {
  if (!dispatchList.value.length) return '还没有任何数据调度，点击下方按钮创建第一个'
  if (!groupFilteredList.value.length) return '当前分组下暂无调度项'
  return '没有符合筛选条件的调度，请调整状态或关键字'
})

onMounted(() => {
  loadDataSources()
  loadSqlViews()
  refreshGroups()
  loadList()
})

onUnmounted(() => { stopProgressTimer(); stopLogTimer() })

function stopLogTimer() {
  if (logTimer) { clearInterval(logTimer); logTimer = undefined }
}

function findGroup(nodes: any[], id: number): any {
  for (const n of nodes) {
    if (n.id === id) return n
    const c = findGroup(n.children || [], id)
    if (c) return c
  }
  return null
}

function collectSubtreeIds(nodes: any[], id: number): Set<number> {
  const set = new Set<number>()
  const node = findGroup(nodes, id)
  const walk = (n: any) => { set.add(n.id); (n.children || []).forEach(walk) }
  if (node) walk(node)
  return set
}

async function loadDataSources() {
  const res = await listDataSources()
  dataSources.value = res.data || []
}

/** 加载视图列表建立 id→name 映射；失败时卡片退回显示 id，不影响主流程 */
async function loadSqlViews() {
  try {
    const res: any = await listSqlView({})
    const map: Record<string, string> = {}
    for (const v of (res.rows || res.data || [])) map[String(v.id)] = v.name
    sqlViewNames.value = map
  } catch { /* 忽略 */ }
}

async function refreshGroups() {
  const res = await listDispatchGroupTree({})
  groupTree.value = res.data || []
}

async function loadList() {
  loading.value = true
  try {
    const res = await listDispatch({})
    dispatchList.value = res.rows || []
  } finally {
    loading.value = false
  }
}

function selectGroup(id: number | null) {
  selectedGroupId.value = id
}
function onNodeClick(data: any) {
  selectedGroupId.value = data.id
}

function getSourceLabel(name: string) {
  const ds = dataSources.value.find((d: any) => d.name === name)
  return ds ? ds.label : name
}

function sourceDesc(item: any): string {
  const type = (item.sourceType || 'SOURCE').toUpperCase()
  if (type === 'VIEW' || type === 'SQLDEV') {
    const name = sqlViewNames.value[String(item.sourceViewId)]
    return `SQL视图 ${name || '#' + (item.sourceViewId || '-')}`
  }
  const tbl = item.sourceTable || '-'
  return `${item.sourceName ? getSourceLabel(item.sourceName) : ''}${item.sourceName ? ' / ' : ''}${tbl}`
}

function opTagType(op: string) {
  return op === 'INSERT' ? 'success' : op === 'UPDATE' ? 'warning' : 'primary'
}

// ===== 分组操作 =====
function handleAddGroup(row: any, parentId: number | null) {
  groupDialogRef.value.open(row || null, parentId, groupTree.value)
}
function handleEditGroup(data: any) {
  groupDialogRef.value.open(data, null, groupTree.value)
}
async function handleDeleteGroup(data: any) {
  await ElMessageBox.confirm(`确认删除分组 "${data.name}"？`, '提示', { type: 'warning' })
  try {
    await delDispatchGroup(String(data.id))
    ElMessage.success('删除成功')
    if (selectedGroupId.value === data.id) selectedGroupId.value = null
    refreshGroups()
  } catch (e: any) {
    ElMessage.error('删除分组失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  }
}

// ===== 调度操作 =====
function handleAddDispatch() {
  wizardRef.value.open(null, selectedGroupId.value)
}
function handleEdit(item: any) {
  wizardRef.value.open(item.id, null)
}
function openFunctionDialog() {
  functionDialogRef.value.open()
}
/** 表结构/列元数据缓存失效：源端改了字段但下拉还是旧列时使用 */
async function handleClearCache() {
  clearingCache.value = true
  try {
    await clearDispatchCache()
    ElMessage.success('元数据缓存已清空，重新打开调度即可看到最新字段')
  } catch (e: any) {
    ElMessage.error('清空缓存失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    clearingCache.value = false
  }
}

// 一键启用/暂停：仅回传 id+status，后端 updateById 只更新非空字段并自动同步 Quartz 任务状态
async function toggleStatus(item: any, val: boolean) {
  const newStatus = val ? '0' : '1'
  togglingId.value = item.id
  try {
    await updateDispatch({ id: item.id, status: newStatus })
    item.status = newStatus
    ElMessage.success(val ? '已启用' : '已暂停')
  } catch (e: any) {
    ElMessage.error((val ? '启用' : '暂停') + '调度失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    togglingId.value = null
  }
}

async function handleDelete(item: any) {
  await ElMessageBox.confirm(`确认删除调度 "${item.name}"？`, '提示', { type: 'warning' })
  await delDispatch(String(item.id))
  ElMessage.success('删除成功')
  loadList()
}

// 执行改为"提交 + 轮询"：几万行的批次用同步请求会撞网关超时，
// 用户只能干等转圈；提交后拿到批次号，进度和取消都能实时看到
async function handleExecute(item: any, forceFull = false) {
  const tip = forceFull
    ? `"${item.name}" 全量重跑：忽略已同步位置，整表重搬一遍。数据量大时耗时较长。确认执行？`
    : `确认立即执行一次调度 "${item.name}"（${item.syncMode === 'INCR' ? '增量：只搬新数据' : '全量'}）？`
  try {
    await ElMessageBox.confirm(tip, '提示', { type: 'warning' })
  } catch { return }
  executingId.value = item.id
  try {
    const res: any = await executeDispatchAsync(item.id, forceFull)
    progressBatchId.value = res.batchId ?? res.data
    progress.value = { status: '2', phase: 'PREPARING', rowsRead: 0, successCount: 0, failCount: 0, batchCount: 0, syncMode: forceFull ? 'FULL' : item.syncMode }
    progressVisible.value = true
    startProgressTimer()
  } catch (e: any) {
    ElMessage.error('提交执行失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    executingId.value = null
  }
}

function startProgressTimer() {
  stopProgressTimer()
  fetchProgress()
  progressTimer = window.setInterval(fetchProgress, 1200)
}

function stopProgressTimer() {
  if (progressTimer) { clearInterval(progressTimer); progressTimer = undefined }
}

async function fetchProgress() {
  if (!progressBatchId.value) return
  try {
    const res: any = await getDispatchProgress(progressBatchId.value)
    if (!res.data) return
    progress.value = res.data
    if (res.data.status !== '2') {
      stopProgressTimer()
      loadList()
      if (logDialogVisible.value && logMappingId.value) refreshLogs()
    }
  } catch (e: any) {
    stopProgressTimer()
    ElMessage.error('进度查询失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  }
}

async function handleCancelRun() {
  if (!progressBatchId.value) return
  try {
    await ElMessageBox.confirm('取消后已提交的数据不会回滚，同步位置也不会更新，下次执行会从本次起点重搬。确认取消？', '提示', { type: 'warning' })
  } catch { return }
  cancelling.value = true
  try {
    await cancelDispatch(progressBatchId.value)
    ElMessage.success('已发送取消信号，当前批次结束后停止')
  } catch (e: any) {
    ElMessage.error('取消执行失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    cancelling.value = false
  }
}

// ===== 展示辅助 =====
function runLabel(status: string) {
  return status === '0' ? '成功' : status === '2' ? '运行中' : status === '3' ? '已取消' : '失败'
}
function runTagType(status: string) {
  return status === '0' ? 'success' : status === '2' ? 'warning' : status === '3' ? 'info' : 'danger'
}
function runAlertType(status: string) {
  return status === '0' ? 'success' : status === '2' ? 'info' : status === '3' ? 'warning' : 'error'
}
function phaseLabel(phase?: string) {
  const map: Record<string, string> = { PREPARING: '准备中', READING: '读取源数据', WRITING: '写入目标表', DONE: '已完成', CANCELED: '已取消', FAILED: '失败' }
  return phase ? (map[phase] || phase) : '-'
}
function elapsedLabel(ms?: number) {
  if (ms == null) return '-'
  if (ms < 1000) return ms + ' ms'
  if (ms < 60000) return (ms / 1000).toFixed(1) + ' s'
  return Math.floor(ms / 60000) + ' 分 ' + Math.round((ms % 60000) / 1000) + ' 秒'
}
function wmTip(item: any) {
  if (item.syncMode !== 'INCR') return '全量模式：每次执行都重搬整表，不需要记录同步位置'
  const col = item.wmColumn || '未选择'
  const cur = item.wmCurrent || item.wmInit || '暂无记录(首次执行会整表搬一次并记下位置)'
  const mode = item.wmDataType === 'NUMBER' ? '递增编号' : '日期'
  return `按${mode} ${col} 判断新数据，已同步至 ${cur}` + (item.wmSafeLagSec ? `，多读 ${item.wmSafeLagSec}s 边界数据` : '')
}

async function handleDryRun(item: any) {
  dryRunningId.value = item.id
  try {
    const res = await dryRunDispatch(item.id)
    dryRunResult.value = res.data || null
    dryRunPlan.value = res.data?.plan || null
    dryRunDialogVisible.value = true
    if (!dryRunPlan.value) {
      ElMessage.warning(res.data?.message || '源查询无数据，未生成执行计划')
    }
  } catch (e: any) {
    ElMessage.error('试跑失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    dryRunningId.value = null
  }
}

async function handleLogs(item: any) {
  logList.value = []
  logMappingId.value = item.id
  logDialogVisible.value = true
  await refreshLogs()
  // 有运行中的批次时让日志自己往前走，不用手动刷新
  if (logList.value.some((r: any) => r.status === '2')) {
    if (!logTimer) logTimer = window.setInterval(refreshLogs, 3000)
  }
}

async function refreshLogs() {
  if (!logMappingId.value) return
  logLoading.value = true
  try {
    const res = await listDispatchLogs(logMappingId.value)
    logList.value = res.data || []
    if (!logList.value.some((r: any) => r.status === '2') && logTimer) {
      clearInterval(logTimer); logTimer = undefined
    }
  } finally {
    logLoading.value = false
  }
}

async function handleCancelRow(row: any) {
  try {
    await ElMessageBox.confirm('取消该运行中批次？已提交的数据不回滚，同步位置也不更新。', '提示', { type: 'warning' })
  } catch { return }
  try {
    const res: any = await cancelDispatch(row.id)
    if (res.code === 200) { ElMessage.success('已发送取消信号'); refreshLogs() }
    else ElMessage.warning(res.msg || '该批次已不在执行中')
  } catch (e: any) {
    ElMessage.error('取消执行失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  }
}
</script>

<style scoped>
.dispatch-page { min-height: calc(100vh - 84px); }
.list-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px dashed #ebeef5; }
.stat-extra { color: #909399; font-size: 13px; display: inline-flex; align-items: center; gap: 4px; }
.tree-card { min-height: calc(100vh - 120px); }
.card-header { display: flex; justify-content: space-between; align-items: center; }
.card-header .title { font-weight: 600; }
.header-ops { display: flex; gap: 8px; align-items: center; }
.tree-all { padding: 6px 8px; margin-bottom: 6px; border-radius: 4px; cursor: pointer; display: flex; align-items: center; gap: 6px; }
.tree-all:hover { background: #f5f7fa; }
.tree-all.active { background: #ecf5ff; color: #409eff; }
.tree-node { display: flex; align-items: center; justify-content: space-between; width: 100%; padding-right: 4px; }
.node-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.node-ops { display: none; gap: 6px; color: #909399; }
.node-ops .el-icon:hover { color: #409eff; }
.tree-node:hover .node-ops { display: inline-flex; }
.mb16 { margin-bottom: 16px; }
.dispatch-card { transition: box-shadow .2s; }
.dc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.dc-name { font-weight: 600; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 70%; }
.dc-flow { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 13px; }
.flow-src, .flow-dst { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 40%; }
.flow-arrow { color: #409eff; flex-shrink: 0; }
.dc-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.dc-cron { color: #909399; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-flex; align-items: center; gap: 3px; max-width: 60%; }
.dc-wm { display: flex; align-items: center; gap: 4px; color: #606266; font-size: 12px; margin-bottom: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dc-wm .wm-time { color: #a8abb2; }
.dc-no { color: #c0c4cc; font-size: 12px; margin-bottom: 8px; }
.pg-hint { color: #909399; font-size: 12px; margin-top: 6px; }
.log-id { color: #c0c4cc; }
.dc-actions { display: flex; flex-wrap: wrap; gap: 4px; border-top: 1px solid #f0f0f0; padding-top: 8px; }
.dc-filter { display: flex; align-items: center; gap: 4px; color: #b88230; font-size: 12px; margin-bottom: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dry-sql { background: #f5f7fa; border: 1px solid #e4e7ed; border-radius: 4px; padding: 8px; margin: 0; font-size: 12px; white-space: pre-wrap; word-break: break-all; }
.dry-errs { margin: 0; padding-left: 18px; color: #e6a23c; font-size: 12px; }
.dry-errs li { margin-bottom: 2px; }
</style>
