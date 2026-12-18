<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createAccident, getAccident, updateAccident } from '@/api/gad/vehicle/accident'
import {
  ACCIDENT_RESPONSIBILITY_OPTIONS,
  ACCIDENT_SEVERITY_OPTIONS,
  ACCIDENT_TYPE_OPTIONS,
  type AccidentResponsibilityType,
  type AccidentSeverityLevel,
  type AccidentType
} from '@/types/gad/vehicle/accident'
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
const title = computed(() => (isEdit.value ? '编辑事故记录' : '上报事故记录'))

interface AccidentFormModel {
  siteId: string
  vehicleId: string
  driverId: string
  tripId: string
  accidentAt: string
  accidentLocation: string
  accidentType: AccidentType | ''
  severityLevel: AccidentSeverityLevel
  accidentDescription: string
  injuryDescription: string
  propertyLossAmount: number | undefined
  currencyCode: string
  responsibilityType: AccidentResponsibilityType | ''
  fileRelationId: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<AccidentFormModel>({
  siteId: '',
  vehicleId: '',
  driverId: '',
  tripId: '',
  accidentAt: '',
  accidentLocation: '',
  accidentType: '',
  severityLevel: 'MINOR',
  accidentDescription: '',
  injuryDescription: '',
  propertyLossAmount: undefined,
  currencyCode: 'CNY',
  responsibilityType: '',
  fileRelationId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    driverId: '',
    tripId: '',
    accidentAt: '',
    accidentLocation: '',
    accidentType: '' as AccidentType | '',
    severityLevel: 'MINOR' as AccidentSeverityLevel,
    accidentDescription: '',
    injuryDescription: '',
    propertyLossAmount: undefined,
    currencyCode: 'CNY',
    responsibilityType: '' as AccidentResponsibilityType | '',
    fileRelationId: '',
    remark: ''
  })
}

function toNumberOrUndefined(value?: string | null): number | undefined {
  if (value === null || value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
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

function propertyLossValidator(
  _rule: unknown,
  value: number | undefined | null,
  callback: (error?: string | Error) => void
): void {
  if (value === undefined || value === null) {
    callback()
    return
  }
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    callback(new Error('财产损失金额不能为负数'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  driverId: [{ validator: positiveIdValidator('驾驶员档案ID', false), trigger: 'blur' }],
  tripId: [{ validator: positiveIdValidator('行程ID', false), trigger: 'blur' }],
  fileRelationId: [{ validator: positiveIdValidator('事故资料附件ID', false), trigger: 'blur' }],
  accidentAt: [{ required: true, message: '请选择事故发生时间', trigger: 'change' }],
  accidentLocation: [{ max: 500, message: '事故地点不能超过 500 个字符', trigger: 'blur' }],
  accidentType: [{ required: true, message: '请选择事故类型', trigger: 'change' }],
  severityLevel: [{ required: true, message: '请选择事故严重程度', trigger: 'change' }],
  accidentDescription: [
    { required: true, message: '请输入事故经过及说明', trigger: 'blur' },
    { max: 3000, message: '事故经过及说明不能超过 3000 个字符', trigger: 'blur' }
  ],
  injuryDescription: [{ max: 2000, message: '人员伤害情况不能超过 2000 个字符', trigger: 'blur' }],
  propertyLossAmount: [{ validator: propertyLossValidator, trigger: 'change' }],
  currencyCode: [{ max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少事故记录ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getAccident(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      vehicleId: detail.vehicleId ?? '',
      driverId: detail.driverId ?? '',
      tripId: detail.tripId ?? '',
      accidentAt: detail.accidentAt ?? '',
      accidentLocation: detail.accidentLocation ?? '',
      accidentType: (detail.accidentType || '') as AccidentType | '',
      severityLevel: (detail.severityLevel || 'MINOR') as AccidentSeverityLevel,
      accidentDescription: detail.accidentDescription ?? '',
      injuryDescription: detail.injuryDescription ?? '',
      propertyLossAmount: toNumberOrUndefined(detail.propertyLossAmount),
      currencyCode: detail.currencyCode ?? 'CNY',
      responsibilityType: (detail.responsibilityType || '') as AccidentResponsibilityType | '',
      fileRelationId: detail.fileRelationId ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '事故记录详情加载失败'))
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
      ElMessage.warning('缺少公司信息，无法保存事故记录')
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
  if (!form.accidentType) {
    ElMessage.warning('请选择事故类型')
    return
  }
  if (form.accidentDescription.trim() === '') {
    ElMessage.warning('请输入事故经过及说明')
    return
  }
  if (form.propertyLossAmount !== undefined && form.propertyLossAmount < 0) {
    ElMessage.warning('财产损失金额不能为负数')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      driverId: form.driverId.trim() || null,
      tripId: form.tripId.trim() || null,
      accidentAt: form.accidentAt.trim(),
      accidentLocation: form.accidentLocation.trim() || null,
      accidentType: form.accidentType,
      severityLevel: form.severityLevel,
      accidentDescription: form.accidentDescription.trim(),
      injuryDescription: form.injuryDescription.trim() || null,
      propertyLossAmount: form.propertyLossAmount ?? null,
      currencyCode: form.currencyCode.trim() || null,
      responsibilityType: form.responsibilityType || null,
      fileRelationId: form.fileRelationId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少事故记录ID')
      await updateAccident(props.recordId, payload)
      ElMessage.success('事故记录已更新')
    } else {
      await createAccident(payload)
      ElMessage.success('事故记录已上报')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存事故记录失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="760px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="accident-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="accident-form__alert"
        title="新建事故记录状态为「已报告」；仅非「已结案」记录可修改；车辆须为未报废车辆，驾驶员档案须存在；严重程度缺省为「轻微」。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID（未报废车辆）" style="width: 260px" />
        </el-form-item>
        <el-form-item label="驾驶员档案" prop="driverId">
          <GadRefInput v-model="form.driverId" kind="driver" :company-id="props.companyId" clearable placeholder="请选择驾驶员档案" style="width: 260px" />
        </el-form-item>
        <el-form-item label="行程ID" prop="tripId">
          <el-input v-model="form.tripId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="事故发生时间" prop="accidentAt">
          <el-date-picker
            v-model="form.accidentAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择事故发生时间"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item label="事故地点" prop="accidentLocation">
          <el-input v-model="form.accidentLocation" maxlength="500" placeholder="选填" style="width: 380px" />
        </el-form-item>
        <el-form-item label="事故类型" prop="accidentType">
          <el-select v-model="form.accidentType" placeholder="请选择" style="width: 240px">
            <el-option
              v-for="item in ACCIDENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="严重程度" prop="severityLevel">
          <el-select v-model="form.severityLevel" style="width: 240px">
            <el-option
              v-for="item in ACCIDENT_SEVERITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="事故经过及说明" prop="accidentDescription">
          <el-input
            v-model="form.accidentDescription"
            type="textarea"
            :rows="4"
            maxlength="3000"
            show-word-limit
            placeholder="必填，最长 3000 字符"
          />
        </el-form-item>
        <el-form-item label="人员伤害情况" prop="injuryDescription">
          <el-input
            v-model="form.injuryDescription"
            type="textarea"
            :rows="2"
            maxlength="2000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
        <el-form-item label="财产损失金额" prop="propertyLossAmount">
          <el-input-number
            v-model="form.propertyLossAmount"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="选填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="币种" prop="currencyCode">
          <el-input v-model="form.currencyCode" maxlength="8" placeholder="选填，如 CNY" style="width: 160px" />
        </el-form-item>
        <el-form-item label="责任类型" prop="responsibilityType">
          <el-select v-model="form.responsibilityType" clearable placeholder="选填，待认定可留空" style="width: 240px">
            <el-option
              v-for="item in ACCIDENT_RESPONSIBILITY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="事故资料附件ID" prop="fileRelationId">
          <el-input v-model="form.fileRelationId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="accident-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '上报事故记录' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.accident-form {
  padding: 0 12px;
}

.accident-form__alert {
  margin-bottom: 12px;
}

.accident-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
