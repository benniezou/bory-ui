<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createContract, getContract, updateContract } from '@/api/gad/vehicle/contract'
import {
  CONTRACT_SETTLEMENT_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  type VehicleContractSettlementMethod,
  type VehicleContractType
} from '@/types/gad/vehicle/contract'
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
const title = computed(() => (isEdit.value ? '编辑车辆合同' : '新增车辆合同'))

interface ContractFormModel {
  siteId: string
  vehicleId: string
  contractType: VehicleContractType
  contractNo: string
  supplierId: string
  supplierName: string
  startDate: string
  endDate: string
  settlementMethod: VehicleContractSettlementMethod | ''
  contractAmount: number | undefined
  currencyCode: string
  fileRelationId: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<ContractFormModel>({
  siteId: '',
  vehicleId: '',
  contractType: 'LEASE',
  contractNo: '',
  supplierId: '',
  supplierName: '',
  startDate: '',
  endDate: '',
  settlementMethod: '',
  contractAmount: undefined,
  currencyCode: '',
  fileRelationId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    contractType: 'LEASE' as VehicleContractType,
    contractNo: '',
    supplierId: '',
    supplierName: '',
    startDate: '',
    endDate: '',
    settlementMethod: '' as VehicleContractSettlementMethod | '',
    contractAmount: undefined,
    currencyCode: '',
    fileRelationId: '',
    remark: ''
  })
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

function validateEndDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const end = (value ?? '').trim()
  const start = form.startDate.trim()
  if (end !== '' && start !== '' && end < start) {
    callback(new Error('结束日期不能早于开始日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  contractType: [{ required: true, message: '请选择合同类型', trigger: 'change' }],
  contractNo: [
    { required: true, message: '请输入合同编号', trigger: 'blur' },
    { max: 64, message: '合同编号不能超过 64 个字符', trigger: 'blur' }
  ],
  supplierId: [{ validator: positiveIdValidator('供应商ID', false), trigger: 'blur' }],
  supplierName: [{ max: 128, message: '供应商名称不能超过 128 个字符', trigger: 'blur' }],
  startDate: [{ required: true, message: '请选择开始日期', trigger: 'change' }],
  endDate: [{ validator: validateEndDate, trigger: 'change' }],
  currencyCode: [{ max: 8, message: '币种编码不能超过 8 个字符', trigger: 'blur' }],
  fileRelationId: [{ validator: positiveIdValidator('附件关系ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

function toNumberOrUndefined(value: string | null): number | undefined {
  if (value === null || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少合同ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getContract(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      vehicleId: detail.vehicleId ?? '',
      contractType: (detail.contractType || 'LEASE') as VehicleContractType,
      contractNo: detail.contractNo ?? '',
      supplierId: detail.supplierId ?? '',
      supplierName: detail.supplierName ?? '',
      startDate: detail.startDate ?? '',
      endDate: detail.endDate ?? '',
      settlementMethod: (detail.settlementMethod ?? '') as VehicleContractSettlementMethod | '',
      contractAmount: toNumberOrUndefined(detail.contractAmount),
      currencyCode: detail.currencyCode ?? '',
      fileRelationId: detail.fileRelationId ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '车辆合同详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存车辆合同')
      visible.value = false
      return
    }
    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)

watch(
  () => form.startDate,
  () => {
    if (form.endDate !== '') {
      void nextTick(() => formRef.value?.validateField('endDate').catch(() => undefined))
    }
  }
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
  if (form.startDate.trim() === '') {
    ElMessage.warning('请选择开始日期')
    return
  }
  if (form.endDate.trim() !== '' && form.endDate.trim() < form.startDate.trim()) {
    ElMessage.warning('结束日期不能早于开始日期')
    return
  }
  if (form.contractAmount !== undefined && form.contractAmount < 0) {
    ElMessage.warning('合同金额不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      contractType: form.contractType,
      contractNo: form.contractNo.trim(),
      supplierId: form.supplierId.trim() || null,
      supplierName: form.supplierName.trim() || null,
      startDate: form.startDate.trim(),
      endDate: form.endDate.trim() || null,
      settlementMethod: form.settlementMethod || null,
      contractAmount: form.contractAmount ?? null,
      currencyCode: form.currencyCode.trim() || null,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少合同ID')
      await updateContract(props.recordId, payload)
      ElMessage.success('车辆合同已更新')
    } else {
      await createContract(payload)
      ElMessage.success('车辆合同已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存车辆合同失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="contract-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="contract-form__alert"
        title="合同编号唯一；新建为草稿状态，仅草稿可编辑与生效；生效后可终止且必须填写终止原因。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input
            v-model="form.vehicleId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="数字车辆ID"
            style="width: 260px"
          />
          <p v-if="isEdit" class="contract-form__hint">合同车辆创建后不允许修改。</p>
        </el-form-item>
        <el-form-item label="合同类型" prop="contractType">
          <el-select v-model="form.contractType" style="width: 240px">
            <el-option
              v-for="item in CONTRACT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="合同编号" prop="contractNo">
          <el-input v-model="form.contractNo" maxlength="64" placeholder="如 HT-2026-001" />
        </el-form-item>
        <el-form-item label="供应商ID" prop="supplierId">
          <el-input v-model="form.supplierId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="供应商名称" prop="supplierName">
          <el-input v-model="form.supplierName" maxlength="128" placeholder="选填" />
        </el-form-item>
        <el-form-item label="开始日期" prop="startDate">
          <el-date-picker
            v-model="form.startDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择开始日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="结束日期" prop="endDate">
          <el-date-picker
            v-model="form.endDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择结束日期（选填）"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="结算方式">
          <el-select v-model="form.settlementMethod" clearable placeholder="选填" style="width: 240px">
            <el-option
              v-for="item in CONTRACT_SETTLEMENT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="合同金额">
          <el-input-number
            v-model="form.contractAmount"
            :min="0"
            :precision="2"
            :step="100"
            controls-position="right"
            style="width: 220px"
          />
          <p class="contract-form__hint">选填，不得为负数。</p>
        </el-form-item>
        <el-form-item label="币种编码" prop="currencyCode">
          <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 160px" />
        </el-form-item>
        <el-form-item label="附件关系ID" prop="fileRelationId">
          <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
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
      <div class="contract-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增合同' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.contract-form {
  padding: 0 12px;
}

.contract-form__alert {
  margin-bottom: 12px;
}

.contract-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.contract-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
