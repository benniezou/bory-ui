<script setup lang="ts" name="SalesOrderFormDialog">
/**
 * 销售订单新建对话框
 *
 * - 选客户自动带出币种/税率/付款条件/默认发货仓库/默认联系人/默认收货地址
 * - 行价税金额实时预览，保存后由服务端按价税分离口径重算
 * - 只建草稿：审核锁库在列表页完成，发货在发货页完成
 */
import type { Customer } from '@/types/api/erp/customer/info'
import type { ContractLineOption } from '@/types/api/erp/customer/contract'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { SiteNode } from '@/types/api/gad/site'
import type { SalesOrder, SalesOrderLine } from '@/types/api/erp/sales/order'
import { addOrder, getCustomerDefaults } from '@/api/erp/sales/order'
import { listContractLineOptions } from '@/api/erp/customer/contract'
import { listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'

/** 单位选项：code 为字典 erp_material_unit 的 dict_code */
interface UnitOption {
  code: string
  label: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_customer_payment_term } = useDict('erp_customer_payment_term')

const visible = ref(false)
const submitting = ref(false)
const loadingDefaults = ref(false)
const creditLimit = ref(0)
const materialOptions = ref<MaterialOption[]>([])
const unitOptions = ref<UnitOption[]>([])
const contractOptions = ref<ContractLineOption[]>([])
const rows = ref<SalesOrderLine[]>([])

const form = reactive<SalesOrder>({})

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function addDays(base: string, days: number): string {
  const date = new Date(`${base}T00:00:00`)
  date.setDate(date.getDate() + days)
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function unitLabel(code?: string): string {
  if (!code) return ''
  return unitOptions.value.find((item: UnitOption) => item.code === String(code))?.label || ''
}

function emptyRow(): SalesOrderLine {
  return { orderQty: 1, unitPriceExclTax: 0, taxRate: form.taxRate ?? 13 }
}

/** 物料与单位字典只加载一次 */
function loadOptions() {
  if (materialOptions.value.length === 0) {
    listMaterialOptions().then((res) => {
      materialOptions.value = res.data || []
    })
  }
  if (unitOptions.value.length === 0) {
    getDicts('erp_material_unit').then((res) => {
      unitOptions.value = (res.data || []).map((item: any) => ({
        code: String(item.dictCode),
        label: item.dictLabel,
      }))
    })
  }
}

function open() {
  visible.value = true
  const day = today()
  form.id = undefined
  form.orderType = 'STANDARD'
  form.customerId = undefined
  form.customerCode = ''
  form.customerName = ''
  form.contactId = undefined
  form.contactName = ''
  form.contactPhone = ''
  form.shippingAddressId = undefined
  form.receiverName = ''
  form.receiverPhone = ''
  form.shippingAddress = ''
  form.warehouseSiteId = undefined
  form.warehouseName = ''
  form.orderDate = day
  form.deliveryDate = addDays(day, 7)
  form.currency = 'CNY'
  form.taxRate = 13
  form.paymentTerm = ''
  form.salesperson = ''
  form.remark = ''
  creditLimit.value = 0
  contractOptions.value = []
  rows.value = [emptyRow()]
  loadOptions()
}

/** 选客户：带出履约默认值（地址/联系人/税率/账期/默认仓库/授信） */
function handleCustomerChange(customer?: Customer) {
  if (!customer?.id) {
    form.customerId = undefined
    form.customerCode = ''
    form.customerName = ''
    contractOptions.value = []
    return
  }
  form.customerId = customer.id
  form.customerCode = customer.customerCode
  form.customerName = customer.customerName
  loadContractOptions(customer.id)
  loadingDefaults.value = true
  getCustomerDefaults(customer.id)
    .then((res) => {
      const data = res.data || {}
      form.currency = data.currency || 'CNY'
      form.taxRate = Number(data.taxRate ?? 0)
      form.paymentTerm = data.paymentTerm || ''
      creditLimit.value = Number(data.creditLimit ?? 0)
      form.contactId = data.contactId || undefined
      form.contactName = data.contactName || ''
      form.contactPhone = data.contactPhone || ''
      form.shippingAddressId = data.addressId || undefined
      form.receiverName = data.receiverName || ''
      form.receiverPhone = data.receiverPhone || ''
      form.shippingAddress = data.shippingAddress || ''
      if (data.defaultWarehouseSiteId) {
        form.warehouseSiteId = data.defaultWarehouseSiteId
        form.warehouseName = data.defaultWarehouseName || ''
      }
      rows.value.forEach((row: SalesOrderLine) => {
        row.taxRate = form.taxRate
      })
    })
    .finally(() => {
      loadingDefaults.value = false
    })
}

function handleWarehouseChange(node?: SiteNode) {
  form.warehouseName = node?.siteName || ''
}

/** 选物料：带出编码/名称/规格/基本单位（保存时以主档覆盖） */
function handleMaterialChange(row: SalesOrderLine) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  if (!option) return
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.baseUom = unitLabel(option.baseUnitId)
  // 物料改变后，已引用的合约行不再匹配时自动解绑，价格恢复可编辑
  if (row.contractLineId) {
    const contractOption = contractOptions.value.find((item: ContractLineOption) => item.id === row.contractLineId)
    if (contractOption && contractOption.materialId !== row.materialId) {
      row.contractLineId = undefined
    }
  }
}

/** 加载客户当前有效合约行（剩余额度 > 0） */
function loadContractOptions(customerId: string) {
  contractOptions.value = []
  listContractLineOptions(customerId).then((res) => {
    contractOptions.value = res.data || []
  })
}

/** 某行可选的合约行：已选物料时只保留该物料 */
function contractOptionsForRow(row: SalesOrderLine): ContractLineOption[] {
  if (!row.materialId) return contractOptions.value
  return contractOptions.value.filter((item: ContractLineOption) => item.materialId === row.materialId)
}

/**
 * 选合约行：锁定物料与未税单价
 *
 * 未税价由服务端按合约口径换算（含税价按合约税率还原），保证与下单额度/价格校验完全一致。
 */
function handleContractChange(row: SalesOrderLine) {
  if (!row.contractLineId) return
  const option = contractOptions.value.find((item: ContractLineOption) => item.id === row.contractLineId)
  if (!option) return
  row.materialId = option.materialId
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.baseUom = option.baseUom
  if (option.taxRate !== undefined && option.taxRate !== null) row.taxRate = Number(option.taxRate)
  row.unitPriceExclTax = Number(option.unitPriceExclTax ?? option.contractPrice ?? 0)
}

function inclUnit(row: SalesOrderLine): number {
  const price = Number(row.unitPriceExclTax) || 0
  const rate = Number(row.taxRate ?? form.taxRate) || 0
  return Number((price * (1 + rate / 100)).toFixed(6))
}

function lineExcl(row: SalesOrderLine): number {
  return Number(((Number(row.orderQty) || 0) * (Number(row.unitPriceExclTax) || 0)).toFixed(2))
}

function lineIncl(row: SalesOrderLine): number {
  return Number(((Number(row.orderQty) || 0) * inclUnit(row)).toFixed(2))
}

function lineTax(row: SalesOrderLine): number {
  return Number((lineIncl(row) - lineExcl(row)).toFixed(2))
}

function totalIncl(): number {
  return Number(rows.value.reduce((sum: number, row: SalesOrderLine) => sum + lineIncl(row), 0).toFixed(2))
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function validate(): string | null {
  if (!form.customerId) return '请选择客户'
  if (!form.warehouseSiteId) return '请选择发货仓库'
  if (!form.orderDate) return '请选择订单日期'
  if (!form.deliveryDate) return '请选择交货日期'
  const validRows = rows.value.filter((row: SalesOrderLine) => row.materialId)
  if (validRows.length === 0) return '请至少添加一条物料明细'
  for (let index = 0; index < validRows.length; index++) {
    const row = validRows[index]
    const line = index + 1
    if (!row.orderQty || Number(row.orderQty) <= 0) return `第 ${line} 行：订购数量必须大于 0`
    if (Number(row.unitPriceExclTax) < 0) return `第 ${line} 行：不含税单价不能为负数`
  }
  // 合约额度：同一合约行被多行引用时按合计校验（服务端仍会行锁硬校验）
  const contractUsage = new Map<string, number>()
  rows.value
    .filter((row: SalesOrderLine) => row.materialId && row.contractLineId)
    .forEach((row: SalesOrderLine) => {
      contractUsage.set(row.contractLineId!, (contractUsage.get(row.contractLineId!) || 0) + (Number(row.orderQty) || 0))
    })
  for (const [contractLineId, qty] of contractUsage) {
    const option = contractOptions.value.find((item: ContractLineOption) => item.id === contractLineId)
    if (option && qty > Number(option.availableQty ?? 0)) {
      return `合约【${option.systemCode}】行${option.lineNo} 剩余额度 ${Number(option.availableQty ?? 0)}，本次合计 ${qty}，请调整数量`
    }
  }
  if (creditLimit.value > 0 && totalIncl() > creditLimit.value) {
    return `客户信用额度不足：额度 ${creditLimit.value.toFixed(2)}，本次价税合计 ${totalIncl().toFixed(2)}`
  }
  return null
}

function submit() {
  const message = validate()
  if (message) {
    proxy.$modal.msgWarning(message)
    return
  }
  const validRows = rows.value.filter((row: SalesOrderLine) => row.materialId)
  const payload: SalesOrder = {
    customerId: form.customerId,
    warehouseSiteId: form.warehouseSiteId,
    orderDate: form.orderDate,
    deliveryDate: form.deliveryDate,
    currency: form.currency,
    taxRate: form.taxRate,
    paymentTerm: form.paymentTerm,
    salesperson: form.salesperson,
    contactId: form.contactId,
    contactName: form.contactName,
    contactPhone: form.contactPhone,
    shippingAddressId: form.shippingAddressId,
    receiverName: form.receiverName,
    receiverPhone: form.receiverPhone,
    shippingAddress: form.shippingAddress,
    remark: form.remark,
    lines: validRows.map((row: SalesOrderLine, index: number) => ({
      lineNo: (index + 1) * 10,
      materialId: row.materialId,
      contractLineId: row.contractLineId,
      orderQty: row.orderQty,
      unitPriceExclTax: row.unitPriceExclTax,
      taxRate: row.taxRate ?? form.taxRate,
      lineDeliveryDate: row.lineDeliveryDate || form.deliveryDate,
    })),
  }
  submitting.value = true
  addOrder(payload)
    .then(() => {
      proxy.$modal.msgSuccess('销售订单已创建（草稿），请在列表审核锁库')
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
  <el-dialog title="新建销售订单" v-model="visible" width="1180px" top="5vh" append-to-body destroy-on-close>
    <el-form :model="form" label-width="84px" v-loading="loadingDefaults">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="客户" required>
            <customer-selector v-model="form.customerId" placeholder="输入客户编码或名称搜索" @change="handleCustomerChange" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="发货仓库" required>
            <site-selector v-model="form.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择发货仓库" @change="handleWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="销售员">
            <el-input v-model="form.salesperson" placeholder="销售员（选填）" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="订单日期" required>
            <el-date-picker v-model="form.orderDate" type="date" value-format="YYYY-MM-DD" placeholder="订单日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="交货日期" required>
            <el-date-picker v-model="form.deliveryDate" type="date" value-format="YYYY-MM-DD" placeholder="交货日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="币种">
            <el-input v-model="form.currency" placeholder="CNY" maxlength="16" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="默认税率%">
            <el-input-number v-model="form.taxRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="付款条件">
            <el-select v-model="form.paymentTerm" placeholder="付款条件" clearable style="width: 100%">
              <el-option v-for="item in erp_customer_payment_term" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="联系人">
            <el-input v-model="form.contactName" placeholder="默认取客户首要联系人" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="联系电话">
            <el-input v-model="form.contactPhone" placeholder="联系电话" maxlength="32" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="收货人">
            <el-input v-model="form.receiverName" placeholder="默认取客户默认收货地址" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="收货电话">
            <el-input v-model="form.receiverPhone" placeholder="收货电话" maxlength="32" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="收货地址">
            <el-input v-model="form.shippingAddress" placeholder="默认取客户默认收货地址全文" maxlength="255" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-divider content-position="left">
      订单明细
      <span class="form-tip">未税单价录入，含税单价与金额自动换算；引用合约行的行按合约价锁定。最终以服务端重算为准。</span>
    </el-divider>

    <el-table :data="rows" border size="small" max-height="420">
      <el-table-column label="物料" width="200">
        <template #default="scope">
          <el-select v-model="scope.row.materialId" filterable placeholder="选择物料" style="width: 100%" @change="handleMaterialChange(scope.row)">
            <el-option
              v-for="option in materialOptions"
              :key="option.id"
              :label="`${option.materialCode} ${option.materialName}`"
              :value="option.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="合约行" width="205">
        <template #default="scope">
          <el-select
            v-model="scope.row.contractLineId"
            filterable
            clearable
            placeholder="不引用合约"
            style="width: 100%"
            @change="handleContractChange(scope.row)"
          >
            <el-option
              v-for="option in contractOptionsForRow(scope.row)"
              :key="option.id"
              :label="`${option.systemCode} 行${option.lineNo} 余${Number(option.availableQty ?? 0)}`"
              :value="option.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="规格型号" width="100" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="单位" width="70" align="center">
        <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
      </el-table-column>
      <el-table-column label="数量" width="100">
        <template #default="scope">
          <el-input-number v-model="scope.row.orderQty" :min="0" :precision="3" :controls="false" placeholder="数量" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="未税单价" width="110">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.unitPriceExclTax"
            :min="0"
            :precision="6"
            :controls="false"
            :disabled="!!scope.row.contractLineId"
            placeholder="单价"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="税率%" width="80">
        <template #default="scope">
          <el-input-number v-model="scope.row.taxRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="含税单价" width="100" align="right">
        <template #default="scope">{{ inclUnit(scope.row).toFixed(4) }}</template>
      </el-table-column>
      <el-table-column label="未税金额" width="100" align="right">
        <template #default="scope">{{ lineExcl(scope.row).toFixed(2) }}</template>
      </el-table-column>
      <el-table-column label="税额" width="90" align="right">
        <template #default="scope">{{ lineTax(scope.row).toFixed(2) }}</template>
      </el-table-column>
      <el-table-column label="价税合计" width="105" align="right">
        <template #default="scope">{{ lineIncl(scope.row).toFixed(2) }}</template>
      </el-table-column>
      <el-table-column label="行交货" width="140">
        <template #default="scope">
          <el-date-picker
            v-model="scope.row.lineDeliveryDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="默认同单头"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>

    <div class="line-footer">
      <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加明细行</el-button>
      <div class="summary">
        <span>价税合计：<b>{{ totalIncl().toFixed(2) }}</b></span>
        <span v-if="creditLimit > 0" :class="{ 'over-limit': totalIncl() > creditLimit }">
          授信额度：{{ creditLimit.toFixed(2) }}
        </span>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">保存草稿</el-button>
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
  margin-left: 8px;
}
.line-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
}
.summary {
  display: inline-flex;
  gap: 18px;
  font-size: 13px;
  color: #303133;
}
.summary b {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #1e3a5f;
}
.over-limit {
  color: #f56c6c;
}
</style>
