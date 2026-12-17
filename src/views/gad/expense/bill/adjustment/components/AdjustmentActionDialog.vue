<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelExpenseAdjustment,
  confirmExpenseAdjustment,
  postExpenseAdjustment
} from '@/api/gad/expense/adjustment'
import {
  adjustmentStatusLabel,
  type ExpenseAdjustmentVO
} from '@/types/gad/expense/adjustment'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用调整单动作弹窗（确认 / 过账 / 取消）。
 *
 * - confirm：仅 DRAFT 允许，复核确认人不得为创建人本人，流转为 CONFIRMED；
 * - post：仅 CONFIRMED 允许，流转为 POSTED 终态；
 * - cancel：仅 DRAFT/CONFIRMED 允许，流转为 CANCELLED 终态；
 * - 变更原因选填，最多 500 字符，空则后端使用默认动作原因。
 */
type AdjustmentAction = 'confirm' | 'post' | 'cancel'

const props = defineProps<{
  modelValue: boolean
  action: 'confirm' | 'post' | 'cancel'
  record: ExpenseAdjustmentVO | null
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  done: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const ACTION_META: Record<
  AdjustmentAction,
  { title: string; confirmText: string; hint: string; danger: boolean }
> = {
  confirm: {
    title: '确认费用调整单',
    confirmText: '确认调整单',
    hint: '仅草稿(DRAFT)状态允许确认，复核确认人不得为调整单创建人本人；确认后状态变更为已确认(CONFIRMED)，可继续过账或取消。',
    danger: false
  },
  post: {
    title: '过账费用调整单',
    confirmText: '确认过账',
    hint: '仅已确认(CONFIRMED)状态允许过账；过账后状态变更为已过账(POSTED)终态，不可再修改或取消。',
    danger: false
  },
  cancel: {
    title: '取消费用调整单',
    confirmText: '确认取消',
    hint: '仅草稿(DRAFT)或已确认(CONFIRMED)状态允许取消；取消后状态变更为已取消(CANCELLED)终态，不可恢复。',
    danger: true
  }
}

function resolveMeta(action: AdjustmentAction): { title: string; confirmText: string; hint: string; danger: boolean } {
  return ACTION_META[action]
}

const meta = computed(() => resolveMeta(props.action))

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  reason: ''
})

const rules: FormRules = {
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => [props.modelValue, props.action] as const,
  ([isVisible]: [boolean, AdjustmentAction]) => {
    if (!isVisible) return
    form.reason = ''
    void Promise.resolve().then(() => formRef.value?.clearValidate())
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
  if (!props.record) {
    ElMessage.warning('缺少费用调整单记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法执行操作')
    return
  }
  const payload = {
    id: props.record.id,
    companyId: props.companyId,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (props.action === 'confirm') {
      await confirmExpenseAdjustment(payload)
      ElMessage.success('费用调整单已确认')
    } else if (props.action === 'post') {
      await postExpenseAdjustment(payload)
      ElMessage.success('费用调整单已过账')
    } else {
      await cancelExpenseAdjustment(payload)
      ElMessage.success('费用调整单已取消')
    }
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, `${meta.value.title}失败`))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="meta.title"
    width="540px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      :type="meta.danger ? 'warning' : 'info'"
      :closable="false"
      show-icon
      class="adjustment-action__alert"
      :title="meta.hint"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="调整单号">
        <el-input :model-value="record?.adjustmentNo ?? ''" disabled />
      </el-form-item>
      <el-form-item label="调整类型">
        <el-input :model-value="record?.adjustmentType ?? ''" disabled />
      </el-form-item>
      <el-form-item label="调整金额">
        <el-input
          :model-value="`${record?.adjustmentAmount ?? '—'} ${record?.currencyCode ?? ''}`"
          disabled
        />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="adjustmentStatusLabel(record?.adjustmentStatus)" disabled />
      </el-form-item>
      <el-form-item label="变更原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="选填，最多 500 字符"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="adjustment-action__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button :type="meta.danger ? 'danger' : 'primary'" :loading="submitting" @click="submit">
          {{ meta.confirmText }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.adjustment-action__alert {
  margin-bottom: 12px;
}

.adjustment-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
