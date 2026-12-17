<script setup name="GadVehicleQualification" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  changeQualificationStatus,
  createQualification,
  getQualification,
  listQualifications,
  updateQualification,
  verifyQualification
} from '@/api/gad/vehicle/qualification'
import {
  QUALIFICATION_STATUS_OPTIONS,
  QUALIFICATION_TYPE_OPTIONS,
  qualificationNextStatusOptions,
  qualificationStatusLabel,
  qualificationStatusTagType,
  qualificationTypeLabel,
  type QualificationStatus,
  type QualificationType,
  type QualificationVO
} from '@/types/gad/vehicle/qualification'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 驾驶员资格证照页（菜单组件 gad/vehicle/qualification/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、
 *   POST /{id}/status（状态变更）、POST /{id}/verify（核验）；
 * - 状态机：VALID→EXPIRED/REVOKED/SUSPENDED，EXPIRED|SUSPENDED→VALID/REVOKED，REVOKED 终态；
 * - 已吊销不可编辑、不可核验；核验成功后不可重复核验；编辑不允许更换驾驶员。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:qualification:list',
  query: 'gad:vehicle:qualification:query',
  add: 'gad:vehicle:qualification:add',
  edit: 'gad:vehicle:qualification:edit',
  status: 'gad:vehicle:qualification:status',
  verify: 'gad:vehicle:qualification:verify'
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
const rows = ref<QualificationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  driverId: '',
  qualificationType: '',
  qualificationStatus: '',
  keyword: ''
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
  if (query.driverId.trim() !== '' && !/^\d+$/.test(query.driverId.trim())) {
    ElMessage.warning('驾驶员ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listQualifications({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      driverId: query.driverId.trim() || undefined,
      qualificationType: query.qualificationType || undefined,
      qualificationStatus: query.qualificationStatus || undefined,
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
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.driverId = ''
  query.qualificationType = ''
  query.qualificationStatus = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface QualificationFormModel {
  driverId: string
  qualificationType: QualificationType
  qualificationNo: string
  qualificationLevel: string
  issuingAuthority: string
  issueDate: string
  expiryDate: string
  fileRelationId: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<QualificationFormModel>({
  driverId: '',
  qualificationType: 'DRIVING_LICENSE',
  qualificationNo: '',
  qualificationLevel: '',
  issuingAuthority: '',
  issueDate: '',
  expiryDate: '',
  fileRelationId: '',
  remark: ''
})

function validateDriverId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入驾驶员ID'))
    return
  }
  if (!/^\d+$/.test(text) || Number(text) <= 0) {
    callback(new Error('驾驶员ID必须为正整数'))
    return
  }
  callback()
}

function validateFileRelationId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^\d+$/.test(text) || Number(text) <= 0) {
    callback(new Error('附件关联ID必须为正整数'))
    return
  }
  callback()
}

function validateExpiryDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (form.issueDate && form.issueDate > text) {
    callback(new Error('有效期截止日期不能早于发证日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  driverId: [{ validator: validateDriverId, trigger: 'blur' }],
  qualificationType: [{ required: true, message: '请选择资格类型', trigger: 'change' }],
  qualificationNo: [
    { required: true, message: '请输入证照编号', trigger: 'blur' },
    { max: 128, message: '证照编号不能超过 128 个字符', trigger: 'blur' }
  ],
  qualificationLevel: [{ max: 64, message: '资格等级不能超过 64 个字符', trigger: 'blur' }],
  issuingAuthority: [{ max: 128, message: '发证机关不能超过 128 个字符', trigger: 'blur' }],
  expiryDate: [{ validator: validateExpiryDate, trigger: 'change' }],
  fileRelationId: [{ validator: validateFileRelationId, trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    driverId: '',
    qualificationType: 'DRIVING_LICENSE' as QualificationType,
    qualificationNo: '',
    qualificationLevel: '',
    issuingAuthority: '',
    issueDate: '',
    expiryDate: '',
    fileRelationId: '',
    remark: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增资格证照的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: QualificationVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑资格证照的权限')
    return
  }
  if (row.qualificationStatus === 'REVOKED') {
    ElMessage.warning('已吊销的资格证照不可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    driverId: row.driverId ? String(row.driverId) : '',
    qualificationType: (row.qualificationType || 'DRIVING_LICENSE') as QualificationType,
    qualificationNo: row.qualificationNo ?? '',
    qualificationLevel: row.qualificationLevel ?? '',
    issuingAuthority: row.issuingAuthority ?? '',
    issueDate: row.issueDate ?? '',
    expiryDate: row.expiryDate ?? '',
    fileRelationId: row.fileRelationId ? String(row.fileRelationId) : '',
    remark: row.remark ?? ''
  })
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function submitForm(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存资格证照')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      driverId: form.driverId.trim(),
      qualificationType: form.qualificationType,
      qualificationNo: form.qualificationNo.trim(),
      qualificationLevel: form.qualificationLevel.trim() || null,
      issuingAuthority: form.issuingAuthority.trim() || null,
      issueDate: form.issueDate || null,
      expiryDate: form.expiryDate || null,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      await updateQualification(currentId.value, payload)
      ElMessage.success('资格证照已更新')
    } else {
      await createQualification(payload)
      ElMessage.success('资格证照已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<QualificationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getQualification(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: QualificationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看资格证照详情的权限')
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
    detailId.value = ''
    detail.value = null
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<QualificationVO | null>(null)
const statusForm = reactive({
  targetStatus: '' as QualificationStatus | '',
  reason: '',
  comment: ''
})

const statusOptions = computed<Array<{ value: QualificationStatus; label: string }>>(() =>
  qualificationNextStatusOptions(statusRow.value?.qualificationStatus)
)

function openStatus(row: QualificationVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更资格证照状态的权限')
    return
  }
  if (qualificationNextStatusOptions(row.qualificationStatus).length === 0) {
    ElMessage.warning('当前状态不可变更')
    return
  }
  statusRow.value = row
  statusForm.targetStatus = ''
  statusForm.reason = ''
  statusForm.comment = ''
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (!row) return
  if (statusForm.targetStatus === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法变更资格证照状态')
    return
  }
  if (statusForm.reason.trim().length > 1000 || statusForm.comment.trim().length > 1000) {
    ElMessage.warning('状态变更原因/补充说明不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeQualificationStatus(row.id, {
      companyId: companyKey.value,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null,
      comment: statusForm.comment.trim() || null
    })
    ElMessage.success('资格证照状态已变更')
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 核验

const verifyingId = ref('')

async function handleVerify(row: QualificationVO): Promise<void> {
  if (!hasPermission(PERM.verify)) {
    ElMessage.warning('当前用户没有核验资格证照的权限')
    return
  }
  if (row.qualificationStatus === 'REVOKED') {
    ElMessage.warning('已吊销的资格证照不能核验')
    return
  }
  if (row.verifiedBy) {
    ElMessage.warning('证照已核验，不能重复核验')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法核验证照')
    return
  }
  try {
    await ElMessageBox.confirm('确认核验该资格证照？核验后不可重复核验。', '核验证照', {
      type: 'warning',
      confirmButtonText: '确认核验',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (verifyingId.value !== '') return
  verifyingId.value = row.id
  try {
    await verifyQualification(row.id, companyKey.value)
    ElMessage.success('资格证照已核验')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    verifyingId.value = ''
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  statusRow.value = null
  verifyingId.value = ''
  query.pageNum = 1
  query.driverId = ''
  query.qualificationType = ''
  query.qualificationStatus = ''
  query.keyword = ''
  rows.value = []
  total.value = 0
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-qual-page app-container">

    <el-card shadow="never" class="veh-qual-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="驾驶员">
          <GadRefInput v-model="query.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择驾驶员" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="资格类型">
          <el-select v-model="query.qualificationType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in QUALIFICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证照状态">
          <el-select v-model="query.qualificationStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in QUALIFICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证照编号/等级/发证机关">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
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
        <div class="veh-qual-page__toolbar">
          <span class="veh-qual-page__title">驾驶员资格证照</span>
          <div class="veh-qual-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增证照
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
        empty-text="暂无驾驶员资格证照"
      >
        <el-table-column label="证照ID" prop="id" width="120" show-overflow-tooltip />
        <el-table-column label="驾驶员" prop="driverId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="driver" :value="row.driverId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="资格类型" width="110" align="center">
          <template #default="{ row }">
            {{ qualificationTypeLabel(row.qualificationType) }}
          </template>
        </el-table-column>
        <el-table-column label="证照编号" prop="qualificationNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="等级" prop="qualificationLevel" width="110" show-overflow-tooltip />
        <el-table-column label="发证机关" prop="issuingAuthority" min-width="150" show-overflow-tooltip />
        <el-table-column label="发证日期" width="110">
          <template #default="{ row }">
            {{ row.issueDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="有效期至" width="110">
          <template #default="{ row }">
            {{ row.expiryDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="qualificationStatusTagType(row.qualificationStatus)" size="small">
              {{ qualificationStatusLabel(row.qualificationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="核验人" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.verifiedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="核验时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.verifiedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.qualificationStatus !== 'REVOKED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && row.qualificationStatus !== 'REVOKED'"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.verify)
                  && row.qualificationStatus !== 'REVOKED'
                  && !row.verifiedBy
              "
              link
              type="success"
              size="small"
              :loading="verifyingId === row.id"
              @click="handleVerify(row)"
            >
              核验
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-qual-page__pagination">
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

    <el-dialog
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑资格证照' : '新增资格证照'"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-qual-page__form-alert"
        title="证照编号按资格类型唯一；新建初始状态为有效；编辑不允许更换驾驶员；已吊销证照不可编辑。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="驾驶员" prop="driverId">
              <GadRefInput v-model="form.driverId" kind="driver" :company-id="companyKey" clearable placeholder="请选择驾驶员" :disabled="formMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资格类型" prop="qualificationType">
              <el-select v-model="form.qualificationType" style="width: 100%">
                <el-option
                  v-for="item in QUALIFICATION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证照编号" prop="qualificationNo">
              <el-input v-model="form.qualificationNo" maxlength="128" placeholder="资格证照编号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资格等级" prop="qualificationLevel">
              <el-input v-model="form.qualificationLevel" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="发证机关" prop="issuingAuthority">
              <el-input v-model="form.issuingAuthority" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发证日期">
              <el-date-picker
                v-model="form.issueDate"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="有效期至" prop="expiryDate">
              <el-date-picker
                v-model="form.expiryDate"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选填，不早于发证日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="附件关联ID" prop="fileRelationId">
              <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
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
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-qual-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="驾驶员资格证照详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-qual-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="证照ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="驾驶员"><GadRefLabel kind="driver" :value="detail.driverId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="资格类型">
              {{ qualificationTypeLabel(detail.qualificationType) }}
            </el-descriptions-item>
            <el-descriptions-item label="证照编号">
              {{ detail.qualificationNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="资格等级">
              {{ detail.qualificationLevel || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="发证机关" :span="2">
              {{ detail.issuingAuthority || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="发证日期">
              {{ detail.issueDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="有效期至">
              {{ detail.expiryDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="证照状态">
              <el-tag :type="qualificationStatusTagType(detail.qualificationStatus)" size="small">
                {{ qualificationStatusLabel(detail.qualificationStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="附件关联ID">
              {{ detail.fileRelationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="核验人">
              <GadRefLabel kind="person" :value="detail.verifiedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="核验时间">
              {{ formatDateTime(detail.verifiedAt) }}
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
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无证照详情" />
      </div>
      <template #footer>
        <div class="veh-qual-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="资格证照状态变更"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-qual-page__form-alert"
        :title="`当前状态：${qualificationStatusLabel(statusRow?.qualificationStatus)}；已吊销为终态，不可再变更。`"
      />
      <el-form label-width="100px">
        <el-form-item label="当前状态">
          <el-input :model-value="qualificationStatusLabel(statusRow?.qualificationStatus)" disabled />
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusForm.targetStatus" placeholder="请选择目标状态" style="width: 100%">
            <el-option
              v-for="item in statusOptions"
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
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="补充说明">
          <el-input
            v-model="statusForm.comment"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="veh-qual-page__dialog-footer">
          <el-button @click="statusVisible = false">取 消</el-button>
          <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
            确认变更
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-qual-page__alert {
  margin-bottom: 12px;
}

.veh-qual-page__filter {
  margin-bottom: 12px;
}

.veh-qual-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-qual-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-qual-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-qual-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-qual-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-qual-page__form-alert {
  margin-bottom: 12px;
}

.veh-qual-page__detail {
  min-height: 180px;
}

.veh-qual-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
