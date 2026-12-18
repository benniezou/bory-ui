<script setup lang="ts" name="ReceiptFormDialog">
/**
 * 入库单表单（草稿新增 / 编辑）
 *
 * - 仅供生产/退料/其他入库使用，采购入库统一走采购收货单
 * - 物料快照、批次管控、目标库存状态由后端以物料主档为准覆盖，前端只负责录入数量与库位
 * - 录入单位下拉取字典 erp_material_unit 的 dict_code，与物料主档 base_unit_id 同口径
 * - 目标库区限定所选仓库子树、目标库位限定所选库区子树（SiteSelector 按 parentId 下钻）
 */
import type { StockReceipt, StockReceiptItem } from '@/types/api/erp/inv/operation/receipt'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { addReceipt, getReceipt, updateReceipt } from '@/api/erp/inv/operation/receipt'
import { listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'

/** 明细编辑行：inputUnitCode 仅前端用于单位下拉，提交时以 inputUom（单位名称）下发 */
interface ReceiptRow extends StockReceiptItem {
  inputUnitCode?: string
}

/** 单位选项：code 为字典 erp_material_unit 的 dict_code */
interface UnitOption {
  code: string
  label: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_inv_receipt_type } = useDict('erp_inv_receipt_type')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const materialOptions = ref<MaterialOption[]>([])
const unitOptions = ref<UnitOption[]>([])
const rows = ref<ReceiptRow[]>([])

const form = reactive<StockReceipt>({})

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function unitLabel(code?: string): string {
  if (!code) return ''
  return unitOptions.value.find((item: UnitOption) => item.code === String(code))?.label || ''
}

function emptyRow(): ReceiptRow {
  return { lineNo: 0, conversionRate: 1, iqcRequired: 0 }
}

/** 物料选项与单位字典只加载一次；单位不能用 useDict（其出参不含 dictCode） */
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

function open(id?: string) {
  visible.value = true
  isEdit.value = !!id
  form.id = undefined
  form.receiptType = 'PRODUCTION'
  form.warehouseSiteId = undefined
  form.receiptDate = today()
  form.handlerName = ''
  form.sourceDocNo = ''
  form.remark = ''
  rows.value = [emptyRow()]
  loadOptions()
  if (id) {
    loadReceipt(id)
  }
}

function loadReceipt(id: string) {
  loading.value = true
  getReceipt(id)
    .then((res) => {
      const data = res.data || {}
      form.id = data.id
      form.receiptType = data.receiptType
      form.warehouseSiteId = data.warehouseSiteId
      form.receiptDate = data.receiptDate
      form.handlerName = data.handlerName
      form.sourceDocNo = data.sourceDocNo
      form.remark = data.remark
      rows.value = (data.items || []).map((item) => ({
        ...item,
        // base_unit_id 即单位字典的 dict_code，可直接作为下拉回显值
        inputUnitCode: item.baseUnitId,
      }))
    })
    .finally(() => {
      loading.value = false
    })
}

/** 选择物料：带出编码/名称/规格，录入单位默认取物料基本单位 */
function handleMaterialChange(row: ReceiptRow) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  if (!option) return
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.inputUnitCode = option.baseUnitId
  row.inputUom = unitLabel(option.baseUnitId)
}

/** 录入单位变化：同步单位名称（基本单位仍以后端主档为准） */
function handleUnitChange(row: ReceiptRow) {
  row.inputUom = unitLabel(row.inputUnitCode)
}

/** 仓库变化：全部明细的目标库区/库位清空，避免层级错配 */
function handleWarehouseChange() {
  rows.value.forEach((row: ReceiptRow) => {
    row.zoneSiteId = undefined
    row.locationSiteId = undefined
  })
}

/** 库区变化：清空该行库位 */
function handleRowZoneChange(row: ReceiptRow) {
  row.locationSiteId = undefined
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

/** 换算后基本数量预览（提交时后端重算并落库） */
function previewBaseQty(row: ReceiptRow): number {
  return Number(row.inputQty || 0) * Number(row.conversionRate || 1)
}

function submit() {
  if (!form.receiptType) {
    proxy.$modal.msgWarning('请选择入库类型')
    return
  }
  if (!form.warehouseSiteId) {
    proxy.$modal.msgWarning('请选择入库仓库')
    return
  }
  if (!form.receiptDate) {
    proxy.$modal.msgWarning('请选择入库日期')
    return
  }
  const validRows = rows.value.filter((row: ReceiptRow) => row.materialId)
  if (validRows.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条入库明细')
    return
  }
  for (let index = 0; index < validRows.length; index++) {
    const row = validRows[index]
    const line = index + 1
    if (!row.inputQty || Number(row.inputQty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：入库数量必须大于 0`)
      return
    }
    if (!row.zoneSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择目标库区`)
      return
    }
    if (!row.locationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择目标库位`)
      return
    }
  }
  const payload: StockReceipt = {
    id: form.id,
    receiptType: form.receiptType,
    warehouseSiteId: form.warehouseSiteId,
    receiptDate: form.receiptDate,
    handlerName: form.handlerName,
    sourceDocNo: form.sourceDocNo,
    remark: form.remark,
    items: validRows.map((row: ReceiptRow, index: number) => ({
      lineNo: (index + 1) * 10,
      materialId: row.materialId,
      inputQty: row.inputQty,
      inputUom: row.inputUom,
      conversionRate: row.conversionRate || 1,
      lotNo: row.lotNo,
      supplierLotNo: row.supplierLotNo,
      productionDate: row.productionDate,
      expiryDate: row.expiryDate,
      zoneSiteId: row.zoneSiteId,
      locationSiteId: row.locationSiteId,
      iqcRequired: row.iqcRequired ? 1 : 0,
    })),
  }
  submitting.value = true
  const request = isEdit.value && form.id ? updateReceipt(payload) : addReceipt(payload)
  request
    .then(() => {
      proxy.$modal.msgSuccess(isEdit.value ? '保存成功' : '创建成功，单号已生成')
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
  <el-dialog :title="isEdit ? '编辑入库单' : '新建入库单'" v-model="visible" width="90%" top="5vh" append-to-body destroy-on-close>
    <el-form :model="form" label-width="90px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="入库类型" required>
            <el-select v-model="form.receiptType" placeholder="入库类型" style="width: 100%">
              <el-option v-for="item in erp_inv_receipt_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="入库仓库" required>
            <site-selector v-model="form.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择入库仓库" @change="handleWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="入库日期" required>
            <el-date-picker v-model="form.receiptDate" type="date" value-format="YYYY-MM-DD" placeholder="入库日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="经手人">
            <el-input v-model="form.handlerName" placeholder="留空默认当前用户" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="来源单据号">
            <el-input v-model="form.sourceDocNo" placeholder="生产工单号 / 退料单号等（选填）" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加明细</el-button>
      </el-col>
      <el-col :span="18">
        <span class="form-tip">物料快照与批次管控以主档为准；需检行过账后进入待检库存，免检行直接转为可用。</span>
      </el-col>
    </el-row>

    <el-table :data="rows" border size="small" max-height="420">
      <el-table-column label="物料" width="210">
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
      <el-table-column label="规格型号" width="100" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="数量" width="100">
        <template #default="scope">
          <el-input-number v-model="scope.row.inputQty" :min="0" :precision="3" :controls="false" placeholder="数量" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="录入单位" width="100">
        <template #default="scope">
          <el-select v-model="scope.row.inputUnitCode" placeholder="单位" style="width: 100%" @change="handleUnitChange(scope.row)">
            <el-option v-for="unit in unitOptions" :key="unit.code" :label="unit.label" :value="unit.code" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="换算系数" width="85">
        <template #default="scope">
          <el-input-number v-model="scope.row.conversionRate" :min="0" :precision="6" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="基本数量" width="90" align="right">
        <template #default="scope">{{ previewBaseQty(scope.row).toFixed(3) }}</template>
      </el-table-column>
      <el-table-column label="批次号" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="批次管控必填" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="生产日期" width="130">
        <template #default="scope">
          <el-date-picker v-model="scope.row.productionDate" type="date" value-format="YYYY-MM-DD" placeholder="生产日期" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="有效期至" width="130">
        <template #default="scope">
          <el-date-picker v-model="scope.row.expiryDate" type="date" value-format="YYYY-MM-DD" placeholder="有效期至" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="目标库区" width="150">
        <template #default="scope">
          <site-selector
            v-if="form.warehouseSiteId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="form.warehouseSiteId"
            placeholder="选择库区"
            @change="handleRowZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="请先选仓库" />
        </template>
      </el-table-column>
      <el-table-column label="目标库位" width="150">
        <template #default="scope">
          <site-selector
            v-if="scope.row.zoneSiteId"
            v-model="scope.row.locationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.zoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="请先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="需检" width="70" align="center">
        <template #default="scope">
          <el-switch v-model="scope.row.iqcRequired" :active-value="1" :inactive-value="0" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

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
  line-height: 32px;
}
</style>
