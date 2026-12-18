<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createException, getException, updateException } from '@/api/gad/vehicle/exception'
import {
  EXCEPTION_SEVERITY_OPTIONS,
  EXCEPTION_TYPE_OPTIONS,
  STOP_VEHICLE_OPTIONS,
  type ExceptionSeverityLevel,
  type ExceptionType,
  type StopVehicleFlag
} from '@/types/gad/vehicle/exception'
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
const title = computed(() => (isEdit.value ? '编辑异常记录' : '登记异常记录'))

interface ExceptionFormModel {
  siteId: string
  vehicleId: string
  tripId: string
  checkRecordId: string
  exceptionType: ExceptionType | ''
  severityLevel: ExceptionSeverityLevel
  exceptionAt: string
  exceptionDescription: string
  stopVehicle: StopVehicleFlag
  maintenanceId: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<ExceptionFormModel>({
  siteId: '',
  vehicleId: '',
  tripId: '',
  checkRecordId: '',
  exceptionType: '',
  severityLevel: 'NORMAL',
  exceptionAt: '',
  exceptionDescription: '',
  stopVehicle: 0,
  maintenanceId: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    tripId: '',
    checkRecordId: '',
    exceptionType: '' as ExceptionType | '',
    severityLevel: 'NORMAL' as ExceptionSeverityLevel,
    exceptionAt: '',
    exceptionDescription: '',
    stopVehicle: 0 as StopVehicleFlag,
    maintenanceId: ''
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

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  tripId: [{ validator: positiveIdValidator('行程ID', false), trigger: 'blur' }],
  checkRecordId: [{ validator: positiveIdValidator('关联检查记录ID', false), trigger: 'blur' }],
  maintenanceId: [{ validator: positiveIdValidator('关联维修保养单ID', false), trigger: 'blur' }],
  exceptionType: [{ required: true, message: '请选择异常类型', trigger: 'change' }],
  severityLevel: [{ required: true, message: '请选择严重程度', trigger: 'change' }],
  exceptionAt: [{ required: true, message: '请选择异常发生时间', trigger: 'change' }],
  exceptionDescription: [
    { required: true, message: '请输入异常描述', trigger: 'blur' },
    { max: 2000, message: '异常描述不能超过 2000 个字符', trigger: 'blur' }
  ],
  stopVehicle: [{ required: true, message: '请选择是否要求停用车辆', trigger: 'change' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少异常记录ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getException(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      vehicleId: detail.vehicleId ?? '',
      tripId: detail.tripId ?? '',
      checkRecordId: detail.checkRecordId ?? '',
      exceptionType: (detail.exceptionType || '') as ExceptionType | '',
      severityLevel: (detail.severityLevel || 'NORMAL') as ExceptionSeverityLevel,
      exceptionAt: detail.exceptionAt ?? '',
      exceptionDescription: detail.exceptionDescription ?? '',
      stopVehicle: (detail.stopVehicle === 1 ? 1 : 0) as StopVehicleFlag,
      maintenanceId: detail.maintenanceId ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '异常记录详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存异常记录')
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
  if (!form.exceptionType) {
    ElMessage.warning('请选择异常类型')
    return
  }
  if (form.exceptionDescription.trim() === '') {
    ElMessage.warning('请输入异常描述')
    return
  }
  if (form.stopVehicle !== 0 && form.stopVehicle !== 1) {
    ElMessage.warning('是否要求停用车辆只能为 0 或 1')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      tripId: form.tripId.trim() || null,
      checkRecordId: form.checkRecordId.trim() || null,
      exceptionType: form.exceptionType,
      severityLevel: form.severityLevel,
      exceptionAt: form.exceptionAt.trim(),
      exceptionDescription: form.exceptionDescription.trim(),
      stopVehicle: form.stopVehicle,
      maintenanceId: form.maintenanceId.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少异常记录ID')
      await updateException(props.recordId, payload)
      ElMessage.success('异常记录已更新')
    } else {
      await createException(payload)
      ElMessage.success('异常记录已登记')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存异常记录失败'))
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
    <div v-loading="loading" class="exception-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="exception-form__alert"
        title="新建异常记录状态为「待处理」；仅非「已关闭」记录可修改；车辆须为未报废车辆；严重程度缺省「一般」，是否要求停用车辆缺省「否」。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="140px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID（未报废车辆）" style="width: 260px" />
        </el-form-item>
        <el-form-item label="行程ID" prop="tripId">
          <el-input v-model="form.tripId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="关联检查记录ID" prop="checkRecordId">
          <el-input v-model="form.checkRecordId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="异常类型" prop="exceptionType">
          <el-select v-model="form.exceptionType" placeholder="请选择" style="width: 240px">
            <el-option
              v-for="item in EXCEPTION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度" prop="severityLevel">
          <el-select v-model="form.severityLevel" style="width: 240px">
            <el-option
              v-for="item in EXCEPTION_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="异常发生时间" prop="exceptionAt">
          <el-date-picker
            v-model="form.exceptionAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择异常发生时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="异常描述" prop="exceptionDescription">
          <el-input
            v-model="form.exceptionDescription"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="必填，最长 2000 字符"
          />
        </el-form-item>
        <el-form-item label="是否要求停用车辆" prop="stopVehicle">
          <el-radio-group v-model="form.stopVehicle">
            <el-radio
              v-for="item in STOP_VEHICLE_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="关联维修保养单ID" prop="maintenanceId">
          <el-input v-model="form.maintenanceId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="exception-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '登记异常记录' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.exception-form {
  padding: 0 12px;
}

.exception-form__alert {
  margin-bottom: 12px;
}

.exception-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
