<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="680px"
    :close-on-click-modal="false"
    append-to-body
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="上级地点">
        <el-input :model-value="parentDisplay" disabled />
      </el-form-item>
      <el-form-item label="所属领域">
        <el-select
          v-if="isTopLevelCreate"
          v-model="domainCode"
          placeholder="请选择所属领域"
          style="width: 100%"
          @change="handleDomainChange"
        >
          <el-option v-for="item in domainOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-input v-else :model-value="domainDisplay" disabled />
        <p class="form-hint">
          {{ isSystemRoot
            ? '系统顶级领域根所属领域固定，不可修改。'
            : isTopLevelCreate
              ? '顶级地点与五大领域顶级根并列，创建后所属领域不可修改，且不可跨领域移动。'
              : '所属顶级领域由上级自动继承，不可在此修改，也不允许跨领域移动。' }}
        </p>
      </el-form-item>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="地点编码" prop="siteCode">
            <el-input
              v-model="form.siteCode"
              :disabled="isEdit"
              :placeholder="isTopLevelCreate ? '留空自动分配 A-Z（用完需手工填写）' : '留空自动生成（如 A01）'"
              maxlength="48"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="地点名称" prop="siteName">
            <el-input v-model="form.siteName" placeholder="请输入地点名称" maxlength="120" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="主要用途" prop="primaryUsage">
            <el-select
              v-model="form.primaryUsage"
              :placeholder="isTopLevelCreate && !domainCode ? '请先选择所属领域' : '请选择主要用途'"
              :disabled="isSystemRoot || (isTopLevelCreate && !domainCode)"
              style="width: 100%"
            >
              <el-option v-if="isSystemRoot" label="系统根固定（SYSTEM）" value="SYSTEM" />
              <el-option v-for="item in usageOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="物理类型" prop="locationType">
            <el-select
              v-model="form.locationType"
              placeholder="请选择物理类型"
              :disabled="isSystemRoot"
              clearable
              style="width: 100%"
            >
              <el-option v-for="item in locationTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <p v-if="parentLocationType" class="form-hint">
              受上级类型「{{ typeLabel(parentLocationType) }}」约束
            </p>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="同级排序" prop="sortOrder">
            <el-input-number v-model="form.sortOrder" :min="0" :max="9999" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启停状态" prop="status">
            <el-radio-group v-model="form.status" :disabled="isSystemRoot">
              <el-radio v-for="item in erp_site_status" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="负责人" prop="managerName">
            <el-input v-model="form.managerName" placeholder="选填" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="二维码内容" prop="qrContent">
            <el-input
              v-model="form.qrContent"
              :disabled="!qrAllowed"
              placeholder="手工录入，最多 32 字符"
              maxlength="32"
              show-word-limit
            />
            <p class="form-hint">仅存储二维码内容，不自动生成；系统顶级根不可填写。</p>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="经度" prop="longitude">
            <el-input-number
              v-model="form.longitude"
              :precision="7"
              :min="-180"
              :max="180"
              :controls="false"
              placeholder="可选，WGS84"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="纬度" prop="latitude">
            <el-input-number
              v-model="form.latitude"
              :precision="7"
              :min="-90"
              :max="90"
              :controls="false"
              placeholder="可选，WGS84"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="物理位置" prop="address">
        <el-input v-model="form.address" placeholder="楼栋/楼层/坐标描述" maxlength="255" />
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="SiteFormDialog">
/**
 * 地点新增/修改弹窗（地点 V2）
 *
 * - 支持新增与五大领域根并列的顶级地点（需选择领域、用途、物理类型），以及在具体节点下新增下级
 * - 主要用途受所属领域允许集合约束；物理类型受上级物理类型子类型约束
 * - 二维码内容手工录入，最多 32 字符；系统顶级领域根仅可编辑基础信息，用途/类型/状态/二维码保持只读
 * - 修改时编码不可变更；状态变更走与启停接口一致的父子守卫与业务引用守卫
 */
import { ElMessage } from 'element-plus'
import { addSite, updateSite } from '@/api/gad/site'
import type {
  SiteDomainCode,
  SiteForm,
  SiteLocationType,
  SiteMeta,
  SiteNode,
  SiteStatusCode,
  SiteUsageCode,
} from '@/types/api/gad/site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = withDefaults(defineProps<{ meta?: SiteMeta }>(), {})

const { proxy } = getCurrentInstance()

/** 用途与状态字典（meta 未加载时兜底） */
const { erp_site_usage, erp_site_status } = useDict('erp_site_usage', 'erp_site_status')

const emit = defineEmits<{ (e: 'saved'): void }>()

const visible = ref(false)
const isEdit = ref(false)
const editId = ref('')
const saving = ref(false)
const parentDisplay = ref('')
const domainCode = ref<SiteDomainCode | ''>('')
const parentLocationType = ref<SiteLocationType | ''>('')
const isSystemRoot = ref(false)
const isTopLevelCreate = ref(false)
const formRef = ref()

const form = reactive<SiteForm>({
  siteCode: '',
  siteName: '',
  parentId: '',
  sortOrder: 10,
  primaryUsage: 'GENERAL',
  locationType: '',
  qrContent: '',
  longitude: undefined,
  latitude: undefined,
  address: '',
  managerName: '',
  status: 'ENABLED',
  remark: '',
})

const rules = reactive({
  siteName: [{ required: true, message: '请输入地点名称', trigger: 'blur' }],
  primaryUsage: [{ required: true, message: '请选择主要用途', trigger: 'change' }],
})

const dialogTitle = computed(() => {
  if (isEdit.value) return `编辑地点档案 · ${form.siteCode}`
  return isTopLevelCreate.value ? '新增顶级地点档案' : '新增下级地点档案'
})

const domainOptions = computed<Array<{ value: string; label: string }>>(() => {
  if (!props.meta) return []
  return props.meta.domains.map((item: { code: string; label: string; rootCode?: string }) => ({
    value: item.code,
    label: item.rootCode ? `${item.label}（${item.code} / ${item.rootCode}）` : `${item.label}（${item.code}）`,
  }))
})

const domainDisplay = computed(() => {
  if (!domainCode.value) return ''
  const fromMeta = props.meta?.domains.find((item: { code: string; label: string; rootCode?: string }) => item.code === domainCode.value)
  return fromMeta ? `${fromMeta.label}（${fromMeta.code} / ${fromMeta.rootCode}）` : domainCode.value
})

const qrAllowed = computed(() => !isSystemRoot.value)

const usageOptions = computed<Array<{ value: string; label: string }>>(() => {
  if (props.meta) {
    if (isTopLevelCreate.value && !domainCode.value) return []
    const allowed = domainCode.value ? props.meta.domainUsages[domainCode.value] : undefined
    return props.meta.usages
      .filter((item: { code: string; label: string }) => !allowed || allowed.includes(item.code as SiteUsageCode))
      .map((item: { code: string; label: string }) => ({ value: item.code, label: item.label }))
  }
  return erp_site_usage.value.map((item: { value: string; label: string }) => ({ value: item.value, label: item.label }))
})

const locationTypeOptions = computed<Array<{ value: string; label: string }>>(() => {
  if (!props.meta) return []
  const allowed = parentLocationType.value
    ? props.meta.childTypes[parentLocationType.value]
    : undefined
  return props.meta.locationTypes
    .filter((item: { code: string; label: string }) => !allowed || allowed.includes(item.code as SiteLocationType))
    .map((item: { code: string; label: string }) => ({ value: item.code, label: item.label }))
})

function typeLabel(code?: string): string {
  if (!code) return '-'
  return props.meta?.locationTypes.find((item: { code: string; label: string }) => item.code === code)?.label || code
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId ? `${normalized.message}（追踪号 ${normalized.traceId}）` : normalized.message
}

function resetForm() {
  const defaultUsage = defaultUsageForDomain() as SiteUsageCode
  Object.assign(form, {
    siteCode: '',
    siteName: '',
    parentId: '',
    sortOrder: 10,
    primaryUsage: defaultUsage,
    locationType: '',
    qrContent: '',
    longitude: undefined,
    latitude: undefined,
    address: '',
    managerName: '',
    status: 'ENABLED' as SiteStatusCode,
    remark: '',
  })
  formRef.value?.clearValidate()
}

function defaultUsageForDomain(): string {
  if (domainCode.value && props.meta) {
    const allowed = props.meta.domainUsages[domainCode.value]
    if (allowed && allowed.length > 0) return allowed[0]
  }
  if (!props.meta && erp_site_usage.value.length > 0) {
    return 'GENERAL'
  }
  return 'GENERAL'
}

function isSystemRootNode(node?: SiteNode): boolean {
  if (!node) return false
  return String(node.parentId) === '0' && node.primaryUsage === 'SYSTEM'
}

function handleDomainChange() {
  const allowed = domainCode.value && props.meta ? props.meta.domainUsages[domainCode.value] : undefined
  if (allowed && allowed.length > 0)
  {
    form.primaryUsage = allowed[0] as SiteUsageCode
  }
}

/** 新增顶级：与五大领域顶级根并列，需选择所属领域、用途与物理类型 */
function openCreateTop() {
  isEdit.value = false
  editId.value = ''
  isTopLevelCreate.value = true
  isSystemRoot.value = false
  domainCode.value = ''
  parentLocationType.value = ''
  resetForm()
  form.parentId = '0'
  parentDisplay.value = '无（顶级根）'
  visible.value = true
}

/** 新增下级：必须在已选父节点下新增 */
function openCreate(parent?: SiteNode) {
  isEdit.value = false
  editId.value = ''
  isTopLevelCreate.value = false
  if (!parent || !parent.id) {
    ElMessage.warning('请先选择上级地点，或使用“新增顶级”创建顶级地点')
    return
  }
  if (parent.status !== 'ENABLED') {
    ElMessage.warning('上级地点已停用，禁止在其下新增下级')
    return
  }
  domainCode.value = parent.domainCode || ''
  parentLocationType.value = parent.locationType || ''
  isSystemRoot.value = false
  resetForm()
  form.parentId = parent.id
  parentDisplay.value = `${parent.siteCode} - ${parent.siteName} (L${parent.nodeLevel})`
  visible.value = true
}

/** 修改 */
function openEdit(node: SiteNode, parentLabel?: string, parent?: SiteNode) {
  isEdit.value = true
  isTopLevelCreate.value = false
  editId.value = node.id || ''
  domainCode.value = node.domainCode || ''
  parentLocationType.value = parent?.locationType || ''
  resetForm()
  isSystemRoot.value = isSystemRootNode(node)
  Object.assign(form, {
    siteCode: node.siteCode || '',
    siteName: node.siteName || '',
    parentId: String(node.parentId ?? ''),
    domainCode: node.domainCode || '',
    sortOrder: node.sortOrder ?? 10,
    primaryUsage: (node.primaryUsage || defaultUsageForDomain()) as SiteUsageCode,
    locationType: node.locationType || '',
    qrContent: node.qrContent || '',
    longitude: node.longitude === null || node.longitude === undefined ? undefined : Number(node.longitude),
    latitude: node.latitude === null || node.latitude === undefined ? undefined : Number(node.latitude),
    address: node.address || '',
    managerName: node.managerName || '',
    status: (node.status || 'ENABLED') as SiteStatusCode,
    remark: node.remark || '',
  })
  parentDisplay.value = parentLabel
    || (node.parentId && String(node.parentId) !== '0' ? `上级ID: ${node.parentId}` : '无（顶级根）')
  visible.value = true
}

function buildPayload(): SiteForm {
  const qr = form.qrContent?.trim()
  return {
    siteCode: (form.siteCode || '').trim(),
    siteName: form.siteName.trim(),
    parentId: form.parentId,
    domainCode: isTopLevelCreate.value ? domainCode.value : undefined,
    sortOrder: form.sortOrder ?? 10,
    primaryUsage: form.primaryUsage,
    locationType: form.locationType || '',
    qrContent: qr ? qr : undefined,
    longitude: form.longitude ?? null,
    latitude: form.latitude ?? null,
    address: form.address?.trim() || '',
    managerName: form.managerName?.trim() || '',
    status: form.status || 'ENABLED',
    remark: form.remark?.trim() || '',
  }
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (isTopLevelCreate.value && !domainCode.value) {
      ElMessage.warning('请选择所属领域')
      return
    }
    if (isTopLevelCreate.value && !form.locationType) {
      ElMessage.warning('请选择物理类型')
      return
    }
    const hasLongitude = form.longitude !== undefined && form.longitude !== null
    const hasLatitude = form.latitude !== undefined && form.latitude !== null
    if (hasLongitude !== hasLatitude) {
      ElMessage.warning('经度和纬度需同时填写或同时留空')
      return
    }
    const qr = form.qrContent?.trim() || ''
    if (qr.length > 32) {
      ElMessage.warning('二维码内容长度不能超过 32 个字符')
      return
    }
    if (qr && !qrAllowed.value) {
      ElMessage.warning('系统顶级领域根不允许填写二维码内容')
      return
    }
    saving.value = true
    const payload = buildPayload()
    const request = isEdit.value ? updateSite(editId.value, payload) : addSite(payload)
    request
      .then(() => {
        proxy?.$modal.msgSuccess(isEdit.value ? '地点档案已更新' : '地点档案创建成功')
        visible.value = false
        emit('saved')
      })
      .catch((error) => {
        ElMessage.error(errorMessage(error))
      })
      .finally(() => {
        saving.value = false
      })
  })
}

defineExpose({ openCreate, openCreateTop, openEdit })
</script>

<style scoped>
.form-hint {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: #6b7280;
}
</style>
