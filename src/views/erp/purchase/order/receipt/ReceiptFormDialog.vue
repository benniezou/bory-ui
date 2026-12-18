<script setup lang="ts" name="ReceiptFormDialog">
/**
 * 采购收货确认对话框（新增即入库）
 *
 * - 只能选「已生效且未关闭」的订单，选中后带出剩余可收明细
 * - 行内恒等式：合格 + 不合格 + 拒收 = 本次到货，提交前本地先校验
 * - 本次到货不得超过订单行剩余可收量，服务端会再校验一次
 * - 合格数量大于 0 的行必须选入库库区与库位：服务端据此写库存台账并建 IQC 检验批，
 *   缺仓储信息会整单拒绝（DEF-003），不再静默跳过台账
 */
import type { PurchaseOrder, PurchaseOrderItem, PurchaseOrderOption } from '@/types/api/erp/purchase/order/order'
import type { PurchaseReceipt, PurchaseReceiptItem } from '@/types/api/erp/purchase/order/receipt'
import { addReceipt } from '@/api/erp/purchase/order/receipt'
import { getOrder } from '@/api/erp/purchase/order/order'
import { listPurchaseOrderOptions } from '@/api/erp/purchase/sourcing/option'

interface ReceiptRow extends PurchaseReceiptItem {
  /** 订单行订购数量（只读展示） */
  orderQty?: number
  /** 订单行已收数量（只读展示） */
  receivedQty?: number
  /** 订单行剩余可收（只读展示） */
  remainQty?: number
  /** 订单行资产类标识（只读展示） */
  assetFlag?: string
  /** 订单行资产大类（只读展示） */
  assetCategory?: string
  /** 入库库区（仅前端筛选库位用，不提交；库区由后端按库位 parentId 推导） */
  zoneSiteId?: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_asset_category } = useDict('erp_asset_category')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const orderOptions = ref<PurchaseOrderOption[]>([])
const order = ref<PurchaseOrder>({})
const rows = ref<ReceiptRow[]>([])
/** 入库仓库：整单一个仓库，明细行只选库区/库位 */
const warehouseId = ref<string>()

const form = reactive({
  poId: undefined as string | undefined,
  receiptDate: today(),
  deliveryNoteNo: '',
  remark: '',
})

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function open() {
  visible.value = true
  loading.value = false
  form.poId = undefined
  form.receiptDate = today()
  form.deliveryNoteNo = ''
  form.remark = ''
  order.value = {}
  rows.value = []
  warehouseId.value = undefined
  listPurchaseOrderOptions().then((res) => (orderOptions.value = res.data || []))
}

/** 选中订单后带出可收明细 */
function handleOrderChange(poId?: string) {
  order.value = {}
  rows.value = []
  if (!poId) return
  loading.value = true
  getOrder(poId)
    .then((res) => {
      order.value = res.data || {}
      rows.value = (order.value.items || [])
        .filter((item: PurchaseOrderItem) => Number(item.remainQty || 0) > 0)
        .map((item: PurchaseOrderItem) => ({
          poItemId: item.id!,
          materialId: item.materialId,
          materialCode: item.materialCode,
          materialName: item.materialName,
          specModel: item.specModel,
          unitId: item.unitId,
          unitName: item.unitName,
          assetFlag: item.assetFlag,
          assetCategory: item.assetCategory,
          orderQty: item.orderQty,
          receivedQty: item.receivedQty,
          remainQty: item.remainQty,
          arrivalQty: 0,
          qualifiedQty: 0,
          unqualifiedQty: 0,
          rejectedQty: 0,
        }))
    })
    .finally(() => {
      loading.value = false
    })
}

/** 到货数量变化：若尚未拆分，默认全部合格 */
function handleArrivalChange(row: ReceiptRow) {
  const split = Number(row.qualifiedQty || 0) + Number(row.unqualifiedQty || 0) + Number(row.rejectedQty || 0)
  if (split === 0) {
    row.qualifiedQty = Number(row.arrivalQty || 0)
  }
}

/** 仓库变化：清空全部行的库区/库位，避免层级错配 */
function handleWarehouseChange() {
  rows.value.forEach((row: ReceiptRow) => {
    row.zoneSiteId = undefined
    row.locationId = undefined
  })
}

/** 库区变化：清空该行库位 */
function handleRowZoneChange(row: ReceiptRow) {
  row.locationId = undefined
}

/** 本地校验：恒等式 + 剩余量 + 合格行仓储信息 */
function validateRows(): string | null {
  const selected = rows.value.filter((row: ReceiptRow) => Number(row.arrivalQty || 0) > 0)
  if (selected.length === 0) return '请至少填写一行本次到货数量'
  for (const row of selected) {
    const arrival = Number(row.arrivalQty || 0)
    const split = Number(row.qualifiedQty || 0) + Number(row.unqualifiedQty || 0) + Number(row.rejectedQty || 0)
    if (split !== arrival) {
      return `物料【${row.materialCode || row.materialName}】「合格 + 不合格 + 拒收」必须等于本次到货数量`
    }
    if (arrival > Number(row.remainQty || 0)) {
      return `物料【${row.materialCode || row.materialName}】本次到货超过剩余可收数量`
    }
    if (Number(row.qualifiedQty || 0) > 0 && !row.locationId) {
      return `物料【${row.materialCode || row.materialName}】已填合格数量，必须选择入库库位`
    }
  }
  return null
}

function submit() {
  if (!form.poId) {
    proxy.$modal.msgWarning('请选择采购订单')
    return
  }
  if (!form.receiptDate) {
    proxy.$modal.msgWarning('请选择收货日期')
    return
  }
  const hasQualified = rows.value.some(
    (row: ReceiptRow) => Number(row.arrivalQty || 0) > 0 && Number(row.qualifiedQty || 0) > 0
  )
  if (hasQualified && !warehouseId.value) {
    proxy.$modal.msgWarning('存在合格数量，请选择入库仓库')
    return
  }
  const message = validateRows()
  if (message) {
    proxy.$modal.msgWarning(message)
    return
  }
  const payload: PurchaseReceipt = {
    poId: form.poId,
    supplierId: order.value.supplierId,
    receiptDate: form.receiptDate,
    deliveryNoteNo: form.deliveryNoteNo,
    remark: form.remark,
    items: rows.value
      .filter((row: ReceiptRow) => Number(row.arrivalQty || 0) > 0)
      .map((row: ReceiptRow, index: number) => ({
        poItemId: row.poItemId,
        lineNo: (index + 1) * 10,
        arrivalQty: row.arrivalQty,
        qualifiedQty: row.qualifiedQty ?? 0,
        unqualifiedQty: row.unqualifiedQty ?? 0,
        rejectedQty: row.rejectedQty ?? 0,
        warehouseId: warehouseId.value,
        locationId: row.locationId,
        batchNo: row.batchNo,
      })),
  }
  submitting.value = true
  addReceipt(payload)
    .then(() => {
      proxy.$modal.msgSuccess('收货确认成功，已回写订单到货进度')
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
  <el-dialog title="采购收货" v-model="visible" width="92%" top="6vh" append-to-body destroy-on-close>
    <el-form :model="form" label-width="100px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="采购订单" required>
            <el-select
              v-model="form.poId"
              placeholder="仅显示已生效且未关闭的订单"
              filterable
              style="width: 100%"
              @change="handleOrderChange"
            >
              <el-option
                v-for="option in orderOptions"
                :key="option.id"
                :label="`${option.poNo} ${option.supplierName || ''}`"
                :value="option.id"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="入库仓库">
            <site-selector
              v-model="warehouseId"
              domain-code="WAREHOUSE" usage-code="WAREHOUSE"
              placeholder="存在合格数量时必填"
              @change="handleWarehouseChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="收货日期" required>
            <el-date-picker v-model="form.receiptDate" type="date" value-format="YYYY-MM-DD" placeholder="收货日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="5">
          <el-form-item label="送货单号">
            <el-input v-model="form.deliveryNoteNo" placeholder="供应商送货单号" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-descriptions v-if="order.id" :column="4" border size="small" class="order-bar">
      <el-descriptions-item label="订单号">{{ order.poNo }}</el-descriptions-item>
      <el-descriptions-item label="供应商">{{ order.supplierName || '-' }}</el-descriptions-item>
      <el-descriptions-item label="约定交货">{{ order.deliveryDate || '-' }}</el-descriptions-item>
      <el-descriptions-item label="执行状态">{{ order.poStatus }}</el-descriptions-item>
    </el-descriptions>

    <el-table v-loading="loading" :data="rows" border size="small">
      <el-table-column label="物料编码" prop="materialCode" width="150" />
      <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
      <el-table-column label="规格型号" prop="specModel" min-width="120" show-overflow-tooltip />
      <el-table-column label="资产类" width="80" align="center">
        <template #default="scope">
          <el-tag v-if="scope.row.assetFlag === '1'" type="success" size="small">资产</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="资产大类" width="110" align="center">
        <template #default="scope">
          <dict-tag v-if="scope.row.assetFlag === '1'" :options="erp_asset_category" :value="scope.row.assetCategory" />
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="单位" prop="unitName" width="70" align="center" />
      <el-table-column label="订购" prop="orderQty" width="90" align="right" />
      <el-table-column label="已收" prop="receivedQty" width="90" align="right" />
      <el-table-column label="剩余" prop="remainQty" width="90" align="right" />
      <el-table-column label="本次到货" width="120">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.arrivalQty"
            :min="0"
            :max="Number(scope.row.remainQty || 0)"
            :precision="3"
            :controls="false"
            style="width: 100%"
            @change="handleArrivalChange(scope.row)"
          />
        </template>
      </el-table-column>
      <el-table-column label="合格" width="110">
        <template #default="scope">
          <el-input-number v-model="scope.row.qualifiedQty" :min="0" :precision="3" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="不合格" width="110">
        <template #default="scope">
          <el-input-number v-model="scope.row.unqualifiedQty" :min="0" :precision="3" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="拒收" width="110">
        <template #default="scope">
          <el-input-number v-model="scope.row.rejectedQty" :min="0" :precision="3" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="入库库区" width="140">
        <template #default="scope">
          <site-selector
            v-if="warehouseId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="warehouseId"
            placeholder="选择库区"
            @change="handleRowZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="请先选仓库" />
        </template>
      </el-table-column>
      <el-table-column label="入库库位" width="140">
        <template #default="scope">
          <site-selector
            v-if="scope.row.zoneSiteId"
            v-model="scope.row.locationId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.zoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="请先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="批次号" width="130">
        <template #default="scope">
          <el-input v-model="scope.row.batchNo" placeholder="选填" maxlength="64" />
        </template>
      </el-table-column>
    </el-table>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确认入库</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.order-bar {
  margin: 4px 0 12px;
}
</style>
