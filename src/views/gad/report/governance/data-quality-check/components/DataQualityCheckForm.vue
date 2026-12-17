<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { recordReportDataQualityCheck } from '@/api/gad/report/governance-data-quality-check'
import {
  CHECK_RESULT_OPTIONS,
  CHECK_TYPE_OPTIONS,
  type ReportDataQualityCheckRecordPayload,
  type ReportDataQualityCheckResult,
  type ReportDataQualityCheckType
} from '@/types/gad/report/governance-data-quality-check'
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

interface DataQualityCheckFormModel {
  sourceDomain: string
  datasetId: string
  checkType: ReportDataQualityCheckType
  checkDescription: string
  expectedValue: string
  actualValue: string
  affectedCount: number | null
  checkResult: ReportDataQualityCheckResult
  checkDetails: string
  checkedAt: string
  reason: string
}

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<DataQualityCheckFormModel>({
  sourceDomain: '',
  datasetId: '',
  checkType: 'COMPLETENESS',
  checkDescription: '',
  expectedValue: '',
  actualValue: '',
  affectedCount: 0,
  checkResult: 'PASS',
  checkDetails: '',
  checkedAt: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    sourceDomain: '',
    datasetId: '',
    checkType: 'COMPLETENESS' as ReportDataQualityCheckType,
    checkDescription: '',
    expectedValue: '',
    actualValue: '',
    affectedCount: 0,
    checkResult: 'PASS' as ReportDataQualityCheckResult,
    checkDetails: '',
    checkedAt: '',
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const JSON_MAX_LEN = 20000

function checkDetailsError(raw: string): string | null {
  const text = raw.trim()
  if (text === '') return null
  if (text.length > JSON_MAX_LEN) return `检查明细超长，最多 ${JSON_MAX_LEN} 字符`
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null) return '检查明细必须是合法的 JSON'
  } catch {
    return '检查明细必须是合法的 JSON'
  }
  return null
}

function validateCheckDetails(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = checkDetailsError(value ?? '')
  if (message) callback(new Error(message))
  else callback()
}

function validateDatasetId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^[1-9]\d*$/.test(text)) {
    callback(new Error('数据集ID必须为正整数'))
    return
  }
  callback()
}

function validateAffectedCount(
  _rule: unknown,
  value: number | null | undefined,
  callback: (error?: string | Error) => void
): void {
  if (value === null || value === undefined) {
    callback(new Error('请输入影响数量'))
    return
  }
  if (!Number.isInteger(value) || value < 0) {
    callback(new Error('影响数量必须为非负整数'))
    return
  }
  callback()
}

const rules: FormRules = {
  sourceDomain: [
    { required: true, message: '请输入来源业务域', trigger: 'blur' },
    { max: 32, message: '来源业务域不能超过 32 个字符', trigger: 'blur' }
  ],
  datasetId: [{ validator: validateDatasetId, trigger: 'blur' }],
  checkType: [{ required: true, message: '请选择检查类型', trigger: 'change' }],
  checkDescription: [
    { required: true, message: '请输入检查描述', trigger: 'blur' },
    { max: 2000, message: '检查描述不能超过 2000 个字符', trigger: 'blur' }
  ],
  expectedValue: [{ max: 500, message: '预期值不能超过 500 个字符', trigger: 'blur' }],
  actualValue: [{ max: 500, message: '实际值不能超过 500 个字符', trigger: 'blur' }],
  affectedCount: [{ validator: validateAffectedCount, trigger: 'change' }],
  checkResult: [{ required: true, message: '请选择检查结果', trigger: 'change' }],
  checkDetails: [{ validator: validateCheckDetails, trigger: 'blur' }],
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
      ElMessage.warning('缺少公司上下文，无法登记数据质量检查')
      visible.value = false
    }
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
  if (props.companyId.trim() === '') {
    ElMessage.warning('缺少公司上下文，无法登记数据质量检查')
    return
  }
  if (
    form.affectedCount === null
    || !Number.isInteger(form.affectedCount)
    || form.affectedCount < 0
  ) {
    ElMessage.warning('影响数量必须为非负整数')
    return
  }
  submitting.value = true
  try {
    const payload: ReportDataQualityCheckRecordPayload = {
      companyId: props.companyId,
      sourceDomain: form.sourceDomain.trim(),
      datasetId: form.datasetId.trim() || null,
      checkType: form.checkType,
      checkDescription: form.checkDescription.trim(),
      expectedValue: form.expectedValue.trim() || null,
      actualValue: form.actualValue.trim() || null,
      affectedCount: form.affectedCount,
      checkResult: form.checkResult,
      checkDetails: form.checkDetails.trim() || null,
      checkedAt: form.checkedAt.trim() || null,
      reason: form.reason.trim() || null
    }
    const createdId = await recordReportDataQualityCheck(payload)
    ElMessage.success(createdId === '' ? '数据质量检查已登记' : `数据质量检查已登记（ID ${createdId}）`)
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '登记数据质量检查失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="登记数据质量检查"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="report-dqc-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-dqc-form__alert"
        title="检查编号由服务端自动生成，前端不可填写；检查记录只登记，不支持修改或删除。引用数据集选填，填写时须存在且为集团公共或同公司；检查时间留空默认服务端当前时间；检查明细选填，填写时必须是合法 JSON（最多 20000 字符）。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="来源业务域" prop="sourceDomain">
          <el-input
            v-model="form.sourceDomain"
            maxlength="32"
            placeholder="必填，如 GAD-01"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="数据集ID" prop="datasetId">
          <el-input
            v-model="form.datasetId"
            maxlength="19"
            placeholder="选填，数字数据集ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="检查类型" prop="checkType">
          <el-select v-model="form.checkType" style="width: 220px">
            <el-option
              v-for="item in CHECK_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查结果" prop="checkResult">
          <el-select v-model="form.checkResult" style="width: 220px">
            <el-option
              v-for="item in CHECK_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查描述" prop="checkDescription">
          <el-input
            v-model="form.checkDescription"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="必填，描述检查内容与口径"
          />
        </el-form-item>
        <el-form-item label="预期值" prop="expectedValue">
          <el-input
            v-model="form.expectedValue"
            maxlength="500"
            placeholder="选填，如 0 或 100%"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="实际值" prop="actualValue">
          <el-input
            v-model="form.actualValue"
            maxlength="500"
            placeholder="选填，如 3 或 98.5%"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="影响数量" prop="affectedCount">
          <el-input-number
            v-model="form.affectedCount"
            :min="0"
            :step="1"
            :precision="0"
            step-strictly
            controls-position="right"
            style="width: 160px"
          />
        </el-form-item>
        <el-form-item label="检查时间" prop="checkedAt">
          <el-date-picker
            v-model="form.checkedAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，留空为服务端当前时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="检查明细" prop="checkDetails">
          <el-input
            v-model="form.checkDetails"
            type="textarea"
            :rows="4"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-dqc-form__json-input"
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
      <div class="report-dqc-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          确认登记
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-dqc-form {
  padding: 0 12px;
}

.report-dqc-form__alert {
  margin-bottom: 12px;
}

.report-dqc-form__json-input :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
}

.report-dqc-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
