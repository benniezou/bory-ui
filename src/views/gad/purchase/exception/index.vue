<script setup name="PurchaseSupplyException" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createException,
  getException,
  isExceptionVersionConflict,
  listExceptions,
  runExceptionAction,
  updateException
} from '@/api/gad/purchase/exception'
import { listGadDictItems, type GadDictOption } from '@/api/gad/purchase/dict'
import { listUser } from '@/api/system/access/user'
import type { User } from '@/types/api/system/access/user'
import type {
  ExceptionActionCode,
  ExceptionActionForm,
  ExceptionQuery,
  ExceptionResolutionType,
  ExceptionSeverity,
  ExceptionStatus,
  ExceptionUpsertForm,
  ExceptionVO,
  Id
} from '@/types/gad/purchase/exception'
import {
  EXCEPTION_ACTION_ENDPOINTS,
  EXCEPTION_RESOLUTION_TYPE_OPTIONS,
  EXCEPTION_SEVERITY_LABELS,
  EXCEPTION_SEVERITY_OPTIONS,
  EXCEPTION_SOURCE_TYPE_OPTIONS,
  EXCEPTION_STATUS_LABELS,
  EXCEPTION_STATUS_OPTIONS,
  EXCEPTION_TYPE_FALLBACK_OPTIONS
} from '@/types/gad/purchase/exception'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.1.10 异常工单列表页（菜单 4714，组件路径 gad/purchase/exception/index）。
 *
 * 边界（与后端 `SupplyExceptionController` 合同一致）：
 * - 按钮显隐只认服务端 `availableActions`（状态 × 权限码 × 自审禁止），页面不复制状态机；
 * - 建单与更正共用 `:add` 权限码（后端没有独立 edit 码）；升级（escalate）与分派共用
 *   `:assign`；取消（cancel）按后端 `@PreAuthorize` 实际走 `:close`；
 * - 所有写请求带 Idempotency-Key 与 version（api 层注入），版本冲突/状态机拒绝原样透出
 *   服务端文案，不做客户端兜底改写；
 * - REOPENED 非常驻状态：重开直接回 PROCESSING，reopenCount 累加（裁决 4）。
 */
const props = defineProps<{ companyId?: string | number }>()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:exception:list',
  query: 'gad:supply:exception:query',
  add: 'gad:supply:exception:add',
  assign: 'gad:supply:exception:assign',
  resolve: 'gad:supply:exception:resolve',
  review: 'gad:supply:exception:review',
  close: 'gad:supply:exception:close',
  reopen: 'gad:supply:exception:reopen'
} as const

const ACTION_PERMISSIONS: Record<ExceptionActionCode, string> = {
  UPDATE: PERM.add,
  ASSIGN: PERM.assign,
  ESCALATE: PERM.assign,
  PROCESS: PERM.resolve,
  RESOLVE: PERM.resolve,
  SUBMIT_REVIEW: PERM.resolve,
  REVIEW_APPROVE: PERM.review,
  REVIEW_REJECT: PERM.review,
  CLOSE: PERM.close,
  CANCEL: PERM.close,
  REOPEN: PERM.reopen
}

const ACTION_LABELS: Record<ExceptionActionCode, string> = {
  UPDATE: '更正',
  ASSIGN: '分派',
  PROCESS: '开始处理',
  RESOLVE: '提交结论',
  SUBMIT_REVIEW: '提交复核',
  REVIEW_APPROVE: '复核通过',
  REVIEW_REJECT: '复核退回',
  CLOSE: '关闭',
  REOPEN: '重开',
  CANCEL: '取消',
  ESCALATE: '升级'
}

/** 服务端在这些动作上强制说明（cancel/close 显式校验，review/reopen/escalate 按留痕要求必填） */
const NOTE_REQUIRED: ReadonlySet<ExceptionActionCode> = new Set([
  'CLOSE',
  'REVIEW_APPROVE',
  'REVIEW_REJECT',
  'CANCEL',
  'REOPEN',
  'ESCALATE'
])

const KNOWN_ACTION_CODES = Object.keys(ACTION_LABELS) as ExceptionActionCode[]

function statusTagType(status?: ExceptionStatus): 'info' | 'warning' | 'primary' | 'success' | 'danger' {
  if (status === 'PROCESSING' || status === 'RESOLVED') return 'primary'
  if (status === 'ASSIGNED' || status === 'PENDING_REVIEW' || status === 'RETURNED') return 'warning'
  if (status === 'CLOSED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

function severityTagType(severity?: ExceptionSeverity): 'info' | 'warning' | 'danger' {
  if (severity === 'CRITICAL') return 'danger'
  if (severity === 'HIGH' || severity === 'MEDIUM') return 'warning'
  return 'info'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

// ---------------------------------------------------------------- 异常类型字典（可回退常量）

const typeDict = ref<GadDictOption[]>([])
const typeDictFailed = ref(false)

watch(
  companyKey,
  (company: string) => {
    if (company === '') return
    void listGadDictItems('gad_exception_type', company)
      .then((items) => {
        typeDict.value = items
        typeDictFailed.value = false
      })
      .catch(() => {
        // 后端字典白名单未开放异常类型或查询失败：回退设计文档常量并在界面注明
        typeDict.value = []
        typeDictFailed.value = true
      })
  },
  { immediate: true }
)

const typeOptions = computed<GadDictOption[]>(() =>
  typeDict.value.length > 0
    ? typeDict.value
    : EXCEPTION_TYPE_FALLBACK_OPTIONS.map((item) => ({
        value: item.value,
        label: item.label,
        isDefault: false,
        sortOrder: null,
        extraValue: null
      }))
)

function typeLabel(row: ExceptionVO | undefined): string {
  if (row?.exceptionTypeName) return row.exceptionTypeName
  if (!row?.exceptionType) return '—'
  const hit = typeOptions.value.find((item: GadDictOption) => item.value === row?.exceptionType)
  return hit ? hit.label : String(row.exceptionType)
}

function sourceTypeLabel(code?: string): string {
  if (!code) return '—'
  const hit = EXCEPTION_SOURCE_TYPE_OPTIONS.find((item) => item.value === code)
  return hit ? hit.label : code
}

// ---------------------------------------------------------------- 用户选项（分派/建单）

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
const rows = ref<ExceptionVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  domainCode: '',
  exceptionType: '',
  severity: '' as ExceptionSeverity | '',
  status: '' as ExceptionStatus | '',
  assignedTo: '' as Id,
  overdueOnly: false,
  reopenedOnly: false
})

function trimmed(value: string): string | undefined {
  const text = value.trim()
  return text === '' ? undefined : text
}

/** 动作码过滤：未知码不渲染；权限不足不渲染（服务端已按权限裁决，这里只作二次防护） */
function rowActions(row: ExceptionVO | undefined): ExceptionActionCode[] {
  return (row?.availableActions ?? []).filter(
    (code): code is ExceptionActionCode =>
      KNOWN_ACTION_CODES.includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
  )
}

/** 竞态守卫：翻页/切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询异常工单')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有异常工单查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const params: ExceptionQuery = {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: companyKey.value,
      keyword: trimmed(query.keyword),
      domainCode: trimmed(query.domainCode),
      exceptionType: query.exceptionType || undefined,
      severity: query.severity || undefined,
      status: query.status || undefined,
      assignedTo: query.assignedTo || undefined,
      overdueOnly: query.overdueOnly ? 1 : undefined,
      reopenedOnly: query.reopenedOnly ? 1 : undefined
    }
    const result = await listExceptions(params)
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
  query.domainCode = ''
  query.exceptionType = ''
  query.severity = ''
  query.status = ''
  query.assignedTo = ''
  query.overdueOnly = false
  query.reopenedOnly = false
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ExceptionVO | undefined>(undefined)

async function fetchDetail(id: Id): Promise<ExceptionVO | undefined> {
  try {
    return await getException(id, companyKey.value)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return undefined
  }
}

async function openDetail(row: ExceptionVO): Promise<void> {
  if (!checkPermi([PERM.query])) {
    ElMessage.warning('当前用户没有异常工单详情查询权限')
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

// ---------------------------------------------------------------- 动作对话框

const actionVisible = ref(false)
const actionCode = ref<ExceptionActionCode>('ASSIGN')
const actionTarget = ref<ExceptionVO | undefined>(undefined)

const actionForm = reactive({
  note: '',
  assignedTo: '' as Id,
  resolution: '',
  resolutionType: '' as ExceptionResolutionType | '',
  dueDate: '',
  attachmentRefs: [] as string[],
  attachmentDraft: ''
})

const actionTitle = computed(() => {
  const target = actionTarget.value
  return `${ACTION_LABELS[actionCode.value as ExceptionActionCode]}${target ? `「${target.exceptionNo}」` : ''}`
})

function addAttachmentRef(store: { attachmentRefs: string[]; attachmentDraft: string }): void {
  const value = store.attachmentDraft.trim()
  if (value === '') return
  if (store.attachmentRefs.includes(value)) {
    ElMessage.warning('该附件引用已存在')
    return
  }
  store.attachmentRefs.push(value)
  store.attachmentDraft = ''
}

async function openAction(row: ExceptionVO, code: ExceptionActionCode): Promise<void> {
  if (code === 'UPDATE') {
    await openUpsert(row, 'edit')
    return
  }
  const endpoint = EXCEPTION_ACTION_ENDPOINTS[code]
  if (endpoint === '') return
  // 动作前取最新详情，拿服务端最新的 version，避免拿列表旧值直接 409
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  if (fresh.version === undefined || fresh.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  if (!(fresh.availableActions ?? []).includes(code)) {
    ElMessage.warning(`当前状态不支持「${ACTION_LABELS[code]}」，列表已刷新`)
    void getList()
    return
  }
  actionCode.value = code
  actionTarget.value = fresh
  actionForm.note = ''
  actionForm.assignedTo = code === 'ASSIGN' ? fresh.assignedTo ?? '' : ''
  actionForm.resolution = ''
  actionForm.resolutionType = ''
  actionForm.dueDate = ''
  actionForm.attachmentRefs = []
  actionForm.attachmentDraft = ''
  loadUsers()
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  const target = actionTarget.value
  if (!target || target.version === undefined) return
  const code = actionCode.value as ExceptionActionCode
  const endpoint = EXCEPTION_ACTION_ENDPOINTS[code]
  if (endpoint === '') return
  const note = actionForm.note.trim()
  if (NOTE_REQUIRED.has(code) && note === '') {
    ElMessage.warning('该动作必须填写说明（服务端强校验）')
    return
  }
  if (code === 'ASSIGN' && !actionForm.assignedTo) {
    ElMessage.warning('请选择目标处理人')
    return
  }
  if (code === 'RESOLVE') {
    if (!actionForm.resolutionType) {
      ElMessage.warning('请选择结论类型（resolutionType）')
      return
    }
    if (actionForm.resolution.trim() === '') {
      ElMessage.warning('处理结论内容必填')
      return
    }
  }
  const payload: ExceptionActionForm = {
    companyId: companyKey.value,
    version: target.version,
    note: note || undefined,
    assignedTo: code === 'ASSIGN' ? actionForm.assignedTo : undefined,
    resolution: code === 'RESOLVE' ? actionForm.resolution.trim() : undefined,
    resolutionType: code === 'RESOLVE' ? (actionForm.resolutionType as ExceptionResolutionType) : undefined,
    dueDate: code === 'RESOLVE' && actionForm.dueDate ? actionForm.dueDate : undefined,
    attachmentRefs: actionForm.attachmentRefs.length ? [...actionForm.attachmentRefs] : undefined
  }
  busy.value = true
  try {
    await runExceptionAction(target.id, endpoint, payload)
    ElMessage.success(`「${target.exceptionNo}」${ACTION_LABELS[code]}成功`)
    actionVisible.value = false
    await getList()
    if (detail.value?.id === target.id) await refreshDetail()
  } catch (error) {
    actionVisible.value = false
    if (isExceptionVersionConflict(error)) {
      ElMessage.warning('工单已被他人修改，列表已刷新，请确认最新状态后重试')
    } else {
      ElMessage.error(errorMessage(error))
    }
    await getList()
    if (detail.value?.id === target.id) await refreshDetail()
  } finally {
    busy.value = false
  }
}

/** 详情抽屉内动作复用同一入口 */
async function handleDetailAction(code: ExceptionActionCode): Promise<void> {
  if (!detail.value) return
  await openAction(detail.value, code)
}

// ---------------------------------------------------------------- 建单 / 更正对话框

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<Id>('')
const formVersion = ref<number | undefined>(undefined)

const form = reactive({
  domainCode: 'GAD-02',
  exceptionType: '',
  severity: 'MEDIUM' as ExceptionSeverity,
  dueDate: '',
  sourceType: '',
  sourceId: '',
  sourceLineId: '',
  exceptionTitle: '',
  exceptionDetail: '',
  evidenceSnapshot: '',
  assignedTo: '' as Id,
  orgId: '',
  attachmentRefs: [] as string[],
  attachmentDraft: '',
  remark: ''
})

const rules = reactive<FormRules>({
  exceptionType: [{ required: true, message: '请选择异常类型（EX-01~EX-08）', trigger: 'change' }],
  severity: [{ required: true, message: '请选择严重等级', trigger: 'change' }],
  sourceType: [{ required: true, message: '请选择来源业务类型', trigger: 'change' }],
  sourceId: [
    { required: true, message: '请输入来源业务 ID（服务端校验存在性与同域归属）', trigger: 'blur' }
  ],
  exceptionTitle: [
    { required: true, message: '请输入异常标题', trigger: 'blur' },
    { max: 200, message: '异常标题不能超过 200 字', trigger: 'blur' }
  ]
})

function emptyExceptionForm(): void {
  Object.assign(form, {
    domainCode: 'GAD-02',
    exceptionType: '',
    severity: 'MEDIUM' as ExceptionSeverity,
    dueDate: '',
    sourceType: '',
    sourceId: '',
    sourceLineId: '',
    exceptionTitle: '',
    exceptionDetail: '',
    evidenceSnapshot: '',
    assignedTo: '' as Id,
    orgId: '',
    attachmentRefs: [] as string[],
    attachmentDraft: '',
    remark: ''
  })
}

function openCreate(): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法新建异常工单')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  formVersion.value = undefined
  emptyExceptionForm()
  loadUsers()
  formVisible.value = true
}

async function openUpsert(row: ExceptionVO, mode: 'edit'): Promise<void> {
  void mode
  const fresh = await fetchDetail(row.id)
  if (!fresh) return
  if (fresh.status === 'CLOSED' || fresh.status === 'CANCELLED') {
    ElMessage.warning('已关闭 / 已取消的工单不允许更正登记信息（服务端 G12 同口径）')
    void getList()
    return
  }
  formMode.value = 'edit'
  editingId.value = fresh.id
  formVersion.value = fresh.version
  Object.assign(form, {
    domainCode: fresh.domainCode ?? 'GAD-02',
    exceptionType: fresh.exceptionType ?? '',
    severity: (fresh.severity ?? 'MEDIUM') as ExceptionSeverity,
    dueDate: fresh.dueDate ?? '',
    sourceType: fresh.sourceType ?? '',
    sourceId: fresh.sourceId ?? '',
    sourceLineId: fresh.sourceLineId ?? '',
    exceptionTitle: fresh.exceptionTitle ?? '',
    exceptionDetail: fresh.exceptionDetail ?? '',
    evidenceSnapshot: fresh.evidenceSnapshot ?? '',
    assignedTo: (fresh.assignedTo ?? '') as Id,
    orgId: fresh.orgId ?? '',
    attachmentRefs: [...(fresh.attachmentRefs ?? [])],
    attachmentDraft: '',
    remark: ''
  })
  loadUsers()
  formVisible.value = true
}

function buildUpsertPayload(): ExceptionUpsertForm {
  return {
    companyId: companyKey.value,
    domainCode: trimmed(form.domainCode),
    exceptionType: form.exceptionType,
    severity: form.severity,
    dueDate: form.dueDate || undefined,
    sourceType: form.sourceType || undefined,
    sourceId: trimmed(form.sourceId),
    sourceLineId: trimmed(form.sourceLineId),
    exceptionTitle: form.exceptionTitle.trim(),
    exceptionDetail: trimmed(form.exceptionDetail),
    evidenceSnapshot: trimmed(form.evidenceSnapshot),
    assignedTo: form.assignedTo || undefined,
    orgId: trimmed(form.orgId),
    attachmentRefs: form.attachmentRefs.length ? [...form.attachmentRefs] : undefined,
    remark: trimmed(form.remark),
    version: formMode.value === 'edit' ? formVersion.value : undefined
  }
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  const formEl = formRef.value
  if (!formEl) return
  const valid = await formEl.validate().catch(() => false)
  if (!valid) return
  if (formMode.value === 'edit' && formVersion.value === undefined) {
    ElMessage.warning('缺少版本号，请关闭对话框刷新后重试')
    return
  }
  saving.value = true
  try {
    if (formMode.value === 'create') {
      const id = await createException(buildUpsertPayload())
      ElMessage.success(`异常工单已创建（ID ${id}）；同源未关闭异常会被服务端拒绝重复开单`)
    } else {
      await updateException(editingId.value, buildUpsertPayload())
      ElMessage.success('登记信息已更正（不动状态）')
    }
    formVisible.value = false
    void getList()
    if (detail.value?.id === editingId.value) await refreshDetail()
  } catch (error) {
    if (isExceptionVersionConflict(error)) {
      ElMessage.warning('工单已被他人修改，已关闭表单并刷新，请核对最新内容后重试')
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
  <div class="app-container supply-exception">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="se__alert"
      title="异常工单按 availableActions 出按钮；状态机、自审排除、关闭检查清单均由服务端裁决"
      description="分派/升级共用 :assign，处理/结论/提交复核共用 :resolve，复核通过与退回走 :review，关闭与取消走 :close，重开走 :reopen；建单与更正共用 :add。出错原样透出服务端文案。"
    />

    <el-form :inline="true" :model="query" class="se__filters">
      <el-form-item label="关键字">
        <el-input
          v-model="query.keyword"
          clearable
          placeholder="工单号 / 标题"
          style="width: 190px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="异常类型">
        <el-select v-model="query.exceptionType" clearable placeholder="全部" style="width: 170px">
          <el-option v-for="item in typeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="严重度">
        <el-select v-model="query.severity" clearable placeholder="全部" style="width: 110px">
          <el-option
            v-for="item in EXCEPTION_SEVERITY_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="item in EXCEPTION_STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="负责人">
        <el-select
          v-model="query.assignedTo"
          clearable
          filterable
          placeholder="全部"
          style="width: 170px"
          @visible-change="(v: boolean) => v && loadUsers()"
        >
          <el-option v-for="user in userOptions" :key="user.userId" :label="userLabel(user)" :value="user.userId" />
        </el-select>
      </el-form-item>
      <el-form-item label="仅逾期">
        <el-switch v-model="query.overdueOnly" @change="handleQuery" />
      </el-form-item>
      <el-form-item label="仅重开">
        <el-switch v-model="query.reopenedOnly" @change="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>
    <div v-if="typeDictFailed" class="se__muted se__dict-hint">
      异常类型字典（gad_exception_type）暂无权限或后端未开放，当前显示内置 EX-01~EX-08 常量。
    </div>

    <el-row :gutter="10" class="se__toolbar">
      <el-col :span="1.5">
        <el-button v-hasPermi="[PERM.add]" type="primary" plain icon="Plus" @click="openCreate">
          新建工单
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="exceptionNo" label="工单号" width="140" show-overflow-tooltip />
      <el-table-column prop="exceptionTitle" label="标题" min-width="170" show-overflow-tooltip />
      <el-table-column label="类型" width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ typeLabel(row) }}</template>
      </el-table-column>
      <el-table-column label="严重度" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="severityTagType(row.severity)" size="small">
            {{ EXCEPTION_SEVERITY_LABELS[row.severity as ExceptionSeverity] ?? row.severity ?? '—' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ EXCEPTION_STATUS_LABELS[row.status as ExceptionStatus] ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="期限/逾期" width="150">
        <template #default="{ row }">
          <span>{{ row.dueDate || '—' }}</span>
          <el-tag v-if="(row.overdueDays ?? 0) > 0" type="danger" size="small" class="se__badge">
            逾期{{ row.overdueDays }}天
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="角标" width="110" align="center">
        <template #default="{ row }">
          <el-tag v-if="(row.escalationLevel ?? 0) > 0" type="warning" size="small" class="se__badge">
            L{{ row.escalationLevel }}
          </el-tag>
          <el-tag v-if="(row.reopenCount ?? 0) > 0" type="info" size="small" class="se__badge">
            重开{{ row.reopenCount }}
          </el-tag>
          <span v-if="(row.escalationLevel ?? 0) <= 0 && (row.reopenCount ?? 0) <= 0" class="se__muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="负责人" width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.assignedToName || '—' }}</template>
      </el-table-column>
      <el-table-column label="来源" width="130" show-overflow-tooltip>
        <template #default="{ row }">
          {{ sourceTypeLabel(row.sourceType) }}{{ row.sourceNo ? `｜${row.sourceNo}` : '' }}
        </template>
      </el-table-column>
      <el-table-column label="登记时间" width="160">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" min-width="260" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="[PERM.query]" link type="primary" @click="openDetail(row)">
            详情
          </el-button>
          <el-button
            v-for="code in rowActions(row)"
            :key="code"
            link
            :type="code === 'CLOSE' || code === 'CANCEL' || code === 'REVIEW_REJECT' ? 'danger' : 'primary'"
            @click="openAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无异常工单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="se__pagination"
      @size-change="handleSizeChange"
      @current-change="handlePageChange"
    />

    <!-- 详情抽屉：留痕时间线 + 证据/附件 + 动作入口 -->
    <el-drawer v-model="detailVisible" title="异常工单详情" size="860px">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small">
          <el-descriptions-item label="工单号">{{ detail.exceptionNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">
              {{ EXCEPTION_STATUS_LABELS[detail.status] ?? detail.status }}
            </el-tag>
            <el-tag v-if="(detail.overdueDays ?? 0) > 0" type="danger" size="small" class="se__badge">
              逾期{{ detail.overdueDays }}天
            </el-tag>
            <el-tag v-if="(detail.escalationLevel ?? 0) > 0" type="warning" size="small" class="se__badge">
              升级 L{{ detail.escalationLevel }}
            </el-tag>
            <el-tag v-if="(detail.reopenCount ?? 0) > 0" type="info" size="small" class="se__badge">
              重开 {{ detail.reopenCount }} 次
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="类型">{{ typeLabel(detail) }}</el-descriptions-item>
          <el-descriptions-item label="严重度">
            <el-tag :type="severityTagType(detail.severity)" size="small">
              {{ EXCEPTION_SEVERITY_LABELS[detail.severity ?? ''] ?? detail.severity ?? '—' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="业务域">{{ detail.domainCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="期限">{{ detail.dueDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源">
            {{ sourceTypeLabel(detail.sourceType) }}
            {{ detail.sourceNo || detail.sourceId || '—' }}
            <template v-if="detail.sourceLineId">｜行 {{ detail.sourceLineId }}</template>
          </el-descriptions-item>
          <el-descriptions-item label="负责人">
            {{ detail.assignedToName || '—' }}
            <span v-if="detail.assignedAt" class="se__muted">（{{ formatDateTime(detail.assignedAt) }}）</span>
          </el-descriptions-item>
          <el-descriptions-item label="登记人">
            {{ detail.createdByName || '—' }} {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="版本">{{ detail.version ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="标题" :span="2">{{ detail.exceptionTitle || '—' }}</el-descriptions-item>
          <el-descriptions-item label="异常明细" :span="2">
            <div class="se__pre">{{ detail.exceptionDetail || '—' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="证据快照" :span="2">
            <div class="se__pre">{{ detail.evidenceSnapshot || '—' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="附件引用" :span="2">
            <template v-if="(detail.attachmentRefs ?? []).length">
              <el-tag
                v-for="refItem in detail.attachmentRefs ?? []"
                :key="refItem"
                type="info"
                size="small"
                class="se__badge"
              >
                {{ refItem }}
              </el-tag>
            </template>
            <span v-else class="se__muted">—</span>
          </el-descriptions-item>
          <el-descriptions-item label="处理结论" :span="2">
            <template v-if="detail.resolution">
              <el-tag size="small" type="success">
                {{ EXCEPTION_RESOLUTION_TYPE_OPTIONS.find((i: { value: ExceptionResolutionType; label: string }) => i.value === detail.resolutionType)?.label ?? detail.resolutionType ?? '—' }}
              </el-tag>
              <div class="se__pre">{{ detail.resolution }}</div>
              <div class="se__muted">
                {{ detail.resolvedByName || '—' }} {{ formatDateTime(detail.resolvedAt) }}
              </div>
            </template>
            <span v-else class="se__muted">尚未提交结论（RESOLVED ≠ CLOSED）</span>
          </el-descriptions-item>
          <el-descriptions-item label="复核/关闭">
            {{ detail.verifiedByName || '—' }} {{ detail.verifiedAt ? formatDateTime(detail.verifiedAt) : '' }}
          </el-descriptions-item>
          <el-descriptions-item label="关闭人/时间">
            {{ detail.closedByName || '—' }} {{ detail.closedAt ? formatDateTime(detail.closedAt) : '' }}
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <el-divider content-position="left">处理留痕（动作流水，含重开/退回历史）</el-divider>
          <el-timeline v-if="(detail.actions ?? []).length">
            <el-timeline-item
              v-for="item in detail.actions ?? []"
              :key="item.id"
              :timestamp="formatDateTime(item.createdAt)"
              placement="top"
            >
              <div class="se__action-line">
                <el-tag size="small" type="info">{{ item.actionCode || '—' }}</el-tag>
                <span class="se__muted">
                  {{ item.fromStatus || '—' }} → {{ item.toStatus || '—' }}
                  ｜<template v-if="item.operatorName">{{ item.operatorName }}</template><GadRefLabel v-else kind="person" :value="item.operatorId" :company-id="companyKey" />
                </span>
              </div>
              <div v-if="item.actionNote" class="se__action-note">{{ item.actionNote }}</div>
              <div v-if="(item.attachmentRefs ?? []).length" class="se__muted">
                附件：{{ (item.attachmentRefs ?? []).join('、') }}
              </div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-else :image-size="60" description="暂无动作留痕" />

          <div class="se__detail-actions">
            <el-button
              v-for="code in rowActions(detail)"
              :key="code"
              size="small"
              :type="code === 'CLOSE' || code === 'CANCEL' || code === 'REVIEW_REJECT' ? 'danger' : 'primary'"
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

    <!-- 动作对话框（按 availableActions 动态出现，字段随动作码切换） -->
    <el-dialog v-model="actionVisible" :title="actionTitle" width="620px">
      <el-form label-width="110px">
        <el-form-item
          v-if="actionCode === 'ASSIGN'"
          label="目标处理人"
          required
        >
          <el-select v-model="actionForm.assignedTo" filterable placeholder="选择在职用户" style="width: 100%">
            <el-option v-for="user in userOptions" :key="user.userId" :label="userLabel(user)" :value="user.userId" />
          </el-select>
        </el-form-item>
        <template v-if="actionCode === 'RESOLVE'">
          <el-form-item label="结论类型" required>
            <el-select v-model="actionForm.resolutionType" placeholder="resolutionType" style="width: 100%">
              <el-option
                v-for="item in EXCEPTION_RESOLUTION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="结论内容" required>
            <el-input v-model="actionForm.resolution" type="textarea" :rows="3" maxlength="2000" show-word-limit />
          </el-form-item>
          <el-form-item label="修订期限">
            <el-date-picker v-model="actionForm.dueDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </template>
        <el-form-item
          v-if="actionCode === 'CLOSE' || actionCode === 'REVIEW_APPROVE'"
          label="关闭理由"
          required
        >
          <div class="se__muted se__hint">
            服务端执行关闭检查清单（§9 八项）；来源单据未达终态时，需在理由中显式写明放行依据。
          </div>
        </el-form-item>
        <el-form-item :label="NOTE_REQUIRED.has(actionCode) ? '说明' : '备注'" :required="NOTE_REQUIRED.has(actionCode)">
          <el-input
            v-model="actionForm.note"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            :placeholder="NOTE_REQUIRED.has(actionCode) ? '必填，将写入动作留痕' : '可选'"
          />
        </el-form-item>
        <el-form-item label="附件引用">
          <div class="se__attach">
            <el-tag
              v-for="refItem in actionForm.attachmentRefs"
              :key="refItem"
              closable
              size="small"
              @close="actionForm.attachmentRefs = actionForm.attachmentRefs.filter((v: string) => v !== refItem)"
            >
              {{ refItem }}
            </el-tag>
            <el-input
              v-model="actionForm.attachmentDraft"
              size="small"
              placeholder="文件中心引用串，回车添加"
              style="width: 220px"
              @keyup.enter="addAttachmentRef(actionForm)"
            />
            <el-button size="small" @click="addAttachmentRef(actionForm)">添加</el-button>
          </div>
        </el-form-item>
        <el-form-item label="当前版本">
          <span class="se__muted">{{ actionTarget?.version ?? '—' }}（提交时携带，冲突即刷新）</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="submitAction">确认执行</el-button>
      </template>
    </el-dialog>

    <!-- 新建 / 更正对话框（共用 :add 权限；更正不动状态、来源锚点只读） -->
    <el-drawer v-model="formVisible" :title="formMode === 'create' ? '新建异常工单' : '更正登记信息'" size="720px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="异常类型" prop="exceptionType">
              <el-select v-model="form.exceptionType" placeholder="EX-01~EX-08" style="width: 100%">
                <el-option v-for="item in typeOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="严重等级" prop="severity">
              <el-select v-model="form.severity" style="width: 100%">
                <el-option
                  v-for="item in EXCEPTION_SEVERITY_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="业务域">
              <el-input v-model="form.domainCode" maxlength="32" placeholder="缺省 GAD-02" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="处理期限">
              <el-date-picker v-model="form.dueDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="来源类型" prop="sourceType">
              <el-select
                v-model="form.sourceType"
                :disabled="formMode === 'edit'"
                placeholder="来源业务类型"
                style="width: 100%"
              >
                <el-option
                  v-for="item in EXCEPTION_SOURCE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源业务 ID" prop="sourceId">
              <el-input
                v-model="form.sourceId"
                :disabled="formMode === 'edit'"
                placeholder="服务端校验存在性与同域归属"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来源行 ID">
          <el-input v-model="form.sourceLineId" placeholder="可空（差异/行级异常时填写）" />
        </el-form-item>
        <el-form-item label="异常标题" prop="exceptionTitle">
          <el-input v-model="form.exceptionTitle" maxlength="200" show-word-limit />
        </el-form-item>
        <el-form-item label="异常明细">
          <el-input v-model="form.exceptionDetail" type="textarea" :rows="3" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item label="证据快照">
          <el-input v-model="form.evidenceSnapshot" type="textarea" :rows="2" placeholder="关键数据快照文本（EX-07/EX-08 关闭时必含证据引用）" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="初始负责人">
              <el-select
                v-model="form.assignedTo"
                clearable
                filterable
                placeholder="留空 = OPEN 待分派"
                style="width: 100%"
                @visible-change="(v: boolean) => v && loadUsers()"
              >
                <el-option v-for="user in userOptions" :key="user.userId" :label="userLabel(user)" :value="user.userId" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织">
              <GadRefInput v-model="form.orgId" kind="department" :company-id="companyKey" clearable placeholder="请选择组织" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="附件引用">
          <div class="se__attach">
            <el-tag
              v-for="refItem in form.attachmentRefs"
              :key="refItem"
              closable
              size="small"
              @close="form.attachmentRefs = form.attachmentRefs.filter((v: string) => v !== refItem)"
            >
              {{ refItem }}
            </el-tag>
            <el-input
              v-model="form.attachmentDraft"
              size="small"
              placeholder="文件中心引用串，回车添加"
              style="width: 220px"
              @keyup.enter="addAttachmentRef(form)"
            />
            <el-button size="small" @click="addAttachmentRef(form)">添加</el-button>
          </div>
        </el-form-item>
        <el-form-item v-if="formMode === 'create'" label="登记备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <div class="se__muted">
          {{
            formMode === 'create'
              ? '提示：携带负责人将直接落 ASSIGNED；同源（类型+来源单）存在未关闭异常时服务端拒绝重复开单。'
              : '提示：更正仅覆盖非空登记字段，不动状态；终态单不可更正。'
          }}
        </div>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          {{ formMode === 'create' ? '创建工单' : '保存更正' }}
        </el-button>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.supply-exception {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.se__alert {
  margin-bottom: 0;
}

.se__filters {
  margin-top: 0;
}

.se__dict-hint {
  margin: -4px 0 4px;
}

.se__toolbar {
  margin-bottom: 8px;
}

.se__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.se__badge {
  margin-left: 4px;
}

.se__pre {
  white-space: pre-wrap;
  word-break: break-all;
}

.se__hint {
  line-height: 1.5;
}

.se__attach {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.se__action-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.se__action-note {
  margin-top: 2px;
  white-space: pre-wrap;
}

.se__detail-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.se__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
