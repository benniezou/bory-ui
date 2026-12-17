<script setup name="GadMeetingRoomCategory" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  bindRoomCategory,
  changeRoomCategoryStatus,
  createRoomCategory,
  getRoomCategory,
  listRoomCategories,
  listRoomCategoryRels,
  listRoomCategoryTree,
  unbindRoomCategory,
  updateRoomCategory
} from '@/api/gad/meeting/room-category'
import { listMeetingRooms } from '@/api/gad/meeting/room'
import {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_SCOPE_TYPE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomScopeTypeLabel,
  roomScopeTypeTagType,
  type MeetingRoomCategoryRelVO,
  type MeetingRoomCategoryUpsertPayload,
  type MeetingRoomCategoryVO,
  type RoomConfigStatus,
  type RoomScopeType
} from '@/types/gad/meeting/room-category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议室分类页（菜单组件 gad/meeting/room-category/index）。
 *
 * - 分类档案：列表、分类树、详情、新增、编辑、启停（ACTIVE/DIABLED 互转）；
 * - 分类关联：会议室与分类的绑定列表、绑定、解绑（权限码 gad:meeting:room-category-rel:*）；
 * - 分类编码在同归属范围内唯一，层级不超过 5 级，GROUP 集团级不绑定公司。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:room-category:list',
  query: 'gad:meeting:room-category:query',
  add: 'gad:meeting:room-category:add',
  edit: 'gad:meeting:room-category:edit',
  status: 'gad:meeting:room-category:status',
  relList: 'gad:meeting:room-category-rel:list',
  relAdd: 'gad:meeting:room-category-rel:add',
  relRemove: 'gad:meeting:room-category-rel:remove'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

const activeTab = ref<'category' | 'rel'>('category')

// ---------------------------------------------------------------- 公共选项

interface FlatCategoryOption {
  id: string
  label: string
  depth: number
}

const roomOptions = ref<Array<{ id: string; label: string }>>([])
const treeNodes = ref<MeetingRoomCategoryVO[]>([])
const flatCategoryOptions = ref<FlatCategoryOption[]>([])
let treeRequestSeq = 0

function flattenTree(
  nodes: MeetingRoomCategoryVO[],
  depth: number,
  output: FlatCategoryOption[]
): void {
  for (const node of nodes) {
    output.push({
      id: node.id,
      label: `${node.categoryCode ?? ''} ${node.categoryName ?? ''}`.trim(),
      depth
    })
    if (node.children && node.children.length > 0) {
      flattenTree(node.children, depth + 1, output)
    }
  }
}

async function loadTreeData(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    treeNodes.value = []
    flatCategoryOptions.value = []
    return
  }
  if (!hasPermission(PERM.list)) return
  const seq = treeRequestSeq + 1
  treeRequestSeq = seq
  try {
    const tree = await listRoomCategoryTree(companyId)
    if (seq !== treeRequestSeq) return
    treeNodes.value = tree
    const flat: FlatCategoryOption[] = []
    flattenTree(tree, 0, flat)
    flatCategoryOptions.value = flat
  } catch (error) {
    if (seq !== treeRequestSeq) return
    treeNodes.value = []
    flatCategoryOptions.value = []
    ElMessage.error(errorMessage(error))
  }
}

async function loadRoomOptions(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    roomOptions.value = []
    return
  }
  try {
    const result = await listMeetingRooms({ companyId, pageNum: 1, pageSize: 200 })
    roomOptions.value = result.rows.map((item) => ({
      id: item.id,
      label: `${item.roomCode ?? ''} ${item.roomName ?? ''}`.trim()
    }))
  } catch {
    roomOptions.value = []
  }
}

function categoryOptionLabel(item: { id: string; label: string; depth: number }): string {
  return `${'　'.repeat(item.depth)}${item.label}`
}

// ---------------------------------------------------------------- 分类列表

const loading = ref(false)
const rows = ref<MeetingRoomCategoryVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  scopeType: '',
  status: '',
  parentId: '',
  keyword: ''
})

let listRequestSeq = 0

async function getCategoryList(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listRoomCategories({
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      scopeType: query.scopeType || undefined,
      status: query.status || undefined,
      parentId: query.parentId.trim() || undefined,
      keyword: query.keyword.trim() || undefined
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
  void getCategoryList()
}

function resetQuery(): void {
  query.scopeType = ''
  query.status = ''
  query.parentId = ''
  query.keyword = ''
  query.pageNum = 1
  void getCategoryList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getCategoryList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getCategoryList()
}

// ---------------------------------------------------------------- 分类树

const treeVisible = ref(false)

async function openTreeDialog(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    ElMessage.warning('当前用户没有查看会议室分类树的权限')
    return
  }
  treeVisible.value = true
  await loadTreeData()
}

// ---------------------------------------------------------------- 分类详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingRoomCategoryVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingRoomCategoryVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看会议室分类详情的权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  detail.value = null
  detailVisible.value = true
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getRoomCategory(row.id, companyId)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

// ---------------------------------------------------------------- 分类表单

interface CategoryFormModel {
  scopeType: RoomScopeType
  categoryCode: string
  categoryName: string
  parentId: string
  description: string
  sortOrder: number
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const currentId = ref('')
const currentCompanyId = ref<string | null>(null)

const form = reactive<CategoryFormModel>({
  scopeType: 'COMPANY',
  categoryCode: '',
  categoryName: '',
  parentId: '',
  description: '',
  sortOrder: 0
})

const formTitle = computed(() => (formMode.value === 'edit' ? '编辑会议室分类' : '新增会议室分类'))

const formRules: FormRules = {
  categoryCode: [
    { required: true, message: '请输入分类编码', trigger: 'blur' },
    { max: 64, message: '分类编码不能超过 64 个字符', trigger: 'blur' }
  ],
  categoryName: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 128, message: '分类名称不能超过 128 个字符', trigger: 'blur' }
  ],
  description: [{ max: 500, message: '分类说明不能超过 500 个字符', trigger: 'blur' }]
}

const parentOptions = computed(() =>
  flatCategoryOptions.value.filter((item: FlatCategoryOption) => item.id !== currentId.value)
)

function resetForm(): void {
  Object.assign(form, {
    scopeType: 'COMPANY' as RoomScopeType,
    categoryCode: '',
    categoryName: '',
    parentId: '',
    description: '',
    sortOrder: 0
  })
  currentCompanyId.value = companyKey.value || null
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增会议室分类权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增会议室分类')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  await nextTick(() => formRef.value?.clearValidate())
  if (flatCategoryOptions.value.length === 0) {
    await loadTreeData()
  }
}

async function openEdit(row: MeetingRoomCategoryVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑会议室分类权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  formLoading.value = true
  try {
    if (flatCategoryOptions.value.length === 0) {
      await loadTreeData()
    }
    const detailData = await getRoomCategory(row.id, companyId)
    Object.assign(form, {
      scopeType: (detailData.scopeType === 'GROUP' ? 'GROUP' : 'COMPANY') as RoomScopeType,
      categoryCode: detailData.categoryCode ?? '',
      categoryName: detailData.categoryName ?? '',
      parentId: detailData.parentId ?? '',
      description: detailData.description ?? '',
      sortOrder: detailData.sortOrder ?? 0
    })
    currentCompanyId.value = detailData.companyId ?? null
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    void nextTick(() => formRef.value?.clearValidate())
  }
}

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (form.parentId !== '' && form.parentId === currentId.value) {
    ElMessage.warning('父分类不能选择当前分类自身')
    return
  }
  if (form.sortOrder === undefined || form.sortOrder === null || !Number.isInteger(form.sortOrder)) {
    ElMessage.warning('排序号必须为整数')
    return
  }
  const companyId = companyKey.value
  if (form.scopeType === 'COMPANY' && companyId === '') {
    ElMessage.warning('缺少公司上下文，公司级分类必须指定公司ID')
    return
  }
  formSubmitting.value = true
  try {
    const payload: MeetingRoomCategoryUpsertPayload = {
      scopeType: form.scopeType,
      companyId: form.scopeType === 'COMPANY' ? companyId : null,
      categoryCode: form.categoryCode.trim(),
      categoryName: form.categoryName.trim(),
      parentId: form.parentId.trim() || null,
      description: form.description.trim() || null,
      sortOrder: form.sortOrder
    }
    if (formMode.value === 'edit') {
      if (currentId.value === '') throw new Error('缺少分类ID')
      await updateRoomCategory(currentId.value, payload)
      ElMessage.success('会议室分类已更新')
    } else {
      await createRoomCategory(payload)
      ElMessage.success('会议室分类已创建')
    }
    formVisible.value = false
    void getCategoryList()
    void loadTreeData()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 分类启停

interface CategoryStatusFormModel {
  targetStatus: RoomConfigStatus | ''
  reason: string
}

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusTarget = ref<MeetingRoomCategoryVO | null>(null)
const statusFormRef = ref<FormInstance>()
const statusForm = reactive<CategoryStatusFormModel>({
  targetStatus: '',
  reason: ''
})

const statusRules: FormRules = {
  targetStatus: [{ required: true, message: '请选择目标状态', trigger: 'change' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

const statusOptions = computed(() =>
  ROOM_CONFIG_STATUS_OPTIONS.filter((item) => item.value !== (statusTarget.value?.status ?? ''))
)

function openStatusDialog(row: MeetingRoomCategoryVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更会议室分类状态的权限')
    return
  }
  statusTarget.value = row
  statusForm.targetStatus = ''
  statusForm.reason = ''
  statusVisible.value = true
  void nextTick(() => statusFormRef.value?.clearValidate())
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const target = statusTarget.value
  if (!target) return
  const instance = statusFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (statusForm.targetStatus === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  statusSubmitting.value = true
  try {
    await changeRoomCategoryStatus(target.id, {
      companyId,
      targetStatus: statusForm.targetStatus,
      reason: statusForm.reason.trim() || null
    })
    ElMessage.success('会议室分类状态已更新')
    statusVisible.value = false
    void getCategoryList()
    void loadTreeData()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 分类关联

const relLoading = ref(false)
const relRows = ref<MeetingRoomCategoryRelVO[]>([])
const relTotal = ref(0)
const relLoaded = ref(false)

const relQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  roomId: '',
  categoryId: ''
})

let relListRequestSeq = 0

async function getRelList(): Promise<void> {
  const companyId = companyKey.value
  if (companyId === '') {
    relRows.value = []
    relTotal.value = 0
    return
  }
  if (!hasPermission(PERM.relList)) {
    relRows.value = []
    relTotal.value = 0
    return
  }
  const seq = relListRequestSeq + 1
  relListRequestSeq = seq
  relLoading.value = true
  try {
    const result = await listRoomCategoryRels({
      companyId,
      pageNum: relQuery.pageNum,
      pageSize: relQuery.pageSize,
      roomId: relQuery.roomId.trim() || undefined,
      categoryId: relQuery.categoryId.trim() || undefined
    })
    if (seq !== relListRequestSeq) return
    relRows.value = result.rows
    relTotal.value = result.total
    relLoaded.value = true
  } catch (error) {
    if (seq !== relListRequestSeq) return
    relRows.value = []
    relTotal.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === relListRequestSeq) relLoading.value = false
  }
}

function handleRelQuery(): void {
  relQuery.pageNum = 1
  void getRelList()
}

function resetRelQuery(): void {
  relQuery.roomId = ''
  relQuery.categoryId = ''
  relQuery.pageNum = 1
  void getRelList()
}

function handleRelPageChange(page: number): void {
  relQuery.pageNum = page
  void getRelList()
}

function handleRelSizeChange(size: number): void {
  relQuery.pageSize = size
  relQuery.pageNum = 1
  void getRelList()
}

const relBindVisible = ref(false)
const relBindSubmitting = ref(false)
const relBindFormRef = ref<FormInstance>()
const relBindForm = reactive({
  roomId: '',
  categoryId: ''
})

const relBindRules: FormRules = {
  roomId: [{ required: true, message: '请选择或输入会议室ID', trigger: 'change' }],
  categoryId: [{ required: true, message: '请选择分类', trigger: 'change' }]
}

async function openRelBind(): Promise<void> {
  if (!hasPermission(PERM.relAdd)) {
    ElMessage.warning('当前用户没有绑定会议室分类的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  relBindForm.roomId = relQuery.roomId.trim()
  relBindForm.categoryId = ''
  relBindVisible.value = true
  await nextTick(() => relBindFormRef.value?.clearValidate())
  if (flatCategoryOptions.value.length === 0) {
    await loadTreeData()
  }
}

async function submitRelBind(): Promise<void> {
  if (relBindSubmitting.value) return
  const instance = relBindFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const companyId = companyKey.value
  const roomId = relBindForm.roomId.trim()
  const categoryId = relBindForm.categoryId.trim()
  if (!/^\d+$/.test(roomId)) {
    ElMessage.warning('会议室ID必须为数字')
    return
  }
  if (!/^\d+$/.test(categoryId)) {
    ElMessage.warning('请选择有效的分类')
    return
  }
  relBindSubmitting.value = true
  try {
    await bindRoomCategory({ companyId, roomId, categoryId })
    ElMessage.success('会议室分类已绑定')
    relBindVisible.value = false
    void getRelList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    relBindSubmitting.value = false
  }
}

async function handleUnbind(row: MeetingRoomCategoryRelVO): Promise<void> {
  if (!hasPermission(PERM.relRemove)) {
    ElMessage.warning('当前用户没有解绑会议室分类的权限')
    return
  }
  const companyId = companyKey.value
  if (companyId === '') return
  if (!row.roomId || !row.categoryId) {
    ElMessage.warning('关联记录缺少会议室或分类ID')
    return
  }
  try {
    await ElMessageBox.confirm('确认解绑该会议室与分类的关联吗？', '解绑确认', {
      type: 'warning',
      confirmButtonText: '确认解绑',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await unbindRoomCategory({ companyId, roomId: row.roomId, categoryId: row.categoryId })
    ElMessage.success('会议室分类已解绑')
    void getRelList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

watch(activeTab, (value: 'category' | 'rel') => {
  if (value === 'rel' && !relLoaded.value && companyKey.value !== '') {
    void getRelList()
  }
})

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  query.scopeType = ''
  query.status = ''
  query.parentId = ''
  query.keyword = ''

  treeRequestSeq += 1
  treeNodes.value = []
  flatCategoryOptions.value = []
  roomOptions.value = []

  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null

  formVisible.value = false
  statusVisible.value = false
  treeVisible.value = false

  relListRequestSeq += 1
  relLoading.value = false
  relRows.value = []
  relTotal.value = 0
  relLoaded.value = false
  relQuery.pageNum = 1
  relQuery.roomId = ''
  relQuery.categoryId = ''
  relBindVisible.value = false

  void getCategoryList()
  void loadTreeData()
  void loadRoomOptions()
  if (activeTab.value === 'rel') {
    void getRelList()
  }
})

onMounted(() => {
  void getCategoryList()
  void loadTreeData()
  void loadRoomOptions()
})
</script>

<template>
  <div class="meeting-cat-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="meeting-cat-page__alert"
      title="当前未解析到公司上下文，无法加载或维护会议室分类与分类关联。"
    />

    <el-tabs v-model="activeTab" class="meeting-cat-page__tabs">
      <el-tab-pane label="分类档案" name="category">
        <el-card shadow="never" class="meeting-cat-page__filter">
          <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
            <el-form-item label="归属范围">
              <el-select v-model="query.scopeType" clearable placeholder="全部" style="width: 130px">
                <el-option
                  v-for="item in ROOM_SCOPE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
                <el-option
                  v-for="item in ROOM_CONFIG_STATUS_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="父分类ID">
              <el-input
                v-model="query.parentId"
                clearable
                maxlength="19"
                placeholder="数字ID"
                style="width: 140px"
                @keyup.enter="handleQuery"
              />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="query.keyword"
                clearable
                maxlength="128"
                placeholder="编码/名称"
                style="width: 170px"
                @keyup.enter="handleQuery"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
              <el-button @click="resetQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="meeting-cat-page__toolbar">
              <span class="meeting-cat-page__title">会议室分类</span>
              <div class="meeting-cat-page__toolbar-actions">
                <el-button v-if="hasPermission(PERM.list)" @click="openTreeDialog">查看分类树</el-button>
                <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
                  新增分类
                </el-button>
              </div>
            </div>
          </template>

          <el-table
            v-loading="loading"
            :data="rows"
            border
            stripe
            row-key="id"
            empty-text="暂无会议室分类"
          >
            <el-table-column label="分类编码" prop="categoryCode" min-width="140" show-overflow-tooltip />
            <el-table-column label="分类名称" prop="categoryName" min-width="170" show-overflow-tooltip />
            <el-table-column label="归属范围" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="roomScopeTypeTagType(row.scopeType)" size="small">
                  {{ roomScopeTypeLabel(row.scopeType) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="公司ID" width="110" show-overflow-tooltip>
              <template #default="{ row }">{{ row.companyId || '—（集团级）' }}</template>
            </el-table-column>
            <el-table-column label="层级" width="70" align="center">
              <template #default="{ row }">{{ row.categoryLevel ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="父分类ID" prop="parentId" width="100" show-overflow-tooltip />
            <el-table-column label="状态" width="85" align="center">
              <template #default="{ row }">
                <el-tag :type="roomConfigStatusTagType(row.status)" size="small">
                  {{ roomConfigStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="排序" width="70" align="center">
              <template #default="{ row }">{{ row.sortOrder ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="更新时间" width="165">
              <template #default="{ row }">{{ formatDateTime(row.updatedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="190" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.query)"
                  link
                  type="primary"
                  size="small"
                  @click="openDetail(row)"
                >
                  查看
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.edit)"
                  link
                  type="primary"
                  size="small"
                  @click="openEdit(row)"
                >
                  编辑
                </el-button>
                <el-button
                  v-if="hasPermission(PERM.status)"
                  link
                  type="warning"
                  size="small"
                  @click="openStatusDialog(row)"
                >
                  启停
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="meeting-cat-page__pagination">
            <el-pagination
              :current-page="query.pageNum"
              :page-size="query.pageSize"
              :total="total"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleSizeChange"
              @current-change="handlePageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="会议室分类关联" name="rel">
        <el-card shadow="never" class="meeting-cat-page__filter">
          <el-form :inline="true" :model="relQuery" @submit.prevent="handleRelQuery">
            <el-form-item label="会议室">
              <el-select
                v-model="relQuery.roomId"
                clearable
                filterable
                allow-create
                default-first-option
                placeholder="选择或输入会议室ID"
                style="width: 210px"
              >
                <el-option
                  v-for="item in roomOptions"
                  :key="item.id"
                  :label="item.label || item.id"
                  :value="item.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="分类">
              <el-select
                v-model="relQuery.categoryId"
                clearable
                filterable
                placeholder="全部分类"
                style="width: 220px"
              >
                <el-option
                  v-for="item in flatCategoryOptions"
                  :key="item.id"
                  :label="categoryOptionLabel(item)"
                  :value="item.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="relLoading" @click="handleRelQuery">查询</el-button>
              <el-button @click="resetRelQuery">重置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <template #header>
            <div class="meeting-cat-page__toolbar">
              <span class="meeting-cat-page__title">会议室分类关联</span>
              <div class="meeting-cat-page__toolbar-actions">
                <el-button v-if="hasPermission(PERM.relAdd)" type="primary" @click="openRelBind">
                  绑定分类
                </el-button>
              </div>
            </div>
          </template>

          <el-table
            v-loading="relLoading"
            :data="relRows"
            border
            stripe
            row-key="id"
            empty-text="暂无分类关联"
          >
            <el-table-column label="关联ID" prop="id" min-width="150" show-overflow-tooltip />
            <el-table-column label="会议室ID" prop="roomId" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ row.roomId || '—' }}</template>
            </el-table-column>
            <el-table-column label="分类" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.categoryId || '—' }}
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="165">
              <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="110" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="hasPermission(PERM.relRemove)"
                  link
                  type="danger"
                  size="small"
                  @click="handleUnbind(row)"
                >
                  解绑
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="meeting-cat-page__pagination">
            <el-pagination
              :current-page="relQuery.pageNum"
              :page-size="relQuery.pageSize"
              :total="relTotal"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handleRelSizeChange"
              @current-change="handleRelPageChange"
            />
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <el-drawer
      :model-value="detailVisible"
      title="会议室分类详情"
      size="640px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-cat-page__detail">
        <template v-if="detail">
          <div class="meeting-cat-page__detail-head">
            <h3 class="meeting-cat-page__detail-name">{{ detail.categoryName || '—' }}</h3>
            <el-tag :type="roomScopeTypeTagType(detail.scopeType)" size="small">
              {{ roomScopeTypeLabel(detail.scopeType) }}
            </el-tag>
            <el-tag :type="roomConfigStatusTagType(detail.status)" size="small">
              {{ roomConfigStatusLabel(detail.status) }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="分类ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="分类编码">{{ detail.categoryCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="分类名称">{{ detail.categoryName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="归属范围">{{ roomScopeTypeLabel(detail.scopeType) }}</el-descriptions-item>
            <el-descriptions-item label="公司ID">{{ detail.companyId || '—（集团级）' }}</el-descriptions-item>
            <el-descriptions-item label="父分类ID">{{ detail.parentId || '—（根分类）' }}</el-descriptions-item>
            <el-descriptions-item label="分类层级">{{ detail.categoryLevel ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="排序号">{{ detail.sortOrder ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="状态">{{ roomConfigStatusLabel(detail.status) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间" :span="2">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="分类说明" :span="2">
              {{ detail.description || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>
        <el-empty v-else-if="!detailLoading" :image-size="72" description="会议室分类不存在" />
      </div>
      <template #footer>
        <div class="meeting-cat-page__drawer-footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer
      v-model="formVisible"
      :title="formTitle"
      size="660px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading" class="meeting-cat-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-cat-page__form-alert"
          title="分类编码在同归属范围内唯一；父分类必须同公司或为集团级分类；分类层级最多 5 级；存在子分类时不允许调整上级分类；归属范围创建后不可修改。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
          <el-form-item label="归属范围" required>
            <el-select
              v-model="form.scopeType"
              :disabled="formMode === 'edit'"
              style="width: 220px"
            >
              <el-option
                v-for="item in ROOM_SCOPE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <p class="meeting-cat-page__hint">GROUP 集团级不绑定公司；COMPANY 公司级绑定当前公司。</p>
          </el-form-item>
          <el-form-item label="公司ID">
            <el-input
              :model-value="form.scopeType === 'GROUP' ? '（集团级分类不绑定公司）' : (currentCompanyId || companyKey || '—')"
              disabled
            />
          </el-form-item>
          <el-form-item label="分类编码" prop="categoryCode">
            <el-input v-model="form.categoryCode" maxlength="64" placeholder="请输入分类编码" />
          </el-form-item>
          <el-form-item label="分类名称" prop="categoryName">
            <el-input v-model="form.categoryName" maxlength="128" placeholder="请输入分类名称" />
          </el-form-item>
          <el-form-item label="父分类">
            <el-select
              v-model="form.parentId"
              clearable
              filterable
              placeholder="不选则为根分类"
              style="width: 100%"
            >
              <el-option
                v-for="item in parentOptions"
                :key="item.id"
                :label="categoryOptionLabel(item)"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="排序号">
            <el-input-number
              v-model="form.sortOrder"
              :min="0"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 180px"
            />
          </el-form-item>
          <el-form-item label="分类说明" prop="description">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-cat-page__drawer-footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增分类' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog v-model="treeVisible" title="会议室分类树" width="680px" append-to-body>
      <el-tree
        :data="treeNodes"
        node-key="id"
        :props="{ label: 'categoryName', children: 'children' }"
        default-expand-all
        empty-text="暂无会议室分类"
      >
        <template #default="{ data }">
          <span class="meeting-cat-page__tree-node">
            <span>{{ data.categoryCode }} {{ data.categoryName }}</span>
            <el-tag :type="roomScopeTypeTagType(data.scopeType)" size="small">
              {{ roomScopeTypeLabel(data.scopeType) }}
            </el-tag>
            <el-tag :type="roomConfigStatusTagType(data.status)" size="small">
              {{ roomConfigStatusLabel(data.status) }}
            </el-tag>
            <span class="meeting-cat-page__tree-level">L{{ data.categoryLevel ?? 1 }}</span>
          </span>
        </template>
      </el-tree>
      <template #footer>
        <div class="meeting-cat-page__drawer-footer">
          <el-button @click="treeVisible = false">关 闭</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="statusVisible"
      title="会议室分类启停"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <template v-if="statusTarget">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-cat-page__form-alert"
          :title="`当前分类：${statusTarget.categoryCode || ''} ${statusTarget.categoryName || ''}，当前状态：${roomConfigStatusLabel(statusTarget.status)}`"
        />
        <el-form ref="statusFormRef" :model="statusForm" :rules="statusRules" label-width="100px">
          <el-form-item label="目标状态" prop="targetStatus">
            <el-select v-model="statusForm.targetStatus" placeholder="请选择" style="width: 220px">
              <el-option
                v-for="item in statusOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="变更原因" prop="reason">
            <el-input
              v-model="statusForm.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <div class="meeting-cat-page__drawer-footer">
          <el-button @click="statusVisible = false">取 消</el-button>
          <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="relBindVisible"
      title="绑定会议室分类"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="relBindFormRef" :model="relBindForm" :rules="relBindRules" label-width="100px">
        <el-form-item label="会议室" prop="roomId">
          <el-select
            v-model="relBindForm.roomId"
            filterable
            allow-create
            default-first-option
            placeholder="选择或输入会议室ID"
            style="width: 100%"
          >
            <el-option
              v-for="item in roomOptions"
              :key="item.id"
              :label="item.label || item.id"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="分类" prop="categoryId">
          <el-select v-model="relBindForm.categoryId" filterable placeholder="请选择分类" style="width: 100%">
            <el-option
              v-for="item in flatCategoryOptions"
              :key="item.id"
              :label="categoryOptionLabel(item)"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-cat-page__drawer-footer">
          <el-button @click="relBindVisible = false">取 消</el-button>
          <el-button type="primary" :loading="relBindSubmitting" @click="submitRelBind">确认绑定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-cat-page__alert {
  margin-bottom: 12px;
}

.meeting-cat-page__tabs :deep(.el-tabs__content) {
  overflow: visible;
}

.meeting-cat-page__filter {
  margin-bottom: 12px;
}

.meeting-cat-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.meeting-cat-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-cat-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-cat-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.meeting-cat-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-cat-page__detail {
  min-height: 160px;
}

.meeting-cat-page__detail-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.meeting-cat-page__detail-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.meeting-cat-page__form-alert {
  margin-bottom: 12px;
}

.meeting-cat-page__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.meeting-cat-page__drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-cat-page__tree-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.meeting-cat-page__tree-level {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
