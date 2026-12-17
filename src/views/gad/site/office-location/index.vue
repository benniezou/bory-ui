<script setup name="OfficeLocation" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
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
import {
  mapOfficeLocationErrorBlockers
} from '@/api/gad/site/office-location.mappers'
import { useBusinessActions } from '@/composables/gad/common/useBusinessActions'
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
} from './office-location-page'
import OfficeLocationBlockers from './components/OfficeLocationBlockers.vue'
import OfficeLocationDetailDrawer from './components/OfficeLocationDetail.vue'
import OfficeLocationForm from './components/OfficeLocationForm.vue'

/**
 * GAD-01.4.1.2 办公场所档案列表（GAD-FE-04.4.6.2）。
 *
 * 硬规则：
 * - 可用动作只看后端 `availableActions`，不按 status 自己推断；
 * - 权限码与动作码分离：SUSPEND 对应 `gad:base:place:disable`，不是 `gad:base:place:suspend`；
 * - 列表接口不返回 version，暂停/关闭/启用前必须先拉详情拿 version 再提交；
 * - 阻止事项原样展示，不吞成一句 toast，也不提供强制关闭；
 * - 公司切换时清空列表、详情、表单和所有旧公司关联 ID。
 */
const props = defineProps<{ companyId: string | number }>()

const companyKey = computed(() => String(props.companyId))
const loading = ref(false)
const rows = ref<OfficeLocationListItem[]>([])
const total = ref(0)
const purposes = ref<OfficeLocationOption[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  purposeCode: '',
  status: '' as OfficeLocationStatus | ''
})

type TagType = 'info' | 'success' | 'warning' | 'danger'

const statusOptions: Array<{ value: OfficeLocationStatus; label: string; type: TagType }> = [
  { value: 'DRAFT', label: '草稿', type: 'info' },
  { value: 'ACTIVE', label: '启用', type: 'success' },
  { value: 'SUSPENDED', label: '暂停', type: 'warning' },
  { value: 'CLOSED', label: '关闭', type: 'danger' }
]

function statusLabel(status: string): string {
  return statusOptions.find((item) => item.value === status)?.label ?? status
}

function statusType(status: string): TagType {
  return statusOptions.find((item) => item.value === status)?.type ?? 'info'
}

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
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listOfficeLocations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() === '' ? undefined : query.keyword.trim(),
      purposeCode: query.purposeCode || undefined,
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
  query.purposeCode = ''
  query.status = ''
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formRecord = ref<OfficeLocationDetail | null>(null)

function openCreate(): void {
  formRecord.value = null
  formVisible.value = true
}

let formRequestSeq = 0

async function openEdit(row: OfficeLocationListItem | OfficeLocationDetail): Promise<void> {
  if (!canRowAction(row, 'EDIT')) {
    ElMessage.warning(actionDisabledReason(row, 'EDIT'))
    return
  }
  const seq = ++formRequestSeq
  try {
    const record = await getOfficeLocation(row.id, companyKey.value)
    // 编辑前必须拿最新详情（含 version）；旧请求晚到不允许顶掉新打开的表单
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
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const result = await getOfficeLocation(row.id, companyKey.value)
    // 快速连点不同行时，旧请求返回后不得覆盖新选中档案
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

function handleActionError(error: unknown): void {
  const normalized = normalizeError(error)
  const rows = mapOfficeLocationErrorBlockers(normalized.blockers)
  if (rows.length > 0) {
    blockers.value = rows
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

watch(
  () => props.companyId,
  () => {
    query.pageNum = 1
    rows.value = []
    total.value = 0
    formVisible.value = false
    formRecord.value = null
    detailVisible.value = false
    detail.value = null
    actionDialog.visible = false
    actionDialog.row = null
    actionDialog.reason = ''
    blockerVisible.value = false
    blockers.value = []
    void getList()
  }
)

onMounted(() => {
  void loadPurposes()
  void getList()
})
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="mb8">
      <el-form-item label="关键词">
        <el-input
          v-model="query.keyword"
          placeholder="编号 / 名称 / 地址"
          clearable
          style="width: 240px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="场所用途">
        <el-select v-model="query.purposeCode" clearable placeholder="全部" style="width: 190px">
          <el-option
            v-for="item in purposes"
            :key="item.value"
            :label="item.label"
            :value="item.value"
            :disabled="item.disabled"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="item in statusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['gad:base:place:add']"
          type="primary"
          plain
          icon="Plus"
          @click="openCreate"
        >
          新增办公场所
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </el-col>
      <el-col :span="14">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="新建为草稿；暂停 / 关闭由后端检查未来预约与未完成业务，前端不预判"
        />
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="officeLocationNo" label="场所编号" width="160" show-overflow-tooltip />
      <el-table-column prop="officeLocationName" label="场所名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="关联地点" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <template v-if="row.locationName">{{ row.locationName }}</template><GadRefLabel v-else kind="location" :value="row.locationId" />
        </template>
      </el-table-column>
      <el-table-column label="场所用途" width="120">
        <template #default="{ row }">
          {{ row.purposeName || row.purposeCode }}
        </template>
      </el-table-column>
      <el-table-column label="责任人" width="130">
        <template #default="{ row }">
          <template v-if="row.responsibleEmployeeName">{{ row.responsibleEmployeeName }}</template><GadRefLabel v-else kind="employee" :value="row.responsibleEmployeeId" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="statusType(row.status)" size="small">
            {{ statusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="最近修改" width="170">
        <template #default="{ row }">
          {{ (row.updatedAt || row.createdAt || '—').replace('T', ' ').slice(0, 19) }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="280" fixed="right">
        <template #default="{ row }">
          <el-button
            v-hasPermi="['gad:base:place:query']"
            link
            type="primary"
            @click="openDetail(row)"
          >
            详情
          </el-button>
          <el-button
            v-if="hasActionEntry(row, 'EDIT')"
            v-hasPermi="['gad:base:place:edit']"
            link
            type="primary"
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
            :disabled="!canRowAction(row, 'CLOSE')"
            :loading="businessActions.isLoading('CLOSE')"
            @click="openAction(row, 'CLOSE')"
          >
            关闭
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="mt8"
      @size-change="getList"
      @current-change="getList"
    />

    <OfficeLocationForm
      v-model="formVisible"
      :record="formRecord"
      :company-id="companyKey"
      :company-name="rows[0]?.companyName"
      :purposes="purposes"
      :attachments-enabled="formRecord?.attachmentServiceAvailable === true"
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
      <p class="action__description">{{ actionDescription }}</p>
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
        <el-button
          type="primary"
          :loading="actionDialog.submitting"
          @click="confirmAction"
        >
          确 认
        </el-button>
      </template>
    </el-dialog>

    <OfficeLocationBlockers
      v-model="blockerVisible"
      :blockers="blockers"
      :message="blockerMessage"
    />
  </div>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}

.mt8 {
  margin-top: 8px;
}

.action__description {
  margin: 0 0 12px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
</style>

