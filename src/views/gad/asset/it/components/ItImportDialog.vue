<template>
  <el-dialog v-model="visible" :title="title || '引入档案'" width="860px" append-to-body destroy-on-close>
    <div class="import-toolbar">
      <el-input
        v-model="keyword"
        placeholder="资产编号/名称"
        clearable
        style="width: 240px"
        @keyup.enter="loadCandidates"
      />
      <el-button icon="Search" @click="loadCandidates">搜索</el-button>
      <span class="table-tip">{{ tipText }}</span>
    </div>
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
      <el-table-column prop="categoryName" label="分类" width="130" show-overflow-tooltip />
      <el-table-column prop="specModel" label="规格型号" width="120" show-overflow-tooltip />
      <el-table-column prop="originalValue" label="原值" width="110" align="right">
        <template #default="{ row }">{{ formatMoney(row.originalValue) }}</template>
      </el-table-column>
      <el-table-column prop="custodianName" label="保管人" width="90" align="center" />
      <el-table-column prop="deptName" label="部门" width="110" show-overflow-tooltip />
    </el-table>
    <template #footer>
      <span class="selected-count">已选 {{ selected.length }} 项</span>
      <el-button size="small" @click="visible = false">取 消</el-button>
      <el-button
        type="primary"
        size="small"
        :disabled="!selected.length"
        :loading="importing"
        @click="handleImport"
      >
        批量引入
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * IT 档案引入弹窗（设备档案引入模式的简化版）
 *
 * 与 EAM 设备档案引入的差异：候选已按档案类型的资产大类（电脑/服务器）在后端过滤，
 * 无需分类树选择；引入为「草稿登记」，必填字段由编辑档案时补全。
 */
import { computed, h, ref, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { listItImportCandidates, importItArchives } from '@/api/gad/asset/it/archive'
import type { ItArchiveType, ItImportCandidate } from '@/types/api/gad/asset/it/archive'

const props = defineProps<{
  modelValue: boolean
  itType: ItArchiveType
  title?: string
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
    loadCandidates()
  }
})

const typeLabel = computed(() => {
  if (props.itType === 'COMPUTER') return '电脑设备'
  return props.itType === 'PORTABLE' ? '便携式计算机' : '服务器'
})
const tipText = computed(() => {
  if (props.itType === 'COMPUTER') {
    return '仅展示电脑设备大类下的台式机/一体机/工作站（不含便携式计算机，笔记本请走便携设备档案）、未报废且尚未引入档案的固定资产'
  }
  if (props.itType === 'PORTABLE') {
    return '仅展示资产分类为便携式计算机（笔记本）、未报废且尚未引入档案的固定资产'
  }
  return `仅展示${typeLabel.value}大类下、未报废且尚未引入档案的固定资产`
})

const tableRef = ref()
const keyword = ref('')
const loading = ref(false)
const importing = ref(false)
const candidates = ref<ItImportCandidate[]>([])
const selected = ref<ItImportCandidate[]>([])

function formatMoney(value?: number) {
  return value == null
    ? '-'
    : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function loadCandidates() {
  loading.value = true
  try {
    const res = await listItImportCandidates(props.itType, keyword.value)
    candidates.value = res.data ?? []
  } catch {
    candidates.value = []
  } finally {
    loading.value = false
  }
}

function onSelectionChange(rows: ItImportCandidate[]) {
  selected.value = rows
}

async function handleImport() {
  const assetIds = selected.value.map((c: ItImportCandidate) => c.assetId)
  if (!assetIds.length) return
  importing.value = true
  try {
    const res = await importItArchives(props.itType, assetIds)
    const result = res.data
    if (!result) return
    ElMessageBox.alert(
      h('div', [
        h('div', `成功引入 ${result.successCount} 台，跳过 ${result.skipCount} 台`),
        ...result.skipped.map((s) => h('div', `${s.assetCode ?? s.assetId}: ${s.reason}`))
      ]),
      '引入结果'
    )
    emit('imported')
    visible.value = false
  } catch {
    // 后端错误由请求拦截器统一提示
  } finally {
    importing.value = false
  }
}
</script>

<style scoped>
.import-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.table-tip {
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
