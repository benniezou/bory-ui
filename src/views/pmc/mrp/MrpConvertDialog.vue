<script setup lang="ts" name="MrpConvertDialog">
/**
 * MRP 建议转采购申请弹窗
 *
 * - 勾选的多条 OPEN 建议合并成「一张多行」的草稿采购申请，审批与 PR→PO 转单仍走采购模块
 * - 申请数量默认取净缺口，允许上调（凑最小包装量/起订量）；数量为 0 的行本次不转
 * - 物料、单位、需求日期一律取建议快照，不在弹窗里改写，避免建议与申请两套口径对不上
 * - 建议供应商与预计单价只是给采购员的参考值，留空不影响成单
 */
import type { MrpConvertResult, MrpPurchaseSuggestion } from '@/types/api/pmc/mrp/mrp'
import type { Supplier } from '@/types/api/erp/supplier/info'
import { listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'
import { convertSuggestion } from '@/api/pmc/mrp/mrp'

interface ConvertRow {
  suggestionId: string
  suggestionNo?: string
  materialCode?: string
  materialName?: string
  baseUom?: string
  /** 建议净缺口，仅作展示与默认值 */
  shortageQty?: number
  /** 本次申请数量 */
  qty?: number
  requiredDate?: string
  suggestSupplierId?: string
  estimatedPrice?: number
}

const { proxy } = getCurrentInstance()
const emit = defineEmits<{ (e: 'success', result: MrpConvertResult): void }>()

const visible = ref(false)
const submitting = ref(false)
const rows = ref<ConvertRow[]>([])
const supplierOptions = ref<Supplier[]>([])

const form = reactive({
  applyDate: undefined as string | undefined,
  requiredDate: undefined as string | undefined,
  remark: undefined as string | undefined,
})

/** 所选建议里最早的需求日期，作为申请头期望到货的默认值 */
const earliestDate = computed(() => {
  const dates = rows.value.map((row: ConvertRow) => row.requiredDate).filter((d: string | undefined) => !!d)
  return dates.length ? dates.sort()[0] : undefined
})

const totalShortage = computed(() =>
  rows.value.reduce((sum: number, row: ConvertRow) => sum + Number(row.shortageQty || 0), 0)
)

function open(selected: MrpPurchaseSuggestion[]) {
  const valid = selected.filter((item: MrpPurchaseSuggestion) => !!item.id)
  if (!valid.length) {
    proxy.$modal.msgWarning('请先勾选待转采购的采购建议')
    return
  }
  rows.value = valid.map((item: MrpPurchaseSuggestion) => ({
    suggestionId: item.id!,
    suggestionNo: item.suggestionNo,
    materialCode: item.materialCode,
    materialName: item.materialName,
    baseUom: item.baseUom,
    shortageQty: Number(item.shortageQty || 0),
    qty: Number(item.shortageQty || 0),
    requiredDate: item.requiredDate,
    suggestSupplierId: undefined,
    estimatedPrice: undefined,
  }))
  form.applyDate = proxy.parseTime(new Date(), '{y}-{m}-{d}')
  form.requiredDate = earliestDate.value
  form.remark = undefined
  visible.value = true
  if (!supplierOptions.value.length) {
    listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  }
}

/** 数量清空时回落建议净缺口，避免提交时被当成「本次不转」漏掉整行 */
function restoreQty(row: ConvertRow) {
  if (row.qty === null || row.qty === undefined) {
    row.qty = Number(row.shortageQty || 0)
  }
}

function submit() {
  const lines = rows.value
    .filter((row: ConvertRow) => Number(row.qty || 0) > 0)
    .map((row: ConvertRow) => ({
      suggestionId: row.suggestionId,
      qty: Number(row.qty),
      suggestSupplierId: row.suggestSupplierId || undefined,
      estimatedPrice: row.estimatedPrice === undefined || row.estimatedPrice === null ? undefined : Number(row.estimatedPrice),
    }))
  if (!lines.length) {
    proxy.$modal.msgWarning('请至少保留一行申请数量大于 0')
    return
  }
  submitting.value = true
  convertSuggestion({
    applyDate: form.applyDate,
    requiredDate: form.requiredDate || earliestDate.value,
    remark: form.remark || undefined,
    lines,
  })
    .then((res) => {
      const result: MrpConvertResult = res.data || {}
      proxy.$modal.msgSuccess(`已生成草稿采购申请【${result.requisitionNo || ''}】，共 ${result.lineCount ?? lines.length} 行`)
      visible.value = false
      emit('success', result)
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog title="转采购申请" v-model="visible" width="1000px" top="7vh" append-to-body destroy-on-close>
    <el-descriptions :column="3" border size="small">
      <el-descriptions-item label="勾选建议">{{ rows.length }} 条</el-descriptions-item>
      <el-descriptions-item label="合计净缺口">{{ totalShortage }}</el-descriptions-item>
      <el-descriptions-item label="最早需求日">{{ earliestDate || '-' }}</el-descriptions-item>
    </el-descriptions>

    <el-form :model="form" label-width="100px" class="mrp-convert-form">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="申请日期">
            <el-date-picker v-model="form.applyDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="期望到货">
            <el-date-picker v-model="form.requiredDate" type="date" value-format="YYYY-MM-DD" placeholder="默认取最早需求日" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="申请备注">
            <el-input v-model="form.remark" placeholder="留空按建议号自动汇总" maxlength="500" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-table :data="rows" border size="small">
      <el-table-column label="建议号" prop="suggestionNo" width="160" />
      <el-table-column label="物料编码" prop="materialCode" width="130" />
      <el-table-column label="物料名称" prop="materialName" min-width="150" show-overflow-tooltip />
      <el-table-column label="单位" prop="baseUom" width="70" align="center" />
      <el-table-column label="净缺口" prop="shortageQty" width="100" align="right" />
      <el-table-column label="需求日期" prop="requiredDate" width="110" align="center" />
      <el-table-column label="申请数量" width="150">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.qty"
            :min="0"
            :precision="4"
            :controls="false"
            style="width: 100%"
            @blur="restoreQty(scope.row)"
          />
        </template>
      </el-table-column>
      <el-table-column label="建议供应商" min-width="180">
        <template #default="scope">
          <el-select v-model="scope.row.suggestSupplierId" placeholder="可留空" clearable filterable style="width: 100%">
            <el-option
              v-for="supplier in supplierOptions"
              :key="supplier.id"
              :label="supplier.supplierName!"
              :value="supplier.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="预计单价" width="130">
        <template #default="scope">
          <el-input-number v-model="scope.row.estimatedPrice" :min="0" :precision="4" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
    </el-table>

    <div class="mrp-convert-tip">提交后生成的是「草稿」采购申请，需到采购申请页面审批通过后才能转采购订单。</div>

    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">生成采购申请</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.mrp-convert-form {
  margin-top: 16px;
}
.mrp-convert-tip {
  margin-top: 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
