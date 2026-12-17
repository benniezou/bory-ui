<script setup name="GadPurchaseOrderLink" lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  createOrderLink,
  getOrderLink,
  listOrderLinks,
  removeOrderLink
} from '@/api/gad/purchase/order-link'
import type {
  Id,
  PurchaseOrderLinkUpsertPayload,
  PurchaseOrderLinkVO
} from '@/types/gad/purchase/order-link'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-02.2.12 采购订单关联页（menu: gad/purchase/order-link/index）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:supply:order-link:list',
  query: 'gad:supply:order-link:query',
  add: 'gad:supply:order-link:add',
  remove: 'gad:supply:order-link:remove'
} as const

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

const query = reactive<{
  pageNum: number
  pageSize: number
  requestId: string
  purchaseOrderId: string
  keyword: string
}>({
  pageNum: 1,
  pageSize: 10,
  requestId: '',
  purchaseOrderId: '',
  keyword: ''
})

const loading = ref(false)
const rows = ref<PurchaseOrderLinkVO[]>([])
const total = ref(0)
let listSeq = 0

const canUseActionColumn = computed<boolean>(() => checkPermi([PERM.query, PERM.remove]))

async function loadList(): Promise<void> {
  if (companyKey.value === '') return
  const seq = listSeq + 1
  listSeq = seq
  loading.value = true
  try {
    const page = await listOrderLinks({
      companyId: companyKey.value,
      requestId: query.requestId.trim() || undefined,
      purchaseOrderId: query.purchaseOrderId.trim() || undefined,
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
  query.requestId = ''
  query.purchaseOrderId = ''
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

const actionBusy = ref('')

async function handleRemove(row: PurchaseOrderLinkVO): Promise<void> {
  if (actionBusy.value !== '') return
  actionBusy.value = `${row.id}:REMOVE`
  try {
    await ElMessageBox.confirm(
      `移除请购行 ${row.requestLineId ?? '—'} 与采购订单 ${row.purchaseOrderNo || row.purchaseOrderId || '—'} 的关联？`,
      '移除关联',
      { confirmButtonText: '移除', cancelButtonText: '取消', type: 'warning' }
    )
    await removeOrderLink(row.id, companyKey.value)
    ElMessage.success('关联已移除')
    await loadList()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    await loadList()
  } finally {
    actionBusy.value = ''
  }
}

// ---------------------------------------------------------------- 新增关联

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive<{
  requestId: string
  requestLineId: string
  purchaseOrderId: string
  purchaseOrderNo: string
  purchaseOrderLineId: string
  supplierId: string
  orderedQty: string
  orderStatus: string
  sourceEventId: string
}>({
  requestId: '',
  requestLineId: '',
  purchaseOrderId: '',
  purchaseOrderNo: '',
  purchaseOrderLineId: '',
  supplierId: '',
  orderedQty: '',
  orderStatus: '',
  sourceEventId: ''
})

function openCreate(): void {
  if (companyKey.value === '') return
  Object.assign(createForm, {
    requestId: '',
    requestLineId: '',
    purchaseOrderId: '',
    purchaseOrderNo: '',
    purchaseOrderLineId: '',
    supplierId: '',
    orderedQty: '',
    orderStatus: '',
    sourceEventId: ''
  })
  createVisible.value = true
}

function validateCreateForm(): string {
  if (!DIGITS_PATTERN.test(createForm.requestId.trim())) return '请填写请购单 ID（数字）'
  if (!DIGITS_PATTERN.test(createForm.requestLineId.trim())) return '请填写请购行 ID（数字）'
  if (!DIGITS_PATTERN.test(createForm.purchaseOrderId.trim())) return '请填写采购订单 ID（数字）'
  if (!isPositiveDecimal(createForm.orderedQty)) return '关联订购数量必须为大于 0 的数字'
  if (createForm.purchaseOrderNo.trim().length > 64) return '采购订单编号最多 64 字符'
  if (createForm.purchaseOrderLineId.trim() !== '' && !DIGITS_PATTERN.test(createForm.purchaseOrderLineId.trim())) {
    return '采购订单行 ID 必须为数字'
  }
  if (createForm.supplierId.trim() !== '' && !DIGITS_PATTERN.test(createForm.supplierId.trim())) {
    return '供应商 ID 必须为数字'
  }
  if (createForm.orderStatus.trim().length > 32) return '订单状态最多 32 字符'
  if (createForm.sourceEventId.trim().length > 128) return '来源事件 ID 最多 128 字符'
  return ''
}

async function saveOrderLink(): Promise<void> {
  if (creating.value) return
  const invalid = validateCreateForm()
  if (invalid !== '') {
    ElMessage.warning(invalid)
    return
  }
  const payload: PurchaseOrderLinkUpsertPayload = {
    companyId: companyKey.value,
    requestId: createForm.requestId.trim(),
    requestLineId: createForm.requestLineId.trim(),
    purchaseOrderId: createForm.purchaseOrderId.trim(),
    purchaseOrderNo: createForm.purchaseOrderNo.trim() || null,
    purchaseOrderLineId: createForm.purchaseOrderLineId.trim() || null,
    supplierId: createForm.supplierId.trim() || null,
    orderedQty: createForm.orderedQty.trim(),
    orderStatus: createForm.orderStatus.trim() || null,
    sourceEventId: createForm.sourceEventId.trim() || null
  }
  creating.value = true
  try {
    await createOrderLink(payload)
    ElMessage.success('采购订单关联已创建')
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
const detail = ref<PurchaseOrderLinkVO | null>(null)
let detailSeq = 0

async function openDetail(id: Id): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailSeq + 1
  detailSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getOrderLink(id, companyKey.value)
    if (seq !== detailSeq) return
    detail.value = result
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

function textOrDash(value?: string | null): string {
  return value === undefined || value === null || value === '' ? '—' : value
}
</script>

<template>
  <div class="app-container purchase-order-link">
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      title="缺少公司上下文（companyId），采购订单关联查询与操作均不可用"
    />

    <el-form :inline="true" :model="query" class="ol__filters" @submit.prevent>
      <el-form-item label="请购单 ID">
        <el-input v-model="query.requestId" clearable placeholder="请购单 ID" style="width: 120px" />
      </el-form-item>
      <el-form-item label="采购订单 ID">
        <el-input v-model="query.purchaseOrderId" clearable placeholder="订单 ID" style="width: 120px" />
      </el-form-item>
      <el-form-item label="关键词">
        <el-input v-model="query.keyword" clearable placeholder="订单号/来源事件 ID" style="width: 180px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleSearch">查询</el-button>
        <el-button icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="ol__toolbar">
      <el-col :span="1.5">
        <el-button v-if="checkPermi([PERM.add])" type="primary" plain icon="Plus" @click="openCreate">
          新增关联
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" row-key="id" border>
      <el-table-column label="请购单号" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.requestNo || row.requestId || '—' }}</template>
      </el-table-column>
      <el-table-column label="请购行 ID" width="105">
        <template #default="{ row }">{{ row.requestLineId || '—' }}</template>
      </el-table-column>
      <el-table-column label="采购订单号" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.purchaseOrderNo || '—' }}</template>
      </el-table-column>
      <el-table-column label="订单 ID" width="90">
        <template #default="{ row }">{{ row.purchaseOrderId || '—' }}</template>
      </el-table-column>
      <el-table-column label="订单行 ID" width="100">
        <template #default="{ row }">{{ textOrDash(row.purchaseOrderLineId) }}</template>
      </el-table-column>
      <el-table-column label="供应商" width="90">
        <template #default="{ row }">{{ textOrDash(row.supplierId) }}</template>
      </el-table-column>
      <el-table-column prop="orderedQty" label="关联数量" width="100" align="right" />
      <el-table-column label="订单状态" width="100">
        <template #default="{ row }">{{ textOrDash(row.orderStatus) }}</template>
      </el-table-column>
      <el-table-column label="来源事件 ID" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ textOrDash(row.sourceEventId) }}</template>
      </el-table-column>
      <el-table-column label="关联时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.linkedAt) }}</template>
      </el-table-column>
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column v-if="canUseActionColumn" label="操作" width="140" fixed="right">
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
            v-if="checkPermi([PERM.remove])"
            link
            type="danger"
            :disabled="actionBusy !== ''"
            @click="handleRemove(row)"
          >
            移除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty :image-size="72" description="暂无采购订单关联" />
      </template>
    </el-table>

    <el-pagination
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="ol__pagination"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />

    <!-- 新增关联 -->
    <el-dialog v-model="createVisible" title="新增采购订单关联" width="680px" :close-on-click-modal="false">
      <el-form label-width="120px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="请购单 ID" required>
              <el-input v-model="createForm.requestId" maxlength="20" placeholder="请购单 ID（数字）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="请购行 ID" required>
              <el-input v-model="createForm.requestLineId" maxlength="20" placeholder="请购行 ID（数字）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="采购订单 ID" required>
              <el-input v-model="createForm.purchaseOrderId" maxlength="20" placeholder="采购订单 ID（数字）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="采购订单行 ID">
              <el-input v-model="createForm.purchaseOrderLineId" maxlength="20" placeholder="选填（数字）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="采购订单编号">
              <el-input v-model="createForm.purchaseOrderNo" maxlength="64" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商 ID">
              <el-input v-model="createForm.supplierId" maxlength="20" placeholder="选填（数字）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="关联订购数量" required>
              <el-input v-model="createForm.orderedQty" placeholder="大于 0 的数字" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="订单状态">
              <el-input v-model="createForm.orderStatus" maxlength="32" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="来源事件 ID">
          <el-input v-model="createForm.sourceEventId" maxlength="128" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="saveOrderLink">保存</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="采购订单关联详情" size="640px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="请购单号">{{ textOrDash(detail.requestNo) }}</el-descriptions-item>
            <el-descriptions-item label="请购单 ID">{{ detail.requestId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="请购行 ID">{{ detail.requestLineId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="采购订单 ID">{{ detail.purchaseOrderId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="采购订单编号">{{ textOrDash(detail.purchaseOrderNo) }}</el-descriptions-item>
            <el-descriptions-item label="采购订单行 ID">{{ textOrDash(detail.purchaseOrderLineId) }}</el-descriptions-item>
            <el-descriptions-item label="供应商 ID">{{ textOrDash(detail.supplierId) }}</el-descriptions-item>
            <el-descriptions-item label="关联订购数量">{{ detail.orderedQty || '—' }}</el-descriptions-item>
            <el-descriptions-item label="订单状态">{{ textOrDash(detail.orderStatus) }}</el-descriptions-item>
            <el-descriptions-item label="来源事件 ID">{{ textOrDash(detail.sourceEventId) }}</el-descriptions-item>
            <el-descriptions-item label="关联时间">{{ formatDateTime(detail.linkedAt) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.purchase-order-link {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ol__filters {
  margin-top: 0;
}

.ol__toolbar {
  margin-bottom: 8px;
}

.ol__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}
</style>
