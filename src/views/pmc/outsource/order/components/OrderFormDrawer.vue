<script setup lang="ts" name="OrderFormDrawer">
/**
 * 委外订单建单/修改抽屉（仅草稿可编辑）
 *
 * - 头部：供应商 + 外协仓映射（按供应商过滤，仅 ENABLED）+ 收货仓（site WAREHOUSE）
 * - 明细：PROCESS 行必须至少一道工序；PRODUCT 行允许无用料
 * - 用料：planQty = 明细计划量 × 单件用量 × (1+损耗率)，页面只读展示
 * - 模具：资产选择后回填快照，寿命模次用于流转进度
 * - 订单号/金额汇总由服务端计算，页面不提交
 */
import type {
  OsOrderForm,
  OsOrderDetail,
  OsOrderOperation,
  OsOrderMaterial,
  OsOrderMold,
  OsOrderDetailVO,
} from '@/types/api/pmc/outsource/order/order'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { OsOutsideWarehouse } from '@/types/api/pmc/outsource/support/warehouse'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import { addOrder, getOrder, updateOrder } from '@/api/pmc/outsource/order/order'
import { listOutsideWarehouse } from '@/api/pmc/outsource/support/warehouse'
import { listMaterialOptions } from '@/api/plm/material/info'
import { listAssetOptions } from '@/api/gad/asset/base/info'

const props = defineProps<{ supplierOptions: Supplier[] }>()
const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_mode, erp_os_order_type, erp_os_source_type, erp_os_supply_mode, erp_os_pricing_basis, erp_os_mold_owner } =
  useDict(
    'erp_os_mode',
    'erp_os_order_type',
    'erp_os_source_type',
    'erp_os_supply_mode',
    'erp_os_pricing_basis',
    'erp_os_mold_owner',
  )

const visible = ref(false)
const submitting = ref(false)
const title = ref('新建委外订单')
const formRef = ref()
const warehouseOptions = ref<OsOutsideWarehouse[]>([])
const materialOptions = ref<MaterialOption[]>([])
const assetOptions = ref<AssetInfo[]>([])

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const form = reactive<OsOrderForm>({
  id: undefined,
  supplierId: undefined,
  sourceType: 'MANUAL',
  sourceRefNo: undefined,
  orderType: 'PROCESS',
  outWarehouseId: undefined,
  inWarehouseId: undefined,
  orderDate: today(),
  expectedDate: undefined,
  currencyCode: 'CNY',
  taxRate: 0.13,
  remark: undefined,
  details: [],
})

const rules = {
  supplierId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  outWarehouseId: [{ required: true, message: '请选择外协仓', trigger: 'change' }],
  inWarehouseId: [{ required: true, message: '请选择收货仓', trigger: 'change' }],
  orderType: [{ required: true, message: '请选择订单类型', trigger: 'change' }],
  orderDate: [{ required: true, message: '请选择下单日期', trigger: 'change' }],
}

const filteredWarehouses = computed(() => {
  if (!form.supplierId) return warehouseOptions.value
  return warehouseOptions.value.filter((item: OsOutsideWarehouse) => item.supplierId === form.supplierId)
})

function resetForm() {
  form.id = undefined
  form.supplierId = undefined
  form.sourceType = 'MANUAL'
  form.sourceRefNo = undefined
  form.orderType = 'PROCESS'
  form.outWarehouseId = undefined
  form.inWarehouseId = undefined
  form.orderDate = today()
  form.expectedDate = undefined
  form.currencyCode = 'CNY'
  form.taxRate = 0.13
  form.remark = undefined
  form.details = []
}

function loadOptions() {
  if (!warehouseOptions.value.length) {
    listOutsideWarehouse({ pageNum: 1, pageSize: 500, status: 'ENABLED' }).then(
      (res) => (warehouseOptions.value = res.rows || []),
    )
  }
  if (!materialOptions.value.length) {
    listMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  }
  if (!assetOptions.value.length) {
    listAssetOptions().then((res) => (assetOptions.value = res.data || []))
  }
}

function open(id?: string) {
  resetForm()
  visible.value = true
  loadOptions()
  if (id) {
    title.value = '修改委外订单'
    getOrder(id).then((res) => {
      const vo: OsOrderDetailVO = res.data || {}
      const order = vo.order || {}
      Object.assign(form, {
        id: order.id,
        supplierId: order.supplierId,
        sourceType: order.sourceType,
        sourceRefNo: order.sourceRefNo,
        orderType: order.orderType,
        outWarehouseId: order.outWarehouseId,
        inWarehouseId: order.inWarehouseId,
        orderDate: order.orderDate,
        expectedDate: order.expectedDate,
        currencyCode: order.currencyCode,
        taxRate: order.taxRate,
        remark: order.remark,
      })
      form.details = (vo.details || []).map((detail: OsOrderDetail) => ({
        ...detail,
        operations: (vo.operations || []).filter((row: OsOrderOperation) => row.orderDetailId === detail.id),
        materials: (vo.materials || []).filter((row: OsOrderMaterial) => row.orderDetailId === detail.id),
        molds: (vo.molds || []).filter((row: OsOrderMold) => row.orderDetailId === detail.id),
      }))
    })
  } else {
    title.value = '新建委外订单'
  }
}

function nextLineNo(): number {
  return form.details.reduce((max: number, row: OsOrderDetail) => Math.max(max, Number(row.lineNo || 0)), 0) + 1
}

function addDetail() {
  form.details.push({
    lineNo: nextLineNo(),
    subcontractMode: 'PROCESS',
    materialId: undefined,
    planQty: 1,
    pricingBasis: 'PER_UNIT',
    unitPrice: 0,
    taxRate: Number(form.taxRate || 0),
    expectedDate: form.expectedDate,
    operations: [],
    materials: [],
    molds: [],
  })
}

function removeDetail(index: number) {
  form.details.splice(index, 1)
}

function addOperation(detail: OsOrderDetail) {
  if (!detail.operations) detail.operations = []
  detail.operations.push({
    operationSeq: detail.operations.reduce(
      (max: number, row: OsOrderOperation) => Math.max(max, Number(row.operationSeq || 0)),
      0,
    ) + 1,
    operationName: undefined,
    planQty: detail.planQty,
    unitPrice: 0,
  })
}

function removeOperation(detail: OsOrderDetail, index: number) {
  detail.operations?.splice(index, 1)
}

function addMaterial(detail: OsOrderDetail) {
  if (!detail.materials) detail.materials = []
  detail.materials.push({
    lineNo: detail.materials.reduce(
      (max: number, row: OsOrderMaterial) => Math.max(max, Number(row.lineNo || 0)),
      0,
    ) + 1,
    supplyMode: 'COMPANY',
    materialId: undefined,
    perQty: 1,
    lossRate: 0,
    unitCost: 0,
  })
}

function removeMaterial(detail: OsOrderDetail, index: number) {
  detail.materials?.splice(index, 1)
}

function addMold(detail: OsOrderDetail) {
  if (!detail.molds) detail.molds = []
  detail.molds.push({ assetId: undefined, moldOwner: 'COMPANY', cavityCount: 1, lifeShots: 0 })
}

function removeMold(detail: OsOrderDetail, index: number) {
  detail.molds?.splice(index, 1)
}

function onMaterialChange(detail: OsOrderDetail, materialId?: string) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === materialId)
  detail.materialId = materialId
  detail.materialCode = option?.materialCode
  detail.materialName = option?.materialName
  detail.specModel = option?.specModel
  detail.unitId = option?.baseUnitId
}

function onMaterialRowChange(row: OsOrderMaterial, materialId?: string) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === materialId)
  row.materialId = materialId
  row.materialCode = option?.materialCode
  row.materialName = option?.materialName
  row.specModel = option?.specModel
  row.unitId = option?.baseUnitId
}

function onAssetChange(row: OsOrderMold, assetId?: string) {
  const asset = assetOptions.value.find((item: AssetInfo) => item.id === assetId)
  row.assetId = assetId
  row.assetCode = asset?.assetCode
  row.assetName = asset?.assetName
}

function onSupplierChange() {
  const current = warehouseOptions.value.find(
    (item: OsOutsideWarehouse) => item.warehouseSiteId === form.outWarehouseId,
  )
  if (current && current.supplierId !== form.supplierId) {
    form.outWarehouseId = undefined
  }
}

function lineAmount(row: OsOrderDetail): number {
  return Number(((Number(row.planQty) || 0) * (Number(row.unitPrice) || 0)).toFixed(2))
}

function totalAmount(): number {
  return Number(
    form.details.reduce((sum: number, row: OsOrderDetail) => sum + lineAmount(row), 0).toFixed(2),
  )
}

function materialPlanQty(material: OsOrderMaterial, detail: OsOrderDetail): number {
  return Number(
    (
      (Number(detail.planQty) || 0) *
      (Number(material.perQty) || 0) *
      (1 + (Number(material.lossRate) || 0))
    ).toFixed(6),
  )
}

function validateDetails(): string | null {
  if (!form.details.length) return '请至少添加一行订单明细'
  for (let i = 0; i < form.details.length; i++) {
    const detail = form.details[i]
    if (!detail.materialId) return `第 ${i + 1} 行请选择委外物料`
    if (!(Number(detail.planQty) > 0)) return `第 ${i + 1} 行计价数量必须大于 0`
    if (Number(detail.unitPrice) < 0) return `第 ${i + 1} 行单价不能为负`
    if (detail.subcontractMode === 'PROCESS' && (!detail.operations || !detail.operations.length)) {
      return `第 ${i + 1} 行为工序委外，必须至少录入一道工序`
    }
    for (let j = 0; j < (detail.operations || []).length; j++) {
      const operation = detail.operations![j]
      if (!operation.operationName) return `第 ${i + 1} 行第 ${j + 1} 道工序名称必填`
      if (!(Number(operation.planQty) > 0)) return `第 ${i + 1} 行第 ${j + 1} 道工序计划数量必须大于 0`
    }
    for (let j = 0; j < (detail.materials || []).length; j++) {
      const material = detail.materials![j]
      if (!material.supplyMode) return `第 ${i + 1} 行第 ${j + 1} 条用料请选择供料方式`
      if (!material.materialId) return `第 ${i + 1} 行第 ${j + 1} 条用料请选择物料`
    }
    for (let j = 0; j < (detail.molds || []).length; j++) {
      const mold = detail.molds![j]
      if (!mold.assetId) return `第 ${i + 1} 行第 ${j + 1} 条模具请选择资产`
    }
  }
  return null
}

function toPayload(): OsOrderForm {
  return {
    id: form.id,
    supplierId: form.supplierId,
    sourceType: form.sourceType,
    sourceRefNo: form.sourceRefNo,
    orderType: form.orderType,
    outWarehouseId: form.outWarehouseId,
    inWarehouseId: form.inWarehouseId,
    orderDate: form.orderDate,
    expectedDate: form.expectedDate,
    currencyCode: form.currencyCode,
    taxRate: Number(form.taxRate || 0),
    remark: form.remark,
    details: form.details.map((detail: OsOrderDetail) => ({
      id: detail.id,
      lineNo: detail.lineNo,
      subcontractMode: detail.subcontractMode,
      materialId: detail.materialId,
      processId: detail.processId,
      processName: detail.processName,
      woId: detail.woId,
      woNo: detail.woNo,
      woRoutingId: detail.woRoutingId,
      bomId: detail.bomId,
      planQty: Number(detail.planQty || 0),
      pricingBasis: detail.pricingBasis,
      unitPrice: Number(detail.unitPrice || 0),
      taxRate: Number(detail.taxRate ?? form.taxRate ?? 0),
      expectedDate: detail.expectedDate,
      remark: detail.remark,
      operations: (detail.operations || []).map((operation: OsOrderOperation, index: number) => ({
        operationSeq: operation.operationSeq ?? index + 1,
        operationCode: operation.operationCode,
        operationName: operation.operationName,
        planQty: Number(operation.planQty ?? detail.planQty ?? 0),
        unitPrice: Number(operation.unitPrice || 0),
        techRequirement: operation.techRequirement,
        remark: operation.remark,
      })),
      materials: (detail.materials || []).map((material: OsOrderMaterial, index: number) => ({
        id: material.id,
        lineNo: material.lineNo ?? index + 1,
        supplyMode: material.supplyMode,
        materialId: material.materialId,
        perQty: Number(material.perQty ?? 1),
        lossRate: Number(material.lossRate || 0),
        unitCost: Number(material.unitCost || 0),
        remark: material.remark,
      })),
      molds: (detail.molds || []).map((mold: OsOrderMold) => ({
        assetId: mold.assetId,
        moldOwner: mold.moldOwner,
        cavityCount: Number(mold.cavityCount ?? 1),
        lifeShots: Number(mold.lifeShots || 0),
        remark: mold.remark,
      })),
    })),
  }
}

function handleSubmit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const message = validateDetails()
    if (message) {
      proxy.$modal.msgError(message)
      return
    }
    submitting.value = true
    const request = form.id ? updateOrder(form.id!, toPayload()) : addOrder(toPayload())
    request
      .then(() => {
        proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
        visible.value = false
        emit('success')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="title" size="78%" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="供应商" prop="supplierId">
            <el-select v-model="form.supplierId" placeholder="请选择供应商" filterable style="width: 100%" @change="onSupplierChange">
              <el-option v-for="item in props.supplierOptions" :key="item.id" :label="item.supplierName" :value="item.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="外协仓" prop="outWarehouseId">
            <el-select v-model="form.outWarehouseId" placeholder="请先选择供应商" filterable style="width: 100%">
              <el-option
                v-for="item in filteredWarehouses"
                :key="item.id"
                :label="`${item.supplierName || ''} / ${item.warehouseName || ''}`"
                :value="item.warehouseSiteId"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="收货仓" prop="inWarehouseId">
            <site-selector v-model="form.inWarehouseId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择收货仓库" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="订单类型" prop="orderType">
            <el-select v-model="form.orderType" style="width: 100%">
              <el-option v-for="item in erp_os_order_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="来源" prop="sourceType">
            <el-select v-model="form.sourceType" style="width: 100%">
              <el-option v-for="item in erp_os_source_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="来源单号" prop="sourceRefNo">
            <el-input v-model="form.sourceRefNo" placeholder="手工建单可空" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" placeholder="CNY" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="下单日期" prop="orderDate">
            <el-date-picker v-model="form.orderDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="期望交期" prop="expectedDate">
            <el-date-picker v-model="form.expectedDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="税率" prop="taxRate">
            <el-input-number v-model="form.taxRate" :min="0" :max="1" :precision="4" :step="0.01" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" placeholder="备注" clearable />
          </el-form-item>
        </el-col>
      </el-row>

      <div class="section-header">
        <span class="section-title">订单明细</span>
        <el-button type="primary" plain size="small" icon="Plus" @click="addDetail">添加明细</el-button>
        <span class="section-total">合计金额：<b>{{ totalAmount().toFixed(2) }}</b></span>
      </div>

      <el-table :data="form.details" row-key="lineNo" size="small" border>
        <el-table-column type="expand">
          <template #default="scope">
            <div class="sub-section">
              <div class="sub-header">
                <span>工序（PROCESS 必填）</span>
                <el-button type="primary" link icon="Plus" @click="addOperation(scope.row)">添加工序</el-button>
              </div>
              <el-table :data="scope.row.operations || []" size="small" border>
                <el-table-column label="序号" width="60" align="center">
                  <template #default="s">{{ s.$index + 1 }}</template>
                </el-table-column>
                <el-table-column label="工序编码" width="120">
                  <template #default="s"><el-input v-model="s.row.operationCode" placeholder="可选" /></template>
                </el-table-column>
                <el-table-column label="工序名称" min-width="150">
                  <template #default="s"><el-input v-model="s.row.operationName" placeholder="必填" /></template>
                </el-table-column>
                <el-table-column label="计划数量" width="120">
                  <template #default="s">
                    <el-input-number v-model="s.row.planQty" :min="0.000001" :precision="6" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="单价" width="110">
                  <template #default="s">
                    <el-input-number v-model="s.row.unitPrice" :min="0" :precision="4" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="技术要求" min-width="150">
                  <template #default="s"><el-input v-model="s.row.techRequirement" placeholder="可选" /></template>
                </el-table-column>
                <el-table-column label="操作" width="70" align="center">
                  <template #default="s">
                    <el-button link type="danger" icon="Delete" @click="removeOperation(scope.row, s.$index)">删除</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <div class="sub-section">
              <div class="sub-header">
                <span>用料（planQty = 明细数量 × 单件用量 × (1+损耗率)）</span>
                <el-button type="primary" link icon="Plus" @click="addMaterial(scope.row)">添加用料</el-button>
              </div>
              <el-table :data="scope.row.materials || []" size="small" border>
                <el-table-column label="供料方式" width="120">
                  <template #default="s">
                    <el-select v-model="s.row.supplyMode" style="width: 100%">
                      <el-option v-for="item in erp_os_supply_mode" :key="item.value" :label="item.label" :value="item.value" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="物料" min-width="190">
                  <template #default="s">
                    <el-select v-model="s.row.materialId" filterable placeholder="请选择物料" style="width: 100%" @change="(val: string) => onMaterialRowChange(s.row, val)">
                      <el-option v-for="item in materialOptions" :key="item.id" :label="`${item.materialCode} ${item.materialName}`" :value="item.id" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="单件用量" width="120">
                  <template #default="s">
                    <el-input-number v-model="s.row.perQty" :min="0" :precision="6" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="损耗率" width="110">
                  <template #default="s">
                    <el-input-number v-model="s.row.lossRate" :min="0" :max="1" :precision="4" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="需求数量" width="120" align="right">
                  <template #default="s"><span>{{ materialPlanQty(s.row, scope.row) }}</span></template>
                </el-table-column>
                <el-table-column label="单位成本" width="110">
                  <template #default="s">
                    <el-input-number v-model="s.row.unitCost" :min="0" :precision="4" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="70" align="center">
                  <template #default="s">
                    <el-button link type="danger" icon="Delete" @click="removeMaterial(scope.row, s.$index)">删除</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <div class="sub-section">
              <div class="sub-header">
                <span>模具（仅 COMPANY 模具参与寿命模次）</span>
                <el-button type="primary" link icon="Plus" @click="addMold(scope.row)">添加模具</el-button>
              </div>
              <el-table :data="scope.row.molds || []" size="small" border>
                <el-table-column label="模具资产" min-width="190">
                  <template #default="s">
                    <el-select v-model="s.row.assetId" filterable placeholder="请选择资产" style="width: 100%" @change="(val: string) => onAssetChange(s.row, val)">
                      <el-option v-for="item in assetOptions" :key="item.id" :label="`${item.assetCode} ${item.assetName}`" :value="item.id" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="归属" width="120">
                  <template #default="s">
                    <el-select v-model="s.row.moldOwner" style="width: 100%">
                      <el-option v-for="item in erp_os_mold_owner" :key="item.value" :label="item.label" :value="item.value" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column label="型腔数" width="110">
                  <template #default="s">
                    <el-input-number v-model="s.row.cavityCount" :min="1" :precision="0" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="寿命模次" width="110">
                  <template #default="s">
                    <el-input-number v-model="s.row.lifeShots" :min="0" :precision="0" :controls="false" style="width: 100%" />
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="70" align="center">
                  <template #default="s">
                    <el-button link type="danger" icon="Delete" @click="removeMold(scope.row, s.$index)">删除</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="行号" width="60" align="center">
          <template #default="scope">{{ scope.row.lineNo }}</template>
        </el-table-column>
        <el-table-column label="委外方式" width="120">
          <template #default="scope">
            <el-select v-model="scope.row.subcontractMode" style="width: 100%">
              <el-option v-for="item in erp_os_mode" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="物料" min-width="190">
          <template #default="scope">
            <el-select
              v-model="scope.row.materialId"
              filterable
              placeholder="请选择物料"
              style="width: 100%"
              @change="(val: string) => onMaterialChange(scope.row, val)"
            >
              <el-option
                v-for="item in materialOptions"
                :key="item.id"
                :label="`${item.materialCode} ${item.materialName}`"
                :value="item.id"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="计划数量" width="120">
          <template #default="scope">
            <el-input-number v-model="scope.row.planQty" :min="0.000001" :precision="6" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="计价依据" width="110">
          <template #default="scope">
            <el-select v-model="scope.row.pricingBasis" style="width: 100%">
              <el-option v-for="item in erp_os_pricing_basis" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="单价" width="110">
          <template #default="scope">
            <el-input-number v-model="scope.row.unitPrice" :min="0" :precision="4" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="税率" width="100">
          <template #default="scope">
            <el-input-number v-model="scope.row.taxRate" :min="0" :max="1" :precision="4" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="行金额" width="110" align="right">
          <template #default="scope">{{ lineAmount(scope.row).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column label="期望交期" width="130">
          <template #default="scope">
            <el-date-picker v-model="scope.row.expectedDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" icon="Delete" @click="removeDetail(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存草稿</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.section-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0 8px;
}
.section-title {
  font-weight: 600;
}
.section-total {
  margin-left: auto;
  color: #606266;
}
.sub-section {
  padding: 8px 16px;
}
.sub-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
  color: #606266;
}
</style>
