<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createDispatch, getDispatch, updateDispatch } from '@/api/gad/vehicle/dispatch'
import {
  DISPATCH_SOURCE_OPTIONS,
  DISPATCH_TYPE_OPTIONS,
  type VehicleDispatchSource,
  type VehicleDispatchType
} from '@/types/gad/vehicle/dispatch'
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
const title = computed(() => (isEdit.value ? '编辑派车单' : '新增派车单'))

interface DispatchFormModel {
  siteId: string
  applicationId: string
  vehicleId: string
  driverId: string
  dispatchType: VehicleDispatchType
  dispatchSource: VehicleDispatchSource
  dispatchDate: string
  plannedDepartureAt: string
  plannedReturnAt: string
  startLocationId: string
  destinationLocationId: string
  dispatchPurpose: string
  passengerSnapshot: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<DispatchFormModel>({
  siteId: '',
  applicationId: '',
  vehicleId: '',
  driverId: '',
  dispatchType: 'OFFICIAL',
  dispatchSource: 'MANUAL',
  dispatchDate: '',
  plannedDepartureAt: '',
  plannedReturnAt: '',
  startLocationId: '',
  destinationLocationId: '',
  dispatchPurpose: '',
  passengerSnapshot: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    applicationId: '',
    vehicleId: '',
    driverId: '',
    dispatchType: 'OFFICIAL' as VehicleDispatchType,
    dispatchSource: 'MANUAL' as VehicleDispatchSource,
    dispatchDate: '',
    plannedDepartureAt: '',
    plannedReturnAt: '',
    startLocationId: '',
    destinationLocationId: '',
    dispatchPurpose: '',
    passengerSnapshot: '',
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

function validatePlannedReturnAt(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const returnAt = (value ?? '').trim()
  const departureAt = form.plannedDepartureAt.trim()
  if (returnAt !== '' && departureAt !== '' && returnAt <= departureAt) {
    callback(new Error('计划返回时间必须晚于计划出发时间'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  applicationId: [{ validator: positiveIdValidator('关联申请ID', false), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  driverId: [{ validator: positiveIdValidator('驾驶员', false), trigger: 'blur' }],
  dispatchType: [{ required: true, message: '请选择派车类型', trigger: 'change' }],
  dispatchSource: [{ required: true, message: '请选择派车来源', trigger: 'change' }],
  dispatchDate: [{ required: true, message: '请选择派车日期', trigger: 'change' }],
  plannedDepartureAt: [{ validator: validatePlannedReturnAt, trigger: 'change' }],
  plannedReturnAt: [{ validator: validatePlannedReturnAt, trigger: 'change' }],
  startLocationId: [{ validator: positiveIdValidator('出发地点ID', false), trigger: 'blur' }],
  destinationLocationId: [{ validator: positiveIdValidator('目的地', false), trigger: 'blur' }],
  dispatchPurpose: [{ max: 1000, message: '派车事由不能超过 1000 个字符', trigger: 'blur' }],
  passengerSnapshot: [{ max: 4000, message: '随车人员快照不能超过 4000 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

watch(
  () => form.plannedDepartureAt,
  () => {
    if (form.plannedReturnAt !== '') {
      void nextTick(() => formRef.value?.validateField('plannedReturnAt').catch(() => undefined))
    }
  }
)

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少派车单ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getDispatch(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      applicationId: detail.applicationId ?? '',
      vehicleId: detail.vehicleId ?? '',
      driverId: detail.driverId ?? '',
      dispatchType: (detail.dispatchType || 'OFFICIAL') as VehicleDispatchType,
      dispatchSource: (detail.dispatchSource || 'MANUAL') as VehicleDispatchSource,
      dispatchDate: detail.dispatchDate ?? '',
      plannedDepartureAt: detail.plannedDepartureAt ?? '',
      plannedReturnAt: detail.plannedReturnAt ?? '',
      startLocationId: detail.startLocationId ?? '',
      destinationLocationId: detail.destinationLocationId ?? '',
      dispatchPurpose: detail.dispatchPurpose ?? '',
      passengerSnapshot: detail.passengerSnapshot ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '派车单详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存派车单')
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
  if (form.dispatchDate.trim() === '') {
    ElMessage.warning('请选择派车日期')
    return
  }
  if (form.plannedDepartureAt.trim() !== '' && form.plannedReturnAt.trim() !== ''
    && form.plannedReturnAt.trim() <= form.plannedDepartureAt.trim()) {
    ElMessage.warning('计划返回时间必须晚于计划出发时间')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      applicationId: form.applicationId.trim() || null,
      vehicleId: form.vehicleId.trim(),
      driverId: form.driverId.trim() || null,
      dispatchType: form.dispatchType,
      dispatchSource: form.dispatchSource,
      dispatchDate: form.dispatchDate.trim(),
      plannedDepartureAt: form.plannedDepartureAt.trim() || null,
      plannedReturnAt: form.plannedReturnAt.trim() || null,
      startLocationId: form.startLocationId.trim() || null,
      destinationLocationId: form.destinationLocationId.trim() || null,
      dispatchPurpose: form.dispatchPurpose.trim() || null,
      passengerSnapshot: form.passengerSnapshot.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少派车单ID')
      await updateDispatch(props.recordId, payload)
      ElMessage.success('派车单已更新')
    } else {
      await createDispatch(payload)
      ElMessage.success('派车单已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存派车单失败'))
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
    <div v-loading="loading" class="dispatch-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="dispatch-form__alert"
        title="新建为草稿状态，仅草稿可编辑与确认；确认前必须填写计划出发时间与计划返回时间；驾驶员仅可选择正常（ACTIVE）状态的档案；已报废车辆不可派车。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="关联申请ID" prop="applicationId">
          <el-input v-model="form.applicationId" maxlength="19" placeholder="选填，用车申请ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID（未报废车辆）" style="width: 260px" />
        </el-form-item>
        <el-form-item label="驾驶员" prop="driverId">
          <GadRefInput v-model="form.driverId" kind="driver" :company-id="props.companyId" clearable placeholder="请选择驾驶员" style="width: 260px" />
        </el-form-item>
        <el-form-item label="派车类型" prop="dispatchType">
          <el-select v-model="form.dispatchType" style="width: 240px">
            <el-option
              v-for="item in DISPATCH_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="派车来源" prop="dispatchSource">
          <el-select v-model="form.dispatchSource" style="width: 240px">
            <el-option
              v-for="item in DISPATCH_SOURCE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="派车日期" prop="dispatchDate">
          <el-date-picker
            v-model="form.dispatchDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择派车日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="计划出发时间" prop="plannedDepartureAt">
          <el-date-picker
            v-model="form.plannedDepartureAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="确认派车前必填"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="计划返回时间" prop="plannedReturnAt">
          <el-date-picker
            v-model="form.plannedReturnAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="确认派车前必填，须晚于出发时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="出发地点" prop="startLocationId">
          <GadRefInput v-model="form.startLocationId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择出发地点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="目的地" prop="destinationLocationId">
          <GadRefInput v-model="form.destinationLocationId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择目的地" style="width: 260px" />
        </el-form-item>
        <el-form-item label="派车事由" prop="dispatchPurpose">
          <el-input
            v-model="form.dispatchPurpose"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="随车人员快照" prop="passengerSnapshot">
          <el-input
            v-model="form.passengerSnapshot"
            type="textarea"
            :rows="2"
            maxlength="4000"
            show-word-limit
            placeholder="选填"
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
      <div class="dispatch-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增派车单' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.dispatch-form {
  padding: 0 12px;
}

.dispatch-form__alert {
  margin-bottom: 12px;
}

.dispatch-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
