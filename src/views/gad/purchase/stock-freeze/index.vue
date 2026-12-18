<script setup name="GadPurchaseStockFreeze" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  cancelStockFreeze,
  createStockFreeze,
  getStockFreeze,
  getStockFreezeActions,
  listStockFreezes,
  releaseStockFreeze
} from '@/api/gad/purchase/stock-freeze'
import { listItemOptions } from '@/api/gad/purchase/item'
import type { SupplyItem } from '@/types/gad/purchase/item'
import type {
  Id,
  StockFreezeActionCode,
  StockFreezeSourceType,
  StockFreezeStatus,
  StockFreezeUpsertPayload,
  StockFreezeVO
} from '@/types/gad/purchase/stock-freeze'
import {
  STOCK_FREEZE_SOURCE_TYPE_OPTIONS,
  STOCK_FREEZE_STATUS_OPTIONS,
  stockFreezeSourceTypeLabel,
  stockFreezeStatusLabel,
  stockFreezeStatusTagType
} from '@/types/gad/purchase/stock-freeze'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.6 库存冻结页（menu: gad/purchase/stock-freeze/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:stock:freeze:list',
  query: 'gad:supply:stock:freeze:query',
  add: 'gad:supply:stock:freeze:add',
  release: 'gad:supply:stock:freeze:release',
  cancel: 'gad:supply:stock:freeze:cancel'
} as const

const ACTION_PERMISSIONS: Record<StockFreezeActionCode, string> = {
  VIEW: PERM.query,
  RELEASE: PERM.release,
  CANCEL: PERM.cancel
}

const ACTION_LABELS: Record<StockFreezeActionCode, string> = {
  VIEW: '详情',
  RELEASE: '解冻',
  CANCEL: '取消冻结'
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

const query = reactive<{
  pageNum: number
  pageSize: number
  status: StockFreezeStatus | ''
  sourceType: StockFreezeSourceType | ''
  itemId: string
  locationId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  sourceType: '',
  itemId: '',
  locationId: '',
  keyword: ''
})
const dateRange = ref<[string, string] | null>(null)

const loading = ref(false)
const rows = ref<StockFreezeVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi(Object.values(ACTION_PERMISSIONS)))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listStockFreezes({
      companyId: companyKey.value,
      status: query.status || undefined,
      sourceType: query.sourceType || undefined,
      itemId: query.itemId.trim() || undefined,
      locationId: query.locationId.trim() || undefined,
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
  query.sourceType = ''
  query.itemId = ''
  query.locationId = ''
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

function canRow(row: StockFreezeVO, code: StockFreezeActionCode): boolean {
  return (row.availableActions ?? []).includes(code) && checkPermi([ACTION_PERMISSIONS[code]])
}

function visibleActions(row: StockFreezeVO): StockFreezeActionCode[] {
  return (row.availableActions ?? []).filter(
    (code: StockFreezeActionCode) => code !== 'VIEW' && canRow(row, code)
  )
}

const actionBusy = ref('')

async function runAction(row: StockFreezeVO, code: StockFreezeActionCode): Promise<void> {
  if (actionBusy.value !== '') return
  if (code === 'VIEW') {
    await openDetail(row.id)
    return
  }
  const companyId = companyKey.value
  actionBusy.value = `${row.id}:${code}`
  try {
    if (code === 'RELEASE') {
      const { value } = await ElMessageBox.prompt(`解冻 ${row.freezeNo}，解冻原因必填（解冻人不得为冻结人）。`, '解冻', {
        inputType: 'textarea',
        inputPlaceholder: '解冻原因（必填）',
        inputValidator: requiredTextValidator('解冻原因')
      })
      await releaseStockFreeze(row.id, companyId, String(value ?? '').trim())
    } else if (code === 'CANCEL') {
      const { value } = await ElMessageBox.prompt(`取消冻结记录 ${row.freezeNo}（仅冻结人本人可取消），取消原因必填。`, '取消冻结', {
        inputType: 'textarea',
        inputPlaceholder: '取消原因（必填）',
        inputValidator: requiredTextValidator('取消原因')
      })
      await cancelStockFreeze(row.id, companyId, String(value ?? '').trim())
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

// ---------------------------------------------------------------- 新增冻结

const createVisible = ref(false)
const creating = ref(false)
const itemLoading = ref(false)
const itemOptions = ref<SupplyItem[]>([])

const createForm = reactive<{
  itemId: string
  locationId: string
  lotNo: string
  freezeQty: string
  sourceType: StockFreezeSourceType
  sourceBusinessId: string
  freezeReason: string
}>({
  itemId: '',
  locationId: '',
  lotNo: '',
  freezeQty: '',
  sourceType: 'MANUAL',
  sourceBusinessId: '',
  freezeReason: ''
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

function openCreate(): void {
  if (companyKey.value === '') return
  Object.assign(createForm, {
    itemId: '',
    locationId: '',
    lotNo: '',
    freezeQty: '',
    sourceType: 'MANUAL' as StockFreezeSourceType,
    sourceBusinessId: '',
    freezeReason: ''
  })
  createVisible.value = true
  void searchItems('')
}

function validateCreateForm(): string {
  if (createForm.itemId.trim() === '') return '请选择物品'
  if (!DIGITS_PATTERN.test(createForm.locationId.trim())) return '请填写仓位 ID（数字）'
  if (!isPositiveDecimal(createForm.freezeQty)) return '冻结数量必须为大于 0 的数字'
  if (createForm.lotNo.trim().length > 64) return '批次号最多 64 字符'
  if (createForm.sourceBusinessId.trim() !== '' && !DIGITS_PATTERN.test(createForm.sourceBusinessId.trim())) {
    return '来源业务单据 ID 必须为数字'
  }
  if (createForm.freezeReason.trim() === '') return '请填写冻结原因'
  if (createForm.freezeReason.trim().length > 500) return '冻结原因最多 500 字符'
  return ''
}

async function saveFreeze(): Promise<void> {
  if (creating.value) return
  const invalid = validateCreateForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const payload: StockFreezeUpsertPayload = {
    companyId: companyKey.value,
    itemId: createForm.itemId.trim(),
    locationId: createForm.locationId.trim(),
    lotNo: createForm.lotNo.trim() || null,
    freezeQty: createForm.freezeQty.trim(),
    sourceType: createForm.sourceType,
    sourceBusinessId: createForm.sourceBusinessId.trim() || null,
    freezeReason: createForm.freezeReason.trim()
  }
  creating.value = true
  try {
    await createStockFreeze(payload)
    ElMessage.success('库存冻结已创建')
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
const detail = ref<StockFreezeVO | null>(null)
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
      getStockFreeze(id, companyKey.value),
      getStockFreezeActions(id, companyKey.value)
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
  <div class="app-container purchase-stock-freeze">

    <el-form :inline="true" :model="query" class="sf__filters" @submit.prevent>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
          <el-option
            v-for="option in STOCK_FREEZE_STATUS_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="来源类型">
        <el-select v-model="query.sourceType" clearable placeholder="全部" style="width: 130px">
          <el-option
            v-for="option in STOCK_FREEZE_SOURCE_TYPE_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="冻结单号/原因" style="width: 160px" />
      </el-form-item>
      <el-form-item label="物品">
        <el-input v-model="query.itemId" clearable placeholder="物品 ID" style="width: 110px" />
      </el-form-item>
      <el-form-item label="仓位">
        <GadRefInput v-model="query.locationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择仓位" style="width: 110px" />
      </el-form-item>
      <el-form-item label="冻结时间">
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

    <el-row :gutter="10" class="sf__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增冻结
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column prop="freezeNo" label="冻结单号" min-width="170" show-overflow-tooltip />
      <el-table-column label="物品" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">{{ row.itemCode }} {{ row.itemName }}</template>
      </el-table-column>
      <el-table-column prop="locationId" label="仓位" width="90"><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
      <el-table-column label="批次" width="110">
        <template #default="{ row }">{{ row.lotNo || '—' }}</template>
      </el-table-column>
      <el-table-column prop="freezeQty" label="冻结数量" width="100" align="right" />
      <el-table-column label="来源类型" width="100">
        <template #default="{ row }">{{ stockFreezeSourceTypeLabel(row.sourceType) }}</template>
      </el-table-column>
      <el-table-column prop="freezeReason" label="冻结原因" min-width="160" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="stockFreezeStatusTagType(row.status)" size="small">
            {{ stockFreezeStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="冻结时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.frozenAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="220" fixed="right">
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
            :type="code === 'CANCEL' ? 'danger' : 'primary'"
            :disabled="actionBusy !== ''"
            @click="runAction(row, code)"
          >
            {{ ACTION_LABELS[code] }}
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无冻结记录" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="sf__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新增冻结 -->
    <el-dialog v-model="createVisible" title="新增库存冻结" width="680px" :close-on-click-modal="false">
      <el-form label-width="110px">
        <el-form-item label="物品" required>
          <el-select
            v-model="createForm.itemId"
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
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="仓位 ID" required>
              <GadRefInput v-model="createForm.locationId" kind="location" domain-code="WAREHOUSE" :company-id="companyKey" clearable placeholder="请选择仓位 ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="批次号">
              <el-input v-model="createForm.lotNo" maxlength="64" placeholder="无批次留空" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="冻结数量" required>
              <el-input v-model="createForm.freezeQty" placeholder="大于 0 的数字" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源类型" required>
              <el-select v-model="createForm.sourceType" style="width: 100%">
                <el-option
                  v-for="option in STOCK_FREEZE_SOURCE_TYPE_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来源单据 ID">
          <el-input v-model="createForm.sourceBusinessId" maxlength="20" placeholder="选填（数字）" />
        </el-form-item>
        <el-form-item label="冻结原因" required>
          <el-input
            v-model="createForm.freezeReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="冻结原因必填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="saveFreeze">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="`冻结详情 - ${detail?.freezeNo ?? ''}`" size="640px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="冻结单号">{{ detail.freezeNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="stockFreezeStatusTagType(detail.status)" size="small">
                {{ stockFreezeStatusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="物品编码">{{ detail.itemCode || '—' }}</el-descriptions-item>
            <el-descriptions-item label="物品名称">{{ detail.itemName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="物品 ID">{{ detail.itemId }}</el-descriptions-item>
            <el-descriptions-item label="仓位"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="批次">{{ detail.lotNo || '—' }}</el-descriptions-item>
            <el-descriptions-item label="冻结数量">{{ detail.freezeQty || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来源类型">{{ stockFreezeSourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
            <el-descriptions-item label="来源单据 ID">{{ detail.sourceBusinessId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="冻结原因" :span="2">{{ detail.freezeReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="冻结人"><GadRefLabel kind="person" :value="detail.frozenBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="冻结时间">{{ formatDateTime(detail.frozenAt) }}</el-descriptions-item>
            <el-descriptions-item label="解冻人"><GadRefLabel kind="person" :value="detail.releasedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="解冻时间">{{ formatDateTime(detail.releasedAt) }}</el-descriptions-item>
            <el-descriptions-item label="解冻/取消原因" :span="2">{{ detail.releaseReason || '—' }}</el-descriptions-item>
            <el-descriptions-item label="审核人"><GadRefLabel kind="person" :value="detail.reviewerId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="审核时间">{{ formatDateTime(detail.reviewedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-stock-freeze {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sf__filters {
  margin-top: 0;
}

.sf__toolbar {
  margin-bottom: 8px;
}

.sf__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
