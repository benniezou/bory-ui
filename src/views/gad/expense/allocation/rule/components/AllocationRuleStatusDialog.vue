<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { changeAllocationRuleStatus } from '@/api/gad/expense/allocation-rule'
import {
  allocationRuleStatusLabel,
  allocationRuleStatusTargets,
  type AllocationRuleStatus,
  type AllocationRuleVO
} from '@/types/gad/expense/allocation-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊规则状态变更弹窗。
 *
 * - 可选目标状态由当前状态的状态机决定：DRAFT→ACTIVE/INACTIVE、ACTIVE→INACTIVE、INACTIVE→ACTIVE；
 * - 状态变更原因选填（最多 500 字符），空则后端使用默认原因。
 */
const props = defineProps<{
  modelValue: boolean
  record: AllocationRuleVO | null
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
const targetOptions = ref<AllocationRuleStatus[]>([])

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
  async ([isVisible]: [boolean, AllocationRuleVO | null]) => {
    if (!isVisible) return
    form.status = ''
    form.reason = ''
    targetOptions.value = props.record
      ? allocationRuleStatusTargets(props.record.ruleStatus)
      : []
    if (targetOptions.value.length > 0) {
      form.status = targetOptions.value[0]
    }
    await Promise.resolve()
    formRef.value?.clearValidate()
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
    ElMessage.warning('缺少分摊规则记录')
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
    await changeAllocationRuleStatus({
      id: props.record.id,
      companyId: props.companyId,
      status: form.status,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`分摊规则状态已变更为「${allocationRuleStatusLabel(form.status)}」`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '变更分摊规则状态失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="变更分摊规则状态"
    width="520px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="status-dialog__alert"
      title="状态流转：草稿→已生效/已停用；已生效→已停用；已停用→已生效。仅草稿允许编辑，已生效/已停用可升级新版本。"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="规则名称">
        <el-input :model-value="record?.ruleName ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="allocationRuleStatusLabel(record?.ruleStatus)" disabled />
      </el-form-item>
      <el-form-item label="目标状态" prop="status">
        <el-select v-model="form.status" placeholder="请选择目标状态" style="width: 220px">
          <el-option
            v-for="item in targetOptions"
            :key="item"
            :label="allocationRuleStatusLabel(item)"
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
      <div class="status-dialog__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确认变更</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.status-dialog__alert {
  margin-bottom: 12px;
}

.status-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
