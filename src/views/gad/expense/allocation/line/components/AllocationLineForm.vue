<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  addAllocationLine,
  getAllocationLine,
  updateAllocationLine
} from '@/api/gad/expense/allocation-line'
import type { AllocationLineVO } from '@/types/gad/expense/allocation-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用分摊明细新增 / 编辑抽屉。
 *
 * - 新增：所属分摊单必填（须为草稿状态）；行号选填正整数（留空由后端取最大行号+1，同分摊单内唯一）；
 *   承担公司必填；成本中心/项目编码≤64；比例 0~1 且≤8 位小数；依据数值≥0；分摊金额>0 且≤6 位小数；
 *   币种必填 3 位字母且须与分摊单币种一致；备注≤1000；
 * - 编辑：仅草稿分摊单可改；所属分摊单与行号不可变更（禁用并沿用原值）。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  lineId?: string
  allocationId?: string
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
const title = computed(() => (isEdit.value ? '编辑分摊明细' : '新增分摊明细'))

interface LineFormModel {
  allocationId: string
  lineNo: number | undefined
  targetCompanyId: string
  targetDepartmentId: string
  targetCostCenter: string
  targetProjectCode: string
  allocationRatio: number | undefined
  allocationBasisValue: number | undefined
  allocatedAmount: number | undefined
  currencyCode: string
  lineRemark: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<AllocationLineVO | null>(null)
let detailSeq = 0

const form = reactive<LineFormModel>({
  allocationId: '',
  lineNo: undefined,
  targetCompanyId: '',
  targetDepartmentId: '',
  targetCostCenter: '',
  targetProjectCode: '',
  allocationRatio: undefined,
  allocationBasisValue: undefined,
  allocatedAmount: undefined,
  currencyCode: '',
  lineRemark: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    allocationId: props.allocationId ?? '',
    lineNo: undefined,
    targetCompanyId: '',
    targetDepartmentId: '',
    targetCostCenter: '',
    targetProjectCode: '',
    allocationRatio: undefined,
    allocationBasisValue: undefined,
    allocatedAmount: undefined,
    currencyCode: '',
    lineRemark: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入币种代码'))
    return
  }
  if (!/^[A-Za-z]{3}$/.test(text)) {
    callback(new Error('币种必须为 3 位字母代码，如 CNY'))
    return
  }
  callback()
}

function validateAllocationId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入所属分摊单ID'))
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('分摊单ID必须为数字'))
    return
  }
  callback()
}

const rules: FormRules = {
  allocationId: [{ validator: validateAllocationId, trigger: 'blur' }],
  targetCompanyId: [
    { required: true, message: '请输入承担公司ID', trigger: 'blur' },
    { pattern: /^\d+$/, message: '承担公司ID必须为数字', trigger: 'blur' }
  ],
  targetDepartmentId: [{ pattern: /^\d*$/, message: '承担部门ID必须为数字', trigger: 'blur' }],
  targetCostCenter: [{ max: 64, message: '成本中心编码不能超过 64 个字符', trigger: 'blur' }],
  targetProjectCode: [{ max: 64, message: '项目编码不能超过 64 个字符', trigger: 'blur' }],
  allocatedAmount: [{ required: true, message: '请输入分摊金额', trigger: 'blur' }],
  currencyCode: [{ validator: validateCurrency, trigger: 'blur' }],
  lineRemark: [{ max: 1000, message: '明细备注不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.lineId) {
    throw new Error('编辑模式缺少分摊明细 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getAllocationLine(props.lineId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      allocationId: detail.allocationId ?? '',
      lineNo: detail.lineNo,
      targetCompanyId: detail.targetCompanyId ?? '',
      targetDepartmentId: detail.targetDepartmentId ?? '',
      targetCostCenter: detail.targetCostCenter ?? '',
      targetProjectCode: detail.targetProjectCode ?? '',
      allocationRatio:
        detail.allocationRatio === null || detail.allocationRatio === undefined
          ? undefined
          : Number(detail.allocationRatio),
      allocationBasisValue:
        detail.allocationBasisValue === null || detail.allocationBasisValue === undefined
          ? undefined
          : Number(detail.allocationBasisValue),
      allocatedAmount:
        detail.allocatedAmount === null || detail.allocatedAmount === undefined
          ? undefined
          : Number(detail.allocatedAmount),
      currencyCode: detail.currencyCode ?? '',
      lineRemark: detail.lineRemark ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '分摊明细详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.lineId, props.allocationId] as const,
  async (
    [isVisible, mode]: [
      boolean,
      'create' | 'edit',
      string | undefined,
      string | undefined
    ]
  ) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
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
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法保存分摊明细')
    return
  }
  if (form.allocatedAmount === undefined || form.allocatedAmount === null) {
    ElMessage.warning('请输入分摊金额')
    return
  }
  if (!Number.isFinite(form.allocatedAmount) || form.allocatedAmount <= 0) {
    ElMessage.warning('分摊金额必须大于 0')
    return
  }
  if (form.allocationRatio !== undefined && form.allocationRatio !== null) {
    if (!Number.isFinite(form.allocationRatio) || form.allocationRatio < 0 || form.allocationRatio > 1) {
      ElMessage.warning('分摊比例必须在 0 到 1 之间')
      return
    }
  }
  if (form.allocationBasisValue !== undefined && form.allocationBasisValue !== null) {
    if (!Number.isFinite(form.allocationBasisValue) || form.allocationBasisValue < 0) {
      ElMessage.warning('分摊依据数值必须大于等于 0')
      return
    }
  }
  const currencyCode = form.currencyCode.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    ElMessage.warning('币种必须为 3 位字母代码，如 CNY')
    return
  }
  if (!isEdit.value && form.lineNo !== undefined && form.lineNo !== null) {
    if (!Number.isInteger(form.lineNo) || form.lineNo <= 0) {
      ElMessage.warning('行号必须为正整数')
      return
    }
  }
  const payload = {
    companyId: props.companyId,
    allocationId: form.allocationId.trim(),
    lineNo: isEdit.value ? (record.value?.lineNo ?? undefined) : (form.lineNo ?? null),
    targetCompanyId: form.targetCompanyId.trim(),
    targetDepartmentId: form.targetDepartmentId.trim() || null,
    targetCostCenter: form.targetCostCenter.trim() || null,
    targetProjectCode: form.targetProjectCode.trim() || null,
    allocationRatio: form.allocationRatio ?? null,
    allocationBasisValue: form.allocationBasisValue ?? null,
    allocatedAmount: form.allocatedAmount,
    currencyCode,
    lineRemark: form.lineRemark.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.lineId) throw new Error('缺少分摊明细 ID')
      await updateAllocationLine(props.lineId, payload)
      ElMessage.success('分摊明细已更新，分摊单金额已重算')
    } else {
      const newId = await addAllocationLine(payload)
      ElMessage.success(`分摊明细已新增（ID：${newId}），分摊单金额已重算`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存分摊明细失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="660px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="line-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="line-form__alert"
        title="仅草稿状态的分摊单允许维护明细；承担公司可跨公司；币种必须与分摊单币种一致；明细分摊金额合计不得超过分摊单分摊总额。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="所属分摊单ID" prop="allocationId">
          <el-input
            v-model="form.allocationId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="分摊单数字ID（须为草稿状态）"
            style="width: 260px"
          />
          <p v-if="isEdit" class="line-form__hint">所属分摊单不允许修改。</p>
        </el-form-item>

        <el-form-item v-if="!isEdit" label="行号" prop="lineNo">
          <el-input-number
            v-model="form.lineNo"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="留空自动取最大行号+1"
            style="width: 240px"
          />
          <p class="line-form__hint">选填正整数；同分摊单内行号唯一，留空时后端自动取最大行号+1。</p>
        </el-form-item>
        <el-form-item v-else label="行号">
          <el-input :model-value="String(record?.lineNo ?? '')" disabled />
          <p class="line-form__hint">分摊明细行号创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="承担公司ID" prop="targetCompanyId">
          <el-input
            v-model="form.targetCompanyId"
            maxlength="19"
            placeholder="必填，数字ID（允许跨公司承担）"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="承担部门ID" prop="targetDepartmentId">
          <el-input
            v-model="form.targetDepartmentId"
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="成本中心编码" prop="targetCostCenter">
          <el-input v-model="form.targetCostCenter" maxlength="64" placeholder="选填" />
        </el-form-item>

        <el-form-item label="项目编码" prop="targetProjectCode">
          <el-input v-model="form.targetProjectCode" maxlength="64" placeholder="选填" />
        </el-form-item>

        <el-form-item label="分摊比例" prop="allocationRatio">
          <el-input-number
            v-model="form.allocationRatio"
            :min="0"
            :max="1"
            :step="0.1"
            :precision="8"
            :controls="false"
            placeholder="选填，0~1，最多 8 位小数"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="依据数值" prop="allocationBasisValue">
          <el-input-number
            v-model="form.allocationBasisValue"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="选填，≥0，最多 6 位小数"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="分摊金额" prop="allocatedAmount">
          <el-input-number
            v-model="form.allocatedAmount"
            :min="0.000001"
            :step="100"
            :precision="6"
            controls-position="right"
            placeholder="必填，>0，最多 6 位小数"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="币种" prop="currencyCode">
          <el-input
            v-model="form.currencyCode"
            maxlength="3"
            placeholder="3 位字母，如 CNY"
            style="width: 160px"
          />
          <p class="line-form__hint">必须与所属分摊单币种一致。</p>
        </el-form-item>

        <el-form-item label="明细备注" prop="lineRemark">
          <el-input
            v-model="form.lineRemark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，最多 1000 字符"
          />
        </el-form-item>

        <el-form-item label="变更原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填，最多 500 字符"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="line-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增明细' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.line-form {
  padding: 0 12px;
}

.line-form__alert {
  margin-bottom: 12px;
}

.line-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.line-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
