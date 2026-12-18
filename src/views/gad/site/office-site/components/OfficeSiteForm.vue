<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import EmployeeSelect from '@/components/gad/common/selector/EmployeeSelect.vue'
import LocationSelect from '@/components/gad/common/selector/LocationSelect.vue'
import { createOfficeSite, updateOfficeSite } from '@/api/gad/site/office-site'
import type {
  OfficeSiteDetail,
  OfficeSitePurposeOption,
  OfficeSiteSaveRequest
} from '@/types/gad/site/office-site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 办公场所新增 / 编辑抽屉。
 *
 * 后端已冻结的约束：
 * - 新建默认 DRAFT，页面不提供「直接建成启用」；
 * - 同一公司 + 地点 + 用途唯一，前端不预判，重复由后端拒绝并原样提示；
 * - 编辑时地点与用途不可变，服务端会拒绝变更；这里直接禁用，避免用户白填。
 */
const props = defineProps<{
  modelValue: boolean
  /** null 表示新增；编辑时传详情（带 version） */
  record: OfficeSiteDetail | null
  companyId: string
  purposes: OfficeSitePurposeOption[]
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

interface FormModel {
  locationId: string
  purposeCode: string
  contactEmployeeId: string
  contactPhone: string
  effectiveDate: string
  description: string
  remark: string
}

const formRef = ref<FormInstance>()
const saving = ref(false)

const form = reactive<FormModel>({
  locationId: '',
  purposeCode: '',
  contactEmployeeId: '',
  contactPhone: '',
  effectiveDate: '',
  description: '',
  remark: ''
})

const isEdit = computed(() => props.record !== null)
const title = computed(() => (isEdit.value ? '编辑办公场所' : '新增办公场所'))

function handleLocationUpdate(value: string | string[] | null): void {
  form.locationId = Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function handleEmployeeUpdate(value: string | string[] | null): void {
  form.contactEmployeeId = Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function fillForm(): void {
  const record = props.record
  form.locationId = record?.locationId ?? ''
  form.purposeCode = record?.purposeCode ?? ''
  form.contactEmployeeId = record?.contactEmployeeId ?? ''
  form.contactPhone = record?.contactPhone ?? ''
  form.effectiveDate = record?.effectiveDate ?? ''
  form.description = record?.description ?? ''
  form.remark = record?.remark ?? ''
}

watch(
  () => props.modelValue,
  (visible: boolean) => {
    if (!visible) return
    fillForm()
    void nextTick(() => formRef.value?.clearValidate())
  }
)

const rules: FormRules = {
  locationId: [{ required: true, message: '请选择关联地点', trigger: 'change' }],
  purposeCode: [{ required: true, message: '请选择场所用途', trigger: 'change' }],
  contactPhone: [
    {
      validator: (_rule: unknown, value: string, callback: (error?: string | Error) => void) => {
        if (value === '' || value === undefined) {
          callback()
          return
        }
        const valid = /^1[3-9]\d{9}$/.test(value) || /^0\d{2,3}-\d{7,8}$/.test(value)
        callback(valid ? undefined : new Error('请输入手机号或带区号的固定电话，如 0512-12345678'))
      },
      trigger: 'blur'
    }
  ],
  effectiveDate: [
    {
      validator: (_rule: unknown, value: string, callback: (error?: string | Error) => void) => {
        if (value === '' || value === undefined) {
          callback()
          return
        }
        callback(/^\d{4}-\d{2}-\d{2}$/.test(value) ? undefined : new Error('日期格式必须为 YYYY-MM-DD'))
      },
      trigger: 'change'
    }
  ]
}

function optional(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function payload(): OfficeSiteSaveRequest {
  const base: OfficeSiteSaveRequest = {
    companyId: props.companyId,
    locationId: form.locationId,
    purposeCode: form.purposeCode,
    contactEmployeeId: optional(form.contactEmployeeId),
    contactPhone: optional(form.contactPhone),
    effectiveDate: optional(form.effectiveDate),
    description: optional(form.description),
    remark: optional(form.remark)
  }
  if (props.record) {
    base.version = props.record.version
  }
  return base
}

function errorMessage(error: unknown): string {
  return normalizeError(error).message
}

async function handleSubmit(): Promise<void> {
  const instance = formRef.value
  if (!instance) return
  try {
    await instance.validate()
  } catch {
    return
  }

  saving.value = true
  try {
    if (props.record) {
      await updateOfficeSite(props.record.id, payload())
      ElMessage.success('已保存修改')
    } else {
      await createOfficeSite(payload())
      ElMessage.success('已创建草稿，启用后才参与场所分配')
    }
    emit('saved')
    emit('update:modelValue', false)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    :title="title"
    size="640px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="110px"
      @submit.prevent="handleSubmit"
    >
      <el-form-item label="关联地点" prop="locationId">
        <el-input
          v-if="isEdit"
          :model-value="record?.locationName || record?.locationId"
          disabled
        />
        <LocationSelect
          v-else
          :model-value="form.locationId"
          :company-id="companyId"
          domain-code="OFFICE"
          placeholder="搜索顶级办公地点下的可选地点"
          @update:model-value="handleLocationUpdate"
        />
        <p class="form__hint">
          仅可选择地点主档（site）中顶级办公领域下的启用地点；场所名称、类型、地址统一取自地点档案，不再在本模块复制字段。
        </p>
      </el-form-item>


      <el-form-item label="场所用途" prop="purposeCode">
        <el-select
          v-model="form.purposeCode"
          placeholder="请选择场所用途"
          :disabled="isEdit"
          style="width: 100%"
        >
          <el-option
            v-for="item in purposes"
            :key="item.id"
            :label="item.label"
            :value="item.code ?? item.id"
            :disabled="item.disabled"
          />
        </el-select>
        <p class="form__hint">同一地点同一用途只能有一个档案，重复创建会被后端拒绝。</p>
      </el-form-item>


      <el-form-item label="场所联系人">
        <EmployeeSelect
          :model-value="form.contactEmployeeId"
          :company-id="companyId"
          :fallback-label="form.contactEmployeeId ? '员工 ' + form.contactEmployeeId : ''"
          placeholder="搜索员工（HRM）"
          @update:model-value="handleEmployeeUpdate"
        />
        <p class="form__hint">只保存 HRM 员工 ID，不复制员工姓名与部门。</p>
      </el-form-item>

      <el-form-item label="联系电话" prop="contactPhone">
        <el-input v-model="form.contactPhone" maxlength="32" placeholder="选填" />
      </el-form-item>


      <el-form-item label="生效日期" prop="effectiveDate">
        <el-date-picker
          v-model="form.effectiveDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="选填"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item label="场所说明">
        <el-input
          v-model="form.description"
          type="textarea"
          :rows="3"
          maxlength="1000"
          show-word-limit
          placeholder="选填，最多 1000 字"
        />
      </el-form-item>

      <el-form-item label="备注">
        <el-input
          v-model="form.remark"
          type="textarea"
          :rows="2"
          maxlength="500"
          show-word-limit
          placeholder="选填，最多 500 字"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取 消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">
        保 存
      </el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.form__hint {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
</style>

