<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { recordReportAccessAudit } from '@/api/gad/report/governance-access-audit'
import {
  ACCESS_RESULT_OPTIONS,
  ACCESS_TYPE_OPTIONS,
  isFailureReasonRequired,
  type ReportAccessAuditRecordPayload,
  type ReportAccessResult,
  type ReportAccessType
} from '@/types/gad/report/governance-access-audit'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

interface AccessAuditFormModel {
  userId: string
  reportId: string
  reportRunId: string
  accessType: ReportAccessType
  accessResult: ReportAccessResult
  dataScopeSnapshot: string
  parameterSummary: string
  clientIp: string
  userAgent: string
  failureReason: string
  accessedAt: string
  reason: string
}

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<AccessAuditFormModel>({
  userId: '',
  reportId: '',
  reportRunId: '',
  accessType: 'VIEW',
  accessResult: 'SUCCESS',
  dataScopeSnapshot: '',
  parameterSummary: '',
  clientIp: '',
  userAgent: '',
  failureReason: '',
  accessedAt: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    userId: '',
    reportId: '',
    reportRunId: '',
    accessType: 'VIEW' as ReportAccessType,
    accessResult: 'SUCCESS' as ReportAccessResult,
    dataScopeSnapshot: '',
    parameterSummary: '',
    clientIp: '',
    userAgent: '',
    failureReason: '',
    accessedAt: '',
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const JSON_MAX_LEN = 20000

function jsonError(raw: string, label: string): string | null {
  const text = raw.trim()
  if (text === '') return null
  if (text.length > JSON_MAX_LEN) return `${label}超长，最多 ${JSON_MAX_LEN} 字符`
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null) return `${label}必须是合法的 JSON`
  } catch {
    return `${label}必须是合法的 JSON`
  }
  return null
}

function optionalPositiveIdValidator(
  label: string
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback()
      return
    }
    if (!/^[1-9]\d*$/.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validateDataScopeSnapshot(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '数据权限范围快照')
  if (message) callback(new Error(message))
  else callback()
}

function validateParameterSummary(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '参数摘要')
  if (message) callback(new Error(message))
  else callback()
}

function validateFailureReason(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (isFailureReasonRequired(form.accessResult) && text === '') {
    callback(new Error('非成功访问结果必须填写失败原因'))
    return
  }
  callback()
}

const rules: FormRules = {
  userId: [{ validator: optionalPositiveIdValidator('用户ID'), trigger: 'blur' }],
  reportId: [{ validator: optionalPositiveIdValidator('报表ID'), trigger: 'blur' }],
  reportRunId: [{ validator: optionalPositiveIdValidator('报表运行ID'), trigger: 'blur' }],
  accessType: [{ required: true, message: '请选择访问类型', trigger: 'change' }],
  accessResult: [{ required: true, message: '请选择访问结果', trigger: 'change' }],
  dataScopeSnapshot: [{ validator: validateDataScopeSnapshot, trigger: 'blur' }],
  parameterSummary: [{ validator: validateParameterSummary, trigger: 'blur' }],
  clientIp: [{ max: 64, message: '客户端IP不能超过 64 个字符', trigger: 'blur' }],
  userAgent: [{ max: 500, message: '客户端标识不能超过 500 个字符', trigger: 'blur' }],
  failureReason: [
    { validator: validateFailureReason, trigger: 'blur' },
    { max: 1000, message: '失败原因不能超过 1000 个字符', trigger: 'blur' }
  ],
  reason: [{ max: 1000, message: '登记原因不能超过 1000 个字符', trigger: 'blur' }]
}

watch(
  () => [props.modelValue, props.companyId] as const,
  async ([isVisible]: [boolean, string]) => {
    if (!isVisible) return
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司信息，无法登记访问审计')
      visible.value = false
    }
  },
  { immediate: true }
)

watch(
  () => form.accessResult,
  (value: ReportAccessResult) => {
    if (!isFailureReasonRequired(value)) {
      form.failureReason = ''
      void formRef.value?.clearValidate('failureReason')
    }
  }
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
  if (props.companyId.trim() === '') {
    ElMessage.warning('缺少公司信息，无法登记访问审计')
    return
  }
  const failureRequired = isFailureReasonRequired(form.accessResult)
  if (failureRequired && form.failureReason.trim() === '') {
    ElMessage.warning('非成功访问结果必须填写失败原因')
    return
  }
  submitting.value = true
  try {
    const payload: ReportAccessAuditRecordPayload = {
      companyId: props.companyId,
      userId: form.userId.trim() || null,
      reportId: form.reportId.trim() || null,
      reportRunId: form.reportRunId.trim() || null,
      accessType: form.accessType,
      accessResult: form.accessResult,
      dataScopeSnapshot: form.dataScopeSnapshot.trim() || null,
      parameterSummary: form.parameterSummary.trim() || null,
      clientIp: form.clientIp.trim() || null,
      userAgent: form.userAgent.trim() || null,
      failureReason: failureRequired ? form.failureReason.trim() || null : null,
      accessedAt: form.accessedAt.trim() || null,
      reason: form.reason.trim() || null
    }
    const createdId = await recordReportAccessAudit(payload)
    ElMessage.success(createdId === '' ? '访问审计已登记' : `访问审计已登记（ID ${createdId}）`)
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '登记访问审计失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="登记访问审计"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="report-access-audit-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-access-audit-form__alert"
        title="访问审计记录只追加，不支持修改或删除。访问结果非成功(SUCCESS)时必须填写失败原因；用户ID留空默认当前操作人；访问时间留空默认服务端当前时间。数据权限范围快照与参数摘要选填，填写时必须是合法 JSON（最多 20000 字符）。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="访问类型" prop="accessType">
          <el-select v-model="form.accessType" style="width: 220px">
            <el-option
              v-for="item in ACCESS_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="访问结果" prop="accessResult">
          <el-select v-model="form.accessResult" style="width: 220px">
            <el-option
              v-for="item in ACCESS_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="用户" prop="userId">
          <GadRefInput v-model="form.userId" kind="user" :company-id="props.companyId" clearable placeholder="请选择用户" style="width: 260px" />
        </el-form-item>
        <el-form-item label="报表ID" prop="reportId">
          <el-input
            v-model="form.reportId"
            maxlength="19"
            placeholder="选填，数字报表定义ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="报表运行ID" prop="reportRunId">
          <el-input
            v-model="form.reportRunId"
            maxlength="19"
            placeholder="选填，数字运行记录ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="访问时间" prop="accessedAt">
          <el-date-picker
            v-model="form.accessedAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，留空为服务端当前时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="失败原因" prop="failureReason">
          <el-input
            v-model="form.failureReason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="isFailureReasonRequired(form.accessResult) ? '非成功访问结果必填' : '访问成功时无需填写'"
            :disabled="!isFailureReasonRequired(form.accessResult)"
          />
        </el-form-item>
        <el-form-item label="客户端IP" prop="clientIp">
          <el-input
            v-model="form.clientIp"
            maxlength="64"
            placeholder="选填"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="客户端标识" prop="userAgent">
          <el-input
            v-model="form.userAgent"
            type="textarea"
            :rows="2"
            maxlength="500"
            placeholder="选填，如浏览器 User-Agent"
          />
        </el-form-item>
        <el-form-item label="数据权限范围快照" prop="dataScopeSnapshot">
          <el-input
            v-model="form.dataScopeSnapshot"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-access-audit-form__json-input"
          />
        </el-form-item>
        <el-form-item label="参数摘要" prop="parameterSummary">
          <el-input
            v-model="form.parameterSummary"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-access-audit-form__json-input"
          />
        </el-form-item>
        <el-form-item label="登记原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，留空由后端记录默认原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="report-access-audit-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          确认登记
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-access-audit-form {
  padding: 0 12px;
}

.report-access-audit-form__alert {
  margin-bottom: 12px;
}

.report-access-audit-form__json-input :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
}

.report-access-audit-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
