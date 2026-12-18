<script setup name="GadPurchaseStockScrap" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  approveStockScrap,
  cancelStockScrap,
  createStockScrap,
  disposeStockScrap,
  getStockScrap,
  getStockScrapActions,
  listStockScraps,
  rejectStockScrap,
  removeStockScrap,
  submitStockScrap,
  updateStockScrap
} from '@/api/gad/purchase/stock-scrap'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type {
  Id,
  StockScrapActionCode,
  StockScrapDisposalMethod,
  StockScrapLineInput,
  StockScrapLineVO,
  StockScrapStatus,
  StockScrapUpsertPayload,
  StockScrapVO
} from '@/types/gad/purchase/stock-scrap'
import {
  STOCK_SCRAP_DISPOSAL_METHOD_OPTIONS,
  STOCK_SCRAP_STATUS_OPTIONS,
  stockScrapDisposalMethodLabel,
  stockScrapStatusLabel,
  stockScrapStatusTagType
} from '@/types/gad/purchase/stock-scrap'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.7 库存报废页（menu: gad/purchase/stock-scrap/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:scrap:list',
  query: 'gad:supply:stock:scrap:query',
  add: 'gad:supply:stock:scrap:add',
  review: 'gad:supply:stock:scrap:review',
  dispose: 'gad:supply:stock:scrap:dispose',
  cancel: 'gad:supply:stock:scrap:cancel'
} as const

const ACTION_PERMISSIONS: Record<StockScrapActionCode, string> = {
  VIEW: PERM.query,
  EDIT: PERM.add,
  SUBMIT: PERM.add,
  CONFIRM: PERM.review,
  REJECT: PERM.review,
  DISPOSE: PERM.dispose,
  CANCEL: PERM.cancel,
  REMOVE: PERM.add
}

const ACTION_LABELS: Record<StockScrapActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  CONFIRM: '审批通过',
  REJECT: '驳回',
  DISPOSE: '处置',
  CANCEL: '取消',
  REMOVE: '删除'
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

function formatDateTimeInput(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 19)
}

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockScrapStatus | ''
  applicantId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  applicantId: '',
  keyword: ''
})
const dateRange = ref<[string, string] | null>(null)

const loading = ref(false)
const rows = ref<StockScrapVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockScraps({
      companyId: companyKey.value,
      status: query.status || undefined,
      applicantId: query.applicantId.trim() || undefined,
      keyword: query.keyword.trim() || undefined,
      beginDate: dateRange.value?.[0],
      endDate: dateRange.value?.[1],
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
  query.applicantId = ''
  query.keyword = ''
  dateRange.value = null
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

function canRow(row: StockScrapVO, code: StockScrapActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockScrapVO): StockScrapActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockScrapActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockScrapVO, code: StockScrapActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  if (code === 'EDIT') {
    await openEdit(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'SUBMIT') {
      await ElMessageBox.confirm(`提交报废单 ${row.scrapNo}？提交后进入审批。`, '提交确认', {
        confirmButtonText: '提交',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await submitStockScrap(row.id, companyId)
    } else if (code === 'CONFIRM') {
      const { value } = await ElMessageBox.prompt(`审批通过报废单 ${row.scrapNo}，审批意见选填。`, '审批通过', {
        inputType: 'textarea',
        inputPlaceholder: '审批意见（选填）',
        inputValidator: optionalTextValidator('审批意见')
      })
      await approveStockScrap(row.id, companyId, String(value ?? '').trim() || undefined)
    } else if (code === 'REJECT') {
      const { value } = await ElMessageBox.prompt(`驳回报废单 ${row.scrapNo}，驳回原因必填。`, '驳回', {
        inputType: 'textarea',
        inputPlaceholder: '驳回原因（必填）',
        inputValidator: requiredTextValidator('驳回原因')
      })
      await rejectStockScrap(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'DISPOSE') {
      await ElMessageBox.confirm(
        `处置报废单 ${row.scrapNo}？将扣减冻结数量并写入报废出库流水，确认执行？`,
        '处置确认',
        { confirmButtonText: '处置', cancelButtonText: '取消', type: 'warning' }
      )
      await disposeStockScrap(row.id, companyId)
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消报废单 ${row.scrapNo}，取消原因必填。`, '取消报废单', {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: requiredTextValidator('取消原因')
      })
      await cancelStockScrap(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'REMOVE') {
      await ElMessageBox.confirm(`删除草稿报废单 ${row.scrapNo}？`, '删除确认', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
      await removeStockScrap(row.id, companyId)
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

// ---------------------------------------------------------------- 新建 / 编辑

interface ScrapLineForm {
  itemId: string
  locationId: string
  lotNo: string
  scrapQty: string
  reasonDetail: string
}

const editVisible = ref(false)
const editMode = ref<'create' | 'edit'>('create')
const editId = ref<Id>('')
const saving = ref(false)
const itemLoading = ref(false)
const itemOptions = ref<SupplyItem[]>([])

const editForm = reactive<{
  scrapDate: string
  applicantId: string
  scrapReason: string
  disposalMethod: StockScrapDisposalMethod
  remark: string
  lines: ScrapLineForm[]
}>({
  scrapDate: '',
  applicantId: '',
  scrapReason: '',
  disposalMethod: 'DISCARD',
  remark: '',
  lines: []
})

async function searchItems(keyword: string): Promise<void> {
  if (companyKey.value === '') return
  itemLoading.value = true
  try {
    itemOptions.value = await listItemOptions({ companyId: companyKey.value, keyword, limit: 50 })
  } catch {
    itemOptions.value = []
  } finally {
    itemLoading.value = false
  }
}

function mergeLineItemOptions(lines: StockScrapLineVO[]): void {
  const merged = [...itemOptions.value]
  for (const line of lines) {
    if (line.itemId && !merged.some((item: SupplyItem) => item.id === line.itemId)) {
      merged.push({
        id: line.itemId,
        companyId: companyKey.value,
        categoryId: '',
        itemCode: line.itemCode ?? line.itemId,
        itemName: line.itemName ?? '',
        status: 'ACTIVE'
      })
    }
  }
  itemOptions.value = merged
}

function openCreate(): void {
  if (companyKey.value === '') return
  editMode.value = 'create'
  editId.value = ''
  Object.assign(editForm, {
    scrapDate: '',
    applicantId: '',
    scrapReason: '',
    disposalMethod: 'DISCARD' as StockScrapDisposalMethod,
    remark: '',
    lines: [{ itemId: '', locationId: '', lotNo: '', scrapQty: '', reasonDetail: '' }]
  })
  editVisible.value = true
  void searchItems('')
}

async function openEdit(id: Id): Promise<void> {
  if (companyKey.value === '') return
  actionBusy.value = `${id}:EDIT`
  try {
    const detail = await getStockScrap(id, companyKey.value)
    editMode.value = 'edit'
    editId.value = detail.id
    Object.assign(editForm, {
      scrapDate: formatDateTimeInput(detail.scrapDate),
      applicantId: detail.applicantId ?? '',
      scrapReason: detail.scrapReason ?? '',
      disposalMethod: detail.disposalMethod ?? 'DISCARD',
      remark: detail.remark ?? '',
      lines: (detail.lines ?? []).map((line: StockScrapLineVO) => ({
        itemId: line.itemId,
        locationId: line.locationId ?? '',
        lotNo: line.lotNo ?? '',
        scrapQty: line.scrapQty ?? '',
        reasonDetail: line.reasonDetail ?? ''
      }))
    })
    await searchItems('')
    mergeLineItemOptions(detail.lines ?? [])
    editVisible.value = true
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = ''
  }
}

function addLine(): void {
  if (editForm.lines.length >= 100) {
    ElMessage.warning('报废明细最多 100 行')
    return
  }
  editForm.lines.push({ itemId: '', locationId: '', lotNo: '', scrapQty: '', reasonDetail: '' })
}

function removeLine(index: number): void {
  editForm.lines.splice(index, 1)
}

function validateScrapForm(): string {
  if (editForm.applicantId.trim() !== '' && !DIGITS_PATTERN.test(editForm.applicantId.trim())) {
    return '申请人 ID 必须为数字'
  }
  if (editForm.scrapReason.trim() === '') return '请填写报废原因'
  if (editForm.scrapReason.trim().length > 500) return '报废原因最多 500 字符'
  if (editForm.remark.trim().length > 500) return '备注最多 500 字符'
  if (editForm.lines.length === 0) return '请至少填写一行报废明细'
  if (editForm.lines.length > 100) return '报废明细最多 100 行'
  for (let index = 0; index < editForm.lines.length; index += 1) {
    const line = editForm.lines[index]
    const lineNo = index + 1
    if (line.itemId.trim() === '') return `第 ${lineNo} 行缺少物品`
    if (!DIGITS_PATTERN.test(line.locationId.trim())) return `第 ${lineNo} 行请填写仓位 ID（数字）`
    if (!isPositiveDecimal(line.scrapQty)) return `第 ${lineNo} 行报废数量必须为大于 0 的数字`
    if (line.lotNo.trim().length > 64) return `第 ${lineNo} 行批次号最多 64 字符`
    if (line.reasonDetail.trim().length > 300) return `第 ${lineNo} 行原因说明最多 300 字符`
  }
  return ''
}

async function saveScrap(): Promise<void> {
  if (saving.value) return
  const invalid = validateScrapForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const lines: StockScrapLineInput[] = editForm.lines.map((line: ScrapLineForm) => ({
    itemId: line.itemId.trim(),
    locationId: line.locationId.trim(),
    lotNo: line.lotNo.trim() || null,
    scrapQty: line.scrapQty.trim(),
    reasonDetail: line.reasonDetail.trim() || null
  }))
  const payload: StockScrapUpsertPayload = {
    companyId: companyKey.value,
    scrapDate: editForm.scrapDate.trim() || null,
    applicantId: editForm.applicantId.trim() || null,
    scrapReason: editForm.scrapReason.trim(),
    disposalMethod: editForm.disposalMethod,
    remark: editForm.remark.trim() || null,
    lines
  }
  saving.value = true
  try {
    if (editMode.value === 'create') {
      await createStockScrap(payload)
      ElMessage.success('报废单已创建（草稿）')
    } else {
      await updateStockScrap(editId.value, payload)
      ElMessage.success('报废单已保存')
    }
    editVisible.value = false
    await loadList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<StockScrapVO | null>(null)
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
      getStockScrap(id, companyKey.value),
      getStockScrapActions(id, companyKey.value)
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
  editVisible.value = false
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
  <div class="app-container purchase-stock-scrap">

    <el-form :inline="true" :model="query" class="ss__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_SCRAP_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="单号/原因" style="width: 160px" />
      </el-form-item>
      <el-form-item label="申请人">
        <GadRefInput v-model="query.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" style="width: 110px" />
      </el-form-item>
      <el-form-item label="报废日期">
        <el-date-picker
          v-model="dateRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 340px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="ss__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增报废单
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="scrapNo" label="报废单号" min-width="170" show-overflow-tooltip />
      <el-table-column label="报废日期" width="170">
        <template #default="{ row }">{{ formatDateTime(row.scrapDate) }}</template>
      </el-table-column>
      <el-table-column label="处置方式" width="100">
        <template #default="{ row }">{{ stockScrapDisposalMethodLabel(row.disposalMethod) }}</template>
      </el-table-column>
      <el-table-column prop="scrapReason" label="报废原因" min-width="160" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockScrapStatusTagType(row.status)" size="small">
            {{ stockScrapStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="审核结论" width="90" align="center">
        <template #default="{ row }">{{ reviewResultLabel(row.reviewResult) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="280" fixed="right">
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
            :type="code === 'CANCEL' || code === 'REJECT' || code === 'REMOVE' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无报废单" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="ss__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新建 / 编辑报废单 -->
    <el-dialog
      v-model="editVisible"
      :title="editMode === 'create' ? '新增报废单' : '编辑报废单'"
      width="1000px"
      :close-on-click-modal="false"
    >
      <el-form label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="报废日期">
              <el-date-picker
                v-model="editForm.scrapDate"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空默认当前时间"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="申请人">
              <GadRefInput v-model="editForm.applicantId" kind="user" :company-id="companyKey" clearable placeholder="请选择申请人" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="处置方式" required>
              <el-select v-model="editForm.disposalMethod" style="width: 100%">
                <el-option
                  v-for="option in STOCK_SCRAP_DISPOSAL_METHOD_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="报废原因" required>
          <el-input
            v-model="editForm.scrapReason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="报废原因必填"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="报废明细" required>
          <el-table :data="editForm.lines" border size="small">
            <el-table-column label="物品" min-width="210">
              <template #default="{ row }">
                <el-select
                  v-model="row.itemId"
                  filterable
                  remote
                  :remote-method="searchItems"
                  :loading="itemLoading"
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
            <el-table-column label="仓位 ID" width="105">
              <template #default="{ row }">
                <GadRefInput v-model="row.locationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择仓位 ID" />
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="120">
              <template #default="{ row }">
                <el-input v-model="row.lotNo" maxlength="64" placeholder="无批次留空" />
              </template>
            </el-table-column>
            <el-table-column label="报废数量" width="115">
              <template #default="{ row }">
                <el-input v-model="row.scrapQty" placeholder="大于 0 的数字" />
              </template>
            </el-table-column>
            <el-table-column label="原因说明" min-width="140">
              <template #default="{ row }">
                <el-input v-model="row.reasonDetail" maxlength="300" placeholder="选填" />
              </template>
            </el-table-column>
            <el-table-column width="70" align="center">
              <template #default="{ $index }">
                <el-button link type="danger" @click="removeLine($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-button size="small" style="margin-top: 8px" :disabled="editForm.lines.length >= 100" @click="addLine">
            添加明细行
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveScrap">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`报废单详情 - ${detail?.scrapNo ?? ''}`" size="760px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border class="ss__desc">
            <el-descriptions-item label="报废单号">{{ detail.scrapNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockScrapStatusTagType(detail.status)" size="small">
                {{ stockScrapStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="报废日期">{{ formatDateTime(detail.scrapDate) }}</el-descriptions-item>
            <el-descriptions-item label="申请人"><GadRefLabel kind="person" :value="detail.applicantId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="处置方式">{{ stockScrapDisposalMethodLabel(detail.disposalMethod) }}</el-descriptions-item>
            <el-descriptions-item label="审核结论">{{ reviewResultLabel(detail.reviewResult) }}</el-descriptions-item>
            <el-descriptions-item label="报废原因" :span="2">{{ detail.scrapReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="审核意见" :span="2">{{ detail.reviewComment || '—' }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDateTime(detail.submittedAt) }}</el-descriptions-item>
            <el-descriptions-item label="处置时间">{{ formatDateTime(detail.confirmedAt) }}</el-descriptions-item>
            <el-descriptions-item label="处置人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>
          <el-table :data="detail.lines || []" border size="small">
            <el-table-column prop="lineNo" label="行号" width="60" align="center" />
            <el-table-column prop="itemCode" label="物品编码" width="130" />
            <el-table-column prop="itemName" label="物品名称" min-width="140" show-overflow-tooltip />
            <el-table-column prop="locationId" label="仓位" width="85"><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
            <el-table-column prop="lotNo" label="批次" width="110" />
            <el-table-column prop="unitCode" label="单位" width="70" />
            <el-table-column prop="scrapQty" label="报废数量" width="95" />
            <el-table-column prop="unitCost" label="单位成本" width="95" />
            <el-table-column prop="scrapAmount" label="报废金额" width="100" />
            <el-table-column label="原因说明" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.reasonDetail || '—' }}</template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-scrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ss__filters {
  margin-top: 0;
}

.ss__toolbar {
  margin-bottom: 8px;
}

.ss__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.ss__desc {
  margin-bottom: 12px;
}
</style>
