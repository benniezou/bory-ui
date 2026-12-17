<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createReportDefinition,
  getReportDefinition,
  updateReportDefinition
} from '@/api/gad/report/catalog-definition'
import {
  DEFINITION_SCOPE_OPTIONS,
  REPORT_DOMAIN_OPTIONS,
  REPORT_TYPE_OPTIONS,
  type ReportDefinitionScopeType,
  type ReportDefinitionUpsertPayload,
  type ReportType
} from '@/types/gad/report/catalog-definition'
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
const title = computed(() => (isEdit.value ? '编辑报表定义' : '新增报表定义'))

interface DefinitionFormModel {
  scopeType: ReportDefinitionScopeType
  reportCode: string
  reportName: string
  categoryId: string
  reportType: ReportType
  reportDomain: string
  reportDescription: string
  datasetId: string
  reportConfig: string
  defaultParameters: string
  defaultSortConfig: string
  permissionCode: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const loadedCompanyId = ref<string | null>(null)
let detailSeq = 0

const form = reactive<DefinitionFormModel>({
  scopeType: 'COMPANY',
  reportCode: '',
  reportName: '',
  categoryId: '',
  reportType: 'TABLE',
  reportDomain: '',
  reportDescription: '',
  datasetId: '',
  reportConfig: '',
  defaultParameters: '',
  defaultSortConfig: '',
  permissionCode: '',
  reason: ''
})

function resetForm(): void {
  loadedCompanyId.value = null
  Object.assign(form, {
    scopeType: 'COMPANY' as ReportDefinitionScopeType,
    reportCode: '',
    reportName: '',
    categoryId: '',
    reportType: 'TABLE' as ReportType,
    reportDomain: '',
    reportDescription: '',
    datasetId: '',
    reportConfig: '',
    defaultParameters: '',
    defaultSortConfig: '',
    permissionCode: '',
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

const JSON_MAX_LEN = 20000
const REPORT_DOMAIN_PATTERN = /^GAD-(0[1-9]|1[01])$/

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

function positiveIdValidator(
  label: string,
  required: boolean
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) callback(new Error(`请输入${label}`))
      else callback()
      return
    }
    if (!/^[1-9]\d*$/.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validateReportDomain(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请选择报表业务域'))
    return
  }
  if (!REPORT_DOMAIN_PATTERN.test(text)) {
    callback(new Error('报表业务域必须为 GAD-01 至 GAD-11'))
    return
  }
  callback()
}

function validateReportConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '报表配置')
  if (message) callback(new Error(message))
  else callback()
}

function validateDefaultParameters(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '默认参数')
  if (message) callback(new Error(message))
  else callback()
}

function validateDefaultSortConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const message = jsonError(value ?? '', '默认排序配置')
  if (message) callback(new Error(message))
  else callback()
}

const rules: FormRules = {
  scopeType: [{ required: true, message: '请选择归属范围', trigger: 'change' }],
  reportCode: [
    { required: true, message: '请输入报表编码', trigger: 'blur' },
    { max: 64, message: '报表编码不能超过 64 个字符', trigger: 'blur' }
  ],
  reportName: [
    { required: true, message: '请输入报表名称', trigger: 'blur' },
    { max: 128, message: '报表名称不能超过 128 个字符', trigger: 'blur' }
  ],
  categoryId: [{ validator: positiveIdValidator('报表分类ID', true), trigger: 'blur' }],
  reportType: [{ required: true, message: '请选择报表类型', trigger: 'change' }],
  reportDomain: [{ validator: validateReportDomain, trigger: 'change' }],
  reportDescription: [{ max: 2000, message: '报表说明不能超过 2000 个字符', trigger: 'blur' }],
  datasetId: [{ validator: positiveIdValidator('引用数据集ID', false), trigger: 'blur' }],
  reportConfig: [{ validator: validateReportConfig, trigger: 'blur' }],
  defaultParameters: [{ validator: validateDefaultParameters, trigger: 'blur' }],
  defaultSortConfig: [{ validator: validateDefaultSortConfig, trigger: 'blur' }],
  permissionCode: [{ max: 128, message: '权限编码不能超过 128 个字符', trigger: 'blur' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少报表定义ID')
  }
  if (props.companyId.trim() === '') {
    throw new Error('缺少公司上下文，无法加载报表定义详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getReportDefinition(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    loadedCompanyId.value = detail.companyId ?? null
    Object.assign(form, {
      scopeType: (detail.scopeType || 'COMPANY') as ReportDefinitionScopeType,
      reportCode: detail.reportCode ?? '',
      reportName: detail.reportName ?? '',
      categoryId: detail.categoryId ?? '',
      reportType: (detail.reportType || 'TABLE') as ReportType,
      reportDomain: detail.reportDomain ?? '',
      reportDescription: detail.reportDescription ?? '',
      datasetId: detail.datasetId ?? '',
      reportConfig: detail.reportConfig ?? '',
      defaultParameters: detail.defaultParameters ?? '',
      defaultSortConfig: detail.defaultSortConfig ?? '',
      permissionCode: detail.permissionCode ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '报表定义详情加载失败'))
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
      ElMessage.warning('缺少公司上下文，无法保存报表定义')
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
    ElMessage.warning('缺少公司上下文，无法保存公司专属报表定义')
    return
  }
  submitting.value = true
  try {
    const payload: ReportDefinitionUpsertPayload = {
      scopeType,
      companyId: targetCompanyId,
      reportCode: form.reportCode.trim(),
      reportName: form.reportName.trim(),
      categoryId: form.categoryId.trim(),
      reportType: form.reportType,
      reportDomain: form.reportDomain.trim().toUpperCase(),
      reportDescription: form.reportDescription.trim() || null,
      datasetId: form.datasetId.trim() || null,
      reportConfig: form.reportConfig.trim() || null,
      defaultParameters: form.defaultParameters.trim() || null,
      defaultSortConfig: form.defaultSortConfig.trim() || null,
      permissionCode: form.permissionCode.trim() || null,
      reason: form.reason.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少报表定义ID')
      await updateReportDefinition(props.recordId, payload)
      ElMessage.success('报表定义已更新')
    } else {
      await createReportDefinition(payload)
      ElMessage.success('报表定义已创建（草稿 V1）')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存报表定义失败'))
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
    <div v-loading="loading" class="report-definition-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-definition-form__alert"
        title="仅草稿(DRAFT)状态的报表定义可修改，编码与归属范围创建后不可修改。分类必须存在且为集团公共或同公司；引用数据集如填写须存在且同公司范围，发布时数据集必须已生效(ACTIVE)。配置类字段选填，填写时必须是合法 JSON（最多 20000 字符）。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="归属范围" prop="scopeType">
          <el-select v-model="form.scopeType" :disabled="isEdit" style="width: 220px">
            <el-option
              v-for="item in DEFINITION_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="报表编码" prop="reportCode">
          <el-input
            v-model="form.reportCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="请输入报表编码（同归属范围唯一）"
          />
        </el-form-item>
        <el-form-item label="报表名称" prop="reportName">
          <el-input v-model="form.reportName" maxlength="128" placeholder="请输入报表名称" />
        </el-form-item>
        <el-form-item label="报表分类ID" prop="categoryId">
          <el-input
            v-model="form.categoryId"
            maxlength="19"
            placeholder="必填，数字分类ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="报表类型" prop="reportType">
          <el-select v-model="form.reportType" style="width: 220px">
            <el-option
              v-for="item in REPORT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务域" prop="reportDomain">
          <el-select v-model="form.reportDomain" placeholder="请选择 GAD-01 ~ GAD-11" style="width: 220px">
            <el-option
              v-for="item in REPORT_DOMAIN_OPTIONS"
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
            placeholder="选填，数字数据集ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="权限编码" prop="permissionCode">
          <el-input
            v-model="form.permissionCode"
            maxlength="128"
            placeholder="选填，访问报表所需权限编码"
            style="width: 320px"
          />
        </el-form-item>
        <el-form-item label="报表说明" prop="reportDescription">
          <el-input
            v-model="form.reportDescription"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="报表配置" prop="reportConfig">
          <el-input
            v-model="form.reportConfig"
            type="textarea"
            :rows="4"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-definition-form__json-input"
          />
        </el-form-item>
        <el-form-item label="默认参数" prop="defaultParameters">
          <el-input
            v-model="form.defaultParameters"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-definition-form__json-input"
          />
        </el-form-item>
        <el-form-item label="默认排序配置" prop="defaultSortConfig">
          <el-input
            v-model="form.defaultSortConfig"
            type="textarea"
            :rows="3"
            maxlength="20000"
            placeholder="选填，合法 JSON"
            class="report-definition-form__json-input"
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
      <div class="report-definition-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增报表定义' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-definition-form {
  padding: 0 12px;
}

.report-definition-form__alert {
  margin-bottom: 12px;
}

.report-definition-form__json-input :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 12px;
}

.report-definition-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
