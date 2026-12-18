<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createEnergy, getEnergy, updateEnergy } from '@/api/gad/vehicle/energy'
import {
  ENERGY_CREATABLE_STATUS_OPTIONS,
  ENERGY_RECORD_STATUS_OPTIONS,
  ENERGY_SOURCE_TYPE_OPTIONS,
  ENERGY_TYPE_OPTIONS,
  type EnergyRecordStatus,
  type EnergySourceType,
  type EnergyType
} from '@/types/gad/vehicle/energy'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  recordId?: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑能源补给记录' : '新增能源补给记录'))

interface EnergyFormModel {
  siteId: string
  vehicleId: string
  energyType: EnergyType | ''
  supplyAt: string
  supplierId: string
  supplierName: string
  quantity: number | undefined
  unitCode: string
  unitPrice: number | undefined
  totalAmount: number | undefined
  currencyCode: string
  mileageReading: number | undefined
  operatingHours: number | undefined
  energyCardNo: string
  externalTransactionNo: string
  sourceType: EnergySourceType
  recordStatus: EnergyRecordStatus
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<EnergyFormModel>({
  siteId: '',
  vehicleId: '',
  energyType: '',
  supplyAt: '',
  supplierId: '',
  supplierName: '',
  quantity: undefined,
  unitCode: '',
  unitPrice: undefined,
  totalAmount: undefined,
  currencyCode: 'CNY',
  mileageReading: undefined,
  operatingHours: undefined,
  energyCardNo: '',
  externalTransactionNo: '',
  sourceType: 'MANUAL',
  recordStatus: 'CONFIRMED',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    energyType: '' as EnergyType | '',
    supplyAt: '',
    supplierId: '',
    supplierName: '',
    quantity: undefined,
    unitCode: '',
    unitPrice: undefined,
    totalAmount: undefined,
    currencyCode: 'CNY',
    mileageReading: undefined,
    operatingHours: undefined,
    energyCardNo: '',
    externalTransactionNo: '',
    sourceType: 'MANUAL' as EnergySourceType,
    recordStatus: 'CONFIRMED' as EnergyRecordStatus,
    remark: ''
  })
}

function toNumberOrUndefined(value?: string | null): number | undefined {
  if (value === null || value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function positiveIdValidator(
  label: string,
  required: boolean
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) callback(new Error(`请输入${label}`))
      else callback()
      return
    }
    if (!/^[1-9]\d*$/.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function quantityValidator(
  _rule: unknown,
  value: number | undefined | null,
  callback: (error?: string | Error) => void
): void {
  if (value === undefined || value === null) {
    callback(new Error('请输入补给数量'))
    return
  }
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    callback(new Error('补给数量必须大于 0'))
    return
  }
  callback()
}

function totalAmountValidator(
  _rule: unknown,
  value: number | undefined | null,
  callback: (error?: string | Error) => void
): void {
  if (value === undefined || value === null) {
    callback(new Error('请输入总金额'))
    return
  }
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    callback(new Error('总金额不能为负数'))
    return
  }
  callback()
}

function nonNegativeValidator(
  label: string
): (rule: unknown, value: number | undefined | null, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: number | undefined | null, callback: (error?: string | Error) => void) => {
    if (value === undefined || value === null) {
      callback()
      return
    }
    if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
      callback(new Error(`${label}不能为负数`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  energyType: [{ required: true, message: '请选择能源类型', trigger: 'change' }],
  supplyAt: [{ required: true, message: '请选择加油/充电时间', trigger: 'change' }],
  supplierId: [{ validator: positiveIdValidator('供应商ID', false), trigger: 'blur' }],
  supplierName: [{ max: 128, message: '供应商名称不能超过 128 个字符', trigger: 'blur' }],
  quantity: [{ validator: quantityValidator, trigger: 'change' }],
  unitCode: [{ max: 16, message: '计量单位不能超过 16 个字符', trigger: 'blur' }],
  unitPrice: [{ validator: nonNegativeValidator('单价'), trigger: 'change' }],
  totalAmount: [{ validator: totalAmountValidator, trigger: 'change' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }
  ],
  mileageReading: [{ validator: nonNegativeValidator('累计里程'), trigger: 'change' }],
  operatingHours: [{ validator: nonNegativeValidator('累计运行小时'), trigger: 'change' }],
  energyCardNo: [{ max: 64, message: '能源卡号不能超过 64 个字符', trigger: 'blur' }],
  externalTransactionNo: [{ max: 128, message: '外部交易流水号不能超过 128 个字符', trigger: 'blur' }],
  sourceType: [{ required: true, message: '请选择来源类型', trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少能源记录ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getEnergy(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      vehicleId: detail.vehicleId ?? '',
      energyType: (detail.energyType || '') as EnergyType | '',
      supplyAt: detail.supplyAt ?? '',
      supplierId: detail.supplierId ?? '',
      supplierName: detail.supplierName ?? '',
      quantity: toNumberOrUndefined(detail.quantity),
      unitCode: detail.unitCode ?? '',
      unitPrice: toNumberOrUndefined(detail.unitPrice),
      totalAmount: toNumberOrUndefined(detail.totalAmount),
      currencyCode: detail.currencyCode ?? 'CNY',
      mileageReading: toNumberOrUndefined(detail.mileageReading),
      operatingHours: toNumberOrUndefined(detail.operatingHours),
      energyCardNo: detail.energyCardNo ?? '',
      externalTransactionNo: detail.externalTransactionNo ?? '',
      sourceType: (detail.sourceType || 'MANUAL') as EnergySourceType,
      recordStatus: (detail.recordStatus || 'CONFIRMED') as EnergyRecordStatus,
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '能源记录详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.recordId, props.companyId] as const,
  async (
    [isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string]
  ) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司信息，无法保存能源记录')
      visible.value = false
      return
    }
    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (!form.energyType) {
    ElMessage.warning('请选择能源类型')
    return
  }
  if (form.supplyAt.trim() === '') {
    ElMessage.warning('请选择加油/充电时间')
    return
  }
  if (form.quantity === undefined || form.quantity <= 0) {
    ElMessage.warning('补给数量必须大于 0')
    return
  }
  if (form.totalAmount === undefined || form.totalAmount < 0) {
    ElMessage.warning('总金额不能为空且不能为负数')
    return
  }
  if (form.unitPrice !== undefined && form.unitPrice < 0) {
    ElMessage.warning('单价不能为负数')
    return
  }
  if (form.mileageReading !== undefined && form.mileageReading < 0) {
    ElMessage.warning('补给时累计里程不能为负数')
    return
  }
  if (form.operatingHours !== undefined && form.operatingHours < 0) {
    ElMessage.warning('补给时累计运行小时不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      energyType: form.energyType,
      supplyAt: form.supplyAt.trim(),
      supplierId: form.supplierId.trim() || null,
      supplierName: form.supplierName.trim() || null,
      quantity: form.quantity,
      unitCode: form.unitCode.trim() || null,
      unitPrice: form.unitPrice ?? null,
      totalAmount: form.totalAmount,
      currencyCode: form.currencyCode.trim(),
      mileageReading: form.mileageReading ?? null,
      operatingHours: form.operatingHours ?? null,
      energyCardNo: form.energyCardNo.trim() || null,
      externalTransactionNo: form.externalTransactionNo.trim() || null,
      sourceType: form.sourceType,
      recordStatus: isEdit.value ? null : form.recordStatus,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少能源记录ID')
      await updateEnergy(props.recordId, payload)
      ElMessage.success('能源补给记录已更新')
    } else {
      await createEnergy(payload)
      ElMessage.success('能源补给记录已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存能源补给记录失败'))
  } finally {
    submitting.value = false
  }
}

const editStatusLabel = computed(
  () => ENERGY_RECORD_STATUS_OPTIONS.find((item) => item.value === form.recordStatus)?.label ?? form.recordStatus
)
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="energy-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="energy-form__alert"
        title="新建缺省直接落「已确认」，也可选择「草稿」；仅草稿状态可修改与确认，已确认记录可冲销；同来源类型下外部交易流水号不可重复；已报废车辆不可登记。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID（未报废车辆）" style="width: 260px" />
        </el-form-item>
        <el-form-item label="能源类型" prop="energyType">
          <el-select v-model="form.energyType" placeholder="请选择" style="width: 240px">
            <el-option
              v-for="item in ENERGY_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="加油/充电时间" prop="supplyAt">
          <el-date-picker
            v-model="form.supplyAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择补给时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="供应商ID" prop="supplierId">
          <el-input v-model="form.supplierId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="供应商名称" prop="supplierName">
          <el-input v-model="form.supplierName" maxlength="128" placeholder="选填" style="width: 320px" />
        </el-form-item>
        <el-form-item label="补给数量" prop="quantity">
          <el-input-number
            v-model="form.quantity"
            :min="0"
            :precision="4"
            :controls="false"
            placeholder="必填，须大于 0"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="计量单位" prop="unitCode">
          <el-input v-model="form.unitCode" maxlength="16" placeholder="如 L / kWh，选填" style="width: 220px" />
        </el-form-item>
        <el-form-item label="单价" prop="unitPrice">
          <el-input-number
            v-model="form.unitPrice"
            :min="0"
            :precision="4"
            :controls="false"
            placeholder="选填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="总金额" prop="totalAmount">
          <el-input-number
            v-model="form.totalAmount"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="必填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="币种" prop="currencyCode">
          <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 160px" />
        </el-form-item>
        <el-form-item label="补给时累计里程" prop="mileageReading">
          <el-input-number
            v-model="form.mileageReading"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="选填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="累计运行小时" prop="operatingHours">
          <el-input-number
            v-model="form.operatingHours"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="选填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="能源卡号" prop="energyCardNo">
          <el-input v-model="form.energyCardNo" maxlength="64" placeholder="选填" style="width: 300px" />
        </el-form-item>
        <el-form-item label="外部交易流水号" prop="externalTransactionNo">
          <el-input
            v-model="form.externalTransactionNo"
            maxlength="128"
            placeholder="选填，同来源类型下唯一"
            style="width: 360px"
          />
        </el-form-item>
        <el-form-item label="来源类型" prop="sourceType">
          <el-select v-model="form.sourceType" style="width: 240px">
            <el-option
              v-for="item in ENERGY_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="!isEdit" label="记录状态" prop="recordStatus">
          <el-select v-model="form.recordStatus" style="width: 240px">
            <el-option
              v-for="item in ENERGY_CREATABLE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-else label="记录状态">
          <span class="energy-form__readonly">{{ editStatusLabel }}（状态不可在此修改）</span>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="energy-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增能源记录' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.energy-form {
  padding: 0 12px;
}

.energy-form__alert {
  margin-bottom: 12px;
}

.energy-form__readonly {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.energy-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
