<script setup name="GadAffairSealApplication" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelSealApplication,
  confirmSealApplication,
  createSealApplication,
  getSealApplication,
  listSealApplicationUsages,
  listSealApplications,
  reviewSealApplication,
  submitSealApplication,
  updateSealApplication,
  useSealApplication
} from '@/api/gad/affair/seal-application'
import { listSeals } from '@/api/gad/affair/seal'
import {
  SEAL_APPLICATION_CANCELLABLE_STATUSES,
  SEAL_APPLICATION_EDITABLE_STATUSES,
  SEAL_APPLICATION_STATUS_OPTIONS,
  SEAL_APPLICATION_SUBMITTABLE_STATUSES,
  SEAL_DOCUMENT_TYPE_OPTIONS,
  SEAL_REVIEW_DECISION_OPTIONS,
  SEAL_USAGE_RESULT_OPTIONS,
  sealApplicationStatusLabel,
  sealApplicationStatusTagType,
  sealDocumentTypeLabel,
  sealUsageResultLabel,
  sealUsageResultTagType,
  type SealApplicationDetailVO,
  type SealApplicationUpsertPayload,
  type SealApplicationVO,
  type SealUsageRecordVO
} from '@/types/gad/affair/seal-application'
import { sealStatusLabel, type SealVO } from '@/types/gad/affair/seal'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 用印申请页面（菜单组件 gad/affair/seal-application/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:sealapp:list',
  query: 'gad:affair:sealapp:query',
  add: 'gad:affair:sealapp:add',
  edit: 'gad:affair:sealapp:edit',
  submit: 'gad:affair:sealapp:submit',
  review: 'gad:affair:sealapp:review',
  cancel: 'gad:affair:sealapp:cancel',
  confirm: 'gad:affair:sealapp:confirm',
  use: 'gad:affair:sealapp:use',
  sealList: 'gad:affair:seal:list'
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

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 印章下拉

const sealOptions = ref<SealVO[]>([])

async function loadSeals(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.sealList)) {
    sealOptions.value = []
    return
  }
  try {
    const result = await listSeals({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    sealOptions.value = result.rows
  } catch {
    sealOptions.value = []
  }
}

function sealLabel(sealId?: string | null): string {
  if (!sealId) return '—'
  const found = sealOptions.value.find((item: SealVO) => item.id === sealId)
  if (!found) return sealId
  return `${found.sealName || found.sealCode || found.id}（${sealStatusLabel(found.sealStatus)}）`
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<SealApplicationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  applicationStatus: '',
  sealId: '',
  applicantId: '',
  keyword: '',
  expectedUseAtFrom: '',
  expectedUseAtTo: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const sealId = query.sealId.trim()
  if (sealId !== '' && !/^\d+$/.test(sealId)) {
    ElMessage.warning('印章ID必须为数字')
    return
  }
  const applicantId = query.applicantId.trim()
  if (applicantId !== '' && !/^\d+$/.test(applicantId)) {
    ElMessage.warning('申请人ID必须为数字')
    return
  }
  if (query.expectedUseAtFrom && query.expectedUseAtTo && query.expectedUseAtFrom > query.expectedUseAtTo) {
    ElMessage.warning('预计用印开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listSealApplications({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      applicationStatus: query.applicationStatus || undefined,
      sealId: sealId || undefined,
      applicantId: applicantId || undefined,
      keyword: query.keyword.trim() || undefined,
      expectedUseAtFrom: query.expectedUseAtFrom || undefined,
      expectedUseAtTo: query.expectedUseAtTo || undefined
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
  query.applicationStatus = ''
  query.sealId = ''
  query.applicantId = ''
  query.keyword = ''
  query.expectedUseAtFrom = ''
  query.expectedUseAtTo = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SealApplicationDetailVO | null>(null)
const detailUsages = ref<SealUsageRecordVO[]>([])
let detailRequestSeq = 0

async function openDetail(row: SealApplicationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看用印申请详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailUsages.value = []
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getSealApplication(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
    detailUsages.value = result.usages ?? []
    if (detailUsages.value.length === 0) {
      const usages = await listSealApplicationUsages(row.id, companyKey.value)
      if (seq !== detailRequestSeq) return
      detailUsages.value = usages
    }
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailUsages.value = []
  }
})

// ---------------------------------------------------------------- 新建 / 编辑

interface ApplicationFormModel {
  sealId: string
  departmentId: string
  documentTitle: string
  documentType: string
  documentCount: number | undefined
  sealCount: number | undefined
  usagePurpose: string
  externalParty: string
  expectedUseAt: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0

const form = reactive<ApplicationFormModel>({
  sealId: '',
  departmentId: '',
  documentTitle: '',
  documentType: '',
  documentCount: 1,
  sealCount: 1,
  usagePurpose: '',
  externalParty: '',
  expectedUseAt: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    sealId: '',
    departmentId: '',
    documentTitle: '',
    documentType: '',
    documentCount: 1,
    sealCount: 1,
    usagePurpose: '',
    externalParty: '',
    expectedUseAt: '',
    remark: ''
  })
  editingId.value = ''
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  sealId: [{ validator: numericIdValidator('印章', true), trigger: 'change' }],
  departmentId: [{ validator: numericIdValidator('申请部门ID', false), trigger: 'blur' }],
  documentTitle: [
    { required: true, message: '请输入文件标题', trigger: 'blur' },
    { max: 255, message: '文件标题不能超过 255 个字符', trigger: 'blur' }
  ],
  usagePurpose: [
    { required: true, message: '请输入用印事由', trigger: 'blur' },
    { max: 2000, message: '用印事由不能超过 2000 个字符', trigger: 'blur' }
  ],
  externalParty: [{ max: 255, message: '外部相对方不能超过 255 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增用印申请的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: SealApplicationVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑用印申请的权限')
    return
  }
  if (!SEAL_APPLICATION_EDITABLE_STATUSES.includes(row.applicationStatus ?? '')) {
    ElMessage.warning('仅草稿或已退回状态的用印申请允许编辑')
    return
  }
  formMode.value = 'edit'
  resetForm()
  editingId.value = row.id
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  const seq = formLoadSeq + 1
  formLoadSeq = seq
  formLoading.value = true
  try {
    const data = await getSealApplication(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    Object.assign(form, {
      sealId: data.sealId ?? '',
      departmentId: data.departmentId ?? '',
      documentTitle: data.documentTitle ?? '',
      documentType: data.documentType ?? '',
      documentCount: data.documentCount ?? 1,
      sealCount: data.sealCount ?? 1,
      usagePurpose: data.usagePurpose ?? '',
      externalParty: data.externalParty ?? '',
      expectedUseAt: data.expectedUseAt ?? '',
      remark: data.remark ?? ''
    })
  } catch (error) {
    if (seq !== formLoadSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formLoadSeq) formLoading.value = false
  }
}

watch(formVisible, (visible: boolean) => {
  if (!visible) {
    formLoadSeq += 1
    formLoading.value = false
  }
})

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存用印申请')
    return
  }
  if (form.documentCount !== undefined && form.documentCount !== null && form.documentCount < 1) {
    ElMessage.warning('文件份数必须大于等于 1')
    return
  }
  if (form.sealCount !== undefined && form.sealCount !== null && form.sealCount < 1) {
    ElMessage.warning('用印次数必须大于等于 1')
    return
  }
  const payload: SealApplicationUpsertPayload = {
    companyId: companyKey.value,
    sealId: form.sealId.trim(),
    departmentId: form.departmentId.trim() || null,
    documentTitle: form.documentTitle.trim(),
    documentType: form.documentType || null,
    documentCount: form.documentCount ?? null,
    sealCount: form.sealCount ?? null,
    usagePurpose: form.usagePurpose.trim(),
    externalParty: form.externalParty.trim() || null,
    expectedUseAt: form.expectedUseAt || null,
    remark: form.remark.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少用印申请 ID')
      await updateSealApplication(editingId.value, payload)
      ElMessage.success('用印申请已更新')
    } else {
      await createSealApplication(payload)
      ElMessage.success('用印申请已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 提交 / 确认 / 取消

async function handleSubmit(row: SealApplicationVO): Promise<void> {
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交用印申请的权限')
    return
  }
  const ok = await confirmAction(`确认提交用印申请「${row.documentTitle || row.sealApplicationNo || row.id}」？提交后印章必须处于启用状态。`, '提交用印申请')
  if (!ok) return
  try {
    await submitSealApplication(row.id, companyKey.value)
    ElMessage.success('用印申请已提交')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function handleConfirm(row: SealApplicationVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认用印申请的权限')
    return
  }
  const ok = await confirmAction(`确认已阅读并认可用印申请「${row.documentTitle || row.sealApplicationNo || row.id}」的审批结果？`, '确认用印申请')
  if (!ok) return
  try {
    await confirmSealApplication(row.id, companyKey.value)
    ElMessage.success('用印申请已确认')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

const cancelVisible = ref(false)
const cancelSubmitting = ref(false)
const cancelRow = ref<SealApplicationVO | null>(null)
const cancelReason = ref('')

function openCancel(row: SealApplicationVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消用印申请的权限')
    return
  }
  cancelRow.value = row
  cancelReason.value = ''
  cancelVisible.value = true
}

async function submitCancel(): Promise<void> {
  if (cancelSubmitting.value) return
  const row = cancelRow.value
  if (!row) return
  const reason = cancelReason.value.trim()
  if (reason === '') {
    ElMessage.warning('请输入取消原因')
    return
  }
  if (reason.length > 1000) {
    ElMessage.warning('取消原因不能超过 1000 个字符')
    return
  }
  cancelSubmitting.value = true
  try {
    await cancelSealApplication(row.id, companyKey.value, { reason })
    ElMessage.success('用印申请已取消')
    cancelVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    cancelSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 审核

const reviewVisible = ref(false)
const reviewSubmitting = ref(false)
const reviewRow = ref<SealApplicationVO | null>(null)
const reviewDecision = ref('')
const reviewComment = ref('')

function openReview(row: SealApplicationVO): void {
  if (!hasPermission(PERM.review)) {
    ElMessage.warning('当前用户没有审核用印申请的权限')
    return
  }
  reviewRow.value = row
  reviewDecision.value = 'APPROVED'
  reviewComment.value = ''
  reviewVisible.value = true
}

async function submitReview(): Promise<void> {
  if (reviewSubmitting.value) return
  const row = reviewRow.value
  if (!row) return
  if (!SEAL_REVIEW_DECISION_OPTIONS.some((item) => item.value === reviewDecision.value)) {
    ElMessage.warning('请选择审核决定')
    return
  }
  const comment = reviewComment.value.trim()
  if ((reviewDecision.value === 'REJECTED' || reviewDecision.value === 'RETURNED') && comment === '') {
    ElMessage.warning('驳回或退回时必须填写审核意见')
    return
  }
  if (comment.length > 1000) {
    ElMessage.warning('审核意见不能超过 1000 个字符')
    return
  }
  reviewSubmitting.value = true
  try {
    await reviewSealApplication(row.id, companyKey.value, {
      decision: reviewDecision.value,
      comment: comment || null
    })
    ElMessage.success('用印申请审核完成')
    reviewVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reviewSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 用印登记

interface UseFormModel {
  actualDocumentCount: number | undefined
  actualSealCount: number | undefined
  usedAt: string
  usageResult: string
  usageRemark: string
  usageLocationId: string
  witnessedBy: string
  documentFileRelationId: string
}

const useVisible = ref(false)
const useSubmitting = ref(false)
const useRow = ref<SealApplicationVO | null>(null)

const useForm = reactive<UseFormModel>({
  actualDocumentCount: undefined,
  actualSealCount: undefined,
  usedAt: '',
  usageResult: 'COMPLETED',
  usageRemark: '',
  usageLocationId: '',
  witnessedBy: '',
  documentFileRelationId: ''
})

function openUse(row: SealApplicationVO): void {
  if (!hasPermission(PERM.use)) {
    ElMessage.warning('当前用户没有登记用印的权限')
    return
  }
  useRow.value = row
  Object.assign(useForm, {
    actualDocumentCount: row.documentCount ?? 1,
    actualSealCount: row.sealCount ?? 1,
    usedAt: '',
    usageResult: 'COMPLETED',
    usageRemark: '',
    usageLocationId: '',
    witnessedBy: '',
    documentFileRelationId: ''
  })
  useVisible.value = true
}

async function submitUse(): Promise<void> {
  if (useSubmitting.value) return
  const row = useRow.value
  if (!row) return
  if (useForm.actualDocumentCount !== undefined && useForm.actualDocumentCount !== null && useForm.actualDocumentCount < 1) {
    ElMessage.warning('实际文件份数必须大于等于 1')
    return
  }
  if (useForm.actualSealCount !== undefined && useForm.actualSealCount !== null && useForm.actualSealCount < 1) {
    ElMessage.warning('实际用印次数必须大于等于 1')
    return
  }
  const witnessedBy = useForm.witnessedBy.trim()
  if (witnessedBy !== '' && !/^\d+$/.test(witnessedBy)) {
    ElMessage.warning('见证人ID必须为数字')
    return
  }
  const usageLocationId = useForm.usageLocationId.trim()
  if (usageLocationId !== '' && !/^\d+$/.test(usageLocationId)) {
    ElMessage.warning('用印地点ID必须为数字')
    return
  }
  const documentFileRelationId = useForm.documentFileRelationId.trim()
  if (documentFileRelationId !== '' && !/^\d+$/.test(documentFileRelationId)) {
    ElMessage.warning('文件附件ID必须为数字')
    return
  }
  if (useForm.usageRemark.trim().length > 1000) {
    ElMessage.warning('用印备注不能超过 1000 个字符')
    return
  }
  useSubmitting.value = true
  try {
    await useSealApplication(row.id, companyKey.value, {
      actualDocumentCount: useForm.actualDocumentCount ?? null,
      actualSealCount: useForm.actualSealCount ?? null,
      usedAt: useForm.usedAt || null,
      usageResult: useForm.usageResult || null,
      usageRemark: useForm.usageRemark.trim() || null,
      usageLocationId: usageLocationId || null,
      witnessedBy: witnessedBy || null,
      documentFileRelationId: documentFileRelationId || null
    })
    ElMessage.success('用印已登记')
    useVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    useSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  detailUsages.value = []
  formLoadSeq += 1
  formVisible.value = false
  formLoading.value = false
  cancelVisible.value = false
  cancelRow.value = null
  reviewVisible.value = false
  reviewRow.value = null
  useVisible.value = false
  useRow.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  sealOptions.value = []
  if (value !== '') {
    void loadSeals()
    void getList()
  }
})

onMounted(() => {
  void loadSeals()
  void getList()
})
</script>

<template>
  <div class="sa-page app-container">

    <el-card shadow="never" class="sa-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="申请状态">
          <el-select v-model="query.applicationStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in SEAL_APPLICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="印章">
          <el-select
            v-if="sealOptions.length > 0"
            v-model="query.sealId"
            clearable
            filterable
            placeholder="全部"
            style="width: 190px"
          >
            <el-option
              v-for="item in sealOptions"
              :key="item.id"
              :label="item.sealName || item.sealCode || item.id"
              :value="item.id"
            />
          </el-select>
          <el-input
            v-else
            v-model="query.sealId"
            clearable
            maxlength="19"
            placeholder="印章ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="申请人">
          <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="申请编号 / 文件标题"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="预计用印时间">
          <el-date-picker
            v-model="query.expectedUseAtFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 180px"
          />
          <span class="sa-page__range-sep">至</span>
          <el-date-picker
            v-model="query.expectedUseAtTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 180px"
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
        <div class="sa-page__toolbar">
          <span class="sa-page__title">用印申请</span>
          <div class="sa-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增用印申请
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无用印申请">
        <el-table-column label="申请编号" prop="sealApplicationNo" min-width="150" show-overflow-tooltip />
        <el-table-column label="文件标题" prop="documentTitle" min-width="170" show-overflow-tooltip />
        <el-table-column label="文件类型" width="90" align="center">
          <template #default="{ row }">
            {{ sealDocumentTypeLabel(row.documentType) }}
          </template>
        </el-table-column>
        <el-table-column label="份数 / 用印次数" width="120" align="center">
          <template #default="{ row }">
            {{ row.documentCount ?? '—' }} / {{ row.sealCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="印章" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ sealLabel(row.sealId) }}
          </template>
        </el-table-column>
        <el-table-column label="申请人" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <template v-if="row.applicantName">{{ row.applicantName }}</template><GadRefLabel v-else kind="person" :value="row.applicantId" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="sealApplicationStatusTagType(row.applicationStatus)" size="small">
              {{ sealApplicationStatusLabel(row.applicationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="预计用印时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.expectedUseAt) }}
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
              v-if="hasPermission(PERM.edit) && SEAL_APPLICATION_EDITABLE_STATUSES.includes(row.applicationStatus ?? '')"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.submit) && SEAL_APPLICATION_SUBMITTABLE_STATUSES.includes(row.applicationStatus ?? '')"
              link
              type="success"
              size="small"
              @click="handleSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="hasPermission(PERM.review) && row.applicationStatus === 'SUBMITTED'"
              link
              type="warning"
              size="small"
              @click="openReview(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && row.applicationStatus === 'APPROVED'"
              link
              type="success"
              size="small"
              @click="handleConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.use) && row.applicationStatus === 'APPROVED'"
              link
              type="primary"
              size="small"
              @click="openUse(row)"
            >
              用印登记
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && SEAL_APPLICATION_CANCELLABLE_STATUSES.includes(row.applicationStatus ?? '')"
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

      <div class="sa-page__pagination">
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑用印申请' : '新增用印申请'"
      size="660px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="sa-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="sa-form__alert"
          title="仅草稿或已退回状态允许修改；提交时印章必须处于启用状态；份数与用印次数默认 1。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="印章" prop="sealId">
            <el-select
              v-if="sealOptions.length > 0"
              v-model="form.sealId"
              filterable
              placeholder="请选择印章（需启用状态）"
              style="width: 320px"
            >
              <el-option
                v-for="item in sealOptions"
                :key="item.id"
                :label="`${item.sealName || item.sealCode || item.id}（${sealStatusLabel(item.sealStatus)}）`"
                :value="item.id"
              />
            </el-select>
            <el-input
              v-else
              v-model="form.sealId"
              maxlength="19"
              placeholder="数字印章ID"
              style="width: 320px"
            />
          </el-form-item>
          <el-form-item label="申请部门" prop="departmentId">
            <GadRefInput v-model="form.departmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择申请部门" style="width: 260px" />
          </el-form-item>
          <el-form-item label="文件标题" prop="documentTitle">
            <el-input v-model="form.documentTitle" maxlength="255" placeholder="请输入用印文件标题" />
          </el-form-item>
          <el-form-item label="文件类型">
            <el-select v-model="form.documentType" clearable placeholder="选填" style="width: 200px">
              <el-option
                v-for="item in SEAL_DOCUMENT_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="文件份数">
            <el-input-number
              v-model="form.documentCount"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="用印次数">
            <el-input-number
              v-model="form.sealCount"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="预计用印时间">
            <el-date-picker
              v-model="form.expectedUseAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="外部相对方" prop="externalParty">
            <el-input v-model="form.externalParty" maxlength="255" placeholder="选填，合同/文件相对方" />
          </el-form-item>
          <el-form-item label="用印事由" prop="usagePurpose">
            <el-input
              v-model="form.usagePurpose"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="请输入用印事由与用途说明"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="sa-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增申请' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="用印申请详情" size="720px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="申请编号">
              {{ detail.sealApplicationNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="sealApplicationStatusTagType(detail.applicationStatus)" size="small">
                {{ sealApplicationStatusLabel(detail.applicationStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="文件标题" :span="2">
              {{ detail.documentTitle || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="印章">
              {{ sealLabel(detail.sealId) }}
            </el-descriptions-item>
            <el-descriptions-item label="文件类型">
              {{ sealDocumentTypeLabel(detail.documentType) }}
            </el-descriptions-item>
            <el-descriptions-item label="文件份数">
              {{ detail.documentCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="用印次数">
              {{ detail.sealCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人">
              {{ detail.applicantName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人">
              <GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="申请部门">
              <GadRefLabel kind="department" :value="detail.departmentId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="预计用印时间">
              {{ formatDateTime(detail.expectedUseAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="外部相对方">
              {{ detail.externalParty || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="审核结果">
              {{ detail.reviewResult || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="审核人">
              <GadRefLabel kind="person" :value="detail.reviewedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="审核时间">
              {{ formatDateTime(detail.reviewedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人确认时间">
              {{ formatDateTime(detail.applicantConfirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="用印事由" :span="2">
              {{ detail.usagePurpose || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">
              {{ detail.reviewComment || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="sa-detail__section">
            <h4 class="sa-detail__section-title">用印记录</h4>
            <el-table :data="detailUsages" border size="small" empty-text="暂无用印记录">
              <el-table-column label="用印单号" prop="usageNo" min-width="140" show-overflow-tooltip />
              <el-table-column label="文件标题" prop="documentTitle" min-width="150" show-overflow-tooltip />
              <el-table-column label="实际份数" width="85" align="center">
                <template #default="{ row }">
                  {{ row.actualDocumentCount ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="实际次数" width="85" align="center">
                <template #default="{ row }">
                  {{ row.actualSealCount ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="用印时间" width="160">
                <template #default="{ row }">
                  {{ formatDateTime(row.usedAt) }}
                </template>
              </el-table-column>
              <el-table-column label="结果" width="95" align="center">
                <template #default="{ row }">
                  <el-tag :type="sealUsageResultTagType(row.usageResult)" size="small">
                    {{ sealUsageResultLabel(row.usageResult) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="备注" prop="usageRemark" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.usageRemark || '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="reviewVisible"
      title="审核用印申请"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="sa-dialog__tip">
        文件标题：{{ reviewRow?.documentTitle || '—' }}（{{ reviewRow?.sealApplicationNo || '—' }}）
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="审核决定" required>
          <el-radio-group v-model="reviewDecision">
            <el-radio
              v-for="item in SEAL_REVIEW_DECISION_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见" :required="reviewDecision === 'REJECTED' || reviewDecision === 'RETURNED'">
          <el-input
            v-model="reviewComment"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="reviewDecision === 'REJECTED' || reviewDecision === 'RETURNED' ? '驳回或退回时必须填写审核意见' : '选填审核意见'"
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
      v-model="cancelVisible"
      title="取消用印申请"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="sa-dialog__tip">
        文件标题：{{ cancelRow?.documentTitle || '—' }}（{{ cancelRow?.sealApplicationNo || '—' }}）
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="取消原因" required>
          <el-input
            v-model="cancelReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请输入取消原因"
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

    <el-dialog
      v-model="useVisible"
      title="用印登记"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="sa-dialog__tip">
        文件标题：{{ useRow?.documentTitle || '—' }}（{{ useRow?.sealApplicationNo || '—' }}），申请份数
        {{ useRow?.documentCount ?? '—' }} / 用印次数 {{ useRow?.sealCount ?? '—' }}
      </p>
      <el-form label-width="110px" @submit.prevent>
        <el-form-item label="实际文件份数">
          <el-input-number
            v-model="useForm.actualDocumentCount"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="实际用印次数">
          <el-input-number
            v-model="useForm.actualSealCount"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="用印时间">
          <el-date-picker
            v-model="useForm.usedAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="留空默认当前时间"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="用印结果">
          <el-select v-model="useForm.usageResult" style="width: 180px">
            <el-option
              v-for="item in SEAL_USAGE_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="见证人">
          <GadRefInput v-model="useForm.witnessedBy" kind="user" :company-id="companyKey" clearable placeholder="请选择见证人" style="width: 220px" />
        </el-form-item>
        <el-form-item label="用印地点">
          <GadRefInput v-model="useForm.usageLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择用印地点" style="width: 220px" />
        </el-form-item>
        <el-form-item label="文件附件ID">
          <el-input
            v-model="useForm.documentFileRelationId"
            maxlength="19"
            placeholder="选填，文件关系ID"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="用印备注">
          <el-input
            v-model="useForm.usageRemark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="useVisible = false">取 消</el-button>
        <el-button type="primary" :loading="useSubmitting" @click="submitUse">
          确认登记
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.sa-page__alert {
  margin-bottom: 12px;
}

.sa-page__filter {
  margin-bottom: 12px;
}

.sa-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.sa-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.sa-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sa-page__title {
  font-size: 15px;
  font-weight: 600;
}

.sa-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.sa-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.sa-form {
  padding: 0 12px;
}

.sa-form__alert {
  margin-bottom: 12px;
}

.sa-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.sa-detail__section {
  margin-top: 16px;
}

.sa-detail__section-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.sa-dialog__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
