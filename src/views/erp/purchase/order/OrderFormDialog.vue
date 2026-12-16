<script setup lang="ts" name="OrderFormDialog">
/**
 * 采购订单新增/修改对话框
 *
 * - 单号/金额/执行状态由服务端计算，表单只写业务字段
 * - 行含税金额实时按「数量 × 含税单价」预览，最终以服务端重算结果为准
 * - 修改时已收货行只允许调大数量，避免把执行进度改乱（服务端会再次校验）
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { PurchaseOrder, PurchaseOrderItem } from '@/types/api/erp/purchase/order/order'
import { addOrder, getOrder, updateOrder } from '@/api/erp/purchase/order/order'
import {
  listPurchaseMaterialOptions,
  listPurchaseSupplierOptions,
  listPurchaseUnitOptions,
  type PurchaseUnitOption,
} from '@/api/erp/purchase/sourcing/option'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_asset_category } = useDict('erp_asset_category')

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const formRef = ref()
const form = ref<PurchaseOrder>({ items: [] })

const materialOptions = ref<MaterialOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const unitOptions = ref<PurchaseUnitOption[]>([])
const optionsLoaded = ref(false)

const rules = reactive({
  supplierId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  orderDate: [{ required: true, message: '下单日期不能为空', trigger: 'change' }],
  deliveryDate: [{ required: true, message: '约定交货日期不能为空', trigger: 'change' }],
})

function ensureOptions() {
  if (optionsLoaded.value) return
  optionsLoaded.value = true
  listPurchaseMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  listPurchaseUnitOptions().then((res) => (unitOptions.value = res.data || []))
}

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function newItem(): PurchaseOrderItem {
  return { orderQty: 1, unitPrice: 0, taxRate: 13, assetFlag: '0' }
}

function open(row?: PurchaseOrder) {
  ensureOptions()
  if (row?.id) {
    getOrder(row.id).then((res) => {
      const data = res.data || {}
      form.value = { ...data, items: (data.items || []).map(toEditableItem) }
      title.value = '修改采购订单'
      visible.value = true
    })
  } else {
    form.value = {
      currency: 'CNY',
      taxRate: 13,
      paymentDays: 30,
      orderDate: today(),
      deliveryDate: today(),
      items: [newItem()],
    }
    title.value = '新增采购订单'
    visible.value = true
  }
}

function toEditableItem(item: PurchaseOrderItem): PurchaseOrderItem {
  return {
    id: item.id,
    materialId: item.materialId,
    materialCode: item.materialCode,
    materialName: item.materialName,
    specModel: item.specModel,
    unitId: item.unitId,
    unitName: item.unitName,
    assetFlag: item.assetFlag || '0',
    assetCategory: item.assetCategory,
    orderQty: item.orderQty,
    unitPrice: item.unitPrice,
    taxRate: item.taxRate,
    deliveryDate: item.deliveryDate,
    receivedQty: item.receivedQty,
    remainQty: item.remainQty,
  }
}

function handleMaterialChange(row: PurchaseOrderItem, materialId: string) {
  const material = materialOptions.value.find((item: MaterialOption) => item.id === materialId)
  if (!material) return
  row.materialCode = material.materialCode
  row.materialName = material.materialName
  row.specModel = material.specModel
  if (material.baseUnitId) {
    row.unitId = material.baseUnitId
  }
}

/** 取消资产类时清空大类，避免脏值随行提交 */
function handleAssetFlagChange(row: PurchaseOrderItem) {
  if (row.assetFlag !== '1') {
    row.assetCategory = undefined
  }
}

/** 行含税金额预览（最终以后端重算为准） */
function lineTotal(row: PurchaseOrderItem): number {
  return Number(((Number(row.orderQty) || 0) * (Number(row.unitPrice) || 0)).toFixed(2))
}

function addItem() {
  form.value.items = [...(form.value.items || []), newItem()]
}

function removeItem(index: number) {
  form.value.items = (form.value.items || []).filter((_: PurchaseOrderItem, i: number) => i !== index)
}

function validateItems(): string | null {
  const items = form.value.items || []
  if (items.length === 0) return '请至少添加一条明细'
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!item.materialId) return `第 ${i + 1} 行请选择物料`
    if (!item.unitId) return `第 ${i + 1} 行请选择计量单位`
    if (item.assetFlag === '1' && !item.assetCategory) return `第 ${i + 1} 行已勾选资产类，请选择资产大类`
    if (!item.orderQty || item.orderQty <= 0) return `第 ${i + 1} 行订购数量必须大于 0`
    if (Number(item.orderQty) < Number(item.receivedQty || 0)) return `第 ${i + 1} 行订购数量不能小于已收货数量`
  }
  return null
}

function toPayload(): PurchaseOrder {
  return {
    id: form.value.id,
    // 乐观锁版本号：回填时从详情带入，保存时原样回传，否则后端按 409 拒绝（DEF-005）
    version: form.value.version,
    supplierId: form.value.supplierId,
    orderDate: form.value.orderDate,
    deliveryDate: form.value.deliveryDate,
    currency: form.value.currency || 'CNY',
    taxRate: form.value.taxRate ?? 13,
    paymentDays: form.value.paymentDays ?? 30,
    remark: form.value.remark,
    items: (form.value.items || []).map((item: PurchaseOrderItem, index: number) => ({
      id: item.id,
      lineNo: (index + 1) * 10,
      materialId: item.materialId,
      unitId: item.unitId,
      orderQty: item.orderQty,
      unitPrice: item.unitPrice ?? 0,
      taxRate: item.taxRate ?? form.value.taxRate ?? 13,
      deliveryDate: item.deliveryDate || form.value.deliveryDate,
      assetFlag: item.assetFlag || '0',
      assetCategory: item.assetFlag === '1' ? item.assetCategory : undefined,
    })),
  }
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const message = validateItems()
    if (message) {
      proxy.$modal.msgWarning(message)
      return
    }
    const payload = toPayload()
    submitting.value = true
    const action = payload.id ? updateOrder(payload) : addOrder(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(payload.id ? '修改成功' : '新增成功')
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
  <el-dialog :title="title" v-model="visible" width="1280px" top="6vh" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="供应商" prop="supplierId">
            <el-select v-model="form.supplierId" placeholder="请选择供应商" filterable style="width: 100%">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="supplier.supplierName!"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="下单日期" prop="orderDate">
            <el-date-picker v-model="form.orderDate" type="date" value-format="YYYY-MM-DD" placeholder="下单日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="约定交货" prop="deliveryDate">
            <el-date-picker v-model="form.deliveryDate" type="date" value-format="YYYY-MM-DD" placeholder="交货日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="结算币种" prop="currency">
            <el-input v-model="form.currency" placeholder="CNY" maxlength="16" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="默认税率%" prop="taxRate">
            <el-input-number v-model="form.taxRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="账期(天)" prop="paymentDays">
            <el-input-number v-model="form.paymentDays" :min="0" :precision="0" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">订单明细</el-divider>

      <el-table :data="form.items" border size="small" class="item-table">
        <el-table-column label="物料" min-width="230">
          <template #default="scope">
            <el-select
              v-model="scope.row.materialId"
              filterable
              placeholder="选择物料"
              style="width: 100%"
              @change="(value: string) => handleMaterialChange(scope.row, value)"
            >
              <el-option
                v-for="material in materialOptions"
                :key="material.id"
                :label="`${material.materialCode || ''} ${material.materialName || ''}`"
                :value="material.id!"
              >
                <span>{{ material.materialCode }} {{ material.materialName }}</span>
                <span class="option-sub">{{ material.specModel }}</span>
              </el-option>
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="规格型号" prop="specModel" min-width="120" show-overflow-tooltip />
        <el-table-column label="资产类" width="90" align="center">
          <template #default="scope">
            <el-switch
              v-model="scope.row.assetFlag"
              active-value="1"
              inactive-value="0"
              @change="handleAssetFlagChange(scope.row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="资产大类" width="130">
          <template #default="scope">
            <el-select
              v-model="scope.row.assetCategory"
              :disabled="scope.row.assetFlag !== '1'"
              placeholder="资产类必选"
              clearable
              style="width: 100%"
            >
              <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="单位" width="110">
          <template #default="scope">
            <el-select v-model="scope.row.unitId" placeholder="单位" filterable style="width: 100%">
              <el-option v-for="unit in unitOptions" :key="unit.value" :label="unit.label" :value="unit.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="订购数量" width="120">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.orderQty"
              :min="Number(scope.row.receivedQty || 0.000001)"
              :precision="3"
              :controls="false"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="含税单价" width="120">
          <template #default="scope">
            <el-input-number v-model="scope.row.unitPrice" :min="0" :precision="2" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="税率%" width="100">
          <template #default="scope">
            <el-input-number v-model="scope.row.taxRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="含税金额" width="110" align="right">
          <template #default="scope">{{ lineTotal(scope.row).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column v-if="form.id" label="已收货" prop="receivedQty" width="90" align="right" />
        <el-table-column label="行交货" width="145">
          <template #default="scope">
            <el-date-picker
              v-model="scope.row.deliveryDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选填"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="scope">
            <el-button link type="danger" icon="Delete" @click="removeItem(scope.$index)" />
          </template>
        </el-table-column>
      </el-table>

      <el-button class="add-line" type="primary" plain icon="Plus" size="small" @click="addItem">添加明细行</el-button>
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.item-table {
  width: 100%;
}
.add-line {
  margin-top: 10px;
}
.option-sub {
  float: right;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
