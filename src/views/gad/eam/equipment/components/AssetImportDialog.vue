<template>
  <el-dialog v-model="visible" title="从固定资产引入设备" width="900px" append-to-body destroy-on-close>
    <div class="import-layout">
      <div class="tree-pane">
        <el-tree
          ref="treeRef"
          :data="categoryTree"
          node-key="id"
          :props="{ label: 'categoryName', children: 'children' }"
          default-expand-all
          highlight-current
          @node-click="handleCategoryClick"
        />
      </div>
      <div class="table-pane">
        <el-input
          v-model="keyword"
          placeholder="资产编号/名称"
          clearable
          style="width: 240px; margin-bottom: 8px"
          @keyup.enter="loadCandidates"
        />
        <el-table
          ref="tableRef"
          v-loading="loading"
          :data="candidates"
          size="small"
          border
          stripe
          height="380"
          @selection-change="onSelectionChange"
        >
          <el-table-column type="selection" width="42" />
          <el-table-column prop="assetCode" label="资产编号" width="150">
            <template #default="{ row }"><span class="mono-text">{{ row.assetCode }}</span></template>
          </el-table-column>
          <el-table-column prop="assetName" label="资产名称" min-width="160" show-overflow-tooltip />
          <el-table-column prop="categoryName" label="分类" width="140" show-overflow-tooltip />
          <el-table-column prop="originalValue" label="原值" width="110" align="right">
            <template #default="{ row }">{{ formatMoney(row.originalValue) }}</template>
          </el-table-column>
          <el-table-column prop="custodianName" label="保管人" width="90" />
          <el-table-column prop="deptName" label="部门" width="110" show-overflow-tooltip />
        </el-table>
        <div class="table-tip">仅展示 B 设备门类下、未报废且尚未引入设备的固定资产</div>
      </div>
    </div>
    <template #footer>
      <span class="selected-count">已选 {{ selected.length }} 项</span>
      <el-button size="small" @click="visible = false">取 消</el-button>
      <el-button type="primary" size="small" :disabled="!selected.length" :loading="importing" @click="handleImport">
        批量引入
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { h, ref, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { listImportCandidates, importEquipments } from '@/api/gad/eam/equipment/equipment'
import type { ImportCandidate } from '@/types/api/gad/eam/equipment/equipment'
import type { AssetCategoryNode } from '@/types/api/gad/asset/base/category'

const props = defineProps<{
  modelValue: boolean
  categoryTree: AssetCategoryNode[]
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'imported'): void
}>()

const visible = ref(props.modelValue)
watch(
  () => props.modelValue,
  (value: boolean) => (visible.value = value)
)
watch(visible, (value: boolean) => {
  emit('update:modelValue', value)
  if (value) {
    // destroy-on-close 销毁表格但实例状态仍在：重开必须清空选中与筛选，防止对陈旧数据提交
    selected.value = []
    keyword.value = ''
    categoryId.value = undefined
    loadCandidates()
  }
})

const treeRef = ref()
const tableRef = ref()
const keyword = ref('')
const categoryId = ref<string>()
const loading = ref(false)
const importing = ref(false)
const candidates = ref<ImportCandidate[]>([])
const selected = ref<ImportCandidate[]>([])

function formatMoney(value?: number) {
  return value == null
    ? '-'
    : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function loadCandidates() {
  loading.value = true
  try {
    const res = await listImportCandidates({ keyword: keyword.value, categoryId: categoryId.value })
    candidates.value = res.data ?? []
  } catch {
    candidates.value = []
  } finally {
    loading.value = false
  }
}

function handleCategoryClick(node: AssetCategoryNode) {
  categoryId.value = node.id
  loadCandidates()
}

function onSelectionChange(rows: ImportCandidate[]) {
  selected.value = rows
}

async function handleImport() {
  const assetIds = selected.value.map((c: ImportCandidate) => c.assetId)
  if (!assetIds.length) return
  importing.value = true
  try {
    const res = await importEquipments(assetIds)
    const result = res.data
    if (!result) return
    ElMessageBox.alert(
      h('div', [
        h('div', `成功 ${result.successCount} 台，跳过 ${result.skipCount} 台`),
        ...result.skipped.map((s) => h('div', `${s.assetCode ?? s.assetId}: ${s.reason}`))
      ]),
      '引入结果'
    )
    emit('imported')
    visible.value = false
  } catch {
    // 后端错误（重复引入等）由请求拦截器统一提示
  } finally {
    importing.value = false
  }
}
</script>

<style scoped>
.import-layout {
  display: flex;
  gap: 12px;
}

.tree-pane {
  width: 260px;
  max-height: 420px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 6px;
}

.table-pane {
  flex: 1;
  min-width: 0;
}

.table-tip {
  margin-top: 6px;
  color: #909399;
  font-size: 12px;
}

.selected-count {
  float: left;
  color: #606266;
  font-size: 12px;
  line-height: 24px;
}

.mono-text {
  font-family: Consolas, monospace;
  font-weight: 600;
  color: #1f5ca8;
}
</style>
