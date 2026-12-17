<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { changeExpenseCategoryStatus } from '@/api/gad/expense/category'
import {
  expenseCategoryStatusLabel,
  expenseCategoryStatusTargets,
  type ExpenseCategoryStatus,
  type ExpenseCategoryVO
} from '@/types/gad/expense/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用分类启用 / 停用弹窗。
 *
 * - 状态机：ACTIVE↔INACTIVE；停用为目标时提示被引用（政策/费用单/明细）的分类将无法修改；
 * - 变更原因选填，最多 500 字符，空则后端使用默认原因。
 */
const props = defineProps<{
  modelValue: boolean
  record: ExpenseCategoryVO | null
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

const targetOptions = ref<ExpenseCategoryStatus[]>([])

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive({
  status: '',
  reason: ''
})

const title = computed(() => (form.status === 'INACTIVE' ? '停用费用分类' : '启用费用分类'))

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
  ([isVisible]: [boolean, ExpenseCategoryVO | null]) => {
    if (!isVisible) return
    targetOptions.value = props.record
      ? expenseCategoryStatusTargets(props.record.status)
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
    ElMessage.warning('缺少费用分类记录')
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
    await changeExpenseCategoryStatus({
      id: props.record.id,
      companyId: props.companyId,
      status: form.status,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`费用分类状态已变更为「${expenseCategoryStatusLabel(form.status)}」`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '变更费用分类状态失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="520px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      :type="form.status === 'INACTIVE' ? 'warning' : 'info'"
      :closable="false"
      show-icon
      class="category-status__alert"
      :title="
        form.status === 'INACTIVE'
          ? '停用后该分类不可用于新增费用政策/费用单/明细，且被引用的停用分类禁止修改；停用不物理删除，可重新启用。'
          : '启用后该分类可在费用政策、费用单与明细中选择使用。'
      "
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="分类编码">
        <el-input :model-value="record?.categoryCode ?? ''" disabled />
      </el-form-item>
      <el-form-item label="分类名称">
        <el-input :model-value="record?.categoryName ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前状态">
        <el-input :model-value="expenseCategoryStatusLabel(record?.status)" disabled />
      </el-form-item>
      <el-form-item label="目标状态" prop="status">
        <el-select v-model="form.status" placeholder="请选择目标状态" style="width: 220px">
          <el-option
            v-for="item in targetOptions"
            :key="item"
            :label="expenseCategoryStatusLabel(item)"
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
      <div class="category-status__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button
          :type="form.status === 'INACTIVE' ? 'warning' : 'primary'"
          :loading="submitting"
          @click="submit"
        >
          确认{{ form.status === 'INACTIVE' ? '停用' : '启用' }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.category-status__alert {
  margin-bottom: 12px;
}

.category-status__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
