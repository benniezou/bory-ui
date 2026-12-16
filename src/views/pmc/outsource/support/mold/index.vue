<script setup lang="ts" name="OutsourceMold">
/**
 * 委外模具流转
 *
 * - 先选订单，再按 getOrder().molds 展示模具台账（累计模次/寿命进度）
 * - 借出仅公司模具且状态为厂内/已归还，且该模具最新流转不是 OUT（服务端同口径）
 * - 归还按「该模具最新一笔 OUT」提交；流转历史展示借出前/归还后模次
 */
import type { OsOrder, OsOrderMold } from '@/types/api/pmc/outsource/order/order'
import type { OsMoldTransfer } from '@/types/api/pmc/outsource/support/mold'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { getOrder, listOrder } from '@/api/pmc/outsource/order/order'
import { listMoldTransfer, returnMold } from '@/api/pmc/outsource/support/mold'
import { listSupplierOptions } from '@/api/erp/supplier/info'
import MoldTransferDialog from './components/MoldTransferDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_os_mold_owner, erp_os_mold_status, erp_os_mold_transfer_type } = useDict(
  'erp_os_mold_owner',
  'erp_os_mold_status',
  'erp_os_mold_transfer_type',
)

const orders = ref<OsOrder[]>([])
const supplierOptions = ref<Supplier[]>([])
const supplierId = ref<string | undefined>(undefined)
const orderId = ref<string | undefined>(undefined)
const orderInfo = ref<OsOrder | null>(null)
const molds = ref<OsOrderMold[]>([])
const orderLoading = ref(false)

const transfers = ref<OsMoldTransfer[]>([])
/** 该订单全量流转（不受历史表格分页影响，专用于判定未归还 OUT） */
const allTransfers = ref<OsMoldTransfer[]>([])
const transferLoading = ref(false)
const transferTotal = ref(0)
const transferType = ref<string | undefined>(undefined)
const transferDateRange = ref<[string, string] | null>(null)

const transferQuery = reactive({ pageNum: 1, pageSize: 10 })
const transferDialogRef = ref()

function loadSuppliers() {
  if (supplierOptions.value.length) return
  listSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
}

function loadOrders() {
  listOrder({ pageNum: 1, pageSize: 500, supplierId: supplierId.value || undefined })
    .then((res) => {
      orders.value = res.rows || []
      if (orderId.value && !orders.value.some((item: OsOrder) => item.id === orderId.value)) {
        orderId.value = undefined
        orderInfo.value = null
        molds.value = []
        transfers.value = []
        allTransfers.value = []
        transferTotal.value = 0
      }
    })
    .catch(() => {})
}

function loadOrder() {
  if (!orderId.value) {
    orderInfo.value = null
    molds.value = []
    transfers.value = []
    allTransfers.value = []
    transferTotal.value = 0
    return
  }
  // 切换订单先清空旧数据，避免流水异步返回前用上一订单的流转误判
  orderInfo.value = null
  molds.value = []
  transfers.value = []
  allTransfers.value = []
  transferTotal.value = 0
  orderLoading.value = true
  getOrder(orderId.value)
    .then((res) => {
      orderInfo.value = res.data?.order || null
      molds.value = res.data?.molds || []
      transferQuery.pageNum = 1
      loadAllTransfers()
      loadTransfers()
    })
    .finally(() => {
      orderLoading.value = false
    })
}

/** 全量流转：pageSize=500 足够覆盖单订单的模具流水，用于「最新一笔」判定 */
function loadAllTransfers() {
  if (!orderId.value) return
  listMoldTransfer({ orderId: orderId.value, pageNum: 1, pageSize: 500 })
    .then((res) => (allTransfers.value = res.rows || []))
    .catch(() => proxy.$modal.msgError('流转流水加载失败，模具归还暂不可用'))
}

function buildTransferQuery(): Record<string, any> {
  const params: Record<string, any> = {
    pageNum: transferQuery.pageNum,
    pageSize: transferQuery.pageSize,
    orderId: orderId.value,
    transferType: transferType.value,
  }
  if (transferDateRange.value && transferDateRange.value.length === 2) {
    params.params = { beginTime: transferDateRange.value[0], endTime: transferDateRange.value[1] }
  }
  return params
}

function loadTransfers() {
  if (!orderId.value) return
  transferLoading.value = true
  listMoldTransfer(buildTransferQuery())
    .then((res) => {
      transfers.value = res.rows || []
      transferTotal.value = res.total
    })
    .finally(() => {
      transferLoading.value = false
    })
}

function handleTransferQuery() {
  transferQuery.pageNum = 1
  loadTransfers()
}

function resetTransferQuery() {
  transferType.value = undefined
  transferDateRange.value = null
  handleTransferQuery()
}

/**
 * 每张模具的最新一笔流转：与后端 selectLatestTransfer 同口径（雪花 ID 最大）。
 * 不能取列表首条——列表按业务日期倒序，补录导致日期倒挂时首条并不等于最大 ID。
 */
const latestByMold = computed(() => {
  const map: Record<string, OsMoldTransfer> = {}
  allTransfers.value.forEach((row: OsMoldTransfer) => {
    const key = row.orderMoldId || ''
    if (!key || !row.id) return
    const cur = map[key]
    if (!cur || !cur.id || BigInt(row.id) > BigInt(cur.id)) map[key] = row
  })
  return map
})

function latestTransfer(mold: OsOrderMold): OsMoldTransfer | undefined {
  return mold.id ? latestByMold.value[mold.id] : undefined
}

/** 该模具是否存在未归还的借出 */
function isOut(mold: OsOrderMold): boolean {
  return latestTransfer(mold)?.transferType === 'OUT'
}

function canTransfer(mold: OsOrderMold): boolean {
  return (
    mold.moldOwner === 'COMPANY' &&
    (mold.moldStatus === 'AT_COMPANY' || mold.moldStatus === 'RETURNED') &&
    !isOut(mold)
  )
}

function canReturn(mold: OsOrderMold): boolean {
  return mold.moldStatus === 'AT_SUPPLIER' && isOut(mold)
}

/** 寿命百分比：无寿命基数的模具显示 0 */
function lifePercent(mold: OsOrderMold): number {
  const life = Number(mold.lifeShots || 0)
  const used = Number(mold.accumulatedShots || 0)
  if (!Number.isFinite(life) || life <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((used / life) * 100)))
}

function lifeText(mold: OsOrderMold): string {
  return `${Number(mold.accumulatedShots || 0)} / ${Number(mold.lifeShots || 0)}`
}

function assetCodeOf(row: OsMoldTransfer): string {
  const mold = molds.value.find((item: OsOrderMold) => item.id === row.orderMoldId)
  return mold?.assetCode || row.assetId || '-'
}

function handleTransfer(mold: OsOrderMold) {
  transferDialogRef.value.open(mold)
}

function handleReturn(mold: OsOrderMold) {
  const out = latestTransfer(mold)
  if (!out?.id) return
  proxy.$modal
    .confirm(
      `确认模具「${mold.assetCode || ''}」已归还？借出单 ${out.transferNo || ''}（${out.transferDate || '-'}，接收人 ${out.receiver || '-'}）将登记归还流水。`,
    )
    .then(() => returnMold(out.id!))
    .then(() => {
      proxy.$modal.msgSuccess('模具已归还')
      loadOrder()
    })
    .catch(() => {})
}

loadSuppliers()
loadOrders()
</script>

<template>
  <div class="app-container">
    <el-card shadow="never" class="mb12">
      <el-form inline>
        <el-form-item label="供应商">
          <el-select v-model="supplierId" placeholder="全部供应商" clearable filterable style="width: 200px" @change="loadOrders">
            <el-option v-for="item in supplierOptions" :key="item.id" :label="item.supplierName || ''" :value="item.id!" />
          </el-select>
        </el-form-item>
        <el-form-item label="委外订单" required>
          <el-select v-model="orderId" placeholder="选择订单查看模具" clearable filterable style="width: 320px" @change="loadOrder">
            <el-option
              v-for="item in orders"
              :key="item.id"
              :label="`${item.orderNo} · ${item.supplierName || ''}`"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button icon="Refresh" @click="loadOrders">刷新订单</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="mb12" v-loading="orderLoading">
      <template #header>
        <div class="card-header">
          <span>模具台账{{ orderInfo?.orderNo ? `（${orderInfo.orderNo}）` : '' }}</span>
          <span class="text-muted">借出仅限公司模具；归还按该模具最新一笔借出流水登记</span>
        </div>
      </template>
      <el-table v-if="orderId && molds.length" :data="molds" size="small" border>
        <el-table-column label="资产编码" width="150">
          <template #default="scope">{{ scope.row.assetCode || '-' }}</template>
        </el-table-column>
        <el-table-column label="资产名称" min-width="160" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.assetName || '-' }}</template>
        </el-table-column>
        <el-table-column label="归属" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_mold_owner" :value="scope.row.moldOwner" />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_mold_status" :value="scope.row.moldStatus" />
          </template>
        </el-table-column>
        <el-table-column label="累计 / 寿命模次" width="240" align="center">
          <template #default="scope">
            <el-progress :percentage="lifePercent(scope.row)" :stroke-width="10" :format="() => lifeText(scope.row)" />
          </template>
        </el-table-column>
        <el-table-column label="最近流转" width="180" align="center">
          <template #default="scope">
            <template v-if="latestTransfer(scope.row)">
              <dict-tag :options="erp_os_mold_transfer_type" :value="latestTransfer(scope.row)?.transferType" />
              <span class="text-muted ml4">{{ latestTransfer(scope.row)?.transferDate || '-' }}</span>
            </template>
            <span v-else class="text-muted">无</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="150" fixed="right">
          <template #default="scope">
            <el-button v-if="canTransfer(scope.row)" link type="primary" icon="Upload" @click="handleTransfer(scope.row)" v-hasPermi="['outsource:mold:transfer']">
              借出
            </el-button>
            <el-button v-if="canReturn(scope.row)" link type="success" icon="Download" @click="handleReturn(scope.row)" v-hasPermi="['outsource:mold:return']">
              归还
            </el-button>
            <span v-if="!canTransfer(scope.row) && !canReturn(scope.row)" class="text-muted">-</span>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!orderId" description="请先选择委外订单" :image-size="60" />
      <el-empty v-else-if="!molds.length" description="该订单未登记模具" :image-size="60" />
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="card-header">
          <span>流转历史</span>
          <span class="text-muted">OUT=借出，RETURN=归还</span>
        </div>
      </template>
      <el-form :model="{}" inline class="mb8">
        <el-form-item label="类型">
          <el-select v-model="transferType" placeholder="全部类型" clearable style="width: 130px">
            <el-option v-for="item in erp_os_mold_transfer_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期">
          <el-date-picker
            v-model="transferDateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleTransferQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetTransferQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="transferLoading" :data="transfers" size="small" border>
        <el-table-column label="流转单号" prop="transferNo" width="185" />
        <el-table-column label="类型" width="90" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_mold_transfer_type" :value="scope.row.transferType" />
          </template>
        </el-table-column>
        <el-table-column label="日期" prop="transferDate" width="110" align="center" />
        <el-table-column label="模具" width="150" show-overflow-tooltip>
          <template #default="scope">{{ assetCodeOf(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="流转前模次" width="110" align="right">
          <template #default="scope">{{ scope.row.shotsBefore ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="流转后模次" width="110" align="right">
          <template #default="scope">{{ scope.row.shotsAfter ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="接收人" width="110" align="center">
          <template #default="scope">{{ scope.row.receiver || '-' }}</template>
        </el-table-column>
        <el-table-column label="经办人" width="110" align="center">
          <template #default="scope">{{ scope.row.handleBy || '-' }}</template>
        </el-table-column>
      </el-table>
      <pagination
        v-show="transferTotal > 0"
        :total="transferTotal"
        v-model:page="transferQuery.pageNum"
        v-model:limit="transferQuery.pageSize"
        @pagination="loadTransfers"
      />
    </el-card>

    <MoldTransferDialog ref="transferDialogRef" @success="loadOrder" />
  </div>
</template>

<style scoped>
.mb12 {
  margin-bottom: 12px;
}
.mb8 {
  margin-bottom: 8px;
}
.ml4 {
  margin-left: 4px;
}
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
</style>
