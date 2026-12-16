<script setup lang="ts" name="StockReservationDialog">
/**
 * 库存预占管理对话框
 *
 * - 从库存行打开：锁定该余额行建立预占（reserved 增加、available 减少）
 * - 从顶部预占管理打开：全局查询预占记录，仅可查看与释放
 * - 释放预占退回可用量；已核销（FULFILLED）/已释放（RELEASED）不可再释放
 * - 出库单明细可填写预占ID，过账时自动核销（reserved 与 on_hand 同减）
 */
import type { InventoryBalance } from '@/types/api/erp/inv/stock/stock'
import type { InventoryReservation, ReservationQueryParams, ReserveCommand } from '@/types/api/erp/inv/stock/reservation'
import { addReservation, listReservation, releaseReservation } from '@/api/erp/inv/stock/reservation'

const emit = defineEmits<{ refresh: [] }>()
const { proxy } = getCurrentInstance()
const { erp_inv_stock_status, erp_inv_reservation_status } = useDict(
  'erp_inv_stock_status',
  'erp_inv_reservation_status'
)

/** 来源单据类型（无字典，后端约定固定枚举） */
const sourceTypeOptions = [
  { value: 'SALES_ORDER', label: '销售订单' },
  { value: 'PRODUCTION_ORDER', label: '生产订单' },
  { value: 'MANUAL', label: '手工预占' },
]

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const total = ref(0)
const balance = ref<InventoryBalance | null>(null)
const list = ref<InventoryReservation[]>([])
const queryRef = ref()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  reservationNo: undefined,
  sourceDocNo: undefined,
  status: undefined,
  balanceId: undefined,
  warehouseSiteId: undefined,
} as ReservationQueryParams)

const reserveForm = reactive<ReserveCommand>({})

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

/** 可释放：预占生效中或部分核销，且仍有未核销数量 */
function releasable(row: InventoryReservation): boolean {
  const remaining = Number(row.reservedQty || 0) - Number(row.fulfilledQty || 0)
  return (row.status === 'ACTIVE' || row.status === 'PARTIAL') && remaining > 0
}

/** 打开：balance 为空表示全局预占管理 */
function open(row?: InventoryBalance) {
  visible.value = true
  balance.value = row || null
  query.pageNum = 1
  query.reservationNo = undefined
  query.sourceDocNo = undefined
  query.status = undefined
  query.balanceId = row?.id
  query.warehouseSiteId = row?.warehouseSiteId
  reserveForm.sourceDocType = 'MANUAL'
  reserveForm.sourceDocNo = ''
  reserveForm.reservedQty = undefined
  reserveForm.remark = ''
  getList()
}

function getList() {
  loading.value = true
  listReservation(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  // 从库存行打开时保留余额行与仓库过滤，避免越权查看其他行
  if (balance.value) {
    query.balanceId = balance.value.id
    query.warehouseSiteId = balance.value.warehouseSiteId
  }
  handleQuery()
}

function handleReserve() {
  if (!balance.value?.id) {
    proxy.$modal.msgWarning('请从库存行进入后建立预占')
    return
  }
  if (!reserveForm.sourceDocNo) {
    proxy.$modal.msgWarning('请填写来源单据号')
    return
  }
  if (!reserveForm.reservedQty || Number(reserveForm.reservedQty) <= 0) {
    proxy.$modal.msgWarning('预占数量必须大于 0')
    return
  }
  submitting.value = true
  addReservation({
    sourceDocType: reserveForm.sourceDocType,
    sourceDocNo: reserveForm.sourceDocNo,
    sourceDocId: reserveForm.sourceDocId,
    balanceId: balance.value.id,
    reservedQty: reserveForm.reservedQty,
    remark: reserveForm.remark,
  })
    .then((res) => {
      proxy.$modal.msgSuccess(`预占建立成功：${res.data?.reservationNo || ''}`)
      reserveForm.sourceDocNo = ''
      reserveForm.reservedQty = undefined
      reserveForm.remark = ''
      getList()
      emit('refresh')
    })
    .finally(() => {
      submitting.value = false
    })
}

function handleRelease(row: InventoryReservation) {
  proxy.$modal
    .confirm(`是否释放预占「${row.reservationNo}」？未核销数量将退回可用量。`)
    .then(() => releaseReservation(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已释放')
      getList()
      emit('refresh')
    })
    .catch(() => {})
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    :title="balance ? '库存预占 - ' + (balance.materialCode || '') + ' ' + (balance.materialName || '') : '预占管理'"
    v-model="visible"
    width="1050px"
    top="6vh"
    append-to-body
    destroy-on-close
  >
    <el-descriptions v-if="balance" :column="4" border size="small">
      <el-descriptions-item label="物料">{{ balance.materialCode }} {{ balance.materialName }}</el-descriptions-item>
      <el-descriptions-item label="位置">
        {{ balance.warehouseName || '-' }} / {{ balance.zoneName || '-' }} / {{ balance.locationCode || balance.locationName || '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="批次号">{{ balance.lotNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="库存状态">
        <dict-tag :options="erp_inv_stock_status" :value="balance.stockStatus" />
      </el-descriptions-item>
      <el-descriptions-item label="在库数量">{{ fmt(balance.onHandQty) }} {{ balance.baseUom || '' }}</el-descriptions-item>
      <el-descriptions-item label="可用数量">{{ fmt(balance.availableQty) }}</el-descriptions-item>
      <el-descriptions-item label="预留数量">{{ fmt(balance.reservedQty) }}</el-descriptions-item>
      <el-descriptions-item label="冻结数量">{{ fmt(balance.frozenQty) }}</el-descriptions-item>
    </el-descriptions>

    <el-form v-if="balance" :model="reserveForm" :inline="true" label-width="90px" class="reserve-form">
      <el-form-item label="来源类型">
        <el-select v-model="reserveForm.sourceDocType" style="width: 130px">
          <el-option v-for="item in sourceTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源单号" required>
        <el-input v-model="reserveForm.sourceDocNo" placeholder="来源单据号" style="width: 170px" maxlength="64" />
      </el-form-item>
      <el-form-item label="预占数量" required>
        <el-input-number v-model="reserveForm.reservedQty" :min="0" :precision="3" :controls="false" placeholder="数量" style="width: 130px" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="reserveForm.remark" placeholder="备注（选填）" style="width: 170px" maxlength="200" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="submitting" @click="handleReserve" v-hasPermi="['inventory:reservation:add']">建立预占</el-button>
      </el-form-item>
    </el-form>

    <el-form :model="query" ref="queryRef" :inline="true" label-width="80px" class="query-form">
      <el-form-item label="预占单号" prop="reservationNo">
        <el-input v-model="query.reservationNo" placeholder="预占单号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="来源单号" prop="sourceDocNo">
        <el-input v-model="query.sourceDocNo" placeholder="来源单据号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_inv_reservation_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border size="small" max-height="360">
      <el-table-column label="预占单号" prop="reservationNo" width="170" show-overflow-tooltip />
      <el-table-column label="物料编码" prop="materialCode" width="130" show-overflow-tooltip />
      <el-table-column label="批次号" width="120" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="库存状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
        </template>
      </el-table-column>
      <el-table-column label="预占数量" width="105" align="right">
        <template #default="scope">{{ fmt(scope.row.reservedQty) }}</template>
      </el-table-column>
      <el-table-column label="已核销" width="100" align="right">
        <template #default="scope">{{ fmt(scope.row.fulfilledQty) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_inv_reservation_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="来源单据" min-width="150" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.sourceDocNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="建立人" prop="createBy" width="100" show-overflow-tooltip />
      <el-table-column label="建立时间" prop="gmtCreate" width="165" align="center" />
      <el-table-column label="操作" width="80" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="releasable(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleRelease(scope.row)"
            v-hasPermi="['inventory:reservation:release']"
          >
            释放
          </el-button>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <template #empty>暂无预占记录</template>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />
  </el-dialog>
</template>

<style scoped>
.reserve-form {
  margin-top: 12px;
}

.query-form {
  margin-top: 4px;
}
</style>
