<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import EmployeeSelect from '@/components/gad/common/selector/EmployeeSelect.vue'
import LocationSelect from '@/components/gad/common/selector/LocationSelect.vue'
import FileUpload from '@/components/gad/common/upload/FileUpload.vue'
import {
  createOfficeLocation,
  updateOfficeLocation
} from '@/api/gad/site/office-location'
import type {
  OfficeLocationAttachment,
  OfficeLocationDetail,
  OfficeLocationOption,
  OfficeLocationSaveRequest,
  OfficeLocationUpdateRequest
} from '@/types/gad/site/office-location'
import type { FileUploadResult } from '@/types/gad/common/file'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { clearOfficeLocationCompanyScopedIds } from '../office-location-page'
import {
  isValidOfficeLocationDate,
  isValidOfficeLocationPhone
} from '../office-location-view'

/**
 * 办公场所新增 / 编辑抽屉（GAD-FE-04.4.6.3）。
 *
 * 已冻结的规则：
 * - 新建默认 DRAFT，页面不提供「直接建成启用」；
 * - 同一公司 + 地点 + 用途唯一，前端不预判，重复由后端拒绝；
 * - 编辑时地点与用途不可变，服务端会拒绝变更；这里禁用输入，避免白填；
 * - 编辑提交必须带详情接口返回的 version；
 * - 公司切换后，地点、责任人等旧公司 ID 必须立刻清空，不能带到新公司提交。
 *
 * 附件：当前后端没有办公场所附件关系接口，默认 `attachmentsEnabled=false`，
 * 表单只说明缺口、不提供假上传。文件服务与绑定接口落地后，由父页面把
 * `attachmentsEnabled` 打开，表单自身只维护已上传文件的 ID 列表（父组件持有真值），
 * 并且「单据创建 + 附件绑定」必须是后端一个事务；前端不会把「单据建成、附件没绑上」
 * 当成整体失败去重试创建。
 */

const props = defineProps<{
  modelValue: boolean
  /** null 表示新增；编辑时传详情（必须带 version） */
  record: OfficeLocationDetail | null
  companyId: string
  companyName?: string
  purposes: OfficeLocationOption[]
  /** 后端是否已具备文件服务与附件绑定能力；false 时只展示缺口说明 */
  attachmentsEnabled?: boolean
  /** 嵌入地点档案页时按当前选中地点预填并锁定关联地点 */
  fixedLocationId?: string
  fixedLocationName?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

interface FormModel {
  locationId: string
  officeLocationName: string
  purposeCode: string
  responsibleEmployeeId: string
  contactPhone: string
  siteType: string
  addressDescription: string
  effectiveDate: string
  description: string
  remark: string
}

const formRef = ref<FormInstance>()
const saving = ref(false)
/** 父组件维护的已上传文件列表；表单只在这里持有引用，不自己拼 ID */
const attachmentUploads = ref<FileUploadResult[]>([])

const attachmentsEnabled = computed(() => props.attachmentsEnabled === true)

const attachmentFileIds = computed(() =>
  attachmentUploads.value.map((item: FileUploadResult) => item.fileId)
)

const form = reactive<FormModel>({
  locationId: '',
  officeLocationName: '',
  purposeCode: '',
  responsibleEmployeeId: '',
  contactPhone: '',
  siteType: '',
  addressDescription: '',
  effectiveDate: '',
  description: '',
  remark: ''
})

const isEdit = computed(() => props.record !== null)
const title = computed(() => (isEdit.value ? '编辑办公场所' : '新增办公场所'))

function fixedLocationIdValue(): string {
  return cleanId(props.fixedLocationId ?? '')
}

const locationLocked = computed(
  () => isEdit.value || fixedLocationIdValue() !== ''
)

function cleanId(value: string): string {
  return value.trim()
}

function handleLocationUpdate(value: string | string[] | null): void {
  form.locationId = Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function handleEmployeeUpdate(value: string | string[] | null): void {
  form.responsibleEmployeeId = Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function fillForm(): void {
  const record = props.record
  form.locationId = record?.locationId ?? fixedLocationIdValue()
  form.officeLocationName = record?.officeLocationName ?? ''
  form.purposeCode = record?.purposeCode ?? ''
  form.responsibleEmployeeId = record?.responsibleEmployeeId ?? ''
  form.contactPhone = record?.contactPhone ?? ''
  form.siteType = record?.siteType ?? ''
  form.addressDescription = record?.addressDescription ?? ''
  form.effectiveDate = record?.effectiveDate ?? ''
  form.description = record?.description ?? ''
  form.remark = record?.remark ?? ''
  // 已绑定的附件只能作为「已有文件」回显；没有文件服务时保持空列表，
  // 不用列表行数据凑一个假附件。
  attachmentUploads.value = attachmentsEnabled.value
    ? (record?.attachments ?? []).map((item: OfficeLocationAttachment) => ({
        fileId: item.fileId,
        fileName: item.fileName,
        originalName: item.fileName,
        status: 'TEMPORARY' as const
      }))
    : []
}

/**
 * 公司切换清理。
 *
 * 组件层 `RemoteSelect` 也会在 companyId 变化时 emit 一次空值，
 * 但页面层必须自己先清业务模型，不能依赖组件事件是否到达。
 */
watch(
  () => props.companyId,
  (value: string | undefined, oldValue: string | undefined) => {
    if (oldValue === undefined || value === oldValue) return
    clearOfficeLocationCompanyScopedIds(form)
    if (!props.record && fixedLocationIdValue() !== '') {
      form.locationId = fixedLocationIdValue()
    }
    // 附件同样绑定在当前公司单据上，切公司必须一起清，避免把 A 公司的文件
    // 带到 B 公司的档案里；后端拒绝跨公司引用，但前端不能靠后端兜。
    attachmentUploads.value = []
    void nextTick(() => formRef.value?.clearValidate(['locationId']))
  }
)

watch(
  () => props.modelValue,
  (visible: boolean) => {
    if (!visible) return
    fillForm()
    void nextTick(() => formRef.value?.clearValidate())
  }
)

watch(
  () => props.record,
  () => {
    if (props.modelValue) fillForm()
  }
)

const rules: FormRules = {
  locationId: [{ required: true, message: '请选择关联地点', trigger: 'change' }],
  officeLocationName: [
    { required: true, message: '请输入办公场所名称', trigger: 'blur' },
    { max: 128, message: '名称不能超过 128 个字符', trigger: 'blur' }
  ],
  purposeCode: [{ required: true, message: '请选择场所用途', trigger: 'change' }],
  contactPhone: [
    {
      validator: (_rule: unknown, value: string, callback: (error?: string | Error) => void) => {
        callback(
          isValidOfficeLocationPhone(value ?? '')
            ? undefined
            : new Error('请输入手机号或带区号的固定电话，如 0512-12345678')
        )
      },
      trigger: 'blur'
    }
  ],
  effectiveDate: [
    {
      validator: (_rule: unknown, value: string, callback: (error?: string | Error) => void) => {
        callback(
          isValidOfficeLocationDate(value ?? '')
            ? undefined
            : new Error('日期格式必须为 YYYY-MM-DD')
        )
      },
      trigger: 'change'
    }
  ]
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function buildSaveRequest(): OfficeLocationSaveRequest {
  return {
    companyId: props.companyId,
    locationId: form.locationId,
    purposeCode: form.purposeCode,
    officeLocationName: form.officeLocationName.trim(),
    responsibleEmployeeId: optionalText(form.responsibleEmployeeId),
    contactPhone: optionalText(form.contactPhone),
    siteType: optionalText(form.siteType),
    addressDescription: optionalText(form.addressDescription),
    effectiveDate: optionalText(form.effectiveDate),
    description: optionalText(form.description),
    remark: optionalText(form.remark),
    // 文件服务未接入时恒为空数组；适配层遇到非空数组会显式失败，不会静默丢弃。
    attachmentFileIds: attachmentsEnabled.value ? [...attachmentFileIds.value] : []
  }
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function handleSubmit(): Promise<void> {
  const instance = formRef.value
  if (!instance) return
  try {
    await instance.validate()
  } catch {
    return
  }

  const record = props.record
  const editVersion = record?.version
  if (record && typeof editVersion !== 'number') {
    ElMessage.error('详情缺少版本号，无法安全保存；请关闭后重新打开详情再编辑')
    return
  }

  saving.value = true
  try {
    if (record && typeof editVersion === 'number') {
      const payload: OfficeLocationUpdateRequest = {
        ...buildSaveRequest(),
        version: editVersion
      }
      await updateOfficeLocation(record.id, payload)
      ElMessage.success('已保存修改')
    } else {
      await createOfficeLocation(buildSaveRequest())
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
    size="680px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="新建为草稿；同一公司下同一地点同一用途只能有一个档案；编辑不能改地点和用途"
      class="form__alert"
    />

    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="112px"
      @submit.prevent="handleSubmit"
    >
      <el-form-item label="所属公司">
        <el-input :model-value="companyName || companyId" disabled />
      </el-form-item>

      <el-form-item label="关联地点" prop="locationId">
        <el-input
          v-if="locationLocked"
          :model-value="
            isEdit
              ? record?.locationName || record?.locationId
              : fixedLocationName || fixedLocationId
          "
          disabled
        />
        <LocationSelect
          v-else
          :model-value="form.locationId"
          :company-id="companyId"
          placeholder="搜索地点名称或编码"
          @update:model-value="handleLocationUpdate"
        />
        <p class="form__hint">
          地点来自地点主档（site），GAD 只引用不复制；切换公司会清空已选地点。
        </p>
      </el-form-item>

      <el-form-item label="场所编号" v-if="isEdit">
        <el-input :model-value="record?.officeLocationNo" disabled />
        <p class="form__hint">编号由后端建档时生成，不在此处修改。</p>
      </el-form-item>

      <el-form-item label="场所名称" prop="officeLocationName">
        <el-input
          v-model="form.officeLocationName"
          maxlength="128"
          show-word-limit
          placeholder="如：一厂 A 栋 3F 行政办公室"
        />
      </el-form-item>

      <el-form-item label="场所用途" prop="purposeCode">
        <el-select
          v-if="!isEdit"
          v-model="form.purposeCode"
          placeholder="请选择场所用途"
          style="width: 100%"
        >
          <el-option
            v-for="item in purposes"
            :key="item.value"
            :label="item.label"
            :value="item.value"
            :disabled="item.disabled"
          />
        </el-select>
        <el-input
          v-else
          :model-value="record?.purposeName || record?.purposeCode"
          disabled
        />
        <p class="form__hint">
          用途来自后端用途字典；编辑时不可变更，避免改出一条新的唯一约束记录。
        </p>
      </el-form-item>

      <el-form-item label="场所类型">
        <el-input v-model="form.siteType" maxlength="32" placeholder="选填，最多 32 个字符" />
      </el-form-item>

      <el-form-item label="责任人">
        <EmployeeSelect
          :model-value="form.responsibleEmployeeId"
          :company-id="companyId"
          :fallback-label="
            form.responsibleEmployeeId
              ? record?.responsibleEmployeeName || '员工 ' + form.responsibleEmployeeId
              : ''
          "
          placeholder="搜索员工（HRM）"
          @update:model-value="handleEmployeeUpdate"
        />
        <p class="form__hint">
          只保存 HRM 员工 ID，不复制员工姓名与部门；切换公司会清空已选责任人。
        </p>
      </el-form-item>

      <el-form-item label="联系电话" prop="contactPhone">
        <el-input v-model="form.contactPhone" maxlength="32" placeholder="选填" />
      </el-form-item>

      <el-form-item label="详细地址">
        <el-input
          v-model="form.addressDescription"
          maxlength="500"
          placeholder="选填，最多 500 个字符"
        />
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

      <el-form-item label="档案版本" v-if="isEdit">
        <el-input :model-value="record?.version" disabled />
        <p class="form__hint">提交时原样回传，后端用乐观锁挡住并发修改。</p>
      </el-form-item>

      <el-form-item label="附件资料">
        <FileUpload
          v-if="attachmentsEnabled"
          v-model="attachmentUploads"
          :max-count="10"
        />
        <el-alert
          v-else
          type="warning"
          :closable="false"
          show-icon
          title="文件服务尚未接入；本轮不提供上传入口，也不会静默丢弃附件"
        />
        <p class="form__hint">
          {{
            attachmentsEnabled
              ? '附件先上传为临时文件，保存时由后端在一个事务里完成单据与附件绑定；绑定失败不会留下半成品单据。'
              : '办公场所表当前没有附件列，后端也没有文件 Controller。接入统一文件服务后再绑定。'
          }}
        </p>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取 消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">保 存</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.form__alert {
  margin-bottom: 12px;
}

.form__hint {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
</style>
