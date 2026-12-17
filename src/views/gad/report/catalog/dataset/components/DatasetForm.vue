<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createReportDataset,
  getReportDataset,
  updateReportDataset
} from '@/api/gad/report/catalog-dataset'
import {
  DATASET_SCOPE_OPTIONS,
  DATASET_TYPE_OPTIONS,
  REFRESH_MODE_OPTIONS,
  type ReportDatasetScopeType,
  type ReportDatasetType,
  type ReportDatasetUpsertPayload,
  type ReportRefreshMode
} from '@/types/gad/report/catalog-dataset'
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
const title = computed(() => (isEdit.value ? '编辑报表数据集' : '新增报表数据集'))

interface DatasetFormModel {
  scopeType: ReportDatasetScopeType
  datasetCode: string
  datasetName: string
  sourceDomain: string
  datasetType: ReportDatasetType
  queryTemplate: string
  fieldConfig: string
  filterConfig: string
  permissionConfig: string
  refreshMode: ReportRefreshMode
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const loadedCompanyId = ref<string | null>(null)
let detailSeq = 0

const form = reactive<DatasetFormModel>({
  scopeType: 'COMPANY',
  datasetCode: '',
  datasetName: '',
  sourceDomain: '',
  datasetType: 'VIEW',
  queryTemplate: '',
  fieldConfig: '',
  filterConfig: '',
  permissionConfig: '',
  refreshMode: 'REALTIME',
  reason: ''
})

function resetForm(): void {
  loadedCompanyId.value = null
  Object.assign(form, {
    scopeType: 'COMPANY' as ReportDatasetScopeType,
    datasetCode: '',
    datasetName: '',
    sourceDomain: '',
    datasetType: 'VIEW' as ReportDatasetType,
    queryTemplate: '',
    fieldConfig: '',
    filterConfig: '',
    permissionConfig: '',
    refreshMode: 'REALTIME' as ReportRefreshMode,
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const JSON_MAX_LEN = 20000
const QUERY_TEMPLATE_MAX_LEN = 256
const SQL_TEMPLATE_PATTERN = /^[A-Za-z0-9_.:-]+$/
const FORBIDDEN_TEMPLATE_KEYWORDS = new Set([
  'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'DROP', 'ALTER', 'CREATE', 'TRUNCATE', 'UNION',
  'EXEC', 'EXECUTE', 'GRANT', 'REVOKE', 'MERGE', 'REPLACE', 'CALL', 'DECLARE', 'PRAGMA',
  'ATTACH', 'DETACH', 'UPSERT'
])

function jsonError(
  raw: string,
  label: string,
  required: boolean,
  objectOrArrayRequired: boolean
): string | null {
  const text = raw.trim()
  if (text === '') {
    return required ? `${label}不能为空` : null
  }
  if (text.length > JSON_MAX_LEN) {
    return `${label}超长，最多 ${JSON_MAX_LEN} 字符`
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return `${label}必须是合法的 JSON`
  }
  if (parsed === null) {
    return `${label}必须是合法的 JSON`
  }
  if (required && objectOrArrayRequired) {
    if (typeof parsed !== 'object') {
      return `${label}必须是 JSON 对象或数组`
    }
    if (Array.isArray(parsed) && parsed.length === 0) {
      return `${label}不能为空`
    }
    if (!Array.isArray(parsed) && Object.keys(parsed as Record<string, unknown>).length === 0) {
      return `${label}不能为空`
    }
  }
  return null
}

function validateQueryTemplate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (text.length > QUERY_TEMPLATE_MAX_LEN) {
    callback(new Error(`查询模板标识超长，最多 ${QUERY_TEMPLATE_MAX_LEN} 字符`))
    return
  }
  if (text.includes(';') || text.includes('--') || text.includes('/*') || text.includes('*/')) {
    callback(new Error('查询模板不允许包含 SQL 语句或注释，仅允许受控查询模板标识'))
    return
  }
  if (!SQL_TEMPLATE_PATTERN.test(text)) {
    callback(new Error('查询模板仅允许字母、数字、下划线、点、冒号、连字符，禁止提交原始 SQL'))
    return
  }
  const tokens = text.split(/[._:-]+/)
  for (const token of tokens) {
    if (token === '') continue
    const upper = token.toUpperCase()
    if (FORBIDDEN_TEMPLATE_KEYWORDS.has(upper)) {
      callback(new Error(`查询模板不允许包含 SQL 关键字：${upper}`))
      return
    }
  }
  callback()
}

function validateFieldConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '字段配置', true, true)
  if (message) callback(new Error(message))
  else callback()
}

function validateFilterConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '筛选配置', false, false)
  if (message) callback(new Error(message))
  else callback()
}

function validatePermissionConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '权限配置', false, false)
  if (message) callback(new Error(message))
  else callback()
}

const rules: FormRules = {
  scopeType: [{ required: true, message: '请选择归属范围', trigger: 'change' }],
  datasetCode: [
    { required: true, message: '请输入数据集编码', trigger: 'blur' },
    { max: 64, message: '数据集编码不能超过 64 个字符', trigger: 'blur' }
  ],
  datasetName: [
    { required: true, message: '请输入数据集名称', trigger: 'blur' },
    { max: 128, message: '数据集名称不能超过 128 个字符', trigger: 'blur' }
  ],
  sourceDomain: [
    { required: true, message: '请输入来源业务域', trigger: 'blur' },
    { max: 32, message: '来源业务域不能超过 32 个字符', trigger: 'blur' }
  ],
  datasetType: [{ required: true, message: '请选择数据集类型', trigger: 'change' }],
  queryTemplate: [{ validator: validateQueryTemplate, trigger: 'blur' }],
  fieldConfig: [{ validator: validateFieldConfig, trigger: 'blur' }],
  filterConfig: [{ validator: validateFilterConfig, trigger: 'blur' }],
  permissionConfig: [{ validator: validatePermissionConfig, trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少报表数据集ID')
  }
  if (props.companyId.trim() === '') {
    throw new Error('缺少公司上下文，无法加载报表数据集详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getReportDataset(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    loadedCompanyId.value = detail.companyId ?? null
    Object.assign(form, {
      scopeType: (detail.scopeType || 'COMPANY') as ReportDatasetScopeType,
      datasetCode: detail.datasetCode ?? '',
      datasetName: detail.datasetName ?? '',
      sourceDomain: detail.sourceDomain ?? '',
      datasetType: (detail.datasetType || 'VIEW') as ReportDatasetType,
      queryTemplate: detail.queryTemplate ?? '',
      fieldConfig: detail.fieldConfig ?? '',
      filterConfig: detail.filterConfig ?? '',
      permissionConfig: detail.permissionConfig ?? '',
      refreshMode: (detail.refreshMode || 'REALTIME') as ReportRefreshMode,
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '报表数据集详情加载失败'))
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
      ElMessage.warning('缺少公司上下文，无法保存报表数据集')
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
    ElMessage.warning('缺少公司上下文，无法保存公司专属数据集')
    return
  }
  submitting.value = true
  try {
    const payload: ReportDatasetUpsertPayload = {
      scopeType,
      companyId: targetCompanyId,
      datasetCode: form.datasetCode.trim(),
      datasetName: form.datasetName.trim(),
      sourceDomain: form.sourceDomain.trim(),
      datasetType: form.datasetType,
      queryTemplate: form.queryTemplate.trim() || null,
      fieldConfig: form.fieldConfig.trim(),
      filterConfig: form.filterConfig.trim() || null,
      permissionConfig: form.permissionConfig.trim() || null,
      refreshMode: form.refreshMode || null,
      reason: form.reason.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少报表数据集ID')
      await updateReportDataset(props.recordId, payload)
      ElMessage.success('报表数据集已更新（版本号已递增）')
    } else {
      await createReportDataset(payload)
      ElMessage.success('报表数据集已创建（草稿 V1）')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存报表数据集失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="report-dataset-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-dataset-form__alert"
        title="仅草稿(DRAFT)状态的数据集可修改，编码与归属范围创建后不可修改；数据集编码同归属范围唯一。字段配置必填非空 JSON 对象或数组，筛选/权限配置选填合法 JSON；查询模板仅允许受控模板标识，禁止原始 SQL。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="归属范围" prop="scopeType">
          <el-select v-model="form.scopeType" :disabled="isEdit" style="width: 220px">
            <el-option
              v-for="item in DATASET_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="数据集编码" prop="datasetCode">
          <el-input
            v-model="form.datasetCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="请输入数据集编码（同归属范围唯一）"
          />
        </el-form-item>
        <el-form-item label="数据集名称" prop="datasetName">
          <el-input v-model="form.datasetName" maxlength="128" placeholder="请输入数据集名称" />
        </el-form-item>
        <el-form-item label="来源业务域" prop="sourceDomain">
          <el-input
            v-model="form.sourceDomain"
            maxlength="32"
            placeholder="如 GAD-01，最多 32 个字符"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="数据集类型" prop="datasetType">
          <el-select v-model="form.datasetType" style="width: 220px">
            <el-option
              v-for="item in DATASET_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="刷新方式" prop="refreshMode">
          <el-select v-model="form.refreshMode" style="width: 220px">
            <el-option
              v-for="item in REFRESH_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="查询模板" prop="queryTemplate">
          <el-input
            v-model="form.queryTemplate"
            maxlength="256"
            placeholder="选填，受控模板标识（字母/数字/下划线/点/冒号/连字符）"
          />
        </el-form-item>
        <el-form-item label="字段配置" prop="fieldConfig">
          <el-input
            v-model="form.fieldConfig"
            type="textarea"
            :rows="5"
            maxlength="20000"
            placeholder='必填，JSON 对象或数组，例如 {"fields": []}'
            class="report-dataset-form__json-input"
          />
        </el-form-item>
        <el-form-item label="筛选配置" prop="filterConfig">
          <el-input
            v-model="form.filterConfig"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-dataset-form__json-input"
          />
        </el-form-item>
        <el-form-item label="权限配置" prop="permissionConfig">
          <el-input
            v-model="form.permissionConfig"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-dataset-form__json-input"
          />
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
      <div class="report-dataset-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增数据集' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-dataset-form {
  padding: 0 12px;
}

.report-dataset-form__alert {
  margin-bottom: 12px;
}

.report-dataset-form__json-input :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
}

.report-dataset-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
