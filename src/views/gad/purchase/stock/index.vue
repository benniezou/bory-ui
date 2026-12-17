<script setup name="PurchaseStock" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveStockIssue,
  cancelStockIssue,
  createStockIssue,
  getStockIssue,
  issueStockIssue,
  listStockIssues,
  rejectStockIssue,
  removeStockIssue,
  submitStockIssue,
  updateStockIssue
} from '@/api/gad/purchase/stock-issue'
import { listStockBalances, listStockTransactions } from '@/api/gad/purchase/stock'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type {
  Id,
  StockIssue,
  StockIssueActionCode,
  StockIssueQueryParams,
  StockIssueUpsertPayload
} from '@/types/gad/purchase/stock-issue'
import { STOCK_ISSUE_STATUS_LABELS, STOCK_ISSUE_TYPE_OPTIONS } from '@/types/gad/purchase/stock-issue'
import type { StockBalance, StockTransaction } from '@/types/gad/purchase/stock'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * 库存领用出库 + 库存余额/流水（GAD-02.2.2 / 02.2.8，menu: gad/purchase/stock/index）。
 *
 * 边界：
 * - 按钮显隐只认后端 availableActions（列表 VO 已带），页面不复制状态机；
 * - 发放过账「可用量不足」等服务端可读错误直接展示，出错统一刷新列表；
 * - 余额四量分列（可用/现存/冻结/预留），可用 = 现存 − 预留 − 冻结由后端保证，前端不重算。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:list',
  query: 'gad:supply:stock:query',
  issue: 'gad:supply:stock:issue',
  confirm: 'gad:supply:stock:confirm'
} as const

const ACTION_PERMISSIONS: Record<StockIssueActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.issue,
  SUBMIT: PERM.issue,
  CONFIRM: PERM.confirm,
  REJECT: PERM.confirm,
  ISSUE: PERM.confirm,
  CANCEL: PERM.confirm,
  REMOVE: PERM.issue
}

const ACTION_LABELS: Record<StockIssueActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  CONFIRM: '审批通过',
  REJECT: '驳回',
  ISSUE: '发放过账',
  CANCEL: '取消',
  REMOVE: '删除'
}

const activeTab = ref('issue')

function statusTagType(status: string): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'ISSUED') return 'success'
  if (status === 'APPROVED') return 'primary'
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REVERSED') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 领用单

const issueLoading = ref(false)
const issueRows = ref<StockIssue[]>([])
const issueTotal = ref(0)
const issueQuery = reactive<StockIssueQueryParams>({
  pageNum: 1,
  pageSize: 10,
  status: undefined,
  issueType: undefined,
  keyword: '',
  beginDate: undefined,
  endDate: undefined
})
const issueDateRange = ref<[string, string] | null>(null)

async function loadIssues() {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  issueLoading.value = true
  try {
    issueQuery.beginDate = issueDateRange.value?.[0]
    issueQuery.endDate = issueDateRange.value?.[1]
    const page = await listStockIssues({ ...issueQuery, companyId: companyKey.value })
    issueRows.value = page.rows
    issueTotal.value = page.total
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '领用单查询失败')
  } finally {
    issueLoading.value = false
  }
}

// ------------------------------------------------------------ 动作（只认后端 availableActions）

function canRow(row: StockIssue, code: StockIssueActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

const actionBusy = ref('')

async function runAction(row: StockIssue, code: StockIssueActionCode) {
  if (actionBusy.value !== '') return
  actionBusy.value = `${row.id}:${code}`
  try {
    const companyId = companyKey.value
    if (code === 'EDIT') {
      await openEdit(row)
      return
    }
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(`提交领用单 ${row.issueNo}？提交后进入审批。`, '提交确认')
      await submitStockIssue(row.id, companyId)
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(`审批通过 ${row.issueNo}，可附审批意见`, '审批', {
        inputPlaceholder: '审批意见（可空）'
      })
      await approveStockIssue(row.id, companyId, value || undefined)
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(`驳回 ${row.issueNo}，驳回原因必填`, '驳回', {
        inputValidator: (text: string) => (text && text.trim() ? true : '请填写驳回原因')
      })
      await rejectStockIssue(row.id, companyId, value.trim())
    } else if (code === 'ISSUE') {
      await ElMessageBox.confirm(
        `发放 ${row.issueNo} 将按明细扣减库存并逐行落出库流水（单事务），确认执行？`,
        '发放过账',
        { type: 'warning' }
      )
      await issueStockIssue(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消 ${row.issueNo}，取消原因必填`, '取消单据', {
        inputValidator: (text: string) => (text && text.trim() ? true : '请填写取消原因')
      })
      await cancelStockIssue(row.id, companyId, value.trim())
    } else if (code === 'REMOVE') {
      await ElMessageBox.confirm(`删除草稿领用单 ${row.issueNo}？`, '删除', { type: 'warning' })
      await removeStockIssue(row.id, companyId)
    } else if (code === 'VIEW') {
      await openDetail(row.id)
      return
    }
    ElMessage.success('操作成功')
    await loadIssues()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(normalizeError(error).message || '操作失败，请刷新后重试')
    await loadIssues()
  } finally {
    actionBusy.value = ''
  }
}

// ------------------------------------------------------------ 新建/编辑

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref<Id>('')
const saving = ref(false)
const editForm = reactive<{
  issueType: string
  purpose: string
  applicantId: string
  recipientId: string
  remark: string
  lines: Array<{ itemId: string; lotNo: string; requestedQty: string; remark: string; item?: SupplyItem }>
}>({
  issueType: 'ROUTINE',
  purpose: '',
  applicantId: '',
  recipientId: '',
  remark: '',
  lines: []
})

const itemOptions = ref<SupplyItem[]>([])

async function searchItems(keyword: string) {
  if (companyKey.value === '') return
  try {
    itemOptions.value = await listItemOptions({ companyId: companyKey.value, keyword, limit: 50 })
  } catch {
    itemOptions.value = []
  }
}

function openCreate() {
  editMode.value = 'create'
  editId.value = ''
  Object.assign(editForm, {
    issueType: 'ROUTINE',
    purpose: '',
    applicantId: '',
    recipientId: '',
    remark: '',
    lines: [{ itemId: '', lotNo: '', requestedQty: '', remark: '' }]
  })
  editVisible.value = true
  void searchItems('')
}

async function openEdit(row: StockIssue) {
  try {
    const detail = await getStockIssue(row.id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    Object.assign(editForm, {
      issueType: detail.issueType ?? 'ROUTINE',
      purpose: detail.purpose ?? '',
      applicantId: detail.applicantId ?? '',
      recipientId: detail.recipientId ?? '',
      remark: detail.remark ?? '',
      lines: (detail.lines ?? []).map((line) => ({
        itemId: line.itemId,
        lotNo: line.lotNo ?? '',
        requestedQty: line.requestedQty,
        remark: line.remark ?? '',
        item: { id: line.itemId, itemCode: line.itemCode, itemName: line.itemName, companyId: detail.companyId } as SupplyItem
      }))
    })
    editVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '加载领用单失败')
  }
}

function addLine() {
  editForm.lines.push({ itemId: '', lotNo: '', requestedQty: '', remark: '' })
}

function removeLine(index: number) {
  editForm.lines.splice(index, 1)
}

async function saveIssue() {
  if (!editForm.purpose.trim()) {
    ElMessage.warning('请填写领用事由')
    return
  }
  if (editForm.lines.length === 0 || editForm.lines.some((line: { itemId: string; requestedQty: string }) => line.itemId === '' || !line.requestedQty)) {
    ElMessage.warning('每行明细须选择物品并填写请领数量')
    return
  }
  const payload: StockIssueUpsertPayload = {
    companyId: companyKey.value,
    issueType: editForm.issueType as StockIssueUpsertPayload['issueType'],
    purpose: editForm.purpose.trim(),
    applicantId: editForm.applicantId || undefined,
    recipientId: editForm.recipientId || undefined,
    remark: editForm.remark || undefined,
    lines: editForm.lines.map((line: { itemId: string; lotNo: string; requestedQty: string; remark: string }) => ({
      itemId: line.itemId,
      lotNo: line.lotNo || undefined,
      requestedQty: line.requestedQty,
      remark: line.remark || undefined
    }))
  }
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createStockIssue(payload)
      ElMessage.success('领用单已创建（草稿）')
    } else {
      await updateStockIssue(editId.value, payload)
      ElMessage.success('领用单已保存')
    }
    editVisible.value = false
    await loadIssues()
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '保存失败，请刷新后重试')
  } finally {
    saving.value = false
  }
}

// ------------------------------------------------------------ 详情

const detailVisible = ref(false)
const detail = ref<StockIssue | null>(null)

async function openDetail(id: Id) {
  try {
    detail.value = await getStockIssue(id, companyKey.value)
    detailVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '详情加载失败')
  }
}

// ---------------------------------------------------------------- 库存余额

const balanceLoading = ref(false)
const balanceRows = ref<StockBalance[]>([])
const balanceTotal = ref(0)
const balanceQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  aggregateByItem: true,
  sortField: 'updatedAt',
  sortOrder: 'desc'
})

async function loadBalances() {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  balanceLoading.value = true
  try {
    const page = await listStockBalances({ ...balanceQuery, companyId: companyKey.value })
    balanceRows.value = page.rows
    balanceTotal.value = page.total
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '库存余额查询失败')
  } finally {
    balanceLoading.value = false
  }
}

function onBalanceSortChange({ prop, order }: { prop: string; order: string | null }) {
  const map: Record<string, string> = { availableQty: 'available', onHandQty: 'onHand', updatedAt: 'updatedAt' }
  balanceQuery.sortField = (order && map[prop]) || 'updatedAt'
  balanceQuery.sortOrder = order === 'ascending' ? 'asc' : order === 'descending' ? 'desc' : 'desc'
  void loadBalances()
}

// ---------------------------------------------------------------- 库存流水

const txnLoading = ref(false)
const txnRows = ref<StockTransaction[]>([])
const txnTotal = ref(0)
const txnQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  direction: '',
  transactionType: '',
  itemId: ''
})
const txnDateRange = ref<[string, string] | null>(null)

async function loadTransactions() {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  txnLoading.value = true
  try {
    const page = await listStockTransactions({
      ...txnQuery,
      companyId: companyKey.value,
      direction: (txnQuery.direction || undefined) as never,
      beginTime: txnDateRange.value?.[0],
      endTime: txnDateRange.value?.[1]
    })
    txnRows.value = page.rows
    txnTotal.value = page.total
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '库存流水查询失败')
  } finally {
    txnLoading.value = false
  }
}

// 公司切换/首次进入统一刷新三个页签
watch(
  companyKey,
  (value: string) => {
    if (value !== '') {
      issueQuery.pageNum = 1
      balanceQuery.pageNum = 1
      txnQuery.pageNum = 1
      void loadIssues()
      void loadBalances()
      void loadTransactions()
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab">
      <!-- 领用单管理 -->
      <el-tab-pane label="领用单" name="issue">
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="状态">
            <el-select v-model="issueQuery.status" clearable placeholder="全部" style="width: 140px">
              <el-option
                v-for="(label, value) in STOCK_ISSUE_STATUS_LABELS"
                :key="value"
                :label="label"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="类型">
            <el-select v-model="issueQuery.issueType" clearable placeholder="全部" style="width: 130px">
              <el-option
                v-for="option in STOCK_ISSUE_TYPE_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="关键词">
            <el-input v-model="issueQuery.keyword" clearable placeholder="单号/事由" style="width: 180px" />
          </el-form-item>
          <el-form-item label="领用日期">
            <el-date-picker
              v-model="issueDateRange"
              type="daterange"
              value-format="YYYY-MM-DDTHH:mm:ss"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="issueQuery.pageNum = 1; loadIssues()">查询</el-button>
            <el-button v-if="checkPermi([PERM.issue])" type="success" @click="openCreate">新增领用单</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="issueLoading" :data="issueRows" border>
          <el-table-column prop="issueNo" label="领用单号" width="170" />
          <el-table-column prop="issueType" label="类型" width="100">
            <template #default="{ row }">
              {{ STOCK_ISSUE_TYPE_OPTIONS.find((o: { value: string; label: string }) => o.value === row.issueType)?.label || row.issueType }}
            </template>
          </el-table-column>
          <el-table-column prop="purpose" label="领用事由" min-width="160" show-overflow-tooltip />
          <el-table-column prop="status" label="业务状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)">
                {{ STOCK_ISSUE_STATUS_LABELS[row.status as keyof typeof STOCK_ISSUE_STATUS_LABELS] || row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="reviewResult" label="审核结论" width="100" />
          <el-table-column label="制单时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" min-width="240" fixed="right">
            <template #default="{ row }">
              <el-button
                v-for="code in (row.availableActions || [])"
                :key="code"
                link
                type="primary"
                :disabled="actionBusy !== ''"
                @click="runAction(row, code as StockIssueActionCode)"
                v-show="canRow(row, code as StockIssueActionCode)"
              >
                {{ ACTION_LABELS[code as StockIssueActionCode] || code }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="issueQuery.pageNum"
          v-model:page-size="issueQuery.pageSize"
          :total="issueTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadIssues"
          @size-change="issueQuery.pageNum = 1; loadIssues()"
        />
      </el-tab-pane>

      <!-- 库存余额 -->
      <el-tab-pane label="库存余额" name="balance">
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="物品">
            <el-input v-model="balanceQuery.keyword" clearable placeholder="编码/名称" style="width: 180px" />
          </el-form-item>
          <el-form-item label="按物品汇总">
            <el-switch v-model="balanceQuery.aggregateByItem" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="balanceQuery.pageNum = 1; loadBalances()">查询</el-button>
          </el-form-item>
        </el-form>
        <el-table
          v-loading="balanceLoading"
          :data="balanceRows"
          border
          @sort-change="onBalanceSortChange"
        >
          <el-table-column prop="itemCode" label="物品编码" width="140" />
          <el-table-column prop="itemName" label="物品名称" min-width="150" show-overflow-tooltip />
          <el-table-column v-if="!balanceQuery.aggregateByItem" prop="lotNo" label="批次" width="120" />
          <el-table-column prop="availableQty" label="可用量" width="110" sortable="custom" />
          <el-table-column prop="onHandQty" label="现存" width="110" sortable="custom" />
          <el-table-column prop="reservedQty" label="预留" width="100" />
          <el-table-column prop="frozenQty" label="冻结(含待检隔离)" width="140" />
          <el-table-column prop="unitCode" label="单位" width="80" />
          <el-table-column prop="averageUnitCost" label="平均成本" width="110" />
          <el-table-column prop="inventoryAmount" label="库存金额" width="110" />
          <el-table-column label="最近动账" width="170">
            <template #default="{ row }">{{ formatDateTime(row.lastTransactionAt) }}</template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="balanceQuery.pageNum"
          v-model:page-size="balanceQuery.pageSize"
          :total="balanceTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadBalances"
          @size-change="balanceQuery.pageNum = 1; loadBalances()"
        />
      </el-tab-pane>

      <!-- 库存流水 -->
      <el-tab-pane label="库存流水" name="transaction">
        <el-form :inline="true" @submit.prevent>
          <el-form-item label="方向">
            <el-select v-model="txnQuery.direction" clearable placeholder="全部" style="width: 110px">
              <el-option label="入库 IN" value="IN" />
              <el-option label="出库 OUT" value="OUT" />
            </el-select>
          </el-form-item>
          <el-form-item label="类型">
            <el-select v-model="txnQuery.transactionType" clearable placeholder="全部" style="width: 120px">
              <el-option label="领用出库 ISSUE" value="ISSUE" />
              <el-option label="退库入库 RETURN" value="RETURN" />
            </el-select>
          </el-form-item>
          <el-form-item label="时间">
            <el-date-picker
              v-model="txnDateRange"
              type="datetimerange"
              value-format="YYYY-MM-DDTHH:mm:ss"
              start-placeholder="开始"
              end-placeholder="结束"
              style="width: 340px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="txnQuery.pageNum = 1; loadTransactions()">查询</el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="txnLoading" :data="txnRows" border>
          <el-table-column prop="transactionNo" label="流水号" width="170" />
          <el-table-column prop="transactionType" label="类型" width="90" />
          <el-table-column prop="direction" label="方向" width="80">
            <template #default="{ row }">
              <el-tag :type="row.direction === 'IN' ? 'success' : 'warning'">{{ row.direction }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="itemCode" label="物品编码" width="140" />
          <el-table-column prop="itemName" label="物品名称" min-width="140" show-overflow-tooltip />
          <el-table-column prop="lotNo" label="批次" width="110" />
          <el-table-column prop="quantity" label="数量" width="100" />
          <el-table-column prop="balanceBefore" label="动账前" width="100" />
          <el-table-column prop="balanceAfter" label="动账后" width="100" />
          <el-table-column prop="businessType" label="来源单据" width="140" />
          <el-table-column label="业务时间" width="170">
            <template #default="{ row }">{{ formatDateTime(row.transactionAt) }}</template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="txnQuery.pageNum"
          v-model:page-size="txnQuery.pageSize"
          :total="txnTotal"
          layout="total, sizes, prev, pager, next"
          style="margin-top: 12px"
          @current-change="loadTransactions"
          @size-change="txnQuery.pageNum = 1; loadTransactions()"
        />
      </el-tab-pane>
    </el-tabs>

    <!-- 新建/编辑领用单 -->
    <el-dialog v-model="editVisible" :title="editMode === 'create' ? '新增领用单' : '编辑领用单'" width="860px">
      <el-form label-width="90px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="领用类型">
              <el-select v-model="editForm.issueType" style="width: 100%">
                <el-option
                  v-for="option in STOCK_ISSUE_TYPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="领用事由" required>
              <el-input v-model="editForm.purpose" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="领用人">
              <GadRefInput v-model="editForm.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择领用人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接收人">
              <GadRefInput v-model="editForm.recipientId" kind="user" :company-id="companyKey" clearable placeholder="请选择接收人" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
        <el-form-item label="明细">
          <el-table :data="editForm.lines" border size="small">
            <el-table-column label="物品" min-width="220">
              <template #default="{ row }">
                <el-select
                  v-model="row.itemId"
                  filterable
                  remote
                  :remote-method="searchItems"
                  placeholder="搜索并选择物品"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in itemOptions"
                    :key="item.id"
                    :label="`${item.itemCode} ${item.itemName}`"
                    :value="item.id"
                  />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="150">
              <template #default="{ row }"><el-input v-model="row.lotNo" placeholder="无批次留空" /></template>
            </el-table-column>
            <el-table-column label="请领数量" width="140">
              <template #default="{ row }"><el-input v-model="row.requestedQty" /></template>
            </el-table-column>
            <el-table-column label="备注" min-width="140">
              <template #default="{ row }"><el-input v-model="row.remark" /></template>
            </el-table-column>
            <el-table-column width="70">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeLine($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-button size="small" style="margin-top: 8px" @click="addLine">添加明细行</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveIssue">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="领用单详情" size="640px">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="单号">{{ detail.issueNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)">{{ detail.status }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="事由" :span="2">{{ detail.purpose }}</el-descriptions-item>
          <el-descriptions-item label="审核结论">{{ detail.reviewResult || '-' }}</el-descriptions-item>
          <el-descriptions-item label="审核意见">{{ detail.reviewComment || '-' }}</el-descriptions-item>
          <el-descriptions-item label="发放人"><GadRefLabel kind="person" :value="detail.issuedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="发放时间">{{ formatDateTime(detail.issuedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="detail.lines || []" border size="small" style="margin-top: 16px">
          <el-table-column prop="itemCode" label="编码" width="130" />
          <el-table-column prop="itemName" label="名称" min-width="140" />
          <el-table-column prop="lotNo" label="批次" width="100" />
          <el-table-column prop="requestedQty" label="请领" width="80" />
          <el-table-column prop="approvedQty" label="批准" width="80" />
          <el-table-column prop="issuedQty" label="发放" width="80" />
          <el-table-column prop="returnedQty" label="已退" width="80" />
          <el-table-column prop="lineStatus" label="行状态" width="90" />
        </el-table>
      </template>
    </el-drawer>
  </div>
</template>
