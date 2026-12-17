<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { grantReportPermission } from '@/api/gad/report/governance-permission'
import {
  DATA_SCOPE_TYPE_OPTIONS,
  PERMISSION_TYPE_OPTIONS,
  PRINCIPAL_TYPE_OPTIONS,
  type ReportDataScopeType,
  type ReportPermissionGrantPayload,
  type ReportPermissionPrincipalType,
  type ReportPermissionType
} from '@/types/gad/report/governance-permission'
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

interface PermissionGrantFormModel {
  reportId: string
  principalType: ReportPermissionPrincipalType
  principalId: string
  permissionType: ReportPermissionType
  dataScopeType: ReportDataScopeType
  effectiveFrom: string
  effectiveTo: string
  reason: string
}

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<PermissionGrantFormModel>({
  reportId: '',
  principalType: 'USER',
  principalId: '',
  permissionType: 'VIEW',
  dataScopeType: 'INHERIT',
  effectiveFrom: '',
  effectiveTo: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    reportId: '',
    principalType: 'USER' as ReportPermissionPrincipalType,
    principalId: '',
    permissionType: 'VIEW' as ReportPermissionType,
    dataScopeType: 'INHERIT' as ReportDataScopeType,
    effectiveFrom: '',
    effectiveTo: '',
    reason: ''
  })
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function positiveIdValidator(
  label: string
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (!/^[1-9]\d*$/.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function parseTime(value: string): number {
  return Date.parse(value.trim().replace(' ', 'T'))
}

function validateEffectiveTo(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const to = (value ?? '').trim()
  const from = form.effectiveFrom.trim()
  if (to === '' || from === '') {
    callback()
    return
  }
  const fromMs = parseTime(from)
  const toMs = parseTime(to)
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    callback(new Error('时间格式必须为 yyyy-MM-dd HH:mm:ss'))
    return
  }
  if (toMs <= fromMs) {
    callback(new Error('失效时间必须晚于生效时间'))
    return
  }
  callback()
}

const rules: FormRules = {
  reportId: [{ validator: positiveIdValidator('报表ID'), trigger: 'blur' }],
  principalType: [{ required: true, message: '请选择授权对象类型', trigger: 'change' }],
  principalId: [{ validator: positiveIdValidator('授权对象'), trigger: 'blur' }],
  permissionType: [{ required: true, message: '请选择权限类型', trigger: 'change' }],
  dataScopeType: [{ required: true, message: '请选择数据范围', trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }],
  reason: [{ max: 1000, message: '授权原因不能超过 1000 个字符', trigger: 'blur' }]
}

watch(
  () => [props.modelValue, props.companyId] as const,
  async ([isVisible]: [boolean, string]) => {
    if (!isVisible) return
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司信息，无法授予报表权限')
      visible.value = false
    }
  },
  { immediate: true }
)

watch(
  () => form.principalType,
  () => {
    form.principalId = ''
  }
)

watch(
  () => form.effectiveFrom,
  () => {
    if (form.effectiveTo.trim() !== '') {
      void formRef.value?.validateField('effectiveTo').catch(() => undefined)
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
    ElMessage.warning('缺少公司信息，无法授予报表权限')
    return
  }
  if (form.effectiveTo.trim() !== '' && validateEffectiveToError() !== '') {
    ElMessage.warning(validateEffectiveToError())
    return
  }
  submitting.value = true
  try {
    const payload: ReportPermissionGrantPayload = {
      companyId: props.companyId,
      reportId: form.reportId.trim(),
      principalType: form.principalType,
      principalId: form.principalId.trim(),
      permissionType: form.permissionType,
      dataScopeType: form.dataScopeType,
      effectiveFrom: form.effectiveFrom.trim() || null,
      effectiveTo: form.effectiveTo.trim() || null,
      reason: form.reason.trim() || null
    }
    await grantReportPermission(payload)
    ElMessage.success('报表权限已授予')
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '授予报表权限失败'))
  } finally {
    submitting.value = false
  }
}

function validateEffectiveToError(): string {
  const to = form.effectiveTo.trim()
  const from = form.effectiveFrom.trim()
  if (to === '' || from === '') return ''
  const fromMs = parseTime(from)
  const toMs = parseTime(to)
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return '时间格式必须为 yyyy-MM-dd HH:mm:ss'
  if (toMs <= fromMs) return '失效时间必须晚于生效时间'
  return ''
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="授予报表权限"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="report-permission-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="report-permission-form__alert"
        title="同一报表 + 授权对象类型 + 对象ID + 权限类型仅允许一条授权：已生效(ACTIVE)时重复授予会被拒绝；已停用(INACTIVE)时再次授予会复用原记录并刷新数据范围与有效期。报表须存在。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="报表ID" prop="reportId">
          <el-input
            v-model="form.reportId"
            maxlength="19"
            placeholder="必填，数字报表定义ID"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="授权对象类型" prop="principalType">
          <el-select v-model="form.principalType" style="width: 220px">
            <el-option
              v-for="item in PRINCIPAL_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="授权对象" prop="principalId">
          <GadRefInput
            v-if="form.principalType === 'USER'"
            v-model="form.principalId"
            kind="user"
            :company-id="props.companyId"
            clearable
            placeholder="请选择用户"
            style="width: 260px"
          />
          <GadRefInput
            v-else-if="form.principalType === 'DEPARTMENT'"
            v-model="form.principalId"
            kind="department"
            :company-id="props.companyId"
            clearable
            placeholder="请选择部门"
            style="width: 260px"
          />
          <GadRefInput
            v-else
            v-model="form.principalId"
            kind="role"
            :company-id="props.companyId"
            clearable
            placeholder="请选择角色"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="权限类型" prop="permissionType">
          <el-select v-model="form.permissionType" style="width: 220px">
            <el-option
              v-for="item in PERMISSION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="数据范围" prop="dataScopeType">
          <el-select v-model="form.dataScopeType" style="width: 220px">
            <el-option
              v-for="item in DATA_SCOPE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="生效时间" prop="effectiveFrom">
          <el-date-picker
            v-model="form.effectiveFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，留空表示立即生效"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="失效时间" prop="effectiveTo">
          <el-date-picker
            v-model="form.effectiveTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，留空表示长期有效"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="授权原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="选填，记录本次授权原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="report-permission-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          确认授予
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.report-permission-form {
  padding: 0 12px;
}

.report-permission-form__alert {
  margin-bottom: 12px;
}

.report-permission-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
