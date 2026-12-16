<script setup lang="ts" name="CustomerContractFormDialog">
/**
 * 客户合约 新建 / 编辑 / 查看 对话框
 *
 * - 草稿可编辑：明细行选择物料，录入约定数量与合约单价（含税/未税标记）
 * - 生效中/已到期/已终止只读查看，并展示每行实时占用与剩余额度
 * - 系统合约号由编码中心 CUSTOMER_CONTRACT 发号，不允许手工录入
 * - 合约单价是下单唯一价格基准：引用合约行的销售订单必须按本价执行
 */
import type { Customer } from '@/types/api/erp/customer/info'
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { CustomerContract, CustomerContractLine } from '@/types/api/erp/customer/contract'
import { addContract, getContract, updateContract } from '@/api/erp/customer/contract'
import { listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'
import { dictLabel, dictTagType } from '../info/shared'

/** 单位选项：code 为字典 erp_material_unit 的 dict_code */
interface UnitOption {
  code: string
  label: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_customer_payment_term, erp_contract_status } = useDict('erp_customer_payment_term', 'erp_contract_status')

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const readonly = ref(false)
const materialOptions = ref<MaterialOption[]>([])
const unitOptions = ref<UnitOption[]>([])
const rows = ref<CustomerContractLine[]>([])
const currentId = ref<string>()

const form = reactive<CustomerContract>({})

function formatDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function today(): string {
  return formatDate(new Date())
}

/** 默认有效期：今天起一年 */
function addYears(base: string, years: number): string {
  const date = new Date(`${base}T00:00:00`)
  date.setFullYear(date.getFullYear() + years)
  return formatDate(date)
}

function unitLabel(code?: string): string {
  if (!code) return ''
  return unitOptions.value.find((item: UnitOption) => item.code === String(code))?.label || ''
}

function emptyRow(): CustomerContractLine {
  return { contractQty: 1, contractPrice: 0, isTaxIncluded: '0', importForbidden: '0' }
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

function resetForm() {
  const day = today()
  form.id = undefined
  form.systemCode = ''
  form.contractNo = ''
  form.customerId = undefined
  form.customerCode = ''
  form.customerName = ''
  form.salespersonName = ''
  form.signDate = day
  form.validFrom = day
  form.validTo = addYears(day, 1)
  form.currency = 'CNY'
  form.paymentTerm = ''
  form.deliveryTerm = ''
  form.taxRate = 13
  form.contractStatus = 'DRAFT'
  form.remark = ''
  form.lines = undefined
  rows.value = [emptyRow()]
}

function open(row?: CustomerContract) {
  visible.value = true
  loadOptions()
  if (row?.id) {
    currentId.value = row.id
    loading.value = true
    getContract(row.id)
      .then((res) => {
        const data = res.data || {}
        resetForm()
        Object.assign(form, data)
        rows.value = (data.lines || []).map((line: CustomerContractLine) => ({ ...line }))
        if (rows.value.length === 0) rows.value = [emptyRow()]
        readonly.value = data.contractStatus !== 'DRAFT'
      })
      .finally(() => {
        loading.value = false
      })
  } else {
    currentId.value = undefined
    resetForm()
    readonly.value = false
  }
}

/** 选客户：带出币种/账期/税率默认值 */
function handleCustomerChange(customer?: Customer) {
  form.customerId = customer?.id
  form.customerCode = customer?.customerCode
  form.customerName = customer?.customerName
  if (customer?.currency) form.currency = customer.currency
  if (customer?.paymentTerm) form.paymentTerm = customer.paymentTerm
  if (customer?.taxRate !== undefined && customer?.taxRate !== null) form.taxRate = Number(customer.taxRate)
}

/** 选物料：带出编码/名称/规格/基本单位（保存时以主档覆盖） */
function handleMaterialChange(row: CustomerContractLine) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  if (!option) return
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.baseUom = unitLabel(option.baseUnitId)
}

function exclUnit(row: CustomerContractLine): number {
  const price = Number(row.contractPrice) || 0
  const rate = Number(form.taxRate) || 0
  return row.isTaxIncluded === '1' ? Number((price / (1 + rate / 100)).toFixed(6)) : Number(price.toFixed(6))
}

function inclUnit(row: CustomerContractLine): number {
  const price = Number(row.contractPrice) || 0
  const rate = Number(form.taxRate) || 0
  return row.isTaxIncluded === '1' ? Number(price.toFixed(6)) : Number((price * (1 + rate / 100)).toFixed(6))
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function validate(): string | null {
  if (!form.customerId) return '请选择客户'
  if (!form.salespersonName || !form.salespersonName.trim()) return '请填写签约销售员'
  if (!form.validFrom || !form.validTo) return '请选择合约有效期'
  if (form.validTo < form.validFrom) return '合约截止日期不能早于生效开始日期'
  const validRows = rows.value.filter((row: CustomerContractLine) => row.materialId)
  if (validRows.length === 0) return '请至少添加一条合约明细'
  const seen = new Set<string>()
  for (let index = 0; index < validRows.length; index++) {
    const row = validRows[index]
    const line = index + 1
    if (seen.has(row.materialId!)) {
      return `第 ${line} 行：物料【${row.materialCode || row.materialName || row.materialId}】在明细中重复`
    }
    seen.add(row.materialId!)
    if (!row.contractQty || Number(row.contractQty) <= 0) return `第 ${line} 行：约定数量必须大于 0`
    if (row.contractPrice === undefined || row.contractPrice === null || Number(row.contractPrice) < 0) {
      return `第 ${line} 行：合约单价不能为空或负数`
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
  const validRows = rows.value.filter((row: CustomerContractLine) => row.materialId)
  const payload: CustomerContract = {
    id: currentId.value,
    customerId: form.customerId,
    contractNo: form.contractNo?.trim() || undefined,
    salespersonName: form.salespersonName?.trim(),
    signDate: form.signDate,
    validFrom: form.validFrom,
    validTo: form.validTo,
    currency: form.currency,
    paymentTerm: form.paymentTerm,
    deliveryTerm: form.deliveryTerm,
    taxRate: form.taxRate,
    remark: form.remark,
    lines: validRows.map((row: CustomerContractLine) => ({
      materialId: row.materialId,
      contractQty: row.contractQty,
      contractPrice: row.contractPrice,
      isTaxIncluded: row.isTaxIncluded || '0',
      importForbidden: row.importForbidden || '0',
    })),
  }
  submitting.value = true
  const action = currentId.value ? updateContract(payload) : addContract(payload)
  action
    .then(() => {
      proxy.$modal.msgSuccess(currentId.value ? '合约已保存' : '合约草稿已创建，激活后即可用于下单')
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
    :title="readonly ? '查看客户合约' : currentId ? '编辑客户合约' : '新建客户合约'"
    v-model="visible"
    width="1180px"
    top="5vh"
    append-to-body
    destroy-on-close
  >
    <el-alert
      v-if="readonly"
      type="info"
      :closable="false"
      show-icon
      title="仅草稿状态的合约可修改；已生效合约如需调整请终止后重新签订。"
      class="readonly-tip"
    />

    <el-form :model="form" label-width="90px" v-loading="loading" :disabled="readonly">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="客户" required>
            <customer-selector
              v-model="form.customerId"
              :disabled="!!currentId"
              placeholder="输入客户编码或名称搜索"
              @change="handleCustomerChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="系统合约号">
            <el-input :model-value="form.systemCode" placeholder="保存后由编码中心发号" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="合同编号">
            <el-input v-model="form.contractNo" placeholder="客户合同编号（选填，同一客户唯一）" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="签约销售员" required>
            <el-input v-model="form.salespersonName" placeholder="签约销售员" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="签约日期">
            <el-date-picker v-model="form.signDate" type="date" value-format="YYYY-MM-DD" placeholder="签约日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="合约状态">
            <el-tag :type="dictTagType(erp_contract_status, form.contractStatus)" effect="plain" size="small">
              {{ dictLabel(erp_contract_status, form.contractStatus) || '草稿' }}
            </el-tag>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="生效开始" required>
            <el-date-picker v-model="form.validFrom" type="date" value-format="YYYY-MM-DD" placeholder="生效开始" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="生效截止" required>
            <el-date-picker v-model="form.validTo" type="date" value-format="YYYY-MM-DD" placeholder="生效截止" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="默认税率%">
            <el-input-number v-model="form.taxRate" :min="0" :max="100" :precision="2" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="币种">
            <el-input v-model="form.currency" placeholder="CNY" maxlength="16" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="付款条件">
            <el-select v-model="form.paymentTerm" placeholder="付款条件" clearable style="width: 100%">
              <el-option v-for="item in erp_customer_payment_term" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="交货条款">
            <el-input v-model="form.deliveryTerm" placeholder="交货与运费条款（选填）" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-divider content-position="left">
      合约明细
      <span class="form-tip">单价按含税/未税标记录入，订单引用此行时按本价执行，不可改价；占用数量由销售订单实时聚合；标记「禁止导入」的料号不允许通过 Excel 导入销售订单。</span>
    </el-divider>

    <el-table :data="rows" border size="small" max-height="360">
      <el-table-column label="物料" width="220">
        <template #default="scope">
          <el-select
            v-model="scope.row.materialId"
            filterable
            placeholder="选择物料"
            :disabled="readonly"
            style="width: 100%"
            @change="handleMaterialChange(scope.row)"
          >
            <el-option
              v-for="option in materialOptions"
              :key="option.id"
              :label="`${option.materialCode} ${option.materialName}`"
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
      <el-table-column label="约定数量" width="110">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.contractQty"
            :min="0"
            :precision="3"
            :controls="false"
            :disabled="readonly"
            placeholder="数量"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="合约单价" width="110">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.contractPrice"
            :min="0"
            :precision="6"
            :controls="false"
            :disabled="readonly"
            placeholder="单价"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="计价" width="90">
        <template #default="scope">
          <el-select v-model="scope.row.isTaxIncluded" :disabled="readonly" style="width: 100%">
            <el-option label="未税" value="0" />
            <el-option label="含税" value="1" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="未税单价" width="100" align="right">
        <template #default="scope">{{ exclUnit(scope.row).toFixed(4) }}</template>
      </el-table-column>
      <el-table-column label="含税单价" width="100" align="right">
        <template #default="scope">{{ inclUnit(scope.row).toFixed(4) }}</template>
      </el-table-column>
      <el-table-column label="允许导入" width="110">
        <template #default="scope">
          <el-select v-model="scope.row.importForbidden" :disabled="readonly" style="width: 100%">
            <el-option label="允许" value="0" />
            <el-option label="禁止" value="1" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="已占用" width="90" align="right">
        <template #default="scope">{{ scope.row.occupiedQty ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="剩余额度" width="95" align="right">
        <template #default="scope">{{ scope.row.availableQty ?? '-' }}</template>
      </el-table-column>
      <el-table-column v-if="!readonly" label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>

    <div v-if="!readonly" class="line-footer">
      <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加明细行</el-button>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button v-if="!readonly" type="primary" :loading="submitting" @click="submit">保存草稿</el-button>
        <el-button @click="visible = false">{{ readonly ? '关 闭' : '取 消' }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.readonly-tip {
  margin-bottom: 10px;
}
.form-tip {
  color: #909399;
  font-size: 12px;
  font-weight: normal;
  margin-left: 8px;
}
.line-footer {
  margin-top: 10px;
}
</style>
