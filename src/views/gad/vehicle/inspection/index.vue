<script setup name="GadVehicleInspection" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createVehicleInspection,
  getVehicleInspection,
  listVehicleInspections,
  rectifyVehicleInspection
} from '@/api/gad/vehicle/inspection'
import {
  INSPECTION_RESULT_OPTIONS,
  INSPECTION_TYPE_OPTIONS,
  RECTIFICATION_STATUS_OPTIONS,
  inspectionResultLabel,
  inspectionResultTagType,
  inspectionTypeLabel,
  rectificationStatusLabel,
  rectificationStatusTagType,
  type VehicleInspectionResult,
  type VehicleInspectionType,
  type VehicleInspectionVO,
  type VehicleRectificationStatus
} from '@/types/gad/vehicle/inspection'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆年检/检验页（菜单组件 gad/vehicle/inspection/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（新增）、POST /{id}/rectify（整改完成）；
 * - 后端无编辑/删除/取消端点；
 * - 整改状态归一规则：FAIL 必填缺陷描述且 PENDING；PASS 固定 NOT_REQUIRED；
 *   CONDITIONAL 仅允许 NOT_REQUIRED / PENDING；仅 PENDING 可执行整改完成。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:inspection:list',
  query: 'gad:vehicle:inspection:query',
  add: 'gad:vehicle:inspection:add',
  rectify: 'gad:vehicle:inspection:rectify'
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
const rows = ref<VehicleInspectionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  inspectionType: '',
  inspectionResult: '',
  rectificationStatus: '',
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
  if (query.siteId.trim() !== '' && !/^\d+$/.test(query.siteId.trim())) {
    ElMessage.warning('站点ID必须为数字')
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
    const result = await listVehicleInspections({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      inspectionType: query.inspectionType || undefined,
      inspectionResult: query.inspectionResult || undefined,
      rectificationStatus: query.rectificationStatus || undefined,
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
  query.siteId = ''
  query.vehicleId = ''
  query.inspectionType = ''
  query.inspectionResult = ''
  query.rectificationStatus = ''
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

// ---------------------------------------------------------------- 新增

interface InspectionFormModel {
  siteId: string
  vehicleId: string
  inspectionType: VehicleInspectionType
  inspectionDate: string
  nextInspectionDate: string
  inspectionOrg: string
  inspectionResult: VehicleInspectionResult
  inspectionFee: number | undefined
  currencyCode: string
  defectDescription: string
  rectificationStatus: VehicleRectificationStatus
  fileRelationId: string
}

const formVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<InspectionFormModel>({
  siteId: '',
  vehicleId: '',
  inspectionType: 'ANNUAL',
  inspectionDate: '',
  nextInspectionDate: '',
  inspectionOrg: '',
  inspectionResult: 'PASS',
  inspectionFee: undefined,
  currencyCode: '',
  defectDescription: '',
  rectificationStatus: 'NOT_REQUIRED',
  fileRelationId: ''
})

const rectificationOptions = computed<Array<{ value: VehicleRectificationStatus; label: string }>>(() => {
  if (form.inspectionResult === 'FAIL') {
    return RECTIFICATION_STATUS_OPTIONS.filter(
      (item: { value: VehicleRectificationStatus; label: string }) => item.value === 'PENDING'
    )
  }
  if (form.inspectionResult === 'PASS') {
    return RECTIFICATION_STATUS_OPTIONS.filter(
      (item: { value: VehicleRectificationStatus; label: string }) => item.value === 'NOT_REQUIRED'
    )
  }
  return RECTIFICATION_STATUS_OPTIONS.filter(
    (item: { value: VehicleRectificationStatus; label: string }) =>
      item.value === 'NOT_REQUIRED' || item.value === 'PENDING'
  )
})

watch(
  () => form.inspectionResult,
  (value: VehicleInspectionResult) => {
    if (value === 'FAIL') {
      form.rectificationStatus = 'PENDING'
    } else if (value === 'PASS') {
      form.rectificationStatus = 'NOT_REQUIRED'
    } else if (form.rectificationStatus !== 'NOT_REQUIRED' && form.rectificationStatus !== 'PENDING') {
      form.rectificationStatus = 'NOT_REQUIRED'
    }
  }
)

function validateNumericId(
  label: string,
  optional: boolean
): (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule, value, callback) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (optional) {
        callback()
      } else {
        callback(new Error(`请输入${label}`))
      }
      return
    }
    if (!/^\d+$/.test(text) || Number(text) <= 0) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validateNextDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (form.inspectionDate && text <= form.inspectionDate) {
    callback(new Error('下次检验日期必须晚于本次检验日期'))
    return
  }
  callback()
}

function validateDefectDescription(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (form.inspectionResult === 'FAIL' && text === '') {
    callback(new Error('检验结果为不合格时必须填写缺陷描述'))
    return
  }
  if (text.length > 2000) {
    callback(new Error('缺陷描述不能超过 2000 个字符'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  inspectionType: [{ required: true, message: '请选择检验类型', trigger: 'change' }],
  inspectionDate: [{ required: true, message: '请选择检验日期', trigger: 'change' }],
  nextInspectionDate: [{ validator: validateNextDate, trigger: 'change' }],
  inspectionOrg: [{ max: 128, message: '检验机构不能超过 128 个字符', trigger: 'blur' }],
  inspectionResult: [{ required: true, message: '请选择检验结果', trigger: 'change' }],
  defectDescription: [{ validator: validateDefectDescription, trigger: 'blur' }],
  currencyCode: [{ max: 8, message: '币种代码不能超过 8 个字符', trigger: 'blur' }],
  fileRelationId: [{ validator: validateNumericId('附件关联ID', true), trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    inspectionType: 'ANNUAL' as VehicleInspectionType,
    inspectionDate: '',
    nextInspectionDate: '',
    inspectionOrg: '',
    inspectionResult: 'PASS' as VehicleInspectionResult,
    inspectionFee: undefined,
    currencyCode: '',
    defectDescription: '',
    rectificationStatus: 'NOT_REQUIRED' as VehicleRectificationStatus,
    fileRelationId: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增车辆年检记录权限')
    return
  }
  resetForm()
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
    ElMessage.warning('缺少公司信息，无法新增车辆年检记录')
    return
  }
  if (form.inspectionFee !== undefined && form.inspectionFee !== null && form.inspectionFee < 0) {
    ElMessage.warning('检验费用不能为负数')
    return
  }
  submitting.value = true
  try {
    let rectificationStatus: VehicleRectificationStatus = form.rectificationStatus
    if (form.inspectionResult === 'FAIL') rectificationStatus = 'PENDING'
    if (form.inspectionResult === 'PASS') rectificationStatus = 'NOT_REQUIRED'
    await createVehicleInspection({
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      inspectionType: form.inspectionType,
      inspectionDate: form.inspectionDate,
      nextInspectionDate: form.nextInspectionDate || null,
      inspectionOrg: form.inspectionOrg.trim() || null,
      inspectionResult: form.inspectionResult,
      inspectionFee: form.inspectionFee ?? null,
      currencyCode: form.currencyCode.trim() || null,
      defectDescription: form.defectDescription.trim() || null,
      rectificationStatus,
      fileRelationId: form.fileRelationId.trim() || null
    })
    ElMessage.success('车辆年检记录已创建')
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
const detail = ref<VehicleInspectionVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleInspection(detailId.value, companyKey.value)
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

async function openDetail(row: VehicleInspectionVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看车辆年检详情的权限')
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

// ---------------------------------------------------------------- 整改完成

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionRow = ref<VehicleInspectionVO | null>(null)
const actionForm = reactive({
  remark: '',
  comment: ''
})

function openRectify(row: VehicleInspectionVO): void {
  if (!hasPermission(PERM.rectify)) {
    ElMessage.warning('当前用户没有完成车辆年检整改的权限')
    return
  }
  actionRow.value = row
  actionForm.remark = ''
  actionForm.comment = ''
  actionVisible.value = true
}

async function submitRectify(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法完成整改')
    return
  }
  if (actionForm.remark.trim().length > 1000) {
    ElMessage.warning('整改说明不能超过 1000 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    await rectifyVehicleInspection(row.id, {
      companyId: companyKey.value,
      remark: actionForm.remark.trim() || null,
      comment: actionForm.comment.trim() || null
    })
    ElMessage.success('整改已完成')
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
  handleQuery()
  if (value === '') {
    rows.value = []
    total.value = 0
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="veh-inspection-page app-container">

    <el-card shadow="never" class="veh-inspection-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 120px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="检验类型">
          <el-select v-model="query.inspectionType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in INSPECTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检验结果">
          <el-select v-model="query.inspectionResult" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in INSPECTION_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="整改状态">
          <el-select
            v-model="query.rectificationStatus"
            clearable
            placeholder="全部"
            style="width: 150px"
          >
            <el-option
              v-for="item in RECTIFICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检验机构">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 170px"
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
        <div class="veh-inspection-page__toolbar">
          <span class="veh-inspection-page__title">车辆年检/检验</span>
          <div class="veh-inspection-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增年检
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
        empty-text="暂无车辆年检记录"
      >
        <el-table-column label="检验记录ID" prop="id" width="130" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="110" show-overflow-tooltip />
        <el-table-column label="站点" prop="siteId" width="110" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="检验类型" width="110" align="center">
          <template #default="{ row }">
            {{ inspectionTypeLabel(row.inspectionType) }}
          </template>
        </el-table-column>
        <el-table-column label="检验日期" width="115">
          <template #default="{ row }">
            {{ row.inspectionDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="下次检验日期" width="125">
          <template #default="{ row }">
            {{ row.nextInspectionDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="检验机构" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.inspectionOrg || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="检验结果" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="inspectionResultTagType(row.inspectionResult)" size="small">
              {{ inspectionResultLabel(row.inspectionResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="整改状态" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="rectificationStatusTagType(row.rectificationStatus)" size="small">
              {{ rectificationStatusLabel(row.rectificationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="检验费用" width="110" align="right">
          <template #default="{ row }">
            {{ row.inspectionFee ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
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
              v-if="hasPermission(PERM.rectify) && row.rectificationStatus === 'PENDING'"
              link
              type="success"
              size="small"
              @click="openRectify(row)"
            >
              整改完成
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-inspection-page__pagination">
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
      title="新增车辆年检记录"
      width="720px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-inspection-page__form-alert"
        title="检验结果为不合格时必填缺陷描述并强制进入待整改；合格固定为无需整改；有条件合格仅可为无需整改或待整改。"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="站点" prop="siteId">
              <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆ID" prop="vehicleId">
              <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检验类型" prop="inspectionType">
              <el-select v-model="form.inspectionType" style="width: 100%">
                <el-option
                  v-for="item in INSPECTION_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检验结果" prop="inspectionResult">
              <el-select v-model="form.inspectionResult" style="width: 100%">
                <el-option
                  v-for="item in INSPECTION_RESULT_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检验日期" prop="inspectionDate">
              <el-date-picker
                v-model="form.inspectionDate"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选择日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="下次检验日期" prop="nextInspectionDate">
              <el-date-picker
                v-model="form.nextInspectionDate"
                type="date"
                value-format="YYYY-MM-DD"
                format="YYYY-MM-DD"
                placeholder="选填，须晚于检验日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检验机构" prop="inspectionOrg">
              <el-input v-model="form.inspectionOrg" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="整改状态" prop="rectificationStatus">
              <el-select v-model="form.rectificationStatus" :disabled="form.inspectionResult !== 'CONDITIONAL'" style="width: 100%">
                <el-option
                  v-for="item in rectificationOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="检验费用">
              <el-input-number
                v-model="form.inspectionFee"
                :min="0"
                :precision="2"
                :step="1"
                controls-position="right"
                placeholder="选填"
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
            <el-form-item label="缺陷描述" prop="defectDescription">
              <el-input
                v-model="form.defectDescription"
                type="textarea"
                :rows="3"
                maxlength="2000"
                show-word-limit
                placeholder="不合格时必填"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-inspection-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="车辆年检记录详情"
      size="720px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-inspection-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="检验类型">
              {{ inspectionTypeLabel(detail.inspectionType) }}
            </el-descriptions-item>
            <el-descriptions-item label="检验结果">
              <el-tag :type="inspectionResultTagType(detail.inspectionResult)" size="small">
                {{ inspectionResultLabel(detail.inspectionResult) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="检验日期">
              {{ detail.inspectionDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="下次检验日期">
              {{ detail.nextInspectionDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="检验机构" :span="2">
              {{ detail.inspectionOrg || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="整改状态">
              <el-tag :type="rectificationStatusTagType(detail.rectificationStatus)" size="small">
                {{ rectificationStatusLabel(detail.rectificationStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="检验费用">
              {{ detail.inspectionFee ?? '—' }} {{ detail.currencyCode || '' }}
            </el-descriptions-item>
            <el-descriptions-item label="附件关联ID">
              {{ detail.fileRelationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="操作人">
              <GadRefLabel kind="person" :value="detail.operatorId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="缺陷描述" :span="2">
              {{ detail.defectDescription || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无年检记录详情" />
      </div>
      <template #footer>
        <div class="veh-inspection-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      v-model="actionVisible"
      title="完成整改"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-inspection-page__form-alert"
        title="仅待整改记录可完成整改，提交后整改状态变为已完成整改。"
      />
      <el-form label-width="100px">
        <el-form-item label="整改说明">
          <el-input
            v-model="actionForm.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，整改说明"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="actionForm.comment"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，补充备注"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="veh-inspection-page__dialog-footer">
          <el-button @click="actionVisible = false">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitRectify">
            确认整改完成
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.veh-inspection-page__alert {
  margin-bottom: 12px;
}

.veh-inspection-page__filter {
  margin-bottom: 12px;
}

.veh-inspection-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-inspection-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-inspection-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-inspection-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-inspection-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-inspection-page__form-alert {
  margin-bottom: 12px;
}

.veh-inspection-page__detail {
  min-height: 180px;
}

.veh-inspection-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
