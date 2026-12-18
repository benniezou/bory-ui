<script setup name="GadAffairLostFound" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  approveLostFoundClaim,
  cancelLostFoundClaim,
  closeLostFoundRecord,
  confirmLostFoundClaim,
  createLostFoundRecord,
  deliverLostFoundClaim,
  destroyLostFoundRecord,
  getLostFoundClaim,
  getLostFoundRecord,
  listLostFoundClaims,
  listLostFoundRecordClaims,
  listLostFoundRecords,
  rejectLostFoundClaim,
  storeLostFoundRecord,
  submitLostFoundClaim,
  transferLostFoundRecord,
  updateLostFoundRecord,
  verifyLostFoundClaim
} from '@/api/gad/affair/lost-found'
import {
  LOST_FOUND_CANCELLABLE_CLAIM_STATUSES,
  LOST_FOUND_CLAIM_STATUS_OPTIONS,
  LOST_FOUND_CLOSABLE_STATUSES,
  LOST_FOUND_ITEM_CATEGORY_OPTIONS,
  LOST_FOUND_ITEM_STATUS_OPTIONS,
  LOST_FOUND_RECORD_TYPE_OPTIONS,
  lostFoundClaimStatusLabel,
  lostFoundClaimStatusTagType,
  lostFoundItemCategoryLabel,
  lostFoundItemStatusLabel,
  lostFoundItemStatusTagType,
  lostFoundRecordTypeLabel,
  lostFoundReviewResultLabel,
  lostFoundReviewResultTagType,
  type LostFoundActionPayload,
  type LostFoundClaimPayload,
  type LostFoundClaimVO,
  type LostFoundRecordUpsertPayload,
  type LostFoundRecordVO
} from '@/types/gad/affair/lost-found'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 失物招领页面（菜单组件 gad/affair/lost-found/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:lostfound:list',
  query: 'gad:affair:lostfound:query',
  add: 'gad:affair:lostfound:add',
  edit: 'gad:affair:lostfound:edit',
  store: 'gad:affair:lostfound:store',
  transfer: 'gad:affair:lostfound:transfer',
  destroy: 'gad:affair:lostfound:destroy',
  close: 'gad:affair:lostfound:close',
  claim: 'gad:affair:lostfound:claim',
  claimQuery: 'gad:affair:lostfound:claimquery',
  verify: 'gad:affair:lostfound:verify',
  review: 'gad:affair:lostfound:review',
  deliver: 'gad:affair:lostfound:deliver',
  confirm: 'gad:affair:lostfound:confirm',
  cancel: 'gad:affair:lostfound:cancel'
} as const

type TabName = 'records' | 'claims'
type RecordActionMode = 'store' | 'transfer' | 'destroy' | 'close'
type ClaimActionMode = 'verify' | 'approve' | 'reject' | 'deliver' | 'cancel'

const RECORD_ACTION_TITLES: Record<RecordActionMode, string> = {
  store: '物品入库',
  transfer: '移交物品',
  destroy: '销毁物品',
  close: '关闭记录'
}

const RECORD_ACTION_SUCCESS: Record<RecordActionMode, string> = {
  store: '物品已入库',
  transfer: '物品已移交',
  destroy: '物品已销毁',
  close: '记录已关闭'
}

const CLAIM_ACTION_TITLES: Record<ClaimActionMode, string> = {
  verify: '核验认领申请',
  approve: '批准认领申请',
  reject: '驳回认领申请',
  deliver: '发放物品',
  cancel: '取消认领申请'
}

const CLAIM_ACTION_SUCCESS: Record<ClaimActionMode, string> = {
  verify: '认领申请已核验',
  approve: '认领申请已批准',
  reject: '认领申请已驳回',
  deliver: '物品已发放',
  cancel: '认领申请已取消'
}

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

function todayDateString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

// ---------------------------------------------------------------- Tab

const activeTab = ref<TabName>('records')

function handleTabChange(name: string | number): void {
  const tab = String(name) === 'claims' ? 'claims' : 'records'
  activeTab.value = tab
  if (tab === 'claims' && !claimsLoaded.value) {
    void getClaimList()
  }
}

// ---------------------------------------------------------------- 记录列表

const recordsLoading = ref(false)
const recordRows = ref<LostFoundRecordVO[]>([])
const recordTotal = ref(0)

const recordQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  recordType: '',
  itemStatus: '',
  itemCategory: '',
  keyword: ''
})

let recordListSeq = 0

async function getRecordList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    recordRows.value = []
    recordTotal.value = 0
    return
  }
  const seq = recordListSeq + 1
  recordListSeq = seq
  recordsLoading.value = true
  try {
    const result = await listLostFoundRecords({
      companyId: companyKey.value,
      pageNum: recordQuery.pageNum,
      pageSize: recordQuery.pageSize,
      recordType: recordQuery.recordType || undefined,
      itemStatus: recordQuery.itemStatus || undefined,
      itemCategory: recordQuery.itemCategory || undefined,
      keyword: recordQuery.keyword.trim() || undefined
    })
    if (seq !== recordListSeq) return
    recordRows.value = result.rows
    recordTotal.value = result.total
  } catch (error) {
    if (seq !== recordListSeq) return
    recordRows.value = []
    recordTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === recordListSeq) recordsLoading.value = false
  }
}

function handleRecordQuery(): void {
  recordQuery.pageNum = 1
  void getRecordList()
}

function resetRecordQuery(): void {
  recordQuery.recordType = ''
  recordQuery.itemStatus = ''
  recordQuery.itemCategory = ''
  recordQuery.keyword = ''
  recordQuery.pageNum = 1
  void getRecordList()
}

function handleRecordPageChange(page: number): void {
  recordQuery.pageNum = page
  void getRecordList()
}

function handleRecordSizeChange(size: number): void {
  recordQuery.pageSize = size
  recordQuery.pageNum = 1
  void getRecordList()
}

// ---------------------------------------------------------------- 认领列表

const claimsLoading = ref(false)
const claimsLoaded = ref(false)
const claimRows = ref<LostFoundClaimVO[]>([])
const claimTotal = ref(0)

const claimQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  claimStatus: '',
  lostFoundId: '',
  claimantEmployeeId: '',
  keyword: ''
})

let claimListSeq = 0

async function getClaimList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    claimRows.value = []
    claimTotal.value = 0
    claimsLoaded.value = true
    return
  }
  const lostFoundId = claimQuery.lostFoundId.trim()
  if (lostFoundId !== '' && !/^\d+$/.test(lostFoundId)) {
    ElMessage.warning('失物记录ID必须为数字')
    return
  }
  const claimantEmployeeId = claimQuery.claimantEmployeeId.trim()
  if (claimantEmployeeId !== '' && !/^\d+$/.test(claimantEmployeeId)) {
    ElMessage.warning('认领人ID必须为数字')
    return
  }
  const seq = claimListSeq + 1
  claimListSeq = seq
  claimsLoading.value = true
  try {
    const result = await listLostFoundClaims({
      companyId: companyKey.value,
      pageNum: claimQuery.pageNum,
      pageSize: claimQuery.pageSize,
      claimStatus: claimQuery.claimStatus || undefined,
      lostFoundId: lostFoundId || undefined,
      claimantEmployeeId: claimantEmployeeId || undefined,
      keyword: claimQuery.keyword.trim() || undefined
    })
    if (seq !== claimListSeq) return
    claimRows.value = result.rows
    claimTotal.value = result.total
    claimsLoaded.value = true
  } catch (error) {
    if (seq !== claimListSeq) return
    claimRows.value = []
    claimTotal.value = 0
    claimsLoaded.value = true
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === claimListSeq) claimsLoading.value = false
  }
}

function handleClaimQuery(): void {
  claimQuery.pageNum = 1
  claimsLoaded.value = true
  void getClaimList()
}

function resetClaimQuery(): void {
  claimQuery.claimStatus = ''
  claimQuery.lostFoundId = ''
  claimQuery.claimantEmployeeId = ''
  claimQuery.keyword = ''
  claimQuery.pageNum = 1
  void getClaimList()
}

function handleClaimPageChange(page: number): void {
  claimQuery.pageNum = page
  void getClaimList()
}

function handleClaimSizeChange(size: number): void {
  claimQuery.pageSize = size
  claimQuery.pageNum = 1
  void getClaimList()
}

function refreshClaimsIfLoaded(): void {
  if (claimsLoaded.value) void getClaimList()
}

// ---------------------------------------------------------------- 记录详情

const recordDetailVisible = ref(false)
const recordDetailLoading = ref(false)
const recordDetail = ref<LostFoundRecordVO | null>(null)
const recordDetailClaims = ref<LostFoundClaimVO[]>([])
let recordDetailSeq = 0

async function fetchRecordDetail(id: string, seq: number): Promise<void> {
  const result = await getLostFoundRecord(id, companyKey.value)
  if (seq !== recordDetailSeq) return
  recordDetail.value = result
  const claims = await listLostFoundRecordClaims(id, companyKey.value)
  if (seq !== recordDetailSeq) return
  recordDetailClaims.value = claims
}

async function openRecordDetail(row: LostFoundRecordVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看失物招领详情的权限')
    return
  }
  const seq = recordDetailSeq + 1
  recordDetailSeq = seq
  recordDetail.value = null
  recordDetailClaims.value = []
  recordDetailVisible.value = true
  recordDetailLoading.value = true
  try {
    await fetchRecordDetail(row.id, seq)
  } catch (error) {
    if (seq !== recordDetailSeq) return
    ElMessage.error(errorMessage(error))
    recordDetailVisible.value = false
  } finally {
    if (seq === recordDetailSeq) recordDetailLoading.value = false
  }
}

async function refreshRecordDetailIfOpen(id: string): Promise<void> {
  if (!recordDetailVisible.value || recordDetail.value?.id !== id) return
  const seq = recordDetailSeq + 1
  recordDetailSeq = seq
  try {
    await fetchRecordDetail(id, seq)
  } catch {
    // 列表动作已完成，详情静默刷新失败不提示
  }
}

watch(recordDetailVisible, (visible: boolean) => {
  if (!visible) {
    recordDetailSeq += 1
    recordDetailLoading.value = false
    recordDetail.value = null
    recordDetailClaims.value = []
  }
})

// ---------------------------------------------------------------- 记录新增 / 编辑

interface RecordFormModel {
  recordType: string
  itemCategory: string
  itemName: string
  itemDescription: string
  foundLocationId: string
  foundLocationSnapshot: string
  foundAt: string
  ownerEmployeeId: string
  ownerName: string
  retentionUntil: string
  fileRelationId: string
  remark: string
}

const recordFormVisible = ref(false)
const recordFormMode = ref<'create' | 'edit'>('create')
const recordFormLoading = ref(false)
const recordFormSubmitting = ref(false)
const editingRecordId = ref('')
const recordFormRef = ref<FormInstance>()
let recordFormLoadSeq = 0

const recordForm = reactive<RecordFormModel>({
  recordType: 'FOUND',
  itemCategory: '',
  itemName: '',
  itemDescription: '',
  foundLocationId: '',
  foundLocationSnapshot: '',
  foundAt: '',
  ownerEmployeeId: '',
  ownerName: '',
  retentionUntil: '',
  fileRelationId: '',
  remark: ''
})

function resetRecordForm(): void {
  Object.assign(recordForm, {
    recordType: 'FOUND',
    itemCategory: '',
    itemName: '',
    itemDescription: '',
    foundLocationId: '',
    foundLocationSnapshot: '',
    foundAt: '',
    ownerEmployeeId: '',
    ownerName: '',
    retentionUntil: '',
    fileRelationId: '',
    remark: ''
  })
  editingRecordId.value = ''
}

const recordRules: FormRules = {
  recordType: [{ required: true, message: '请选择记录类型', trigger: 'change' }],
  itemCategory: [{ required: true, message: '请选择物品分类', trigger: 'change' }],
  itemName: [
    { required: true, message: '请输入物品名称', trigger: 'blur' },
    { max: 128, message: '物品名称不能超过 128 个字符', trigger: 'blur' }
  ],
  itemDescription: [{ max: 2000, message: '物品描述不能超过 2000 个字符', trigger: 'blur' }],
  foundLocationId: [{ validator: numericIdValidator('拾得/遗失地点ID', false), trigger: 'blur' }],
  foundLocationSnapshot: [{ max: 500, message: '地点描述不能超过 500 个字符', trigger: 'blur' }],
  ownerEmployeeId: [{ validator: numericIdValidator('失主员工ID', false), trigger: 'blur' }],
  ownerName: [{ max: 128, message: '失主姓名不能超过 128 个字符', trigger: 'blur' }],
  fileRelationId: [{ validator: numericIdValidator('附件ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openRecordCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增失物招领记录的权限')
    return
  }
  recordFormLoadSeq += 1
  recordFormMode.value = 'create'
  resetRecordForm()
  recordFormVisible.value = true
  await nextTick()
  recordFormRef.value?.clearValidate()
}

async function openRecordEdit(row: LostFoundRecordVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑失物招领记录的权限')
    return
  }
  if (row.itemStatus !== 'REGISTERED') {
    ElMessage.warning('仅已登记状态的失物招领记录允许编辑')
    return
  }
  recordFormMode.value = 'edit'
  resetRecordForm()
  editingRecordId.value = row.id
  recordFormVisible.value = true
  await nextTick()
  recordFormRef.value?.clearValidate()
  const seq = recordFormLoadSeq + 1
  recordFormLoadSeq = seq
  recordFormLoading.value = true
  try {
    const data = await getLostFoundRecord(row.id, companyKey.value)
    if (seq !== recordFormLoadSeq) return
    Object.assign(recordForm, {
      recordType: data.recordType ?? 'FOUND',
      itemCategory: data.itemCategory ?? '',
      itemName: data.itemName ?? '',
      itemDescription: data.itemDescription ?? '',
      foundLocationId: data.foundLocationId ?? '',
      foundLocationSnapshot: data.foundLocationSnapshot ?? '',
      foundAt: data.foundAt ?? '',
      ownerEmployeeId: data.ownerEmployeeId ?? '',
      ownerName: data.ownerName ?? '',
      retentionUntil: data.retentionUntil ?? '',
      fileRelationId: data.fileRelationId ?? '',
      remark: data.remark ?? ''
    })
  } catch (error) {
    if (seq !== recordFormLoadSeq) return
    ElMessage.error(errorMessage(error))
    recordFormVisible.value = false
  } finally {
    if (seq === recordFormLoadSeq) recordFormLoading.value = false
  }
}

watch(recordFormVisible, (visible: boolean) => {
  if (!visible) {
    recordFormLoadSeq += 1
    recordFormLoading.value = false
  }
})

async function submitRecordForm(): Promise<void> {
  if (recordFormSubmitting.value) return
  const instance = recordFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法保存失物招领记录')
    return
  }
  const retentionUntil = recordForm.retentionUntil.trim()
  if (retentionUntil !== '' && retentionUntil <= todayDateString()) {
    ElMessage.warning('保管期限必须晚于今天')
    return
  }
  const payload: LostFoundRecordUpsertPayload = {
    companyId: companyKey.value,
    recordType: recordForm.recordType,
    itemCategory: recordForm.itemCategory,
    itemName: recordForm.itemName.trim(),
    itemDescription: recordForm.itemDescription.trim() || null,
    foundLocationId: recordForm.foundLocationId.trim() || null,
    foundLocationSnapshot: recordForm.foundLocationSnapshot.trim() || null,
    foundAt: recordForm.foundAt || null,
    ownerEmployeeId: recordForm.ownerEmployeeId.trim() || null,
    ownerName: recordForm.ownerName.trim() || null,
    retentionUntil: retentionUntil || null,
    fileRelationId: recordForm.fileRelationId.trim() || null,
    remark: recordForm.remark.trim() || null
  }
  recordFormSubmitting.value = true
  try {
    if (recordFormMode.value === 'edit') {
      if (editingRecordId.value === '') throw new Error('缺少失物招领记录 ID')
      await updateLostFoundRecord(editingRecordId.value, payload)
      ElMessage.success('失物招领记录已更新')
    } else {
      await createLostFoundRecord(payload)
      ElMessage.success('失物招领记录已创建')
    }
    recordFormVisible.value = false
    void getRecordList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recordFormSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 记录动作（入库 / 移交 / 销毁 / 关闭）

const recActionVisible = ref(false)
const recActionSubmitting = ref(false)
const recActionMode = ref<RecordActionMode>('store')
const recActionRow = ref<LostFoundRecordVO | null>(null)

const recActionForm = reactive({
  storageLocationId: '',
  custodianId: '',
  retentionUntil: '',
  reason: ''
})

const recActionTitle = computed(() => RECORD_ACTION_TITLES[recActionMode.value as RecordActionMode])

function openRecordAction(row: LostFoundRecordVO, mode: RecordActionMode): void {
  const permMap: Record<RecordActionMode, string> = {
    store: PERM.store,
    transfer: PERM.transfer,
    destroy: PERM.destroy,
    close: PERM.close
  }
  if (!hasPermission(permMap[mode])) {
    ElMessage.warning('当前用户没有执行该操作的权限')
    return
  }
  recActionMode.value = mode
  recActionRow.value = row
  Object.assign(recActionForm, {
    storageLocationId: '',
    custodianId: '',
    retentionUntil: '',
    reason: ''
  })
  recActionVisible.value = true
}

function buildRecordActionPayload(): LostFoundActionPayload {
  if (recActionMode.value === 'store') {
    return {
      storageLocationId: recActionForm.storageLocationId.trim() || null,
      custodianId: recActionForm.custodianId.trim() || null,
      retentionUntil: recActionForm.retentionUntil.trim() || null,
      remark: recActionForm.reason.trim() || null
    }
  }
  return { reason: recActionForm.reason.trim() || null }
}

function validateRecordAction(): string {
  const formData = recActionForm
  if (recActionMode.value === 'store') {
    const locationId = formData.storageLocationId.trim()
    const custodianId = formData.custodianId.trim()
    if (locationId === '' && custodianId === '') {
      return '入库必须填写存放位置ID或保管人ID'
    }
    if (locationId !== '' && !/^\d+$/.test(locationId)) return '存放位置ID必须为数字'
    if (custodianId !== '' && !/^\d+$/.test(custodianId)) return '保管人ID必须为数字'
    const retentionUntil = formData.retentionUntil.trim()
    if (retentionUntil !== '' && retentionUntil <= todayDateString()) {
      return '保管期限必须晚于今天'
    }
    if (formData.reason.trim().length > 1000) return '备注不能超过 1000 个字符'
    return ''
  }
  if (recActionMode.value === 'transfer' || recActionMode.value === 'destroy') {
    if (formData.reason.trim() === '') {
      return recActionMode.value === 'transfer' ? '请输入移交原因' : '请输入销毁原因'
    }
  }
  if (formData.reason.trim().length > 1000) return '原因不能超过 1000 个字符'
  return ''
}

async function submitRecordAction(): Promise<void> {
  if (recActionSubmitting.value) return
  const row = recActionRow.value
  if (!row) return
  const validation = validateRecordAction()
  if (validation !== '') {
    ElMessage.warning(validation)
    return
  }
  const mode = recActionMode.value as RecordActionMode
  const payload = buildRecordActionPayload()
  recActionSubmitting.value = true
  try {
    if (mode === 'store') {
      await storeLostFoundRecord(row.id, companyKey.value, payload)
    } else if (mode === 'transfer') {
      await transferLostFoundRecord(row.id, companyKey.value, payload)
    } else if (mode === 'destroy') {
      await destroyLostFoundRecord(row.id, companyKey.value, payload)
    } else {
      await closeLostFoundRecord(row.id, companyKey.value, payload)
    }
    ElMessage.success(RECORD_ACTION_SUCCESS[mode])
    recActionVisible.value = false
    void getRecordList()
    void refreshRecordDetailIfOpen(row.id)
    refreshClaimsIfLoaded()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recActionSubmitting.value = false
  }
}

watch(recActionVisible, (visible: boolean) => {
  if (!visible) {
    recActionSubmitting.value = false
    recActionRow.value = null
  }
})

// ---------------------------------------------------------------- 提交认领

interface ClaimFormModel {
  claimantEmployeeId: string
  claimantName: string
  claimantDepartmentId: string
  claimDescription: string
  remark: string
}

const claimFormVisible = ref(false)
const claimFormSubmitting = ref(false)
const claimTargetRecord = ref<LostFoundRecordVO | null>(null)
const claimFormRef = ref<FormInstance>()

const claimForm = reactive<ClaimFormModel>({
  claimantEmployeeId: '',
  claimantName: '',
  claimantDepartmentId: '',
  claimDescription: '',
  remark: ''
})

const claimRules: FormRules = {
  claimantEmployeeId: [{ validator: numericIdValidator('认领人ID', true), trigger: 'blur' }],
  claimantName: [
    { required: true, message: '请输入认领人姓名', trigger: 'blur' },
    { max: 128, message: '认领人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  claimantDepartmentId: [{ validator: numericIdValidator('认领部门ID', false), trigger: 'blur' }],
  claimDescription: [
    { required: true, message: '请输入认领说明', trigger: 'blur' },
    { max: 2000, message: '认领说明不能超过 2000 个字符', trigger: 'blur' }
  ],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openClaimForm(record: LostFoundRecordVO): Promise<void> {
  if (!hasPermission(PERM.claim)) {
    ElMessage.warning('当前用户没有提交认领申请的权限')
    return
  }
  claimTargetRecord.value = record
  Object.assign(claimForm, {
    claimantEmployeeId: '',
    claimantName: '',
    claimantDepartmentId: '',
    claimDescription: '',
    remark: ''
  })
  claimFormVisible.value = true
  await nextTick()
  claimFormRef.value?.clearValidate()
}

async function submitClaimForm(): Promise<void> {
  if (claimFormSubmitting.value) return
  const record = claimTargetRecord.value
  if (!record) return
  const instance = claimFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法提交认领申请')
    return
  }
  const payload: LostFoundClaimPayload = {
    companyId: companyKey.value,
    lostFoundId: record.id,
    claimantEmployeeId: claimForm.claimantEmployeeId.trim(),
    claimantName: claimForm.claimantName.trim(),
    claimantDepartmentId: claimForm.claimantDepartmentId.trim() || null,
    claimDescription: claimForm.claimDescription.trim(),
    remark: claimForm.remark.trim() || null
  }
  claimFormSubmitting.value = true
  try {
    await submitLostFoundClaim(payload)
    ElMessage.success('认领申请已提交')
    claimFormVisible.value = false
    void getRecordList()
    void refreshRecordDetailIfOpen(record.id)
    refreshClaimsIfLoaded()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    claimFormSubmitting.value = false
  }
}

watch(claimFormVisible, (visible: boolean) => {
  if (!visible) {
    claimFormSubmitting.value = false
    claimTargetRecord.value = null
  }
})

// ---------------------------------------------------------------- 认领详情

const claimDetailVisible = ref(false)
const claimDetailLoading = ref(false)
const claimDetail = ref<LostFoundClaimVO | null>(null)
let claimDetailSeq = 0

async function openClaimDetail(row: LostFoundClaimVO): Promise<void> {
  if (!hasPermission(PERM.claimQuery)) {
    ElMessage.warning('当前用户没有查看认领申请详情的权限')
    return
  }
  const seq = claimDetailSeq + 1
  claimDetailSeq = seq
  claimDetail.value = null
  claimDetailVisible.value = true
  claimDetailLoading.value = true
  try {
    const result = await getLostFoundClaim(row.id, companyKey.value)
    if (seq !== claimDetailSeq) return
    claimDetail.value = result
  } catch (error) {
    if (seq !== claimDetailSeq) return
    ElMessage.error(errorMessage(error))
    claimDetailVisible.value = false
  } finally {
    if (seq === claimDetailSeq) claimDetailLoading.value = false
  }
}

watch(claimDetailVisible, (visible: boolean) => {
  if (!visible) {
    claimDetailSeq += 1
    claimDetailLoading.value = false
    claimDetail.value = null
  }
})

// ---------------------------------------------------------------- 认领动作

const claimActionVisible = ref(false)
const claimActionSubmitting = ref(false)
const claimActionMode = ref<ClaimActionMode>('verify')
const claimActionRow = ref<LostFoundClaimVO | null>(null)
const claimActionText = ref('')

const claimActionTitle = computed(() => CLAIM_ACTION_TITLES[claimActionMode.value as ClaimActionMode])

const claimActionLabel = computed(() => {
  switch (claimActionMode.value) {
    case 'verify':
      return '核验备注'
    case 'approve':
      return '批准意见'
    case 'reject':
      return '驳回原因'
    case 'deliver':
      return '发放备注'
    default:
      return '取消原因'
  }
})

const claimActionRequired = computed(
  () => claimActionMode.value === 'reject'
)

const claimActionPlaceholder = computed(() => {
  switch (claimActionMode.value) {
    case 'verify':
      return '选填，身份核验说明'
    case 'approve':
      return '选填，批准意见'
    case 'reject':
      return '请输入驳回原因'
    case 'deliver':
      return '选填，发放说明'
    default:
      return '选填，取消原因'
  }
})

function openClaimAction(row: LostFoundClaimVO, mode: ClaimActionMode): void {
  const permMap: Record<ClaimActionMode, string> = {
    verify: PERM.verify,
    approve: PERM.review,
    reject: PERM.review,
    deliver: PERM.deliver,
    cancel: PERM.cancel
  }
  if (!hasPermission(permMap[mode])) {
    ElMessage.warning('当前用户没有执行该操作的权限')
    return
  }
  claimActionMode.value = mode
  claimActionRow.value = row
  claimActionText.value = ''
  claimActionVisible.value = true
}

async function submitClaimAction(): Promise<void> {
  if (claimActionSubmitting.value) return
  const row = claimActionRow.value
  if (!row) return
  const text = claimActionText.value.trim()
  if (claimActionRequired.value && text === '') {
    ElMessage.warning('请输入驳回原因')
    return
  }
  if (text.length > 1000) {
    ElMessage.warning('内容不能超过 1000 个字符')
    return
  }
  const mode = claimActionMode.value as ClaimActionMode
  const companyId = companyKey.value
  const payload: LostFoundActionPayload =
    mode === 'approve' ? { comment: text || null } : mode === 'verify' || mode === 'deliver' ? { remark: text || null } : { reason: text || null }
  claimActionSubmitting.value = true
  try {
    if (mode === 'verify') {
      await verifyLostFoundClaim(row.id, companyId, payload)
    } else if (mode === 'approve') {
      await approveLostFoundClaim(row.id, companyId, payload)
    } else if (mode === 'reject') {
      await rejectLostFoundClaim(row.id, companyId, payload)
    } else if (mode === 'deliver') {
      await deliverLostFoundClaim(row.id, companyId, payload)
    } else {
      await cancelLostFoundClaim(row.id, companyId, payload)
    }
    ElMessage.success(CLAIM_ACTION_SUCCESS[mode])
    claimActionVisible.value = false
    void getClaimList()
    void getRecordList()
    if (claimDetailVisible.value && claimDetail.value?.id === row.id) {
      const seq = claimDetailSeq + 1
      claimDetailSeq = seq
      try {
        const refreshed = await getLostFoundClaim(row.id, companyId)
        if (seq === claimDetailSeq) claimDetail.value = refreshed
      } catch {
        // 详情静默刷新失败不提示
      }
    }
    if (row.lostFoundId) void refreshRecordDetailIfOpen(row.lostFoundId)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    claimActionSubmitting.value = false
  }
}

function handleClaimConfirm(row: LostFoundClaimVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认收到物品的权限')
    return
  }
  void (async () => {
    const ok = await confirmAction(
      `确认认领人「${row.claimantName || '—'}」已收到物品（认领单 ${row.claimNo || row.id}）？`,
      '确认收到物品'
    )
    if (!ok) return
    try {
      await confirmLostFoundClaim(row.id, companyKey.value)
      ElMessage.success('已确认收到物品')
      void getClaimList()
      void getRecordList()
      refreshClaimsIfLoaded()
    } catch (error) {
      ElMessage.error(errorMessage(error))
    }
  })()
}

watch(claimActionVisible, (visible: boolean) => {
  if (!visible) {
    claimActionSubmitting.value = false
    claimActionRow.value = null
  }
})

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  recordListSeq += 1
  recordsLoading.value = false
  claimListSeq += 1
  claimsLoading.value = false
  claimsLoaded.value = false
  recordDetailSeq += 1
  recordDetailVisible.value = false
  recordDetailLoading.value = false
  recordDetail.value = null
  recordDetailClaims.value = []
  claimDetailSeq += 1
  claimDetailVisible.value = false
  claimDetailLoading.value = false
  claimDetail.value = null
  recordFormLoadSeq += 1
  recordFormVisible.value = false
  recordFormLoading.value = false
  recActionVisible.value = false
  recActionRow.value = null
  claimFormVisible.value = false
  claimTargetRecord.value = null
  claimActionVisible.value = false
  claimActionRow.value = null
  recordRows.value = []
  recordTotal.value = 0
  recordQuery.pageNum = 1
  claimRows.value = []
  claimTotal.value = 0
  claimQuery.pageNum = 1
  if (value !== '') {
    void getRecordList()
    if (activeTab.value === 'claims') void getClaimList()
  }
})

onMounted(() => {
  void getRecordList()
})
</script>

<template>
  <div class="lf-page app-container">

    <el-tabs v-model="activeTab" class="lf-page__tabs" @tab-change="handleTabChange">
      <el-tab-pane label="失物招领记录" name="records">
        <el-card shadow="never" class="lf-page__filter">
          <el-form :inline="true" :model="recordQuery" @submit.prevent="handleRecordQuery">
            <el-form-item label="记录类型">
              <el-select v-model="recordQuery.recordType" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in LOST_FOUND_RECORD_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="物品状态">
              <el-select v-model="recordQuery.itemStatus" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="item in LOST_FOUND_ITEM_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="物品分类">
              <el-select v-model="recordQuery.itemCategory" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in LOST_FOUND_ITEM_CATEGORY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="recordQuery.keyword"
                clearable
                maxlength="64"
                placeholder="记录编号 / 物品名称"
                style="width: 190px"
                @keyup.enter="handleRecordQuery"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="recordsLoading" @click="handleRecordQuery">
                查询
              </el-button>
              <el-button @click="resetRecordQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="lf-page__toolbar">
              <span class="lf-page__title">失物招领记录</span>
              <div class="lf-page__toolbar-actions">
                <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openRecordCreate">
                  新增记录
                </el-button>
              </div>
            </div>
          </template>

          <el-table
            v-loading="recordsLoading"
            :data="recordRows"
            border
            stripe
            row-key="id"
            empty-text="暂无失物招领记录"
          >
            <el-table-column label="记录编号" prop="recordNo" min-width="140" show-overflow-tooltip />
            <el-table-column label="记录类型" width="90" align="center">
              <template #default="{ row }">
                {{ lostFoundRecordTypeLabel(row.recordType) }}
              </template>
            </el-table-column>
            <el-table-column label="物品分类" width="90" align="center">
              <template #default="{ row }">
                {{ lostFoundItemCategoryLabel(row.itemCategory) }}
              </template>
            </el-table-column>
            <el-table-column label="物品名称" prop="itemName" min-width="140" show-overflow-tooltip />
            <el-table-column label="状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="lostFoundItemStatusTagType(row.itemStatus)" size="small">
                  {{ lostFoundItemStatusLabel(row.itemStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="拾得/遗失时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.foundAt) }}
              </template>
            </el-table-column>
            <el-table-column label="失主" min-width="100" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.ownerName || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="保管期限" width="110" align="center">
              <template #default="{ row }">
                {{ row.retentionUntil || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.createdAt) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="330" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.query)"
                  link
                  type="primary"
                  size="small"
                  @click="openRecordDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.edit) && row.itemStatus === 'REGISTERED'"
                  link
                  type="primary"
                  size="small"
                  @click="openRecordEdit(row)"
                >
                  编辑
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.store) && row.itemStatus === 'REGISTERED'"
                  link
                  type="success"
                  size="small"
                  @click="openRecordAction(row, 'store')"
                >
                  入库
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.transfer) && row.itemStatus === 'STORED'"
                  link
                  type="warning"
                  size="small"
                  @click="openRecordAction(row, 'transfer')"
                >
                  移交
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.destroy) && row.itemStatus === 'STORED'"
                  link
                  type="danger"
                  size="small"
                  @click="openRecordAction(row, 'destroy')"
                >
                  销毁
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.claim) && row.itemStatus === 'STORED'"
                  link
                  type="primary"
                  size="small"
                  @click="openClaimForm(row)"
                >
                  提交认领
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.close) && LOST_FOUND_CLOSABLE_STATUSES.includes(row.itemStatus ?? '')"
                  link
                  type="info"
                  size="small"
                  @click="openRecordAction(row, 'close')"
                >
                  关闭
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="lf-page__pagination">
            <el-pagination
              :current-page="recordQuery.pageNum"
              :page-size="recordQuery.pageSize"
              :total="recordTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleRecordSizeChange"
              @current-change="handleRecordPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="认领申请" name="claims">
        <el-card shadow="never" class="lf-page__filter">
          <el-form :inline="true" :model="claimQuery" @submit.prevent="handleClaimQuery">
            <el-form-item label="认领状态">
              <el-select v-model="claimQuery.claimStatus" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in LOST_FOUND_CLAIM_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="失物记录ID">
              <el-input
                v-model="claimQuery.lostFoundId"
                clearable
                maxlength="19"
                placeholder="数字ID"
                style="width: 130px"
                @keyup.enter="handleClaimQuery"
              />
            </el-form-item>
            <el-form-item label="认领人">
              <GadRefInput v-model="claimQuery.claimantEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择认领人" style="width: 130px" @keyup.enter="handleClaimQuery" />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="claimQuery.keyword"
                clearable
                maxlength="64"
                placeholder="认领单号 / 认领人"
                style="width: 190px"
                @keyup.enter="handleClaimQuery"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="claimsLoading" @click="handleClaimQuery">
                查询
              </el-button>
              <el-button @click="resetClaimQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="lf-page__toolbar">
              <span class="lf-page__title">认领申请</span>
            </div>
          </template>

          <el-table
            v-loading="claimsLoading"
            :data="claimRows"
            border
            stripe
            row-key="id"
            empty-text="暂无认领申请"
          >
            <el-table-column label="认领单号" prop="claimNo" min-width="145" show-overflow-tooltip />
            <el-table-column label="失物记录ID" prop="lostFoundId" width="110" align="center">
              <template #default="{ row }">
                {{ row.lostFoundId || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="认领人" min-width="110" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.claimantName || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="lostFoundClaimStatusTagType(row.claimStatus)" size="small">
                  {{ lostFoundClaimStatusLabel(row.claimStatus) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="身份核验" width="85" align="center">
              <template #default="{ row }">
                {{ row.identityVerified === 1 ? '已核验' : '未核验' }}
              </template>
            </el-table-column>
            <el-table-column label="审核结果" width="95" align="center">
              <template #default="{ row }">
                <el-tag :type="lostFoundReviewResultTagType(row.reviewResult)" size="small">
                  {{ lostFoundReviewResultLabel(row.reviewResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="165">
              <template #default="{ row }">
                {{ formatDateTime(row.createdAt) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="330" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.claimQuery)"
                  link
                  type="primary"
                  size="small"
                  @click="openClaimDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.verify) && row.claimStatus === 'SUBMITTED'"
                  link
                  type="warning"
                  size="small"
                  @click="openClaimAction(row, 'verify')"
                >
                  核验
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.review) && row.claimStatus === 'VERIFIED'"
                  link
                  type="success"
                  size="small"
                  @click="openClaimAction(row, 'approve')"
                >
                  批准
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.review) && row.claimStatus === 'VERIFIED'"
                  link
                  type="danger"
                  size="small"
                  @click="openClaimAction(row, 'reject')"
                >
                  驳回
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.deliver) && row.claimStatus === 'APPROVED' && row.identityVerified === 1"
                  link
                  type="primary"
                  size="small"
                  @click="openClaimAction(row, 'deliver')"
                >
                  发放
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.confirm) && row.claimStatus === 'DELIVERED'"
                  link
                  type="success"
                  size="small"
                  @click="handleClaimConfirm(row)"
                >
                  确认
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.cancel) && LOST_FOUND_CANCELLABLE_CLAIM_STATUSES.includes(row.claimStatus ?? '')"
                  link
                  type="danger"
                  size="small"
                  @click="openClaimAction(row, 'cancel')"
                >
                  取消
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="lf-page__pagination">
            <el-pagination
              :current-page="claimQuery.pageNum"
              :page-size="claimQuery.pageSize"
              :total="claimTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleClaimSizeChange"
              @current-change="handleClaimPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <el-drawer
      v-model="recordFormVisible"
      :title="recordFormMode === 'edit' ? '编辑失物招领记录' : '新增失物招领记录'"
      size="660px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="recordFormLoading" class="lf-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="lf-form__alert"
          title="新增记录为「已登记」状态；仅已登记状态允许修改；保管期限如填写必须晚于今天；物品入库请使用列表「入库」操作。"
        />
        <el-form ref="recordFormRef" :model="recordForm" :rules="recordRules" label-width="120px">
          <el-form-item label="记录类型" prop="recordType">
            <el-radio-group v-model="recordForm.recordType">
              <el-radio
                v-for="item in LOST_FOUND_RECORD_TYPE_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="物品分类" prop="itemCategory">
            <el-select v-model="recordForm.itemCategory" placeholder="请选择物品分类" style="width: 200px">
              <el-option
                v-for="item in LOST_FOUND_ITEM_CATEGORY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="物品名称" prop="itemName">
            <el-input v-model="recordForm.itemName" maxlength="128" placeholder="请输入物品名称" />
          </el-form-item>
          <el-form-item label="物品描述" prop="itemDescription">
            <el-input
              v-model="recordForm.itemDescription"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="选填，物品特征描述"
            />
          </el-form-item>
          <el-form-item label="地点" prop="foundLocationId">
            <GadRefInput v-model="recordForm.foundLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择地点" style="width: 240px" />
          </el-form-item>
          <el-form-item label="地点描述" prop="foundLocationSnapshot">
            <el-input v-model="recordForm.foundLocationSnapshot" maxlength="500" placeholder="选填" />
          </el-form-item>
          <el-form-item label="拾得/遗失时间">
            <el-date-picker
              v-model="recordForm.foundAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="失主员工" prop="ownerEmployeeId">
            <GadRefInput v-model="recordForm.ownerEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择失主员工" style="width: 240px" />
          </el-form-item>
          <el-form-item label="失主姓名" prop="ownerName">
            <el-input v-model="recordForm.ownerName" maxlength="128" placeholder="选填" style="width: 240px" />
          </el-form-item>
          <el-form-item label="保管期限">
            <el-date-picker
              v-model="recordForm.retentionUntil"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填，须晚于今天"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="附件ID" prop="fileRelationId">
            <el-input
              v-model="recordForm.fileRelationId"
              maxlength="19"
              placeholder="选填，文件关系ID"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="recordForm.remark"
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
        <div class="lf-form__footer">
          <el-button @click="recordFormVisible = false">取 消</el-button>
          <el-button type="primary" :loading="recordFormSubmitting" @click="submitRecordForm">
            {{ recordFormMode === 'edit' ? '保存修改' : '新增记录' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="recordDetailVisible" title="失物招领记录详情" size="760px" append-to-body>
      <div v-loading="recordDetailLoading">
        <template v-if="recordDetail">
          <div class="lf-detail__header">
            <h4 class="lf-detail__title">物品信息</h4>
            <el-button
              v-if="hasPermission(PERM.claim) && recordDetail.itemStatus === 'STORED'"
              type="primary"
              size="small"
              @click="openClaimForm(recordDetail)"
            >
              提交认领
            </el-button>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="记录编号">
              {{ recordDetail.recordNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="lostFoundItemStatusTagType(recordDetail.itemStatus)" size="small">
                {{ lostFoundItemStatusLabel(recordDetail.itemStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="记录类型">
              {{ lostFoundRecordTypeLabel(recordDetail.recordType) }}
            </el-descriptions-item>
            <el-descriptions-item label="物品分类">
              {{ lostFoundItemCategoryLabel(recordDetail.itemCategory) }}
            </el-descriptions-item>
            <el-descriptions-item label="物品名称">
              {{ recordDetail.itemName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="拾得/遗失时间">
              {{ formatDateTime(recordDetail.foundAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="地点">
              <GadRefLabel kind="location" :value="recordDetail.foundLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="地点描述">
              {{ recordDetail.foundLocationSnapshot || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="失主姓名">
              {{ recordDetail.ownerName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="失主员工">
              <GadRefLabel kind="employee" :value="recordDetail.ownerEmployeeId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="存放位置">
              <GadRefLabel kind="location" :value="recordDetail.storageLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="保管人">
              <GadRefLabel kind="person" :value="recordDetail.custodianId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="入库时间">
              {{ formatDateTime(recordDetail.storageAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="保管期限">
              {{ recordDetail.retentionUntil || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="登记人">
              <GadRefLabel kind="person" :value="recordDetail.reportedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="附件ID">
              {{ recordDetail.fileRelationId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(recordDetail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(recordDetail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="物品描述" :span="2">
              {{ recordDetail.itemDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ recordDetail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="lf-detail__section">
            <h4 class="lf-detail__title">关联认领申请</h4>
            <el-table :data="recordDetailClaims" border size="small" empty-text="暂无认领申请">
              <el-table-column label="认领单号" prop="claimNo" min-width="130" show-overflow-tooltip />
              <el-table-column label="认领人" prop="claimantName" min-width="100" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.claimantName || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="lostFoundClaimStatusTagType(row.claimStatus)" size="small">
                    {{ lostFoundClaimStatusLabel(row.claimStatus) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="身份核验" width="85" align="center">
                <template #default="{ row }">
                  {{ row.identityVerified === 1 ? '已核验' : '未核验' }}
                </template>
              </el-table-column>
              <el-table-column label="创建时间" width="160">
                <template #default="{ row }">
                  {{ formatDateTime(row.createdAt) }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!recordDetailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-drawer v-model="claimDetailVisible" title="认领申请详情" size="680px" append-to-body>
      <div v-loading="claimDetailLoading">
        <el-descriptions v-if="claimDetail" :column="2" border size="small">
          <el-descriptions-item label="认领单号">
            {{ claimDetail.claimNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="lostFoundClaimStatusTagType(claimDetail.claimStatus)" size="small">
              {{ lostFoundClaimStatusLabel(claimDetail.claimStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="失物记录ID">
            {{ claimDetail.lostFoundId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="认领人">
            {{ claimDetail.claimantName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="认领人">
            <GadRefLabel kind="employee" :value="claimDetail.claimantEmployeeId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="认领部门">
            <GadRefLabel kind="department" :value="claimDetail.claimantDepartmentId" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="身份核验">
            {{ claimDetail.identityVerified === 1 ? '已核验' : '未核验' }}
          </el-descriptions-item>
          <el-descriptions-item label="核验人">
            <GadRefLabel kind="person" :value="claimDetail.verificationBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="核验时间">
            {{ formatDateTime(claimDetail.verificationAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="审核结果">
            <el-tag :type="lostFoundReviewResultTagType(claimDetail.reviewResult)" size="small">
              {{ lostFoundReviewResultLabel(claimDetail.reviewResult) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="审核人">
            <GadRefLabel kind="person" :value="claimDetail.reviewedBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="审核时间">
            {{ formatDateTime(claimDetail.reviewedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="发放人">
            <GadRefLabel kind="person" :value="claimDetail.deliveredBy" :company-id="companyKey" />
          </el-descriptions-item>
          <el-descriptions-item label="发放时间">
            {{ formatDateTime(claimDetail.deliveredAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="认领人确认">
            {{ claimDetail.claimantConfirmed === 1 ? '已确认' : '未确认' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(claimDetail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(claimDetail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="认领说明" :span="2">
            {{ claimDetail.claimDescription || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            {{ claimDetail.remark || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!claimDetailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="recActionVisible"
      :title="recActionTitle"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="lf-dialog__tip">
        记录编号：{{ recActionRow?.recordNo || '—' }}，物品：{{ recActionRow?.itemName || '—' }}（状态：{{
          lostFoundItemStatusLabel(recActionRow?.itemStatus)
        }}）
      </p>
      <el-form label-width="105px" @submit.prevent>
        <template v-if="recActionMode === 'store'">
          <el-form-item label="存放位置">
            <GadRefInput v-model="recActionForm.storageLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择存放位置" style="width: 240px" />
          </el-form-item>
          <el-form-item label="保管人">
            <GadRefInput v-model="recActionForm.custodianId" kind="user" :company-id="companyKey" clearable placeholder="请选择保管人" style="width: 240px" />
          </el-form-item>
          <el-form-item label="保管期限">
            <el-date-picker
              v-model="recActionForm.retentionUntil"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填，须晚于今天"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input
              v-model="recActionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="原因" :required="recActionMode === 'transfer' || recActionMode === 'destroy'">
            <el-input
              v-model="recActionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              :placeholder="recActionMode === 'transfer' ? '请输入移交原因' : recActionMode === 'destroy' ? '请输入销毁原因' : '选填，关闭原因'"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="recActionVisible = false">取 消</el-button>
        <el-button
          :type="recActionMode === 'destroy' ? 'danger' : 'primary'"
          :loading="recActionSubmitting"
          @click="submitRecordAction"
        >
          确认{{ recActionTitle }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="claimFormVisible"
      title="提交认领申请"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="lf-dialog__tip">
        目标物品：{{ claimTargetRecord?.itemName || '—' }}（记录编号：{{ claimTargetRecord?.recordNo || '—' }}），仅已入库物品且无在途认领时可提交。
      </p>
      <el-form ref="claimFormRef" :model="claimForm" :rules="claimRules" label-width="105px">
        <el-form-item label="认领人" prop="claimantEmployeeId">
          <GadRefInput v-model="claimForm.claimantEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择认领人" style="width: 240px" />
        </el-form-item>
        <el-form-item label="认领人姓名" prop="claimantName">
          <el-input v-model="claimForm.claimantName" maxlength="128" placeholder="请输入认领人姓名" style="width: 240px" />
        </el-form-item>
        <el-form-item label="认领部门" prop="claimantDepartmentId">
          <GadRefInput v-model="claimForm.claimantDepartmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择认领部门" style="width: 240px" />
        </el-form-item>
        <el-form-item label="认领说明" prop="claimDescription">
          <el-input
            v-model="claimForm.claimDescription"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="请描述物品特征与认领依据"
          />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="claimForm.remark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="claimFormVisible = false">取 消</el-button>
        <el-button type="primary" :loading="claimFormSubmitting" @click="submitClaimForm">
          提交认领
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="claimActionVisible"
      :title="claimActionTitle"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="lf-dialog__tip">
        认领单号：{{ claimActionRow?.claimNo || '—' }}，认领人：{{ claimActionRow?.claimantName || '—' }}（状态：{{
          lostFoundClaimStatusLabel(claimActionRow?.claimStatus)
        }}）
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item :label="claimActionLabel" :required="claimActionRequired">
          <el-input
            v-model="claimActionText"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="claimActionPlaceholder"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="claimActionVisible = false">取 消</el-button>
        <el-button
          :type="claimActionMode === 'reject' || claimActionMode === 'cancel' ? 'danger' : 'primary'"
          :loading="claimActionSubmitting"
          @click="submitClaimAction"
        >
          确认{{ claimActionTitle }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.lf-page__alert {
  margin-bottom: 12px;
}

.lf-page__tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}

.lf-page__filter {
  margin-bottom: 12px;
}

.lf-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.lf-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lf-page__title {
  font-size: 15px;
  font-weight: 600;
}

.lf-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.lf-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.lf-form {
  padding: 0 12px;
}

.lf-form__alert {
  margin-bottom: 12px;
}

.lf-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.lf-detail__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lf-detail__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.lf-detail__section {
  margin-top: 16px;
}

.lf-detail__section .lf-detail__title {
  margin-bottom: 8px;
}

.lf-dialog__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
