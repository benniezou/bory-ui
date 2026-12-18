<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createCheck } from '@/api/gad/vehicle/check'
import {
  CHECK_RESULT_OPTIONS,
  CHECK_TYPE_OPTIONS,
  VEHICLE_RESTRICTED_OPTIONS,
  type VehicleCheckResult,
  type VehicleCheckType
} from '@/types/gad/vehicle/check'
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

interface CheckFormModel {
  siteId: string
  vehicleId: string
  checkType: VehicleCheckType
  checkAt: string
  checkerId: string
  checkerName: string
  mileageReading: number | undefined
  operatingHours: number | undefined
  checkResult: VehicleCheckResult | ''
  defectCount: number | undefined
  vehicleRestricted: number
  remark: string
}

const formRef = ref<FormInstance>()
const submitting = ref(false)

function nowText(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} `
    + `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

const form = reactive<CheckFormModel>({
  siteId: '',
  vehicleId: '',
  checkType: 'PRE_USE',
  checkAt: '',
  checkerId: '',
  checkerName: '',
  mileageReading: undefined,
  operatingHours: undefined,
  checkResult: '',
  defectCount: 0,
  vehicleRestricted: 0,
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    checkType: 'PRE_USE' as VehicleCheckType,
    checkAt: nowText(),
    checkerId: '',
    checkerName: '',
    mileageReading: undefined,
    operatingHours: undefined,
    checkResult: '' as VehicleCheckResult | '',
    defectCount: 0,
    vehicleRestricted: 0,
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

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  checkType: [{ required: true, message: '请选择检查类型', trigger: 'change' }],
  checkAt: [{ required: true, message: '请选择检查时间', trigger: 'change' }],
  checkerId: [{ validator: positiveIdValidator('检查人ID', true), trigger: 'blur' }],
  checkerName: [
    { required: true, message: '请输入检查人姓名', trigger: 'blur' },
    { max: 128, message: '检查人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  checkResult: [{ required: true, message: '请选择检查结果', trigger: 'change' }],
  remark: [{ max: 2000, message: '备注不能超过 2000 个字符', trigger: 'blur' }]
}

watch(
  () => [props.modelValue, props.companyId] as const,
  async ([isVisible]: [boolean, string]) => {
    if (!isVisible) return
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司信息，无法登记检查记录')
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
  if (!form.checkResult) {
    ElMessage.warning('请选择检查结果')
    return
  }
  if (form.mileageReading !== undefined && form.mileageReading < 0) {
    ElMessage.warning('里程读数不能为负数')
    return
  }
  if (form.operatingHours !== undefined && form.operatingHours < 0) {
    ElMessage.warning('运行小时数不能为负数')
    return
  }
  const defectCount = form.defectCount ?? 0
  if (!Number.isInteger(defectCount) || defectCount < 0) {
    ElMessage.warning('缺陷数量必须为非负整数')
    return
  }
  submitting.value = true
  try {
    await createCheck({
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      checkType: form.checkType,
      checkAt: form.checkAt.trim(),
      checkerId: form.checkerId.trim(),
      checkerName: form.checkerName.trim(),
      mileageReading: form.mileageReading ?? null,
      operatingHours: form.operatingHours ?? null,
      checkResult: form.checkResult,
      defectCount,
      vehicleRestricted: form.vehicleRestricted,
      remark: form.remark.trim() || null
    })
    ElMessage.success('车辆检查记录已登记')
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '登记车辆检查记录失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    title="登记车辆检查"
    size="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="check-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="check-form__alert"
        title="检查编号由服务端生成；记录登记后不可修改，仅可进行一次复核确认。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="检查类型" prop="checkType">
          <el-select v-model="form.checkType" style="width: 240px">
            <el-option
              v-for="item in CHECK_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查时间" prop="checkAt">
          <el-date-picker
            v-model="form.checkAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择检查时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="检查人" prop="checkerId">
          <GadRefInput v-model="form.checkerId" kind="user" :company-id="props.companyId" clearable placeholder="请选择检查人" style="width: 260px" />
        </el-form-item>
        <el-form-item label="检查人姓名" prop="checkerName">
          <el-input v-model="form.checkerName" maxlength="128" placeholder="请输入检查人姓名" />
        </el-form-item>
        <el-form-item label="里程读数">
          <el-input-number
            v-model="form.mileageReading"
            :min="0"
            :precision="1"
            :step="1"
            controls-position="right"
            style="width: 200px"
          />
          <p class="check-form__hint">选填，不得为负数。</p>
        </el-form-item>
        <el-form-item label="运行小时数">
          <el-input-number
            v-model="form.operatingHours"
            :min="0"
            :precision="1"
            :step="1"
            controls-position="right"
            style="width: 200px"
          />
          <p class="check-form__hint">选填，不得为负数。</p>
        </el-form-item>
        <el-form-item label="检查结果" prop="checkResult">
          <el-select v-model="form.checkResult" placeholder="请选择检查结果" style="width: 240px">
            <el-option
              v-for="item in CHECK_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="缺陷数量">
          <el-input-number
            v-model="form.defectCount"
            :min="0"
            :precision="0"
            :step="1"
            controls-position="right"
            style="width: 200px"
          />
          <p class="check-form__hint">非负整数，默认 0。</p>
        </el-form-item>
        <el-form-item label="是否限制使用">
          <el-select v-model="form.vehicleRestricted" style="width: 240px">
            <el-option
              v-for="item in VEHICLE_RESTRICTED_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="check-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">登记检查</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.check-form {
  padding: 0 12px;
}

.check-form__alert {
  margin-bottom: 12px;
}

.check-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.check-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
