<script setup name="GadVisitorProfile" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  createVisitorCategory,
  listVisitorCategories,
  updateVisitorCategory
} from '@/api/gad/visitor/category'
import { listDataAccessLogs } from '@/api/gad/visitor/data-access'
import {
  cancelImportBatch,
  confirmImportBatch,
  createImportBatch,
  getImportBatch,
  listImportBatches
} from '@/api/gad/visitor/import'
import { createExportTask, getExportTask, listExportTasks } from '@/api/gad/visitor/export'
import {
  createVisitorContact,
  createVisitorQualification,
  getVisitorProfile,
  listVisitorProfiles,
  mergeVisitorProfile,
  removeVisitorContact,
  removeVisitorProfile,
  removeVisitorQualification,
  revealVisitorIdentity,
  revealVisitorMobile,
  updateVisitorContact,
  updateVisitorProfile,
  updateVisitorQualification
} from '@/api/gad/visitor/profile'
import type {
  Id,
  VisitorCategoryCode,
  VisitorCategoryStatus,
  VisitorCategoryUpdatePayload,
  VisitorCategoryUpsertPayload,
  VisitorCategoryVO,
  VisitorContactUpdatePayload,
  VisitorContactUpsertPayload,
  VisitorDataAccessLogVO,
  VisitorExportResultRow,
  VisitorExportTaskVO,
  VisitorIdentityVO,
  VisitorImportBatchVO,
  VisitorImportLineVO,
  VisitorImportRowInput,
  VisitorOrganizationContactVO,
  VisitorProfileDetailVO,
  VisitorProfileSource,
  VisitorProfileStatus,
  VisitorProfileVO,
  VisitorQualificationUpdatePayload,
  VisitorQualificationUpsertPayload,
  VisitorQualificationVO
} from '@/types/gad/visitor/profile'
import {
  VISITOR_ACCESS_ACTION_OPTIONS,
  VISITOR_CATEGORY_LABELS,
  VISITOR_CATEGORY_STATUS_LABELS,
  VISITOR_DATA_TYPE_OPTIONS,
  VISITOR_EXPORT_FIELD_LABELS,
  VISITOR_EXPORT_FIELD_OPTIONS,
  VISITOR_EXPORT_STATUS_LABELS,
  VISITOR_IMPORT_BATCH_STATUS_LABELS,
  VISITOR_IMPORT_LINE_STATUS_LABELS,
  VISITOR_PROFILE_SOURCE_LABELS,
  VISITOR_PROFILE_STATUS_LABELS
} from '@/types/gad/visitor/profile'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.1 访客档案页（菜单 profile）。
 *
 * 口径：
 * - 列表与详情只返回掩码；明文手机号 / 证件号仅通过「查看明文」输入原因后调用 reveal 端点，
 *   每次查看都重新输入原因并由服务端落访问审计；明文只保存在本组件内存，不写回行对象；
 * - 档案动作按权限码 + 档案状态（ACTIVE / MERGED）显隐，后端状态机强校验；
 * - 导入行界面不提供证件号输入项；导出字段仅白名单 8 项；
 * - 分类列表接口返回纯数组，使用 normalizeRows 收敛。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:profile:list',
  query: 'gad:visitor:profile:query',
  edit: 'gad:visitor:profile:edit',
  merge: 'gad:visitor:profile:merge',
  remove: 'gad:visitor:profile:remove',
  identityView: 'gad:visitor:identity:view',
  identityReveal: 'gad:visitor:identity:reveal',
  qualificationManage: 'gad:visitor:qualification:manage',
  contactManage: 'gad:visitor:contact:manage',
  categoryManage: 'gad:visitor:category:manage',
  dataAccessList: 'gad:visitor:dataaccess:list',
  importManage: 'gad:visitor:import:manage',
  exportManage: 'gad:visitor:export:manage'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isCancel(error: unknown): boolean {
  return error === 'cancel' || error === 'close'
}

function categoryLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_CATEGORY_LABELS[value as VisitorCategoryCode] ?? value
}

function profileStatusLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_PROFILE_STATUS_LABELS[value as VisitorProfileStatus] ?? value
}

function sourceLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_PROFILE_SOURCE_LABELS[value as VisitorProfileSource] ?? value
}

function optionLabel(options: Array<{ value: string; label: string }>, value?: string): string {
  if (!value) return '—'
  return options.find((item: { value: string; label: string }) => item.value === value)?.label ?? value
}

function profileStatusTagType(status?: string): 'success' | 'info' {
  return status === 'ACTIVE' ? 'success' : 'info'
}

function categoryStatusTagType(status?: string): 'success' | 'info' {
  return status === 'ACTIVE' ? 'success' : 'info'
}

function importBatchStatusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'COMPLETED') return 'success'
  if (status === 'PRECHECKED' || status === 'CONFIRMED' || status === 'PROCESSING') return 'warning'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

function importLineStatusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'VALID' || status === 'IMPORTED') return 'success'
  if (status === 'INVALID') return 'danger'
  return 'info'
}

function exportStatusTagType(status?: string): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'COMPLETED') return 'success'
  if (status === 'PROCESSING' || status === 'PENDING') return 'warning'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 档案列表

const loading = ref(false)
const rows = ref<VisitorProfileVO[]>([])
const total = ref(0)
const busy = ref(false)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  visitorCategory: '' as VisitorCategoryCode | '',
  visitorStatus: '' as VisitorProfileStatus | '',
  source: '' as VisitorProfileSource | ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询访客档案')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有访客档案查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVisitorProfiles({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      visitorCategory: query.visitorCategory || undefined,
      visitorStatus: query.visitorStatus || undefined,
      source: query.source || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.visitorCategory = ''
  query.visitorStatus = ''
  query.source = ''
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 编辑档案

const editVisible = ref(false)
const editTarget = ref<VisitorProfileVO | null>(null)
const editSaving = ref(false)
const editFormRef = ref<FormInstance>()
const editForm = reactive({
  visitorName: '',
  unitName: '',
  visitorCategory: '' as VisitorCategoryCode | '',
  remark: ''
})
const editRules = reactive<FormRules>({
  visitorName: [
    { required: true, message: '请输入访客姓名', trigger: 'blur' },
    { max: 128, message: '访客姓名不能超过 128 字', trigger: 'blur' }
  ]
})

function openEdit(row: VisitorProfileVO): void {
  editTarget.value = row
  Object.assign(editForm, {
    visitorName: row.visitorName ?? '',
    unitName: row.unitName ?? '',
    visitorCategory: (row.visitorCategory as VisitorCategoryCode | undefined) ?? '',
    remark: row.remark ?? ''
  })
  editVisible.value = true
}

async function handleEditSave(): Promise<void> {
  if (editSaving.value) return
  const target = editTarget.value
  if (!target) return
  if (target.version === undefined || target.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = target.version
  const formEl = editFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const visitorName = editForm.visitorName.trim()
  if (visitorName === '') {
    ElMessage.warning('访客姓名必填')
    return
  }
  editSaving.value = true
  try {
    await updateVisitorProfile(target.id, {
      companyId: companyKey.value,
      version,
      visitorName,
      unitName: editForm.unitName.trim() || undefined,
      visitorCategory: editForm.visitorCategory || undefined,
      remark: editForm.remark.trim() || undefined
    })
    ElMessage.success('访客档案已保存')
    editVisible.value = false
    await getList()
    if (detailVisible.value && detail.value?.id === target.id) {
      await loadDetail(target.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    editSaving.value = false
  }
}

// ---------------------------------------------------------------- 合并档案

const mergeVisible = ref(false)
const mergeTarget = ref<VisitorProfileVO | null>(null)
const mergeSaving = ref(false)
const mergeFormRef = ref<FormInstance>()
const mergeForm = reactive({
  targetVisitorId: '',
  mergeReason: ''
})
const mergeRules = reactive<FormRules>({
  targetVisitorId: [{ required: true, message: '请输入目标档案 ID', trigger: 'blur' }],
  mergeReason: [{ required: true, message: '请输入合并原因', trigger: 'blur' }]
})

function openMerge(row: VisitorProfileVO): void {
  mergeTarget.value = row
  mergeForm.targetVisitorId = ''
  mergeForm.mergeReason = ''
  mergeVisible.value = true
}

async function handleMerge(): Promise<void> {
  if (mergeSaving.value) return
  const target = mergeTarget.value
  if (!target) return
  if (target.version === undefined || target.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = target.version
  const formEl = mergeFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const targetVisitorId = mergeForm.targetVisitorId.trim()
  const mergeReason = mergeForm.mergeReason.trim()
  if (targetVisitorId === '' || mergeReason === '') {
    ElMessage.warning('目标档案 ID 与合并原因必填')
    return
  }
  mergeSaving.value = true
  try {
    await mergeVisitorProfile(target.id, {
      companyId: companyKey.value,
      version,
      body: { targetVisitorId, mergeReason }
    })
    ElMessage.success('访客档案已合并')
    mergeVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    mergeSaving.value = false
  }
}

// ---------------------------------------------------------------- 删除档案

async function handleRemove(row: VisitorProfileVO): Promise<void> {
  if (busy.value) return
  if (row.version === undefined || row.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = row.version
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `删除访客档案「${row.visitorName}（${row.visitorCode}）」？删除后不可恢复。`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await removeVisitorProfile(row.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('访客档案已删除')
    await getList()
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉 + 明文 reveal

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorProfileDetailVO | null>(null)
let detailRequestSeq = 0
const mobilePlain = ref('')
const identityPlainMap = ref<Record<string, string>>({})
const hasRevealedIdentity = computed<boolean>(() => Object.keys(identityPlainMap.value).length > 0)

async function loadDetail(id: Id): Promise<void> {
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getVisitorProfile(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function openDetail(id: Id): void {
  detail.value = null
  mobilePlain.value = ''
  identityPlainMap.value = {}
  detailVisible.value = true
  void loadDetail(id)
}

/** 每次查看明文都重新输入原因（必填），取消返回 null */
async function promptRevealReason(title: string): Promise<string | null> {
  try {
    const { value } = await ElMessageBox.prompt(
      '请输入查看原因（必填，将记录敏感数据访问日志）',
      title,
      {
        inputType: 'textarea',
        inputPlaceholder: '查看原因（必填）',
        inputValidator: (text: string) => ((text ?? '').trim() !== '' ? true : '查看原因必填'),
        confirmButtonText: '确认查看',
        cancelButtonText: '取消'
      }
    )
    return String(value ?? '').trim()
  } catch (error) {
    if (isCancel(error)) return null
    throw error
  }
}

async function handleRevealMobile(): Promise<void> {
  const current = detail.value
  if (!current) return
  try {
    const reason = await promptRevealReason('查看明文手机号')
    if (reason === null) return
    const plain = await revealVisitorMobile(current.id, {
      companyId: companyKey.value,
      reason
    })
    mobilePlain.value = plain
    ElMessage.success('已获取明文手机号，本次查看已记录访问日志')
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function handleRevealIdentity(identity: VisitorIdentityVO): Promise<void> {
  const current = detail.value
  if (!current) return
  try {
    const reason = await promptRevealReason(`查看证件号明文（${identity.docType}）`)
    if (reason === null) return
    const plain = await revealVisitorIdentity(current.id, identity.id, {
      companyId: companyKey.value,
      reason
    })
    // 明文只保存在组件内 map，不写回表格行对象
    identityPlainMap.value = { ...identityPlainMap.value, [identity.id]: plain }
    ElMessage.success('已获取证件号明文，本次查看已记录访问日志')
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 单位联系人管理（详情抽屉内）

const contactVisible = ref(false)
const contactMode = ref<'create' | 'edit'>('create')
const contactEditingId = ref<Id>('')
const contactVersion = ref<number | undefined>(undefined)
const contactSaving = ref(false)
const contactFormRef = ref<FormInstance>()
const contactForm = reactive({
  organizationName: '',
  contactName: '',
  contactMobile: '',
  contactEmail: '',
  relationshipDesc: '',
  isPrimary: false
})
const contactRules = reactive<FormRules>({
  organizationName: [
    { required: true, message: '请输入单位名称', trigger: 'blur' },
    { max: 255, message: '单位名称不能超过 255 字', trigger: 'blur' }
  ]
})

function openContactCreate(): void {
  contactMode.value = 'create'
  contactEditingId.value = ''
  contactVersion.value = undefined
  Object.assign(contactForm, {
    organizationName: '',
    contactName: '',
    contactMobile: '',
    contactEmail: '',
    relationshipDesc: '',
    isPrimary: false
  })
  contactVisible.value = true
}

function openContactEdit(contact: VisitorOrganizationContactVO): void {
  contactMode.value = 'edit'
  contactEditingId.value = contact.id
  contactVersion.value = contact.version
  Object.assign(contactForm, {
    organizationName: contact.organizationName ?? '',
    contactName: contact.contactName ?? '',
    contactMobile: '',
    contactEmail: contact.contactEmail ?? '',
    relationshipDesc: contact.relationshipDesc ?? '',
    isPrimary: contact.isPrimary === true
  })
  contactVisible.value = true
}

async function handleContactSave(): Promise<void> {
  if (contactSaving.value) return
  const current = detail.value
  if (!current) return
  const formEl = contactFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const organizationName = contactForm.organizationName.trim()
  if (organizationName === '') {
    ElMessage.warning('单位名称必填')
    return
  }
  const contactMobile = contactForm.contactMobile.trim()
  contactSaving.value = true
  try {
    const base: VisitorContactUpsertPayload = {
      companyId: companyKey.value,
      organizationName,
      contactName: contactForm.contactName.trim() || undefined,
      contactMobile: contactMobile === '' ? undefined : contactMobile,
      contactEmail: contactForm.contactEmail.trim() || undefined,
      relationshipDesc: contactForm.relationshipDesc.trim() || undefined,
      isPrimary: contactForm.isPrimary
    }
    if (contactMode.value === 'create') {
      await createVisitorContact(current.id, base)
      ElMessage.success('单位联系人已新增')
    } else {
      if (contactVersion.value === undefined || contactVersion.value === null) {
        ElMessage.warning('缺少版本号，请关闭后刷新重试')
        return
      }
      const version = contactVersion.value
      const payload: VisitorContactUpdatePayload = { ...base, version }
      await updateVisitorContact(current.id, contactEditingId.value, payload)
      ElMessage.success('单位联系人已保存')
    }
    contactVisible.value = false
    await loadDetail(current.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    contactSaving.value = false
  }
}

async function handleContactRemove(contact: VisitorOrganizationContactVO): Promise<void> {
  const current = detail.value
  if (!current) return
  if (contact.version === undefined || contact.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = contact.version
  try {
    await ElMessageBox.confirm(
      `删除单位联系人「${contact.contactName || contact.organizationName || contact.id}」？`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
    await removeVisitorContact(current.id, contact.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('单位联系人已删除')
    await loadDetail(current.id)
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 资质管理（详情抽屉内）

const qualVisible = ref(false)
const qualMode = ref<'create' | 'edit'>('create')
const qualEditingId = ref<Id>('')
const qualVersion = ref<number | undefined>(undefined)
const qualSaving = ref(false)
const qualFormRef = ref<FormInstance>()
const qualForm = reactive({
  qualType: '',
  qualName: '',
  qualNo: '',
  issuer: '',
  validFrom: '',
  validTo: '',
  attachmentRefs: '',
  remark: ''
})
const qualRules = reactive<FormRules>({
  qualType: [
    { required: true, message: '请输入资质类型', trigger: 'blur' },
    { max: 32, message: '资质类型不能超过 32 字', trigger: 'blur' }
  ],
  qualName: [
    { required: true, message: '请输入资质名称', trigger: 'blur' },
    { max: 255, message: '资质名称不能超过 255 字', trigger: 'blur' }
  ]
})

function openQualCreate(): void {
  qualMode.value = 'create'
  qualEditingId.value = ''
  qualVersion.value = undefined
  Object.assign(qualForm, {
    qualType: '',
    qualName: '',
    qualNo: '',
    issuer: '',
    validFrom: '',
    validTo: '',
    attachmentRefs: '',
    remark: ''
  })
  qualVisible.value = true
}

function openQualEdit(qual: VisitorQualificationVO): void {
  qualMode.value = 'edit'
  qualEditingId.value = qual.id
  qualVersion.value = qual.version
  Object.assign(qualForm, {
    qualType: qual.qualType ?? '',
    qualName: qual.qualName ?? '',
    qualNo: qual.qualNo ?? '',
    issuer: qual.issuer ?? '',
    validFrom: qual.validFrom ? qual.validFrom.slice(0, 10) : '',
    validTo: qual.validTo ? qual.validTo.slice(0, 10) : '',
    attachmentRefs: qual.attachmentRefs ?? '',
    remark: qual.remark ?? ''
  })
  qualVisible.value = true
}

async function handleQualSave(): Promise<void> {
  if (qualSaving.value) return
  const current = detail.value
  if (!current) return
  const formEl = qualFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const qualType = qualForm.qualType.trim()
  const qualName = qualForm.qualName.trim()
  if (qualType === '' || qualName === '') {
    ElMessage.warning('资质类型与资质名称必填')
    return
  }
  if (qualForm.validFrom !== '' && qualForm.validTo !== '' && qualForm.validTo < qualForm.validFrom) {
    ElMessage.warning('有效期至不得早于有效期起')
    return
  }
  qualSaving.value = true
  try {
    const base: VisitorQualificationUpsertPayload = {
      companyId: companyKey.value,
      qualType,
      qualName,
      qualNo: qualForm.qualNo.trim() || undefined,
      issuer: qualForm.issuer.trim() || undefined,
      validFrom: qualForm.validFrom || undefined,
      validTo: qualForm.validTo || undefined,
      attachmentRefs: qualForm.attachmentRefs.trim() || undefined,
      remark: qualForm.remark.trim() || undefined
    }
    if (qualMode.value === 'create') {
      await createVisitorQualification(current.id, base)
      ElMessage.success('资质已新增')
    } else {
      if (qualVersion.value === undefined || qualVersion.value === null) {
        ElMessage.warning('缺少版本号，请关闭后刷新重试')
        return
      }
      const version = qualVersion.value
      const payload: VisitorQualificationUpdatePayload = { ...base, version }
      await updateVisitorQualification(current.id, qualEditingId.value, payload)
      ElMessage.success('资质已保存')
    }
    qualVisible.value = false
    await loadDetail(current.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    qualSaving.value = false
  }
}

async function handleQualRemove(qual: VisitorQualificationVO): Promise<void> {
  const current = detail.value
  if (!current) return
  if (qual.version === undefined || qual.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = qual.version
  try {
    await ElMessageBox.confirm(`删除资质「${qual.qualName || qual.qualType}」？`, '删除确认', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await removeVisitorQualification(current.id, qual.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('资质已删除')
    await loadDetail(current.id)
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
  }
}

// ---------------------------------------------------------------- 分类管理对话框

const categoryVisible = ref(false)
const categoryLoading = ref(false)
const categoryRows = ref<VisitorCategoryVO[]>([])
const categoryFormVisible = ref(false)
const categoryMode = ref<'create' | 'edit'>('create')
const categoryEditingId = ref<Id>('')
const categoryVersion = ref<number | undefined>(undefined)
const categorySaving = ref(false)
const categoryFormRef = ref<FormInstance>()
const categoryForm = reactive({
  categoryCode: '',
  categoryName: '',
  parentId: '' as Id | '',
  description: '',
  sortOrder: undefined as number | undefined,
  status: 'ACTIVE' as VisitorCategoryStatus
})
const categoryRules = reactive<FormRules>({
  categoryCode: [
    { required: true, message: '请输入分类编码', trigger: 'blur' },
    { max: 64, message: '分类编码不能超过 64 字', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 字', trigger: 'blur' }
  ]
})

/** 只读打开仅需 profile:list（后端分类列表权限即 profile:list）；编辑 / 新建按钮看 category:manage */
const canManageCategory = computed<boolean>(() => checkPermi([PERM.categoryManage]))
const categoryParentOptions = computed<VisitorCategoryVO[]>(() =>
  categoryRows.value.filter(
    (item: VisitorCategoryVO) => categoryMode.value !== 'edit' || item.id !== categoryEditingId.value
  )
)

async function loadCategories(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询访客分类')
    return
  }
  categoryLoading.value = true
  try {
    categoryRows.value = await listVisitorCategories({ companyId: companyKey.value })
  } catch (error) {
    categoryRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    categoryLoading.value = false
  }
}

function categoryParentName(row: VisitorCategoryVO): string {
  if (!row.parentId) return '根分类'
  const parent = categoryRows.value.find((item: VisitorCategoryVO) => item.id === row.parentId)
  return parent ? `${parent.categoryName}（${parent.categoryCode}）` : row.parentId
}

function openCategoryDialog(): void {
  categoryFormVisible.value = false
  categoryVisible.value = true
  void loadCategories()
}

function openCategoryCreate(): void {
  categoryMode.value = 'create'
  categoryEditingId.value = ''
  categoryVersion.value = undefined
  Object.assign(categoryForm, {
    categoryCode: '',
    categoryName: '',
    parentId: '',
    description: '',
    sortOrder: undefined,
    status: 'ACTIVE' as VisitorCategoryStatus
  })
  categoryFormVisible.value = true
}

function openCategoryEdit(row: VisitorCategoryVO): void {
  categoryMode.value = 'edit'
  categoryEditingId.value = row.id
  categoryVersion.value = row.version
  Object.assign(categoryForm, {
    categoryCode: row.categoryCode ?? '',
    categoryName: row.categoryName ?? '',
    parentId: row.parentId ?? '',
    description: row.description ?? '',
    sortOrder: row.sortOrder,
    status: (row.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE') as VisitorCategoryStatus
  })
  categoryFormVisible.value = true
}

async function handleCategorySave(): Promise<void> {
  if (categorySaving.value) return
  const formEl = categoryFormRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const categoryCode = categoryForm.categoryCode.trim()
  const categoryName = categoryForm.categoryName.trim()
  if (categoryCode === '' || categoryName === '') {
    ElMessage.warning('分类编码与分类名称必填')
    return
  }
  categorySaving.value = true
  try {
    const base: VisitorCategoryUpsertPayload = {
      companyId: companyKey.value,
      categoryCode,
      categoryName,
      parentId: categoryForm.parentId || undefined,
      description: categoryForm.description.trim() || undefined,
      sortOrder: categoryForm.sortOrder,
      status: categoryForm.status
    }
    if (categoryMode.value === 'create') {
      await createVisitorCategory(base)
      ElMessage.success('访客分类已新增')
    } else {
      if (categoryVersion.value === undefined || categoryVersion.value === null) {
        ElMessage.warning('缺少版本号，请关闭后刷新重试')
        return
      }
      const version = categoryVersion.value
      const payload: VisitorCategoryUpdatePayload = { ...base, version }
      await updateVisitorCategory(categoryEditingId.value, payload)
      ElMessage.success('访客分类已保存')
    }
    categoryFormVisible.value = false
    await loadCategories()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    categorySaving.value = false
  }
}

// ---------------------------------------------------------------- 导入批次

const importVisible = ref(false)
const importLoading = ref(false)
const importRows = ref<VisitorImportBatchVO[]>([])
const importTotal = ref(0)
const importQuery = reactive({ pageNum: 1, pageSize: 10 })
const importDetailVisible = ref(false)
const importDetailLoading = ref(false)
const importDetail = ref<VisitorImportBatchVO | null>(null)
const importCreateVisible = ref(false)
const importCreateSaving = ref(false)

interface ImportRowForm {
  visitorName: string
  unitName: string
  mobile: string
  visitorCategory: VisitorCategoryCode | ''
}

const importFormRows = ref<ImportRowForm[]>([])

async function loadImportBatches(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询导入批次')
    return
  }
  importLoading.value = true
  try {
    const result = await listImportBatches({
      companyId: companyKey.value,
      pageNum: importQuery.pageNum,
      pageSize: importQuery.pageSize
    })
    importRows.value = result.rows
    importTotal.value = result.total
  } catch (error) {
    importRows.value = []
    importTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    importLoading.value = false
  }
}

function openImportDialog(): void {
  importQuery.pageNum = 1
  importQuery.pageSize = 10
  importVisible.value = true
  void loadImportBatches()
}

async function loadImportDetail(id: Id): Promise<void> {
  importDetailLoading.value = true
  try {
    importDetail.value = await getImportBatch(id, companyKey.value)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    importDetailLoading.value = false
  }
}

function openImportDetail(id: Id): void {
  importDetail.value = null
  importDetailVisible.value = true
  void loadImportDetail(id)
}

/** 行快照 JSON 取字段（sourceSnapshot / normalizedSnapshot 均为 JSON 字符串） */
function snapshotText(snapshot: string | undefined, key: string): string {
  if (!snapshot) return ''
  try {
    const parsed: unknown = JSON.parse(snapshot)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const value = (parsed as Record<string, unknown>)[key]
      if (value === null || value === undefined) return ''
      return typeof value === 'string' ? value : String(value)
    }
  } catch {
    return ''
  }
  return ''
}

function importLineVisitorName(line: VisitorImportLineVO): string {
  const normalized = snapshotText(line.normalizedSnapshot, 'visitorName')
  if (normalized !== '') return normalized
  const source = snapshotText(line.sourceSnapshot, 'visitorName')
  if (source !== '') return source
  return line.sourceKey || '—'
}

async function handleConfirmImport(batch: VisitorImportBatchVO): Promise<void> {
  if (busy.value) return
  if (batch.version === undefined || batch.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = batch.version
  busy.value = true
  try {
    await ElMessageBox.confirm(
      `确认导入批次 ${batch.batchNo}？仅有效行会写入访客档案，确认后不可撤销。`,
      '确认导入',
      { confirmButtonText: '确认导入', cancelButtonText: '取消', type: 'warning' }
    )
    await confirmImportBatch(batch.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('导入批次已确认')
    await loadImportBatches()
    if (importDetailVisible.value && importDetail.value?.id === batch.id) {
      await loadImportDetail(batch.id)
    }
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
    await loadImportBatches()
  } finally {
    busy.value = false
  }
}

async function handleCancelImport(batch: VisitorImportBatchVO): Promise<void> {
  if (busy.value) return
  if (batch.version === undefined || batch.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = batch.version
  busy.value = true
  try {
    await ElMessageBox.confirm(`取消导入批次 ${batch.batchNo}？取消后不可恢复。`, '取消批次', {
      confirmButtonText: '取消批次',
      cancelButtonText: '返回',
      type: 'warning'
    })
    await cancelImportBatch(batch.id, {
      companyId: companyKey.value,
      version
    })
    ElMessage.success('导入批次已取消')
    await loadImportBatches()
    if (importDetailVisible.value && importDetail.value?.id === batch.id) {
      await loadImportDetail(batch.id)
    }
  } catch (error) {
    if (isCancel(error)) return
    ElMessage.error(errorMessage(error))
    await loadImportBatches()
  } finally {
    busy.value = false
  }
}

function openImportCreate(): void {
  importFormRows.value = [{ visitorName: '', unitName: '', mobile: '', visitorCategory: '' }]
  importCreateVisible.value = true
}

function addImportRow(): void {
  importFormRows.value.push({ visitorName: '', unitName: '', mobile: '', visitorCategory: '' })
}

function removeImportRow(index: number): void {
  importFormRows.value.splice(index, 1)
}

async function handleImportCreate(): Promise<void> {
  if (importCreateSaving.value) return
  if (importFormRows.value.length === 0) {
    ElMessage.warning('请至少添加一行导入数据')
    return
  }
  const rows: VisitorImportRowInput[] = []
  for (const [index, row] of importFormRows.value.entries()) {
    const visitorName = row.visitorName.trim()
    if (visitorName === '') {
      ElMessage.warning(`第 ${index + 1} 行访客姓名必填`)
      return
    }
    rows.push({
      lineNo: index + 1,
      visitorName,
      unitName: row.unitName.trim() || undefined,
      mobile: row.mobile.trim() || undefined,
      visitorCategory: row.visitorCategory || undefined
    })
  }
  importCreateSaving.value = true
  try {
    const batchId = await createImportBatch({ companyId: companyKey.value, rows })
    ElMessage.success('导入批次已创建并完成预检')
    importCreateVisible.value = false
    await loadImportBatches()
    openImportDetail(batchId)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    importCreateSaving.value = false
  }
}

// ---------------------------------------------------------------- 导出任务

const exportVisible = ref(false)
const exportLoading = ref(false)
const exportRows = ref<VisitorExportTaskVO[]>([])
const exportTotal = ref(0)
const exportQuery = reactive({ pageNum: 1, pageSize: 10 })
const exportCreateVisible = ref(false)
const exportCreateSaving = ref(false)
const exportResultVisible = ref(false)
const exportResultLoading = ref(false)
const exportResultTask = ref<VisitorExportTaskVO | null>(null)
const exportResultRows = ref<VisitorExportResultRow[]>([])
const exportResultColumns = ref<string[]>([])
const exportResultError = ref('')

function allExportFields(): string[] {
  return VISITOR_EXPORT_FIELD_OPTIONS.map((item: { value: string; label: string }) => item.value)
}

const exportForm = reactive({
  fields: allExportFields(),
  keyword: '',
  visitorCategory: '' as VisitorCategoryCode | '',
  visitorStatus: '' as VisitorProfileStatus | '',
  source: '' as VisitorProfileSource | ''
})

async function loadExportTasks(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询导出任务')
    return
  }
  exportLoading.value = true
  try {
    const result = await listExportTasks({
      companyId: companyKey.value,
      pageNum: exportQuery.pageNum,
      pageSize: exportQuery.pageSize
    })
    exportRows.value = result.rows
    exportTotal.value = result.total
  } catch (error) {
    exportRows.value = []
    exportTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    exportLoading.value = false
  }
}

function openExportDialog(): void {
  exportQuery.pageNum = 1
  exportQuery.pageSize = 10
  exportVisible.value = true
  void loadExportTasks()
}

function openExportCreate(): void {
  Object.assign(exportForm, {
    fields: allExportFields(),
    keyword: '',
    visitorCategory: '',
    visitorStatus: '',
    source: ''
  })
  exportCreateVisible.value = true
}

async function handleExportCreate(): Promise<void> {
  if (exportCreateSaving.value) return
  if (exportForm.fields.length === 0) {
    ElMessage.warning('请至少选择一个导出字段')
    return
  }
  exportCreateSaving.value = true
  try {
    const keyword = exportForm.keyword.trim()
    await createExportTask({
      companyId: companyKey.value,
      exportType: 'VISITOR',
      querySnapshot: {
        keyword: keyword || undefined,
        visitorCategory: exportForm.visitorCategory || undefined,
        visitorStatus: exportForm.visitorStatus || undefined,
        source: exportForm.source || undefined
      },
      fields: [...exportForm.fields]
    })
    ElMessage.success('导出任务已创建')
    exportCreateVisible.value = false
    await loadExportTasks()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exportCreateSaving.value = false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** resultSnapshot 为 JSON 字符串：兼容数组 / { rows: [] } / 单对象；解析失败提示 */
function parseExportResult(snapshot?: string): void {
  exportResultRows.value = []
  exportResultColumns.value = []
  exportResultError.value = ''
  if (!snapshot || snapshot.trim() === '') {
    exportResultError.value = '导出结果快照为空（结果可能已过期）'
    return
  }
  try {
    const parsed: unknown = JSON.parse(snapshot)
    let rawRows: unknown[] = []
    if (Array.isArray(parsed)) {
      rawRows = parsed
    } else if (isRecord(parsed) && Array.isArray(parsed.rows)) {
      rawRows = parsed.rows
    } else if (isRecord(parsed)) {
      rawRows = [parsed]
    }
    const resultRows: VisitorExportResultRow[] = rawRows.filter(isRecord)
    const columns: string[] = []
    for (const row of resultRows) {
      for (const key of Object.keys(row)) {
        if (!columns.includes(key)) columns.push(key)
      }
    }
    exportResultRows.value = resultRows
    exportResultColumns.value = columns
    if (resultRows.length === 0) {
      exportResultError.value = '导出结果为空'
    }
  } catch {
    exportResultError.value = '导出结果解析失败，快照内容不是合法 JSON'
    ElMessage.error('导出结果解析失败')
  }
}

async function handleOpenExportResult(row: VisitorExportTaskVO): Promise<void> {
  exportResultTask.value = row
  exportResultRows.value = []
  exportResultColumns.value = []
  exportResultError.value = ''
  exportResultVisible.value = true
  exportResultLoading.value = true
  try {
    const loaded = await getExportTask(row.id, companyKey.value)
    exportResultTask.value = loaded
    parseExportResult(loaded.resultSnapshot)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    exportResultError.value = errorMessage(error)
  } finally {
    exportResultLoading.value = false
  }
}

function exportFieldLabel(field: string): string {
  return VISITOR_EXPORT_FIELD_LABELS[field] ?? field
}

function formatExportCell(row: VisitorExportResultRow, column: string): string {
  const value = row[column]
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

// ---------------------------------------------------------------- 访问日志

const accessVisible = ref(false)
const accessLoading = ref(false)
const accessRows = ref<VisitorDataAccessLogVO[]>([])
const accessTotal = ref(0)
const accessQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  visitorId: '',
  dataType: '',
  accessAction: ''
})
let accessRequestSeq = 0

async function loadAccessLogs(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询访问日志')
    return
  }
  const seq = accessRequestSeq + 1
  accessRequestSeq = seq
  accessLoading.value = true
  try {
    const result = await listDataAccessLogs({
      companyId: companyKey.value,
      visitorId: accessQuery.visitorId.trim() || undefined,
      dataType: accessQuery.dataType || undefined,
      accessAction: accessQuery.accessAction || undefined,
      pageNum: accessQuery.pageNum,
      pageSize: accessQuery.pageSize
    })
    if (seq !== accessRequestSeq) return
    accessRows.value = result.rows
    accessTotal.value = result.total
  } catch (error) {
    if (seq !== accessRequestSeq) return
    accessRows.value = []
    accessTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === accessRequestSeq) accessLoading.value = false
  }
}

function openAccessDialog(): void {
  accessQuery.pageNum = 1
  accessQuery.pageSize = 10
  accessVisible.value = true
  void loadAccessLogs()
}

function handleAccessQuery(): void {
  accessQuery.pageNum = 1
  void loadAccessLogs()
}

function resetAccessQuery(): void {
  accessQuery.visitorId = ''
  accessQuery.dataType = ''
  accessQuery.accessAction = ''
  accessQuery.pageNum = 1
  void loadAccessLogs()
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container gadget-visitor-profile">

    <!-- 搜索卡 -->
    <el-card shadow="never" class="vp__card">
      <el-form :inline="true" :model="query" class="vp__filters" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="姓名 / 编码 / 单位"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="访客分类">
          <el-select v-model="query.visitorCategory" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="(label, value) in VISITOR_CATEGORY_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="档案状态">
          <el-select v-model="query.visitorStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="(label, value) in VISITOR_PROFILE_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源">
          <el-select v-model="query.source" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="(label, value) in VISITOR_PROFILE_SOURCE_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button v-if="checkPermi([PERM.list])" type="primary" icon="Search" @click="handleQuery">
            查询
          </el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 表格卡 -->
    <el-card shadow="never" class="vp__card">
      <div class="vp__toolbar">
        <div class="vp__toolbar-left">
          <el-button
            v-if="checkPermi([PERM.categoryManage]) || checkPermi([PERM.list])"
            icon="FolderOpened"
            @click="openCategoryDialog"
          >
            分类管理
          </el-button>
          <el-button v-if="checkPermi([PERM.importManage])" icon="Upload" @click="openImportDialog">
            导入批次
          </el-button>
          <el-button v-if="checkPermi([PERM.exportManage])" icon="Download" @click="openExportDialog">
            导出任务
          </el-button>
          <el-button v-if="checkPermi([PERM.dataAccessList])" icon="Document" @click="openAccessDialog">
            访问日志
          </el-button>
        </div>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="visitorCode" label="访客编码" width="140" show-overflow-tooltip />
        <el-table-column prop="visitorName" label="访客姓名" width="110" show-overflow-tooltip />
        <el-table-column label="所属单位" min-width="150" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.unitName || '—' }}</template>
        </el-table-column>
        <el-table-column label="访客分类" width="100" align="center">
          <template #default="scope">
            <el-tag type="info" size="small">{{ categoryLabel(scope.row.visitorCategory) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="档案状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="profileStatusTagType(scope.row.visitorStatus)" size="small">
              {{ profileStatusLabel(scope.row.visitorStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="手机号（脱敏）" width="130">
          <template #default="scope">{{ scope.row.mobileMasked || '—' }}</template>
        </el-table-column>
        <el-table-column label="主证件类型" width="110">
          <template #default="scope">{{ scope.row.primaryDocType || '—' }}</template>
        </el-table-column>
        <el-table-column label="主证件号（脱敏）" width="150" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.primaryDocMasked || '—' }}</template>
        </el-table-column>
        <el-table-column label="来源" width="100">
          <template #default="scope">{{ sourceLabel(scope.row.source) }}</template>
        </el-table-column>
        <el-table-column label="首次核验时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.firstVerifiedAt) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="scope">
            <el-button link type="primary" @click="openDetail(scope.row.id)">详情</el-button>
            <el-button
              v-if="checkPermi([PERM.edit]) && scope.row.visitorStatus !== 'MERGED'"
              link
              type="primary"
              @click="openEdit(scope.row as VisitorProfileVO)"
            >
              编辑
            </el-button>
            <el-button
              v-if="checkPermi([PERM.merge]) && scope.row.visitorStatus === 'ACTIVE'"
              link
              type="warning"
              @click="openMerge(scope.row as VisitorProfileVO)"
            >
              合并
            </el-button>
            <el-button
              v-if="checkPermi([PERM.remove]) && scope.row.visitorStatus === 'ACTIVE'"
              link
              type="danger"
              :disabled="busy"
              @click="handleRemove(scope.row as VisitorProfileVO)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无访客档案" />
        </template>
      </el-table>

      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vp__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="访客档案详情" size="900px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="访客编码">{{ detail.visitorCode }}</el-descriptions-item>
            <el-descriptions-item label="档案状态">
              <el-tag :type="profileStatusTagType(detail.visitorStatus)" size="small">
                {{ profileStatusLabel(detail.visitorStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ detail.visitorName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="所属单位">{{ detail.unitName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客分类">
              <el-tag type="info" size="small">{{ categoryLabel(detail.visitorCategory) }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="来源">{{ sourceLabel(detail.source) }}</el-descriptions-item>
            <el-descriptions-item label="手机号">
              <span v-if="mobilePlain" class="vp__plain">{{ mobilePlain }}</span>
              <span v-else>{{ detail.mobileMasked || '—' }}</span>
              <el-button
                v-if="checkPermi([PERM.identityReveal])"
                link
                type="primary"
                class="vp__inline-btn"
                @click="handleRevealMobile"
              >
                查看明文
              </el-button>
            </el-descriptions-item>
            <el-descriptions-item label="首次核验时间">
              {{ formatDateTime(detail.firstVerifiedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="主证件类型">
              {{ detail.primaryDocType || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="主证件号（脱敏）">
              {{ detail.primaryDocMasked || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="主证件核验状态">
              {{ detail.primaryVerifyStatus || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="合并去向">
              <GadRefLabel kind="visitor" :value="detail.mergedIntoId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="匿名化时间">
              {{ formatDateTime(detail.anonymizedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="版本号">{{ detail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>

          <!-- 证件信息 -->
          <template v-if="checkPermi([PERM.identityView])">
            <div class="vp__section-title">证件信息</div>
            <el-alert
              v-if="hasRevealedIdentity"
              type="warning"
              :closable="false"
              show-icon
              class="vp__alert"
              title="已临时显示证件号明文，仅本次查看有效，重新打开详情或关闭抽屉后清除"
            />
            <el-table :data="detail.identities || []" border size="small">
              <el-table-column prop="docType" label="证件类型" width="110" show-overflow-tooltip />
              <el-table-column label="证件号" min-width="170" show-overflow-tooltip>
                <template #default="scope">
                  <span v-if="scope.row.cleared === true">已清除</span>
                  <span v-else-if="identityPlainMap[scope.row.id]" class="vp__plain">
                    {{ identityPlainMap[scope.row.id] }}
                  </span>
                  <span v-else>{{ scope.row.docNoMasked || '—' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="核验状态" width="100">
                <template #default="scope">{{ scope.row.verifyStatus || '—' }}</template>
              </el-table-column>
              <el-table-column label="核验时间" width="150">
                <template #default="scope">{{ formatDateTime(scope.row.verifyAt) }}</template>
              </el-table-column>
              <el-table-column label="核验渠道" width="100">
                <template #default="scope">{{ scope.row.verifyChannel || '—' }}</template>
              </el-table-column>
              <el-table-column label="主证件" width="80" align="center">
                <template #default="scope">
                  <el-tag v-if="scope.row.isPrimary" type="success" size="small">是</el-tag>
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column
                v-if="checkPermi([PERM.identityReveal])"
                label="操作"
                width="100"
                fixed="right"
              >
                <template #default="scope">
                  <el-button
                    link
                    type="primary"
                    :disabled="scope.row.cleared === true"
                    @click="handleRevealIdentity(scope.row as VisitorIdentityVO)"
                  >
                    查看明文
                  </el-button>
                </template>
              </el-table-column>
              <template #empty>
                <el-empty :image-size="60" description="暂无证件信息" />
              </template>
            </el-table>
          </template>

          <!-- 单位联系人 -->
          <div class="vp__section-title">
            <span>单位联系人</span>
            <el-button
              v-if="checkPermi([PERM.contactManage])"
              link
              type="primary"
              icon="Plus"
              @click="openContactCreate"
            >
              新增联系人
            </el-button>
          </div>
          <el-table :data="detail.contacts || []" border size="small">
            <el-table-column prop="organizationName" label="单位名称" min-width="140" show-overflow-tooltip />
            <el-table-column label="联系人" width="100">
              <template #default="scope">{{ scope.row.contactName || '—' }}</template>
            </el-table-column>
            <el-table-column label="手机号（脱敏）" width="130">
              <template #default="scope">{{ scope.row.contactMobileMasked || '—' }}</template>
            </el-table-column>
            <el-table-column label="邮箱" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.contactEmail || '—' }}</template>
            </el-table-column>
            <el-table-column label="关系说明" min-width="130" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.relationshipDesc || '—' }}</template>
            </el-table-column>
            <el-table-column label="主联系人" width="85" align="center">
              <template #default="scope">
                <el-tag v-if="scope.row.isPrimary" type="success" size="small">是</el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="checkPermi([PERM.contactManage])"
              label="操作"
              width="130"
              fixed="right"
            >
              <template #default="scope">
                <el-button
                  link
                  type="primary"
                  @click="openContactEdit(scope.row as VisitorOrganizationContactVO)"
                >
                  编辑
                </el-button>
                <el-button
                  link
                  type="danger"
                  @click="handleContactRemove(scope.row as VisitorOrganizationContactVO)"
                >
                  删除
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无单位联系人" />
            </template>
          </el-table>

          <!-- 资质信息 -->
          <div class="vp__section-title">
            <span>资质信息</span>
            <el-button
              v-if="checkPermi([PERM.qualificationManage])"
              link
              type="primary"
              icon="Plus"
              @click="openQualCreate"
            >
              新增资质
            </el-button>
          </div>
          <el-table :data="detail.qualifications || []" border size="small">
            <el-table-column prop="qualType" label="资质类型" width="110" show-overflow-tooltip />
            <el-table-column prop="qualName" label="资质名称" min-width="140" show-overflow-tooltip />
            <el-table-column label="资质编号" width="130" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.qualNo || '—' }}</template>
            </el-table-column>
            <el-table-column label="发证机构" min-width="130" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.issuer || '—' }}</template>
            </el-table-column>
            <el-table-column label="有效期起" width="110">
              <template #default="scope">{{ scope.row.validFrom || '—' }}</template>
            </el-table-column>
            <el-table-column label="有效期至" width="110">
              <template #default="scope">{{ scope.row.validTo || '—' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="scope">{{ scope.row.status || '—' }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="120" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.remark || '—' }}</template>
            </el-table-column>
            <el-table-column
              v-if="checkPermi([PERM.qualificationManage])"
              label="操作"
              width="130"
              fixed="right"
            >
              <template #default="scope">
                <el-button
                  link
                  type="primary"
                  @click="openQualEdit(scope.row as VisitorQualificationVO)"
                >
                  编辑
                </el-button>
                <el-button
                  link
                  type="danger"
                  @click="handleQualRemove(scope.row as VisitorQualificationVO)"
                >
                  删除
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无资质信息" />
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>

    <!-- 编辑档案对话框 -->
    <el-dialog v-model="editVisible" title="编辑访客档案" width="560px">
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-width="100px">
        <el-form-item label="访客姓名" prop="visitorName">
          <el-input v-model="editForm.visitorName" maxlength="128" placeholder="必填" />
        </el-form-item>
        <el-form-item label="所属单位">
          <el-input v-model="editForm.unitName" maxlength="255" placeholder="选填" />
        </el-form-item>
        <el-form-item label="访客分类">
          <el-select v-model="editForm.visitorCategory" clearable placeholder="请选择" style="width: 100%">
            <el-option
              v-for="(label, value) in VISITOR_CATEGORY_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="版本号">
          <span>{{ editTarget?.version ?? '—' }}</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editSaving" @click="handleEditSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 合并档案对话框 -->
    <el-dialog v-model="mergeVisible" title="合并访客档案" width="560px">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="vp__alert"
        title="合并后当前档案将标记为已合并（MERGED），不可再编辑或删除，请确认目标档案。"
      />
      <el-form ref="mergeFormRef" :model="mergeForm" :rules="mergeRules" label-width="100px">
        <el-form-item label="当前档案">
          <span>{{ mergeTarget?.visitorName || '—' }}（{{ mergeTarget?.visitorCode || '—' }}）</span>
        </el-form-item>
        <el-form-item label="目标档案" prop="targetVisitorId">
          <GadRefInput v-model="mergeForm.targetVisitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择目标档案" />
        </el-form-item>
        <el-form-item label="合并原因" prop="mergeReason">
          <el-input
            v-model="mergeForm.mergeReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="合并原因（必填）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="mergeVisible = false">取消</el-button>
        <el-button type="primary" :loading="mergeSaving" @click="handleMerge">确认合并</el-button>
      </template>
    </el-dialog>

    <!-- 分类管理对话框 -->
    <el-dialog v-model="categoryVisible" title="访客分类管理" width="860px">
      <div class="vp__sub-toolbar">
        <el-button v-if="canManageCategory" type="primary" plain icon="Plus" @click="openCategoryCreate">
          新建分类
        </el-button>
        <span v-if="!canManageCategory" class="vp__muted">当前为只读模式（无分类管理权限）</span>
        <el-button icon="Refresh" @click="loadCategories">刷新</el-button>
      </div>
      <el-table v-loading="categoryLoading" :data="categoryRows" border size="small">
        <el-table-column prop="categoryCode" label="分类编码" width="140" show-overflow-tooltip />
        <el-table-column prop="categoryName" label="分类名称" min-width="140" show-overflow-tooltip />
        <el-table-column label="上级分类" min-width="150" show-overflow-tooltip>
          <template #default="scope">{{ categoryParentName(scope.row as VisitorCategoryVO) }}</template>
        </el-table-column>
        <el-table-column label="说明" min-width="150" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.description || '—' }}</template>
        </el-table-column>
        <el-table-column label="排序" width="70" align="center">
          <template #default="scope">{{ scope.row.sortOrder ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="scope">
            <el-tag :type="categoryStatusTagType(scope.row.status)" size="small">
              {{ VISITOR_CATEGORY_STATUS_LABELS[scope.row.status as VisitorCategoryStatus] ?? scope.row.status ?? '—' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column v-if="canManageCategory" label="操作" width="80" fixed="right">
          <template #default="scope">
            <el-button link type="primary" @click="openCategoryEdit(scope.row as VisitorCategoryVO)">
              编辑
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="60" description="暂无访客分类" />
        </template>
      </el-table>
      <template #footer>
        <el-button @click="categoryVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 分类新建 / 编辑子对话框 -->
    <el-dialog
      v-model="categoryFormVisible"
      :title="categoryMode === 'create' ? '新建访客分类' : '编辑访客分类'"
      width="540px"
      append-to-body
    >
      <el-form ref="categoryFormRef" :model="categoryForm" :rules="categoryRules" label-width="90px">
        <el-form-item label="分类编码" prop="categoryCode">
          <el-input v-model="categoryForm.categoryCode" maxlength="64" placeholder="如 VIP / SUPPLIER" />
        </el-form-item>
        <el-form-item label="分类名称" prop="categoryName">
          <el-input v-model="categoryForm.categoryName" maxlength="128" placeholder="必填" />
        </el-form-item>
        <el-form-item label="上级分类">
          <el-select v-model="categoryForm.parentId" clearable placeholder="留空为根分类" style="width: 100%">
            <el-option
              v-for="item in categoryParentOptions"
              :key="item.id"
              :label="`${item.categoryName}（${item.categoryCode}）`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="categoryForm.description" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="排序号">
          <el-input-number
            v-model="categoryForm.sortOrder"
            :min="0"
            :max="9999"
            controls-position="right"
            placeholder="留空按 0 处理"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="categoryForm.status" style="width: 100%">
            <el-option
              v-for="(label, value) in VISITOR_CATEGORY_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="categoryFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="categorySaving" @click="handleCategorySave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 导入批次对话框 -->
    <el-dialog v-model="importVisible" title="导入批次" width="960px">
      <div class="vp__sub-toolbar">
        <el-button type="primary" plain icon="Plus" @click="openImportCreate">新建导入批次</el-button>
        <el-button icon="Refresh" @click="loadImportBatches">刷新</el-button>
      </div>
      <el-table v-loading="importLoading" :data="importRows" border size="small">
        <el-table-column prop="batchNo" label="批次号" min-width="150" show-overflow-tooltip />
        <el-table-column label="批次状态" width="100" align="center">
          <template #default="scope">
            <el-tag :type="importBatchStatusTagType(scope.row.batchStatus)" size="small">
              {{ VISITOR_IMPORT_BATCH_STATUS_LABELS[scope.row.batchStatus as string] ?? scope.row.batchStatus ?? '—' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="总行数" width="80" align="right">
          <template #default="scope">{{ scope.row.totalCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="有效行" width="80" align="right">
          <template #default="scope">{{ scope.row.successCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="无效行" width="80" align="right">
          <template #default="scope">{{ scope.row.failureCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="上传时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.uploadedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="scope">
            <el-button link type="primary" @click="openImportDetail(scope.row.id)">详情</el-button>
            <el-button
              v-if="scope.row.batchStatus === 'PRECHECKED'"
              link
              type="success"
              :disabled="busy"
              @click="handleConfirmImport(scope.row as VisitorImportBatchVO)"
            >
              确认导入
            </el-button>
            <el-button
              v-if="scope.row.batchStatus === 'PRECHECKED' || scope.row.batchStatus === 'UPLOADED'"
              link
              type="danger"
              :disabled="busy"
              @click="handleCancelImport(scope.row as VisitorImportBatchVO)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="60" description="暂无导入批次" />
        </template>
      </el-table>
      <el-pagination
        :current-page="importQuery.pageNum"
        :page-size="importQuery.pageSize"
        :total="importTotal"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="vp__pagination"
        @size-change="(size: number) => { importQuery.pageSize = size; importQuery.pageNum = 1; loadImportBatches() }"
        @current-change="(page: number) => { importQuery.pageNum = page; loadImportBatches() }"
      />
      <template #footer>
        <el-button @click="importVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 导入批次详情对话框 -->
    <el-dialog v-model="importDetailVisible" title="导入批次详情" width="860px" append-to-body>
      <div v-loading="importDetailLoading">
        <template v-if="importDetail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="批次号">{{ importDetail.batchNo }}</el-descriptions-item>
            <el-descriptions-item label="批次状态">
              <el-tag :type="importBatchStatusTagType(importDetail.batchStatus)" size="small">
                {{ VISITOR_IMPORT_BATCH_STATUS_LABELS[importDetail.batchStatus as string] ?? importDetail.batchStatus ?? '—' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="总行数">{{ importDetail.totalCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="有效 / 无效">
              {{ importDetail.successCount ?? 0 }} / {{ importDetail.failureCount ?? 0 }}
            </el-descriptions-item>
            <el-descriptions-item label="上传人"><GadRefLabel kind="person" :value="importDetail.uploadedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="上传时间">
              {{ formatDateTime(importDetail.uploadedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="结果摘要" :span="2">
              {{ importDetail.resultSummary || '—' }}
            </el-descriptions-item>
          </el-descriptions>
          <el-table :data="importDetail.lines || []" border size="small" style="margin-top: 12px">
            <el-table-column prop="lineNo" label="行号" width="70" align="center" />
            <el-table-column label="访客姓名" min-width="120" show-overflow-tooltip>
              <template #default="scope">{{ importLineVisitorName(scope.row as VisitorImportLineVO) }}</template>
            </el-table-column>
            <el-table-column label="行状态" width="90" align="center">
              <template #default="scope">
                <el-tag :type="importLineStatusTagType(scope.row.lineStatus)" size="small">
                  {{ VISITOR_IMPORT_LINE_STATUS_LABELS[scope.row.lineStatus as string] ?? scope.row.lineStatus ?? '—' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="错误信息" min-width="220" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.errorMessage || '—' }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无明细行" />
            </template>
          </el-table>
        </template>
      </div>
      <template #footer>
        <el-button @click="importDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 新建导入批次对话框（界面不提供证件号输入项） -->
    <el-dialog v-model="importCreateVisible" title="新建导入批次" width="860px" append-to-body>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="vp__alert"
        title="仅支持低敏字段导入（访客姓名 / 单位 / 手机号 / 访客分类），禁止导入证件号。"
        description="提交后服务端同步完成预检，预检完成后可在批次列表中确认导入。"
      />
      <el-table :data="importFormRows" border size="small">
        <el-table-column label="行号" width="60" align="center">
          <template #default="scope">{{ scope.$index + 1 }}</template>
        </el-table-column>
        <el-table-column label="访客姓名" min-width="130">
          <template #default="scope">
            <el-input v-model="scope.row.visitorName" maxlength="128" placeholder="必填" />
          </template>
        </el-table-column>
        <el-table-column label="所属单位" min-width="150">
          <template #default="scope">
            <el-input v-model="scope.row.unitName" maxlength="255" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="手机号" width="140">
          <template #default="scope">
            <el-input v-model="scope.row.mobile" maxlength="64" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="访客分类" width="140">
          <template #default="scope">
            <el-select v-model="scope.row.visitorCategory" clearable placeholder="缺省其他" style="width: 100%">
              <el-option
                v-for="(label, value) in VISITOR_CATEGORY_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" @click="removeImportRow(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-button link type="primary" icon="Plus" class="vp__addline" @click="addImportRow">
        添加行
      </el-button>
      <template #footer>
        <el-button @click="importCreateVisible = false">取消</el-button>
        <el-button type="primary" :loading="importCreateSaving" @click="handleImportCreate">
          提交预检
        </el-button>
      </template>
    </el-dialog>

    <!-- 导出任务对话框 -->
    <el-dialog v-model="exportVisible" title="导出任务" width="960px">
      <div class="vp__sub-toolbar">
        <el-button type="primary" plain icon="Plus" @click="openExportCreate">新建导出</el-button>
        <el-button icon="Refresh" @click="loadExportTasks">刷新</el-button>
      </div>
      <el-table v-loading="exportLoading" :data="exportRows" border size="small">
        <el-table-column prop="exportNo" label="导出单号" min-width="150" show-overflow-tooltip />
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="exportStatusTagType(scope.row.exportStatus)" size="small">
              {{ VISITOR_EXPORT_STATUS_LABELS[scope.row.exportStatus as string] ?? scope.row.exportStatus ?? '—' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="结果行数" width="90" align="right">
          <template #default="scope">{{ scope.row.resultRowCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="申请时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.requestedAt) }}</template>
        </el-table-column>
        <el-table-column label="过期时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.expiresAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="scope">
            <el-button
              v-if="scope.row.exportStatus === 'COMPLETED'"
              link
              type="primary"
              @click="handleOpenExportResult(scope.row as VisitorExportTaskVO)"
            >
              查看结果
            </el-button>
            <span v-else class="vp__muted">—</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="60" description="暂无导出任务" />
        </template>
      </el-table>
      <el-pagination
        :current-page="exportQuery.pageNum"
        :page-size="exportQuery.pageSize"
        :total="exportTotal"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="vp__pagination"
        @size-change="(size: number) => { exportQuery.pageSize = size; exportQuery.pageNum = 1; loadExportTasks() }"
        @current-change="(page: number) => { exportQuery.pageNum = page; loadExportTasks() }"
      />
      <template #footer>
        <el-button @click="exportVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 导出结果对话框 -->
    <el-dialog v-model="exportResultVisible" title="导出结果" width="960px" append-to-body>
      <div v-loading="exportResultLoading">
        <template v-if="exportResultTask">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="导出单号">{{ exportResultTask.exportNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="exportStatusTagType(exportResultTask.exportStatus)" size="small">
                {{ VISITOR_EXPORT_STATUS_LABELS[exportResultTask.exportStatus as string] ?? exportResultTask.exportStatus ?? '—' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="结果行数">
              {{ exportResultTask.resultRowCount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="完成时间">
              {{ formatDateTime(exportResultTask.completedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="过期时间">
              {{ formatDateTime(exportResultTask.expiresAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="失败原因">
              {{ exportResultTask.failureReason || '—' }}
            </el-descriptions-item>
          </el-descriptions>
          <el-alert
            v-if="exportResultError"
            type="warning"
            :closable="false"
            show-icon
            class="vp__result-alert"
            :title="exportResultError"
          />
          <el-table
            v-if="exportResultColumns.length > 0"
            :data="exportResultRows"
            border
            size="small"
            class="vp__result-table"
          >
            <el-table-column
              v-for="col in exportResultColumns"
              :key="col"
              :label="exportFieldLabel(col)"
              min-width="130"
              show-overflow-tooltip
            >
              <template #default="scope">
                {{ formatExportCell(scope.row as VisitorExportResultRow, col) }}
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
      <template #footer>
        <el-button @click="exportResultVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 新建导出子对话框 -->
    <el-dialog v-model="exportCreateVisible" title="新建导出" width="600px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="导出字段">
          <el-checkbox-group v-model="exportForm.fields">
            <el-checkbox
              v-for="item in VISITOR_EXPORT_FIELD_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-checkbox>
          </el-checkbox-group>
          <div class="vp__dialog-tip">仅白名单 8 个脱敏字段可导出，永不含证件号</div>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="exportForm.keyword" clearable placeholder="姓名 / 编码 / 单位（选填）" />
        </el-form-item>
        <el-form-item label="访客分类">
          <el-select v-model="exportForm.visitorCategory" clearable placeholder="全部" style="width: 100%">
            <el-option
              v-for="(label, value) in VISITOR_CATEGORY_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="档案状态">
          <el-select v-model="exportForm.visitorStatus" clearable placeholder="全部" style="width: 100%">
            <el-option
              v-for="(label, value) in VISITOR_PROFILE_STATUS_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源">
          <el-select v-model="exportForm.source" clearable placeholder="全部" style="width: 100%">
            <el-option
              v-for="(label, value) in VISITOR_PROFILE_SOURCE_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exportCreateVisible = false">取消</el-button>
        <el-button type="primary" :loading="exportCreateSaving" @click="handleExportCreate">
          创建导出
        </el-button>
      </template>
    </el-dialog>

    <!-- 访问日志对话框 -->
    <el-dialog v-model="accessVisible" title="敏感数据访问日志" width="1040px">
      <el-form :inline="true" :model="accessQuery" @submit.prevent>
        <el-form-item label="访客">
          <GadRefInput v-model="accessQuery.visitorId" kind="visitor" :company-id="companyKey" clearable placeholder="请选择访客" style="width: 150px" @keyup.enter="handleAccessQuery" />
        </el-form-item>
        <el-form-item label="数据类型">
          <el-select v-model="accessQuery.dataType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in VISITOR_DATA_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="访问动作">
          <el-select v-model="accessQuery.accessAction" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in VISITOR_ACCESS_ACTION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleAccessQuery">查询</el-button>
          <el-button icon="Refresh" @click="resetAccessQuery">重置</el-button>
        </el-form-item>
      </el-form>
      <el-table v-loading="accessLoading" :data="accessRows" border size="small">
        <el-table-column label="访问时间" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.accessedAt) }}</template>
        </el-table-column>
        <el-table-column label="访客" width="120" show-overflow-tooltip>
          <template #default="scope"><GadRefLabel kind="visitor" :value="scope.row.visitorId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="数据类型" width="100">
          <template #default="scope">
            {{ optionLabel(VISITOR_DATA_TYPE_OPTIONS, scope.row.dataType) }}
          </template>
        </el-table-column>
        <el-table-column label="访问动作" width="90">
          <template #default="scope">
            {{ optionLabel(VISITOR_ACCESS_ACTION_OPTIONS, scope.row.accessAction) }}
          </template>
        </el-table-column>
        <el-table-column label="访问原因" min-width="180" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.accessReason || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作人" width="110" show-overflow-tooltip>
          <template #default="scope"><GadRefLabel kind="person" :value="scope.row.operatorId" :company-id="companyKey" /></template>
        </el-table-column>
        <el-table-column label="访问结果" width="90">
          <template #default="scope">{{ scope.row.accessResult || '—' }}</template>
        </el-table-column>
        <el-table-column label="客户端IP" width="120">
          <template #default="scope">{{ scope.row.clientIp || '—' }}</template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="60" description="暂无访问日志" />
        </template>
      </el-table>
      <el-pagination
        :current-page="accessQuery.pageNum"
        :page-size="accessQuery.pageSize"
        :total="accessTotal"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vp__pagination"
        @size-change="(size: number) => { accessQuery.pageSize = size; accessQuery.pageNum = 1; loadAccessLogs() }"
        @current-change="(page: number) => { accessQuery.pageNum = page; loadAccessLogs() }"
      />
      <template #footer>
        <el-button @click="accessVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 单位联系人对话框 -->
    <el-dialog
      v-model="contactVisible"
      :title="contactMode === 'create' ? '新增单位联系人' : '编辑单位联系人'"
      width="560px"
      append-to-body
    >
      <el-form ref="contactFormRef" :model="contactForm" :rules="contactRules" label-width="100px">
        <el-form-item label="单位名称" prop="organizationName">
          <el-input v-model="contactForm.organizationName" maxlength="255" placeholder="所属单位名称（必填）" />
        </el-form-item>
        <el-form-item label="联系人">
          <el-input v-model="contactForm.contactName" maxlength="128" placeholder="联系人姓名（选填）" />
        </el-form-item>
        <el-form-item label="联系手机">
          <el-input
            v-model="contactForm.contactMobile"
            maxlength="64"
            :placeholder="contactMode === 'edit' ? '留空表示不修改' : '明文手机号（选填）'"
          />
        </el-form-item>
        <el-form-item label="联系邮箱">
          <el-input v-model="contactForm.contactEmail" maxlength="128" placeholder="选填" />
        </el-form-item>
        <el-form-item label="关系说明">
          <el-input
            v-model="contactForm.relationshipDesc"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="主联系人">
          <el-checkbox v-model="contactForm.isPrimary">设为该单位主联系人</el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="contactVisible = false">取消</el-button>
        <el-button type="primary" :loading="contactSaving" @click="handleContactSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- 资质对话框 -->
    <el-dialog
      v-model="qualVisible"
      :title="qualMode === 'create' ? '新增资质' : '编辑资质'"
      width="620px"
      append-to-body
    >
      <el-form ref="qualFormRef" :model="qualForm" :rules="qualRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="资质类型" prop="qualType">
              <el-input v-model="qualForm.qualType" maxlength="32" placeholder="如 SAFETY / SKILL" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资质名称" prop="qualName">
              <el-input v-model="qualForm.qualName" maxlength="255" placeholder="必填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资质编号">
              <el-input v-model="qualForm.qualNo" maxlength="128" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发证机构">
              <el-input v-model="qualForm.issuer" maxlength="255" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="有效期起">
              <el-date-picker
                v-model="qualForm.validFrom"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="yyyy-MM-dd"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="有效期至">
              <el-date-picker
                v-model="qualForm.validTo"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="yyyy-MM-dd"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="附件引用">
          <el-input v-model="qualForm.attachmentRefs" maxlength="1000" placeholder="附件引用（选填）" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="qualForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="qualVisible = false">取消</el-button>
        <el-button type="primary" :loading="qualSaving" @click="handleQualSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.gadget-visitor-profile {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vp__card {
  margin-bottom: 0;
}

.vp__alert {
  margin-bottom: 8px;
}

.vp__filters {
  margin-top: 0;
}

.vp__toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.vp__toolbar-left {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vp__sub-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.vp__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vp__section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  margin: 14px 0 8px;
}

.vp__plain {
  color: var(--el-color-danger);
  font-weight: 600;
}

.vp__inline-btn {
  margin-left: 8px;
}

.vp__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.vp__dialog-tip {
  width: 100%;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.vp__addline {
  margin-top: 8px;
}

.vp__result-alert {
  margin-top: 10px;
}

.vp__result-table {
  margin-top: 10px;
}
</style>
