<script setup lang="ts" name="ReturnFormDialog">
/**
 * 委外退补料单表单（草稿新增 / 编辑）
 *
 * - 三类单据：REMAIN_RETURN 余料退回 / DEFECT_RETURN 不良退修 / REPLENISH_ISSUE 客供补发
 * - REMAIN/REPLENISH 以 COMPANY 用料为锚；DEFECT 以订单明细（成品行）为锚，回减收货量
 * - 可退/可补量：REMAIN = 已发 - 已耗 - 已退；REPLENISH = 计划 - 已发 + 已退；DEFECT 提示不良量
 * - 头仓库为本厂 WAREHOUSE 地点；行库位上级须为 ZONE（后端校验）
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { OsOrderDetail, OsOrderMaterial } from '@/types/api/pmc/outsource/order/order'
import type { OsReturnForm, OsReturnLine, OsMaterialReturnDetailVO } from '@/types/api/pmc/outsource/order/return'
import { addReturn, getReturn, updateReturn } from '@/api/pmc/outsource/order/return'
import { getOrder } from '@/api/pmc/outsource/order/order'

/** 退补料行编辑态：按类型使用用料锚或明细锚 */
interface ReturnRow {
  orderMaterialId?: string
  orderDetailId?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  /** 上限提示：可退/可补/不良数量 */
  upperQty?: number
  /** 库区（按本厂仓子树级联，不提交，后端由库位反推） */
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
  qty?: number
  remark?: string
}

const props = defineProps<{ orderOptions: OsOrder[] }>()
const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_order_status, erp_os_return_type } = useDict('erp_os_order_status', 'erp_os_return_type')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const title = ref('新建退补料单')
const orderInfo = ref<OsOrder | null>(null)
const orderMaterials = ref<OsOrderMaterial[]>([])
const orderDetails = ref<OsOrderDetail[]>([])
const rows = ref<ReturnRow[]>([])

const form = reactive<OsReturnForm>({
  id: undefined,
  orderId: '',
  returnType: 'REMAIN_RETURN',
  returnDate: '',
  warehouseId: undefined,
  remark: undefined,
  lines: [],
})

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function num(value?: number | string | null): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fmtQty(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '0'
  return String(Number(Number(value).toFixed(6)))
}

/** 客供用料（REMAIN/REPLENISH 可选） */
const companyMaterials = computed(() =>
  orderMaterials.value.filter((item: OsOrderMaterial) => item.supplyMode === 'COMPANY'),
)

/** 已质检不良的订单明细（DEFECT 可选） */
const defectDetails = computed(() =>
  orderDetails.value.filter((item: OsOrderDetail) => num(item.rejectedQty) > 0),
)

/** DEFECT 行下拉候选：不良明细 + 当前已选行（编辑回填防丢） */
function defectOptions(row: ReturnRow): OsOrderDetail[] {
  const options = defectDetails.value
  if (row.orderDetailId && !options.some((item: OsOrderDetail) => item.id === row.orderDetailId)) {
    const selected = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
    if (selected) return [selected, ...options]
  }
  return options
}

const isDefect = computed(() => form.returnType === 'DEFECT_RETURN')

/** 库存动作方向（确认前只读预览） */
const directionText = computed(() => {
  switch (form.returnType) {
    case 'REMAIN_RETURN':
      return '外协仓 → 本厂仓：余料回收入库，外协台账扣减并回补本厂库存'
    case 'REPLENISH_ISSUE':
      return '本厂仓 → 外协仓：客供补发出库，写入外协台账并累计已发数量'
    case 'DEFECT_RETURN':
      return '本厂 HOLD 库存出库：不良品退修/报废，回减订单行已收数量'
    default:
      return ''
  }
})

const totalQty = computed(() => rows.value.reduce((sum: number, row: ReturnRow) => sum + num(row.qty), 0))

function resetForm() {
  form.id = undefined
  form.orderId = ''
  form.returnType = 'REMAIN_RETURN'
  form.returnDate = today()
  form.warehouseId = undefined
  form.remark = undefined
  rows.value = []
  orderInfo.value = null
  orderMaterials.value = []
  orderDetails.value = []
}

/** 加载订单快照（用料 + 明细） */
function loadOrder(orderId: string): Promise<unknown> {
  if (!orderId) return Promise.resolve()
  loading.value = true
  return getOrder(orderId)
    .then((res) => {
      const vo = res.data || {}
      orderInfo.value = vo.order || null
      orderMaterials.value = vo.materials || []
      orderDetails.value = vo.details || []
    })
    .finally(() => {
      loading.value = false
    })
}

function open(id?: string) {
  resetForm()
  visible.value = true
  if (id) {
    title.value = '编辑退补料单'
    loadReturn(id)
  } else {
    title.value = '新建退补料单'
    if (props.orderOptions.length === 1) {
      form.orderId = props.orderOptions[0].id || ''
      loadOrder(form.orderId)
    }
  }
}

function loadReturn(id: string) {
  loading.value = true
  getReturn(id)
    .then((res) => {
      const vo: OsMaterialReturnDetailVO = res.data || {}
      const materialReturn = vo.materialReturn || {}
      form.id = materialReturn.id
      form.orderId = materialReturn.orderId || ''
      form.returnType = materialReturn.returnType || 'REMAIN_RETURN'
      form.returnDate = materialReturn.returnDate || today()
      form.warehouseId = materialReturn.warehouseId
      form.remark = materialReturn.remark
      orderMaterials.value = vo.orderMaterials || []
      orderDetails.value = vo.orderDetails || []
      orderInfo.value =
        props.orderOptions.find((item: OsOrder) => item.id === form.orderId) || {
          id: form.orderId,
          orderStatus: undefined,
        }
      rows.value = (vo.details || []).map((detail) => {
        const row: ReturnRow = {
          orderMaterialId: detail.orderMaterialId,
          materialId: detail.materialId,
          materialCode: detail.materialCode,
          materialName: detail.materialName,
          specModel: detail.specModel,
          zoneSiteId: detail.zoneSiteId,
          locationSiteId: detail.locationSiteId,
          lotNo: detail.lotNo,
          qty: detail.qty,
        }
        if (form.returnType === 'DEFECT_RETURN') {
          // 明细表不持久化订单行，按成品物料反查；同物料多行时留空由用户重选
          const candidates = orderDetails.value.filter((item: OsOrderDetail) => item.materialId === detail.materialId)
          if (candidates.length === 1) {
            row.orderDetailId = candidates[0].id
          }
        }
        fillUpperQty(row)
        return row
      })
    })
    .finally(() => {
      loading.value = false
    })
}

/** 按类型计算行上限并提示 */
function fillUpperQty(row: ReturnRow) {
  if (form.returnType === 'REMAIN_RETURN') {
    const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === row.orderMaterialId)
    if (material) {
      row.upperQty = num(material.issuedQty) - num(material.consumedQty) - num(material.returnedQty)
    }
  } else if (form.returnType === 'REPLENISH_ISSUE') {
    const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === row.orderMaterialId)
    if (material) {
      row.upperQty = num(material.planQty) - num(material.issuedQty) + num(material.returnedQty)
    }
  } else if (form.returnType === 'DEFECT_RETURN') {
    const detail = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
    if (detail) {
      row.upperQty = num(detail.rejectedQty)
    }
  }
}

/** 类型切换：锚类型变化，清空全部行 */
function handleTypeChange() {
  rows.value = []
}

/** 本厂仓切换：库区/库位基于仓子树，须清空 */
function handleWarehouseChange() {
  rows.value.forEach((row: ReturnRow) => {
    row.zoneSiteId = undefined
    row.locationSiteId = undefined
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

/** REMAIN/REPLENISH：选择客供用料 */
function handleMaterialChange(row: ReturnRow) {
  const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === row.orderMaterialId)
  if (!material) return
  row.materialId = material.materialId
  row.materialCode = material.materialCode
  row.materialName = material.materialName
  row.specModel = material.specModel
  fillUpperQty(row)
  const upper = num(row.upperQty)
  if (upper > 0) {
    row.qty = Number(upper.toFixed(6))
  }
}

/** DEFECT：选择订单明细（成品行） */
function handleDetailChange(row: ReturnRow) {
  const detail = orderDetails.value.find((item: OsOrderDetail) => item.id === row.orderDetailId)
  if (!detail) return
  row.materialId = detail.materialId
  row.materialCode = detail.materialCode
  row.materialName = detail.materialName
  row.specModel = detail.specModel
  fillUpperQty(row)
  const upper = num(row.upperQty)
  if (upper > 0) {
    row.qty = Number(upper.toFixed(6))
  }
}

/** 库区切换：清空库位 */
function handleZoneChange(row: ReturnRow) {
  row.locationSiteId = undefined
}

/** 行必填 + 同锚行合计上限校验 */
function validateRows(): boolean {
  for (let index = 0; index < rows.value.length; index++) {
    const row = rows.value[index]
    const line = index + 1
    if (isDefect.value ? !row.orderDetailId : !row.orderMaterialId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择${isDefect.value ? '订单明细' : '客供用料'}`)
      return false
    }
    if (!row.zoneSiteId || !row.locationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择库区与库位`)
      return false
    }
    if (!row.qty || Number(row.qty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：数量必须大于 0`)
      return false
    }
  }
  const usedQty = new Map<string, number>()
  rows.value.forEach((row: ReturnRow) => {
    const key = (isDefect.value ? row.orderDetailId : row.orderMaterialId) || ''
    usedQty.set(key, (usedQty.get(key) || 0) + num(row.qty))
  })
  for (const [key, qty] of usedQty.entries()) {
    const row = rows.value.find((item: ReturnRow) => (isDefect.value ? item.orderDetailId : item.orderMaterialId) === key)
    if (!row) continue
    const upper = num(row.upperQty)
    if (qty > upper + 0.000001) {
      const label = isDefect.value ? '不良数量' : form.returnType === 'REMAIN_RETURN' ? '可退量' : '可补量'
      proxy.$modal.msgWarning(`第 ${rows.value.indexOf(row) + 1} 行：本次合计 ${fmtQty(qty)} 超过${label} ${fmtQty(upper)}`)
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
  if (!form.returnType) {
    proxy.$modal.msgWarning('请选择单据类型')
    return
  }
  if (!form.returnDate) {
    proxy.$modal.msgWarning('请选择退补料日期')
    return
  }
  if (!form.warehouseId) {
    proxy.$modal.msgWarning('请选择本厂仓')
    return
  }
  if (rows.value.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条明细')
    return
  }
  if (!validateRows()) return
  form.lines = rows.value.map((row: ReturnRow) => {
    const line: OsReturnLine = {
      locationSiteId: row.locationSiteId || '',
      lotNo: row.lotNo || undefined,
      qty: num(row.qty),
      remark: row.remark || undefined,
    }
    if (isDefect.value) {
      line.orderDetailId = row.orderDetailId
      line.materialId = row.materialId
      line.materialCode = row.materialCode
      line.materialName = row.materialName
      line.specModel = row.specModel
    } else {
      line.orderMaterialId = row.orderMaterialId
    }
    return line
  })
  submitting.value = true
  const request = form.id ? updateReturn(form.id, form) : addReturn(form)
  request
    .then(() => {
      proxy.$modal.msgSuccess('保存成功，确认后按类型执行库存动作')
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
  <el-dialog v-model="visible" :title="title" width="1150px" append-to-body destroy-on-close :close-on-click-modal="false">
    <el-form :model="form" label-width="95px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="9">
          <el-form-item label="委外订单" required>
            <el-select
              v-model="form.orderId"
              placeholder="选择订单"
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
        <el-col :span="8">
          <el-form-item label="单据类型" required>
            <el-select v-model="form.returnType" style="width: 100%" @change="handleTypeChange">
              <el-option v-for="item in erp_os_return_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="7">
          <el-form-item label="日期" required>
            <el-date-picker v-model="form.returnDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="9">
          <el-form-item label="本厂仓" required>
            <site-selector v-model="form.warehouseId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="选择本厂仓库" @change="handleWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="15">
          <el-form-item label="订单信息">
            <div v-if="orderInfo" class="order-info">
              <span>{{ orderInfo.supplierName || '-' }}</span>
              <dict-tag v-if="orderInfo.orderStatus" :options="erp_os_order_status" :value="orderInfo.orderStatus" />
              <span class="text-muted">期望交期 {{ orderInfo.expectedDate || '-' }}</span>
            </div>
            <span v-else class="text-muted">选择订单后展示</span>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="备注">
        <el-input v-model="form.remark" placeholder="选填" maxlength="255" />
      </el-form-item>
    </el-form>

    <el-alert :title="directionText" type="info" :closable="false" show-icon class="mb8" />

    <el-row class="mb8">
      <el-col :span="18">
        <span v-if="isDefect" class="text-muted">
          不良退修按订单成品行出库本厂 HOLD 库存，数量以不良数为上限；批次建议填写以便追溯。
        </span>
        <span v-else class="text-muted">
          仅展示客供（COMPANY）用料；{{ form.returnType === 'REMAIN_RETURN' ? '可退量 = 已发 - 已耗 - 已退' : '可补量 = 计划 - 已发 + 已退' }}。
        </span>
      </el-col>
      <el-col :span="6" style="text-align: right">
        <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加明细行</el-button>
      </el-col>
    </el-row>

    <el-table :data="rows" border size="small" max-height="400">
      <el-table-column label="序号" type="index" width="55" align="center" />
      <el-table-column :label="isDefect ? '订单明细（成品行）' : '客供用料'" min-width="230">
        <template #default="scope">
          <el-select
            v-if="isDefect"
            v-model="scope.row.orderDetailId"
            placeholder="选择订单明细"
            filterable
            style="width: 100%"
            @change="handleDetailChange(scope.row)"
          >
            <el-option
              v-for="item in defectOptions(scope.row)"
              :key="item.id"
              :label="`${item.materialCode} ${item.materialName}`"
              :value="item.id!"
            />
          </el-select>
          <el-select
            v-else
            v-model="scope.row.orderMaterialId"
            placeholder="选择客供用料"
            filterable
            style="width: 100%"
            @change="handleMaterialChange(scope.row)"
          >
            <el-option
              v-for="item in companyMaterials"
              :key="item.id"
              :label="`${item.materialCode} ${item.materialName}`"
              :value="item.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="规格型号" width="110" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column :label="isDefect ? '不良数量' : form.returnType === 'REMAIN_RETURN' ? '可退量' : '可补量'" width="100" align="right">
        <template #default="scope">
          <span :class="{ 'text-danger': num(scope.row.upperQty) <= 0 }">{{ fmtQty(scope.row.upperQty) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="库区" width="150">
        <template #default="scope">
          <site-selector
            v-if="form.warehouseId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="form.warehouseId"
            placeholder="选择库区"
            @change="handleZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="先选本厂仓" />
        </template>
      </el-table-column>
      <el-table-column label="库位" width="155">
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
      <el-table-column label="批次号" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="可空" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="数量" width="105">
        <template #default="scope">
          <el-input-number v-model="scope.row.qty" :min="0" :precision="6" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="行备注" width="130">
        <template #default="scope">
          <el-input v-model="scope.row.remark" placeholder="选填" maxlength="255" />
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
.text-danger {
  color: #f56c6c;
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
