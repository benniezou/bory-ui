<script setup name="GadBaseContract" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveContract,
  closeContract,
  getContract,
  listContracts,
  listExpiringContracts,
  rejectContract,
  submitContract,
  terminateContract
} from '@/api/gad/base/contract'
import {
  CONTRACT_STATUS_OPTIONS,
  contractStatusLabel,
  contractStatusTagType,
  type ContractAction,
  type ContractStatus,
  type ContractVO
} from '@/types/gad/base/contract'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ContractForm from './components/ContractForm.vue'
import ContractDetail from './components/ContractDetail.vue'

/**
 * GAD-01.04 行政合同档案列表页（菜单组件 gad/base/contract/index）。
 *
 * - 列表按公司上下文隔离；操作按钮同时受权限码与后端 availableActions 约束，
 *   审核/驳回/终止的「非本人」限制由后端裁决，前端只展示后端给出的可用动作；
 * - 创建/编辑/提交/审核/驳回/终止/关闭全部写接口带新鲜 Idempotency-Key；
 * - 合同列表行只展示摘要，完整字段与版本快照在详情抽屉查看；
 * - 页面上的公司/服务商/供应商/部门/用户仅展示 ID，不伪造名称。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:contract:list',
  query: 'gad:base:contract:query',
  add: 'gad:base:contract:add',
  edit: 'gad:base:contract:edit',
  submit: 'gad:base:contract:submit',
  review: 'gad:base:contract:review',
  terminate: 'gad:base:contract:terminate',
  close: 'gad:base:contract:close',
  expire: 'gad:base:contract:expire'
} as const

type ActionKind = 'approve' | 'reject' | 'terminate' | 'close'

interface ActionMeta {
  label: string
  permission: string
  availableAction: ContractAction
  required: boolean
  field: string
  placeholder: string
}

const ACTION_META: Record<ActionKind, ActionMeta> = {
  approve: {
    label: '审核通过',
    permission: PERM.review,
    availableAction: 'APPROVE',
    required: false,
    field: '审核意见',
    placeholder: '选填，最多 500 个字符'
  },
  reject: {
    label: '驳回',
    permission: PERM.review,
    availableAction: 'REJECT',
    required: true,
    field: '驳回原因',
    placeholder: '必填，最多 500 个字符'
  },
  terminate: {
    label: '终止',
    permission: PERM.terminate,
    availableAction: 'TERMINATE',
    required: true,
    field: '终止原因',
    placeholder: '必填，最多 500 个字符'
  },
  close: {
    label: '关闭',
    permission: PERM.close,
    availableAction: 'CLOSE',
    required: false,
    field: '关闭原因',
    placeholder: '选填，最多 500 个字符'
  }
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function canRunAction(row: ContractVO, action: ContractAction, permission: string): boolean {
  return hasPermission(permission) && (row.availableActions ?? []).includes(action)
}

function periodText(row: ContractVO): string {
  return `${row.startDate || '—'} ~ ${row.endDate || '—'}`
}

function amountText(row: ContractVO): string {
  if (!row.contractAmount) return '—'
  return row.currencyCode ? `${row.currencyCode} ${row.contractAmount}` : row.contractAmount
}

function reminderText(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return `${value} 天`
}

async function confirmBox(message: string, title: string, confirmText: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: confirmText,
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ContractVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '' as ContractStatus | '',
  contractType: '',
  providerId: ''
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const providerId = query.providerId.trim()
  if (providerId !== '' && !/^\d+$/.test(providerId)) {
    ElMessage.warning('服务商 ID 筛选条件只能填写纯数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listContracts({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      status: query.status || undefined,
      contractType: query.contractType.trim() || undefined,
      providerId: providerId || undefined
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
  query.status = ''
  query.contractType = ''
  query.providerId = ''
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

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增合同权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增合同')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ContractVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有修改合同权限')
    return
  }
  if (!(row.availableActions ?? []).includes('EDIT')) {
    ElMessage.warning('当前状态不允许修改合同')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ContractVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getContract(detailId.value, companyKey.value)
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

async function openDetail(row: ContractVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看合同详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看合同详情')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

function handleDetailEdit(row: ContractVO): void {
  handleDetailVisibleChange(false)
  openEdit(row)
}

// ---------------------------------------------------------------- 状态动作

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionType = ref<ActionKind>('approve')
const actionRow = ref<ContractVO | null>(null)
const actionText = ref('')

const actionMeta = computed<ActionMeta>(() => ACTION_META[actionType.value as ActionKind])
const actionDialogTitle = computed<string>(() => `${actionMeta.value.label}合同`)

function openAction(row: ContractVO, kind: ActionKind): void {
  const meta = ACTION_META[kind]
  if (!hasPermission(meta.permission)) {
    ElMessage.warning(`当前用户没有${meta.label}合同权限`)
    return
  }
  if (!(row.availableActions ?? []).includes(meta.availableAction)) {
    ElMessage.warning(`当前状态或操作人身份不允许${meta.label}该合同`)
    return
  }
  actionType.value = kind
  actionRow.value = row
  actionText.value = ''
  actionVisible.value = true
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  const meta = actionMeta.value
  const text = actionText.value.trim()
  if (meta.required && text === '') {
    ElMessage.warning(`请填写${meta.field}`)
    return
  }
  actionSubmitting.value = true
  try {
    if (actionType.value === 'approve') {
      await approveContract(row.id, companyKey.value, text || undefined)
    } else if (actionType.value === 'reject') {
      await rejectContract(row.id, companyKey.value, text)
    } else if (actionType.value === 'terminate') {
      await terminateContract(row.id, companyKey.value, text)
    } else {
      await closeContract(row.id, companyKey.value, text || undefined)
    }
    ElMessage.success(`${meta.label}成功`)
    actionVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

async function handleSubmitContract(row: ContractVO): Promise<void> {
  if (actionBusy.value) return
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('当前用户没有提交合同权限')
    return
  }
  if (!(row.availableActions ?? []).includes('SUBMIT')) {
    ElMessage.warning('当前状态不允许提交合同')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  const confirmed = await confirmBox(
    `确认提交合同「${row.contractName}」进入待审核？提交前请确认金额已填写且大于 0。`,
    '提交确认',
    '提交'
  )
  if (!confirmed) return
  actionBusy.value = true
  try {
    await submitContract(row.id, companyKey.value)
    ElMessage.success('合同已提交审核')
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = false
  }
}

// ---------------------------------------------------------------- 到期提醒

const expiringVisible = ref(false)
const expiringLoading = ref(false)
const expiringDays = ref(30)
const expiringRows = ref<ContractVO[]>([])
let expiringRequestSeq = 0

async function loadExpiring(): Promise<void> {
  if (companyKey.value === '') return
  const days = Number(expiringDays.value)
  if (!Number.isFinite(days) || days <= 0 || !Number.isInteger(days)) {
    ElMessage.warning('到期提醒天数必须为正整数')
    return
  }
  const seq = expiringRequestSeq + 1
  expiringRequestSeq = seq
  expiringLoading.value = true
  try {
    const result = await listExpiringContracts(companyKey.value, days)
    if (seq !== expiringRequestSeq) return
    expiringRows.value = result
  } catch (error) {
    if (seq !== expiringRequestSeq) return
    expiringRows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === expiringRequestSeq) expiringLoading.value = false
  }
}

function openExpiring(): void {
  if (!hasPermission(PERM.expire)) {
    ElMessage.warning('当前用户没有合同到期提醒权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询到期提醒')
    return
  }
  expiringDays.value = 30
  expiringRows.value = []
  expiringVisible.value = true
  void loadExpiring()
}

function handleExpiringDaysChange(): void {
  if (!expiringVisible.value) return
  void loadExpiring()
}

function handleExpiringDetail(row: ContractVO): void {
  expiringVisible.value = false
  expiringRequestSeq += 1
  expiringLoading.value = false
  void openDetail(row)
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  actionVisible.value = false
  actionRow.value = null
  expiringVisible.value = false
  expiringRequestSeq += 1
  expiringLoading.value = false
  expiringRows.value = []
  listRequestSeq += 1
  loading.value = false
  if (value === '') {
    rows.value = []
    total.value = 0
    return
  }
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container contract-page">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="contract-page__alert"
      title="缺少公司上下文：请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="contract-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键词">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="合同名称 / 编号"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="合同状态">
          <el-select
            v-model="query.status"
            clearable
            placeholder="全部"
            style="width: 140px"
          >
            <el-option
              v-for="item in CONTRACT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="合同类型">
          <el-input
            v-model="query.contractType"
            clearable
            maxlength="64"
            placeholder="如 SERVICE"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="服务商 ID">
          <el-input
            v-model="query.providerId"
            clearable
            maxlength="32"
            placeholder="纯数字"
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
        <div class="contract-page__toolbar">
          <span class="contract-page__title">行政合同档案</span>
          <div class="contract-page__toolbar-actions">
            <el-button
              v-if="hasPermission(PERM.expire)"
              @click="openExpiring"
            >
              到期提醒
            </el-button>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              @click="openCreate"
            >
              新增合同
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
        empty-text="暂无合同数据"
      >
        <el-table-column
          label="合同编号"
          prop="contractCode"
          min-width="170"
          show-overflow-tooltip
        />
        <el-table-column
          label="合同名称"
          prop="contractName"
          min-width="180"
          show-overflow-tooltip
        />
        <el-table-column
          label="合同类型"
          prop="contractType"
          min-width="120"
          show-overflow-tooltip
        />
        <el-table-column label="状态" width="92" align="center">
          <template #default="{ row }">
            <el-tag :type="contractStatusTagType(row.status)" size="small">
              {{ contractStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="服务商 ID" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.providerId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="合同期间" min-width="205">
          <template #default="{ row }">
            {{ periodText(row) }}
          </template>
        </el-table-column>
        <el-table-column label="合同金额" min-width="140" align="right">
          <template #default="{ row }">
            {{ amountText(row) }}
          </template>
        </el-table-column>
        <el-table-column label="到期提醒" width="92" align="center">
          <template #default="{ row }">
            {{ reminderText(row.reminderDays) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="230" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">
              查看
            </el-button>
            <el-button
              v-if="canRunAction(row, 'EDIT', PERM.edit)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="canRunAction(row, 'SUBMIT', PERM.submit)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="handleSubmitContract(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="canRunAction(row, 'APPROVE', PERM.review)"
              link
              type="success"
              size="small"
              :disabled="actionBusy"
              @click="openAction(row, 'approve')"
            >
              审核
            </el-button>
            <el-button
              v-if="canRunAction(row, 'REJECT', PERM.review)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="openAction(row, 'reject')"
            >
              驳回
            </el-button>
            <el-button
              v-if="canRunAction(row, 'TERMINATE', PERM.terminate)"
              link
              type="danger"
              size="small"
              :disabled="actionBusy"
              @click="openAction(row, 'terminate')"
            >
              终止
            </el-button>
            <el-button
              v-if="canRunAction(row, 'CLOSE', PERM.close)"
              link
              type="warning"
              size="small"
              :disabled="actionBusy"
              @click="openAction(row, 'close')"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="contract-page__pagination">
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

    <ContractForm
      v-model="formVisible"
      :mode="formMode"
      :contract-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ContractDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
      @edit="handleDetailEdit"
    />

    <el-dialog
      v-model="actionVisible"
      :title="actionDialogTitle"
      width="540px"
      append-to-body
      :close-on-click-modal="false"
      :close-on-press-escape="!actionSubmitting"
      :show-close="!actionSubmitting"
    >
      <template v-if="actionRow">
        <div class="contract-page__action-target">
          <p class="contract-page__action-name">
            {{ actionRow.contractName }}（{{ actionRow.contractCode }}）
          </p>
          <p class="contract-page__action-hint">
            当前状态：{{ contractStatusLabel(actionRow.status) }}
          </p>
        </div>
        <el-form label-width="90px" @submit.prevent>
          <el-form-item :label="actionMeta.field" :required="actionMeta.required">
            <el-input
              v-model="actionText"
              type="textarea"
              :rows="4"
              maxlength="500"
              show-word-limit
              :placeholder="actionMeta.placeholder"
            />
          </el-form-item>
        </el-form>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="审核/驳回不能由合同制单人/提交人本人操作；终止不能由制单人本人操作。"
        />
      </template>
      <template #footer>
        <el-button :disabled="actionSubmitting" @click="actionVisible = false">取 消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">
          确认{{ actionMeta.label }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="expiringVisible"
      title="合同到期提醒"
      width="980px"
      append-to-body
    >
      <div class="contract-page__expiring-toolbar">
        <span>未来</span>
        <el-input-number
          v-model="expiringDays"
          :min="1"
          :step="1"
          :precision="0"
          controls-position="right"
          style="width: 130px"
          @change="handleExpiringDaysChange"
        />
        <span>天内到期的生效合同</span>
        <el-button :loading="expiringLoading" @click="loadExpiring">刷新</el-button>
      </div>
      <el-table
        v-loading="expiringLoading"
        :data="expiringRows"
        border
        stripe
        row-key="id"
        empty-text="所选时间范围内暂无到期合同"
      >
        <el-table-column
          label="合同编号"
          prop="contractCode"
          min-width="160"
          show-overflow-tooltip
        />
        <el-table-column
          label="合同名称"
          prop="contractName"
          min-width="180"
          show-overflow-tooltip
        />
        <el-table-column
          label="合同类型"
          prop="contractType"
          min-width="110"
          show-overflow-tooltip
        />
        <el-table-column label="结束日期" prop="endDate" width="110" />
        <el-table-column label="合同金额" min-width="140" align="right">
          <template #default="{ row }">
            {{ amountText(row) }}
          </template>
        </el-table-column>
        <el-table-column label="提前提醒" width="90" align="center">
          <template #default="{ row }">
            {{ reminderText(row.reminderDays) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="88" align="center">
          <template #default="{ row }">
            <el-tag :type="contractStatusTagType(row.status)" size="small">
              {{ contractStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleExpiringDetail(row)">
              查看
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<style scoped>
.contract-page__alert {
  margin-bottom: 12px;
}

.contract-page__filter {
  margin-bottom: 12px;
}

.contract-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.contract-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.contract-page__title {
  font-size: 15px;
  font-weight: 600;
}

.contract-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.contract-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.contract-page__action-target {
  margin-bottom: 12px;
}

.contract-page__action-name {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.contract-page__action-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.contract-page__expiring-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
</style>
