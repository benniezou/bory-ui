<script setup lang="ts" name="ReceiptFormDialog">
/**
 * 委外收货单表单（草稿新增 / 编辑）
 *
 * - 订单门槛：仅已审核/执行中订单可收货；收货仓取订单 inWarehouseId（不可改）
 * - 明细只带出未收满行（planQty - receivedQty），前端软限累计收货不超计划量
 * - PROCESS 明细行可选关联工序（orderOperationId），非必填
 * - 是否需检由后端 IQC 基线解析，页面不判断
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { OsOrderDetail, OsOrderOperation } from '@/types/api/pmc/outsource/order/order'
import type { OsReceiptForm, OsReceiptDetailVO } from '@/types/api/pmc/outsource/order/receipt'
import type { SiteNode } from '@/types/api/gad/site'
import { addReceipt, getReceipt, updateReceipt } from '@/api/pmc/outsource/order/receipt'
import { getOrder } from '@/api/pmc/outsource/order/order'
import { getSiteDetail, getSiteTree } from '@/api/gad/site'

/** 收货行编辑态：订单明细快照 + 位置 + 数量 */
interface ReceiptRow {
  orderDetailId?: string
  subcontractMode?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitName?: string
  planQty?: number
  receivedQty?: number
  /** 未收量（planQty - receivedQty） */
  remainingQty?: number
  orderOperationId?: string
  /** 库区（按订单收货仓子树级联，不提交，后端由库位反推） */
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
  qty?: number
}

const props = defineProps<{ orderOptions: OsOrder[] }>()
const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_order_status } = useDict('erp_os_order_status')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const title = ref('新建收货单')
const orderInfo = ref<OsOrder | null>(null)
const warehouseName = ref('')
const orderDetails = ref<OsOrderDetail[]>([])
const orderOperations = ref<OsOrderOperation[]>([])
const rows = ref<ReceiptRow[]>([])
/** 地点父级映射（库位 -> 库区，编辑回填级联用） */
const siteParentMap = ref<Record<string, string>>({})

/** 未收满的订单明细（收货行候选） */
const receivableDetails = computed(() =>
  orderDetails.value.filter((item: OsOrderDetail) => num(item.planQty) - num(item.receivedQty) > 0),
)

/** 行下拉候选：未收满明细 + 当前已选行（编辑回填防丢） */
function detailOptions(row: ReceiptRow): OsOrderDetail[] {
  const options = receivableDetails.value
  if (row.orderDetailId && !options.some((item: OsOrderDetail) => item.id === row.orderDetailId)) {
    const selected = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
    if (selected) return [selected, ...options]
  }
  return options
}

const form = reactive<OsReceiptForm>({
  id: undefined,
  orderId: '',
  receiptDate: '',
  remark: undefined,
  lines: [],
})

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function num(value?: number | string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return String(Number(Number(value).toFixed(6)))
}

const totalQty = computed(() => rows.value.reduce((sum: number, row: ReceiptRow) => sum + num(row.qty), 0))

function resetForm() {
  form.id = undefined
  form.orderId = ''
  form.receiptDate = today()
  form.remark = undefined
  rows.value = []
  orderInfo.value = null
  warehouseName.value = ''
  orderDetails.value = []
  orderOperations.value = []
}

/** 加载订单快照与收货仓名称 */
function loadOrder(orderId: string): Promise<unknown> {
  if (!orderId) return Promise.resolve()
  loading.value = true
  return getOrder(orderId)
    .then((res) => {
      const vo = res.data || {}
      orderInfo.value = vo.order || null
      orderDetails.value = vo.details || []
      orderOperations.value = vo.operations || []
      if (vo.order?.inWarehouseId) {
        getSiteDetail(vo.order.inWarehouseId).then((siteRes) => {
          warehouseName.value = siteRes.data?.siteName || ''
        })
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function loadSiteParents(): Promise<unknown> {
  if (Object.keys(siteParentMap.value).length) return Promise.resolve()
  return getSiteTree().then((res) => {
    const map: Record<string, string> = {}
    const walk = (nodes: SiteNode[] = []) => {
      nodes.forEach((node: SiteNode) => {
        if (node.id && node.parentId) map[node.id] = node.parentId
        if (node.children?.length) walk(node.children)
      })
    }
    walk(res.data || [])
    siteParentMap.value = map
  })
}

function open(id?: string) {
  resetForm()
  visible.value = true
  // 站点树仅用于编辑回填库区，失败不阻断主表单加载
  const ready = loadSiteParents().catch(() => undefined)
  if (id) {
    title.value = '编辑收货单'
    ready.then(() => loadReceipt(id))
  } else {
    title.value = '新建收货单'
    if (props.orderOptions.length === 1) {
      form.orderId = props.orderOptions[0].id || ''
      loadOrder(form.orderId)
    }
  }
}

function loadReceipt(id: string) {
  loading.value = true
  getReceipt(id)
    .then((res) => {
      const vo: OsReceiptDetailVO = res.data || {}
      const receipt = vo.receipt || {}
      form.id = receipt.id
      form.orderId = receipt.orderId || ''
      form.receiptDate = receipt.receiptDate || today()
      form.remark = receipt.remark
      rows.value = (vo.details || []).map((detail) => ({
        orderDetailId: detail.orderDetailId,
        materialCode: detail.materialCode,
        materialName: detail.materialName,
        specModel: detail.specModel,
        unitName: detail.unitName,
        orderOperationId: detail.orderOperationId,
        zoneSiteId: siteParentMap.value[detail.locationSiteId || ''],
        locationSiteId: detail.locationSiteId,
        lotNo: detail.lotNo,
        qty: detail.qty,
      }))
      if (form.orderId) {
        loadOrder(form.orderId).then(() => fillRowSnapshots())
      }
    })
    .finally(() => {
      loading.value = false
    })
}

/** 编辑回填：用订单明细补齐计划量/已收量快照 */
function fillRowSnapshots() {
  rows.value.forEach((row: ReceiptRow) => {
    const detail = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
    if (!detail) return
    row.subcontractMode = detail.subcontractMode
    row.materialCode = row.materialCode || detail.materialCode
    row.materialName = row.materialName || detail.materialName
    row.specModel = row.specModel || detail.specModel
    row.unitName = row.unitName || detail.unitName
    row.planQty = detail.planQty
    row.receivedQty = detail.receivedQty
    row.remainingQty = num(detail.planQty) - num(detail.receivedQty)
    if (!row.zoneSiteId && row.locationSiteId) {
      row.zoneSiteId = siteParentMap.value[row.locationSiteId]
    }
  })
}

function handleOrderChange(orderId: string) {
  rows.value = []
  loadOrder(orderId)
}

function addRow() {
  if (!form.orderId) {
    proxy.$modal.msgWarning('请先选择订单')
    return
  }
  rows.value.push({ qty: undefined })
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function handleDetailChange(row: ReceiptRow) {
  const detail = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
  if (!detail) return
  row.subcontractMode = detail.subcontractMode
  row.materialCode = detail.materialCode
  row.materialName = detail.materialName
  row.specModel = detail.specModel
  row.unitName = detail.unitName
  row.planQty = detail.planQty
  row.receivedQty = detail.receivedQty
  row.remainingQty = num(detail.planQty) - num(detail.receivedQty)
  row.orderOperationId = undefined
  if (row.remainingQty > 0) {
    row.qty = Number(row.remainingQty.toFixed(6))
  }
}

/** 库区切换：清空库位 */
function handleZoneChange(row: ReceiptRow) {
  row.locationSiteId = undefined
}

/** 指定明细的工序候选（PROCESS 行可选关联） */
function operationOptions(row: ReceiptRow): OsOrderOperation[] {
  if (!row.orderDetailId) return []
  return orderOperations.value.filter((item: OsOrderOperation) => item.orderDetailId === row.orderDetailId)
}

/** 同明细多行合计不得超过未收量 */
function validateRows(): boolean {
  for (let index = 0; index < rows.value.length; index++) {
    const row = rows.value[index]
    const line = index + 1
    if (!row.orderDetailId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择收货明细`)
      return false
    }
    if (!row.zoneSiteId || !row.locationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择库区与库位`)
      return false
    }
    if (!row.qty || Number(row.qty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：收货数量必须大于 0`)
      return false
    }
  }
  const usedQty = new Map<string, number>()
  rows.value.forEach((row: ReceiptRow) => {
    const key = row.orderDetailId || ''
    usedQty.set(key, (usedQty.get(key) || 0) + num(row.qty))
  })
  for (const [detailId, qty] of usedQty.entries()) {
    const detail = orderDetails.value.find((item: OsOrderDetail) => item.id === detailId)
    if (!detail) continue
    const remaining = num(detail.planQty) - num(detail.receivedQty)
    if (qty > remaining + 0.000001) {
      proxy.$modal.msgWarning(
        `明细 ${detail.materialCode || ''} 本次合计 ${fmtQty(qty)} 超过未收量 ${fmtQty(remaining)}`,
      )
      return false
    }
  }
  return true
}

function submit() {
  if (!form.orderId) {
    proxy.$modal.msgWarning('请选择委外订单')
    return
  }
  if (!form.receiptDate) {
    proxy.$modal.msgWarning('请选择收货日期')
    return
  }
  if (rows.value.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条收货明细')
    return
  }
  if (!validateRows()) return
  form.lines = rows.value.map((row: ReceiptRow, index: number) => ({
    lineNo: index + 1,
    orderDetailId: row.orderDetailId || '',
    orderOperationId: row.orderOperationId || undefined,
    locationSiteId: row.locationSiteId || '',
    lotNo: row.lotNo || undefined,
    qty: num(row.qty),
  }))
  submitting.value = true
  const request = form.id ? updateReceipt(form.id, form) : addReceipt(form)
  request
    .then(() => {
      proxy.$modal.msgSuccess('保存成功，确认收货后按 IQC 基线分流')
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
  <el-dialog v-model="visible" :title="title" width="1100px" append-to-body destroy-on-close :close-on-click-modal="false">
    <el-form :model="form" label-width="90px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="10">
          <el-form-item label="委外订单" required>
            <el-select
              v-model="form.orderId"
              placeholder="选择已审核/执行中订单"
              filterable
              style="width: 100%"
              @change="handleOrderChange"
            >
              <el-option
                v-for="item in orderOptions"
                :key="item.id"
                :label="`${item.orderNo} · ${item.supplierName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="7">
          <el-form-item label="收货仓">
            <el-input :model-value="warehouseName || '按订单收货仓'" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="7">
          <el-form-item label="收货日期" required>
            <el-date-picker v-model="form.receiptDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item v-if="orderInfo" label="订单信息">
        <div class="order-info">
          <span>{{ orderInfo.supplierName || '-' }}</span>
          <dict-tag :options="erp_os_order_status" :value="orderInfo.orderStatus" />
          <span class="text-muted">期望交期 {{ orderInfo.expectedDate || '-' }}</span>
        </div>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" placeholder="选填" maxlength="255" />
      </el-form-item>
    </el-form>

    <el-row class="mb8">
      <el-col :span="18">
        <span class="text-muted">仅可添加未收满的订单明细；是否需检由后端 IQC 基线自动判定，无需选择。</span>
      </el-col>
      <el-col :span="6" style="text-align: right">
        <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加收货行</el-button>
      </el-col>
    </el-row>

    <el-table :data="rows" border size="small" max-height="420">
      <el-table-column label="序号" type="index" width="55" align="center" />
      <el-table-column label="收货明细" min-width="220">
        <template #default="scope">
          <el-select
            v-model="scope.row.orderDetailId"
            placeholder="选择订单明细"
            filterable
            style="width: 100%"
            @change="handleDetailChange(scope.row)"
          >
            <el-option
              v-for="item in detailOptions(scope.row)"
              :key="item.id"
              :label="`${item.materialCode} ${item.materialName}`"
              :value="item.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="委外方式" width="90" align="center">
        <template #default="scope">{{ scope.row.subcontractMode || '-' }}</template>
      </el-table-column>
      <el-table-column label="计划 / 已收" width="130" align="center">
        <template #default="scope">
          <span v-if="scope.row.planQty !== undefined">
            {{ fmtQty(scope.row.planQty) }} / {{ fmtQty(scope.row.receivedQty) }}
          </span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="未收量" width="95" align="right">
        <template #default="scope">{{ fmtQty(scope.row.remainingQty) }}</template>
      </el-table-column>
      <el-table-column label="关联工序" width="150">
        <template #default="scope">
          <el-select
            v-if="scope.row.subcontractMode === 'PROCESS' && operationOptions(scope.row).length"
            v-model="scope.row.orderOperationId"
            placeholder="可选"
            clearable
            style="width: 100%"
          >
            <el-option
              v-for="item in operationOptions(scope.row)"
              :key="item.id"
              :label="item.operationName || `工序${item.operationSeq}`"
              :value="item.id!"
            />
          </el-select>
          <span v-else class="text-muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="批次号" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="可空" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="收货库区" width="150">
        <template #default="scope">
          <site-selector
            v-if="orderInfo?.inWarehouseId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="orderInfo.inWarehouseId"
            placeholder="选择库区"
            @change="handleZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="先选订单" />
        </template>
      </el-table-column>
      <el-table-column label="收货库位" width="155">
        <template #default="scope">
          <site-selector
            v-if="scope.row.zoneSiteId"
            v-model="scope.row.locationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.zoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="收货数量" width="110">
        <template #default="scope">
          <el-input-number v-model="scope.row.qty" :min="0" :precision="6" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="sum-bar">
      <span>共 {{ rows.length }} 行</span>
      <span>合计数量 <b>{{ fmtQty(totalQty) }}</b></span>
      <span class="text-muted">确认收货后：命中 IQC 基线的行转待检，免检行直接放行</span>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">保存草稿</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.order-info {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}
.sum-bar {
  display: flex;
  gap: 24px;
  padding: 10px 4px 0;
  font-size: 13px;
  color: #606266;
}
.sum-bar b {
  color: #303133;
}
</style>
