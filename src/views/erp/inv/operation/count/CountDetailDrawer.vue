<script setup lang="ts" name="CountDetailDrawer">
/**
 * 盘点单详情 / 实盘录入抽屉
 *
 * - 只读模式展示主档与快照明细（含账面、实盘、差异）
 * - 录入模式（仅草稿）逐行填写实盘数量与盘点人，保存只提交 id + actualQty + counterName
 * - 盲盘录入时隐藏账面数量与差异列，避免盘点人先入为主
 * - 差异在保存后由数据库生成列回填，合计由后端重算
 */
import type { InventoryCount, InventoryCountItem } from '@/types/api/erp/inv/operation/count'
import { getCount, updateCount } from '@/api/erp/inv/operation/count'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_inv_count_status, erp_inv_stock_status } = useDict('erp_inv_count_status', 'erp_inv_stock_status')

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const editable = ref(false)
const count = ref<InventoryCount>({})
const rows = ref<InventoryCountItem[]>([])

/** 盲盘录入时隐藏账面与差异 */
const hideBook = computed(() => editable.value && count.value.isBlind === 1)

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

/** 实盘差异预览（保存后以数据库生成列为准） */
function previewDiff(row: InventoryCountItem): number {
  if (row.actualQty === null || row.actualQty === undefined) return 0
  return Number(row.actualQty) - Number(row.bookQty || 0)
}

/** 差异展示：正盈负亏，未盘显示占位 */
function diffText(row: InventoryCountItem): string {
  if (row.actualQty === null || row.actualQty === undefined) return '-'
  const diff = Number(row.diffQty ?? previewDiff(row))
  return `${diff > 0 ? '+' : ''}${diff.toFixed(3)}`
}

function diffClass(row: InventoryCountItem): string {
  if (row.actualQty === null || row.actualQty === undefined) return ''
  const diff = Number(row.diffQty ?? previewDiff(row))
  if (diff > 0) return 'diff-gain'
  if (diff < 0) return 'diff-loss'
  return ''
}

function open(id?: string, edit?: boolean) {
  if (!id) return
  visible.value = true
  editable.value = !!edit
  count.value = {}
  rows.value = []
  load(id)
}

function load(id: string) {
  loading.value = true
  getCount(id)
    .then((res) => {
      count.value = res.data || {}
      rows.value = (res.data?.items || []).map((item: InventoryCountItem) => ({ ...item }))
    })
    .finally(() => {
      loading.value = false
    })
}

function submit() {
  if (!count.value.id) return
  const items = rows.value.filter((row: InventoryCountItem) => !!row.id)
  const hasActual = items.some((row: InventoryCountItem) => row.actualQty !== null && row.actualQty !== undefined)
  if (!hasActual) {
    proxy.$modal.msgWarning('请至少录入一行实盘数量')
    return
  }
  submitting.value = true
  updateCount({
    id: count.value.id,
    items: items.map((row: InventoryCountItem) => ({
      id: row.id,
      actualQty: row.actualQty,
      counterName: row.counterName,
    })),
  })
    .then(() => {
      proxy.$modal.msgSuccess('实盘已保存')
      load(count.value.id!)
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer :title="editable ? '录入实盘' : '盘点单详情'" v-model="visible" size="1180px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="盘点单号">{{ count.countNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="盘点范围">
          <el-tag :type="count.countScope === 'ZONE' ? 'info' : 'primary'" size="small">
            {{ count.countScope === 'ZONE' ? '按库区盘点' : '整仓盘点' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="是否盲盘">
          <el-tag :type="count.isBlind === 1 ? 'warning' : 'info'" size="small">
            {{ count.isBlind === 1 ? '盲盘' : '明盘' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="仓库">{{ count.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="库区">{{ count.zoneName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_inv_count_status" :value="count.status" />
        </el-descriptions-item>
        <el-descriptions-item label="基准日期">{{ count.countDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="盘盈合计">{{ fmt(count.totalGainQty) }}</el-descriptions-item>
        <el-descriptions-item label="盘亏合计">{{ fmt(count.totalLossQty) }}</el-descriptions-item>
        <el-descriptions-item label="过账人">{{ count.postedBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账时间">{{ count.postedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ count.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="hideBook"
        class="section"
        type="warning"
        :closable="false"
        show-icon
        title="盲盘模式：录入实盘时账面数量与差异已隐藏，保存后由系统自动计算盈亏。"
      />

      <div class="section-title">盘点明细（共 {{ rows.length }} 行）</div>
      <el-table :data="rows" border size="small" max-height="460">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="130" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="100" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.specModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="库位" width="110" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.locationCode || '-' }}</template>
        </el-table-column>
        <el-table-column label="批次号" width="120" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="库存状态" width="105" align="center">
          <template #default="scope">
            <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
          </template>
        </el-table-column>
        <el-table-column v-if="!hideBook" label="账面数量" width="110" align="right">
          <template #default="scope">{{ fmt(scope.row.bookQty) }}</template>
        </el-table-column>
        <el-table-column label="实盘数量" width="120" align="right">
          <template #default="scope">
            <el-input-number
              v-if="editable"
              v-model="scope.row.actualQty"
              :min="0"
              :precision="3"
              :controls="false"
              placeholder="实盘数"
              style="width: 100%"
            />
            <span v-else>{{ scope.row.actualQty === null || scope.row.actualQty === undefined ? '-' : fmt(scope.row.actualQty) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="基本单位" width="80" align="center">
          <template #default="scope">{{ scope.row.baseUom || '-' }}</template>
        </el-table-column>
        <el-table-column v-if="!hideBook" label="差异" width="110" align="right">
          <template #default="scope">
            <span :class="diffClass(scope.row)">{{ diffText(scope.row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="盘点人" width="120">
          <template #default="scope">
            <el-input v-if="editable" v-model="scope.row.counterName" placeholder="盘点人" maxlength="64" />
            <span v-else>{{ scope.row.counterName || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="成本单价" width="105" align="right">
          <template #default="scope">{{ fmt(scope.row.unitCost) }}</template>
        </el-table-column>
        <template #empty>暂无盘点明细</template>
      </el-table>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button v-if="editable" type="primary" :loading="submitting" @click="submit">保存实盘</el-button>
        <el-button @click="visible = false">关 闭</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.section {
  margin-top: 12px;
}

.section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.diff-gain {
  color: #67c23a;
  font-weight: 600;
}

.diff-loss {
  color: #f56c6c;
  font-weight: 600;
}
</style>
