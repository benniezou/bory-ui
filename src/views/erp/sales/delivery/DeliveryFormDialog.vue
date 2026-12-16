<script setup lang="ts" name="SalesDeliveryFormDialog">
/**
 * 销售发货单新建/改量对话框（待拣货）
 *
 * - 仅已审核 / 部分发货的销售订单可发货，发货数量不超过未发量
 * - 每行必须绑定一笔审核预占：库区/库位/批次/库存状态由预占余额自动带出，
 *   保证过账时 settleReservation 的余额维度完全一致
 * - 建单不动库存；保存后到列表执行过账才生成 SALES_OUT 出库单并核销预占
 * - 改量：仅待拣货可编辑，保存后服务端物理重建明细行；已出库需先红冲
 */
import type { SalesOrder, SalesOrderLine, SalesReservationView } from '@/types/api/erp/sales/order'
import type { SalesDelivery, SalesDeliveryLine } from '@/types/api/erp/sales/delivery'
import { addDelivery, getDelivery, updateDelivery } from '@/api/erp/sales/delivery'
import { listDispatchableOrders, listUnshippedLines } from '@/api/erp/sales/order'

/** 拣货行：附带订单行上下文与预占候选 */
interface DeliveryRow extends SalesDeliveryLine {
  /** 订单行号（展示用） */
  orderLineNo?: number
  /** 订单行未发量 */
  orderUnshippedQty?: number
  /** 该订单行全部可核销预占 */
  reservations?: SalesReservationView[]
  /** 当前预占可发余量 */
  reservationRemainingQty?: number
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const loadingOrders = ref(false)
const loadingLines = ref(false)
const orderOptions = ref<SalesOrder[]>([])
const sourceLines = ref<SalesOrderLine[]>([])
const rows = ref<DeliveryRow[]>([])
/** 非空时为改量模式，值为被编辑的发货单ID */
const editingId = ref<string>()

const form = reactive<SalesDelivery>({})

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function open(row?: SalesDelivery) {
  visible.value = true
  editingId.value = row?.id
  form.orderId = row?.orderId
  form.customerName = row?.customerName || ''
  form.warehouseName = row?.warehouseName || ''
  form.receiverName = row?.receiverName || ''
  form.receiverPhone = row?.receiverPhone || ''
  form.shippingAddress = row?.shippingAddress || ''
  form.carrierName = row?.carrierName || ''
  form.trackingNo = row?.trackingNo || ''
  form.plannedShipDate = row?.plannedShipDate || today()
  form.remark = row?.remark || ''
  sourceLines.value = []
  rows.value = []
  loadOrders()
  if (row?.id) {
    loadEditRows(row)
  }
}

/** 改量：拉取订单可发行与当前单据明细，按订单行 + 预占还原拣货行 */
function loadEditRows(delivery: SalesDelivery) {
  if (!delivery.orderId || !delivery.id) return
  loadingLines.value = true
  Promise.all([listUnshippedLines(delivery.orderId), getDelivery(delivery.id)])
    .then(([lineRes, detailRes]) => {
      sourceLines.value = lineRes.data || []
      const detail = detailRes.data
      if (detail) {
        form.customerName = detail.customerName || form.customerName
        form.warehouseName = detail.warehouseName || form.warehouseName
      }
      const next: DeliveryRow[] = []
      for (const line of detail?.lines || []) {
        const orderLine = sourceLines.value.find((item: SalesOrderLine) => item.id === line.orderLineId)
        const reservation = (orderLine?.reservations || []).find((item: SalesReservationView) => item.id === line.reservationId)
        if (!orderLine || !reservation) {
          proxy.$modal.msgWarning('发货明细关联的订单行或预占已失效，无法改量，请作废后重新建单')
          visible.value = false
          rows.value = []
          return
        }
        next.push(buildRow(orderLine, reservation, Number(line.shipQty || 0)))
      }
      rows.value = next
      if (!next.length) {
        proxy.$modal.msgWarning('发货单没有有效拣货行，无法改量')
        visible.value = false
      }
    })
    .finally(() => {
      loadingLines.value = false
    })
}

function loadOrders() {
  loadingOrders.value = true
  listDispatchableOrders()
    .then((res) => {
      orderOptions.value = res.data || []
    })
    .finally(() => {
      loadingOrders.value = false
    })
}

/** 选订单：带出客户/仓库/收货信息并拉取未发量行（含可核销预占） */
function handleOrderChange(orderId?: string) {
  sourceLines.value = []
  rows.value = []
  if (!orderId) return
  const order = orderOptions.value.find((item: SalesOrder) => item.id === orderId)
  if (order) {
    form.customerName = order.customerName || ''
    form.warehouseName = order.warehouseName || ''
    form.receiverName = order.receiverName || ''
    form.receiverPhone = order.receiverPhone || ''
    form.shippingAddress = order.shippingAddress || ''
  }
  loadingLines.value = true
  listUnshippedLines(orderId)
    .then((res) => {
      sourceLines.value = res.data || []
      autoFill()
    })
    .finally(() => {
      loadingLines.value = false
    })
}

function buildRow(line: SalesOrderLine, reservation: SalesReservationView, qty: number): DeliveryRow {
  return {
    orderLineNo: line.lineNo,
    orderLineId: line.id,
    materialId: line.materialId,
    materialCode: line.materialCode,
    materialName: line.materialName,
    specModel: line.specModel,
    baseUnitId: line.baseUnitId,
    baseUom: line.baseUom,
    orderUnshippedQty: Number(line.unshippedQty || 0),
    reservations: line.reservations || [],
    reservationId: reservation.id,
    reservationRemainingQty: Number(reservation.remainingQty || 0),
    zoneSiteId: reservation.zoneSiteId,
    zoneName: reservation.zoneName,
    locationSiteId: reservation.locationSiteId,
    locationCode: reservation.locationCode,
    locationName: reservation.locationName,
    lotNo: reservation.lotNo,
    stockStatus: reservation.stockStatus,
    shipQty: qty,
  }
}

/** 按预占与未发量一键填充：每笔预占一行，发货量取两者较小值 */
function autoFill() {
  const next: DeliveryRow[] = []
  for (const line of sourceLines.value) {
    let available = Number(line.unshippedQty || 0)
    for (const reservation of line.reservations || []) {
      if (available <= 0) break
      const remaining = Number(reservation.remainingQty || 0)
      const qty = Math.min(remaining, available)
      if (qty <= 0) continue
      next.push(buildRow(line, reservation, qty))
      available -= qty
    }
  }
  rows.value = next
  if (sourceLines.value.length > 0 && next.length === 0) {
    proxy.$modal.msgWarning('所选订单暂无可核销预占：请确认订单审核时已按库存锁库')
  }
}

/** 切换预占：库区/库位/批次/状态随预占带出，发货量不超可发余量 */
function handleReservationChange(row: DeliveryRow) {
  const reservation = (row.reservations || []).find((item: SalesReservationView) => item.id === row.reservationId)
  if (!reservation) return
  row.zoneSiteId = reservation.zoneSiteId
  row.zoneName = reservation.zoneName
  row.locationSiteId = reservation.locationSiteId
  row.locationCode = reservation.locationCode
  row.locationName = reservation.locationName
  row.lotNo = reservation.lotNo
  row.stockStatus = reservation.stockStatus
  row.reservationRemainingQty = Number(reservation.remainingQty || 0)
  if (!row.shipQty || Number(row.shipQty) > row.reservationRemainingQty) {
    row.shipQty = row.reservationRemainingQty
  }
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function totalShipQty(): number {
  return Number(rows.value.reduce((sum: number, row: DeliveryRow) => sum + (Number(row.shipQty) || 0), 0).toFixed(3))
}

function validate(): string | null {
  if (!form.orderId) return '请选择销售订单'
  if (!form.plannedShipDate) return '请选择计划发货日期'
  if (!form.receiverName) return '请填写收货人'
  if (rows.value.length === 0) return '请至少保留一条发货明细'
  const shippedByOrderLine = new Map<string, number>()
  const shippedByReservation = new Map<string, number>()
  for (let index = 0; index < rows.value.length; index++) {
    const row = rows.value[index]
    const line = index + 1
    if (!row.reservationId) return `第 ${line} 行：请选择预占余额`
    const qty = Number(row.shipQty || 0)
    if (qty <= 0) return `第 ${line} 行：发货数量必须大于 0`
    if (qty > Number(row.reservationRemainingQty || 0)) return `第 ${line} 行：发货数量超过预占可发余量`
    const key = String(row.orderLineId)
    shippedByOrderLine.set(key, (shippedByOrderLine.get(key) || 0) + qty)
    const reservationKey = String(row.reservationId)
    shippedByReservation.set(reservationKey, (shippedByReservation.get(reservationKey) || 0) + qty)
  }
  for (const [reservationId, qty] of shippedByReservation.entries()) {
    const row = rows.value.find((item: DeliveryRow) => String(item.reservationId) === reservationId)
    if (row && qty > Number(row.reservationRemainingQty || 0)) {
      return `预占余额不足：同一预占累计发货 ${qty} 超过可发余量 ${Number(row.reservationRemainingQty || 0)}`
    }
  }
  for (const [orderLineId, qty] of shippedByOrderLine.entries()) {
    const line = sourceLines.value.find((item: SalesOrderLine) => String(item.id) === orderLineId)
    if (line && qty > Number(line.unshippedQty || 0)) {
      return `订单行 ${line.lineNo}：累计发货 ${qty} 超过未发量 ${Number(line.unshippedQty || 0)}`
    }
  }
  return null
}

function submit() {
  const message = validate()
  if (message) {
    proxy.$modal.msgWarning(message)
    return
  }
  const payload: SalesDelivery = {
    orderId: form.orderId,
    receiverName: form.receiverName,
    receiverPhone: form.receiverPhone,
    shippingAddress: form.shippingAddress,
    carrierName: form.carrierName,
    trackingNo: form.trackingNo,
    plannedShipDate: form.plannedShipDate,
    remark: form.remark,
    lines: rows.value.map((row: DeliveryRow, index: number) => ({
      lineNo: (index + 1) * 10,
      orderLineId: row.orderLineId,
      shipQty: row.shipQty,
      zoneSiteId: row.zoneSiteId,
      locationSiteId: row.locationSiteId,
      lotNo: row.lotNo,
      stockStatus: row.stockStatus,
      reservationId: row.reservationId,
    })),
  }
  submitting.value = true
  const request = editingId.value ? updateDelivery(editingId.value, payload) : addDelivery(payload)
  request
    .then(() => {
      proxy.$modal.msgSuccess(editingId.value ? '发货数量已更新（待拣货）' : '发货单已生成（待拣货），请在列表执行过账')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    :title="editingId ? '编辑销售发货单（待拣货改量）' : '新建销售发货单'"
    v-model="visible"
    width="1280px"
    top="4vh"
    append-to-body
    destroy-on-close
  >
    <el-alert
      v-if="editingId"
      type="warning"
      :closable="false"
      show-icon
      title="改量仅限待拣货状态：保存后明细行重建，订单已发数量不变；已出库请先红冲再重新发货。"
      class="mb8"
    />
    <el-form :model="form" label-width="84px" v-loading="loadingLines">
      <el-row :gutter="16">
        <el-col :span="10">
          <el-form-item label="销售订单" required>
            <el-select
              v-model="form.orderId"
              filterable
              :disabled="!!editingId"
              placeholder="仅已审核 / 部分发货订单"
              :loading="loadingOrders"
              style="width: 100%"
              @change="handleOrderChange"
            >
              <el-option
                v-for="order in orderOptions"
                :key="order.id"
                :label="`${order.orderNo} / ${order.customerName || ''} / ${order.warehouseName || ''}`"
                :value="order.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="计划发货" required>
            <el-date-picker v-model="form.plannedShipDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="承运商">
            <el-input v-model="form.carrierName" placeholder="承运商" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="运单号">
            <el-input v-model="form.trackingNo" placeholder="运单号" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="客户">
            <el-input v-model="form.customerName" disabled placeholder="随订单带出" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="发货仓库">
            <el-input v-model="form.warehouseName" disabled placeholder="随订单带出" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="收货人" required>
            <el-input v-model="form.receiverName" placeholder="收货人" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="收货电话">
            <el-input v-model="form.receiverPhone" placeholder="收货电话" maxlength="32" />
          </el-form-item>
        </el-col>
        <el-col :span="20">
          <el-form-item label="收货地址">
            <el-input v-model="form.shippingAddress" placeholder="收货地址" maxlength="255" />
          </el-form-item>
        </el-col>
        <el-col :span="4">
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-divider content-position="left">
      拣货明细
      <span class="form-tip">每行绑定一笔审核预占，库区/库位/批次自动带出；同一订单行可按不同库位/批次拆多行。</span>
    </el-divider>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Refresh" size="small" :disabled="sourceLines.length === 0" @click="autoFill">
          按预占重新填充
        </el-button>
      </el-col>
      <el-col :span="18">
        <span class="form-tip">预占余量不足时请先补货并重新审核订单；无预占的订单行不可发货。</span>
      </el-col>
    </el-row>

    <el-table :data="rows" border size="small" max-height="400">
      <el-table-column label="订单行" width="70" align="center">
        <template #default="scope">{{ scope.row.orderLineNo ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="物料" min-width="170" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.materialCode }} {{ scope.row.materialName }}</template>
      </el-table-column>
      <el-table-column label="规格型号" width="95" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="单位" width="65" align="center">
        <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
      </el-table-column>
      <el-table-column label="未发量" width="90" align="right">
        <template #default="scope">{{ Number(scope.row.orderUnshippedQty || 0).toFixed(3) }}</template>
      </el-table-column>
      <el-table-column label="预占余额" min-width="230">
        <template #default="scope">
          <el-select v-model="scope.row.reservationId" placeholder="选择预占" style="width: 100%" @change="handleReservationChange(scope.row)">
            <el-option
              v-for="reservation in scope.row.reservations"
              :key="reservation.id"
              :label="`${reservation.zoneName || '-'} / ${reservation.locationCode || ''} ${reservation.locationName || ''} / 批次 ${reservation.lotNo || '-'} / 余 ${Number(reservation.remainingQty || 0).toFixed(3)}`"
              :value="reservation.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="可发余量" width="95" align="right">
        <template #default="scope">{{ Number(scope.row.reservationRemainingQty || 0).toFixed(3) }}</template>
      </el-table-column>
      <el-table-column label="本次发货" width="105">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.shipQty"
            :min="0"
            :max="Number(scope.row.reservationRemainingQty || 0)"
            :precision="3"
            :controls="false"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="库区" width="110" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.zoneName || '-' }}</template>
      </el-table-column>
      <el-table-column label="库位" width="120" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.locationCode }} {{ scope.row.locationName }}</template>
      </el-table-column>
      <el-table-column label="批次号" width="110" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>

    <div class="line-footer">
      <span class="form-tip">{{ rows.length }} 行拣货明细</span>
      <span class="summary">合计发货数量：<b>{{ totalShipQty().toFixed(3) }}</b></span>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">{{ editingId ? '保存改量' : '保存待拣货' }}</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.form-tip {
  color: #909399;
  font-size: 12px;
  font-weight: normal;
}
el-divider .form-tip {
  margin-left: 8px;
}
.line-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
}
.summary {
  font-size: 13px;
  color: #303133;
}
.summary b {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #1e3a5f;
}
</style>
