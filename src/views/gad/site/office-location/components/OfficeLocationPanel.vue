<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  activateOfficeLocation,
  closeOfficeLocation,
  getOfficeLocation,
  getOfficeLocationPurposeOptions,
  listOfficeLocations,
  suspendOfficeLocation
} from '@/api/gad/site/office-location'
import { mapOfficeLocationErrorBlockers } from '@/api/gad/site/office-location.mappers'
import { useBusinessActions } from '@/composables/gad/common/useBusinessActions'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import type {
  OfficeLocationActionCode,
  OfficeLocationActionResult,
  OfficeLocationBlocker,
  OfficeLocationDetail,
  OfficeLocationListItem,
  OfficeLocationOption,
  OfficeLocationStatus
} from '@/types/gad/site/office-location'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import {
  OFFICE_LOCATION_ACTION_PERMISSIONS,
  canRunOfficeLocationAction,
  requireOfficeLocationVersion
} from '../office-location-page'
import {
  formatOfficeLocationDateTime,
  officeLocationStatusLabel,
  officeLocationStatusTagType
} from '../office-location-view'
import OfficeLocationBlockers from './OfficeLocationBlockers.vue'
import OfficeLocationDetailDrawer from './OfficeLocationDetail.vue'
import OfficeLocationForm from './OfficeLocationForm.vue'

/**
 * 地点档案页右侧「办公场所」联动面板。
 *
 * - 固定按左侧选中地点 locationId 过滤当前公司的办公场所档案；
 * - 复用办公场所完整能力：列表、新增（地点预填并锁定）、编辑、详情、
 *   启用/暂停/关闭、操作与状态历史、阻止事项弹窗；
 * - 可用动作只信后端 availableActions；暂停/关闭前先取详情 version。
 */
const props = defineProps<{
  locationId: string
  locationName?: string
  locationCode?: string
}>()

const { companyId: companyKey } = useGadCompany()

const PERM = {
  list: 'gad:base:place:list',
  query: 'gad:base:place:query',
  add: 'gad:base:place:add',
  edit: 'gad:base:place:edit',
  disable: 'gad:base:place:disable',
  close: 'gad:base:place:close'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

const canList = computed(() => hasPermission(PERM.list))

const loading = ref(false)
const rows = ref<OfficeLocationListItem[]>([])
const total = ref(0)
const purposes = ref<OfficeLocationOption[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as OfficeLocationStatus | ''
})

const statusOptions: Array<{ value: OfficeLocationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'CLOSED', label: '关闭' }
]

const locationLabel = computed(() => {
  const code = (props.locationCode ?? '').trim()
  const name = (props.locationName ?? '').trim()
  if (code !== '' && name !== '') return `${code} - ${name}`
  return name || code || props.locationId
})

const businessActions = useBusinessActions({
  hasPermission: (permission) => checkPermi([permission]),
  permissionByAction: OFFICE_LOCATION_ACTION_PERMISSIONS
})

function hasActionEntry(row: OfficeLocationListItem, action: OfficeLocationActionCode): boolean {
  return row.availableActions.some((item) => item.code === action)
}

function hasActionPermission(action: OfficeLocationActionCode): boolean {
  const permission = OFFICE_LOCATION_ACTION_PERMISSIONS[action]
  return permission !== undefined && checkPermi([permission])
}

function canRowAction(row: OfficeLocationListItem, action: OfficeLocationActionCode): boolean {
  return canRunOfficeLocationAction({
    action,
    permission: OFFICE_LOCATION_ACTION_PERMISSIONS[action] ?? '',
    hasPermission: hasActionPermission(action),
    availableActions: row.availableActions,
    loading: businessActions.isLoading(action),
    status: row.status
  })
}

function actionDisabledReason(
  row: OfficeLocationListItem,
  action: OfficeLocationActionCode
): string {
  if (!hasActionPermission(action)) return '当前用户没有该操作权限'
  if (businessActions.isLoading(action)) return '该操作正在执行，请勿重复提交'
  if (row.status === 'CLOSED') return '档案已关闭，关闭后不可恢复'
  const entry = row.availableActions.find((item) => item.code === action)
  if (!entry) return '后端未下发该动作'
  if (!entry.enabled) return entry.disabledReason || '后端未启用该动作'
  return ''
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (props.locationId === '' || companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listOfficeLocations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      locationId: props.locationId,
      keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
      status: query.status || undefined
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

async function loadPurposes(): Promise<void> {
  if (!hasPermission(PERM.list)) return
  try {
    purposes.value = await getOfficeLocationPurposeOptions()
  } catch (error) {
    purposes.value = []
    ElMessage.error(`场所用途加载失败：${errorMessage(error)}`)
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.status = ''
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formRecord = ref<OfficeLocationDetail | null>(null)
let formRequestSeq = 0

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增办公场所权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增办公场所')
    return
  }
  formRecord.value = null
  formVisible.value = true
}

async function openEdit(row: OfficeLocationListItem | OfficeLocationDetail): Promise<void> {
  if (!canRowAction(row, 'EDIT')) {
    ElMessage.warning(actionDisabledReason(row, 'EDIT'))
    return
  }
  const seq = ++formRequestSeq
  try {
    const record = await getOfficeLocation(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    formRecord.value = record
    formVisible.value = true
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
  }
}

function onSaved(): void {
  formVisible.value = false
  void getList()
  if (detailVisible.value && detail.value) {
    void refreshDetail()
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<OfficeLocationDetail | null>(null)
let detailRequestSeq = 0

async function openDetail(row: OfficeLocationListItem): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看办公场所详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const result = await getOfficeLocation(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function refreshDetail(): Promise<void> {
  if (!detail.value) return
  const seq = ++detailRequestSeq
  try {
    const result = await getOfficeLocation(detail.value.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    detail.value = null
    ElMessage.error(errorMessage(error))
  }
}

function onDetailEdit(row: OfficeLocationDetail): void {
  void openEdit(row)
}

// ---------------------------------------------------------------- 状态动作

const actionDialog = reactive<{
  visible: boolean
  type: 'SUSPEND' | 'CLOSE'
  row: OfficeLocationListItem | null
  reason: string
  submitting: boolean
}>({
  visible: false,
  type: 'SUSPEND',
  row: null,
  reason: '',
  submitting: false
})

const blockerVisible = ref(false)
const blockers = ref<OfficeLocationBlocker[]>([])
const blockerMessage = ref('')

const actionTitle = computed(() =>
  actionDialog.type === 'SUSPEND' ? '暂停办公场所' : '关闭办公场所'
)

const actionDescription = computed(() => {
  const row = actionDialog.row
  if (!row) return ''
  if (actionDialog.type === 'SUSPEND') {
    return `暂停「${row.officeLocationName}」后不再参与新的场所分配，可重新启用；提交时后端会检查未来预约与未完成业务。`
  }
  return `关闭「${row.officeLocationName}」后不可恢复，历史引用保留；提交时后端会检查未完成业务。`
})

async function resolveActionDetail(
  row: OfficeLocationListItem
): Promise<OfficeLocationDetail | null> {
  try {
    const detailRow = await getOfficeLocation(row.id, companyKey.value)
    requireOfficeLocationVersion(detailRow.version)
    return detailRow
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return null
  }
}

function beginAction(detailRow: OfficeLocationDetail, action: OfficeLocationActionCode): boolean {
  businessActions.setAvailableActions(detailRow.availableActions)
  if (!businessActions.startAction(action)) {
    ElMessage.warning(actionDisabledReason(detailRow, action))
    return false
  }
  return true
}

function handleActionError(error: unknown): void {
  const normalized = normalizeError(error)
  const blockerRows = mapOfficeLocationErrorBlockers(normalized.blockers)
  if (blockerRows.length > 0) {
    blockers.value = blockerRows
    blockerMessage.value = normalized.message
    blockerVisible.value = true
    return
  }
  ElMessage.error(errorMessage(error))
}

function handleActionResult(result: OfficeLocationActionResult, successMessage: string): boolean {
  if (!result.success) {
    if (result.blockers.length > 0) {
      blockers.value = result.blockers
      blockerMessage.value = result.message || '存在阻止事项，未执行操作'
      blockerVisible.value = true
    } else {
      ElMessage.error(result.message || '操作失败')
    }
    return false
  }
  ElMessage.success(successMessage)
  return true
}

async function handleActivate(row: OfficeLocationListItem): Promise<void> {
  if (!canRowAction(row, 'ACTIVATE')) {
    ElMessage.warning(actionDisabledReason(row, 'ACTIVATE'))
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认启用「${row.officeLocationName}」？启用后即参与场所分配。`,
      '启用确认',
      { type: 'warning', confirmButtonText: '确认启用' }
    )
  } catch {
    return
  }

  const detailRow = await resolveActionDetail(row)
  if (!detailRow) return
  if (!beginAction(detailRow, 'ACTIVATE')) return

  try {
    const version = requireOfficeLocationVersion(detailRow.version)
    const result = await activateOfficeLocation(detailRow.id, companyKey.value, {
      version
    })
    if (handleActionResult(result, result.message || '已启用')) {
      await getList()
      if (detailVisible.value) await refreshDetail()
    }
  } catch (error) {
    handleActionError(error)
  } finally {
    businessActions.finishAction('ACTIVATE')
  }
}

function openAction(row: OfficeLocationListItem, type: 'SUSPEND' | 'CLOSE'): void {
  const action: OfficeLocationActionCode = type === 'SUSPEND' ? 'SUSPEND' : 'CLOSE'
  if (!canRowAction(row, action)) {
    ElMessage.warning(actionDisabledReason(row, action))
    return
  }
  actionDialog.type = type
  actionDialog.row = row
  actionDialog.reason = ''
  actionDialog.visible = true
}

async function confirmAction(): Promise<void> {
  const row = actionDialog.row
  const reason = actionDialog.reason.trim()
  if (!row) return
  if (reason === '') {
    ElMessage.warning('请填写原因，原因会写入操作历史')
    return
  }

  const action: OfficeLocationActionCode = actionDialog.type === 'SUSPEND' ? 'SUSPEND' : 'CLOSE'
  const detailRow = await resolveActionDetail(row)
  if (!detailRow) return
  if (!beginAction(detailRow, action)) return

  actionDialog.submitting = true
  try {
    const version = requireOfficeLocationVersion(detailRow.version)
    const payload = { version, reason }
    const result =
      actionDialog.type === 'SUSPEND'
        ? await suspendOfficeLocation(detailRow.id, companyKey.value, payload)
        : await closeOfficeLocation(detailRow.id, companyKey.value, payload)

    if (handleActionResult(result, result.message || '操作成功')) {
      actionDialog.visible = false
      await getList()
      if (detailVisible.value) await refreshDetail()
    }
  } catch (error) {
    handleActionError(error)
  } finally {
    actionDialog.submitting = false
    businessActions.finishAction(action)
  }
}

function resetTransientState(): void {
  formVisible.value = false
  formRecord.value = null
  formRequestSeq += 1
  detailVisible.value = false
  detail.value = null
  detailLoading.value = false
  detailRequestSeq += 1
  actionDialog.visible = false
  actionDialog.row = null
  actionDialog.reason = ''
  actionDialog.submitting = false
  blockerVisible.value = false
  blockers.value = []
  blockerMessage.value = ''
}

watch(
  () => `${props.locationId}|${companyKey.value}`,
  () => {
    query.pageNum = 1
    query.keyword = ''
    query.status = ''
    rows.value = []
    total.value = 0
    resetTransientState()
    listRequestSeq += 1
    loading.value = false
    void getList()
  },
  { immediate: true }
)

onMounted(() => {
  void loadPurposes()
})
</script>

<template>
  <div class="place-panel">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="place-panel__alert"
      title="缺少公司上下文：办公场所按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-alert
      v-else-if="!hasPermission(PERM.list)"
      type="warning"
      :closable="false"
      show-icon
      class="place-panel__alert"
      title="当前账号缺少办公场所查看权限（gad:base:place:list），无法展示该地点关联的办公场所档案。"
    />

    <template v-else>
      <div class="place-panel__header">
        <div class="place-panel__title">
          <span>办公场所档案</span>
          <el-tag size="small" type="info" effect="plain">{{ locationLabel }}</el-tag>
        </div>
        <div class="place-panel__actions">
          <el-button
            v-hasPermi="['gad:base:place:add']"
            type="primary"
            plain
            icon="Plus"
            @click="openCreate"
          >
            新增办公场所
          </el-button>
          <el-button icon="Refresh" @click="getList">刷新</el-button>
        </div>
      </div>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="place-panel__alert"
        title="仅展示当前选中地点关联的办公场所；新建为草稿，暂停 / 关闭由后端检查未来预约与未完成业务。"
      />

      <el-form :inline="true" :model="query" class="place-panel__filter" @submit.prevent="handleQuery">
        <el-form-item label="关键词">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="场所编号 / 名称"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in statusOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border row-key="id" empty-text="该地点暂无办公场所档案">
        <el-table-column prop="officeLocationNo" label="场所编号" width="150" show-overflow-tooltip />
        <el-table-column prop="officeLocationName" label="场所名称" min-width="160" show-overflow-tooltip />
        <el-table-column label="场所用途" width="105" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.purposeName || row.purposeCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="责任人" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.responsibleEmployeeName || (row.responsibleEmployeeId ? `员工 ${row.responsibleEmployeeId}` : '—') }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="82" align="center">
          <template #default="{ row }">
            <el-tag :type="officeLocationStatusTagType(row.status)" size="small">
              {{ officeLocationStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最近修改" width="165">
          <template #default="{ row }">
            {{ formatOfficeLocationDateTime(row.updatedAt || row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button
              v-hasPermi="['gad:base:place:query']"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              详情
            </el-button>
            <el-button
              v-if="hasActionEntry(row, 'EDIT')"
              v-hasPermi="['gad:base:place:edit']"
              link
              type="primary"
              size="small"
              :disabled="!canRowAction(row, 'EDIT')"
              @click="openEdit(row)"
            >
              修改
            </el-button>
            <el-button
              v-if="hasActionEntry(row, 'ACTIVATE')"
              v-hasPermi="['gad:base:place:edit']"
              link
              type="success"
              size="small"
              :disabled="!canRowAction(row, 'ACTIVATE')"
              :loading="businessActions.isLoading('ACTIVATE')"
              @click="handleActivate(row)"
            >
              启用
            </el-button>
            <el-button
              v-if="hasActionEntry(row, 'SUSPEND')"
              v-hasPermi="['gad:base:place:disable']"
              link
              type="warning"
              size="small"
              :disabled="!canRowAction(row, 'SUSPEND')"
              :loading="businessActions.isLoading('SUSPEND')"
              @click="openAction(row, 'SUSPEND')"
            >
              暂停
            </el-button>
            <el-button
              v-if="hasActionEntry(row, 'CLOSE')"
              v-hasPermi="['gad:base:place:close']"
              link
              type="danger"
              size="small"
              :disabled="!canRowAction(row, 'CLOSE')"
              :loading="businessActions.isLoading('CLOSE')"
              @click="openAction(row, 'CLOSE')"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="place-panel__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; void getList() }"
          @current-change="(page: number) => { query.pageNum = page; void getList() }"
        />
      </div>

      <OfficeLocationForm
        v-model="formVisible"
        :record="formRecord"
        :company-id="companyKey"
        :company-name="rows[0]?.companyName"
        :purposes="purposes"
        :attachments-enabled="formRecord?.attachmentServiceAvailable === true"
        :fixed-location-id="locationId"
        :fixed-location-name="locationLabel"
        @saved="onSaved"
      />

      <OfficeLocationDetailDrawer
        v-model="detailVisible"
        :detail="detail"
        :loading="detailLoading"
        :company-id="companyKey"
        @edit="onDetailEdit"
      />

      <el-dialog v-model="actionDialog.visible" :title="actionTitle" width="520px" append-to-body>
        <p class="place-panel__dialog-desc">{{ actionDescription }}</p>
        <el-form label-width="80px">
          <el-form-item label="操作原因" required>
            <el-input
              v-model="actionDialog.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="请填写暂停 / 关闭原因，会写入操作历史"
            />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="actionDialog.visible = false">取 消</el-button>
          <el-button type="primary" :loading="actionDialog.submitting" @click="confirmAction">
            确 认
          </el-button>
        </template>
      </el-dialog>

      <OfficeLocationBlockers
        v-model="blockerVisible"
        :blockers="blockers"
        :message="blockerMessage"
      />
    </template>
  </div>
</template>

<style scoped>
.place-panel__alert {
  margin-bottom: 10px;
}

.place-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.place-panel__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
}

.place-panel__actions {
  display: flex;
  gap: 8px;
}

.place-panel__filter {
  margin-bottom: 4px;
}

.place-panel__filter :deep(.el-form-item) {
  margin-bottom: 8px;
}

.place-panel__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.place-panel__dialog-desc {
  margin: 0 0 12px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
</style>
