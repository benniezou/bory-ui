<script setup lang="ts" name="RequisitionFormDialog">
/**
 * 采购申请新增/修改对话框
 *
 * - 单号由编码中心发号，表单不出现编码输入
 * - 明细的物料/单位/建议供应商全部走选择器，页面不出现裸 ID
 * - 物料带出基本单位（base_unit_id 即字典 dict_code），可手工改采购单位
 * - 修改时先查详情回填；能否修改由后端状态机二次校验
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { PurchaseRequisition, PurchaseRequisitionItem } from '@/types/api/erp/purchase/order/requisition'
import { addRequisition, getRequisition, updateRequisition } from '@/api/erp/purchase/order/requisition'
import {
  listPurchaseMaterialOptions,
  listPurchaseSupplierOptions,
  listPurchaseUnitOptions,
  type PurchaseUnitOption,
} from '@/api/erp/purchase/sourcing/option'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const { erp_pr_source_type } = useDict('erp_pr_source_type')

const visible = ref(false)
const title = ref('')
const submitting = ref(false)
const formRef = ref()
const form = ref<PurchaseRequisition>({ items: [] })

const materialOptions = ref<MaterialOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const unitOptions = ref<PurchaseUnitOption[]>([])
const optionsLoaded = ref(false)

const rules = reactive({
  requiredDate: [{ required: true, message: '期望到货日期不能为空', trigger: 'change' }],
  sourceType: [{ required: true, message: '请选择来源类型', trigger: 'change' }],
})

/** 选项只加载一次：物料/供应商/单位都是低频变更的主数据 */
function ensureOptions() {
  if (optionsLoaded.value) return
  optionsLoaded.value = true
  listPurchaseMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  listPurchaseUnitOptions().then((res) => (unitOptions.value = res.data || []))
}

/** 打开对话框（传入 row 为修改，不传为新增） */
function open(row?: PurchaseRequisition) {
  ensureOptions()
  if (row?.id) {
    getRequisition(row.id).then((res) => {
      const data = res.data || {}
      form.value = { ...data, items: (data.items || []).map(toEditableItem) }
      title.value = '修改采购申请'
      visible.value = true
    })
  } else {
    form.value = {
      sourceType: '1',
      applyDate: today(),
      requiredDate: today(),
      items: [newItem()],
    }
    title.value = '新增采购申请'
    visible.value = true
  }
}

function newItem(): PurchaseRequisitionItem {
  return { applyQty: 1, estimatedPrice: 0 }
}

/** 详情行转可编辑行：只保留表单字段 */
function toEditableItem(item: PurchaseRequisitionItem): PurchaseRequisitionItem {
  return {
    id: item.id,
    materialId: item.materialId,
    materialCode: item.materialCode,
    materialName: item.materialName,
    specModel: item.specModel,
    unitId: item.unitId,
    unitName: item.unitName,
    applyQty: item.applyQty,
    estimatedPrice: item.estimatedPrice,
    suggestSupplierId: item.suggestSupplierId,
    requiredDate: item.requiredDate,
    orderedQty: item.orderedQty,
  }
}

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** 选中物料：带出规格与基本单位（缺省建议单位，可改） */
function handleMaterialChange(row: PurchaseRequisitionItem, materialId: string) {
  const material = materialOptions.value.find((item: MaterialOption) => item.id === materialId)
  if (!material) return
  row.materialCode = material.materialCode
  row.materialName = material.materialName
  row.specModel = material.specModel
  if (material.baseUnitId) {
    row.unitId = material.baseUnitId
  }
}

function addItem() {
  form.value.items = [...(form.value.items || []), newItem()]
}

function removeItem(index: number) {
  form.value.items = (form.value.items || []).filter((_: PurchaseRequisitionItem, i: number) => i !== index)
}

/** 提交前逐行校验：物料/单位必填、数量大于 0 */
function validateItems(): string | null {
  const items = form.value.items || []
  if (items.length === 0) return '请至少添加一条明细'
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!item.materialId) return `第 ${i + 1} 行请选择物料`
    if (!item.unitId) return `第 ${i + 1} 行请选择计量单位`
    if (!item.applyQty || item.applyQty <= 0) return `第 ${i + 1} 行申请数量必须大于 0`
  }
  return null
}

function toPayload(): PurchaseRequisition {
  return {
    id: form.value.id,
    applyDate: form.value.applyDate,
    requiredDate: form.value.requiredDate,
    sourceType: form.value.sourceType,
    sourceRefNo: form.value.sourceRefNo,
    remark: form.value.remark,
    items: (form.value.items || []).map((item: PurchaseRequisitionItem, index: number) => ({
      id: item.id,
      lineNo: (index + 1) * 10,
      materialId: item.materialId,
      unitId: item.unitId,
      applyQty: item.applyQty,
      estimatedPrice: item.estimatedPrice ?? 0,
      suggestSupplierId: item.suggestSupplierId,
      requiredDate: item.requiredDate,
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
    const action = payload.id ? updateRequisition(payload) : addRequisition(payload)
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
  <el-dialog :title="title" v-model="visible" width="1080px" top="6vh" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="申请日期" prop="applyDate">
            <el-date-picker v-model="form.applyDate" type="date" value-format="YYYY-MM-DD" placeholder="申请日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="期望到货" prop="requiredDate">
            <el-date-picker v-model="form.requiredDate" type="date" value-format="YYYY-MM-DD" placeholder="期望到货日期" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="来源类型" prop="sourceType">
            <el-select v-model="form.sourceType" placeholder="来源类型" style="width: 100%">
              <el-option v-for="item in erp_pr_source_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="来源单据号" prop="sourceRefNo">
            <el-input v-model="form.sourceRefNo" placeholder="BOM 单号 / 计划单号（选填）" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="16">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" placeholder="备注" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">申请明细</el-divider>

      <el-table :data="form.items" border size="small" class="item-table">
        <el-table-column label="物料" min-width="240">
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
        <el-table-column label="规格型号" prop="specModel" min-width="130" show-overflow-tooltip />
        <el-table-column label="单位" width="120">
          <template #default="scope">
            <el-select v-model="scope.row.unitId" placeholder="单位" filterable style="width: 100%">
              <el-option v-for="unit in unitOptions" :key="unit.value" :label="unit.label" :value="unit.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="申请数量" width="120">
          <template #default="scope">
            <el-input-number v-model="scope.row.applyQty" :min="0.000001" :precision="3" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="预计含税单价" width="130">
          <template #default="scope">
            <el-input-number v-model="scope.row.estimatedPrice" :min="0" :precision="2" :controls="false" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="建议供应商" min-width="170">
          <template #default="scope">
            <el-select v-model="scope.row.suggestSupplierId" placeholder="选填" filterable clearable style="width: 100%">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="supplier.supplierName!"
                :value="supplier.id!"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="行到货日期" width="150">
          <template #default="scope">
            <el-date-picker
              v-model="scope.row.requiredDate"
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
