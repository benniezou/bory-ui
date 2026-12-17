<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createAllocation,
  getAllocation,
  updateAllocation
} from '@/api/gad/expense/allocation'
import type { AllocationVO } from '@/types/gad/expense/allocation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用分摊单新增 / 编辑抽屉。
 *
 * - 新建：分摊单号由后端发号（不提交）；来源费用单必填（须同公司且已确认/已过账/已关闭，币种须一致）；
 *   分摊日期必填；币种必填 3 位字母；分摊总额必填>0 且最多 6 位小数；
 * - 编辑：仅 DRAFT 可改，来源费用单不可变更（输入框禁用并沿用原值），分摊总额不得小于已录入明细合计。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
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
const title = computed(() => (isEdit.value ? '编辑分摊单' : '新增分摊单'))

interface AllocationFormModel {
  sourceExpenseId: string
  ruleId: string
  allocationDate: string
  currencyCode: string
  totalAmount: number | undefined
  allocationRemark: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<AllocationVO | null>(null)
let detailSeq = 0

const form = reactive<AllocationFormModel>({
  sourceExpenseId: '',
  ruleId: '',
  allocationDate: '',
  currencyCode: '',
  totalAmount: undefined,
  allocationRemark: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    sourceExpenseId: '',
    ruleId: '',
    allocationDate: '',
    currencyCode: '',
    totalAmount: undefined,
    allocationRemark: '',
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

const rules: FormRules = {
  sourceExpenseId: [
    { required: true, message: '请输入来源费用单ID', trigger: 'blur' },
    { pattern: /^\d+$/, message: '来源费用单ID必须为数字', trigger: 'blur' }
  ],
  allocationDate: [{ required: true, message: '请选择分摊日期', trigger: 'change' }],
  currencyCode: [{ validator: validateCurrency, trigger: 'blur' }],
  totalAmount: [{ required: true, message: '请输入分摊总额', trigger: 'blur' }],
  allocationRemark: [{ max: 1000, message: '分摊说明不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.allocationId) {
    throw new Error('编辑模式缺少分摊单 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getAllocation(props.allocationId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      sourceExpenseId: detail.sourceExpenseId ?? '',
      ruleId: detail.ruleId ?? '',
      allocationDate: detail.allocationDate ?? '',
      currencyCode: detail.currencyCode ?? '',
      totalAmount:
        detail.totalAmount === null || detail.totalAmount === undefined
          ? undefined
          : Number(detail.totalAmount),
      allocationRemark: detail.allocationRemark ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '分摊单详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.allocationId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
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
    ElMessage.warning('缺少公司上下文，无法保存分摊单')
    return
  }
  if (form.totalAmount === undefined || form.totalAmount === null) {
    ElMessage.warning('请输入分摊总额')
    return
  }
  if (!Number.isFinite(form.totalAmount) || form.totalAmount <= 0) {
    ElMessage.warning('分摊总额必须大于 0')
    return
  }
  const currencyCode = form.currencyCode.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    ElMessage.warning('币种必须为 3 位字母代码，如 CNY')
    return
  }
  const payload = {
    companyId: props.companyId,
    sourceExpenseId: form.sourceExpenseId.trim(),
    ruleId: form.ruleId.trim() || null,
    allocationDate: form.allocationDate,
    currencyCode,
    totalAmount: form.totalAmount,
    allocationRemark: form.allocationRemark.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.allocationId) throw new Error('缺少分摊单 ID')
      await updateAllocation(props.allocationId, payload)
      ElMessage.success('分摊单已更新')
    } else {
      const newId = await createAllocation(payload)
      ElMessage.success(`分摊单已创建（ID：${newId}），请继续维护分摊明细`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存分摊单失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="allocation-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="allocation-form__alert"
        title="分摊单号由系统自动生成；来源费用单须同公司且状态为已确认/已过账/已关闭，分摊币种须与来源费用单一致；仅草稿状态可编辑，确认人不得为创建人本人。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="来源费用单ID" prop="sourceExpenseId">
          <el-input
            v-model="form.sourceExpenseId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="已确认/已过账/已关闭的费用单数字ID"
            style="width: 280px"
          />
          <p v-if="isEdit" class="allocation-form__hint">来源费用单创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="分摊规则ID" prop="ruleId">
          <el-input
            v-model="form.ruleId"
            maxlength="19"
            placeholder="选填，同公司分摊规则数字ID"
            style="width: 280px"
          />
          <p class="allocation-form__hint">指定分摊规则时后端会记录该规则的当前版本号快照。</p>
        </el-form-item>

        <el-form-item label="分摊日期" prop="allocationDate">
          <el-date-picker
            v-model="form.allocationDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择分摊日期"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="币种" prop="currencyCode">
          <el-input
            v-model="form.currencyCode"
            maxlength="3"
            placeholder="3 位字母，如 CNY"
            style="width: 160px"
          />
          <p class="allocation-form__hint">必须与来源费用单币种一致。</p>
        </el-form-item>

        <el-form-item label="分摊总额" prop="totalAmount">
          <el-input-number
            v-model="form.totalAmount"
            :min="0.000001"
            :step="100"
            :precision="6"
            controls-position="right"
            placeholder="必须大于 0，最多 6 位小数"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="分摊说明" prop="allocationRemark">
          <el-input
            v-model="form.allocationRemark"
            type="textarea"
            :rows="3"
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
            placeholder="选填，记录本次变更原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="allocation-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增分摊单' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.allocation-form {
  padding: 0 12px;
}

.allocation-form__alert {
  margin-bottom: 12px;
}

.allocation-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.allocation-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
