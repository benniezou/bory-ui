<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { addBillLine, getBillLine, updateBillLine } from '@/api/gad/expense/bill-line'
import type { ExpenseBillLineVO } from '@/types/gad/expense/bill-line'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用明细新增 / 编辑抽屉。
 *
 * - 仅草稿(DRAFT)费用单允许维护明细；行号选填正整数（同费用单内唯一，留空新增时自动取最大+1，编辑留空保持当前行号）；
 * - lineDescription 必填≤1000；expenseCategoryId 必填同公司启用分类（编辑保留原分类时允许已停用）；
 * - quantity/unitPrice 选填≥0≤6 位小数；netAmount/taxAmount 留空按 0 处理，含税金额自动=不含税+税额（后端强制相等）；
 * - taxRate 选填 0~1≤4 位小数；unitCode≤32、costCenterCode/projectCode≤64、remark≤1000；
 * - 变更后后端自动重算费用单净额/税额/含税额合计。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  lineId?: string
  expenseId?: string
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
const title = computed(() => (isEdit.value ? '编辑费用明细' : '新增费用明细'))

interface BillLineFormModel {
  expenseId: string
  lineNo: number | undefined
  sourceLineId: string
  lineDescription: string
  expenseCategoryId: string
  quantity: number | undefined
  unitCode: string
  unitPrice: number | undefined
  netAmount: number | undefined
  taxRate: number | undefined
  taxAmount: number | undefined
  departmentId: string
  costCenterCode: string
  projectCode: string
  remark: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ExpenseBillLineVO | null>(null)
let detailSeq = 0

const form = reactive<BillLineFormModel>({
  expenseId: '',
  lineNo: undefined,
  sourceLineId: '',
  lineDescription: '',
  expenseCategoryId: '',
  quantity: undefined,
  unitCode: '',
  unitPrice: undefined,
  netAmount: 0,
  taxRate: undefined,
  taxAmount: 0,
  departmentId: '',
  costCenterCode: '',
  projectCode: '',
  remark: '',
  reason: ''
})

function round6(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000
}

const grossAmount = computed<number>(() => round6((form.netAmount ?? 0) + (form.taxAmount ?? 0)))

function resetForm(): void {
  Object.assign(form, {
    expenseId: props.expenseId ?? '',
    lineNo: undefined,
    sourceLineId: '',
    lineDescription: '',
    expenseCategoryId: '',
    quantity: undefined,
    unitCode: '',
    unitPrice: undefined,
    netAmount: 0,
    taxRate: undefined,
    taxAmount: 0,
    departmentId: '',
    costCenterCode: '',
    projectCode: '',
    remark: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function optionalDigitsValidator(label: string): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text !== '' && !/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

function validateExpenseId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入费用单ID'))
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('费用单ID必须为数字'))
    return
  }
  callback()
}

function validateCategoryId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入费用分类ID'))
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('费用分类ID必须为数字'))
    return
  }
  callback()
}

const rules: FormRules = {
  expenseId: [{ validator: validateExpenseId, trigger: 'blur' }],
  sourceLineId: [{ validator: optionalDigitsValidator('来源明细ID'), trigger: 'blur' }],
  lineDescription: [
    { required: true, message: '请输入明细说明', trigger: 'blur' },
    { max: 1000, message: '明细说明不能超过 1000 个字符', trigger: 'blur' }
  ],
  expenseCategoryId: [{ validator: validateCategoryId, trigger: 'blur' }],
  unitCode: [{ max: 32, message: '单位编码不能超过 32 个字符', trigger: 'blur' }],
  departmentId: [{ validator: optionalDigitsValidator('部门ID'), trigger: 'blur' }],
  costCenterCode: [{ max: 64, message: '成本中心编码不能超过 64 个字符', trigger: 'blur' }],
  projectCode: [{ max: 64, message: '项目编码不能超过 64 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.lineId) {
    throw new Error('编辑模式缺少费用明细 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getBillLine(props.lineId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      expenseId: detail.expenseId ?? props.expenseId ?? '',
      lineNo: detail.lineNo ?? undefined,
      sourceLineId: detail.sourceLineId ?? '',
      lineDescription: detail.lineDescription ?? '',
      expenseCategoryId: detail.expenseCategoryId ?? '',
      quantity:
        detail.quantity === null || detail.quantity === undefined ? undefined : Number(detail.quantity),
      unitCode: detail.unitCode ?? '',
      unitPrice:
        detail.unitPrice === null || detail.unitPrice === undefined
          ? undefined
          : Number(detail.unitPrice),
      netAmount:
        detail.netAmount === null || detail.netAmount === undefined
          ? 0
          : Number(detail.netAmount),
      taxRate:
        detail.taxRate === null || detail.taxRate === undefined ? undefined : Number(detail.taxRate),
      taxAmount:
        detail.taxAmount === null || detail.taxAmount === undefined
          ? 0
          : Number(detail.taxAmount),
      departmentId: detail.departmentId ?? '',
      costCenterCode: detail.costCenterCode ?? '',
      projectCode: detail.projectCode ?? '',
      remark: detail.remark ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '费用明细详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.lineId, props.expenseId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string | undefined]) => {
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
    ElMessage.warning('缺少公司信息，无法保存费用明细')
    return
  }
  if (form.lineNo !== undefined && form.lineNo !== null) {
    if (!Number.isInteger(form.lineNo) || form.lineNo <= 0) {
      ElMessage.warning('费用明细行号必须为正整数')
      return
    }
  }
  const net = form.netAmount ?? 0
  const tax = form.taxAmount ?? 0
  if (!Number.isFinite(net) || net < 0 || !Number.isFinite(tax) || tax < 0) {
    ElMessage.warning('不含税金额与税额必须大于等于 0')
    return
  }
  if (form.quantity !== undefined && form.quantity !== null && form.quantity < 0) {
    ElMessage.warning('数量必须大于等于 0')
    return
  }
  if (form.unitPrice !== undefined && form.unitPrice !== null && form.unitPrice < 0) {
    ElMessage.warning('单价必须大于等于 0')
    return
  }
  if (form.taxRate !== undefined && form.taxRate !== null) {
    if (form.taxRate < 0 || form.taxRate > 1) {
      ElMessage.warning('税率必须在 0 到 1 之间')
      return
    }
  }
  const gross = round6(net + tax)
  const netScaled = Math.round(net * 1000000)
  const taxScaled = Math.round(tax * 1000000)
  const grossScaled = Math.round(gross * 1000000)
  if (grossScaled !== netScaled + taxScaled) {
    ElMessage.warning('含税金额必须等于不含税金额与税额之和')
    return
  }
  const payload = {
    companyId: props.companyId,
    expenseId: form.expenseId.trim(),
    lineNo: form.lineNo ?? null,
    sourceLineId: form.sourceLineId.trim() || null,
    lineDescription: form.lineDescription.trim(),
    expenseCategoryId: form.expenseCategoryId.trim(),
    quantity: form.quantity ?? null,
    unitCode: form.unitCode.trim() || null,
    unitPrice: form.unitPrice ?? null,
    netAmount: net,
    taxRate: form.taxRate ?? null,
    taxAmount: tax,
    grossAmount: gross,
    departmentId: form.departmentId.trim() || null,
    costCenterCode: form.costCenterCode.trim() || null,
    projectCode: form.projectCode.trim() || null,
    remark: form.remark.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.lineId) throw new Error('缺少费用明细 ID')
      await updateBillLine(props.lineId, payload)
      ElMessage.success('费用明细已更新，费用单金额已重算')
    } else {
      const newId = await addBillLine(payload)
      ElMessage.success(`费用明细已新增（ID：${newId}），费用单金额已重算`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存费用明细失败'))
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
    <div v-loading="loading" class="bill-line-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="bill-line-form__alert"
        title="仅草稿(DRAFT)费用单允许维护明细；行号在费用单内唯一，留空新增时自动取最大行号+1；费用分类须为启用分类（编辑保持原分类除外）；含税金额自动等于不含税金额+税额；保存后费用单金额合计联动重算。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="费用单ID" prop="expenseId">
          <el-input
            v-model="form.expenseId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="费用单数字ID"
            style="width: 280px"
          />
          <p v-if="isEdit" class="bill-line-form__hint">编辑明细时不允许变更所属费用单。</p>
        </el-form-item>

        <el-form-item label="行号" prop="lineNo">
          <el-input-number
            v-model="form.lineNo"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            placeholder="选填，留空自动生成"
            style="width: 200px"
          />
          <p class="bill-line-form__hint">
            {{
              isEdit
                ? '留空保持当前行号；填写则必须为正整数且在该费用单内唯一。'
                : '选填正整数，留空自动取当前最大行号+1；相同费用单内不可重复。'
            }}
          </p>
        </el-form-item>

        <el-form-item label="明细说明" prop="lineDescription">
          <el-input
            v-model="form.lineDescription"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最多 1000 字符"
          />
        </el-form-item>

        <el-form-item label="费用分类ID" prop="expenseCategoryId">
          <el-input
            v-model="form.expenseCategoryId"
            maxlength="19"
            placeholder="必填，启用状态费用分类数字ID"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="来源明细ID" prop="sourceLineId">
          <el-input
            v-model="form.sourceLineId"
            maxlength="19"
            placeholder="选填，来源业务明细数字ID"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="数量" prop="quantity">
          <el-input-number
            v-model="form.quantity"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="选填，≥0，最多 6 位小数"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="单位编码" prop="unitCode">
          <el-input
            v-model="form.unitCode"
            maxlength="32"
            placeholder="选填，最多 32 字符"
            style="width: 200px"
          />
        </el-form-item>

        <el-form-item label="单价" prop="unitPrice">
          <el-input-number
            v-model="form.unitPrice"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="选填，≥0，最多 6 位小数"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="不含税金额" prop="netAmount">
          <el-input-number
            v-model="form.netAmount"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="默认 0"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="税率" prop="taxRate">
          <el-input-number
            v-model="form.taxRate"
            :min="0"
            :max="1"
            :step="0.01"
            :precision="4"
            :controls="false"
            placeholder="选填，0~1，最多 4 位小数"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="税额" prop="taxAmount">
          <el-input-number
            v-model="form.taxAmount"
            :min="0"
            :precision="6"
            :controls="false"
            placeholder="默认 0"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="含税金额">
          <el-input-number
            :model-value="grossAmount"
            :precision="6"
            :controls="false"
            disabled
            style="width: 220px"
          />
          <p class="bill-line-form__hint">自动计算：不含税金额 + 税额（后端强制含税金额=不含税+税额）。</p>
        </el-form-item>

        <el-form-item label="部门" prop="departmentId">
          <GadRefInput v-model="form.departmentId" kind="department" :company-id="props.companyId" clearable placeholder="请选择部门" style="width: 240px" />
        </el-form-item>

        <el-form-item label="成本中心编码" prop="costCenterCode">
          <el-input
            v-model="form.costCenterCode"
            maxlength="64"
            placeholder="选填，最多 64 字符"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="项目编码" prop="projectCode">
          <el-input
            v-model="form.projectCode"
            maxlength="64"
            placeholder="选填，最多 64 字符"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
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
      <div class="bill-line-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增明细' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.bill-line-form {
  padding: 0 12px;
}

.bill-line-form__alert {
  margin-bottom: 12px;
}

.bill-line-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.bill-line-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
