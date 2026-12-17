<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { completeIdempotency } from '@/api/gad/base/idempotency-record'
import {
  isRequestDigest,
  validateResponseSnapshot
} from '@/types/gad/base/idempotency-record'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 标记幂等记录成功（complete）弹窗。
 *
 * - 仅 PROCESSING 记录可完成，requestDigest 必须与原占用摘要一致；
 * - businessId 选填数字；responseSnapshot 选填，非空时必须为合法且非 null 的 JSON；
 * - expiresAt 留空表示保留原过期时间，填写则不得早于当前时间。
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
  businessId: '',
  responseSnapshot: '',
  expiresAt: ''
})

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function isPastDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return false
  const time = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6])
  ).getTime()
  return time < Date.now()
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

function validateBusinessId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text !== '' && !/^\d+$/.test(text)) {
    callback(new Error('业务ID必须为数字'))
    return
  }
  callback()
}

function validateSnapshot(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const error = validateResponseSnapshot(value ?? '')
  if (error) {
    callback(new Error(error))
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
  businessId: [{ validator: validateBusinessId, trigger: 'blur' }],
  responseSnapshot: [{ validator: validateSnapshot, trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    idempotencyKey: props.presetKey ?? '',
    requestDigest: props.presetDigest ?? '',
    businessId: '',
    responseSnapshot: '',
    expiresAt: ''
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

function formatSnapshotText(): void {
  const text = form.responseSnapshot.trim()
  if (text === '') {
    ElMessage.warning('响应快照为空，无需格式化')
    return
  }
  const error = validateResponseSnapshot(text)
  if (error) {
    ElMessage.warning(error)
    return
  }
  form.responseSnapshot = JSON.stringify(JSON.parse(text), null, 2)
}

async function submit(): Promise<void> {
  if (submitting.value) return
  const companyId = (props.companyId ?? '').trim()
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文，无法标记幂等记录成功')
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
  if (form.expiresAt.trim() !== '' && isPastDateTime(form.expiresAt)) {
    ElMessage.warning('过期时间不能早于当前时间')
    return
  }
  const seq = requestSeq + 1
  requestSeq = seq
  submitting.value = true
  try {
    await completeIdempotency({
      companyId,
      idempotencyKey: form.idempotencyKey.trim(),
      requestDigest: form.requestDigest.trim(),
      businessId: form.businessId.trim() || null,
      responseSnapshot: form.responseSnapshot.trim() || null,
      expiresAt: form.expiresAt.trim() || null
    })
    if (seq !== requestSeq) return
    ElMessage.success('幂等记录已标记为成功（SUCCESS）')
    emit('saved')
    visible.value = false
  } catch (error) {
    if (seq !== requestSeq) return
    ElMessage.error(errorText(error, '标记幂等记录成功失败'))
  } finally {
    if (seq === requestSeq) submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="标记幂等记录成功"
    width="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="idem-complete">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="idem-complete__alert"
        title="仅 PROCESSING 记录可置为 SUCCESS；requestDigest 必须与原占用摘要一致；响应快照非空时必须是合法且非 null 的 JSON；过期时间留空则保留原值。"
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
            class="idem-complete__mono-input"
          />
        </el-form-item>
        <el-form-item label="业务ID" prop="businessId">
          <el-input v-model="form.businessId" maxlength="19" placeholder="选填，数字业务ID" />
        </el-form-item>
        <el-form-item label="响应快照" prop="responseSnapshot">
          <el-input
            v-model="form.responseSnapshot"
            type="textarea"
            :rows="7"
            placeholder='选填，合法且非 null 的 JSON，如 {"orderId":"1001","status":"CREATED"}'
            class="idem-complete__mono-input"
          />
          <div class="idem-complete__snapshot-actions">
            <el-button link type="primary" size="small" @click="formatSnapshotText">
              格式化 JSON
            </el-button>
            <span class="idem-complete__hint">留空表示不写入响应快照；非空须能解析为 JSON 且不能为 null。</span>
          </div>
        </el-form-item>
        <el-form-item label="过期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，留空保留原值"
            clearable
            style="width: 240px"
          />
          <p class="idem-complete__hint idem-complete__hint--block">
            填写时不得早于当前时间；不填写则保留记录原过期时间。
          </p>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="idem-complete__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          标记成功
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.idem-complete__alert {
  margin-bottom: 12px;
}

.idem-complete__mono-input :deep(.el-input__inner),
.idem-complete__mono-input :deep(.el-textarea__inner) {
  font-family: 'Courier New', Courier, monospace;
}

.idem-complete__snapshot-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-top: 4px;
}

.idem-complete__hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.idem-complete__hint--block {
  margin: 4px 0 0;
  width: 100%;
}

.idem-complete__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
