<script setup name="GadExpenseBillLine" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

import { deleteBillLine, getBillLine, listBillLines } from '@/api/gad/expense/bill-line'
import type { ExpenseBillLineVO } from '@/types/gad/expense/bill-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import BillLineForm from './components/BillLineForm.vue'
import BillLineReplaceDialog from './components/BillLineReplaceDialog.vue'

/**
 * GAD-10 费用单明细列表页（菜单组件 gad/expense/bill/bill-line/index）。
 *
 * - 明细列表必须指定所属费用单 expenseId（支持从路由 query.expenseId 预填），未填写时不发起请求；
 * - 支持按费用分类ID、关键字（明细说明）筛选；
 * - 动作覆盖：查看详情、新增、编辑、删除、整体替换；仅草稿(DRAFT)费用单允许维护明细（后端强校验），
 *   明细任何变更都会联动重算费用单净额/税额/含税额合计；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并清空列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)
const route = useRoute()

const PERM = {
  list: 'gad:expense:bill-line:list',
  query: 'gad:expense:bill-line:query',
  add: 'gad:expense:bill-line:add',
  edit: 'gad:expense:bill-line:edit',
  delete: 'gad:expense:bill-line:delete',
  replace: 'gad:expense:bill-line:replace'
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
const rows = ref<ExpenseBillLineVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  expenseId: initialQueryId('expenseId'),
  expenseCategoryId: '',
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
  const expenseId = query.expenseId.trim()
  if (expenseId === '') {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listBillLines({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      expenseId,
      expenseCategoryId: query.expenseCategoryId.trim() || undefined,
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
    ElMessage.warning('当前缺少公司上下文，无法查询费用单明细')
    return
  }
  const expenseId = query.expenseId.trim()
  if (expenseId === '') {
    ElMessage.warning('请输入费用单ID后再查询')
    rows.value = []
    total.value = 0
    return
  }
  if (!/^\d+$/.test(expenseId)) {
    ElMessage.warning('费用单ID必须为数字')
    return
  }
  const categoryId = query.expenseCategoryId.trim()
  if (categoryId !== '' && !/^\d+$/.test(categoryId)) {
    ElMessage.warning('费用分类ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.expenseCategoryId = ''
  query.keyword = ''
  query.pageNum = 1
  void getList()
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

// ---------------------------------------------------------------- 当前费用单

const currentExpenseId = computed(() => query.expenseId.trim())

function ensureExpenseId(): string {
  const expenseId = currentExpenseId.value
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法维护费用明细')
    return ''
  }
  if (expenseId === '') {
    ElMessage.warning('请先在查询条件中填写费用单ID并查询，再维护明细')
    return ''
  }
  if (!/^\d+$/.test(expenseId)) {
    ElMessage.warning('费用单ID必须为数字')
    return ''
  }
  return expenseId
}

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLineId = ref<string | undefined>(undefined)
const formExpenseId = ref<string>('')

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用明细权限')
    return
  }
  const expenseId = ensureExpenseId()
  if (expenseId === '') return
  formMode.value = 'create'
  formLineId.value = undefined
  formExpenseId.value = expenseId
  formVisible.value = true
}

function openEdit(row: ExpenseBillLineVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用明细权限')
    return
  }
  formMode.value = 'edit'
  formLineId.value = row.id
  formExpenseId.value = row.expenseId || currentExpenseId.value
  formVisible.value = true
}

// ---------------------------------------------------------------- 整体替换

const replaceVisible = ref(false)
const replaceExpenseId = ref('')

function openReplace(): void {
  if (!hasPermission(PERM.replace)) {
    ElMessage.warning('当前用户没有整体替换费用明细权限')
    return
  }
  const expenseId = ensureExpenseId()
  if (expenseId === '') return
  replaceExpenseId.value = expenseId
  replaceVisible.value = true
}

function handleSaved(): void {
  void getList()
}

function handleReplaced(): void {
  replaceVisible.value = false
  void getList()
}

// ---------------------------------------------------------------- 删除

async function handleDelete(row: ExpenseBillLineVO): Promise<void> {
  if (!hasPermission(PERM.delete)) {
    ElMessage.warning('当前用户没有删除费用明细权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法删除费用明细')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认删除第 ${row.lineNo} 行「${row.lineDescription || '未填写说明'}」吗？删除后费用单净额/税额/含税额合计将自动重算；仅草稿(DRAFT)费用单允许删除明细。`,
      '删除费用明细',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消'
      }
    )
  } catch {
    return
  }
  try {
    await deleteBillLine(row.id, companyKey.value)
    ElMessage.success('费用明细已删除，费用单金额已重算')
    if (rows.value.length === 1 && query.pageNum > 1) {
      query.pageNum -= 1
    }
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseBillLineVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getBillLine(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseBillLineVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用明细详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看费用明细详情')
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
  replaceExpenseId.value = ''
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
  <div class="bill-line-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="bill-line-page__alert"
      title="当前未解析到公司上下文，无法查询与维护费用单明细，请先选择公司。"
    />

    <el-card shadow="never" class="bill-line-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="费用单ID" required>
          <el-input
            v-model="query.expenseId"
            clearable
            maxlength="19"
            placeholder="必填，费用单数字ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用分类ID">
          <el-input
            v-model="query.expenseCategoryId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="1000"
            placeholder="明细说明"
            style="width: 180px"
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
        <div class="bill-line-page__toolbar">
          <span class="bill-line-page__title">费用单明细</span>
          <div class="bill-line-page__toolbar-actions">
            <el-button
              v-if="hasPermission(PERM.replace)"
              type="warning"
              plain
              @click="openReplace"
            >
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
        class="bill-line-page__notice"
        title="仅草稿(DRAFT)费用单允许新增/编辑/删除/整体替换明细；明细行号在费用单内唯一（留空自动取最大行号+1）；含税金额必须等于不含税金额与税额之和；明细变更后费用单净额/税额/含税额合计自动重算。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无费用明细，请先输入费用单ID查询"
      >
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="明细说明" prop="lineDescription" min-width="170" show-overflow-tooltip />
        <el-table-column label="费用分类ID" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseCategoryId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="数量" width="100" align="right">
          <template #default="{ row }">
            {{ row.quantity ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="单位" width="80" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.unitCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="单价" width="110" align="right">
          <template #default="{ row }">
            {{ row.unitPrice ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="不含税金额" width="120" align="right">
          <template #default="{ row }">
            {{ row.netAmount ?? '0' }}
          </template>
        </el-table-column>
        <el-table-column label="税率" width="90" align="right">
          <template #default="{ row }">
            {{ row.taxRate ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="税额" width="110" align="right">
          <template #default="{ row }">
            {{ row.taxAmount ?? '0' }}
          </template>
        </el-table-column>
        <el-table-column label="含税金额" width="120" align="right">
          <template #default="{ row }">
            {{ row.grossAmount ?? '0' }}
          </template>
        </el-table-column>
        <el-table-column label="成本中心" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.costCenterCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="项目编码" width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.projectCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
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

      <div class="bill-line-page__pagination">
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

    <BillLineForm
      v-model="formVisible"
      :mode="formMode"
      :line-id="formLineId"
      :expense-id="formExpenseId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <BillLineReplaceDialog
      v-model="replaceVisible"
      :expense-id="replaceExpenseId"
      :company-id="companyKey"
      @done="handleReplaced"
    />

    <el-drawer
      v-model="detailVisible"
      title="费用明细详情"
      size="640px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="bill-line-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="费用单ID">
            {{ detail.expenseId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="行号">
            {{ detail.lineNo }}
          </el-descriptions-item>
          <el-descriptions-item label="明细说明" :span="2">
            {{ detail.lineDescription || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用分类ID">
            {{ detail.expenseCategoryId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源明细ID">
            {{ detail.sourceLineId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="数量">
            {{ detail.quantity ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="单位编码">
            {{ detail.unitCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="单价">
            {{ detail.unitPrice ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="税率">
            {{ detail.taxRate ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="不含税金额">
            {{ detail.netAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="税额">
            {{ detail.taxAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="含税金额">
            {{ detail.grossAmount ?? '0' }}
          </el-descriptions-item>
          <el-descriptions-item label="部门ID">
            {{ detail.departmentId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="成本中心编码">
            {{ detail.costCenterCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="项目编码">
            {{ detail.projectCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            {{ detail.remark || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.bill-line-page__alert {
  margin-bottom: 12px;
}

.bill-line-page__filter {
  margin-bottom: 12px;
}

.bill-line-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.bill-line-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.bill-line-page__title {
  font-size: 15px;
  font-weight: 600;
}

.bill-line-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.bill-line-page__notice {
  margin-bottom: 12px;
}

.bill-line-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.bill-line-page__detail {
  min-height: 120px;
}
</style>
