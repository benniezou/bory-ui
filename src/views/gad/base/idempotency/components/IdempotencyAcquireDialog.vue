<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { acquireIdempotency } from '@/api/gad/base/idempotency-record'
import {
  formatResponseSnapshot,
  isRequestDigest,
  processStatusLabel,
  processStatusTagType,
  type IdempotencyAcquireVO
} from '@/types/gad/base/idempotency-record'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 占用幂等键弹窗。
 *
 * - 后端返回 IdempotencyAcquireVO：acquired=true 占用成功；replayed=true 命中已有成功记录重放；
 *   均为 false 表示已有 PROCESSING 记录，重复请求被拒绝；
 * - requestDigest 必须为 64 位十六进制 SHA-256 值；expiresAt 选填且不得早于当前时间；
 * - 结果面板直接展示返回记录关键字段与响应快照。
 */
const props = defineProps<{
  modelValue: boolean
  companyId?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  changed: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const formRef = ref<FormInstance>()
const submitting = ref(false)
const result = ref<IdempotencyAcquireVO | null>(null)
let requestSeq = 0

const form = reactive({
  idempotencyKey: '',
  businessDomain: '',
  businessType: '',
  actionCode: '',
  requestDigest: '',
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

const rules: FormRules = {
  idempotencyKey: [
    { required: true, message: '请输入幂等键', trigger: 'blur' },
    { max: 128, message: '幂等键不能超过 128 个字符', trigger: 'blur' }
  ],
  businessDomain: [
    { required: true, message: '请输入业务域', trigger: 'blur' },
    { max: 40, message: '业务域不能超过 40 个字符', trigger: 'blur' }
  ],
  businessType: [
    { required: true, message: '请输入业务对象类型', trigger: 'blur' },
    { max: 80, message: '业务对象类型不能超过 80 个字符', trigger: 'blur' }
  ],
  actionCode: [
    { required: true, message: '请输入业务动作编码', trigger: 'blur' },
    { max: 60, message: '业务动作编码不能超过 60 个字符', trigger: 'blur' }
  ],
  requestDigest: [{ validator: validateDigest, trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    idempotencyKey: '',
    businessDomain: '',
    businessType: '',
    actionCode: '',
    requestDigest: '',
    expiresAt: ''
  })
  result.value = null
}

watch(
  () => props.modelValue,
  async (isVisible: boolean) => {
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

const outcome = computed(() => {
  const value = result.value
  if (!value) return null
  if (value.acquired) {
    return {
      type: 'success' as const,
      title: '占用成功（acquired = true）',
      description: '幂等键已占用为 PROCESSING，可继续执行后续业务；完成后请调用「标记成功」或「标记失败」。'
    }
  }
  if (value.replayed) {
    return {
      type: 'warning' as const,
      title: '命中已有记录重放（replayed = true）',
      description: '同幂等键与摘要已有处理结果，本次按重放返回，未重复执行新业务。'
    }
  }
  return {
    type: 'warning' as const,
    title: '处理中，拒绝重复执行（acquired = false，replayed = false）',
    description: '同幂等键存在 PROCESSING 记录且请求摘要一致，本次既未占用也未重放，请勿重复执行业务。'
  }
})

async function submit(): Promise<void> {
  if (submitting.value) return
  const companyId = (props.companyId ?? '').trim()
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文，无法占用幂等键')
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
  result.value = null
  try {
    const response = await acquireIdempotency({
      companyId,
      idempotencyKey: form.idempotencyKey.trim(),
      businessDomain: form.businessDomain.trim(),
      businessType: form.businessType.trim(),
      actionCode: form.actionCode.trim(),
      requestDigest: form.requestDigest.trim(),
      expiresAt: form.expiresAt.trim() || null
    })
    if (seq !== requestSeq) return
    result.value = response
    emit('changed')
  } catch (error) {
    if (seq !== requestSeq) return
    ElMessage.error(errorText(error, '占用幂等键失败'))
  } finally {
    if (seq === requestSeq) submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="占用幂等键"
    width="780px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="idem-acquire">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="idem-acquire__alert"
        title="按 (公司ID, 幂等键) 占用：新键写入 PROCESSING；已有同摘要成功记录按重放返回；已有处理中记录则拒绝重复执行；摘要不同会报冲突。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="幂等键" prop="idempotencyKey">
          <el-input
            v-model="form.idempotencyKey"
            maxlength="128"
            placeholder="如 GAD-ORDER-CREATE-20261217-0001"
          />
        </el-form-item>
        <el-form-item label="业务域" prop="businessDomain">
          <el-input v-model="form.businessDomain" maxlength="40" placeholder="如 GAD" />
        </el-form-item>
        <el-form-item label="业务对象类型" prop="businessType">
          <el-input
            v-model="form.businessType"
            maxlength="80"
            placeholder="如 PURCHASE_ORDER"
          />
        </el-form-item>
        <el-form-item label="业务动作编码" prop="actionCode">
          <el-input v-model="form.actionCode" maxlength="60" placeholder="如 CREATE" />
        </el-form-item>
        <el-form-item label="请求摘要" prop="requestDigest">
          <el-input
            v-model="form.requestDigest"
            maxlength="64"
            placeholder="64 位十六进制 SHA-256 摘要"
            class="idem-acquire__mono-input"
          />
          <p class="idem-acquire__hint">必须为 64 位十六进制；提交时统一转小写，需与实际请求体摘要一致。</p>
        </el-form-item>
        <el-form-item label="过期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，不得早于当前时间"
            clearable
            style="width: 240px"
          />
        </el-form-item>
      </el-form>

      <template v-if="result && outcome">
        <el-alert
          :type="outcome.type"
          :closable="false"
          show-icon
          class="idem-acquire__result-alert"
          :title="outcome.title"
          :description="outcome.description"
        />

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="占用成功">
            {{ result.acquired ? '是' : '否' }}
          </el-descriptions-item>
          <el-descriptions-item label="重放返回">
            {{ result.replayed ? '是' : '否' }}
          </el-descriptions-item>
          <el-descriptions-item label="记录ID">
            {{ result.record.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="处理状态">
            <el-tag :type="processStatusTagType(result.record.processStatus)" size="small">
              {{ processStatusLabel(result.record.processStatus) }}
            </el-tag>
            （{{ result.record.processStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="幂等键">
            {{ result.record.idempotencyKey || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务ID">
            {{ result.record.businessId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务域">
            {{ result.record.businessDomain || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务对象类型">
            {{ result.record.businessType || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务动作编码">
            {{ result.record.actionCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ result.record.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(result.record.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="完成时间">
            {{ formatDateTime(result.record.completedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="过期时间">
            {{ formatDateTime(result.record.expiresAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="错误编码">
            {{ result.record.errorCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="请求摘要" :span="2">
            <span class="idem-acquire__mono">{{ result.record.requestDigest || '—' }}</span>
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="result.record.responseSnapshot">
          <h4 class="idem-acquire__section-title">响应快照</h4>
          <pre class="idem-acquire__pre">{{
            formatResponseSnapshot(result.record.responseSnapshot)
          }}</pre>
        </template>
        <template v-if="result.record.errorMessage">
          <h4 class="idem-acquire__section-title">错误信息</h4>
          <pre class="idem-acquire__pre">{{ result.record.errorMessage }}</pre>
        </template>
      </template>
    </div>

    <template #footer>
      <div class="idem-acquire__footer">
        <el-button @click="visible = false">关 闭</el-button>
        <el-button v-if="result" @click="resetForm">重新填写</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          占用幂等键
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.idem-acquire__alert {
  margin-bottom: 12px;
}

.idem-acquire__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.idem-acquire__mono-input :deep(.el-input__inner) {
  font-family: 'Courier New', Courier, monospace;
}

.idem-acquire__result-alert {
  margin-bottom: 12px;
}

.idem-acquire__mono {
  font-family: 'Courier New', Courier, monospace;
  word-break: break-all;
}

.idem-acquire__section-title {
  margin: 12px 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.idem-acquire__pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 200px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.idem-acquire__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
