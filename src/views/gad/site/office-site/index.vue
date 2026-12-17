<script setup name="OfficeSite" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  activateOfficeSite,
  closeOfficeSite,
  getOfficeSite,
  getOfficeSitePurposeOptions,
  listOfficeSites,
  suspendOfficeSite
} from '@/api/gad/site/office-site'
import { useBusinessActions } from '@/composables/gad/common/useBusinessActions'
import type {
  OfficeSiteAction,
  OfficeSiteActionResult,
  OfficeSiteBlocker,
  OfficeSiteDetail,
  OfficeSiteItem,
  OfficeSitePurposeOption,
  OfficeSiteStatus
} from '@/types/gad/site/office-site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { checkPermi } from '@/utils/permission'
import OfficeSiteDetailDrawer from './components/OfficeSiteDetail.vue'
import OfficeSiteForm from './components/OfficeSiteForm.vue'

/**
 * GAD-01 办公场所档案列表。
 *
 * 硬规则：
 * - 可用动作只看后端 `availableActions`，不按 status 自己推断；
 * - 暂停/关闭由后端检查未来预约与未完成业务，阻止事项原样弹窗，不吞成一句 toast；
 * - 权限由 `v-hasPermi` 控制入口、脚本 `checkPermi` 再做一次动作校验，后端 `@PreAuthorize` 仍是最终裁决；
 * - 新建默认 DRAFT，页面不提供「直接启用」。
 */
const props = defineProps<{ companyId: string | number }>()

const companyId = computed(() => String(props.companyId))
const loading = ref(false)
const rows = ref<OfficeSiteItem[]>([])
const total = ref(0)
const purposes = ref<OfficeSitePurposeOption[]>([])

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  purposeCode: '',
  status: ''
})

type TagType = 'info' | 'success' | 'warning' | 'danger'

const statusOptions: Array<{ value: OfficeSiteStatus; label: string; type: TagType }> = [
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

const ACTION_PERMISSIONS: Record<OfficeSiteAction, string> = {
  EDIT: 'gad:base:place:edit',
  ACTIVATE: 'gad:base:place:edit',
  SUSPEND: 'gad:base:place:disable',
  CLOSE: 'gad:base:place:close'
}

const businessActions = useBusinessActions({
  hasPermission: (permission) => checkPermi([permission]),
  permissionByAction: ACTION_PERMISSIONS
})

function hasAction(row: OfficeSiteItem, action: OfficeSiteAction): boolean {
  return (row.availableActions ?? []).includes(action)
}

function hasActionPermission(action: OfficeSiteAction): boolean {
  return checkPermi([ACTION_PERMISSIONS[action]])
}

function canRowAction(row: OfficeSiteItem, action: OfficeSiteAction): boolean {
  return hasActionPermission(action)
    && hasAction(row, action)
    && !businessActions.isLoading(action)
}

function actionDisabledReason(row: OfficeSiteItem, action: OfficeSiteAction): string {
  if (!hasActionPermission(action)) return '当前用户没有该操作权限'
  if (businessActions.isLoading(action)) return '该操作正在执行，请勿重复提交'
  if (row.status === 'CLOSED') return '档案已关闭，关闭后不可恢复'
  return hasAction(row, action) ? '' : '后端未下发该动作'
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/**
 * 把 409 / 业务异常里的 blockers 映射成页面展示模型。
 * 后端原始字段是 businessType/businessNo/description；错误归一化层统一成
 * code/message/relatedIds/relatedNames，这里只做展示映射，不改变业务含义。
 */
function toBlockers(error: unknown): OfficeSiteBlocker[] {
  return normalizeError(error).blockers.map((item) => ({
    code: item.code,
    description: item.message,
    businessType: item.relatedNames?.[0] ?? '',
    businessNo: item.relatedIds?.[0] ?? '',
    count: item.count
  }))
}

let listRequestSeq = 0

async function getList(): Promise<void> {
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listOfficeSites({
      companyId: companyId.value,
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
    purposes.value = await getOfficeSitePurposeOptions()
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
const formRecord = ref<OfficeSiteDetail | null>(null)

function openCreate(): void {
  formRecord.value = null
  formVisible.value = true
}

async function openEdit(row: OfficeSiteItem | OfficeSiteDetail): Promise<void> {
  if (!canRowAction(row, 'EDIT')) {
    ElMessage.warning(actionDisabledReason(row, 'EDIT'))
    return
  }
  try {
    formRecord.value = await getOfficeSite(row.id, companyId.value)
    formVisible.value = true
  } catch (error) {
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
const detail = ref<OfficeSiteDetail | null>(null)

async function openDetail(row: OfficeSiteItem): Promise<void> {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    detail.value = await getOfficeSite(row.id, companyId.value)
  } catch (error) {
    detailVisible.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    detailLoading.value = false
  }
}

async function refreshDetail(): Promise<void> {
  if (!detail.value) return
  try {
    detail.value = await getOfficeSite(detail.value.id, companyId.value)
  } catch {
    detail.value = null
  }
}

function onDetailEdit(row: OfficeSiteDetail): void {
  void openEdit(row)
}

// ---------------------------------------------------------------- 状态动作

const actionDialog = reactive<{
  visible: boolean
  type: 'SUSPEND' | 'CLOSE'
  row: OfficeSiteItem | null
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
const blockers = ref<OfficeSiteBlocker[]>([])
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

async function handleActivate(row: OfficeSiteItem): Promise<void> {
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

  businessActions.setAvailableActions(row.availableActions)
  if (!businessActions.startAction('ACTIVATE')) {
    ElMessage.warning(actionDisabledReason(row, 'ACTIVATE'))
    return
  }

  try {
    const result = await activateOfficeSite(row.id, companyId.value)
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

function openAction(row: OfficeSiteItem, type: 'SUSPEND' | 'CLOSE'): void {
  const action: OfficeSiteAction = type === 'SUSPEND' ? 'SUSPEND' : 'CLOSE'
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

  const action: OfficeSiteAction = actionDialog.type === 'SUSPEND' ? 'SUSPEND' : 'CLOSE'
  businessActions.setAvailableActions(row.availableActions)
  if (!businessActions.startAction(action)) {
    ElMessage.warning(actionDisabledReason(row, action))
    return
  }

  actionDialog.submitting = true
  try {
    const result =
      actionDialog.type === 'SUSPEND'
        ? await suspendOfficeSite(row.id, companyId.value, reason)
        : await closeOfficeSite(row.id, companyId.value, reason)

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
  const rows = toBlockers(error)
  if (rows.length > 0) {
    blockers.value = rows
    blockerMessage.value = normalized.message
    blockerVisible.value = true
    return
  }
  ElMessage.error(errorMessage(error))
}

function handleActionResult(result: OfficeSiteActionResult, successMessage: string): boolean {
  if (!result.success) {
    if (result.blockers && result.blockers.length > 0) {
      blockers.value = result.blockers
      blockerMessage.value = result.message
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
          placeholder="编码 / 名称 / 地址"
          clearable
          style="width: 240px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="场所用途">
        <el-select v-model="query.purposeCode" clearable placeholder="全部" style="width: 180px">
          <el-option
            v-for="item in purposes"
            :key="item.id"
            :label="item.label"
            :value="item.code ?? item.id"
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
      <el-table-column prop="officeLocationCode" label="场所编号" width="160" show-overflow-tooltip />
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
      <el-table-column label="联系人" width="130">
        <template #default="{ row }">
          <GadRefLabel kind="employee" :value="row.contactEmployeeId" />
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
          <el-button link type="primary" @click="openDetail(row)">详情</el-button>
          <el-button
            v-if="hasAction(row, 'EDIT')"
            v-hasPermi="['gad:base:place:edit']"
            link
            type="primary"
            :disabled="!canRowAction(row, 'EDIT')"
            @click="openEdit(row)"
          >
            修改
          </el-button>
          <el-button
            v-if="hasAction(row, 'ACTIVATE')"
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
            v-if="hasAction(row, 'SUSPEND')"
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
            v-if="hasAction(row, 'CLOSE')"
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

    <OfficeSiteForm
      v-model="formVisible"
      :record="formRecord"
      :company-id="companyId"
      :purposes="purposes"
      @saved="onSaved"
    />

    <OfficeSiteDetailDrawer
      v-model="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      :company-id="companyId"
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

    <el-dialog v-model="blockerVisible" title="存在阻止事项，未执行操作" width="620px" append-to-body>
      <p class="blocker__message">{{ blockerMessage }}</p>
      <el-table :data="blockers" border size="small">
        <el-table-column prop="businessType" label="业务类型" width="150" />
        <el-table-column prop="businessNo" label="业务编号" min-width="150" />
        <el-table-column prop="description" label="阻止原因" min-width="220" show-overflow-tooltip />
        <el-table-column prop="count" label="数量" width="80" align="right" />
      </el-table>
      <template #footer>
        <el-button type="primary" @click="blockerVisible = false">知道了</el-button>
      </template>
    </el-dialog>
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

.blocker__message {
  margin: 0 0 12px;
  color: var(--el-color-warning);
}
</style>

