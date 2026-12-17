<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createContract, getContract, updateContract } from '@/api/gad/base/contract'
import {
  contractStatusLabel,
  contractStatusTagType,
  type ContractUpsertPayload,
  type ContractVO
} from '@/types/gad/base/contract'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 行政合同新增 / 编辑抽屉。
 *
 * - 新建保存为 DRAFT；编辑仅 DRAFT 可用，并必须填写变更原因生成 AMEND 版本；
 * - 金额、税率按 BigDecimal 字符串提交，避免 JS 浮点误差；
 * - 服务商/供应商/负责部门/负责人选择器尚未接入，本轮用数字 ID 输入；
 * - 同一公司 + 服务商 + 合同类型在有效期间内不可重叠，由后端最终裁决。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  contractId?: string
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
const title = computed(() => (isEdit.value ? '编辑行政合同' : '新增行政合同'))

interface ContractFormModel {
  contractName: string
  contractType: string
  providerId: string
  supplierId: string
  signDate: string
  startDate: string
  endDate: string
  currencyCode: string
  contractAmount: string
  taxRate: string
  responsibleDeptId: string
  responsibleUserId: string
  renewalFlag: number
  reminderDays: number | null
  contractSummary: string
  remark: string
  changeReason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ContractVO | null>(null)

const form = reactive<ContractFormModel>({
  contractName: '',
  contractType: '',
  providerId: '',
  supplierId: '',
  signDate: '',
  startDate: '',
  endDate: '',
  currencyCode: '',
  contractAmount: '',
  taxRate: '',
  responsibleDeptId: '',
  responsibleUserId: '',
  renewalFlag: 0,
  reminderDays: null,
  contractSummary: '',
  remark: '',
  changeReason: ''
})

let detailSeq = 0

const displayCompanyId = computed(() => record.value?.companyId || props.companyId || '—')

function resetForm(): void {
  Object.assign(form, {
    contractName: '',
    contractType: '',
    providerId: '',
    supplierId: '',
    signDate: '',
    startDate: '',
    endDate: '',
    currencyCode: '',
    contractAmount: '',
    taxRate: '',
    responsibleDeptId: '',
    responsibleUserId: '',
    renewalFlag: 0,
    reminderDays: null,
    contractSummary: '',
    remark: '',
    changeReason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function optionalDigitsValidator(label: string) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback()
      return
    }
    callback(/^\d+$/.test(text) ? undefined : new Error(`${label}只能填写纯数字 ID`))
  }
}

function validateAmount(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(text)) {
    callback(new Error('金额格式不正确，最多 16 位整数、2 位小数'))
    return
  }
  if (Number(text) <= 0) {
    callback(new Error('合同金额必须大于 0'))
    return
  }
  callback()
}

function validateTaxRate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  callback(
    /^\d{1,4}(\.\d{1,4})?$/.test(text)
      ? undefined
      : new Error('税率格式不正确，最多 4 位整数、4 位小数')
  )
}

function validateEndDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  if (!value) {
    callback()
    return
  }
  if (form.startDate && value < form.startDate) {
    callback(new Error('结束日期不能早于开始日期'))
    return
  }
  callback()
}

function validateChangeReason(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  if (!isEdit.value) {
    callback()
    return
  }
  if ((value ?? '').trim() === '') {
    callback(new Error('请输入变更原因'))
    return
  }
  callback()
}

const rules: FormRules = {
  contractName: [
    { required: true, message: '请输入合同名称', trigger: 'blur' },
    { max: 200, message: '合同名称不能超过 200 个字符', trigger: 'blur' }
  ],
  contractType: [
    { required: true, message: '请输入合同类型', trigger: 'blur' },
    { max: 64, message: '合同类型不能超过 64 个字符', trigger: 'blur' }
  ],
  providerId: [{ validator: optionalDigitsValidator('服务商 ID'), trigger: 'blur' }],
  supplierId: [{ validator: optionalDigitsValidator('供应商 ID'), trigger: 'blur' }],
  responsibleDeptId: [{ validator: optionalDigitsValidator('负责部门 ID'), trigger: 'blur' }],
  responsibleUserId: [{ validator: optionalDigitsValidator('负责人 ID'), trigger: 'blur' }],
  startDate: [{ required: true, message: '请选择合同开始日期', trigger: 'change' }],
  endDate: [
    { required: true, message: '请选择合同结束日期', trigger: 'change' },
    { validator: validateEndDate, trigger: 'change' }
  ],
  currencyCode: [{ max: 8, message: '币种编码不能超过 8 个字符', trigger: 'blur' }],
  contractAmount: [{ validator: validateAmount, trigger: 'blur' }],
  taxRate: [{ validator: validateTaxRate, trigger: 'blur' }],
  contractSummary: [{ max: 2000, message: '合同摘要不能超过 2000 个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [
    { validator: validateChangeReason, trigger: 'blur' },
    { max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }
  ]
}

async function loadEditDetail(): Promise<void> {
  if (!props.contractId) {
    throw new Error('编辑模式缺少合同 ID')
  }
  if (!props.companyId) {
    throw new Error('编辑模式缺少公司上下文，无法按公司取详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getContract(props.contractId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    if (detail.status !== 'DRAFT') {
      ElMessage.warning(`仅草稿合同可修改，当前状态：${contractStatusLabel(detail.status)}`)
      visible.value = false
      return
    }
    Object.assign(form, {
      contractName: detail.contractName ?? '',
      contractType: detail.contractType ?? '',
      providerId: detail.providerId ?? '',
      supplierId: detail.supplierId ?? '',
      signDate: detail.signDate ?? '',
      startDate: detail.startDate ?? '',
      endDate: detail.endDate ?? '',
      currencyCode: detail.currencyCode ?? '',
      contractAmount: detail.contractAmount ?? '',
      taxRate: detail.taxRate ?? '',
      responsibleDeptId: detail.responsibleDeptId ?? '',
      responsibleUserId: detail.responsibleUserId ?? '',
      renewalFlag: detail.renewalFlag === 1 ? 1 : 0,
      reminderDays:
        detail.reminderDays === null || detail.reminderDays === undefined
          ? null
          : Number(detail.reminderDays),
      contractSummary: detail.contractSummary ?? '',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '合同详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.contractId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    } else if (!props.companyId) {
      ElMessage.warning('缺少公司上下文，无法新增合同')
    }
  },
  { immediate: true }
)

function optionalText(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text
}

function buildPayload(): ContractUpsertPayload {
  const payload: ContractUpsertPayload = {
    companyId: props.companyId,
    contractName: form.contractName.trim(),
    contractType: form.contractType.trim(),
    providerId: optionalText(form.providerId),
    supplierId: optionalText(form.supplierId),
    signDate: form.signDate || null,
    startDate: form.startDate,
    endDate: form.endDate,
    currencyCode: optionalText(form.currencyCode),
    contractAmount: optionalText(form.contractAmount),
    taxRate: optionalText(form.taxRate),
    responsibleDeptId: optionalText(form.responsibleDeptId),
    responsibleUserId: optionalText(form.responsibleUserId),
    renewalFlag: form.renewalFlag,
    reminderDays: form.reminderDays,
    contractSummary: optionalText(form.contractSummary),
    remark: optionalText(form.remark)
  }
  if (isEdit.value) {
    payload.changeReason = form.changeReason.trim()
  }
  return payload
}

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
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法保存合同')
    return
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.contractId) throw new Error('缺少合同 ID')
      await updateContract(props.contractId, buildPayload())
      ElMessage.success('合同修改已保存，并生成新的变更版本')
    } else {
      await createContract(buildPayload())
      ElMessage.success('合同草稿已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存行政合同失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="contract-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="contract-form__alert"
        title="合同保存后为草稿；提交后进入待审核，审核/驳回不能由制单人或提交人本人操作。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-divider content-position="left">合同基本信息</el-divider>

        <el-form-item label="所属公司">
          <el-input :model-value="displayCompanyId" disabled />
          <p class="contract-form__hint">按当前公司上下文隔离，不支持在表单内切换公司。</p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="合同编号">
          <el-input :model-value="record?.contractCode || '—'" disabled />
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-tag :type="contractStatusTagType(record?.status)" size="small">
            {{ contractStatusLabel(record?.status) }}
          </el-tag>
        </el-form-item>

        <el-form-item label="合同名称" prop="contractName">
          <el-input
            v-model="form.contractName"
            maxlength="200"
            show-word-limit
            placeholder="请输入合同名称"
          />
        </el-form-item>

        <el-form-item label="合同类型" prop="contractType">
          <el-input
            v-model="form.contractType"
            maxlength="64"
            placeholder="如 SERVICE / LEASE / PURCHASE"
          />
        </el-form-item>

        <el-form-item label="服务商 ID" prop="providerId">
          <el-input
            v-model="form.providerId"
            clearable
            maxlength="32"
            placeholder="选填，填写 GAD 服务商数字 ID"
          />
          <p class="contract-form__hint">
            服务商选择器尚未接入，本轮按数字 ID 关联；同一公司同一服务商同一合同类型在有效期间内不可重叠。
          </p>
        </el-form-item>

        <el-form-item label="供应商 ID" prop="supplierId">
          <el-input
            v-model="form.supplierId"
            clearable
            maxlength="32"
            placeholder="选填，填写供应商模块数字 ID"
          />
        </el-form-item>

        <el-divider content-position="left">期限与金额</el-divider>

        <el-form-item label="开始日期" prop="startDate">
          <el-date-picker
            v-model="form.startDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择开始日期"
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="结束日期" prop="endDate">
          <el-date-picker
            v-model="form.endDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择结束日期"
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="签订日期" prop="signDate">
          <el-date-picker
            v-model="form.signDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            clearable
            placeholder="选填"
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="币种" prop="currencyCode">
          <el-input
            v-model="form.currencyCode"
            clearable
            maxlength="8"
            placeholder="选填，如 CNY"
            style="width: 180px"
          />
        </el-form-item>

        <el-form-item label="合同金额" prop="contractAmount">
          <el-input
            v-model="form.contractAmount"
            clearable
            maxlength="20"
            placeholder="选填，最多 2 位小数，提交审核前必须大于 0"
          />
        </el-form-item>

        <el-form-item label="税率" prop="taxRate">
          <el-input
            v-model="form.taxRate"
            clearable
            maxlength="10"
            placeholder="选填，如 0.0600（最多 4 位小数）"
          />
        </el-form-item>

        <el-divider content-position="left">管理与续约</el-divider>

        <el-form-item label="负责部门 ID" prop="responsibleDeptId">
          <el-input
            v-model="form.responsibleDeptId"
            clearable
            maxlength="32"
            placeholder="选填，填写部门数字 ID"
          />
        </el-form-item>

        <el-form-item label="负责人 ID" prop="responsibleUserId">
          <el-input
            v-model="form.responsibleUserId"
            clearable
            maxlength="32"
            placeholder="选填，填写负责人数字 ID"
          />
        </el-form-item>

        <el-form-item label="允许续约">
          <el-select v-model="form.renewalFlag" style="width: 180px">
            <el-option :value="1" label="允许续约" />
            <el-option :value="0" label="不允许续约" />
          </el-select>
        </el-form-item>

        <el-form-item label="提醒天数">
          <el-input-number
            v-model="form.reminderDays"
            :min="0"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 180px"
          />
          <p class="contract-form__hint">选填，到期前提前提醒的天数。</p>
        </el-form-item>

        <el-form-item label="合同摘要" prop="contractSummary">
          <el-input
            v-model="form.contractSummary"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>

        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>

        <template v-if="isEdit">
          <el-divider content-position="left">变更信息</el-divider>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input
              v-model="form.changeReason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="必填，将记录到合同版本历史"
            />
          </el-form-item>
        </template>
      </el-form>
    </div>

    <template #footer>
      <div class="contract-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '创建草稿' }}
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
