<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createServiceProvider,
  getServiceProvider,
  listServiceProviderCategoryOptions,
  updateServiceProvider
} from '@/api/gad/service-provider'
import type {
  GadId,
  ServiceProviderCategoryOption,
  ServiceProviderFormModel,
  ServiceProviderUpdateRequest,
  SupplierReference
} from '@/types/gad/service-provider'
import type { GadFileUploadResult } from '@/types/gad/common/file'
import GadFileUpload from '@/components/gad/upload/GadFileUpload.vue'
import { normalizeGadError } from '@/utils/gad/error-normalizer'
import {
  buildServiceProviderPayload,
  clearSupplierLinkedContact,
  isServiceProviderFormReady,
  parseSupplierIdInput,
  resolveServiceProviderVersion
} from '../service-provider-form'
import ServiceProviderSupplierPanel from './ServiceProviderSupplierPanel.vue'
import ServiceProviderLocationPanel from './ServiceProviderLocationPanel.vue'

/**
 * 行政服务商新增 / 编辑抽屉（GAD-FE-04.4.7.4）。
 *
 * 这一版解决四个历史问题：
 * 1. 供应商切换后联系人残留：切供应商一律清空 contact_* 三列，不合并、不保留；
 * 2. 公司切换后跨公司数据残留：公司变更清供应商、供应商快照、联系人、服务区域；
 * 3. 异步回显错位：详情、分类、供应商快照各自独立请求序号，
 *    并用「当前 supplierId 是否仍等于发起请求的值」二次校验，旧响应不能覆盖新数据；
 * 4. 附件与保存不一致：附件开关由后端 `attachmentServiceAvailable` 决定，
 *    关闭时不提供上传入口；保存失败不吞错，也不把「单据建成」当成整体成功重试。
 *
 * 两处诚实的缺口：
 * - 供应商选择器：供应商模块没有公开选择接口，本轮用「供应商 ID」输入做联调，
 *   接口落地后换成 GadSupplierSelect，只改供应商那一段模板与一个解析函数；
 * - 服务区域：DDL 只有 `service_area` 文本列，多选需先有地点关联表（待 D-6）。
 */

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  serviceProviderId?: GadId
  /** 列表页当前公司上下文：新增时的默认公司，编辑时用于按公司取详情 */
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

const loading = ref(false)
const submitting = ref(false)
const categoryLoading = ref(false)

const formRef = ref<FormInstance>()

const form = reactive<ServiceProviderFormModel>({
  providerName: '',
  serviceCategory: '',
  attachmentFileIds: []
})

const attachmentUploads = ref<GadFileUploadResult[]>([])
const attachmentsEnabled = ref(false)

const categoryOptions = ref<ServiceProviderCategoryOption[]>([])
/** 分类字典接口不可用时的降级：允许直接填编码 */
const categoryFallbackToInput = ref(false)

const supplierReference = ref<SupplierReference>()
/** 供应商选择器未接入前的临时输入值 */
const supplierIdInput = ref('')

const recordStatus = ref<string>('')
const recordCode = ref<string>('')

const loadedVersion = ref<number>()

/** 详情请求序号：编辑加载、关闭抽屉都要能让旧请求失效 */
let detailSeq = 0
/** 分类请求序号：切换抽屉时旧响应不能写进新表单 */
let categorySeq = 0

const rules: FormRules = {
  companyId: [{ required: true, message: '请选择所属公司', trigger: 'change' }],
  supplierId: [{ required: true, message: '请选择或填写供应商', trigger: 'change' }],
  providerName: [
    { required: true, message: '请输入服务商名称', trigger: 'blur' },
    { min: 2, max: 200, message: '名称长度为 2 至 200 个字符', trigger: 'blur' }
  ],
  serviceCategory: [{ required: true, message: '请选择或填写服务类别', trigger: 'change' }],
  contactEmail: [
    {
      validator: (_rule: unknown, value: string, callback: (error?: string | Error) => void) => {
        const text = (value ?? '').trim()
        if (text === '') {
          callback()
          return
        }
        callback(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? undefined : new Error('邮箱格式不正确'))
      },
      trigger: 'blur'
    }
  ]
}

function resetForm(): void {
  Object.assign(form, {
    companyId: props.companyId === '' ? undefined : props.companyId,
    supplierId: undefined,
    providerName: '',
    serviceCategory: '',
    serviceScope: '',
    serviceArea: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    qualificationNote: '',
    remark: '',
    attachmentFileIds: [],
    version: undefined
  })
  attachmentUploads.value = []
  attachmentsEnabled.value = false
  supplierReference.value = undefined
  supplierIdInput.value = ''
  recordStatus.value = ''
  recordCode.value = ''
  loadedVersion.value = undefined
}

function invalidatePending(): void {
  detailSeq += 1
  categorySeq += 1
}

/** 供应商变更：联系人快照必须清空，避免串档（SP-FORM-05） */
function handleSupplierChange(value?: GadId): void {
  form.supplierId = value
  if (!value) return
  clearSupplierLinkedContact(form)
  ElMessage.info('已切换供应商，原主要联系人已清空，请按新供应商重新填写')
}

/**
 * 公司上下文变化（列表页切公司）：供应商、供应商快照、联系人、服务区域都属于旧公司，
 * 一律清空；不清就会出现「A 公司的档案挂到 B 公司」的串档数据。
 */
watch(
  () => props.companyId,
  (value, oldValue) => {
    if (oldValue === undefined || value === oldValue) return

    form.companyId = value === '' ? undefined : value
    form.supplierId = undefined
    supplierIdInput.value = ''
    supplierReference.value = undefined
    clearSupplierLinkedContact(form)
    form.serviceArea = ''
    form.version = undefined
    loadedVersion.value = undefined
    invalidatePending()
    if (value) void loadCategories(value)
  }
)

/** 临时输入：只接受纯数字 Snowflake ID */
function handleSupplierIdInput(raw: string): void {
  supplierIdInput.value = raw
  const parsed = parseSupplierIdInput(raw)
  if (raw.trim() !== '' && parsed === undefined) {
    ElMessage.warning('供应商 ID 只能是数字，请核对后重新填写')
    return
  }
  handleSupplierChange(parsed)
}

function handleAttachmentChange(value: GadFileUploadResult[]): void {
  attachmentUploads.value = value
  form.attachmentFileIds = value.map((item) => item.fileId)
}

async function loadCategories(companyId: GadId): Promise<void> {
  const seq = categorySeq + 1
  categorySeq = seq
  categoryLoading.value = true
  try {
    const options = await listServiceProviderCategoryOptions({ companyId })
    if (seq !== categorySeq) return
    categoryOptions.value = options
    // 后端有字典就用下拉；空数组说明字典未配置，允许直接填编码
    categoryFallbackToInput.value = options.length === 0
  } catch {
    if (seq !== categorySeq) return
    categoryOptions.value = []
    categoryFallbackToInput.value = true
  } finally {
    if (seq === categorySeq) categoryLoading.value = false
  }
}

async function loadEditDetail(): Promise<void> {
  if (!props.serviceProviderId) {
    throw new Error('编辑模式缺少服务商 ID')
  }
  if (!props.companyId) {
    throw new Error('编辑模式缺少公司上下文，无法按公司取详情')
  }

  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getServiceProvider(props.serviceProviderId, props.companyId)
    if (seq !== detailSeq) return

    form.companyId = detail.companyId
    form.supplierId = detail.supplierId
    form.providerName = detail.providerName
    form.serviceCategory = detail.serviceCategory
    form.serviceScope = detail.serviceScope ?? ''
    form.serviceArea = detail.serviceArea ?? ''
    form.contactName = detail.contactName ?? ''
    form.contactPhone = detail.contactPhone ?? ''
    form.contactEmail = detail.contactEmail ?? ''
    form.qualificationNote = detail.qualificationNote ?? ''
    form.remark = detail.remark ?? ''
    form.version = resolveServiceProviderVersion(detail.version)
    loadedVersion.value = form.version

    supplierIdInput.value = detail.supplierId ?? ''
    supplierReference.value = detail.supplierReference

    recordStatus.value = detail.status
    recordCode.value = detail.providerCode

    attachmentsEnabled.value = detail.attachmentServiceAvailable === true
    attachmentUploads.value = attachmentsEnabled.value
      ? detail.attachments.map((item) => ({
          fileId: item.fileId,
          fileName: item.fileName,
          originalName: item.fileName,
          status: 'TEMPORARY' as const
        }))
      : []
    form.attachmentFileIds = attachmentUploads.value.map((item) => item.fileId)

    // 供应商主档信息缺失时不影响编辑，但要让用户知道原因
    if (detail.supplierId && !detail.supplierReference) {
      ElMessage.warning('供应商主档信息未返回，已按供应商 ID 回显；请联系管理员核对供应商关联')
    }
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '服务商详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeGadError(error)
  if (normalized.httpStatus === 409) return '记录已被其他用户修改，请关闭后重新打开'
  return normalized.traceId === undefined
    ? normalized.message || fallback
    : `${normalized.message || fallback}（追踪号 ${normalized.traceId}）`
}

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

  if (!isServiceProviderFormReady(form)) {
    ElMessage.warning('请先选择公司、供应商，并填写名称与服务类别')
    return
  }

  submitting.value = true
  try {
    const payload = buildServiceProviderPayload(form, {
      attachmentsEnabled: attachmentsEnabled.value
    })

    if (isEdit.value) {
      if (!props.serviceProviderId) throw new Error('缺少服务商 ID')
      const updatePayload: ServiceProviderUpdateRequest = {
        ...payload,
        version: loadedVersion.value
      }
      await updateServiceProvider(props.serviceProviderId, updatePayload)
      ElMessage.success('修改成功')
    } else {
      await createServiceProvider(payload)
      ElMessage.success('新增成功，档案启用后才可被业务引用')
    }

    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存服务商档案失败'))
  } finally {
    submitting.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.serviceProviderId] as const,
  async ([isVisible, mode]) => {
    if (!isVisible) {
      // 关闭即让在途请求失效，避免下一次打开时被上一轮的慢响应污染
      invalidatePending()
      return
    }

    resetForm()
    await nextTick()
    formRef.value?.clearValidate()

    if (form.companyId) void loadCategories(form.companyId)

    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="isEdit ? '编辑行政服务商' : '新增行政服务商'"
    size="760px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="provider-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="服务商档案只引用供应商与地点，不复制供应商主档；名称、税号、地址一律回查供应商模块"
        class="provider-form__alert"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="112px">
        <el-divider content-position="left">档案基本信息</el-divider>

        <el-form-item label="所属公司" prop="companyId">
          <el-input :model-value="form.companyId || companyId" disabled />
          <p class="provider-form__hint">
            {{
              isEdit
                ? '公司不允许直接切换；需要转移归属请走专用资产转移流程。'
                : '默认取当前列表的公司上下文，跨公司建档请在目标公司下操作。'
            }}
          </p>
        </el-form-item>

        <el-form-item label="供应商" prop="supplierId">
          <el-input
            :model-value="supplierIdInput"
            clearable
            placeholder="填写供应商模块的供应商 ID（Snowflake 数字）"
            :disabled="isEdit"
            @update:model-value="handleSupplierIdInput"
          />
          <p class="provider-form__hint">
            供应商选择接口尚未接入，本轮按供应商 ID 关联；接口落地后此处替换为远程选择器，
            提交字段不变（仍只传 supplierId）。
          </p>
        </el-form-item>

        <ServiceProviderSupplierPanel
          :supplier="supplierReference"
          :supplier-id="form.supplierId || ''"
        />

        <el-form-item label="服务商名称" prop="providerName">
          <el-input
            v-model="form.providerName"
            maxlength="200"
            show-word-limit
            placeholder="如：园区保洁服务商（A 类）"
          />
        </el-form-item>

        <el-form-item label="服务类别" prop="serviceCategory">
          <el-select
            v-if="!categoryFallbackToInput"
            v-model="form.serviceCategory"
            clearable
            filterable
            :loading="categoryLoading"
            placeholder="请选择服务类别"
            style="width: 100%"
          >
            <el-option
              v-for="item in categoryOptions"
              :key="item.code"
              :label="item.name"
              :value="item.code"
              :disabled="item.disabled"
            />
          </el-select>
          <el-input
            v-else
            v-model="form.serviceCategory"
            maxlength="64"
            placeholder="如：CLEANING（分类字典未接入时直接填编码）"
          />
          <p class="provider-form__hint">
            分类在 DDL 中是必填编码列（service_category）；字典接口未配置时允许直接填编码，
            不做硬编码枚举。
          </p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="服务商编号">
          <el-input :model-value="recordCode" disabled />
          <p class="provider-form__hint">编号由后端按公司生成，不可修改。</p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-tag size="small">{{ recordStatus || '—' }}</el-tag>
          <p class="provider-form__hint">状态由启用 / 暂停 / 关闭动作改变，不在表单里直接编辑。</p>
        </el-form-item>

        <el-divider content-position="left">服务范围</el-divider>

        <ServiceProviderLocationPanel
          :model-value="[]"
          :service-area="form.serviceArea"
          :company-id="form.companyId"
          :locations-enabled="false"
          @update:service-area="form.serviceArea = $event"
        />

        <el-form-item label="服务范围说明">
          <el-input
            v-model="form.serviceScope"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="如：办公区日常保洁、玻璃幕墙季度清洗"
          />
        </el-form-item>

        <el-divider content-position="left">联系人（档案内快照）</el-divider>

        <el-form-item label="联系人姓名">
          <el-input v-model="form.contactName" maxlength="64" placeholder="选填" />
        </el-form-item>

        <el-form-item label="联系电话">
          <el-input v-model="form.contactPhone" maxlength="32" placeholder="选填" />
        </el-form-item>

        <el-form-item label="联系邮箱" prop="contactEmail">
          <el-input v-model="form.contactEmail" maxlength="128" placeholder="选填" />
        </el-form-item>

        <el-divider content-position="left">其他</el-divider>

        <el-form-item label="资质说明">
          <el-input
            v-model="form.qualificationNote"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="资质证书、等级、有效期等说明"
          />
        </el-form-item>

        <el-form-item label="备注">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>

        <el-divider content-position="left">相关附件</el-divider>

        <el-form-item label="附件">
          <GadFileUpload
            v-if="attachmentsEnabled"
            :model-value="attachmentUploads"
            :max-count="10"
            @update:model-value="handleAttachmentChange"
          />
          <el-alert
            v-else
            type="warning"
            :closable="false"
            show-icon
            title="文件服务尚未接入；本轮不提供上传入口，也不会静默丢弃附件"
          />
          <p class="provider-form__hint">
            {{
              attachmentsEnabled
                ? '附件先上传为临时文件，保存时由后端在一个事务里完成单据与附件绑定；绑定失败不会留下半成品单据。'
                : 'gad_service_provider 没有附件关系表，接入统一文件服务后再开放。'
            }}
          </p>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="provider-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">保 存</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.provider-form {
  padding: 0 12px;
}

.provider-form__alert {
  margin-bottom: 12px;
}

.provider-form__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.provider-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
