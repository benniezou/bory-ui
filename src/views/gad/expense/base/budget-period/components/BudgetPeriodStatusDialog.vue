<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { changeBudgetPeriodStatus } from '@/api/gad/expense/budget-period'
import {
  budgetPeriodStatusLabel,
  budgetPeriodStatusTargets,
  type BudgetPeriodStatus,
  type BudgetPeriodVO
} from '@/types/gad/expense/budget-period'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 预算期间状态变更弹窗。
 *
 * - 状态机仅支持 OPEN→CLOSED（关闭）；关闭后预算期间不可再编辑；
 * - 变更原因选填，最多 500 字符，空则后端使用默认原因。
 */
const props = defineProps<{
  modelValue: boolean
  record: BudgetPeriodVO | null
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

const formRef = ref<FormInstance>()
const submitting = ref(false)
const targetOptions = ref<BudgetPeriodStatus[]>([])

const form = reactive({
  status: '',
  reason: ''
})

const rules: FormRules = {
  status: [{ required: true, message: '请选择目标状态', trigger: 'change' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => [props.modelValue, props.record] as const,
  ([isVisible]: [boolean, BudgetPeriodVO | null]) => {
    if (!isVisible) return
    targetOptions.value = props.record
      ? budgetPeriodStatusTargets(props.record.periodStatus)
      : []
    form.status = targetOptions.value.length > 0 ? targetOptions.value[0] : ''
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
    ElMessage.warning('缺少预算期间记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法变更状态')
    return
  }
  if (form.status === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  submitting.value = true
  try {
    await changeBudgetPeriodStatus({
      id: props.record.id,
      companyId: props.companyId,
      status: form.status,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`预算期间状态已变更为「${budgetPeriodStatusLabel(form.status)}」`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '变更预算期间状态失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="关闭预算期间"
    width="520px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      class="period-status__alert"
      title="预算期间仅支持 OPEN→CLOSED（关闭）；关闭后不可再编辑，请确认期间内业务已处理完毕。"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="期间编码">
        <el-input :model-value="record?.periodCode ?? ''" disabled />
      </el-form-item>
      <el-form-item label="期间名称">
        <el-input :model-value="record?.periodName ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="budgetPeriodStatusLabel(record?.periodStatus)" disabled />
      </el-form-item>
      <el-form-item label="目标状态" prop="status">
        <el-select v-model="form.status" placeholder="请选择目标状态" style="width: 220px">
          <el-option
            v-for="item in targetOptions"
            :key="item"
            :label="budgetPeriodStatusLabel(item)"
            :value="item"
          />
        </el-select>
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
      <div class="period-status__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确认关闭</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.period-status__alert {
  margin-bottom: 12px;
}

.period-status__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
