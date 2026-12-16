<script setup lang="ts" name="RequisitionConvertDialog">
/**
 * 采购申请转订单对话框
 *
 * - 只展示剩余可转量大于 0 的行，默认整行转，可改小数量
 * - 每行数量为 0 视为本次不转；全部为 0 不允许提交
 * - 转单只生成草稿订单，审批与收货走订单自己的状态机
 */
import type { Supplier } from '@/types/api/erp/supplier/info'
import type { PurchaseRequisition, PurchaseRequisitionItem } from '@/types/api/erp/purchase/order/requisition'
import { convertRequisition, getRequisition } from '@/api/erp/purchase/order/requisition'
import { listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'

interface ConvertRow extends PurchaseRequisitionItem {
  /** 本次转单数量 */
  convertQty?: number
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const requisition = ref<PurchaseRequisition>({})
const rows = ref<ConvertRow[]>([])
const supplierOptions = ref<Supplier[]>([])

const form = reactive({
  supplierId: undefined as string | undefined,
  deliveryDate: undefined as string | undefined,
  remark: '',
})

function open(row: PurchaseRequisition) {
  if (!row.id) return
  visible.value = true
  loading.value = true
  requisition.value = {}
  rows.value = []
  form.supplierId = undefined
  form.deliveryDate = undefined
  form.remark = row.prNo ? `由采购申请【${row.prNo}】转单` : ''
  listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  getRequisition(row.id)
    .then((res) => {
      requisition.value = res.data || {}
      rows.value = (requisition.value.items || [])
        .filter((item: PurchaseRequisitionItem) => Number(item.remainQty || 0) > 0)
        .map((item: PurchaseRequisitionItem) => ({ ...item, convertQty: item.remainQty }))
      form.deliveryDate = requisition.value.requiredDate
    })
    .finally(() => {
      loading.value = false
    })
}

/** 转单数量不得超过剩余可转量 */
function limitQty(row: ConvertRow) {
  const remain = Number(row.remainQty || 0)
  if (row.convertQty === null || row.convertQty === undefined) return
  if (row.convertQty > remain) {
    row.convertQty = remain
  }
}

function submit() {
  if (!form.supplierId) {
    proxy.$modal.msgWarning('请选择供应商')
    return
  }
  const lines = rows.value
    .filter((row: ConvertRow) => Number(row.convertQty || 0) > 0)
    .map((row: ConvertRow) => ({ prItemId: row.id!, qty: Number(row.convertQty) }))
  if (lines.length === 0) {
    proxy.$modal.msgWarning('请至少填写一行转单数量')
    return
  }
  submitting.value = true
  convertRequisition({
    prId: requisition.value.id!,
    supplierId: form.supplierId,
    deliveryDate: form.deliveryDate,
    remark: form.remark,
    items: lines,
  })
    .then(() => {
      proxy.$modal.msgSuccess('已生成草稿采购订单，请到采购订单中审批生效')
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
  <el-dialog title="采购申请转订单" v-model="visible" width="900px" top="8vh" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="申请单号">{{ requisition.prNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="期望到货">{{ requisition.requiredDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="申请明细行">{{ rows.length }}</el-descriptions-item>
      </el-descriptions>

      <el-form :model="form" label-width="100px" class="convert-form">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="供应商" required>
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
            <el-form-item label="约定交货" required>
              <el-date-picker v-model="form.deliveryDate" type="date" value-format="YYYY-MM-DD" placeholder="交货日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="备注">
              <el-input v-model="form.remark" placeholder="订单备注" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <el-table :data="rows" border size="small">
        <el-table-column label="物料编码" prop="materialCode" width="150" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="130" show-overflow-tooltip />
        <el-table-column label="单位" prop="unitName" width="80" align="center" />
        <el-table-column label="申请数量" prop="applyQty" width="100" align="right" />
        <el-table-column label="已转数量" prop="orderedQty" width="100" align="right" />
        <el-table-column label="剩余可转" prop="remainQty" width="100" align="right" />
        <el-table-column label="本次转单" width="140">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.convertQty"
              :min="0"
              :max="Number(scope.row.remainQty || 0)"
              :precision="3"
              :controls="false"
              style="width: 100%"
              @change="limitQty(scope.row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="预计单价" prop="estimatedPrice" width="110" align="right" />
      </el-table>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">生成草稿订单</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.convert-form {
  margin-top: 16px;
}
</style>
