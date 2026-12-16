<script setup name="PurchaseTask" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  acceptTask,
  cancelTask,
  closeTask,
  confirmTaskResult,
  createTask,
  declineTask,
  dispatchTask,
  getTask,
  getTaskActions,
  isTaskVersionConflict,
  listTasks,
  removeTaskDraft,
  reassignTask,
  reopenTask,
  requestTaskChange,
  reviewTaskChange,
  updateTask
} from '@/api/gad/purchase/task'
import { getRequisition } from '@/api/gad/purchase/requisition'
import type { RequisitionLine } from '@/types/gad/purchase/requisition'
import type {
  Id,
  PurchaseTaskLine,
  SupplyPurchaseTask,
  TaskAcceptStatus,
  TaskActionCode,
  TaskChangeType,
  TaskConfirmStatus,
  TaskQueryParams,
  TaskStatus,
  TaskUpsertPayload
} from '@/types/gad/purchase/task'
import { TASK_STATUS_OPTIONS } from '@/types/gad/purchase/task'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import usePermissionStore from '@/store/modules/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.4 采购任务分派列表页。
 *
 * 边界（与后端 `SupplyTaskController` 合同一致）：
 * - 按钮显隐只认 `GET /{id}/actions` 下发的 `availableActions`（列表 VO 不落值，
 *   翻页后逐行补齐），页面不复制状态机做客户端推断；
 * - 双状态并列展示：status（业务轨）+ acceptStatus/confirmStatus（复核轨）；
 *   变更复核 APPROVED ≠ 业务生效，仅记录结论，生效走改派/编辑端点；
 * - 任务锚定请购明细：建单/编辑先装载请购单行（只读复用请购切片 API），
 *   有效分配量、不得低于已执行量等裁决全部在服务端；
 * - 状态动作各走独立端点，`version` 取最新详情回传；出错即刷新（409 引导重试）；
 * - 「完成提交」无独立端点：库里预留的 `gad:supply:task:complete` 在
 *   `SupplyTaskController` 中没有任何映射，任务完成度由执行确认（execution:confirm）
 *   同事务回写驱动重算，人工签核走 `/{id}/confirm`（task:confirm），页面不伪造端点；
 * - EXECUTE 动作跳采购执行页并带 taskId 过滤（登记入口在执行切片），
 *   跳转路径按已挂载的动态路由反查，不硬编前缀。
 */
const props = defineProps<{ companyId?: string | number }>()

const router = useRouter()
const permissionStore = usePermissionStore()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

/** 运行时反查菜单路由（sys_menu.path 段 → 完整路径），查不到不硬编跳转 */
function joinRoutePath(prefix: string, path: string): string {
  if (path.startsWith('/')) return path
  if (prefix === '') return `/${path}`
  return `${prefix.replace(/\/+$/, '')}/${path}`
}

function findMenuRoute(target: string, nodes: any[] | undefined, prefix = ''): string | undefined {
  for (const node of nodes ?? []) {
    const nodePath = String(node.path ?? '')
    const full = joinRoutePath(prefix, nodePath)
    if (nodePath.replace(/^\//, '') === target) return full
    const hit = findMenuRoute(target, node.children, full)
    if (hit) return hit
  }
  return undefined
}

function goExecution(taskId: Id): void {
  const target = findMenuRoute('purchase-execution', permissionStore.sidebarRouters as any[])
  if (target === undefined) {
    ElMessage.warning('采购执行列表路由尚未挂载，请从菜单进入并按任务号筛选')
    return
  }
  void router.push({ path: target, query: { taskId, companyId: companyKey.value } })
}

const PERM = {
  list: 'gad:supply:task:list',
  query: 'gad:supply:task:query',
  edit: 'gad:supply:task:edit',
  assign: 'gad:supply:task:assign',
  change: 'gad:supply:task:change',
  confirm: 'gad:supply:task:confirm',
  close: 'gad:supply:task:close',
  requisitionQuery: 'gad:supply:requisition:query',
  executionAdd: 'gad:supply:execution:add'
} as const

const ACTION_PERMISSIONS: Record<TaskActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.edit,
  ASSIGN: PERM.assign,
  ACCEPT: PERM.assign,
  DECLINE: PERM.assign,
  REASSIGN: PERM.assign,
  CHANGE: PERM.change,
  REVIEW: PERM.change,
  CONFIRM: PERM.confirm,
  REOPEN: PERM.close,
  CLOSE: PERM.close,
  CANCEL: PERM.close,
  REMOVE: PERM.edit,
  EXECUTE: PERM.executionAdd
}

const ACTION_LABELS: Record<TaskActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  ASSIGN: '分派',
  ACCEPT: '受理',
  DECLINE: '拒绝',
  REASSIGN: '改派数量',
  CHANGE: '变更申请',
  REVIEW: '变更复核',
  CONFIRM: '结果确认',
  REOPEN: '重开',
  CLOSE: '关闭',
  CANCEL: '取消',
  REMOVE: '删除',
  EXECUTE: '去执行'
}

const STATUS_LABELS: Partial<Record<TaskStatus, string>> = Object.fromEntries(
  TASK_STATUS_OPTIONS.map((item) => [item.value, item.label])
)

const ACCEPT_LABELS: Record<string, string> = {
  PENDING: '待受理',
  PARTIAL: '部分受理',
  ACCEPTED: '已受理',
  REJECTED: '已拒绝'
}

const ACCEPT_OPTIONS = Object.entries(ACCEPT_LABELS).map(([value, label]) => ({
  value: value as TaskAcceptStatus,
  label
}))

const CONFIRM_OPTIONS: Array<{ value: TaskConfirmStatus; label: string }> = [
  { value: 'PENDING', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'NOT_CHECKED', label: '未进入确认' }
]

const CONFIRM_LABELS: Record<string, string> = {
  NOT_CHECKED: '未进入确认',
  PENDING: '待确认',
  CONFIRMED: '已确认',
  REJECTED: '已驳回'
}

const CHANGE_TYPE_LABELS: Record<TaskChangeType, string> = {
  QTY: '数量变更',
  ITEM: '物品变更',
  SUPPLIER: '供应商变更',
  DATE: '交期变更',
  OTHER: '其他变更'
}

const REVIEW_LABELS: Record<string, string> = {
  PENDING: '待复核',
  APPROVED: '复核通过（未生效）',
  REJECTED: '复核驳回'
}

function statusTagType(status?: TaskStatus): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'IN_PROGRESS' || status === 'PARTIAL_COMPLETED') return 'primary'
  if (status === 'COMPLETED') return 'success'
  if (status === 'ASSIGNED') return 'warning'
  if (status === 'CLOSED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 用户选项（分派）

interface UserOption {
  userId: Id
  userName: string
  nickName: string
}

const userOptions = ref<UserOption[]>([])

function loadUsers(): void {
  if (userOptions.value.length > 0) return
  listUser({ pageNum: 1, pageSize: 200, status: '0' })
    .then((res) => {
      // listUser 的 TableDataInfo<User[]> 会推断成 User[][]，这里按实际行类型收窄；中文名取 cnName
      const userRows = (res.rows ?? []) as unknown as User[]
      userOptions.value = userRows.map((row) => ({
        userId: String(row.userId ?? ''),
        userName: String(row.userName ?? ''),
        nickName: String(row.cnName ?? '')
      }))
    })
    .catch(() => {
      userOptions.value = []
    })
}

function userLabel(user: UserOption): string {
  return user.nickName ? `${user.nickName}（${user.userName}）` : user.userName
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const busy = ref(false)
const rows = ref<SupplyPurchaseTask[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as TaskStatus | '',
  acceptStatus: '' as TaskAcceptStatus | '',
  confirmStatus: '' as TaskConfirmStatus | '',
  onlyMine: false
})

function offers(row: SupplyPurchaseTask, code: TaskActionCode): boolean {
  return (row.availableActions ?? []).includes(code)
}

function hasAction(row: SupplyPurchaseTask, code: TaskActionCode): boolean {
  return offers(row, code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function buildQuery(): TaskQueryParams {
  return {
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    companyId: companyKey.value,
    keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
    status: query.status || undefined,
    acceptStatus: query.acceptStatus || undefined,
    confirmStatus: query.confirmStatus || undefined,
    onlyMine: query.onlyMine || undefined
  }
}

/** 竞态守卫：翻页/切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询采购任务')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有采购任务查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listTasks(buildQuery())
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    void attachRowActions(seq)
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

/** 逐行取服务端动作；行内失败只影响该行按钮（不显示即不可操作） */
async function attachRowActions(seq: number): Promise<void> {
  const targets = [...rows.value]
  await Promise.all(
    targets.map(async (row, index) => {
      let actions: TaskActionCode[] = []
      try {
        actions = await getTaskActions(row.id, companyKey.value)
      } catch {
        actions = []
      }
      if (seq !== listRequestSeq) return
      const cell = rows.value[index]
      if (cell && cell.id === row.id) cell.availableActions = actions
    })
  )
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.status = ''
  query.acceptStatus = ''
  query.confirmStatus = ''
  query.onlyMine = false
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SupplyPurchaseTask | undefined>(undefined)

async function fetchDetail(id: Id): Promise<SupplyPurchaseTask | undefined> {
  try {
    const result = await getTask(id, companyKey.value)
    result.availableActions = await getTaskActions(id, companyKey.value)
    return result
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return undefined
  }
}

async function openDetail(row: SupplyPurchaseTask): Promise<void> {
  if (!checkPermi([PERM.query])) {
    ElMessage.warning('当前用户没有任务详情查询权限')
    return
  }
  detailLoading.value = true
  detailVisible.value = true
  try {
    detail.value = await fetchDetail(row.id)
  } finally {
    detailLoading.value = false
  }
}

async function refreshDetail(): Promise<void> {
  if (!detail.value) return
  detail.value = await fetchDetail(detail.value.id)
}

// ---------------------------------------------------------------- 状态动作

/** ElMessageBox 取消会 reject('cancel')，交给调用方 catch 区分 */
async function promptText(
  title: string,
  placeholder: string,
  required: boolean
): Promise<string | undefined> {
  const result = await ElMessageBox.prompt('', title, {
    inputType: 'textarea',
    inputPlaceholder: placeholder,
    inputValidator: (value: string) =>
      !required || (value ?? '').trim() !== '' ? true : '该项为必填',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
  const text = String(result.value ?? '').trim()
  return text === '' ? undefined : text
}

function requireVersion(task: SupplyPurchaseTask | undefined): number | undefined {
  if (!task || task.version === undefined || task.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return undefined
  }
  return task.version
}

async function handleAction(row: SupplyPurchaseTask, code: TaskActionCode): Promise<void> {
  if (busy.value) return
  if (!hasAction(row, code)) {
    ElMessage.warning(checkPermi([ACTION_PERMISSIONS[code]])
      ? `当前状态不支持「${ACTION_LABELS[code]}」，请刷新后查看`
      : `缺少权限：${ACTION_PERMISSIONS[code]}`)
    return
  }
  busy.value = true
  try {
    switch (code) {
      case 'ASSIGN':
        await openDispatch(row)
        return
      case 'REASSIGN':
        await openReassign(row)
        return
      case 'CHANGE':
        await openChange(row)
        return
      case 'REVIEW':
        await openReview(row)
        return
      case 'CONFIRM':
        await openTaskConfirm(row)
        return
      case 'ACCEPT': {
        const version = requireVersion(row)
        if (version === undefined) break
        const remark = await promptText('受理任务', '受理备注（可选）', false)
        await acceptTask(row.id, { companyId: companyKey.value, version, remark })
        break
      }
      case 'DECLINE': {
        const version = requireVersion(row)
        if (version === undefined) break
        const reason = await promptText('拒绝分派', '拒绝原因（必填；任务行将整行取消并回退分配量）', true)
        await declineTask(row.id, { companyId: companyKey.value, version, reason: reason ?? '' })
        break
      }
      case 'REOPEN': {
        const version = requireVersion(row)
        if (version === undefined) break
        const reason = await promptText('重开任务', '重开原因（必填）', true)
        await reopenTask(row.id, { companyId: companyKey.value, version, reason: reason ?? '' })
        break
      }
      case 'CLOSE': {
        const version = requireVersion(row)
        if (version === undefined) break
        const reason = await promptText('关闭任务', '关闭原因（必填）', true)
        await closeTask(row.id, { companyId: companyKey.value, version, reason: reason ?? '' })
        break
      }
      case 'CANCEL': {
        const version = requireVersion(row)
        if (version === undefined) break
        const reason = await promptText('取消任务', '取消原因（必填；已有执行净额的任务不可取消）', true)
        await cancelTask(row.id, { companyId: companyKey.value, version, reason: reason ?? '' })
        break
      }
      case 'REMOVE': {
        const version = requireVersion(row)
        if (version === undefined) break
        await ElMessageBox.confirm(
          `删除草稿任务「${row.taskNo}」？仅草稿可删，编码作废保留。`,
          '删除确认',
          { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
        )
        await removeTaskDraft(row.id, { companyId: companyKey.value, version })
        break
      }
      case 'EXECUTE': {
        goExecution(row.id)
        return
      }
      default:
        return
    }
    ElMessage.success(`「${row.taskNo}」${ACTION_LABELS[code]}成功`)
    await getList()
    if (detail.value?.id === row.id) await refreshDetail()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，列表已刷新，请确认最新状态后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

/** 详情抽屉内动作走同一入口（先同步到行对象） */
async function handleDetailAction(code: TaskActionCode): Promise<void> {
  if (!detail.value) return
  await handleAction(detail.value, code)
}

// ---------------------------------------------------------------- 分派对话框

const dispatchVisible = ref(false)
const dispatchTaskId = ref<Id>('')
const dispatchVersion = ref<number | undefined>(undefined)
const dispatchForm = reactive({
  ownerUserId: '' as Id,
  collaboratorUserIds: [] as Id[],
  assignRemark: ''
})

async function openDispatch(row: SupplyPurchaseTask): Promise<void> {
  loadUsers()
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  const version = requireVersion(fresh)
  if (version === undefined) return
  dispatchTaskId.value = fresh.id
  dispatchVersion.value = version
  dispatchForm.ownerUserId = fresh.ownerUserId ?? ''
  dispatchForm.collaboratorUserIds = (fresh.assignees ?? [])
    .filter((item) => item.participantRole === 'ROLE_COLLABORATOR' && !item.revokedAt)
    .map((item) => item.userId)
  dispatchForm.assignRemark = fresh.assignRemark ?? ''
  dispatchVisible.value = true
}

async function submitDispatch(): Promise<void> {
  if (dispatchVersion.value === undefined) return
  if (!dispatchForm.ownerUserId) {
    ElMessage.warning('请选择任务负责人（主办执行人）')
    return
  }
  busy.value = true
  try {
    await dispatchTask(dispatchTaskId.value, {
      companyId: companyKey.value,
      version: dispatchVersion.value,
      ownerUserId: dispatchForm.ownerUserId,
      collaboratorUserIds: dispatchForm.collaboratorUserIds.length
        ? dispatchForm.collaboratorUserIds
        : undefined,
      assignRemark: dispatchForm.assignRemark.trim() || undefined
    })
    ElMessage.success('分派成功，等待负责人受理')
    dispatchVisible.value = false
    await getList()
    if (detail.value?.id === dispatchTaskId.value) await refreshDetail()
  } catch (error) {
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，列表已刷新，请确认最新状态后重试')
      dispatchVisible.value = false
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 改派数量对话框

const reassignVisible = ref(false)
const reassignTaskRef = ref<SupplyPurchaseTask | undefined>(undefined)
const reassignForm = reactive({
  requestLineId: '' as Id,
  newAssignedQty: '',
  reason: ''
})

function activeLines(task: SupplyPurchaseTask | undefined): PurchaseTaskLine[] {
  return (task?.lines ?? []).filter((line) => line.lineStatus !== 'CANCELLED')
}

function lineOptionLabel(line: PurchaseTaskLine): string {
  const name = line.itemNameSnapshot ?? line.itemCodeSnapshot ?? line.requestLineId
  return `${name}｜分派 ${line.assignedQty ?? '—'}／已执行 ${line.executedQty ?? '0'}`
}

async function openReassign(row: SupplyPurchaseTask): Promise<void> {
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  if (requireVersion(fresh) === undefined) return
  reassignTaskRef.value = fresh
  reassignForm.requestLineId = ''
  reassignForm.newAssignedQty = ''
  reassignForm.reason = ''
  reassignVisible.value = true
}

async function submitReassign(): Promise<void> {
  const task = reassignTaskRef.value
  if (!task || task.version === undefined) return
  if (!reassignForm.requestLineId) {
    ElMessage.warning('请选择要改派的任务行（请购明细锚点）')
    return
  }
  if (reassignForm.newAssignedQty.trim() === '') {
    ElMessage.warning('请输入改派后数量（0 表示取消该行）')
    return
  }
  if (reassignForm.reason.trim() === '') {
    ElMessage.warning('改派原因必填')
    return
  }
  busy.value = true
  try {
    await reassignTask(task.id, {
      companyId: companyKey.value,
      version: task.version,
      requestLineId: reassignForm.requestLineId,
      newAssignedQty: reassignForm.newAssignedQty.trim(),
      reason: reassignForm.reason.trim()
    })
    ElMessage.success('改派已即时生效（动作端点即生效通道）')
    reassignVisible.value = false
    await getList()
    if (detail.value?.id === task.id) await refreshDetail()
  } catch (error) {
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，列表已刷新，请确认最新状态后重试')
      reassignVisible.value = false
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 变更申请对话框

const CHANGE_TYPE_OPTIONS = Object.entries(CHANGE_TYPE_LABELS).map(([value, label]) => ({
  value: value as TaskChangeType,
  label
}))

const changeVisible = ref(false)
const changeTaskRef = ref<SupplyPurchaseTask | undefined>(undefined)
const changeForm = reactive({
  changeType: 'QTY' as TaskChangeType,
  requestLineId: '' as Id,
  newAssignedQty: '',
  newFinishDate: '',
  newSupplierId: '',
  reason: ''
})

async function openChange(row: SupplyPurchaseTask): Promise<void> {
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  changeTaskRef.value = fresh
  changeForm.changeType = 'QTY'
  changeForm.requestLineId = ''
  changeForm.newAssignedQty = ''
  changeForm.newFinishDate = ''
  changeForm.newSupplierId = ''
  changeForm.reason = ''
  changeVisible.value = true
}

async function submitChange(): Promise<void> {
  const task = changeTaskRef.value
  if (!task) return
  if (changeForm.reason.trim() === '') {
    ElMessage.warning('变更原因必填')
    return
  }
  if (changeForm.changeType === 'QTY' && !changeForm.requestLineId) {
    ElMessage.warning('数量变更需选择任务行')
    return
  }
  busy.value = true
  try {
    const changeId = await requestTaskChange(task.id, {
      companyId: companyKey.value,
      changeType: changeForm.changeType,
      reason: changeForm.reason.trim(),
      requestLineId:
        changeForm.changeType === 'QTY' || changeForm.changeType === 'ITEM'
          ? changeForm.requestLineId || undefined
          : undefined,
      newAssignedQty:
        changeForm.changeType === 'QTY' ? changeForm.newAssignedQty.trim() || undefined : undefined,
      newFinishDate:
        changeForm.changeType === 'DATE' ? changeForm.newFinishDate || undefined : undefined,
      newSupplierId:
        changeForm.changeType === 'SUPPLIER' ? changeForm.newSupplierId.trim() || undefined : undefined
    })
    ElMessage.success(`变更申请已提交（变更号 ${changeId}），等待复核`)
    changeVisible.value = false
    await getList()
    if (detail.value?.id === task.id) await refreshDetail()
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 变更复核对话框

const reviewVisible = ref(false)
const reviewTaskRef = ref<SupplyPurchaseTask | undefined>(undefined)
const reviewForm = reactive({
  changeId: '' as Id,
  approve: true,
  opinion: ''
})

const pendingChanges = computed(() =>
  (reviewTaskRef.value?.changes ?? []).filter(
    (item: NonNullable<SupplyPurchaseTask['changes']>[number]) => item.reviewStatus === 'PENDING'
  )
)

function changeOptionLabel(item: NonNullable<SupplyPurchaseTask['changes']>[number]): string {
  return `${CHANGE_TYPE_LABELS[item.changeType] ?? item.changeType}｜${item.changeReason ?? '无原因'}`
}

async function openReview(row: SupplyPurchaseTask): Promise<void> {
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  if (requireVersion(fresh) === undefined) return
  reviewTaskRef.value = fresh
  reviewForm.changeId = pendingChanges.value[0]?.id ?? ''
  reviewForm.approve = true
  reviewForm.opinion = ''
  reviewVisible.value = true
}

async function submitReview(): Promise<void> {
  const task = reviewTaskRef.value
  if (!task || task.version === undefined) return
  if (!reviewForm.changeId) {
    ElMessage.warning('请选择待复核的变更申请')
    return
  }
  if (reviewForm.opinion.trim() === '') {
    ElMessage.warning('复核意见必填')
    return
  }
  busy.value = true
  try {
    await reviewTaskChange(reviewForm.changeId, {
      companyId: companyKey.value,
      version: task.version,
      approve: reviewForm.approve,
      opinion: reviewForm.opinion.trim()
    })
    ElMessage.success(
      reviewForm.approve
        ? '复核通过（注意：APPROVED 仅记录结论，业务生效仍需改派/编辑动作）'
        : '变更已驳回'
    )
    reviewVisible.value = false
    await getList()
    if (detail.value?.id === task.id) await refreshDetail()
  } catch (error) {
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，列表已刷新，请确认最新状态后重试')
      reviewVisible.value = false
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 结果确认对话框

const confirmVisible = ref(false)
const confirmTaskRef = ref<SupplyPurchaseTask | undefined>(undefined)
const confirmForm = reactive({ pass: true, remark: '' })

async function openTaskConfirm(row: SupplyPurchaseTask): Promise<void> {
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  if (requireVersion(fresh) === undefined) return
  confirmTaskRef.value = fresh
  confirmForm.pass = true
  confirmForm.remark = ''
  confirmVisible.value = true
}

async function submitTaskConfirm(): Promise<void> {
  const task = confirmTaskRef.value
  if (!task || task.version === undefined) return
  if (!confirmForm.pass && confirmForm.remark.trim() === '') {
    ElMessage.warning('驳回时必须填写说明')
    return
  }
  busy.value = true
  try {
    await confirmTaskResult(task.id, {
      companyId: companyKey.value,
      version: task.version,
      pass: confirmForm.pass,
      remark: confirmForm.remark.trim() || undefined
    })
    ElMessage.success(confirmForm.pass ? '结果已确认，任务关闭归档' : '已驳回，任务回到执行中')
    confirmVisible.value = false
    await getList()
    if (detail.value?.id === task.id) await refreshDetail()
  } catch (error) {
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，列表已刷新，请确认最新状态后重试')
      confirmVisible.value = false
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- 新建/编辑抽屉

const DECIMAL_PATTERN = /^\d+(\.\d{1,6})?$/

function validateDecimal(required: boolean) {
  return (_rule: unknown, value: string, callback: (error?: Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(required ? new Error('请输入数值') : undefined)
      return
    }
    callback(DECIMAL_PATTERN.test(text) ? undefined : new Error('请输入非负小数（最多 6 位）'))
  }
}

interface LineRow extends RequisitionLine {
  selected: boolean
  qty: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)
const requestLoading = ref(false)
const requestLoaded = ref(false)
const requestSummary = ref('')
const lineRows = ref<LineRow[]>([])

const form = reactive({
  requestId: '',
  taskTitle: '',
  budgetAmount: '',
  currencyCode: '',
  plannedStartDate: '',
  plannedFinishDate: '',
  deliveryAddressSnapshot: '',
  remark: ''
})

const rules = reactive<FormRules>({
  requestId: [{ required: true, message: '请输入来源请购单 ID（任务锚定请购明细建单）', trigger: 'blur' }],
  taskTitle: [
    { required: true, message: '请输入任务标题', trigger: 'blur' },
    { max: 200, message: '任务标题不能超过 200 字', trigger: 'blur' }
  ],
  budgetAmount: [{ validator: validateDecimal(false), trigger: 'blur' }]
})

function emptyTaskForm(): void {
  Object.assign(form, {
    requestId: '',
    taskTitle: '',
    budgetAmount: '',
    currencyCode: '',
    plannedStartDate: '',
    plannedFinishDate: '',
    deliveryAddressSnapshot: '',
    remark: ''
  })
  lineRows.value = []
  requestLoaded.value = false
  requestSummary.value = ''
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新建任务')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  emptyTaskForm()
  formVisible.value = true
}

async function openEdit(row: SupplyPurchaseTask): Promise<void> {
  if (!hasAction(row, 'EDIT')) {
    ElMessage.warning('当前状态或服务端动作不允许编辑')
    return
  }
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  formMode.value = 'edit'
  editingId.value = fresh.id
  formVersion.value = fresh.version
  Object.assign(form, {
    requestId: fresh.requestId,
    taskTitle: fresh.taskTitle ?? '',
    budgetAmount: fresh.budgetAmount ?? '',
    currencyCode: fresh.currencyCode ?? '',
    plannedStartDate: fresh.plannedStartDate ?? '',
    plannedFinishDate: fresh.plannedFinishDate ?? '',
    deliveryAddressSnapshot: fresh.deliveryAddressSnapshot ?? '',
    remark: fresh.remark ?? ''
  })
  formVisible.value = true
  await loadRequestLines()
  // 预置当前任务行的勾选与数量
  const byLine = new Map((fresh.lines ?? []).map((line) => [line.requestLineId, line]))
  lineRows.value.forEach((row2: LineRow) => {
    const hit = byLine.get(row2.id)
    if (hit) {
      row2.selected = hit.lineStatus !== 'CANCELLED'
      row2.qty = hit.assignedQty ?? ''
    }
  })
}

/** 装载请购明细（只读复用请购切片查询接口；数量链/裁决以服务端为准） */
async function loadRequestLines(): Promise<void> {
  const requestId = form.requestId.trim()
  if (requestId === '') {
    ElMessage.warning('请先填写来源请购单 ID')
    return
  }
  if (!checkPermi([PERM.requisitionQuery])) {
    ElMessage.warning('缺少请购单查询权限，无法装载明细行')
    return
  }
  requestLoading.value = true
  try {
    const req = await getRequisition(requestId, companyKey.value)
    requestSummary.value = `请购单 ${req.requestNo ?? requestId}（${req.status ?? '—'}）· 共 ${
      (req.lines ?? []).length
    } 行`
    lineRows.value = (req.lines ?? [])
      .filter((line) => (line.lineStatus ?? '') !== 'CANCELLED')
      .map((line) => {
        const approved = Number(line.approvedQty ?? 0)
        const assigned = Number(line.assignedQty ?? 0)
        const remaining = Number.isFinite(approved - assigned)
          ? Math.max(approved - assigned, 0)
          : 0
        return { ...line, selected: false, qty: remaining > 0 ? String(remaining) : '' }
      })
    requestLoaded.value = true
    if (lineRows.value.length === 0) {
      ElMessage.info('该请购单没有可分派的未取消明细行')
    }
  } catch (error) {
    lineRows.value = []
    requestLoaded.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    requestLoading.value = false
  }
}

function buildTaskPayload(): TaskUpsertPayload {
  return {
    companyId: companyKey.value,
    taskTitle: form.taskTitle.trim(),
    requestId: form.requestId.trim(),
    budgetAmount: form.budgetAmount.trim() || undefined,
    currencyCode: form.currencyCode.trim() || undefined,
    plannedStartDate: form.plannedStartDate || undefined,
    plannedFinishDate: form.plannedFinishDate || undefined,
    deliveryAddressSnapshot: form.deliveryAddressSnapshot.trim() || undefined,
    remark: form.remark.trim() || undefined,
    lines: lineRows.value
      .filter((row2: LineRow) => row2.selected)
      .map((row2: LineRow) => ({
        requestLineId: row2.id,
        assignedQty: row2.qty.trim(),
        remark: undefined
      }))
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  const lines = lineRows.value.filter((row2: LineRow) => row2.selected)
  if (lines.length === 0) {
    ElMessage.warning('请至少勾选一条请购明细行')
    return
  }
  const badLine = lines.find(
    (row2: LineRow) => row2.qty.trim() === '' || !DECIMAL_PATTERN.test(row2.qty.trim())
  )
  if (badLine) {
    ElMessage.warning('勾选行的分派数量必须为正数（最多 6 位小数）')
    return
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      await createTask(buildTaskPayload())
      ElMessage.success('采购任务草稿已创建，请分派执行人')
    } else {
      if (formVersion.value === undefined) {
        ElMessage.warning('缺少版本号，请关闭抽屉刷新后重试')
        return
      }
      await updateTask(editingId.value, { ...buildTaskPayload(), version: formVersion.value })
      ElMessage.success('任务草稿已保存（明细整体重建）')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    if (isTaskVersionConflict(error)) {
      ElMessage.warning('任务已被他人修改，已关闭表单并刷新，请核对最新内容后重试')
      formVisible.value = false
      void getList()
    } else {
      ElMessage.error(errorMessage(error))
    }
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

function bootstrap(): void {
  void getList()
}

onMounted(() => {
  bootstrap()
  if (checkPermi([PERM.assign])) loadUsers()
})

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    bootstrap()
  }
})
</script>

<template>
  <div class="app-container purchase-task">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="pt__alert"
      title="任务锚定请购明细分派；受理/确认是独立复核轨，变更复核 APPROVED ≠ 业务生效"
      description="任务分派只占用请购明细的分配量、不改请购数量；按钮显隐以后端下发的可执行动作为准；改派不得低于已执行量，直采授权在执行切片校验。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="pt__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-form :inline="true" :model="query" class="pt__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="任务号 / 标题 / 请购单号"
          style="width: 200px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="item in TASK_STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="受理轨">
        <el-select v-model="query.acceptStatus" clearable placeholder="全部" style="width: 130px">
          <el-option v-for="item in ACCEPT_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="确认轨">
        <el-select v-model="query.confirmStatus" clearable placeholder="全部" style="width: 140px">
          <el-option v-for="item in CONFIRM_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="只看我的">
        <el-tooltip content="负责人或有效参与人包含当前登录人" placement="top">
          <el-switch v-model="query.onlyMine" @change="handleQuery" />
        </el-tooltip>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="pt__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.edit]" type="primary" plain icon="Plus" @click="openCreate">
          新建任务
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="taskNo" label="任务号" width="150" show-overflow-tooltip />
      <el-table-column prop="taskTitle" label="标题" min-width="160" show-overflow-tooltip />
      <el-table-column label="来源请购单" width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.requestNoSnapshot || '—' }}</template>
      </el-table-column>
      <el-table-column label="负责人" width="110" show-overflow-tooltip>
        <template #default="{ row }">{{ row.ownerName || '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ STATUS_LABELS[row.status as TaskStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="受理轨" width="100" align="center">
        <template #default="{ row }">
          <span class="pt__muted">{{ ACCEPT_LABELS[row.acceptStatus] ?? row.acceptStatus ?? '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="确认轨" width="100" align="center">
        <template #default="{ row }">
          <span class="pt__muted">{{ CONFIRM_LABELS[row.confirmStatus] ?? '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="计划完成" width="110">
        <template #default="{ row }">{{ row.plannedFinishDate || '—' }}</template>
      </el-table-column>
      <el-table-column label="最近修改" width="160">
        <template #default="{ row }">{{ formatDateTime(row.updatedAt || row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="250" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">
            详情
          </el-button>
          <el-button v-if="offers(row, 'EDIT')" v-hasPermi="[PERM.edit]" link type="primary" @click="openEdit(row)">
            编辑
          </el-button>
          <el-button v-if="offers(row, 'ASSIGN')" v-hasPermi="[PERM.assign]" link type="primary" @click="handleAction(row, 'ASSIGN')">
            分派
          </el-button>
          <el-button v-if="offers(row, 'ACCEPT')" v-hasPermi="[PERM.assign]" link type="success" @click="handleAction(row, 'ACCEPT')">
            受理
          </el-button>
          <el-button v-if="offers(row, 'DECLINE')" v-hasPermi="[PERM.assign]" link type="warning" @click="handleAction(row, 'DECLINE')">
            拒绝
          </el-button>
          <el-button v-if="offers(row, 'REASSIGN')" v-hasPermi="[PERM.assign]" link type="primary" @click="handleAction(row, 'REASSIGN')">
            改派
          </el-button>
          <el-button v-if="offers(row, 'CHANGE')" v-hasPermi="[PERM.change]" link type="primary" @click="handleAction(row, 'CHANGE')">
            变更
          </el-button>
          <el-button v-if="offers(row, 'REVIEW')" v-hasPermi="[PERM.change]" link type="warning" @click="handleAction(row, 'REVIEW')">
            复核
          </el-button>
          <el-button v-if="offers(row, 'CONFIRM')" v-hasPermi="[PERM.confirm]" link type="success" @click="handleAction(row, 'CONFIRM')">
            确认
          </el-button>
          <el-button v-if="offers(row, 'EXECUTE')" v-hasPermi="[PERM.executionAdd]" link type="success" @click="handleAction(row, 'EXECUTE')">
            执行
          </el-button>
          <el-button v-if="offers(row, 'REOPEN')" v-hasPermi="[PERM.close]" link type="primary" @click="handleAction(row, 'REOPEN')">
            重开
          </el-button>
          <el-button v-if="offers(row, 'CLOSE')" v-hasPermi="[PERM.close]" link type="danger" @click="handleAction(row, 'CLOSE')">
            关闭
          </el-button>
          <el-button v-if="offers(row, 'CANCEL')" v-hasPermi="[PERM.close]" link type="danger" @click="handleAction(row, 'CANCEL')">
            取消
          </el-button>
          <el-button v-if="offers(row, 'REMOVE')" v-hasPermi="[PERM.edit]" link type="danger" @click="handleAction(row, 'REMOVE')">
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无采购任务" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="pt__pagination"
      @size-change="handleSizeChange"
      @current-change="handlePageChange"
    />

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="采购任务详情" size="820px">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small">
          <el-descriptions-item label="任务号">{{ detail.taskNo }}</el-descriptions-item>
          <el-descriptions-item label="标题">{{ detail.taskTitle || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源请购单">{{ detail.requestNoSnapshot || detail.requestId }}</el-descriptions-item>
          <el-descriptions-item label="负责人">{{ detail.ownerName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="业务状态">
            <el-tag :type="statusTagType(detail.status)" size="small">
              {{ STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="复核轨">
            受理 {{ ACCEPT_LABELS[detail.acceptStatus ?? ''] ?? '—' }} ·
            确认 {{ CONFIRM_LABELS[detail.confirmStatus ?? ''] ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="预算/币种">
            {{ detail.budgetAmount || '—' }} {{ detail.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="计划起止">
            {{ detail.plannedStartDate || '—' }} → {{ detail.plannedFinishDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="分派备注" :span="2">{{ detail.assignRemark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="交付地址" :span="2">{{ detail.deliveryAddressSnapshot || '—' }}</el-descriptions-item>
          <el-descriptions-item label="关闭/取消原因" :span="2">{{ detail.closeReason || '—' }}</el-descriptions-item>
          <el-descriptions-item label="版本">{{ detail.version ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建/修改">
            {{ formatDateTime(detail.createdAt) }} / {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <el-divider content-position="left">任务明细（锚定请购行，已执行=净额派生）</el-divider>
          <el-table :data="detail.lines ?? []" size="small" border>
            <el-table-column label="物品" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.itemNameSnapshot || row.itemCodeSnapshot || row.requestLineId }}</template>
            </el-table-column>
            <el-table-column prop="requestedQty" label="请购量" width="90" />
            <el-table-column prop="assignedQty" label="分派量" width="90" />
            <el-table-column prop="executedQty" label="已执行" width="90" />
            <el-table-column label="行状态" width="90">
              <template #default="{ row }">
                <el-tag :type="row.lineStatus === 'CANCELLED' ? 'danger' : 'success'" size="small">
                  {{ row.lineStatus === 'CANCELLED' ? '已取消' : '有效' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="cancelReason" label="取消原因" min-width="120" show-overflow-tooltip />
          </el-table>

          <el-divider content-position="left">参与人</el-divider>
          <el-table :data="detail.assignees ?? []" size="small" border>
            <el-table-column label="成员" min-width="140">
              <template #default="{ row }">
                {{ row.nickName || row.userName }}（{{ row.participantRole === 'ROLE_OWNER' ? '主办' : '协作' }}）
              </template>
            </el-table-column>
            <el-table-column label="分派时间" width="160">
              <template #default="{ row }">{{ formatDateTime(row.assignedAt) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.revokedAt ? 'danger' : 'success'" size="small">
                  {{ row.revokedAt ? '已撤销' : '有效' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>

          <el-divider content-position="left">变更记录（复核结论 ≠ 生效）</el-divider>
          <el-table :data="detail.changes ?? []" size="small" border>
            <el-table-column label="类型" width="100">
              <template #default="{ row }">{{ CHANGE_TYPE_LABELS[row.changeType as TaskChangeType] ?? row.changeType }}</template>
            </el-table-column>
            <el-table-column prop="changeReason" label="原因" min-width="140" show-overflow-tooltip />
            <el-table-column label="复核" width="140">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="row.reviewStatus === 'APPROVED' ? 'success' : row.reviewStatus === 'REJECTED' ? 'danger' : 'warning'"
                >
                  {{ REVIEW_LABELS[row.reviewStatus] ?? row.reviewStatus }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="reviewOpinion" label="复核意见" min-width="140" show-overflow-tooltip />
          </el-table>

          <div class="pt__detail-actions">
            <el-button
              v-for="code in detail.availableActions ?? []"
              :key="code"
              size="small"
              :type="code === 'CLOSE' || code === 'CANCEL' || code === 'REMOVE' ? 'danger' : 'primary'"
              plain
              @click="handleDetailAction(code)"
            >
              {{ ACTION_LABELS[code] }}
            </el-button>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="暂无详情数据" />
      </div>
    </el-drawer>

    <!-- 分派对话框 -->
    <el-dialog v-model="dispatchVisible" title="分派执行人（改派后需重新受理）" width="560px">
      <el-form label-width="100px">
        <el-form-item label="任务负责人" required>
          <el-select v-model="dispatchForm.ownerUserId" filterable placeholder="主办执行人（唯一）" style="width: 100%">
            <el-option v-for="user in userOptions" :key="user.userId" :label="userLabel(user)" :value="user.userId" />
          </el-select>
        </el-form-item>
        <el-form-item label="协作执行人">
          <el-select v-model="dispatchForm.collaboratorUserIds" multiple filterable placeholder="可空" style="width: 100%">
            <el-option v-for="user in userOptions" :key="user.userId" :label="userLabel(user)" :value="user.userId" />
          </el-select>
        </el-form-item>
        <el-form-item label="分派说明">
          <el-input v-model="dispatchForm.assignRemark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dispatchVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitDispatch">确认分派</el-button>
      </template>
    </el-dialog>

    <!-- 改派数量对话框 -->
    <el-dialog v-model="reassignVisible" title="部分数量改派（即生效，不得低于已执行量）" width="560px">
      <el-form label-width="100px">
        <el-form-item label="任务行" required>
          <el-select v-model="reassignForm.requestLineId" placeholder="选择有效明细行" style="width: 100%">
            <el-option
              v-for="line in activeLines(reassignTaskRef)"
              :key="line.requestLineId"
              :label="lineOptionLabel(line)"
              :value="line.requestLineId"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="改派数量" required>
          <el-input v-model="reassignForm.newAssignedQty" placeholder="新分派量；填 0 = 取消该行" />
        </el-form-item>
        <el-form-item label="改派原因" required>
          <el-input v-model="reassignForm.reason" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reassignVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitReassign">提交改派</el-button>
      </template>
    </el-dialog>

    <!-- 变更申请对话框 -->
    <el-dialog v-model="changeVisible" title="提交变更申请（复核通过仍需动作生效）" width="560px">
      <el-form label-width="100px">
        <el-form-item label="变更类型" required>
          <el-select v-model="changeForm.changeType" style="width: 100%">
            <el-option v-for="item in CHANGE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="changeForm.changeType === 'QTY'" label="任务行" required>
          <el-select v-model="changeForm.requestLineId" placeholder="选择有效明细行" style="width: 100%">
            <el-option
              v-for="line in activeLines(changeTaskRef)"
              :key="line.requestLineId"
              :label="lineOptionLabel(line)"
              :value="line.requestLineId"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="changeForm.changeType === 'QTY'" label="目标数量">
          <el-input v-model="changeForm.newAssignedQty" placeholder="复核通过后经改派端点生效" />
        </el-form-item>
        <el-form-item v-if="changeForm.changeType === 'DATE'" label="新计划完成日">
          <el-date-picker v-model="changeForm.newFinishDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item v-if="changeForm.changeType === 'SUPPLIER'" label="目标供应商 ID">
          <el-input v-model="changeForm.newSupplierId" placeholder="仅留痕，换供应商在请购/执行侧落地" />
        </el-form-item>
        <el-form-item label="变更原因" required>
          <el-input v-model="changeForm.reason" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="changeVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitChange">提交申请</el-button>
      </template>
    </el-dialog>

    <!-- 变更复核对话框 -->
    <el-dialog v-model="reviewVisible" title="变更复核（APPROVED ≠ 生效）" width="560px">
      <el-form label-width="100px">
        <el-form-item label="待复核变更" required>
          <el-select v-model="reviewForm.changeId" placeholder="选择 PENDING 变更" style="width: 100%">
            <el-option
              v-for="item in pendingChanges"
              :key="item.id"
              :label="changeOptionLabel(item)"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="复核结论">
          <el-radio-group v-model="reviewForm.approve">
            <el-radio :value="true">通过</el-radio>
            <el-radio :value="false">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="复核意见" required>
          <el-input v-model="reviewForm.opinion" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitReview">提交复核</el-button>
      </template>
    </el-dialog>

    <!-- 结果确认对话框 -->
    <el-dialog v-model="confirmVisible" title="执行结果确认" width="520px">
      <el-form label-width="100px">
        <el-form-item label="结论">
          <el-radio-group v-model="confirmForm.pass">
            <el-radio :value="true">确认通过（归档）</el-radio>
            <el-radio :value="false">驳回（回执行中）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="confirmForm.pass ? '备注' : '驳回说明'" :required="!confirmForm.pass">
          <el-input v-model="confirmForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitTaskConfirm">提交</el-button>
      </template>
    </el-dialog>

    <!-- 新建/编辑抽屉 -->
    <el-drawer v-model="formVisible" :title="formMode === 'create' ? '新建采购任务' : '编辑任务草稿'" size="760px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="来源请购单" prop="requestId">
          <div class="pt__request-row">
            <el-input v-model="form.requestId" placeholder="请购单 ID（仅批准/执行中的单据可分派）" />
            <el-button type="primary" plain :loading="requestLoading" @click="loadRequestLines">
              装载明细
            </el-button>
          </div>
          <div v-if="requestSummary" class="pt__muted">{{ requestSummary }}</div>
        </el-form-item>
        <el-form-item label="任务标题" prop="taskTitle">
          <el-input v-model="form.taskTitle" maxlength="200" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="预算金额" prop="budgetAmount">
              <el-input v-model="form.budgetAmount" placeholder="可空，仅参考上限" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种">
              <el-input v-model="form.currencyCode" maxlength="3" placeholder="缺省继承请购单" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="计划开始">
              <el-date-picker v-model="form.plannedStartDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划完成">
              <el-date-picker v-model="form.plannedFinishDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="交付地址">
          <el-input v-model="form.deliveryAddressSnapshot" maxlength="256" placeholder="可空，缺省继承请购单" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>

        <el-divider content-position="left">分派明细（一行一请购明细锚点）</el-divider>
        <el-table v-if="requestLoaded" :data="lineRows" size="small" border v-loading="requestLoading">
          <el-table-column label="选择" width="60" align="center">
            <template #default="{ row }">
              <el-checkbox v-model="row.selected" />
            </template>
          </el-table-column>
          <el-table-column label="物品" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.itemName || row.itemCode || row.id }}</template>
          </el-table-column>
          <el-table-column prop="approvedQty" label="批准量" width="90" />
          <el-table-column prop="assignedQty" label="已分配" width="90" />
          <el-table-column label="本次分派量" width="140">
            <template #default="{ row }">
              <el-input v-model="row.qty" :disabled="!row.selected" size="small" />
            </template>
          </el-table-column>
          <template #empty>
            <div class="pt__muted">没有可分派的未取消明细行</div>
          </template>
        </el-table>
        <el-empty v-else :image-size="60" description="填写请购单 ID 后点击「装载明细」" />
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存草稿</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-task {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pt__alert {
  margin-bottom: 0;
}

.pt__filters {
  margin-top: 0;
}

.pt__toolbar {
  margin-bottom: 8px;
}

.pt__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pt__request-row {
  display: flex;
  gap: 8px;
  width: 100%;
}

.pt__detail-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pt__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
