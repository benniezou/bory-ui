<script setup lang="ts" name="IssueFormDialog">
/**
 * 出库单表单（草稿新增 / 编辑）
 *
 * - 承接生产领料 / 销售出库 / 其他出库；采购入库不在此页
 * - 物料快照、基本单位、批次管控由后端以物料主档为准覆盖，前端只录入数量与库位
 * - 库存状态缺省 AVAILABLE；指定预占ID 过账时会同步核销预占（reserved 同减）
 * - 出库库区限定所选仓库子树、库位限定所选库区子树（SiteSelector 按 parentId 下钻）
 */
import type { InventoryIssue, InventoryIssueItem } from '@/types/api/erp/inv/operation/issue'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { addIssue, getIssue, updateIssue } from '@/api/erp/inv/operation/issue'
import { listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'

/** 单位选项：code 为字典 erp_material_unit 的 dict_code */
interface UnitOption {
  code: string
  label: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_inv_issue_type, erp_inv_stock_status } = useDict('erp_inv_issue_type', 'erp_inv_stock_status')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const materialOptions = ref<MaterialOption[]>([])
const unitOptions = ref<UnitOption[]>([])
const rows = ref<InventoryIssueItem[]>([])

const form = reactive<InventoryIssue>({})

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

function emptyRow(): InventoryIssueItem {
  return { lineNo: 0, stockStatus: 'AVAILABLE' }
}

/** 物料选项与单位字典只加载一次 */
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
  form.issueType = 'PRODUCTION_PICK'
  form.warehouseSiteId = undefined
  form.issueDate = today()
  form.receivingDept = ''
  form.handlerName = ''
  form.sourceDocNo = ''
  form.remark = ''
  rows.value = [emptyRow()]
  loadOptions()
  if (id) {
    loadIssue(id)
  }
}

function loadIssue(id: string) {
  loading.value = true
  getIssue(id)
    .then((res) => {
      const data = res.data || {}
      form.id = data.id
      form.issueType = data.issueType
      form.warehouseSiteId = data.warehouseSiteId
      form.issueDate = data.issueDate
      form.receivingDept = data.receivingDept
      form.handlerName = data.handlerName
      form.sourceDocNo = data.sourceDocNo
      form.remark = data.remark
      rows.value = (data.items || []).map((item: InventoryIssueItem) => ({ ...item }))
    })
    .finally(() => {
      loading.value = false
    })
}

/** 选择物料：带出编码/名称/规格，基本单位按字典回显（最终以主档为准） */
function handleMaterialChange(row: InventoryIssueItem) {
  const option = materialOptions.value.find((item: MaterialOption) => item.id === row.materialId)
  if (!option) return
  row.materialCode = option.materialCode
  row.materialName = option.materialName
  row.specModel = option.specModel
  row.baseUnitId = option.baseUnitId
  row.baseUom = unitLabel(option.baseUnitId)
}

/** 仓库变化：全部明细的库区/库位清空，避免层级错配 */
function handleWarehouseChange() {
  rows.value.forEach((row: InventoryIssueItem) => {
    row.zoneSiteId = undefined
    row.locationSiteId = undefined
  })
}

/** 库区变化：清空该行库位 */
function handleRowZoneChange(row: InventoryIssueItem) {
  row.locationSiteId = undefined
}

function addRow() {
  rows.value.push(emptyRow())
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function submit() {
  if (!form.issueType) {
    proxy.$modal.msgWarning('请选择出库类型')
    return
  }
  if (!form.warehouseSiteId) {
    proxy.$modal.msgWarning('请选择出库仓库')
    return
  }
  if (!form.issueDate) {
    proxy.$modal.msgWarning('请选择出库日期')
    return
  }
  const validRows = rows.value.filter((row: InventoryIssueItem) => row.materialId)
  if (validRows.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条出库明细')
    return
  }
  for (let index = 0; index < validRows.length; index++) {
    const row = validRows[index]
    const line = index + 1
    if (!row.issueQty || Number(row.issueQty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：出库数量必须大于 0`)
      return
    }
    if (!row.zoneSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择出库库区`)
      return
    }
    if (!row.locationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择出库库位`)
      return
    }
  }
  const payload: InventoryIssue = {
    id: form.id,
    issueType: form.issueType,
    warehouseSiteId: form.warehouseSiteId,
    issueDate: form.issueDate,
    receivingDept: form.receivingDept,
    handlerName: form.handlerName,
    sourceDocNo: form.sourceDocNo,
    remark: form.remark,
    items: validRows.map((row: InventoryIssueItem, index: number) => ({
      lineNo: (index + 1) * 10,
      materialId: row.materialId,
      issueQty: row.issueQty,
      lotNo: row.lotNo,
      stockStatus: row.stockStatus,
      zoneSiteId: row.zoneSiteId,
      locationSiteId: row.locationSiteId,
      reservationId: row.reservationId,
    })),
  }
  submitting.value = true
  const request = isEdit.value && form.id ? updateIssue(payload) : addIssue(payload)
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
  <el-dialog :title="isEdit ? '编辑出库单' : '新建出库单'" v-model="visible" width="92%" top="5vh" append-to-body destroy-on-close>
    <el-form :model="form" label-width="90px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="6">
          <el-form-item label="出库类型" required>
            <el-select v-model="form.issueType" placeholder="出库类型" style="width: 100%">
              <el-option v-for="item in erp_inv_issue_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="出库仓库" required>
            <site-selector v-model="form.warehouseSiteId" domain-code="WAREHOUSE" usage-code="WAREHOUSE" placeholder="请选择出库仓库" @change="handleWarehouseChange" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="出库日期" required>
            <el-date-picker v-model="form.issueDate" type="date" value-format="YYYY-MM-DD" placeholder="出库日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="经手人">
            <el-input v-model="form.handlerName" placeholder="留空默认当前用户" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="领用部门">
            <el-input v-model="form.receivingDept" placeholder="领用部门 / 客户名称（选填）" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="来源单据号">
            <el-input v-model="form.sourceDocNo" placeholder="生产工单号 / 销售订单号等（选填）" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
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
        <span class="form-tip">库存状态缺省 AVAILABLE；批次管控物料必须填写批次号；指定预占ID 时过账同步核销预占。</span>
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
          <el-input-number v-model="scope.row.issueQty" :min="0" :precision="3" :controls="false" placeholder="数量" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="单位" width="80" align="center">
        <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
      </el-table-column>
      <el-table-column label="批次号" width="130">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="批次管控必填" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="库存状态" width="120">
        <template #default="scope">
          <el-select v-model="scope.row.stockStatus" placeholder="状态" style="width: 100%">
            <el-option v-for="item in erp_inv_stock_status" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="出库库区" width="150">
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
      <el-table-column label="出库库位" width="150">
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
      <el-table-column label="预占ID（选填）" width="150">
        <template #default="scope">
          <el-input v-model="scope.row.reservationId" placeholder="核销预占ID" maxlength="32" />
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
