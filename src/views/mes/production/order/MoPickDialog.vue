<script setup lang="ts" name="MoPickDialog">
/**
 * 生产领料弹窗
 *
 * - 加载工单用料行，默认按各行「未领量」预填领料数量，可逐行下调并指定批次
 * - 提交后按发料仓库分组生成 PRODUCTION_PICK 出库单并立即过账，返回出库单号
 * - 领料核销下达时的预占，故只针对已下达/生产中/部分完工的工单
 */
import type { ProductionOrder, ProductionOrderMaterial, MoPickLine } from '@/types/api/mes/production/order/order'
import { getMo, pickMo } from '@/api/mes/production/order/order'

const { proxy } = getCurrentInstance()

const emit = defineEmits<{ (e: 'success'): void }>()

type PickRow = MoPickLine & {
  materialCode?: string
  materialName?: string
  baseUom?: string
  unissuedQty?: number
}

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const moNo = ref('')
const rows = ref<PickRow[]>([])

const form = reactive({
  moId: undefined as string | undefined,
  pickDate: undefined as string | undefined,
  remark: undefined as string | undefined,
})

function open(id?: string) {
  if (!id) return
  rows.value = []
  moNo.value = ''
  form.moId = id
  form.pickDate = undefined
  form.remark = undefined
  visible.value = true
  loading.value = true
  getMo(id)
    .then((res) => {
      const detail: ProductionOrder = res.data || {}
      moNo.value = detail.moNo || ''
      rows.value = (detail.materials || [])
        .filter((line: ProductionOrderMaterial) => (line.unissuedQty ?? 0) > 0)
        .map((line: ProductionOrderMaterial) => ({
          lineId: line.id,
          qty: line.unissuedQty,
          lotNo: undefined,
          materialCode: line.materialCode,
          materialName: line.materialName,
          baseUom: line.baseUom,
          unissuedQty: line.unissuedQty,
        }))
      if (!rows.value.length) {
        proxy.$modal.msgWarning('该工单没有待领料的用料行（未领量均为 0）')
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function handleSubmit() {
  const lines = rows.value
    .filter((row: PickRow) => (row.qty ?? 0) > 0)
    .map((row: PickRow) => ({ lineId: row.lineId, qty: row.qty, lotNo: row.lotNo || undefined }))
  if (!lines.length) {
    proxy.$modal.msgError('请至少填写一行领料数量')
    return
  }
  // 不能超过各行未领量
  const over = rows.value.find((row: PickRow) => (row.qty ?? 0) > (row.unissuedQty ?? 0))
  if (over) {
    proxy.$modal.msgError(`物料【${over.materialCode}】领料数量超过未领量 ${over.unissuedQty}`)
    return
  }
  submitting.value = true
  pickMo({ moId: form.moId, pickDate: form.pickDate, remark: form.remark, lines })
    .then((res) => {
      const nos = res.data || []
      proxy.$modal.msgSuccess(`领料成功，出库单：${nos.join('、')}`)
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

function fillAll() {
  rows.value.forEach((row: PickRow) => (row.qty = row.unissuedQty))
}

defineExpose({ open })
</script>

<template>
  <el-dialog :title="`生产领料${moNo ? ' - ' + moNo : ''}`" v-model="visible" width="900px" append-to-body destroy-on-close>
    <el-form :model="form" :inline="true" label-width="80px" class="mb8">
      <el-form-item label="领料日期">
        <el-date-picker v-model="form.pickDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 160px" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" placeholder="默认生产领料-工单号" style="width: 240px" maxlength="200" />
      </el-form-item>
      <el-form-item>
        <el-button link type="primary" icon="Refresh" @click="fillAll">按未领量填充</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border size="small" max-height="360">
      <el-table-column label="物料编码" prop="materialCode" width="140" />
      <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
      <el-table-column label="单位" prop="baseUom" width="70" align="center" />
      <el-table-column label="未领量" prop="unissuedQty" width="100" align="right" />
      <el-table-column label="本次领料" width="170" align="center">
        <template #default="scope">
          <el-input-number v-model="scope.row.qty" :min="0" :max="scope.row.unissuedQty" :precision="4" :step="1" controls-position="right" style="width: 150px" />
        </template>
      </el-table-column>
      <el-table-column label="批次号" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="选填" maxlength="64" />
        </template>
      </el-table-column>
    </el-table>

    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" :disabled="!rows.length" @click="handleSubmit">确认领料</el-button>
    </template>
  </el-dialog>
</template>
