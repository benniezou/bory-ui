<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createReportMetric,
  getReportMetric,
  updateReportMetric
} from '@/api/gad/report/catalog-metric'
import {
  CURRENCY_MODE_OPTIONS,
  METRIC_SCOPE_OPTIONS,
  METRIC_TYPE_OPTIONS,
  type ReportCurrencyMode,
  type ReportMetricScopeType,
  type ReportMetricType,
  type ReportMetricUpsertPayload
} from '@/types/gad/report/catalog-metric'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  recordId?: string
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

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑指标' : '新增指标'))

interface MetricFormModel {
  scopeType: ReportMetricScopeType
  metricCode: string
  metricName: string
  metricDomain: string
  metricType: ReportMetricType
  datasetId: string
  expressionConfig: string
  unitName: string
  precisionScale: number
  currencyMode: ReportCurrencyMode | ''
  metricDescription: string
  metricVersion: number | null
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const loadedCompanyId = ref<string | null>(null)
let detailSeq = 0

const form = reactive<MetricFormModel>({
  scopeType: 'COMPANY',
  metricCode: '',
  metricName: '',
  metricDomain: '',
  metricType: 'SUM',
  datasetId: '',
  expressionConfig: '',
  unitName: '',
  precisionScale: 2,
  currencyMode: 'NONE',
  metricDescription: '',
  metricVersion: null,
  reason: ''
})

function resetForm(): void {
  loadedCompanyId.value = null
  Object.assign(form, {
    scopeType: 'COMPANY' as ReportMetricScopeType,
    metricCode: '',
    metricName: '',
    metricDomain: '',
    metricType: 'SUM' as ReportMetricType,
    datasetId: '',
    expressionConfig: '',
    unitName: '',
    precisionScale: 2,
    currencyMode: 'NONE' as ReportCurrencyMode | '',
    metricDescription: '',
    metricVersion: null,
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const JSON_MAX_LEN = 20000
const SQL_KEYWORD_PATTERN = /(?<![A-Za-z0-9_])(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|UNION|EXEC|EXECUTE|GRANT|REVOKE|MERGE|REPLACE|CALL)(?![A-Za-z0-9_])/i

function expressionConfigError(raw: string): string | null {
  const text = raw.trim()
  if (text === '') return '指标表达式配置不能为空'
  if (text.length > JSON_MAX_LEN) return `指标表达式配置超长，最多 ${JSON_MAX_LEN} 字符`
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return '指标表达式配置必须是合法的 JSON'
  }
  if (parsed === null || typeof parsed !== 'object') {
    return '指标表达式配置必须是 JSON 对象或数组'
  }
  if (Array.isArray(parsed) && parsed.length === 0) {
    return '指标表达式配置不能为空'
  }
  if (!Array.isArray(parsed) && Object.keys(parsed as Record<string, unknown>).length === 0) {
    return '指标表达式配置不能为空'
  }
  if (text.includes(';')) return '指标表达式配置不允许包含分号'
  if (text.includes('--') || text.includes('/*') || text.includes('*/')) {
    return '指标表达式配置不允许包含 SQL 注释'
  }
  const matched = SQL_KEYWORD_PATTERN.exec(text)
  if (matched) {
    return `指标表达式配置不允许包含 SQL 关键字：${matched[1].toUpperCase()}`
  }
  return null
}

function validateExpressionConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = expressionConfigError(value ?? '')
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
    callback(new Error('请输入引用数据集ID'))
    return
  }
  if (!/^[1-9]\d*$/.test(text)) {
    callback(new Error('引用数据集ID必须为正整数'))
    return
  }
  callback()
}

const rules: FormRules = {
  scopeType: [{ required: true, message: '请选择归属范围', trigger: 'change' }],
  metricCode: [
    { required: true, message: '请输入指标编码', trigger: 'blur' },
    { max: 64, message: '指标编码不能超过 64 个字符', trigger: 'blur' }
  ],
  metricName: [
    { required: true, message: '请输入指标名称', trigger: 'blur' },
    { max: 128, message: '指标名称不能超过 128 个字符', trigger: 'blur' }
  ],
  metricDomain: [
    { required: true, message: '请输入指标业务域', trigger: 'blur' },
    { max: 32, message: '指标业务域不能超过 32 个字符', trigger: 'blur' }
  ],
  metricType: [{ required: true, message: '请选择指标类型', trigger: 'change' }],
  datasetId: [{ validator: validateDatasetId, trigger: 'blur' }],
  expressionConfig: [{ validator: validateExpressionConfig, trigger: 'blur' }],
  unitName: [{ max: 32, message: '指标单位不能超过 32 个字符', trigger: 'blur' }],
  precisionScale: [
    { required: true, message: '请输入展示精度', trigger: 'change' },
    { type: 'number', min: 0, max: 10, message: '展示精度必须在 0 到 10 之间', trigger: 'change' }
  ],
  metricDescription: [{ max: 1000, message: '指标说明不能超过 1000 个字符', trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少指标ID')
  }
  if (props.companyId.trim() === '') {
    throw new Error('缺少公司上下文，无法加载指标详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getReportMetric(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    loadedCompanyId.value = detail.companyId ?? null
    Object.assign(form, {
      scopeType: (detail.scopeType || 'COMPANY') as ReportMetricScopeType,
      metricCode: detail.metricCode ?? '',
      metricName: detail.metricName ?? '',
      metricDomain: detail.metricDomain ?? '',
      metricType: (detail.metricType || 'SUM') as ReportMetricType,
      datasetId: detail.datasetId ?? '',
      expressionConfig: detail.expressionConfig ?? '',
      unitName: detail.unitName ?? '',
      precisionScale: detail.precisionScale ?? 2,
      currencyMode: (detail.currencyMode || '') as ReportCurrencyMode | '',
      metricDescription: detail.metricDescription ?? '',
      metricVersion: detail.metricVersion ?? 1,
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '指标详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.recordId, props.companyId] as const,
  async (
    [isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string]
  ) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司上下文，无法保存指标')
      visible.value = false
      return
    }
    if (mode === 'edit') {
      await loadEditDetail()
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
  const scopeType = form.scopeType
  const targetCompanyId = scopeType === 'GROUP'
    ? null
    : isEdit.value
      ? loadedCompanyId.value
      : props.companyId
  if (scopeType === 'COMPANY' && (targetCompanyId === null || targetCompanyId.trim() === '')) {
    ElMessage.warning('缺少公司上下文，无法保存公司专属指标')
    return
  }
  if (!Number.isInteger(form.precisionScale) || form.precisionScale < 0 || form.precisionScale > 10) {
    ElMessage.warning('展示精度必须在 0 到 10 之间')
    return
  }
  submitting.value = true
  try {
    const payload: ReportMetricUpsertPayload = {
      scopeType,
      companyId: targetCompanyId,
      metricCode: form.metricCode.trim(),
      metricName: form.metricName.trim(),
      metricDomain: form.metricDomain.trim(),
      metricType: form.metricType,
      datasetId: form.datasetId.trim(),
      expressionConfig: form.expressionConfig.trim(),
      unitName: form.unitName.trim() || null,
      precisionScale: form.precisionScale,
      currencyMode: form.currencyMode || 'NONE',
      metricDescription: form.metricDescription.trim() || null,
      metricVersion: isEdit.value ? form.metricVersion : null,
      reason: form.reason.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少指标ID')
      await updateReportMetric(props.recordId, payload)
      ElMessage.success('指标已更新')
    } else {
      await createReportMetric(payload)
      ElMessage.success('指标已创建并生效')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存指标失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="740px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="report-metric-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-metric-form__alert"
        title="指标编码与归属范围创建后不可修改；表达式配置必须是合法的非空 JSON 对象或数组（最多 20000 字符），且不允许包含分号、SQL 注释或 SQL 关键字。保存时后端递增指标版本，编辑提交会校验版本一致性。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="归属范围" prop="scopeType">
          <el-select v-model="form.scopeType" :disabled="isEdit" style="width: 220px">
            <el-option
              v-for="item in METRIC_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="指标编码" prop="metricCode">
          <el-input
            v-model="form.metricCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="请输入指标编码（同归属范围唯一）"
          />
        </el-form-item>
        <el-form-item label="指标名称" prop="metricName">
          <el-input v-model="form.metricName" maxlength="128" placeholder="请输入指标名称" />
        </el-form-item>
        <el-form-item label="指标业务域" prop="metricDomain">
          <el-input
            v-model="form.metricDomain"
            maxlength="32"
            placeholder="请输入指标业务域，如 GAD-01"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="指标类型" prop="metricType">
          <el-select v-model="form.metricType" style="width: 220px">
            <el-option
              v-for="item in METRIC_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="引用数据集ID" prop="datasetId">
          <el-input
            v-model="form.datasetId"
            maxlength="19"
            placeholder="必填，数字数据集ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="表达式配置" prop="expressionConfig">
          <el-input
            v-model="form.expressionConfig"
            type="textarea"
            :rows="6"
            maxlength="20000"
            placeholder='必填，例如 {"field":"amount","aggregation":"SUM"}'
            class="report-metric-form__json-input"
          />
        </el-form-item>
        <el-form-item label="指标单位" prop="unitName">
          <el-input
            v-model="form.unitName"
            maxlength="32"
            placeholder="选填，如 元/件/百分比"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="展示精度" prop="precisionScale">
          <el-input-number
            v-model="form.precisionScale"
            :min="0"
            :max="10"
            :step="1"
            step-strictly
            controls-position="right"
            style="width: 160px"
          />
        </el-form-item>
        <el-form-item label="币种模式" prop="currencyMode">
          <el-select v-model="form.currencyMode" clearable placeholder="不设置" style="width: 220px">
            <el-option
              v-for="item in CURRENCY_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="指标说明" prop="metricDescription">
          <el-input
            v-model="form.metricDescription"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="指标版本">
          <span>{{ isEdit ? `V${form.metricVersion ?? 1}` : '创建后自动为 V1' }}</span>
        </el-form-item>
        <el-form-item label="操作原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，记录本次操作原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="report-metric-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增指标' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-metric-form {
  padding: 0 12px;
}

.report-metric-form__alert {
  margin-bottom: 12px;
}

.report-metric-form__json-input :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
}

.report-metric-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
