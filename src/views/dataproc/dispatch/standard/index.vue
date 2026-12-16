<template>
  <div class="app-container std-layout">
    <!-- ==================== 左侧：三级树 ==================== -->
    <el-card class="tree-panel" shadow="never">
      <template #header>
        <div class="tree-header">
          <span class="tree-title">数据管理</span>
          <el-button link type="primary" icon="Plus" @click="handleAddStd" v-hasPermi="['dispatch:standard:add']">标准项</el-button>
        </div>
      </template>

      <el-input
        v-model="filterText"
        placeholder="搜索标准项 / 表名"
        clearable
        prefix-icon="Search"
        class="mb8"
      />

      <el-tree
        ref="treeRef"
        v-loading="treeLoading"
        :data="treeData"
        :props="{ label: 'label', children: 'children' }"
        node-key="id"
        :filter-node-method="filterNode"
        :expand-on-click-node="false"
        default-expand-all
        highlight-current
        @node-click="handleNodeClick"
      >
        <template #default="{ data }">
          <span class="tree-node">
            <el-icon v-if="data.nodeType === 'ROOT'"><Folder /></el-icon>
            <el-icon v-else-if="data.nodeType === 'STD'"><Files /></el-icon>
            <el-icon v-else><Grid /></el-icon>
            <span class="node-label">{{ data.label }}</span>

            <!-- 标准项操作 -->
            <span v-if="data.nodeType === 'STD'" class="node-actions" @click.stop>
              <el-button link type="primary" icon="Plus" v-hasPermi="['dispatch:standard:add']" @click="handleAddTable(data)" title="登记表" />
              <el-button link type="primary" icon="Edit" v-hasPermi="['dispatch:standard:edit']" @click="handleEditStd(data)" title="编辑" />
              <el-button link type="danger" icon="Delete" v-hasPermi="['dispatch:standard:remove']" @click="handleDelStd(data)" title="删除" />
            </span>

            <!-- 表操作 -->
            <span v-else-if="data.nodeType === 'TABLE'" class="node-actions" @click.stop>
              <el-button link type="danger" icon="Delete" v-hasPermi="['dispatch:standard:remove']" @click="handleDelTable(data)" title="删除" />
            </span>
          </span>
        </template>
      </el-tree>
    </el-card>

    <!-- ==================== 右侧：字段面板 ==================== -->
    <el-card class="detail-panel" shadow="never">
      <template #header>
        <div class="detail-header">
          <span>
            <template v-if="currentTable">
              字段信息 — <b>{{ currentTable.code }}</b>
              <el-tag v-if="currentTable.tableComment" size="small" type="info" class="ml8">{{ currentTable.tableComment }}</el-tag>
            </template>
            <template v-else>请选择左侧的「数据库表」查看字段</template>
          </span>
          <span v-if="currentTable">
            <el-button type="primary" plain icon="Refresh" :loading="syncing" @click="handleSyncColumns" v-hasPermi="['dispatch:standard:edit']">同步字段</el-button>
          </span>
        </div>
      </template>

      <el-table v-loading="colLoading" :data="columns" border>
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="字段名" prop="code" :show-overflow-tooltip="true" />
        <el-table-column label="显示名" prop="name" :show-overflow-tooltip="true" />
        <el-table-column label="类型" prop="sourceType" width="120" />
        <el-table-column label="长度" prop="dataLength" width="80" align="center" />
        <el-table-column label="主键" width="70" align="center">
          <template #default="scope">
            <el-tag v-if="scope.row.isPk === 1" type="warning" size="small">PK</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="注释" prop="columnComment" :show-overflow-tooltip="true" />
        <el-table-column label="启用" width="70" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.isEnabled === 1 ? 'success' : 'info'" size="small">{{ scope.row.isEnabled === 1 ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!currentTable && !colLoading" description="点击左侧第三级「数据库表」节点，此处展示其登记的字段" />
    </el-card>

    <!-- 对话框 -->
    <ItemDialog ref="itemDialogRef" @success="loadTree" />
    <TableDialog ref="tableDialogRef" @success="loadTree" />
  </div>
</template>

<script setup lang="ts" name="DispatchStandard">
/**
 * 数据标准（三级树 + 字段面板）
 *
 * 左侧三级树：数据管理(虚拟根) → 标准项(di_data_standard) → 数据库表(di_source_table)
 *   - 第二级新增：选择数据源类型 → 带出数据源列表 → 保存(dispatch:standard:add)
 *   - 第三级登记：从数据源实时拉取表名 → 带出表注释/主键 → 保存(dispatch:standard:add，含 stdId)
 * 右侧面板：点击第三级表节点 → 展示 di_source_column 字段，支持一键「同步字段」远程采集
 *
 * 组件：ItemDialog(第二级标准项表单) / TableDialog(第三级登记表)
 */
import { Folder, Files, Grid } from '@element-plus/icons-vue'
import type { DispatchStandard, DispatchSourceTable, DispatchSourceColumn } from '@/types/api/dataproc/dispatch/standard'
import { getStandardItemTree, delStandardItem, syncStandardColumns } from '@/api/dataproc/dispatch/standard'
import { listStandardColumnByTableId, delStandardTable } from '@/api/dataproc/dispatch/standard'
import ItemDialog from './ItemDialog.vue'
import TableDialog from './TableDialog.vue'

const { proxy } = getCurrentInstance()

/* ========== 树 ========== */
const treeRef = ref()
const treeLoading = ref(false)
const treeData = ref<any[]>([])
const filterText = ref('')

/* ========== 当前选中表 ========== */
const currentTable = ref<DispatchSourceTable | null>(null)
const columns = ref<DispatchSourceColumn[]>([])
const colLoading = ref(false)
const syncing = ref(false)

const itemDialogRef = ref()
const tableDialogRef = ref()

/** 将后端返回的标准项列表转换为三级树（含虚拟根）；后端 data 可能为空，内部已做兜底 */
function buildTree(stds?: DispatchStandard[]) {
  const root = {
    id: 'root',
    label: '数据管理',
    nodeType: 'ROOT',
    children: (stds || []).map(s => ({
      id: 'std-' + s.id,
      label: s.name,
      nodeType: 'STD',
      rawId: s.id,
      sourceId: s.sourceId,
      children: (s.tables || []).map((t: DispatchSourceTable) => ({
        id: 'table-' + t.id,
        label: t.code + (t.tableComment ? ' — ' + t.tableComment : ''),
        nodeType: 'TABLE',
        rawId: t.id,
        sourceId: s.sourceId,
        code: t.code,
        tableComment: t.tableComment
      }))
    }))
  }
  treeData.value = [root]
}

function loadTree() {
  treeLoading.value = true
  getStandardItemTree().then(res => {
    buildTree(res.data)
  }).finally(() => { treeLoading.value = false })
}

function filterNode(value: string, data: any) {
  if (!value) return true
  return String(data.label || '').toLowerCase().includes(value.toLowerCase())
}
watch(filterText, (val: string) => { treeRef.value?.filter(val) })

/* ========== 节点点击 ========== */
function handleNodeClick(data: any) {
  if (data.nodeType === 'TABLE') {
    currentTable.value = { id: data.rawId, code: data.code, tableComment: data.tableComment } as DispatchSourceTable
    loadColumns(data.rawId)
  } else {
    currentTable.value = null
    columns.value = []
  }
}

function loadColumns(tableId: number) {
  colLoading.value = true
  listStandardColumnByTableId(tableId).then(res => {
    columns.value = res.data || []
  }).finally(() => { colLoading.value = false })
}

/* ========== 第二级：标准项 ========== */
function handleAddStd() { itemDialogRef.value.open() }
function handleEditStd(node: any) { itemDialogRef.value.open({ id: node.rawId }) }
function handleDelStd(node: any) {
  proxy.$modal.confirm(`确认删除标准项「${node.label}」？其下属表将解除关联(不删除表)。`).then(() => {
    return delStandardItem(node.rawId)
  }).then(() => {
    proxy.$modal.msgSuccess('删除成功')
    currentTable.value = null
    columns.value = []
    loadTree()
  }).catch(() => {})
}

/* ========== 第三级：登记 / 删除 表 ========== */
function handleAddTable(node: any) {
  tableDialogRef.value.open({ id: node.rawId, sourceId: node.sourceId, name: node.label })
}
function handleDelTable(node: any) {
  proxy.$modal.confirm(`确认删除表「${node.code}」及其字段？`).then(() => {
    return delStandardTable(node.rawId)
  }).then(() => {
    proxy.$modal.msgSuccess('删除成功')
    if (currentTable.value?.id === node.rawId) { currentTable.value = null; columns.value = [] }
    loadTree()
  }).catch(() => {})
}

/* ========== 同步字段 ========== */
function handleSyncColumns() {
  if (!currentTable.value?.id) return
  syncing.value = true
  syncStandardColumns(currentTable.value.id).then(res => {
    proxy.$modal.msgSuccess(res.msg || '同步成功')
    loadColumns(currentTable.value!.id!)
  }).finally(() => { syncing.value = false })
}

/* ========== 初始化 ========== */
loadTree()
</script>

<style scoped lang="scss">
.std-layout {
  display: flex;
  gap: 12px;
  align-items: flex-start;

  .tree-panel {
    width: 320px;
    flex-shrink: 0;
    :deep(.el-card__body) { max-height: calc(100vh - 180px); overflow: auto; }
  }
  .detail-panel {
    flex: 1;
    min-width: 0;
  }
  .tree-header, .detail-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .tree-title { font-weight: 600; }
  .tree-node {
    display: flex;
    align-items: center;
    width: 100%;
    padding-right: 8px;
    .node-label { margin: 0 6px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .node-actions { visibility: hidden; }
  }
  .tree-node:hover .node-actions { visibility: visible; }
  .ml8 { margin-left: 8px; }
}
</style>
