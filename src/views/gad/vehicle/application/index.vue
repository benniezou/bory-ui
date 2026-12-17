<script setup name="GadVehicleApplication" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelApplication,
  getApplication,
  listApplications,
  reviewApplication,
  submitApplication,
  withdrawApplication
} from '@/api/gad/vehicle/application'
import {
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_TYPE_OPTIONS,
  REVIEW_DECISION_OPTIONS,
  applicationStatusLabel,
  applicationStatusTagType,
  applicationTypeLabel,
  isApplicationCancellable,
  isApplicationReviewable,
  isApplicationWithdrawable,
  reviewResultLabel,
  reviewResultTagType,
  type VehicleApplicationDetailVO,
  type VehicleApplicationReviewDecision,
  type VehicleApplicationStatus,
  type VehicleApplicationType,
  type VehicleApplicationVO
} from '@/types/gad/vehicle/application'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ApplicationForm from './components/ApplicationForm.vue'
import ApplicationDetail from './components/ApplicationDetail.vue'

/**
 * GAD-08 公务用车申请列表页（菜单组件 gad/vehicle/application/index）。
 *
 * - 列表按公司隔离，可按站点/申请人/用车类型/状态/计划出发时间范围/关键字筛选；
 * - 状态流转：DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED/REJECTED；审核 RETURNED 退回 DRAFT；
 * - 页面覆盖全部端点：新增/编辑（仅 DRAFT）、提交、审核、撤回、取消；
 * - 详情含审核记录列表（reviews）；按钮按权限码 + 状态显隐。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:application:list',
  query: 'gad:vehicle:application:query',
  add: 'gad:vehicle:application:add',
  edit: 'gad:vehicle:application:edit',
  submit: 'gad:vehicle:application:submit',
  review: 'gad:vehicle:application:review',
  withdraw: 'gad:vehicle:application:withdraw',
  cancel: 'gad:vehicle:application:cancel'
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

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

const loading = ref(false)
const rows = ref<VehicleApplicationVO[]>([])
const total = ref(0)

const query = reactive<{
  pageNum: number
  pageSize: number
  keyword: string
  siteId: string
  applicantId: string
  applicationType: VehicleApplicationType | ''
  applicationStatus: VehicleApplicationStatus | ''
  plannedDepartureFrom: string
  plannedDepartureTo: string
}>({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  siteId: '',
  applicantId: '',
  applicationType: '',
  applicationStatus: '',
  plannedDepartureFrom: '',
  plannedDepartureTo: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const idFilters: Array<{ label: string; value: string }> = [
    { label: '站点ID', value: query.siteId.trim() },
    { label: '申请人ID', value: query.applicantId.trim() }
  ]
  for (const item of idFilters) {
    if (item.value !== '' && !/^[1-9]\d*$/.test(item.value)) {
      ElMessage.warning(`${item.label}必须为正整数`)
      return
    }
  }
  if (query.plannedDepartureFrom.trim() !== '' && query.plannedDepartureTo.trim() !== ''
    && query.plannedDepartureFrom.trim() > query.plannedDepartureTo.trim()) {
    ElMessage.warning('计划出发时间起不能晚于计划出发时间止')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listApplications({
      companyId: companyKey.value,
      siteId: query.siteId.trim() || undefined,
      applicantId: query.applicantId.trim() || undefined,
      applicationType: query.applicationType || undefined,
      applicationStatus: query.applicationStatus || undefined,
      keyword: query.keyword.trim() || undefined,
      plannedDepartureFrom: query.plannedDepartureFrom.trim() || undefined,
      plannedDepartureTo: query.plannedDepartureTo.trim() || undefined,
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
  query.siteId = ''
  query.applicantId = ''
  query.applicationType = ''
  query.applicationStatus = ''
  query.plannedDepartureFrom = ''
  query.plannedDepartureTo = ''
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
    ElMessage.warning('当前用户没有新增用车申请权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: VehicleApplicationVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑用车申请权限')
    return
  }
  if (row.applicationStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的用车申请可编辑')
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
const detail = ref<VehicleApplicationDetailVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getApplication(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleApplicationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看用车申请详情的权限')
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

async function refreshAfterAction(id: string): Promise<void> {
  await getList()
  if (detailVisible.value && detailId.value === id) {
    await loadDetail()
  }
}

// ---------------------------------------------------------------- 提交 / 撤回

async function handleSubmit(row: VehicleApplicationVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交用车申请权限')
    return
  }
  if (row.applicationStatus !== 'DRAFT') {
    ElMessage.warning('仅草稿状态的用车申请可提交')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认提交用车申请「${row.applicationNo}」？提交后进入待审核。`,
      '提交用车申请',
      { type: 'warning', confirmButtonText: '确认提交', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  try {
    await submitApplication(row.id, companyKey.value)
    ElMessage.success('用车申请已提交')
    await refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function handleWithdraw(row: VehicleApplicationVO): Promise<void> {
  if (!hasPermission(PERM.withdraw)) {
    ElMessage.warning('当前用户没有撤回用车申请权限')
    return
  }
  if (!isApplicationWithdrawable(row.applicationStatus)) {
    ElMessage.warning('仅已提交或审核中的用车申请可撤回')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认撤回用车申请「${row.applicationNo}」？仅申请人本人可撤回。`,
      '撤回用车申请',
      { type: 'warning', confirmButtonText: '确认撤回', cancelButtonText: '取消' }
    )
  } catch (error) {
    if (isCancel(error)) return
    return
  }
  try {
    await withdrawApplication(row.id, companyKey.value)
    ElMessage.success('用车申请已撤回')
    await refreshAfterAction(row.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 审核

const reviewVisible = ref(false)
const reviewSubmitting = ref(false)
const reviewTarget = ref<VehicleApplicationVO | null>(null)
const reviewForm = reactive<{
  reviewResult: VehicleApplicationReviewDecision | ''
  reviewComment: string
}>({
  reviewResult: '',
  reviewComment: ''
})

function openReview(row: VehicleApplicationVO): void {
  if (!hasPermission(PERM.review)) {
    ElMessage.warning('当前用户没有审核用车申请权限')
    return
  }
  if (!isApplicationReviewable(row.applicationStatus)) {
    ElMessage.warning('仅已提交或审核中的用车申请可审核')
    return
  }
  reviewTarget.value = row
  reviewForm.reviewResult = ''
  reviewForm.reviewComment = ''
  reviewVisible.value = true
}

function handleReviewVisibleChange(value: boolean): void {
  reviewVisible.value = value
  if (!value) {
    reviewTarget.value = null
  }
}

async function submitReview(): Promise<void> {
  if (reviewSubmitting.value) return
  const target = reviewTarget.value
  if (!target) return
  if (!reviewForm.reviewResult) {
    ElMessage.warning('请选择审核结果')
    return
  }
  if (reviewForm.reviewComment.trim().length > 1000) {
    ElMessage.warning('审核意见不能超过 1000 个字符')
    return
  }
  reviewSubmitting.value = true
  try {
    await reviewApplication(target.id, {
      companyId: companyKey.value,
      reviewResult: reviewForm.reviewResult,
      reviewComment: reviewForm.reviewComment.trim() || null
    })
    ElMessage.success(`用车申请已审核：${reviewResultLabel(reviewForm.reviewResult)}`)
    reviewVisible.value = false
    await refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reviewSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 取消

const cancelVisible = ref(false)
const cancelSubmitting = ref(false)
const cancelTarget = ref<VehicleApplicationVO | null>(null)
const cancelForm = reactive({ reason: '' })

function openCancel(row: VehicleApplicationVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消用车申请权限')
    return
  }
  if (!isApplicationCancellable(row.applicationStatus)) {
    ElMessage.warning('当前状态不允许取消用车申请')
    return
  }
  cancelTarget.value = row
  cancelForm.reason = ''
  cancelVisible.value = true
}

function handleCancelVisibleChange(value: boolean): void {
  cancelVisible.value = value
  if (!value) {
    cancelTarget.value = null
  }
}

async function submitCancel(): Promise<void> {
  if (cancelSubmitting.value) return
  const target = cancelTarget.value
  if (!target) return
  if (cancelForm.reason.trim().length > 1000) {
    ElMessage.warning('取消原因不能超过 1000 个字符')
    return
  }
  cancelSubmitting.value = true
  try {
    await cancelApplication(target.id, {
      companyId: companyKey.value,
      reason: cancelForm.reason.trim() || null
    })
    ElMessage.success('用车申请已取消')
    cancelVisible.value = false
    await refreshAfterAction(target.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    cancelSubmitting.value = false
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
  reviewVisible.value = false
  reviewTarget.value = null
  cancelVisible.value = false
  cancelTarget.value = null
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="app-page__alert"
      title="当前未解析到公司上下文，无法查询用车申请，请先选择公司。"
    />

    <el-card shadow="never" class="app-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="申请编号/申请人/用车事由"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="站点ID">
          <el-input
            v-model="query.siteId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 115px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请人ID">
          <el-input
            v-model="query.applicantId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 115px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="用车类型">
          <el-select v-model="query.applicationType" clearable placeholder="全部" style="width: 125px">
            <el-option
              v-for="item in APPLICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="申请状态">
          <el-select v-model="query.applicationStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in APPLICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="计划出发起">
          <el-date-picker
            v-model="query.plannedDepartureFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 195px"
          />
        </el-form-item>
        <el-form-item label="计划出发止">
          <el-date-picker
            v-model="query.plannedDepartureTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 195px"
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
        <div class="app-page__toolbar">
          <span class="app-page__title">用车申请</span>
          <div class="app-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增申请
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
        empty-text="暂无用车申请"
      >
        <el-table-column label="申请编号" prop="applicationNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="申请人" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.applicantName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="用车类型" width="95" align="center">
          <template #default="{ row }">
            {{ applicationTypeLabel(row.applicationType) }}
          </template>
        </el-table-column>
        <el-table-column label="用车事由" prop="travelPurpose" min-width="160" show-overflow-tooltip />
        <el-table-column label="人数" width="65" align="center">
          <template #default="{ row }">
            {{ row.passengerCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="计划出发时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedDepartureAt) }}
          </template>
        </el-table-column>
        <el-table-column label="计划返回时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.plannedReturnAt) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="applicationStatusTagType(row.applicationStatus)" size="small">
              {{ applicationStatusLabel(row.applicationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="审核结果" width="95" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.reviewResult" :type="reviewResultTagType(row.reviewResult)" size="small">
              {{ reviewResultLabel(row.reviewResult) }}
            </el-tag>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.applicationStatus === 'DRAFT'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && row.applicationStatus === 'DRAFT'"
              link
              type="success"
              size="small"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && isApplicationReviewable(row.applicationStatus)"
              link
              type="success"
              size="small"
              @click="openReview(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.withdraw) && isApplicationWithdrawable(row.applicationStatus)"
              link
              type="warning"
              size="small"
              @click="handleWithdraw(row)"
            >
              撤回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && isApplicationCancellable(row.applicationStatus)"
              link
              type="danger"
              size="small"
              @click="openCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="app-page__pagination">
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

    <ApplicationForm
      v-model="formVisible"
      :mode="formMode"
      :record-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ApplicationDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <el-dialog
      :model-value="reviewVisible"
      title="审核用车申请"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleReviewVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="app-page__dialog-alert"
        :title="`审核申请「${reviewTarget?.applicationNo ?? ''}」：通过后进入已通过，驳回为已驳回，退回修改回到草稿。申请人/创建人不得审核自己的申请。`"
      />
      <el-form label-width="90px">
        <el-form-item label="审核结果" required>
          <el-select v-model="reviewForm.reviewResult" placeholder="请选择审核结果" style="width: 220px">
            <el-option
              v-for="item in REVIEW_DECISION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="审核意见">
          <el-input
            v-model="reviewForm.reviewComment"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明审核意见"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取 消</el-button>
        <el-button type="primary" :loading="reviewSubmitting" @click="submitReview">
          提交审核
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="cancelVisible"
      title="取消用车申请"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleCancelVisibleChange"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="app-page__dialog-alert"
        :title="`将取消申请「${cancelTarget?.applicationNo ?? ''}」，取消后不可恢复。`"
      />
      <el-form label-width="90px">
        <el-form-item label="取消原因">
          <el-input
            v-model="cancelForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，说明取消原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cancelVisible = false">取 消</el-button>
        <el-button type="danger" :loading="cancelSubmitting" @click="submitCancel">
          确认取消
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.app-page__alert {
  margin-bottom: 12px;
}

.app-page__filter {
  margin-bottom: 12px;
}

.app-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.app-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.app-page__title {
  font-size: 15px;
  font-weight: 600;
}

.app-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.app-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.app-page__dialog-alert {
  margin-bottom: 12px;
}
</style>
