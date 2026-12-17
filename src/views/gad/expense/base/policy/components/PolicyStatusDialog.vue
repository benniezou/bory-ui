<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { changeExpensePolicyStatus } from '@/api/gad/expense/policy'
import {
  expensePolicyStatusLabel,
  expensePolicyStatusTargets,
  type ExpensePolicyStatus,
  type ExpensePolicyVO
} from '@/types/gad/expense/policy'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用政策状态变更弹窗。
 *
 * - 状态机：DRAFT→ACTIVE（生效）；ACTIVE→INACTIVE（停用）；INACTIVE→ACTIVE（启用）；
 * - 变更原因选填，最多 500 字符，空则后端使用默认原因。
 */
const props = defineProps<{
  modelValue: boolean
  record: ExpensePolicyVO | null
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

const targetOptions = ref<ExpensePolicyStatus[]>([])

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  status: '',
  reason: ''
})

function statusActionText(status?: string | null): string {
  if (status === 'DRAFT') return '生效'
  if (status === 'ACTIVE') return '停用'
  if (status === 'INACTIVE') return '启用'
  return '状态变更'
}

const title = computed(() => {
  const action = statusActionText(form.status)
  if (form.status === 'ACTIVE' && props.record?.policyStatus === 'INACTIVE') return '启用费用政策'
  return `${action}费用政策`
})

const confirmText = computed(() => {
  const action = statusActionText(form.status)
  return `确认${action}`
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
  ([isVisible]: [boolean, ExpensePolicyVO | null]) => {
    if (!isVisible) return
    targetOptions.value = props.record
      ? expensePolicyStatusTargets(props.record.policyStatus)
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
    ElMessage.warning('缺少费用政策记录')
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
    await changeExpensePolicyStatus({
      id: props.record.id,
      companyId: props.companyId,
      status: form.status,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`费用政策状态已变更为「${expensePolicyStatusLabel(form.status)}」`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '变更费用政策状态失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="540px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      :type="form.status === 'INACTIVE' ? 'warning' : 'info'"
      :closable="false"
      show-icon
      class="policy-status__alert"
      :title="
        form.status === 'ACTIVE'
          ? '生效后政策不可再编辑，如需调整请通过「升级版本」生成新版本草稿；已停用的政策可重新启用。'
          : '停用后政策不再生效，不可编辑；可重新启用，或通过「升级版本」生成新版本草稿。'
      "
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="政策编码">
        <el-input :model-value="record?.policyCode ?? ''" disabled />
      </el-form-item>
      <el-form-item label="政策名称">
        <el-input :model-value="record?.policyName ?? ''" disabled />
      </el-form-item>
      <el-form-item label="政策版本">
        <el-input :model-value="`v${record?.policyVersion ?? 1}`" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="expensePolicyStatusLabel(record?.policyStatus)" disabled />
      </el-form-item>
      <el-form-item label="目标状态" prop="status">
        <el-select v-model="form.status" placeholder="请选择目标状态" style="width: 220px">
          <el-option
            v-for="item in targetOptions"
            :key="item"
            :label="expensePolicyStatusLabel(item)"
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
      <div class="policy-status__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button
          :type="form.status === 'INACTIVE' ? 'warning' : 'primary'"
          :loading="submitting"
          @click="submit"
        >
          {{ confirmText }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.policy-status__alert {
  margin-bottom: 12px;
}

.policy-status__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
