<script setup name="GadVehicleMeter" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  confirmVehicleMeter,
  createVehicleMeter,
  getVehicleMeter,
  listVehicleMeters
} from '@/api/gad/vehicle/meter'
import {
  METER_MANUAL_RECORD_TYPE_OPTIONS,
  METER_RECORD_TYPE_OPTIONS,
  METER_SOURCE_TYPE_OPTIONS,
  meterRecordTypeLabel,
  meterRecordTypeTagType,
  meterSourceTypeLabel,
  type MeterRecordType,
  type MeterSourceType,
  type MeterVO
} from '@/types/gad/vehicle/meter'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-08 车辆里程/仪表页（菜单组件 gad/vehicle/meter/index）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（登记）、POST /{id}/confirm（复核）；
 * - 手工登记类型限定为 PERIODIC/MAINTENANCE/IMPORT/CORRECTION（DEPARTURE/RETURN 由行程联动生成）；
 * - 里程与运行小时至少填一项且不能为负；非修正记录不得低于上次读数；修正记录必须填修正原因；
 * - 复核仅可一次，修正记录复核人不得与登记人相同（由后端校验）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:vehicle:meter:list',
  query: 'gad:vehicle:meter:query',
  add: 'gad:vehicle:meter:add',
  confirm: 'gad:vehicle:meter:confirm'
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
const rows = ref<MeterVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  siteId: '',
  vehicleId: '',
  recordType: '',
  sourceType: '',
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
    const result = await listVehicleMeters({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId.trim() || undefined,
      vehicleId: query.vehicleId.trim() || undefined,
      recordType: query.recordType || undefined,
      sourceType: query.sourceType || undefined,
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
  query.recordType = ''
  query.sourceType = ''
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

// ---------------------------------------------------------------- 登记

interface MeterFormModel {
  siteId: string
  vehicleId: string
  tripId: string
  recordType: MeterRecordType
  recordedAt: string
  mileageValue: number | undefined
  operatingHoursValue: number | undefined
  sourceType: MeterSourceType
  sourceReference: string
  correctionReason: string
}

const formVisible = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<MeterFormModel>({
  siteId: '',
  vehicleId: '',
  tripId: '',
  recordType: 'PERIODIC',
  recordedAt: '',
  mileageValue: undefined,
  operatingHoursValue: undefined,
  sourceType: 'MANUAL',
  sourceReference: '',
  correctionReason: ''
})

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

const rules: FormRules = {
  siteId: [{ validator: validateNumericId('站点ID', false), trigger: 'blur' }],
  vehicleId: [{ validator: validateNumericId('车辆ID', false), trigger: 'blur' }],
  tripId: [{ validator: validateNumericId('行程ID', true), trigger: 'blur' }],
  recordType: [{ required: true, message: '请选择记录类型', trigger: 'change' }],
  recordedAt: [{ required: true, message: '请选择记录时间', trigger: 'change' }],
  sourceType: [{ required: true, message: '请选择来源类型', trigger: 'change' }],
  sourceReference: [{ max: 128, message: '来源标识不能超过 128 个字符', trigger: 'blur' }],
  correctionReason: [{ max: 1000, message: '修正原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    tripId: '',
    recordType: 'PERIODIC' as MeterRecordType,
    recordedAt: '',
    mileageValue: undefined,
    operatingHoursValue: undefined,
    sourceType: 'MANUAL' as MeterSourceType,
    sourceReference: '',
    correctionReason: ''
  })
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有登记计量记录的权限')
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
    ElMessage.warning('缺少公司信息，无法登记计量记录')
    return
  }
  const mileage = form.mileageValue
  const hours = form.operatingHoursValue
  const hasMileage = mileage !== undefined && mileage !== null
  const hasHours = hours !== undefined && hours !== null
  if (!hasMileage && !hasHours) {
    ElMessage.warning('里程读数和运行小时读数至少填写一项')
    return
  }
  if (hasMileage && mileage < 0) {
    ElMessage.warning('里程读数不能为负数')
    return
  }
  if (hasHours && hours < 0) {
    ElMessage.warning('运行小时读数不能为负数')
    return
  }
  const correctionReason = form.correctionReason.trim()
  if (form.recordType === 'CORRECTION' && correctionReason === '') {
    ElMessage.warning('修正记录必须填写修正原因')
    return
  }
  submitting.value = true
  try {
    await createVehicleMeter({
      companyId: companyKey.value,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      tripId: form.tripId.trim() || null,
      recordType: form.recordType,
      recordedAt: form.recordedAt,
      mileageValue: hasMileage ? mileage : null,
      operatingHoursValue: hasHours ? hours : null,
      sourceType: form.sourceType,
      sourceReference: form.sourceReference.trim() || null,
      correctionReason: form.recordType === 'CORRECTION' ? correctionReason : null
    })
    ElMessage.success('计量记录已登记')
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
const detail = ref<MeterVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getVehicleMeter(detailId.value, companyKey.value)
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

async function openDetail(row: MeterVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看计量记录详情的权限')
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

// ---------------------------------------------------------------- 复核

const confirmingId = ref('')

async function handleConfirm(row: MeterVO): Promise<void> {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有复核计量记录的权限')
    return
  }
  if (row.confirmedBy) {
    ElMessage.warning('计量记录已确认，不能重复确认')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法复核计量记录')
    return
  }
  const tip =
    row.recordType === 'CORRECTION'
      ? '确认为修正记录？修正记录的复核人不能与登记人相同，复核后不可撤销。'
      : '确认为计量记录？复核后不可重复确认。'
  try {
    await ElMessageBox.confirm(tip, '复核计量记录', {
      type: 'warning',
      confirmButtonText: '确认复核',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  if (confirmingId.value !== '') return
  confirmingId.value = row.id
  try {
    await confirmVehicleMeter(row.id, companyKey.value)
    ElMessage.success('计量记录已复核')
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    confirmingId.value = ''
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detailId.value = ''
  detail.value = null
  confirmingId.value = ''
  query.pageNum = 1
  query.siteId = ''
  query.vehicleId = ''
  query.recordType = ''
  query.sourceType = ''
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
  <div class="veh-meter-page app-container">

    <el-card shadow="never" class="veh-meter-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="站点">
          <GadRefInput v-model="query.siteId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择站点" style="width: 125px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="车辆ID">
          <el-input
            v-model="query.vehicleId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 125px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="记录类型">
          <el-select v-model="query.recordType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in METER_RECORD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源类型">
          <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="item in METER_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="记录单号/来源标识">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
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
        <div class="veh-meter-page__toolbar">
          <span class="veh-meter-page__title">车辆里程/仪表记录</span>
          <div class="veh-meter-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记计量记录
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
        empty-text="暂无计量记录"
      >
        <el-table-column label="记录单号" prop="recordNo" width="160" show-overflow-tooltip />
        <el-table-column label="车辆ID" prop="vehicleId" width="105" show-overflow-tooltip />
        <el-table-column label="站点" prop="siteId" width="105" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.siteId" :company-id="companyKey" /></template></el-table-column>
        <el-table-column label="记录类型" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="meterRecordTypeTagType(row.recordType)" size="small">
              {{ meterRecordTypeLabel(row.recordType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="记录时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.recordedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="里程读数" width="110" align="right">
          <template #default="{ row }">
            {{ row.mileageValue ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="里程增量" width="100" align="right">
          <template #default="{ row }">
            {{ row.mileageDelta ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="运行小时" width="110" align="right">
          <template #default="{ row }">
            {{ row.operatingHoursValue ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="小时增量" width="100" align="right">
          <template #default="{ row }">
            {{ row.operatingHoursDelta ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="来源" width="100" align="center">
          <template #default="{ row }">
            {{ meterSourceTypeLabel(row.sourceType) }}
          </template>
        </el-table-column>
        <el-table-column label="复核人" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="复核时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.confirmedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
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
              v-if="hasPermission(PERM.confirm) && !row.confirmedBy"
              link
              type="success"
              size="small"
              :loading="confirmingId === row.id"
              @click="handleConfirm(row)"
            >
              复核
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="veh-meter-page__pagination">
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
      title="登记计量记录"
      width="760px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="veh-meter-page__form-alert"
        title="手工登记仅支持周期抄表/维保抄表/导入/修正；里程与运行小时至少填一项；非修正记录不得低于上次读数；修正记录必须填修正原因。"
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
            <el-form-item label="记录类型" prop="recordType">
              <el-select v-model="form.recordType" style="width: 100%">
                <el-option
                  v-for="item in METER_MANUAL_RECORD_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="记录时间" prop="recordedAt">
              <el-date-picker
                v-model="form.recordedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="选择记录时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="里程读数">
              <el-input-number
                v-model="form.mileageValue"
                :min="0"
                :precision="2"
                :step="1"
                controls-position="right"
                placeholder="选填，与运行小时至少填一项"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="运行小时读数">
              <el-input-number
                v-model="form.operatingHoursValue"
                :min="0"
                :precision="2"
                :step="0.5"
                controls-position="right"
                placeholder="选填，与里程至少填一项"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源类型" prop="sourceType">
              <el-select v-model="form.sourceType" style="width: 100%">
                <el-option
                  v-for="item in METER_SOURCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="行程ID" prop="tripId">
              <el-input v-model="form.tripId" maxlength="19" placeholder="选填，行程ID" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="来源标识" prop="sourceReference">
              <el-input v-model="form.sourceReference" maxlength="128" placeholder="选填，如设备号/导入批次号" />
            </el-form-item>
          </el-col>
          <el-col v-if="form.recordType === 'CORRECTION'" :span="24">
            <el-form-item label="修正原因" required>
              <el-input
                v-model="form.correctionReason"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                placeholder="修正记录必须填写修正原因"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="veh-meter-page__dialog-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="计量记录详情"
      size="740px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="veh-meter-page__detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录ID">{{ detail.id || '—' }}</el-descriptions-item>
            <el-descriptions-item label="记录单号">
              {{ detail.recordNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="站点"><GadRefLabel kind="location" :value="detail.siteId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="车辆ID">{{ detail.vehicleId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="行程ID">{{ detail.tripId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="记录类型">
              <el-tag :type="meterRecordTypeTagType(detail.recordType)" size="small">
                {{ meterRecordTypeLabel(detail.recordType) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="记录时间">
              {{ formatDateTime(detail.recordedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="里程读数">
              {{ detail.mileageValue ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="里程增量">
              {{ detail.mileageDelta ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="运行小时读数">
              {{ detail.operatingHoursValue ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="运行小时增量">
              {{ detail.operatingHoursDelta ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="来源类型">
              {{ meterSourceTypeLabel(detail.sourceType) }}
            </el-descriptions-item>
            <el-descriptions-item label="来源标识">
              {{ detail.sourceReference || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="登记人">
              <GadRefLabel kind="person" :value="detail.recordedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="复核人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="复核时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="修正原因" :span="2">
              {{ detail.correctionReason || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无计量记录详情" />
      </div>
      <template #footer>
        <div class="veh-meter-page__dialog-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.veh-meter-page__alert {
  margin-bottom: 12px;
}

.veh-meter-page__filter {
  margin-bottom: 12px;
}

.veh-meter-page__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.veh-meter-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.veh-meter-page__title {
  font-size: 15px;
  font-weight: 600;
}

.veh-meter-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.veh-meter-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.veh-meter-page__form-alert {
  margin-bottom: 12px;
}

.veh-meter-page__detail {
  min-height: 180px;
}

.veh-meter-page__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
