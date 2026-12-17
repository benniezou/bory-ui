<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelAllocation,
  confirmAllocation,
  recalcAllocation
} from '@/api/gad/expense/allocation'
import {
  allocationStatusLabel,
  type AllocationVO
} from '@/types/gad/expense/allocation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊单动作弹窗（重算 / 确认 / 取消）。
 *
 * - 重算 recalc：仅 DRAFT；按明细合计刷新已分摊/未分摊金额，明细合计不得超过分摊总额；
 * - 确认 confirm：仅 DRAFT；要求至少 1 条明细、明细币种一致且合计精确等于分摊总额，确认人不得为创建人；
 * - 取消 cancel：DRAFT/CONFIRMED 可取消；变更原因选填最多 500 字符。
 */
const props = defineProps<{
  modelValue: boolean
  action: 'recalc' | 'confirm' | 'cancel'
  record: AllocationVO | null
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

const title = computed(() => {
  if (props.action === 'recalc') return '重算分摊单金额'
  if (props.action === 'confirm') return '确认分摊单'
  return '取消分摊单'
})

const hint = computed(() => {
  if (props.action === 'recalc') {
    return '重算会按当前明细金额合计刷新已分摊金额与未分摊金额；仅草稿状态允许重算，明细合计不得超过分摊总额。'
  }
  if (props.action === 'confirm') {
    return '确认要求：分摊单为草稿状态、至少 1 条分摊明细、明细币种与分摊单一致、明细分摊金额合计精确等于分摊总额；确认人不得为分摊单创建人本人。'
  }
  return '取消后分摊单不可再编辑或确认（CANCELLED 为终态）；仅草稿或已确认状态允许取消。'
})

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  reason: ''
})

const rules: FormRules = {
  reason: [{ max: 500, message: '原因不能超过 500 个字符', trigger: 'blur' }]
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => [props.modelValue, props.action, props.record] as const,
  ([isVisible]: [boolean, 'recalc' | 'confirm' | 'cancel', AllocationVO | null]) => {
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
    ElMessage.warning('缺少分摊单记录')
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
    if (props.action === 'recalc') {
      const updated = await recalcAllocation(payload)
      ElMessage.success(
        `分摊单已重算：已分摊 ${updated.allocatedAmount ?? '—'}，未分摊 ${updated.remainingAmount ?? '—'}`
      )
    } else if (props.action === 'confirm') {
      await confirmAllocation(payload)
      ElMessage.success('分摊单已确认')
    } else {
      await cancelAllocation(payload)
      ElMessage.success('分摊单已取消')
    }
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, `${title.value}失败`))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="560px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      :type="action === 'cancel' ? 'warning' : 'info'"
      :closable="false"
      show-icon
      class="action-dialog__alert"
      :title="hint"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="分摊单号">
        <el-input :model-value="record?.allocationNo ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="allocationStatusLabel(record?.allocationStatus)" disabled />
      </el-form-item>
      <el-form-item label="分摊总额 / 未分摊">
        <el-input
          :model-value="`${record?.totalAmount ?? '—'} / ${record?.remainingAmount ?? '—'} ${record?.currencyCode ?? ''}`"
          disabled
        />
      </el-form-item>
      <el-form-item label="原因" prop="reason">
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
      <div class="action-dialog__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button
          :type="action === 'cancel' ? 'danger' : 'primary'"
          :loading="submitting"
          @click="submit"
        >
          {{ title }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.action-dialog__alert {
  margin-bottom: 12px;
}

.action-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
