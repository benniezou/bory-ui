<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { newExpensePolicyVersion } from '@/api/gad/expense/policy'
import { expensePolicyStatusLabel, type ExpensePolicyVO } from '@/types/gad/expense/policy'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用政策升级新版本弹窗。
 *
 * - 仅已生效(ACTIVE)/已停用(INACTIVE)政策允许升级；后端复制当前版本生成 policyVersion+1 的草稿(DRAFT)，返回新政策 ID；
 * - 仅需填写变更原因（选填，最多 500 字符），升级后需到列表页查看/编辑新版本草稿。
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

const nextVersion = computed(() => (props.record?.policyVersion ?? 1) + 1)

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
  () => props.modelValue,
  (isVisible: boolean) => {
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
    ElMessage.warning('缺少费用政策记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法升级版本')
    return
  }
  submitting.value = true
  try {
    const newId = await newExpensePolicyVersion({
      id: props.record.id,
      companyId: props.companyId,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`已生成 v${nextVersion.value} 草稿（ID：${newId}），请在新版本上继续编辑`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '升级费用政策版本失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="升级费用政策版本"
    width="540px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="policy-version__alert"
      :title="`将复制当前政策内容生成 v${nextVersion} 草稿（DRAFT），原 v${record?.policyVersion ?? 1} 版本保留不变；新版本需另行编辑并生效。`"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="政策编码">
        <el-input :model-value="record?.policyCode ?? ''" disabled />
      </el-form-item>
      <el-form-item label="政策名称">
        <el-input :model-value="record?.policyName ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前版本">
        <el-input :model-value="`v${record?.policyVersion ?? 1}`" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="expensePolicyStatusLabel(record?.policyStatus)" disabled />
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
      <div class="policy-version__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确认升级</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.policy-version__alert {
  margin-bottom: 12px;
}

.policy-version__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
