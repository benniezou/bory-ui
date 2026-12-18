<script setup lang="ts" name="TransferFormDialog">
/**
 * 调拨单表单（草稿新增 / 编辑）
 *
 * - 跨仓调拨：调出/调入仓库必须不同；同仓移库：必须相同（选定调出仓库后自动同步调入）
 * - 明细行四个位置全部必填：调出库区/库位（调出仓库子树）、调入库区/库位（调入仓库子树）
 * - 物料快照、基本单位、批次管控由后端以物料主档为准覆盖；同库位调拨由后端拒绝
 */
import type { InventoryTransfer, InventoryTransferItem } from '@/types/api/erp/inv/operation/transfer'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { addTransfer, getTransfer, updateTransfer } from '@/api/erp/inv/operation/transfer'
import { listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'

/** 单位选项：code 为字典 erp_material_unit 的 dict_code */
interface UnitOption {
  code: string
  label: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_inv_transfer_type, erp_inv_stock_status } = useDict('erp_inv_transfer_type', 'erp_inv_stock_status')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const materialOptions = ref<MaterialOption[]>([])
const unitOptions = ref<UnitOption[]>([])
const rows = ref<InventoryTransferItem[]>([])

const form = reactive<InventoryTransfer>({})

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

function emptyRow(): InventoryTransferItem {
  return { lineNo: 0, stockStatus: 'AVAILABLE' }
}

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
  form.transferType = 'INTER_WAREHOUSE'
  form.fromWarehouseSiteId = undefined
  form.toWarehouseSiteId = undefined
  form.transferDate = today()
  form.handlerName = ''
  form.remark = ''
  rows.value = [emptyRow()]
  loadOptions()
  if (id) {
    loadTransfer(id)
  }
}

function loadTransfer(id: string) {
  loading.value = true
  getTransfer(id)
    .then((res) => {
      const data = res.data || {}
      form.id = data.id
      form.transferType = data.transferType
      form.fromWarehouseSiteId = data.fromWarehouseSiteId
      form.toWarehouseSiteId = data.toWarehouseSiteId
      form.transferDate = data.transferDate
      form.handlerName = data.handlerName
      form.remark = data.remark
      rows.value = (data.items || []).map((item: InventoryTransferItem) => ({ ...item }))
    })
    .finally(() => {
      loading.value = false
    })
}

/** 调拨类型切换：同仓移库时调入仓库跟随调出仓库 */
function handleTypeChange() {
  if (form.transferType === 'INTRA_WAREHOUSE' && form.fromWarehouseSiteId) {
    form.toWarehouseSiteId = form.fromWarehouseSiteId
  }
}

/** 调出仓库变化：清空明细调出位置；同仓移库同步调入仓库 */
function handleFromWarehouseChange() {
  rows.value.forEach((row: InventoryTransferItem) => {
    row.fromZoneSiteId = undefined
    row.fromLocationSiteId = undefined
  })
  if (form.transferType === 'INTRA_WAREHOUSE') {
    form.toWarehouseSiteId = form.fromWarehouseSiteId
  }
}

/** 调入仓库变化：清空明细调入位置 */
function handleToWarehouseChange() {
  rows.value.forEach((row: InventoryTransferItem) => {
    row.toZoneSiteId = undefined
    row.toLocationSiteId = undefined
  })
}

/** 选择物料：带出编码/名称/规格，基本单位按字典回显（最终以主档为准） */
function handleMaterialChange(row: InventoryTransferItem) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  if (!option) return
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.baseUom = unitLabel(option.baseUnitId)
}

function handleFromZoneChange(row: InventoryTransferItem) {
  row.fromLocationSiteId = undefined
}

function handleToZoneChange(row: InventoryTransferItem) {
  row.toLocationSiteId = undefined
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function submit() {
  if (!form.transferType) {
    proxy.$modal.msgWarning('请选择调拨类型')
    return
  }
  if (!form.fromWarehouseSiteId) {
    proxy.$modal.msgWarning('请选择调出仓库')
    return
  }
  if (!form.toWarehouseSiteId) {
    proxy.$modal.msgWarning('请选择调入仓库')
    return
  }
  if (form.transferType === 'INTRA_WAREHOUSE' && form.fromWarehouseSiteId !== form.toWarehouseSiteId) {
    proxy.$modal.msgWarning('同仓移库的调出仓库与调入仓库必须相同')
    return
  }
  if (form.transferType === 'INTER_WAREHOUSE' && form.fromWarehouseSiteId === form.toWarehouseSiteId) {
    proxy.$modal.msgWarning('跨仓调拨的调出仓库与调入仓库不能相同，同仓请选择同仓移库')
    return
  }
  if (!form.transferDate) {
    proxy.$modal.msgWarning('请选择调拨日期')
    return
  }
  const validRows = rows.value.filter((row: InventoryTransferItem) => row.materialId)
  if (validRows.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条调拨明细')
    return
  }
  for (let index = 0; index < validRows.length; index++) {
    const row = validRows[index]
    const line = index + 1
    if (!row.transferQty || Number(row.transferQty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：调拨数量必须大于 0`)
      return
    }
    if (!row.fromZoneSiteId || !row.fromLocationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择调出库区与库位`)
      return
    }
    if (!row.toZoneSiteId || !row.toLocationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择调入库区与库位`)
      return
    }
    if (row.fromLocationSiteId === row.toLocationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：调出与调入库位不能相同`)
      return
    }
  }
  const payload: InventoryTransfer = {
    id: form.id,
    transferType: form.transferType,
    fromWarehouseSiteId: form.fromWarehouseSiteId,
    toWarehouseSiteId: form.toWarehouseSiteId,
    transferDate: form.transferDate,
    handlerName: form.handlerName,
    remark: form.remark,
    items: validRows.map((row: InventoryTransferItem, index: number) => ({
      lineNo: (index + 1) * 10,
      materialId: row.materialId,
      transferQty: row.transferQty,
      lotNo: row.lotNo,
      stockStatus: row.stockStatus,
      fromZoneSiteId: row.fromZoneSiteId,
      fromLocationSiteId: row.fromLocationSiteId,
      toZoneSiteId: row.toZoneSiteId,
      toLocationSiteId: row.toLocationSiteId,
    })),
  }
  submitting.value = true
  const request = isEdit.value && form.id ? updateTransfer(payload) : addTransfer(payload)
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
  <el-dialog :title="isEdit ? '编辑调拨单' : '新建调拨单'" v-model="visible" width="94%" top="5vh" append-to-body destroy-on-close>
    <el-form :model="form" label-width="90px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="调拨类型" required>
            <el-select v-model="form.transferType" placeholder="调拨类型" style="width: 100%" @change="handleTypeChange">
              <el-option v-for="item in erp_inv_transfer_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="调出仓库" required>
            <site-selector v-model="form.fromWarehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择调出仓库" @change="handleFromWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="调入仓库" required>
            <site-selector
              v-model="form.toWarehouseSiteId"
              domain-code="WAREHOUSE" usage-code="WAREHOUSE"
              placeholder="请选择调入仓库"
              :disabled="form.transferType === 'INTRA_WAREHOUSE'"
              @change="handleToWarehouseChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="调拨日期" required>
            <el-date-picker v-model="form.transferDate" type="date" value-format="YYYY-MM-DD" placeholder="调拨日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="经手人">
            <el-input v-model="form.handlerName" placeholder="留空默认当前用户" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="16">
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
        <span class="form-tip">同仓移库调入仓库自动跟随；批次管控物料必须填写批次号；调出余额不足时整单回滚。</span>
      </el-col>
    </el-row>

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
      <el-table-column label="规格型号" width="95" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="数量" width="95">
        <template #default="scope">
          <el-input-number v-model="scope.row.transferQty" :min="0" :precision="3" :controls="false" placeholder="数量" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="单位" width="75" align="center">
        <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
      </el-table-column>
      <el-table-column label="批次号" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="批次管控必填" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="库存状态" width="115">
        <template #default="scope">
          <el-select v-model="scope.row.stockStatus" placeholder="状态" style="width: 100%">
            <el-option v-for="item in erp_inv_stock_status" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="调出库区" width="145">
        <template #default="scope">
          <site-selector
            v-if="form.fromWarehouseSiteId"
            v-model="scope.row.fromZoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="form.fromWarehouseSiteId"
            placeholder="选择库区"
            @change="handleFromZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="请先选调出仓库" />
        </template>
      </el-table-column>
      <el-table-column label="调出库位" width="145">
        <template #default="scope">
          <site-selector
            v-if="scope.row.fromZoneSiteId"
            v-model="scope.row.fromLocationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.fromZoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="请先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="调入库区" width="145">
        <template #default="scope">
          <site-selector
            v-if="form.toWarehouseSiteId"
            v-model="scope.row.toZoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="form.toWarehouseSiteId"
            placeholder="选择库区"
            @change="handleToZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="请先选调入仓库" />
        </template>
      </el-table-column>
      <el-table-column label="调入库位" width="145">
        <template #default="scope">
          <site-selector
            v-if="scope.row.toZoneSiteId"
            v-model="scope.row.toLocationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.toZoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="请先选库区" />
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
