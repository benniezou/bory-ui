<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createReportDatasetField,
  getReportDatasetField,
  updateReportDatasetField
} from '@/api/gad/report/catalog-dataset-field'
import {
  FIELD_ROLE_OPTIONS,
  FIELD_TYPE_OPTIONS,
  aggregationOptionsForRole,
  type ReportAggregationType,
  type ReportDatasetFieldUpsertPayload,
  type ReportDatasetFieldVO,
  type ReportFieldRole,
  type ReportFieldType
} from '@/types/gad/report/catalog-dataset-field'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  recordId?: string
  companyId: string
  defaultDatasetId?: string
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
const title = computed(() => (isEdit.value ? '编辑数据集字段' : '新增数据集字段'))

interface FieldFormModel {
  datasetId: string
  fieldCode: string
  fieldName: string
  sourceField: string
  fieldType: ReportFieldType
  fieldRole: ReportFieldRole
  aggregationType: ReportAggregationType | ''
  isFilterable: number
  isSortable: number
  isExportable: number
  isSensitive: number
  maskRule: string
  sortOrder: number
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<FieldFormModel>({
  datasetId: '',
  fieldCode: '',
  fieldName: '',
  sourceField: '',
  fieldType: 'STRING',
  fieldRole: 'DIMENSION',
  aggregationType: 'NONE',
  isFilterable: 0,
  isSortable: 0,
  isExportable: 1,
  isSensitive: 0,
  maskRule: '',
  sortOrder: 0,
  reason: ''
})

const aggregationOptions = computed(() => aggregationOptionsForRole(form.fieldRole))

function resetForm(): void {
  Object.assign(form, {
    datasetId: (props.defaultDatasetId ?? '').trim(),
    fieldCode: '',
    fieldName: '',
    sourceField: '',
    fieldType: 'STRING' as ReportFieldType,
    fieldRole: 'DIMENSION' as ReportFieldRole,
    aggregationType: 'NONE' as ReportAggregationType | '',
    isFilterable: 0,
    isSortable: 0,
    isExportable: 1,
    isSensitive: 0,
    maskRule: '',
    sortOrder: 0,
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateDatasetId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入所属数据集ID'))
    return
  }
  if (!/^[1-9]\d*$/.test(text)) {
    callback(new Error('所属数据集ID必须为正整数'))
    return
  }
  callback()
}

function validateAggregationType(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (form.fieldRole === 'MEASURE') {
    if (text === '' || text === 'NONE') {
      callback(new Error('度量(MEASURE)字段必须指定非 NONE 的聚合类型'))
      return
    }
  } else if (text !== '' && text !== 'NONE') {
    callback(new Error('维度/筛选字段不允许配置非 NONE 的聚合类型'))
    return
  }
  callback()
}

function validateMaskRule(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text.length > 32) {
    callback(new Error('脱敏规则不能超过 32 个字符'))
    return
  }
  if (form.isSensitive === 1 && text === '') {
    callback(new Error('敏感字段必须配置脱敏规则'))
    return
  }
  callback()
}

function validateSortOrder(
  _rule: unknown,
  value: number | undefined,
  callback: (error?: string | Error) => void
): void {
  const resolved = value ?? 0
  if (!Number.isInteger(resolved) || resolved < 0) {
    callback(new Error('排序必须为不小于 0 的整数'))
    return
  }
  callback()
}

const rules: FormRules = {
  datasetId: [{ validator: validateDatasetId, trigger: 'blur' }],
  fieldCode: [
    { required: true, message: '请输入字段编码', trigger: 'blur' },
    { max: 64, message: '字段编码不能超过 64 个字符', trigger: 'blur' }
  ],
  fieldName: [
    { required: true, message: '请输入字段名称', trigger: 'blur' },
    { max: 128, message: '字段名称不能超过 128 个字符', trigger: 'blur' }
  ],
  sourceField: [{ max: 128, message: '来源字段不能超过 128 个字符', trigger: 'blur' }],
  fieldType: [{ required: true, message: '请选择字段类型', trigger: 'change' }],
  fieldRole: [{ required: true, message: '请选择字段角色', trigger: 'change' }],
  aggregationType: [{ validator: validateAggregationType, trigger: 'change' }],
  maskRule: [{ validator: validateMaskRule, trigger: 'blur' }],
  sortOrder: [{ validator: validateSortOrder, trigger: 'change' }],
  reason: [{ max: 1000, message: '操作原因不能超过 1000 个字符', trigger: 'blur' }]
}

watch(
  () => form.fieldRole,
  (role: ReportFieldRole) => {
    const allowedValues = aggregationOptionsForRole(role).map((item) => item.value)
    if (form.aggregationType === '' || !allowedValues.includes(form.aggregationType as ReportAggregationType)) {
      form.aggregationType = role === 'MEASURE' ? 'SUM' : 'NONE'
    }
  }
)

watch(
  () => form.isSensitive,
  (value: number) => {
    if (value === 1) {
      void formRef.value?.validateField('maskRule').catch(() => undefined)
    } else {
      formRef.value?.clearValidate('maskRule')
    }
  }
)

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少数据集字段ID')
  }
  if (props.companyId.trim() === '') {
    throw new Error('缺少公司上下文，无法加载数据集字段详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail: ReportDatasetFieldVO = await getReportDatasetField(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    const role = (detail.fieldRole || 'DIMENSION') as ReportFieldRole
    Object.assign(form, {
      datasetId: detail.datasetId ?? '',
      fieldCode: detail.fieldCode ?? '',
      fieldName: detail.fieldName ?? '',
      sourceField: detail.sourceField ?? '',
      fieldType: (detail.fieldType || 'STRING') as ReportFieldType,
      fieldRole: role,
      aggregationType: (detail.aggregationType
        ?? (role === 'MEASURE' ? 'SUM' : 'NONE')) as ReportAggregationType,
      isFilterable: detail.isFilterable ?? 0,
      isSortable: detail.isSortable ?? 0,
      isExportable: detail.isExportable ?? 0,
      isSensitive: detail.isSensitive ?? 0,
      maskRule: detail.maskRule ?? '',
      sortOrder: detail.sortOrder ?? 0,
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '数据集字段详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.recordId, props.companyId, props.defaultDatasetId] as const,
  async (
    [isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string, string | undefined]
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
      ElMessage.warning('缺少公司上下文，无法保存数据集字段')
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
  const datasetId = form.datasetId.trim()
  if (!/^[1-9]\d*$/.test(datasetId)) {
    ElMessage.warning('所属数据集ID必须为正整数')
    return
  }
  submitting.value = true
  try {
    const role = form.fieldRole
    const payload: ReportDatasetFieldUpsertPayload = {
      companyId: props.companyId,
      datasetId,
      fieldCode: form.fieldCode.trim(),
      fieldName: form.fieldName.trim(),
      sourceField: form.sourceField.trim() || null,
      fieldType: form.fieldType,
      fieldRole: role,
      aggregationType: role === 'MEASURE'
        ? (form.aggregationType || 'SUM') as ReportAggregationType
        : null,
      isFilterable: form.isFilterable === 1 ? 1 : 0,
      isSortable: form.isSortable === 1 ? 1 : 0,
      isExportable: form.isExportable === 1 ? 1 : 0,
      isSensitive: form.isSensitive === 1 ? 1 : 0,
      maskRule: form.maskRule.trim() || null,
      sortOrder: form.sortOrder ?? 0,
      reason: form.reason.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少数据集字段ID')
      await updateReportDatasetField(props.recordId, payload)
      ElMessage.success('数据集字段已更新')
    } else {
      await createReportDatasetField(payload)
      ElMessage.success('数据集字段已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存数据集字段失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="report-dataset-field-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-dataset-field-form__alert"
        title="字段归属数据集且 (数据集, 字段编码) 唯一；仅所属数据集处于草稿(DRAFT)时可新增、修改与启停，字段编码与所属数据集创建后不可修改。度量字段必须配置非 NONE 聚合类型，敏感字段必须填写脱敏规则。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="所属数据集ID" prop="datasetId">
          <el-input
            v-model="form.datasetId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="数字数据集ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="字段编码" prop="fieldCode">
          <el-input
            v-model="form.fieldCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="请输入字段编码（同数据集内唯一）"
          />
        </el-form-item>
        <el-form-item label="字段名称" prop="fieldName">
          <el-input v-model="form.fieldName" maxlength="128" placeholder="请输入字段名称" />
        </el-form-item>
        <el-form-item label="来源字段" prop="sourceField">
          <el-input
            v-model="form.sourceField"
            maxlength="128"
            placeholder="选填，来源表字段名"
            style="width: 300px"
          />
        </el-form-item>
        <el-form-item label="字段类型" prop="fieldType">
          <el-select v-model="form.fieldType" style="width: 220px">
            <el-option
              v-for="item in FIELD_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="字段角色" prop="fieldRole">
          <el-select v-model="form.fieldRole" style="width: 220px">
            <el-option
              v-for="item in FIELD_ROLE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="聚合类型" prop="aggregationType">
          <el-select v-model="form.aggregationType" style="width: 220px">
            <el-option
              v-for="item in aggregationOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="可筛选">
          <el-switch v-model="form.isFilterable" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="可排序">
          <el-switch v-model="form.isSortable" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="可导出">
          <el-switch v-model="form.isExportable" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="敏感字段">
          <el-switch v-model="form.isSensitive" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="脱敏规则" prop="maskRule">
          <el-input
            v-model="form.maskRule"
            maxlength="32"
            :disabled="form.isSensitive !== 1"
            :placeholder="form.isSensitive === 1 ? '敏感字段必填，最多 32 个字符' : '非敏感字段无需填写'"
            style="width: 300px"
          />
        </el-form-item>
        <el-form-item label="排序" prop="sortOrder">
          <el-input-number
            v-model="form.sortOrder"
            :min="0"
            :step="1"
            step-strictly
            controls-position="right"
            style="width: 180px"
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
      <div class="report-dataset-field-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增字段' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-dataset-field-form {
  padding: 0 12px;
}

.report-dataset-field-form__alert {
  margin-bottom: 12px;
}

.report-dataset-field-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
