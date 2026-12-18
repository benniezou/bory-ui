<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createDriver, getDriver, updateDriver } from '@/api/gad/vehicle/driver'
import {
  DRIVER_TYPE_OPTIONS,
  QUALIFICATION_STATUS_OPTIONS,
  type VehicleDriverType,
  type VehicleQualificationStatus
} from '@/types/gad/vehicle/driver'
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
const title = computed(() => (isEdit.value ? '编辑驾驶员档案' : '新增驾驶员档案'))

interface DriverFormModel {
  siteId: string
  employeeId: string
  employeeName: string
  employeeNo: string
  departmentId: string
  driverType: VehicleDriverType
  mobile: string
  qualificationStatus: VehicleQualificationStatus
  effectiveFrom: string
  effectiveTo: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<DriverFormModel>({
  siteId: '',
  employeeId: '',
  employeeName: '',
  employeeNo: '',
  departmentId: '',
  driverType: 'DRIVER',
  mobile: '',
  qualificationStatus: 'PENDING',
  effectiveFrom: '',
  effectiveTo: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    employeeId: '',
    employeeName: '',
    employeeNo: '',
    departmentId: '',
    driverType: 'DRIVER' as VehicleDriverType,
    mobile: '',
    qualificationStatus: 'PENDING' as VehicleQualificationStatus,
    effectiveFrom: '',
    effectiveTo: '',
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

function validateEffectiveTo(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const to = (value ?? '').trim()
  const from = form.effectiveFrom.trim()
  if (to !== '' && from !== '' && from > to) {
    callback(new Error('资格有效期起不能晚于有效期止'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  employeeId: [{ validator: positiveIdValidator('员工ID', true), trigger: 'blur' }],
  employeeName: [
    { required: true, message: '请输入员工姓名', trigger: 'blur' },
    { max: 128, message: '员工姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  employeeNo: [{ max: 64, message: '工号不能超过 64 个字符', trigger: 'blur' }],
  departmentId: [{ validator: positiveIdValidator('部门ID', false), trigger: 'blur' }],
  driverType: [{ required: true, message: '请选择人员类型', trigger: 'change' }],
  mobile: [{ max: 64, message: '联系电话不能超过 64 个字符', trigger: 'blur' }],
  effectiveFrom: [{ validator: validateEffectiveTo, trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少驾驶员档案ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getDriver(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      employeeId: detail.employeeId ?? '',
      employeeName: detail.employeeName ?? '',
      employeeNo: detail.employeeNo ?? '',
      departmentId: detail.departmentId ?? '',
      driverType: (detail.driverType || 'DRIVER') as VehicleDriverType,
      mobile: detail.mobile ?? '',
      qualificationStatus: (detail.qualificationStatus || 'PENDING') as VehicleQualificationStatus,
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '驾驶员档案详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存驾驶员档案')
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
  if (form.effectiveFrom.trim() !== '' && form.effectiveTo.trim() !== ''
    && form.effectiveFrom.trim() > form.effectiveTo.trim()) {
    ElMessage.warning('资格有效期起不能晚于有效期止')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      employeeId: form.employeeId.trim(),
      employeeName: form.employeeName.trim(),
      employeeNo: form.employeeNo.trim() || null,
      departmentId: form.departmentId.trim() || null,
      driverType: form.driverType,
      mobile: form.mobile.trim() || null,
      qualificationStatus: form.qualificationStatus,
      effectiveFrom: form.effectiveFrom.trim() || null,
      effectiveTo: form.effectiveTo.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少驾驶员档案ID')
      await updateDriver(props.recordId, payload)
      ElMessage.success('驾驶员档案已更新')
    } else {
      await createDriver(payload)
      ElMessage.success('驾驶员档案已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存驾驶员档案失败'))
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
    <div v-loading="loading" class="driver-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="driver-form__alert"
        title="员工不可重复；新建默认状态为正常、资格状态默认待认定；已停用档案不允许再修改。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="员工" prop="employeeId">
          <GadRefInput v-model="form.employeeId" kind="employee" :company-id="props.companyId" clearable placeholder="请选择员工" style="width: 260px" />
        </el-form-item>
        <el-form-item label="员工姓名" prop="employeeName">
          <el-input v-model="form.employeeName" maxlength="128" placeholder="请输入员工姓名" />
        </el-form-item>
        <el-form-item label="工号" prop="employeeNo">
          <el-input v-model="form.employeeNo" maxlength="64" placeholder="选填" style="width: 260px" />
        </el-form-item>
        <el-form-item label="部门" prop="departmentId">
          <GadRefInput v-model="form.departmentId" kind="department" :company-id="props.companyId" clearable placeholder="请选择部门" style="width: 260px" />
        </el-form-item>
        <el-form-item label="人员类型" prop="driverType">
          <el-select v-model="form.driverType" style="width: 240px">
            <el-option
              v-for="item in DRIVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="联系电话" prop="mobile">
          <el-input v-model="form.mobile" maxlength="64" placeholder="选填" style="width: 260px" />
        </el-form-item>
        <el-form-item label="资格状态">
          <el-select v-model="form.qualificationStatus" style="width: 240px">
            <el-option
              v-for="item in QUALIFICATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="有效期起" prop="effectiveFrom">
          <el-date-picker
            v-model="form.effectiveFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="有效期止" prop="effectiveTo">
          <el-date-picker
            v-model="form.effectiveTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填，不得早于有效期起"
            style="width: 240px"
          />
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
      <div class="driver-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增档案' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.driver-form {
  padding: 0 12px;
}

.driver-form__alert {
  margin-bottom: 12px;
}

.driver-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
