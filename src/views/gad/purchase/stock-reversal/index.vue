<script setup name="GadPurchaseStockReversal" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveStockReversal,
  cancelStockReversal,
  createStockReversal,
  getStockReversal,
  getStockReversalActions,
  listStockReversals,
  postStockReversal,
  rejectStockReversal,
  submitStockReversal
} from '@/api/gad/purchase/stock-reversal'
import type {
  Id,
  StockReversalActionCode,
  StockReversalStatus,
  StockReversalUpsertPayload,
  StockReversalVO
} from '@/types/gad/purchase/stock-reversal'
import {
  STOCK_REVERSAL_STATUS_OPTIONS,
  stockReversalStatusLabel,
  stockReversalStatusTagType,
  stockReversalTypeLabel
} from '@/types/gad/purchase/stock-reversal'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.11 业务冲销页（menu: gad/purchase/stock-reversal/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:reversal:list',
  query: 'gad:supply:stock:reversal:query',
  add: 'gad:supply:stock:reversal:add',
  review: 'gad:supply:stock:reversal:review',
  post: 'gad:supply:stock:reversal:post',
  cancel: 'gad:supply:stock:reversal:cancel'
} as const

const ACTION_PERMISSIONS: Record<StockReversalActionCode, string> = {
  VIEW: PERM.query,
  SUBMIT: PERM.add,
  CONFIRM: PERM.review,
  REJECT: PERM.review,
  POST: PERM.post,
  CANCEL: PERM.cancel
}

const ACTION_LABELS: Record<StockReversalActionCode, string> = {
  VIEW: '详情',
  SUBMIT: '提交',
  CONFIRM: '审批通过',
  REJECT: '驳回',
  POST: '过账',
  CANCEL: '取消'
}

const DIGITS_PATTERN = /^\d+$/
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

function isPositiveDecimal(value: string): boolean {
  const text = value.trim()
  return DECIMAL_PATTERN.test(text) && Number(text) > 0
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  const message = normalized.message || '操作失败，请刷新后重试'
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function requiredTextValidator(label: string): (text: string) => true | string {
  return (text: string) => {
    const value = String(text ?? '').trim()
    if (value === '') return `${label}不能为空`
    if (value.length > 500) return `${label}最多 500 字符`
    return true
  }
}

function optionalTextValidator(label: string): (text: string) => true | string {
  return (text: string) => {
    const value = String(text ?? '').trim()
    return value.length <= 500 ? true : `${label}最多 500 字符`
  }
}

function reviewResultLabel(value?: string | null): string {
  if (value === 'APPROVED') return '通过'
  if (value === 'REJECTED') return '驳回'
  return value || '—'
}

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockReversalStatus | ''
  originalType: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  originalType: '',
  keyword: ''
})

const loading = ref(false)
const rows = ref<StockReversalVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockReversals({
      companyId: companyKey.value,
      status: query.status || undefined,
      originalType: query.originalType.trim() || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listSeq) return
    rows.value = page.rows
    total.value = page.total
  } catch (error) {
    if (seq !== listSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

function handleSearch(): void {
  query.pageNum = 1
  void loadList()
}

function handleReset(): void {
  query.pageNum = 1
  query.pageSize = 10
  query.status = ''
  query.originalType = ''
  query.keyword = ''
  void loadList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void loadList()
}

function handleCurrentChange(page: number): void {
  query.pageNum = page
  void loadList()
}

function canRow(row: StockReversalVO, code: StockReversalActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockReversalVO): StockReversalActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockReversalActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockReversalVO, code: StockReversalActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(`提交冲销单 ${row.reversalNo}？提交后进入审批。`, '提交确认', {
        confirmButtonText: '提交',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await submitStockReversal(row.id, companyId)
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(`审批通过冲销单 ${row.reversalNo}，审批意见选填。`, '审批通过', {
        inputType: 'textarea',
        inputPlaceholder: '审批意见（选填）',
        inputValidator: optionalTextValidator('审批意见')
      })
      await approveStockReversal(row.id, companyId, String(value ?? '').trim() || undefined)
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(`驳回冲销单 ${row.reversalNo}，驳回原因必填。`, '驳回', {
        inputType: 'textarea',
        inputPlaceholder: '驳回原因（必填）',
        inputValidator: requiredTextValidator('驳回原因')
      })
      await rejectStockReversal(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'POST') {
      await ElMessageBox.confirm(
        `过账冲销单 ${row.reversalNo}？将生成反向库存流水并回补库存，整笔冲销可能同步标记原业务单据为已冲销，确认执行？`,
        '过账确认',
        { confirmButtonText: '过账', cancelButtonText: '取消', type: 'warning' }
      )
      await postStockReversal(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消冲销单 ${row.reversalNo}，取消原因必填。`, '取消冲销单', {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: requiredTextValidator('取消原因')
      })
      await cancelStockReversal(row.id, companyId, String(value ?? '').trim())
    }
    ElMessage.success('操作成功')
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await loadList()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 新增冲销

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive<{
  originalTransactionId: string
  reversalQty: string
  reversalReason: string
}>({
  originalTransactionId: '',
  reversalQty: '',
  reversalReason: ''
})

function openCreate(): void {
  if (companyKey.value === '') return
  Object.assign(createForm, {
    originalTransactionId: '',
    reversalQty: '',
    reversalReason: ''
  })
  createVisible.value = true
}

function validateCreateForm(): string {
  if (!DIGITS_PATTERN.test(createForm.originalTransactionId.trim())) {
    return '请填写原库存流水 ID（数字）'
  }
  if (createForm.reversalQty.trim() !== '' && !isPositiveDecimal(createForm.reversalQty)) {
    return '冲销数量必须为大于 0 的数字（留空表示整笔冲销）'
  }
  if (createForm.reversalReason.trim() === '') return '请填写冲销原因'
  if (createForm.reversalReason.trim().length > 500) return '冲销原因最多 500 字符'
  return ''
}

async function saveReversal(): Promise<void> {
  if (creating.value) return
  const invalid = validateCreateForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const payload: StockReversalUpsertPayload = {
    companyId: companyKey.value,
    originalTransactionId: createForm.originalTransactionId.trim(),
    reversalQty: createForm.reversalQty.trim() || null,
    reversalReason: createForm.reversalReason.trim()
  }
  creating.value = true
  try {
    await createStockReversal(payload)
    ElMessage.success('冲销单已创建（草稿）')
    createVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    creating.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockReversalVO | null>(null)
let detailSeq = 0

async function openDetail(id: Id): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailSeq + 1
  detailSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const [result, actions] = await Promise.all([
      getStockReversal(id, companyKey.value),
      getStockReversalActions(id, companyKey.value)
    ])
    if (seq !== detailSeq) return
    detail.value = { ...result, availableActions: actions }
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailSeq) detailLoading.value = false
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listSeq += 1
  detailSeq += 1
  detailVisible.value = false
  detail.value = null
  createVisible.value = false
  actionBusy.value = ''
  query.pageNum = 1
  rows.value = []
  total.value = 0
  if (value !== '') void loadList()
})

onMounted(() => {
  if (companyKey.value !== '') void loadList()
})
</script>

<template>
  <div class="app-container purchase-stock-reversal">

    <el-form :inline="true" :model="query" class="sr__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_REVERSAL_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="原业务类型">
        <el-input v-model="query.originalType" clearable placeholder="如 ISSUE/TRANSFER" style="width: 170px" />
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="冲销单号/原因" style="width: 160px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="sr__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增冲销
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="reversalNo" label="冲销单号" min-width="170" show-overflow-tooltip />
      <el-table-column label="原业务类型" width="110">
        <template #default="{ row }">{{ row.originalType || '—' }}</template>
      </el-table-column>
      <el-table-column label="原业务单据" width="110">
        <template #default="{ row }">{{ row.originalBusinessId || '—' }}</template>
      </el-table-column>
      <el-table-column label="原流水 ID" width="110">
        <template #default="{ row }">{{ row.originalTransactionId || '—' }}</template>
      </el-table-column>
      <el-table-column label="冲销类型" width="100">
        <template #default="{ row }">{{ stockReversalTypeLabel(row.reversalType) }}</template>
      </el-table-column>
      <el-table-column prop="reversalQty" label="冲销数量" width="100" align="right" />
      <el-table-column prop="reversalReason" label="冲销原因" min-width="160" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockReversalStatusTagType(row.status)" size="small">
            {{ stockReversalStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核结论" width="90" align="center">
        <template #default="{ row }">{{ reviewResultLabel(row.reviewResult) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="240" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="checkPermi([PERM.query])"
            link
            type="primary"
            :disabled="actionBusy !== ''"
            @click="openDetail(row.id)"
          >
            详情
          </el-button>
          <el-button
            v-for="code in visibleActions(row)"
            :key="code"
            link
            :type="code === 'CANCEL' || code === 'REJECT' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无冲销单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sr__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新增冲销 -->
    <el-dialog v-model="createVisible" title="新增业务冲销" width="600px" :close-on-click-modal="false">
      <el-form label-width="120px">
        <el-form-item label="原库存流水 ID" required>
          <el-input v-model="createForm.originalTransactionId" maxlength="20" placeholder="原库存流水 ID（数字）" />
        </el-form-item>
        <el-form-item label="冲销数量">
          <el-input
            v-model="createForm.reversalQty"
            placeholder="留空表示整笔冲销原流水数量"
          />
        </el-form-item>
        <el-form-item label="冲销原因" required>
          <el-input
            v-model="createForm.reversalReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="冲销原因必填"
          />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="冲销数量留空或等于原流水数量时为整笔冲销，小于原流水数量时为部分冲销；同一原流水不可存在多条未取消的冲销单。"
        />
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="saveReversal">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`冲销详情 - ${detail?.reversalNo ?? ''}`" size="640px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="冲销单号">{{ detail.reversalNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockReversalStatusTagType(detail.status)" size="small">
                {{ stockReversalStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="原业务类型">{{ detail.originalType || '—' }}</el-descriptions-item>
            <el-descriptions-item label="原业务单据 ID">{{ detail.originalBusinessId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="原业务行 ID">{{ detail.originalLineId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="原流水 ID">{{ detail.originalTransactionId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="冲销类型">{{ stockReversalTypeLabel(detail.reversalType) }}</el-descriptions-item>
            <el-descriptions-item label="冲销数量">{{ detail.reversalQty || '—' }}</el-descriptions-item>
            <el-descriptions-item label="冲销原因" :span="2">{{ detail.reversalReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核结论">{{ reviewResultLabel(detail.reviewResult) }}</el-descriptions-item>
            <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
            <el-descriptions-item label="过账时间">{{ formatDateTime(detail.postedAt) }}</el-descriptions-item>
            <el-descriptions-item label="冲销流水 ID">{{ detail.reversalTransactionId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-reversal {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sr__filters {
  margin-top: 0;
}

.sr__toolbar {
  margin-bottom: 8px;
}

.sr__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
