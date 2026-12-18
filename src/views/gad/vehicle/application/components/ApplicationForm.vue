<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createApplication, getApplication, updateApplication } from '@/api/gad/vehicle/application'
import {
  APPLICATION_TYPE_OPTIONS,
  type VehicleApplicationType
} from '@/types/gad/vehicle/application'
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
const title = computed(() => (isEdit.value ? '编辑用车申请' : '新增用车申请'))

interface ApplicationFormModel {
  siteId: string
  applicantId: string
  applicantName: string
  departmentId: string
  departmentName: string
  contactMobile: string
  applicationType: VehicleApplicationType
  travelPurpose: string
  passengerCount: number | undefined
  departureLocationId: string
  departureAddress: string
  destinationLocationId: string
  destinationAddress: string
  plannedDepartureAt: string
  plannedReturnAt: string
  vehicleCategoryId: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<ApplicationFormModel>({
  siteId: '',
  applicantId: '',
  applicantName: '',
  departmentId: '',
  departmentName: '',
  contactMobile: '',
  applicationType: 'OFFICIAL',
  travelPurpose: '',
  passengerCount: 1,
  departureLocationId: '',
  departureAddress: '',
  destinationLocationId: '',
  destinationAddress: '',
  plannedDepartureAt: '',
  plannedReturnAt: '',
  vehicleCategoryId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    applicantId: '',
    applicantName: '',
    departmentId: '',
    departmentName: '',
    contactMobile: '',
    applicationType: 'OFFICIAL' as VehicleApplicationType,
    travelPurpose: '',
    passengerCount: 1,
    departureLocationId: '',
    departureAddress: '',
    destinationLocationId: '',
    destinationAddress: '',
    plannedDepartureAt: '',
    plannedReturnAt: '',
    vehicleCategoryId: '',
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
  required: () => boolean
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required()) callback(new Error(`请输入${label}`))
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

function validateApplicantName(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (!isEdit.value && text === '') {
    callback(new Error('请输入申请人姓名'))
    return
  }
  if (text.length > 128) {
    callback(new Error('申请人姓名不能超过 128 个字符'))
    return
  }
  callback()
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
  siteId: [{ validator: positiveIdValidator('站点ID', () => true), trigger: 'blur' }],
  applicantId: [{ validator: positiveIdValidator('申请人ID', () => !isEdit.value), trigger: 'blur' }],
  applicantName: [{ validator: validateApplicantName, trigger: 'blur' }],
  departmentId: [{ validator: positiveIdValidator('部门ID', () => false), trigger: 'blur' }],
  departmentName: [{ max: 128, message: '部门名称不能超过 128 个字符', trigger: 'blur' }],
  contactMobile: [{ max: 64, message: '联系电话不能超过 64 个字符', trigger: 'blur' }],
  applicationType: [{ required: true, message: '请选择用车类型', trigger: 'change' }],
  travelPurpose: [
    { required: true, message: '请输入用车事由', trigger: 'blur' },
    { max: 1000, message: '用车事由不能超过 1000 个字符', trigger: 'blur' }
  ],
  departureLocationId: [{ validator: positiveIdValidator('出发地点ID', () => false), trigger: 'blur' }],
  departureAddress: [{ max: 500, message: '出发地址不能超过 500 个字符', trigger: 'blur' }],
  destinationLocationId: [{ validator: positiveIdValidator('目的地', () => false), trigger: 'blur' }],
  destinationAddress: [{ max: 500, message: '目的地地址不能超过 500 个字符', trigger: 'blur' }],
  plannedDepartureAt: [{ required: true, message: '请选择计划出发时间', trigger: 'change' }],
  plannedReturnAt: [{ validator: validatePlannedReturnAt, trigger: 'change' }],
  vehicleCategoryId: [{ validator: positiveIdValidator('车型分类ID', () => false), trigger: 'blur' }],
  remark: [{ max: 2000, message: '备注不能超过 2000 个字符', trigger: 'blur' }]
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
    throw new Error('编辑模式缺少用车申请ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getApplication(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      applicantId: detail.applicantId ?? '',
      applicantName: detail.applicantName ?? '',
      departmentId: detail.departmentId ?? '',
      departmentName: detail.departmentName ?? '',
      contactMobile: detail.contactMobile ?? '',
      applicationType: (detail.applicationType || 'OFFICIAL') as VehicleApplicationType,
      travelPurpose: detail.travelPurpose ?? '',
      passengerCount: detail.passengerCount ?? 1,
      departureLocationId: detail.departureLocationId ?? '',
      departureAddress: detail.departureAddress ?? '',
      destinationLocationId: detail.destinationLocationId ?? '',
      destinationAddress: detail.destinationAddress ?? '',
      plannedDepartureAt: detail.plannedDepartureAt ?? '',
      plannedReturnAt: detail.plannedReturnAt ?? '',
      vehicleCategoryId: detail.vehicleCategoryId ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '用车申请详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存用车申请')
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
  if (!isEdit.value && (form.applicantId.trim() === '' || form.applicantName.trim() === '')) {
    ElMessage.warning('请填写申请人ID与申请人姓名')
    return
  }
  if (form.plannedDepartureAt.trim() === '') {
    ElMessage.warning('请选择计划出发时间')
    return
  }
  if (form.plannedReturnAt.trim() !== ''
    && form.plannedReturnAt.trim() <= form.plannedDepartureAt.trim()) {
    ElMessage.warning('计划返回时间必须晚于计划出发时间')
    return
  }
  const passengerCount = form.passengerCount ?? 1
  if (!Number.isInteger(passengerCount) || passengerCount < 1) {
    ElMessage.warning('乘车人数必须为不小于 1 的整数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      applicantId: form.applicantId.trim() || null,
      applicantName: form.applicantName.trim() || null,
      departmentId: form.departmentId.trim() || null,
      departmentName: form.departmentName.trim() || null,
      contactMobile: form.contactMobile.trim() || null,
      applicationType: form.applicationType,
      travelPurpose: form.travelPurpose.trim(),
      passengerCount,
      departureLocationId: form.departureLocationId.trim() || null,
      departureAddress: form.departureAddress.trim() || null,
      destinationLocationId: form.destinationLocationId.trim() || null,
      destinationAddress: form.destinationAddress.trim() || null,
      plannedDepartureAt: form.plannedDepartureAt.trim(),
      plannedReturnAt: form.plannedReturnAt.trim() || null,
      vehicleCategoryId: form.vehicleCategoryId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少用车申请ID')
      await updateApplication(props.recordId, payload)
      ElMessage.success('用车申请已更新')
    } else {
      await createApplication(payload)
      ElMessage.success('用车申请已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存用车申请失败'))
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
    <div v-loading="loading" class="app-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="app-form__alert"
        title="新建为草稿状态，仅草稿可编辑；申请人信息仅新建时生效，编辑时不可修改；计划返回时间如填写必须晚于出发时间。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="申请人" prop="applicantId">
          <GadRefInput v-model="form.applicantId" kind="user" :company-id="props.companyId" clearable placeholder="请选择申请人" style="width: 260px" :disabled="isEdit" />
          <p v-if="isEdit" class="app-form__hint">申请人信息仅新建时写入，编辑时不可修改。</p>
        </el-form-item>
        <el-form-item label="申请人姓名" prop="applicantName">
          <el-input
            v-model="form.applicantName"
            :disabled="isEdit"
            maxlength="128"
            placeholder="请输入申请人姓名"
          />
        </el-form-item>
        <el-form-item label="部门" prop="departmentId">
          <GadRefInput v-model="form.departmentId" kind="department" :company-id="props.companyId" clearable placeholder="请选择部门" style="width: 260px" />
        </el-form-item>
        <el-form-item label="部门名称" prop="departmentName">
          <el-input v-model="form.departmentName" maxlength="128" placeholder="选填" />
        </el-form-item>
        <el-form-item label="联系电话" prop="contactMobile">
          <el-input v-model="form.contactMobile" maxlength="64" placeholder="选填" style="width: 260px" />
        </el-form-item>
        <el-form-item label="用车类型" prop="applicationType">
          <el-select v-model="form.applicationType" style="width: 240px">
            <el-option
              v-for="item in APPLICATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="用车事由" prop="travelPurpose">
          <el-input
            v-model="form.travelPurpose"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，说明用车事由"
          />
        </el-form-item>
        <el-form-item label="乘车人数">
          <el-input-number
            v-model="form.passengerCount"
            :min="1"
            :precision="0"
            :step="1"
            controls-position="right"
            style="width: 200px"
          />
          <p class="app-form__hint">不小于 1 的整数，默认 1。</p>
        </el-form-item>
        <el-form-item label="出发地点" prop="departureLocationId">
          <GadRefInput v-model="form.departureLocationId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择出发地点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="出发地址" prop="departureAddress">
          <el-input v-model="form.departureAddress" maxlength="500" placeholder="选填" />
        </el-form-item>
        <el-form-item label="目的地" prop="destinationLocationId">
          <GadRefInput v-model="form.destinationLocationId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择目的地" style="width: 260px" />
        </el-form-item>
        <el-form-item label="目的地地址" prop="destinationAddress">
          <el-input v-model="form.destinationAddress" maxlength="500" placeholder="选填" />
        </el-form-item>
        <el-form-item label="计划出发时间" prop="plannedDepartureAt">
          <el-date-picker
            v-model="form.plannedDepartureAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择计划出发时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="计划返回时间" prop="plannedReturnAt">
          <el-date-picker
            v-model="form.plannedReturnAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选填，须晚于计划出发时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="车型分类ID" prop="vehicleCategoryId">
          <el-input v-model="form.vehicleCategoryId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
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
      <div class="app-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增申请' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.app-form {
  padding: 0 12px;
}

.app-form__alert {
  margin-bottom: 12px;
}

.app-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.app-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
