<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createDocument, getDocument, updateDocument } from '@/api/gad/vehicle/document'
import {
  DOCUMENT_TYPE_OPTIONS,
  type VehicleDocumentType
} from '@/types/gad/vehicle/document'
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
const title = computed(() => (isEdit.value ? '编辑车辆证照' : '新增车辆证照'))

interface DocumentFormModel {
  vehicleId: string
  documentType: VehicleDocumentType
  documentNo: string
  documentName: string
  issuingAuthority: string
  issueDate: string
  expiryDate: string
  fileRelationId: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<DocumentFormModel>({
  vehicleId: '',
  documentType: 'REGISTRATION',
  documentNo: '',
  documentName: '',
  issuingAuthority: '',
  issueDate: '',
  expiryDate: '',
  fileRelationId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    vehicleId: '',
    documentType: 'REGISTRATION' as VehicleDocumentType,
    documentNo: '',
    documentName: '',
    issuingAuthority: '',
    issueDate: '',
    expiryDate: '',
    fileRelationId: '',
    remark: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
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

function validateExpiryDate(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const expiry = (value ?? '').trim()
  const issue = form.issueDate.trim()
  if (expiry !== '' && issue !== '' && issue > expiry) {
    callback(new Error('签发日期不能晚于截止日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  documentType: [{ required: true, message: '请选择证照类型', trigger: 'change' }],
  documentNo: [{ max: 128, message: '证照编号不能超过 128 个字符', trigger: 'blur' }],
  documentName: [
    { required: true, message: '请输入证照名称', trigger: 'blur' },
    { max: 128, message: '证照名称不能超过 128 个字符', trigger: 'blur' }
  ],
  issuingAuthority: [{ max: 128, message: '发证机关不能超过 128 个字符', trigger: 'blur' }],
  issueDate: [{ validator: validateExpiryDate, trigger: 'change' }],
  expiryDate: [{ validator: validateExpiryDate, trigger: 'change' }],
  fileRelationId: [{ validator: positiveIdValidator('附件关系ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

watch(
  () => form.issueDate,
  () => {
    if (form.expiryDate !== '') {
      void nextTick(() => formRef.value?.validateField('expiryDate').catch(() => undefined))
    }
  }
)

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少车辆证照ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getDocument(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      vehicleId: detail.vehicleId ?? '',
      documentType: (detail.documentType || 'REGISTRATION') as VehicleDocumentType,
      documentNo: detail.documentNo ?? '',
      documentName: detail.documentName ?? '',
      issuingAuthority: detail.issuingAuthority ?? '',
      issueDate: detail.issueDate ?? '',
      expiryDate: detail.expiryDate ?? '',
      fileRelationId: detail.fileRelationId ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '车辆证照详情加载失败'))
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
      ElMessage.warning('缺少公司上下文，无法保存车辆证照')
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
  if (form.issueDate.trim() !== '' && form.expiryDate.trim() !== ''
    && form.issueDate.trim() > form.expiryDate.trim()) {
    ElMessage.warning('签发日期不能晚于截止日期')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      vehicleId: form.vehicleId.trim(),
      documentType: form.documentType,
      documentNo: form.documentNo.trim() || null,
      documentName: form.documentName.trim(),
      issuingAuthority: form.issuingAuthority.trim() || null,
      issueDate: form.issueDate.trim() || null,
      expiryDate: form.expiryDate.trim() || null,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少车辆证照ID')
      await updateDocument(props.recordId, payload)
      ElMessage.success('车辆证照已更新')
    } else {
      await createDocument(payload)
      ElMessage.success('车辆证照已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存车辆证照失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="doc-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="doc-form__alert"
        title="新建证照默认有效；已吊销证照不可修改；证照所属车辆创建后不允许变更。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input
            v-model="form.vehicleId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="数字车辆ID"
            style="width: 260px"
          />
          <p v-if="isEdit" class="doc-form__hint">证照所属车辆创建后不允许修改。</p>
        </el-form-item>
        <el-form-item label="证照类型" prop="documentType">
          <el-select v-model="form.documentType" style="width: 240px">
            <el-option
              v-for="item in DOCUMENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证照名称" prop="documentName">
          <el-input v-model="form.documentName" maxlength="128" placeholder="请输入证照名称" />
        </el-form-item>
        <el-form-item label="证照编号" prop="documentNo">
          <el-input v-model="form.documentNo" maxlength="128" placeholder="选填" />
        </el-form-item>
        <el-form-item label="发证机关" prop="issuingAuthority">
          <el-input v-model="form.issuingAuthority" maxlength="128" placeholder="选填" />
        </el-form-item>
        <el-form-item label="签发日期">
          <el-date-picker
            v-model="form.issueDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="截止日期" prop="expiryDate">
          <el-date-picker
            v-model="form.expiryDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填，不得早于签发日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="附件关系ID" prop="fileRelationId">
          <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="doc-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增证照' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.doc-form {
  padding: 0 12px;
}

.doc-form__alert {
  margin-bottom: 12px;
}

.doc-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.doc-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
