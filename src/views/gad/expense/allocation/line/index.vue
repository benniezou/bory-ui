<script setup name="GadExpenseAllocationLine" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  deleteAllocationLine,
  getAllocationLine,
  listAllocationLines
} from '@/api/gad/expense/allocation-line'
import type { AllocationLineVO } from '@/types/gad/expense/allocation-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import AllocationLineForm from './components/AllocationLineForm.vue'
import AllocationLineReplaceDialog from './components/AllocationLineReplaceDialog.vue'

/**
 * GAD-10 费用分摊明细列表页（菜单组件 gad/expense/allocation/line/index）。
 *
 * - 明细列表必须指定所属分摊单 allocationId（支持从路由 query.allocationId 预填），未填写时不发起请求；
 * - 支持按承担公司ID、关键字（成本中心/项目编码/备注）筛选；
 * - 动作覆盖：查看详情、新增、编辑、删除、整体替换；仅草稿状态的分摊单允许维护明细（后端强校验）；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并清空列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)
const route = useRoute()

const PERM = {
  list: 'gad:expense:allocation-line:list',
  query: 'gad:expense:allocation-line:query',
  add: 'gad:expense:allocation-line:add',
  edit: 'gad:expense:allocation-line:edit',
  delete: 'gad:expense:allocation-line:delete',
  replace: 'gad:expense:allocation-line:replace'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function initialQueryId(key: string): string {
  const raw = route.query[key]
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw)) {
    const first = raw.find((item: unknown) => typeof item === 'string')
    return typeof first === 'string' ? first.trim() : ''
  }
  return ''
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AllocationLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  allocationId: initialQueryId('allocationId'),
  targetCompanyId: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const allocationId = query.allocationId.trim()
  if (allocationId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAllocationLines({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      allocationId,
      targetCompanyId: query.targetCompanyId.trim() || undefined,
      keyword: query.keyword.trim() || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查询分摊明细')
    return
  }
  const allocationId = query.allocationId.trim()
  if (allocationId === '') {
    ElMessage.warning('请输入分摊单ID后再查询')
    rows.value = []
    total.value = 0
    return
  }
  if (!/^\d+$/.test(allocationId)) {
    ElMessage.warning('分摊单ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.allocationId = ''
  query.targetCompanyId = ''
  query.keyword = ''
  query.pageNum = 1
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新增 / 编辑 / 删除

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLineId = ref<string | undefined>(undefined)

function ensureAllocationId(): string {
  const allocationId = query.allocationId.trim()
  if (allocationId === '') {
    ElMessage.warning('请先在查询条件中填写分摊单ID')
    return ''
  }
  return allocationId
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增分摊明细权限')
    return
  }
  if (ensureAllocationId() === '') return
  formMode.value = 'create'
  formLineId.value = undefined
  formVisible.value = true
}

function openEdit(row: AllocationLineVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑分摊明细权限')
    return
  }
  formMode.value = 'edit'
  formLineId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

async function handleDelete(row: AllocationLineVO): Promise<void> {
  if (!hasPermission(PERM.delete)) {
    ElMessage.warning('当前用户没有删除分摊明细权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法删除分摊明细')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认删除第 ${row.lineNo} 行分摊明细（分摊金额 ${row.allocatedAmount ?? '—'}）吗？删除后不可恢复，且仅草稿状态的分摊单允许删除。`,
      '删除分摊明细',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取 消' }
    )
  } catch {
    return
  }
  try {
    await deleteAllocationLine(row.id, companyKey.value)
    ElMessage.success('分摊明细已删除，分摊单金额已重算')
    if (rows.value.length === 1 && query.pageNum > 1) {
      query.pageNum -= 1
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 整体替换

const replaceVisible = ref(false)

function openReplace(): void {
  if (!hasPermission(PERM.replace)) {
    ElMessage.warning('当前用户没有整体替换分摊明细权限')
    return
  }
  if (ensureAllocationId() === '') return
  replaceVisible.value = true
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<AllocationLineVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getAllocationLine(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: AllocationLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看分摊明细详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看分摊明细详情')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  replaceVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="line-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="line-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用分摊明细，请先选择公司。"
    />

    <el-card shadow="never" class="line-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="分摊单ID" required>
          <el-input
            v-model="query.allocationId"
            clearable
            maxlength="19"
            placeholder="必填，数字ID"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="承担公司ID">
          <el-input
            v-model="query.targetCompanyId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="成本中心/项目编码/备注"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="line-page__toolbar">
          <span class="line-page__title">分摊明细</span>
          <div class="line-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.replace)" @click="openReplace">
              整体替换
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增明细
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="line-page__hint"
        title="仅草稿(DRAFT)状态的分摊单允许新增/修改/删除/整体替换明细；每次明细变动后后端同步重算分摊单已分摊与未分摊金额，草稿阶段明细合计不得超过分摊总额。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="请输入分摊单ID后查询分摊明细"
      >
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="承担公司ID" prop="targetCompanyId" min-width="130" show-overflow-tooltip />
        <el-table-column label="承担部门ID" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetDepartmentId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="成本中心编码" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetCostCenter || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="项目编码" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.targetProjectCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分摊比例" min-width="110" align="right">
          <template #default="{ row }">
            {{ row.allocationRatio ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="依据数值" min-width="110" align="right">
          <template #default="{ row }">
            {{ row.allocationBasisValue ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="分摊金额" min-width="120" align="right">
          <template #default="{ row }">
            {{ row.allocatedAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" prop="currencyCode" width="75" align="center" />
        <el-table-column label="备注" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.lineRemark || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.delete)"
              link
              type="danger"
              size="small"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="line-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <AllocationLineForm
      v-model="formVisible"
      :mode="formMode"
      :line-id="formLineId"
      :allocation-id="query.allocationId.trim()"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <AllocationLineReplaceDialog
      v-model="replaceVisible"
      :allocation-id="query.allocationId.trim()"
      :company-id="companyKey"
      @done="handleSaved"
    />

    <el-drawer
      v-model="detailVisible"
      title="分摊明细详情"
      size="640px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="line-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="所属分摊单ID">
            {{ detail.allocationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="行号">
            {{ detail.lineNo }}
          </el-descriptions-item>
          <el-descriptions-item label="承担公司ID">
            {{ detail.targetCompanyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="承担部门ID">
            {{ detail.targetDepartmentId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="成本中心编码">
            {{ detail.targetCostCenter || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="项目编码">
            {{ detail.targetProjectCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊比例">
            {{ detail.allocationRatio ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="依据数值">
            {{ detail.allocationBasisValue ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分摊金额">
            {{ detail.allocatedAmount ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">
            {{ detail.currencyCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="明细备注" :span="2">
            {{ detail.lineRemark || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.line-page__alert {
  margin-bottom: 12px;
}

.line-page__filter {
  margin-bottom: 12px;
}

.line-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.line-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.line-page__title {
  font-size: 15px;
  font-weight: 600;
}

.line-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.line-page__hint {
  margin-bottom: 12px;
}

.line-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.line-page__detail {
  min-height: 120px;
}
</style>
