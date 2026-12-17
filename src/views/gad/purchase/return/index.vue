<script setup name="PurchaseReturn" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelStockReturn,
  confirmStockReturn,
  createStockReturn,
  getStockReturn,
  listStockReturns,
  removeStockReturn,
  reviewStockReturn,
  submitStockReturn,
  updateStockReturn
} from '@/api/gad/purchase/stock-return'
import { getStockIssue, listStockIssues } from '@/api/gad/purchase/stock-issue'
import type { StockIssue } from '@/types/gad/purchase/stock-issue'
import type {
  QualityCondition,
  StockReturn,
  StockReturnActionCode,
  StockReturnQueryParams,
  StockReturnUpsertPayload
} from '@/types/gad/purchase/stock-return'
import {
  QUALITY_CONDITION_OPTIONS,
  STOCK_RETURN_STATUS_LABELS
} from '@/types/gad/purchase/stock-return'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * 库存退库管理页（GAD-02.2.3，仅 STOCK_RETURN；menu: gad/purchase/return/index）。
 *
 * 边界：
 * - 只有已发放（ISSUED）领用单可发起退库；批次/仓位从原领用行只读带出（D05）；
 * - 可退余额（含 SUBMITTED 在途占用）由服务端计算，超额提交返回可读错误后刷新重试；
 * - 检查（review）与库存确认（confirm）分端点、分角色：检查人 ≠ 制单人/退用人，
 *   确认人 ≠ 制单人/退用人/检查人，均由服务端裁决；ACCEPTANCE_RETURN 单据只读展示（到货验收线）；
 * - 按钮显隐只认后端 availableActions。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:return:list',
  query: 'gad:supply:return:query',
  add: 'gad:supply:return:add',
  confirm: 'gad:supply:return:confirm'
} as const

const ACTION_PERMISSIONS: Record<StockReturnActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.add,
  SUBMIT: PERM.add,
  REMOVE: PERM.add,
  REVIEW: PERM.confirm,
  CONFIRM: PERM.confirm,
  CANCEL: PERM.confirm
}

const ACTION_LABELS: Record<StockReturnActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  REVIEW: '入库检查',
  CONFIRM: '确认入库',
  CANCEL: '取消',
  REMOVE: '删除'
}

const REVIEW_HINT: Record<QualityCondition, string> = {
  GOOD: '完好 → 回可用库存',
  OPENED: '已拆封待检 → 回隔离（冻结）',
  OTHER: '其他待检 → 回隔离（冻结）',
  DAMAGED: '破损 → 不进库存，走报废单'
}

function statusTagType(status: string): 'info' | 'warning' | 'success' | 'danger' | 'primary' {
  if (status === 'CONFIRMED') return 'success'
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REVERSED') return 'danger'
  return 'info'
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<StockReturn[]>([])
const total = ref(0)
const query = reactive<StockReturnQueryParams>({
  pageNum: 1,
  pageSize: 10,
  status: undefined,
  returnType: undefined,
  keyword: ''
})
const dateRange = ref<[string, string] | null>(null)

async function loadList() {
  if (companyKey.value === '' || !checkPermi([PERM.list])) return
  loading.value = true
  try {
    const page = await listStockReturns({
      ...query,
      companyId: companyKey.value,
      beginDate: dateRange.value?.[0],
      endDate: dateRange.value?.[1]
    })
    rows.value = page.rows
    total.value = page.total
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '退库单查询失败')
  } finally {
    loading.value = false
  }
}

function canRow(row: StockReturn, code: StockReturnActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

const actionBusy = ref('')

async function runAction(row: StockReturn, code: StockReturnActionCode) {
  if (actionBusy.value !== '') return
  if (code === 'REVIEW') {
    await openReview(row.id)
    return
  }
  actionBusy.value = `${row.id}:${code}`
  try {
    const companyId = companyKey.value
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(`提交退库单 ${row.returnNo}？提交后进入入库检查。`, '提交确认')
      await submitStockReturn(row.id, companyId)
    } else if (code === 'CONFIRM') {
      await ElMessageBox.confirm(
        `确认 ${row.returnNo} 将按检查结论回补库存并逐行落入库流水（单事务），确认执行？`,
        '确认过账',
        { type: 'warning' }
      )
      await confirmStockReturn(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消 ${row.returnNo}，取消原因必填`, '取消单据', {
        inputValidator: (text: string) => (text && text.trim() ? true : '请填写取消原因')
      })
      await cancelStockReturn(row.id, companyId, value.trim())
    } else if (code === 'REMOVE') {
      await ElMessageBox.confirm(`删除草稿退库单 ${row.returnNo}？`, '删除', { type: 'warning' })
      await removeStockReturn(row.id, companyId)
    } else if (code === 'VIEW') {
      await openDetail(row.id)
      return
    } else if (code === 'EDIT') {
      await openEdit(row.id)
      return
    }
    ElMessage.success('操作成功')
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(normalizeError(error).message || '操作失败，请刷新后重试')
    await loadList()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 新建/编辑

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref('')
const saving = ref(false)
const sourceIssues = ref<StockIssue[]>([])
const sourceIssue = ref<StockIssue | null>(null)
const editForm = reactive({
  issueId: '',
  returnerId: '',
  returnReason: '',
  remark: '',
  lines: [] as Array<{
    issueLineId: string
    itemCode?: string
    itemName?: string
    lotNo?: string
    issuedQty?: string
    returnedQty?: string
    inputQty: string
  }>
})

async function loadIssuedIssues() {
  if (companyKey.value === '') return
  try {
    // 只列已发放的领用单作为退库来源
    const page = await listStockIssues({
      pageNum: 1,
      pageSize: 50,
      companyId: companyKey.value,
      status: 'ISSUED'
    })
    sourceIssues.value = page.rows
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '可退领用单加载失败')
  }
}

async function onIssueChange(issueId: string) {
  if (!issueId) {
    sourceIssue.value = null
    editForm.lines = []
    return
  }
  try {
    const issue = await getStockIssue(issueId, companyKey.value)
    sourceIssue.value = issue
    editForm.lines = (issue.lines || [])
      .filter((line) => line.lineStatus === 'ISSUED' || line.lineStatus === 'PARTIAL')
      .map((line) => ({
        issueLineId: line.id,
        itemCode: line.itemCode,
        itemName: line.itemName,
        lotNo: line.lotNo,
        issuedQty: line.issuedQty,
        returnedQty: line.returnedQty,
        inputQty: ''
      }))
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '领用单明细加载失败')
  }
}

function openCreate() {
  editMode.value = 'create'
  editId.value = ''
  sourceIssue.value = null
  Object.assign(editForm, { issueId: '', returnerId: '', returnReason: '', remark: '', lines: [] })
  editVisible.value = true
  void loadIssuedIssues()
}

async function openEdit(id: string) {
  try {
    const detail = await getStockReturn(id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    Object.assign(editForm, {
      issueId: detail.issueId ?? '',
      returnerId: detail.returnerId ?? '',
      returnReason: detail.returnReason ?? '',
      remark: detail.remark ?? '',
      lines: (detail.lines || []).map((line) => ({
        issueLineId: line.issueLineId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        lotNo: line.lotNo,
        issuedQty: undefined,
        returnedQty: line.returnedQty,
        inputQty: line.returnedQty
      }))
    })
    editVisible.value = true
    void loadIssuedIssues()
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '退库单加载失败')
  }
}

async function saveReturn() {
  if (!editForm.issueId) {
    ElMessage.warning('请选择原领用单')
    return
  }
  if (!editForm.returnReason.trim()) {
    ElMessage.warning('请填写退库原因')
    return
  }
  const activeLines = editForm.lines.filter((line: { inputQty: string }) => line.inputQty && Number(line.inputQty) > 0)
  if (activeLines.length === 0) {
    ElMessage.warning('请为至少一行填写退回数量')
    return
  }
  const payload: StockReturnUpsertPayload = {
    companyId: companyKey.value,
    issueId: editForm.issueId,
    returnerId: editForm.returnerId || undefined,
    returnReason: editForm.returnReason.trim(),
    remark: editForm.remark || undefined,
    lines: activeLines.map((line: { issueLineId: string; inputQty: string }) => ({
      issueLineId: line.issueLineId,
      returnedQty: line.inputQty
    }))
  }
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createStockReturn(payload)
      ElMessage.success('退库单已创建（草稿）')
    } else {
      await updateStockReturn(editId.value, payload)
      ElMessage.success('退库单已保存')
    }
    editVisible.value = false
    await loadList()
  } catch (error) {
    // 超出可退余额等服务端可读错误：展示后刷新，让用户看到在途占用
    ElMessage.error(normalizeError(error).message || '保存失败，请刷新后重试')
    await loadList()
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 入库检查

const reviewVisible = ref(false)
const reviewId = ref('')
const reviewNo = ref('')
const reviewBusy = ref(false)
const reviewComment = ref('')
const reviewLines = ref<Array<{
  id: string
  itemName?: string
  lotNo?: string
  returnedQty: string
  acceptedQty: string
  rejectedQty: string
  qualityCondition: QualityCondition
}>>([])

async function openReview(id: string) {
  try {
    const detail = await getStockReturn(id, companyKey.value)
    reviewId.value = detail.id
    reviewNo.value = detail.returnNo
    reviewComment.value = ''
    reviewLines.value = (detail.lines || []).map((line) => ({
      id: line.id,
      itemName: line.itemName,
      lotNo: line.lotNo,
      returnedQty: line.returnedQty,
      acceptedQty: line.acceptedQty ?? line.returnedQty,
      rejectedQty: line.rejectedQty ?? '0',
      qualityCondition: (line.qualityCondition ?? 'GOOD') as QualityCondition
    }))
    reviewVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '检查表加载失败')
  }
}

async function submitReview() {
  for (const line of reviewLines.value) {
    const accepted = Number(line.acceptedQty || 0)
    const rejected = Number(line.rejectedQty || 0)
    if (accepted < 0 || rejected < 0) {
      ElMessage.warning('合格/拒收数量不能为负')
      return
    }
    if (accepted + rejected > Number(line.returnedQty)) {
      ElMessage.warning(`「${line.itemName}」合格+拒收超过申请退回数量`)
      return
    }
  }
  reviewBusy.value = true
  try {
    await reviewStockReturn(
      reviewId.value,
      companyKey.value,
      reviewLines.value.map((line: { id: string; acceptedQty: string; rejectedQty: string; qualityCondition: QualityCondition }) => ({
        id: line.id,
        acceptedQty: String(line.acceptedQty || 0),
        rejectedQty: String(line.rejectedQty || 0),
        qualityCondition: line.qualityCondition
      })),
      reviewComment.value || undefined
    )
    ElMessage.success('检查结论已提交')
    reviewVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '检查提交失败，请刷新后重试')
    await loadList()
  } finally {
    reviewBusy.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detail = ref<StockReturn | null>(null)

async function openDetail(id: string) {
  try {
    detail.value = await getStockReturn(id, companyKey.value)
    detailVisible.value = true
  } catch (error) {
    ElMessage.error(normalizeError(error).message || '详情加载失败')
  }
}

watch(
  companyKey,
  (value: string) => {
    if (value !== '') {
      query.pageNum = 1
      void loadList()
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="退库三分类：完好回可用库存；已拆封/其他待检回隔离（冻结）；破损不进库存，报废走独立单据。"
      style="margin-bottom: 12px"
    />
    <el-form :inline="true" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 150px">
          <el-option
            v-for="(label, value) in STOCK_RETURN_STATUS_LABELS"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="退库类型">
        <el-select v-model="query.returnType" clearable placeholder="全部" style="width: 160px">
          <el-option label="库存退库 STOCK_RETURN" value="STOCK_RETURN" />
          <el-option label="验收退回 ACCEPTANCE_RETURN" value="ACCEPTANCE_RETURN" />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="单号/退库原因" style="width: 180px" />
      </el-form-item>
      <el-form-item label="退库日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DDTHH:mm:ss"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 260px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="query.pageNum = 1; loadList()">查询</el-button>
        <el-button v-if="checkPermi([PERM.add])" type="success" @click="openCreate">新增退库单</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="returnNo" label="退库单号" width="170" />
      <el-table-column prop="issueNo" label="原领用单" width="170" />
      <el-table-column prop="returnType" label="类型" width="150" />
      <el-table-column prop="returnReason" label="退库原因" min-width="160" show-overflow-tooltip />
      <el-table-column prop="status" label="业务状态" width="120">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)">
            {{ STOCK_RETURN_STATUS_LABELS[row.status as keyof typeof STOCK_RETURN_STATUS_LABELS] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="reviewResult" label="检查结论" width="100" />
      <el-table-column label="创建时间" width="170">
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
            v-show="canRow(row, code as StockReturnActionCode)"
            @click="runAction(row, code as StockReturnActionCode)"
          >
            {{ ACTION_LABELS[code as StockReturnActionCode] || code }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      layout="total, sizes, prev, pager, next"
      style="margin-top: 12px"
      @current-change="loadList"
      @size-change="query.pageNum = 1; loadList()"
    />

    <!-- 新建/编辑退库单 -->
    <el-dialog v-model="editVisible" :title="editMode === 'create' ? '新增退库单' : '编辑退库单'" width="860px">
      <el-form label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="原领用单" required>
              <el-select
                v-model="editForm.issueId"
                filterable
                :disabled="editMode === 'edit'"
                placeholder="仅可选择已发放（ISSUED）的领用单"
                style="width: 100%"
                @change="onIssueChange"
              >
                <el-option
                  v-for="issue in sourceIssues"
                  :key="issue.id"
                  :label="`${issue.issueNo}（${issue.purpose || ''}）`"
                  :value="issue.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="退用人">
              <GadRefInput v-model="editForm.returnerId" kind="user" :company-id="companyKey" clearable placeholder="请选择退用人" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="退库原因" required>
          <el-input v-model="editForm.returnReason" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
        <el-form-item label="退回明细">
          <el-table :data="editForm.lines" border size="small">
            <el-table-column prop="itemCode" label="物品编码" width="130" />
            <el-table-column prop="itemName" label="物品名称" min-width="140" />
            <el-table-column prop="lotNo" label="批次（只读带出）" width="130" />
            <el-table-column prop="issuedQty" label="发放数量" width="90" />
            <el-table-column prop="returnedQty" label="已退数量" width="90" />
            <el-table-column label="本次退回" width="140">
              <template #default="{ row }">
                <el-input v-model="row.inputQty" placeholder="≤ 可退余额" />
              </template>
            </el-table-column>
          </el-table>
          <div v-if="editForm.lines.length === 0" class="el-text-color-secondary" style="font-size: 12px">
            请先选择原领用单，明细行自动带出（可退余额含在途退库占用，超额由服务端拦截）
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveReturn">保存</el-button>
      </template>
    </el-dialog>

    <!-- 入库检查 -->
    <el-dialog v-model="reviewVisible" :title="`入库检查 - ${reviewNo}`" width="820px">
      <el-table :data="reviewLines" border size="small">
        <el-table-column prop="itemName" label="物品" min-width="140" />
        <el-table-column prop="lotNo" label="批次" width="110" />
        <el-table-column prop="returnedQty" label="申请退回" width="90" />
        <el-table-column label="合格数量" width="110">
          <template #default="{ row }"><el-input v-model="row.acceptedQty" /></template>
        </el-table-column>
        <el-table-column label="拒收数量" width="110">
          <template #default="{ row }"><el-input v-model="row.rejectedQty" /></template>
        </el-table-column>
        <el-table-column label="质量状况" min-width="210">
          <template #default="{ row }">
            <el-select v-model="row.qualityCondition" style="width: 100%">
              <el-option
                v-for="option in QUALITY_CONDITION_OPTIONS"
                :key="option.value"
                :label="`${option.label}｜${REVIEW_HINT[option.value]}`"
                :value="option.value"
              />
            </el-select>
          </template>
        </el-table-column>
      </el-table>
      <el-form-item label="检查意见" style="margin-top: 12px">
        <el-input v-model="reviewComment" type="textarea" :rows="2" maxlength="500" />
      </el-form-item>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewBusy" @click="submitReview">提交检查结论</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="退库单详情" size="640px">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="单号">{{ detail.returnNo }}</el-descriptions-item>
          <el-descriptions-item label="原领用单">{{ detail.issueNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{ detail.returnType }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)">{{ detail.status }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="检查结论">{{ detail.reviewResult || '-' }}</el-descriptions-item>
          <el-descriptions-item label="检查意见">{{ detail.reviewComment || '-' }}</el-descriptions-item>
          <el-descriptions-item label="退库原因" :span="2">{{ detail.returnReason }}</el-descriptions-item>
          <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="确认时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="detail.lines || []" border size="small" style="margin-top: 16px">
          <el-table-column prop="itemCode" label="编码" width="130" />
          <el-table-column prop="itemName" label="名称" min-width="140" />
          <el-table-column prop="lotNo" label="批次" width="100" />
          <el-table-column prop="returnedQty" label="申请退回" width="90" />
          <el-table-column prop="acceptedQty" label="合格" width="80" />
          <el-table-column prop="rejectedQty" label="拒收" width="80" />
          <el-table-column prop="qualityCondition" label="质量状况" width="100" />
        </el-table>
      </template>
    </el-drawer>
  </div>
</template>
