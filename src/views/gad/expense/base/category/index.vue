<script setup name="GadExpenseCategory" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getExpenseCategory, listExpenseCategories } from '@/api/gad/expense/category'
import {
  EXPENSE_CATEGORY_STATUS_OPTIONS,
  EXPENSE_NATURE_OPTIONS,
  expenseCategoryStatusLabel,
  expenseCategoryStatusTagType,
  expenseCategoryStatusTargets,
  expenseNatureLabel,
  expenseNatureTagType,
  yesNoFlagLabel,
  yesNoFlagTagType,
  type ExpenseCategoryVO
} from '@/types/gad/expense/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import CategoryForm from './components/CategoryForm.vue'
import CategoryStatusDialog from './components/CategoryStatusDialog.vue'

/**
 * GAD-10 费用分类列表页（菜单组件 gad/expense/base/category/index）。
 *
 * - 按公司维度分页查询费用分类，支持关键字/上级分类ID/费用性质/状态筛选；
 * - 动作覆盖：查看详情、新增（默认 ACTIVE）、编辑（categoryCode 不可变）、启用/停用（ACTIVE↔INACTIVE）；
 * - 停用分类被政策/费用单/明细引用时后端禁止修改与停用；
 * - 公司上下文缺失时仅提示不发请求，公司切换时关闭抽屉/弹窗、作废在途请求并重新加载列表。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:category:list',
  query: 'gad:expense:category:query',
  add: 'gad:expense:category:add',
  edit: 'gad:expense:category:edit',
  status: 'gad:expense:category:status'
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

function statusActionLabel(status?: string | null): string {
  return status === 'ACTIVE' ? '停用' : '启用'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseCategoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  parentId: '',
  expenseNature: '',
  status: ''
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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseCategories({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId,
      keyword: query.keyword.trim() || undefined,
      parentId: query.parentId.trim() || undefined,
      expenseNature: query.expenseNature || undefined,
      status: query.status || undefined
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
    ElMessage.warning('当前缺少公司上下文，无法查询费用分类')
    return
  }
  const parentId = query.parentId.trim()
  if (parentId !== '' && !/^\d+$/.test(parentId)) {
    ElMessage.warning('上级分类ID必须为数字')
    return
  }
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.parentId = ''
  query.expenseNature = ''
  query.status = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formCategoryId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增费用分类权限')
    return
  }
  formMode.value = 'create'
  formCategoryId.value = undefined
  formVisible.value = true
}

function openEdit(row: ExpenseCategoryVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑费用分类权限')
    return
  }
  formMode.value = 'edit'
  formCategoryId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 启停

const statusVisible = ref(false)
const statusRecord = ref<ExpenseCategoryVO | null>(null)

function openStatus(row: ExpenseCategoryVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更费用分类状态权限')
    return
  }
  if (expenseCategoryStatusTargets(row.status).length === 0) {
    ElMessage.warning('当前状态不允许变更')
    return
  }
  statusRecord.value = row
  statusVisible.value = true
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseCategoryVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseCategory(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseCategoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看费用分类详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('当前缺少公司上下文，无法查看费用分类详情')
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
  statusVisible.value = false
  statusRecord.value = null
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
  <div class="category-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="category-page__alert"
      title="当前未解析到公司上下文，无法查询与管理费用分类，请先选择公司。"
    />

    <el-card shadow="never" class="category-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="分类编码/名称"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="上级分类ID">
          <el-input
            v-model="query.parentId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 150px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用性质">
          <el-select v-model="query.expenseNature" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in EXPENSE_NATURE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in EXPENSE_CATEGORY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="category-page__toolbar">
          <span class="category-page__title">费用分类</span>
          <div class="category-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增分类
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无费用分类"
      >
        <el-table-column label="分类编码" prop="categoryCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="分类名称" prop="categoryName" min-width="160" show-overflow-tooltip />
        <el-table-column label="分类路径" prop="categoryPath" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.categoryPath || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用性质" width="115" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseNatureTagType(row.expenseNature)" size="small">
              {{ expenseNatureLabel(row.expenseNature) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="默认税率" width="100" align="right">
          <template #default="{ row }">
            {{ row.defaultTaxRate ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="要求发票" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="yesNoFlagTagType(row.requiresInvoice)" size="small">
              {{ yesNoFlagLabel(row.requiresInvoice) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="要求预算" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="yesNoFlagTagType(row.requiresBudget)" size="small">
              {{ yesNoFlagLabel(row.requiresBudget) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="排序号" prop="sortOrder" width="80" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseCategoryStatusTagType(row.status)" size="small">
              {{ expenseCategoryStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt ?? row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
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
              v-if="
                hasPermission(PERM.status) && expenseCategoryStatusTargets(row.status).length > 0
              "
              link
              :type="row.status === 'ACTIVE' ? 'warning' : 'success'"
              size="small"
              @click="openStatus(row)"
            >
              {{ statusActionLabel(row.status) }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="category-page__pagination">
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

    <CategoryForm
      v-model="formVisible"
      :mode="formMode"
      :category-id="formCategoryId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <CategoryStatusDialog
      v-model="statusVisible"
      :record="statusRecord"
      :company-id="companyKey"
      @done="handleSaved"
    />

    <el-drawer
      v-model="detailVisible"
      title="费用分类详情"
      size="640px"
      append-to-body
      @closed="handleDetailClosed"
    >
      <div v-loading="detailLoading" class="category-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="分类编码">
            {{ detail.categoryCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分类名称">
            {{ detail.categoryName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="上级分类ID">
            {{ detail.parentId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分类路径">
            {{ detail.categoryPath || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="费用性质">
            <el-tag :type="expenseNatureTagType(detail.expenseNature)" size="small">
              {{ expenseNatureLabel(detail.expenseNature) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="expenseCategoryStatusTagType(detail.status)" size="small">
              {{ expenseCategoryStatusLabel(detail.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="默认税率">
            {{ detail.defaultTaxRate ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="排序号">
            {{ detail.sortOrder ?? 0 }}
          </el-descriptions-item>
          <el-descriptions-item label="要求发票">
            {{ yesNoFlagLabel(detail.requiresInvoice) }}
          </el-descriptions-item>
          <el-descriptions-item label="要求预算控制">
            {{ yesNoFlagLabel(detail.requiresBudget) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建人">
            {{ detail.createdBy || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新人">
            {{ detail.updatedBy || '—' }}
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
.category-page__alert {
  margin-bottom: 12px;
}

.category-page__filter {
  margin-bottom: 12px;
}

.category-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.category-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.category-page__title {
  font-size: 15px;
  font-weight: 600;
}

.category-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.category-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.category-page__detail {
  min-height: 120px;
}
</style>
