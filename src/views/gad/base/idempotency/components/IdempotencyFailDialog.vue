<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { failIdempotency } from '@/api/gad/base/idempotency-record'
import { isRequestDigest } from '@/types/gad/base/idempotency-record'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 标记幂等记录失败（fail）弹窗。
 *
 * - 仅 PROCESSING 记录可置为 FAILED，requestDigest 必须与原占用摘要一致；
 * - errorCode 选填（≤80），errorMessage 必填（≤1000）；
 * - 失败后后端会清空响应快照并记录完成时间。
 */
const props = defineProps<{
  modelValue: boolean
  companyId?: string
  presetKey?: string
  presetDigest?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const formRef = ref<FormInstance>()
const submitting = ref(false)
let requestSeq = 0

const form = reactive({
  idempotencyKey: '',
  requestDigest: '',
  errorCode: '',
  errorMessage: ''
})

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateDigest(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入请求摘要'))
    return
  }
  if (!isRequestDigest(text)) {
    callback(new Error('请求摘要必须为 64 位十六进制字符串（SHA-256）'))
    return
  }
  callback()
}

const rules: FormRules = {
  idempotencyKey: [
    { required: true, message: '请输入幂等键', trigger: 'blur' },
    { max: 128, message: '幂等键不能超过 128 个字符', trigger: 'blur' }
  ],
  requestDigest: [{ validator: validateDigest, trigger: 'blur' }],
  errorCode: [{ max: 80, message: '错误编码不能超过 80 个字符', trigger: 'blur' }],
  errorMessage: [
    { required: true, message: '请输入错误信息', trigger: 'blur' },
    { max: 1000, message: '错误信息不能超过 1000 个字符', trigger: 'blur' }
  ]
}

function resetForm(): void {
  Object.assign(form, {
    idempotencyKey: props.presetKey ?? '',
    requestDigest: props.presetDigest ?? '',
    errorCode: '',
    errorMessage: ''
  })
}

watch(
  () => [props.modelValue, props.presetKey, props.presetDigest] as const,
  async ([isVisible]: [boolean, string | undefined, string | undefined]) => {
    if (!isVisible) {
      requestSeq += 1
      submitting.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const companyId = (props.companyId ?? '').trim()
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文，无法标记幂等记录失败')
    return
  }
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const seq = requestSeq + 1
  requestSeq = seq
  submitting.value = true
  try {
    await failIdempotency({
      companyId,
      idempotencyKey: form.idempotencyKey.trim(),
      requestDigest: form.requestDigest.trim(),
      errorCode: form.errorCode.trim() || null,
      errorMessage: form.errorMessage.trim()
    })
    if (seq !== requestSeq) return
    ElMessage.success('幂等记录已标记为失败（FAILED）')
    emit('saved')
    visible.value = false
  } catch (error) {
    if (seq !== requestSeq) return
    ElMessage.error(errorText(error, '标记幂等记录失败失败'))
  } finally {
    if (seq === requestSeq) submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="标记幂等记录失败"
    width="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="idem-fail">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="idem-fail__alert"
        title="仅 PROCESSING 记录可置为 FAILED；requestDigest 必须与原占用摘要一致；失败后后端清空响应快照并记录错误编码、错误信息与完成时间。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="幂等键" prop="idempotencyKey">
          <el-input
            v-model="form.idempotencyKey"
            maxlength="128"
            placeholder="与占用时一致的幂等键"
          />
        </el-form-item>
        <el-form-item label="请求摘要" prop="requestDigest">
          <el-input
            v-model="form.requestDigest"
            maxlength="64"
            placeholder="64 位十六进制 SHA-256 摘要"
            class="idem-fail__mono-input"
          />
        </el-form-item>
        <el-form-item label="错误编码" prop="errorCode">
          <el-input
            v-model="form.errorCode"
            maxlength="80"
            placeholder="选填，如 ORDER_VALIDATE_FAILED"
          />
        </el-form-item>
        <el-form-item label="错误信息" prop="errorMessage">
          <el-input
            v-model="form.errorMessage"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="必填，失败原因说明（≤1000 字符）"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="idem-fail__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="danger" :loading="submitting" @click="submit">
          标记失败
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.idem-fail__alert {
  margin-bottom: 12px;
}

.idem-fail__mono-input :deep(.el-input__inner) {
  font-family: 'Courier New', Courier, monospace;
}

.idem-fail__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
