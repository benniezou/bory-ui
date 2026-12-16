<script setup lang="ts" name="ReceiptDetailDrawer">
/**
 * 入库单详情抽屉
 *
 * - 主档与明细只读展示，不提供编辑入口（草稿编辑走列表页「编辑」）
 * - 明细行只落库区/库位ID，名称由地点树在前端映射（避免明细表冗余快照字段）
 */
import type { StockReceipt } from '@/types/api/erp/inv/operation/receipt'
import type { SiteNode } from '@/types/api/gad/site'
import { getReceipt } from '@/api/erp/inv/operation/receipt'
import { getSiteTree } from '@/api/gad/site'

const { erp_inv_doc_status, erp_inv_receipt_type, erp_inv_stock_status } = useDict(
  'erp_inv_doc_status',
  'erp_inv_receipt_type',
  'erp_inv_stock_status'
)

const visible = ref(false)
const loading = ref(false)
const receipt = ref<StockReceipt>({})
const siteNames = ref<Record<string, string>>({})

/** 地点树扁平化：id → 「编码 名称」 */
function flattenSites(nodes: SiteNode[], map: Record<string, string>) {
  ;(nodes || []).forEach((node) => {
    if (node.id) {
      map[node.id] = `${node.siteCode} ${node.siteName}`
    }
    if (node.children && node.children.length > 0) {
      flattenSites(node.children, map)
    }
  })
  return map
}

function siteLabel(id?: string): string {
  if (!id) return '-'
  return siteNames.value[String(id)] || '-'
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return Number(value).toFixed(3)
}

function open(id?: string) {
  if (!id) return
  visible.value = true
  loading.value = true
  receipt.value = {}
  Promise.all([getReceipt(id), getSiteTree()])
    .then(([detail, tree]) => {
      receipt.value = detail.data || {}
      siteNames.value = flattenSites(tree.data || [], {})
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="入库单详情" v-model="visible" size="1000px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="入库单号">{{ receipt.receiptNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="入库类型">
          <dict-tag :options="erp_inv_receipt_type" :value="receipt.receiptType" />
        </el-descriptions-item>
        <el-descriptions-item label="单据状态">
          <dict-tag :options="erp_inv_doc_status" :value="receipt.docStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="仓库">{{ receipt.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="入库日期">{{ receipt.receiptDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="经手人">{{ receipt.handlerName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="总数量">{{ fmt(receipt.totalQty) }}</el-descriptions-item>
        <el-descriptions-item label="来源单据号">{{ receipt.sourceDocNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账人">{{ receipt.postedBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账时间">{{ receipt.postedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ receipt.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ receipt.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="section-title">入库明细</div>
      <el-table :data="receipt.items || []" border size="small" max-height="440">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.specModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="数量" width="110" align="right">
          <template #default="scope">{{ fmt(scope.row.inputQty) }} {{ scope.row.inputUom || '' }}</template>
        </el-table-column>
        <el-table-column label="换算系数" prop="conversionRate" width="90" align="right" />
        <el-table-column label="基本数量" width="120" align="right">
          <template #default="scope">{{ fmt(scope.row.baseQty) }} {{ scope.row.baseUom || '' }}</template>
        </el-table-column>
        <el-table-column label="批次号" width="130" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="生产日期" prop="productionDate" width="105" align="center">
          <template #default="scope">{{ scope.row.productionDate || '-' }}</template>
        </el-table-column>
        <el-table-column label="有效期至" prop="expiryDate" width="105" align="center">
          <template #default="scope">{{ scope.row.expiryDate || '-' }}</template>
        </el-table-column>
        <el-table-column label="目标库区" width="150" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.zoneSiteId) }}</template>
        </el-table-column>
        <el-table-column label="目标库位" width="150" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.locationSiteId) }}</template>
        </el-table-column>
        <el-table-column label="需检" width="70" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.iqcRequired === 1 ? 'warning' : 'info'" size="small">
              {{ scope.row.iqcRequired === 1 ? '需检' : '免检' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="目标状态" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_inv_stock_status" :value="scope.row.targetStockStatus" />
          </template>
        </el-table-column>
        <template #empty>暂无明细</template>
      </el-table>
    </div>
  </el-drawer>
</template>

<style scoped>
.section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
</style>
