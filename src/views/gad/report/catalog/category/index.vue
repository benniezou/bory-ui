<script setup name="GadReportCatalogCategory" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  changeReportCategoryStatus,
  getReportCategory,
  listReportCategories
} from '@/api/gad/report/catalog-category'
import {
  REPORT_CATEGORY_STATUS_OPTIONS,
  REPORT_SCOPE_OPTIONS,
  allowedCategoryTargets,
  categoryStatusLabel,
  categoryStatusTagType,
  scopeTypeLabel,
  type ReportCategoryScopeType,
  type ReportCategoryStatus,
  type ReportCategoryVO
} from '@/types/gad/report/catalog-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import CategoryForm from './components/CategoryForm.vue'
import CategoryDetail from './components/CategoryDetail.vue'

/**
 * GAD-11 报表分类列表页（菜单组件 gad/report/catalog/category/index）。
 *
 * - 列表按公司上下文查询，结果包含集团公共（companyId 为空）与本公司专属分类；
 * - 可按归属范围/状态/上级分类ID/关键字筛选；
 * - 状态流转：ACTIVE ⇄ INACTIVE，按钮按权限 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:report:category:list',
  query: 'gad:report:category:query',
  add: 'gad:report:category:add',
  edit: 'gad:report:category:edit',
  status: 'gad:report:category:status'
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

const loading = ref(false)
const rows = ref<ReportCategoryVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  scopeType: ReportCategoryScopeType | ''
  status: ReportCategoryStatus | ''
  parentId: string
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  scopeType: '',
  status: '',
  parentId: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const parentId = query.parentId.trim()
  if (parentId !== '' && !/^[1-9]\d*$/.test(parentId)) {
    ElMessage.warning('上级分类ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReportCategories({
      companyId: companyKey.value,
      scopeType: query.scopeType || undefined,
      status: query.status || undefined,
      parentId: parentId || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.scopeType = ''
  query.status = ''
  query.parentId = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增报表分类权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ReportCategoryVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑报表分类权限')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
  if (detailVisible.value) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ReportCategoryVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getReportCategory(detailId.value, companyKey.value)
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

async function openDetail(row: ReportCategoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看报表分类详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<ReportCategoryVO | null>(null)
const statusForm = reactive<{ targetStatus: ReportCategoryStatus | ''; reason: string }>({
  targetStatus: '',
  reason: ''
})

const statusTargetOptions = computed<Array<{ value: ReportCategoryStatus; label: string }>>(() =>
  allowedCategoryTargets(statusTarget.value?.status).map((value) => ({
    value,
    label: categoryStatusLabel(value)
  }))
)

function openStatus(row: ReportCategoryVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有报表分类状态变更权限')
    return
  }
  const allowed = allowedCategoryTargets(row.status)
  if (allowed.length === 0) {
    ElMessage.warning('当前报表分类状态不可变更')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = allowed[0]
  statusForm.reason = ''
  statusVisible.value = true
}

function handleStatusVisibleChange(value: boolean): void {
  statusVisible.value = value
  if (!value) {
    statusTarget.value = null
  }
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  if (!statusForm.targetStatus) {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusForm.reason.trim().length > 1000) {
    ElMessage.warning('状态变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeReportCategoryStatus(target.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('报表分类状态已变更')
    statusVisible.value = false
    await getList()
    if (detailVisible.value && detailId.value === target.id) {
      await loadDetail()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  statusVisible.value = false
  statusTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="report-category-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="report-category-page__alert"
      title="当前未解析到公司上下文，无法查询报表分类，请先选择公司。"
    />

    <el-card shadow="never" class="report-category-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="分类编码/名称"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="归属范围">
          <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in REPORT_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in REPORT_CATEGORY_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="上级分类ID">
          <el-input
            v-model="query.parentId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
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
        <div class="report-category-page__toolbar">
          <span class="report-category-page__title">报表分类</span>
          <div class="report-category-page__toolbar-actions">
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
        empty-text="暂无报表分类"
      >
        <el-table-column label="分类编码" prop="categoryCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="分类名称" prop="categoryName" min-width="160" show-overflow-tooltip />
        <el-table-column label="归属范围" width="100" align="center">
          <template #default="{ row }">
            {{ scopeTypeLabel(row.scopeType) }}
          </template>
        </el-table-column>
        <el-table-column label="上级分类ID" width="110" align="center">
          <template #default="{ row }">
            {{ row.parentId || '根分类' }}
          </template>
        </el-table-column>
        <el-table-column label="层级" width="80" align="center">
          <template #default="{ row }">
            {{ row.categoryLevel ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="排序" width="80" align="center">
          <template #default="{ row }">
            {{ row.sortOrder ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="categoryStatusTagType(row.status)" size="small">
              {{ categoryStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.status) && allowedCategoryTargets(row.status).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="report-category-page__pagination">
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
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <CategoryDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="statusVisible"
      title="报表分类状态变更"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleStatusVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-category-page__dialog-alert"
        :title="`当前分类「${statusTarget?.categoryName ?? ''}」状态为「${categoryStatusLabel(statusTarget?.status)}」，请选择目标状态。`"
      />
      <el-form label-width="90px">
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
            <el-option
              v-for="item in statusTargetOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明状态变更原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.report-category-page__alert {
  margin-bottom: 12px;
}

.report-category-page__filter {
  margin-bottom: 12px;
}

.report-category-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.report-category-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-category-page__title {
  font-size: 15px;
  font-weight: 600;
}

.report-category-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.report-category-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.report-category-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
