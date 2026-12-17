<script setup name="GadVehicleInsurance" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelVehicleInsurance,
  createVehicleInsurance,
  getVehicleInsurance,
  listVehicleInsurances,
  updateVehicleInsurance
} from '@/api/gad/vehicle/insurance'
import {
  INSURANCE_STATUS_OPTIONS,
  INSURANCE_TYPE_OPTIONS,
  insuranceStatusLabel,
  insuranceStatusTagType,
  insuranceTypeLabel,
  type VehicleInsuranceStatus,
  type VehicleInsuranceType,
  type VehicleInsuranceVO
} from '@/types/gad/vehicle/insurance'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆保险页（菜单组件 gad/vehicle/insurance/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、PUT /{id}（编辑）、POST /{id}/cancel（作废）；
 * - 仅 ACTIVE 状态可编辑或取消；编辑不允许更换车辆；
 * - 新建保单初始状态为 ACTIVE，保单号公司内唯一。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:insurance:list',
  query: 'gad:vehicle:insurance:query',
  add: 'gad:vehicle:insurance:add',
  edit: 'gad:vehicle:insurance:edit',
  cancel: 'gad:vehicle:insurance:cancel'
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
const rows = ref<VehicleInsuranceVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  vehicleId: '',
  insuranceType: '',
  insuranceStatus: '',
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
  if (query.vehicleId.trim() !== '' && !/^\d+$/.test(query.vehicleId.trim())) {
    ElMessage.warning('车辆ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVehicleInsurances({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      vehicleId: query.vehicleId.trim() || undefined,
      insuranceType: query.insuranceType || undefined,
      insuranceStatus: query.insuranceStatus || undefined,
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
  query.vehicleId = ''
  query.insuranceType = ''
  query.insuranceStatus = ''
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

interface InsuranceFormModel {
  vehicleId: string
  insuranceType: VehicleInsuranceType
  insuranceCompany: string
  policyNo: string
  insuredAmount: number | undefined
  premiumAmount: number | undefined
  currencyCode: string
  effectiveFrom: string
  effectiveTo: string
  fileRelationId: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref('')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<InsuranceFormModel>({
  vehicleId: '',
  insuranceType: 'COMPULSORY',
  insuranceCompany: '',
  policyNo: '',
  insuredAmount: undefined,
  premiumAmount: undefined,
  currencyCode: '',
  effectiveFrom: '',
  effectiveTo: '',
  fileRelationId: '',
  remark: ''
})

function validateVehicleId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入车辆ID'))
    return
  }
  if (!/^\d+$/.test(text) || Number(text) <= 0) {
    callback(new Error('车辆ID必须为正整数'))
    return
  }
  callback()
}

function validateEffectiveTo(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请选择保险生效截止日期'))
    return
  }
  if (form.effectiveFrom && text < form.effectiveFrom) {
    callback(new Error('保险截止日期不能早于生效日期'))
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

const rules: FormRules = {
  vehicleId: [{ validator: validateVehicleId, trigger: 'blur' }],
  insuranceType: [{ required: true, message: '请选择险种', trigger: 'change' }],
  insuranceCompany: [
    { required: true, message: '请输入保险公司', trigger: 'blur' },
    { max: 128, message: '保险公司不能超过 128 个字符', trigger: 'blur' }
  ],
  policyNo: [
    { required: true, message: '请输入保单号', trigger: 'blur' },
    { max: 128, message: '保单号不能超过 128 个字符', trigger: 'blur' }
  ],
  currencyCode: [{ max: 8, message: '币种代码不能超过 8 个字符', trigger: 'blur' }],
  effectiveFrom: [{ required: true, message: '请选择生效日期', trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }],
  fileRelationId: [{ validator: validateFileRelationId, trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    vehicleId: '',
    insuranceType: 'COMPULSORY' as VehicleInsuranceType,
    insuranceCompany: '',
    policyNo: '',
    insuredAmount: undefined,
    premiumAmount: undefined,
    currencyCode: '',
    effectiveFrom: '',
    effectiveTo: '',
    fileRelationId: '',
    remark: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆保险的权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: VehicleInsuranceVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑车辆保险的权限')
    return
  }
  if (row.insuranceStatus !== 'ACTIVE') {
    ElMessage.warning('仅生效中的保单可编辑')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  Object.assign(form, {
    vehicleId: row.vehicleId ? String(row.vehicleId) : '',
    insuranceType: (row.insuranceType || 'COMPULSORY') as VehicleInsuranceType,
    insuranceCompany: row.insuranceCompany ?? '',
    policyNo: row.policyNo ?? '',
    insuredAmount:
      row.insuredAmount === null || row.insuredAmount === undefined
        ? undefined
        : Number(row.insuredAmount),
    premiumAmount:
      row.premiumAmount === null || row.premiumAmount === undefined
        ? undefined
        : Number(row.premiumAmount),
    currencyCode: row.currencyCode ?? '',
    effectiveFrom: row.effectiveFrom ?? '',
    effectiveTo: row.effectiveTo ?? '',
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
    ElMessage.warning('缺少公司上下文，无法保存车辆保险')
    return
  }
  if (form.insuredAmount !== undefined && form.insuredAmount !== null && form.insuredAmount < 0) {
    ElMessage.warning('保额不能为负数')
    return
  }
  if (form.premiumAmount !== undefined && form.premiumAmount !== null && form.premiumAmount < 0) {
    ElMessage.warning('保费不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      vehicleId: form.vehicleId.trim(),
      insuranceType: form.insuranceType,
      insuranceCompany: form.insuranceCompany.trim(),
      policyNo: form.policyNo.trim(),
      insuredAmount: form.insuredAmount ?? null,
      premiumAmount: form.premiumAmount ?? null,
      currencyCode: form.currencyCode.trim() || null,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (formMode.value === 'edit') {
      await updateVehicleInsurance(currentId.value, payload)
      ElMessage.success('车辆保险已更新')
    } else {
      await createVehicleInsurance(payload)
      ElMessage.success('车辆保险已创建')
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
const detail = ref<VehicleInsuranceVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleInsurance(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleInsuranceVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆保险详情的权限')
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

// ---------------------------------------------------------------- 取消

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionRow = ref<VehicleInsuranceVO | null>(null)
const actionForm = reactive({
  reason: '',
  comment: '',
  remark: ''
})

function openCancel(row: VehicleInsuranceVO): void {
  if (!hasPermission(PERM.cancel)) {
    ElMessage.warning('当前用户没有取消车辆保险的权限')
    return
  }
  if (row.insuranceStatus !== 'ACTIVE') {
    ElMessage.warning('仅生效中的保单可取消')
    return
  }
  actionRow.value = row
  actionForm.reason = ''
  actionForm.comment = ''
  actionForm.remark = ''
  actionVisible.value = true
}

async function submitCancel(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法取消车辆保险')
    return
  }
  if (
    actionForm.reason.trim().length > 1000
    || actionForm.comment.trim().length > 1000
    || actionForm.remark.trim().length > 1000
  ) {
    ElMessage.warning('取消原因/备注不能超过 1000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    await cancelVehicleInsurance(row.id, {
      companyId: companyKey.value,
      reason: actionForm.reason.trim() || null,
      comment: actionForm.comment.trim() || null,
      remark: actionForm.remark.trim() || null
    })
    ElMessage.success('车辆保险已取消')
    actionVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  actionRow.value = null
  query.pageNum = 1
  query.vehicleId = ''
  query.insuranceType = ''
  query.insuranceStatus = ''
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
  <div class="veh-insurance-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="veh-insurance-page__alert"
      title="缺少公司上下文，无法查询车辆保险。请先选择或传入公司。"
    />

    <el-card shadow="never" class="veh-insurance-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="险种">
          <el-select v-model="query.insuranceType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in INSURANCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="保单状态">
          <el-select v-model="query.insuranceStatus" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in INSURANCE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="保单号/保险公司">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 190px"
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
        <div class="veh-insurance-page__toolbar">
          <span class="veh-insurance-page__title">车辆保险</span>
          <div class="veh-insurance-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增保单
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
        empty-text="暂无车辆保险"
      >
        <el-table-column label="保单ID" prop="id" width="120" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="110" show-overflow-tooltip />
        <el-table-column label="险种" width="120" align="center">
          <template #default="{ row }">
            {{ insuranceTypeLabel(row.insuranceType) }}
          </template>
        </el-table-column>
        <el-table-column label="保险公司" prop="insuranceCompany" min-width="150" show-overflow-tooltip />
        <el-table-column label="保单号" prop="policyNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="保额" width="120" align="right">
          <template #default="{ row }">
            {{ row.insuredAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="保费" width="120" align="right">
          <template #default="{ row }">
            {{ row.premiumAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生效日期" width="110">
          <template #default="{ row }">
            {{ row.effectiveFrom || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="截止日期" width="110">
          <template #default="{ row }">
            {{ row.effectiveTo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="insuranceStatusTagType(row.insuranceStatus)" size="small">
              {{ insuranceStatusLabel(row.insuranceStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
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
              v-if="hasPermission(PERM.edit) && row.insuranceStatus === 'ACTIVE'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && row.insuranceStatus === 'ACTIVE'"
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

      <div class="veh-insurance-page__pagination">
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
      :title="formMode === 'edit' ? '编辑车辆保险' : '新增车辆保险'"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-insurance-page__form-alert"
        title="新建保单初始状态为生效中，保单号在公司内唯一；仅生效中的保单可编辑或取消，编辑时不允许更换车辆。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="车辆ID" prop="vehicleId">
              <el-input
                v-model="form.vehicleId"
                :disabled="formMode === 'edit'"
                maxlength="19"
                placeholder="数字车辆ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="险种" prop="insuranceType">
              <el-select v-model="form.insuranceType" style="width: 100%">
                <el-option
                  v-for="item in INSURANCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保险公司" prop="insuranceCompany">
              <el-input v-model="form.insuranceCompany" maxlength="128" placeholder="保险公司名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保单号" prop="policyNo">
              <el-input v-model="form.policyNo" maxlength="128" placeholder="公司内唯一" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保额">
              <el-input-number
                v-model="form.insuredAmount"
                :min="0"
                :precision="2"
                :step="1000"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保费">
              <el-input-number
                v-model="form.premiumAmount"
                :min="0"
                :precision="2"
                :step="100"
                controls-position="right"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveFrom">
              <el-date-picker
                v-model="form.effectiveFrom"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选择日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="截止日期" prop="effectiveTo">
              <el-date-picker
                v-model="form.effectiveTo"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="不早于生效日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种代码" prop="currencyCode">
              <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" />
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
        <div class="veh-insurance-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="车辆保险详情"
      size="740px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-insurance-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="保单ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="险种">
              {{ insuranceTypeLabel(detail.insuranceType) }}
            </el-descriptions-item>
            <el-descriptions-item label="保险公司">
              {{ detail.insuranceCompany || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="保单号">{{ detail.policyNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="保额">
              {{ detail.insuredAmount ?? '—' }} {{ detail.currencyCode || '' }}
            </el-descriptions-item>
            <el-descriptions-item label="保费">
              {{ detail.premiumAmount ?? '—' }} {{ detail.currencyCode || '' }}
            </el-descriptions-item>
            <el-descriptions-item label="生效日期">
              {{ detail.effectiveFrom || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="截止日期">
              {{ detail.effectiveTo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="保单状态">
              <el-tag :type="insuranceStatusTagType(detail.insuranceStatus)" size="small">
                {{ insuranceStatusLabel(detail.insuranceStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="附件关联ID">
              {{ detail.fileRelationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人ID">
              {{ detail.createdBy || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间" :span="2">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无保单详情" />
      </div>
      <template #footer>
        <div class="veh-insurance-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      title="取消保单"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="veh-insurance-page__form-alert"
        title="仅生效中的保单可取消，取消后状态变为已取消。"
      />
      <el-form label-width="100px">
        <el-form-item label="取消原因">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="补充说明">
          <el-input
            v-model="actionForm.comment"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="actionForm.remark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="veh-insurance-page__dialog-footer">
          <el-button @click="actionVisible = false">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitCancel">
            确认取消
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-insurance-page__alert {
  margin-bottom: 12px;
}

.veh-insurance-page__filter {
  margin-bottom: 12px;
}

.veh-insurance-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-insurance-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-insurance-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-insurance-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-insurance-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-insurance-page__form-alert {
  margin-bottom: 12px;
}

.veh-insurance-page__detail {
  min-height: 180px;
}

.veh-insurance-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
