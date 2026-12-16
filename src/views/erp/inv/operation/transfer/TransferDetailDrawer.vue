<script setup lang="ts" name="TransferDetailDrawer">
/**
 * 调拨单详情抽屉
 *
 * - 主档与明细只读展示，草稿编辑走列表页「编辑」
 * - 明细只落调出/调入库区库位 ID，名称由地点树在前端映射
 * - unitCost 为过账时按调出余额移动加权价回填的记账成本快照
 */
import type { InventoryTransfer } from '@/types/api/erp/inv/operation/transfer'
import type { SiteNode } from '@/types/api/gad/site'
import { getTransfer } from '@/api/erp/inv/operation/transfer'
import { getSiteTree } from '@/api/gad/site'

const { erp_inv_transfer_type, erp_inv_transfer_status, erp_inv_stock_status } = useDict(
  'erp_inv_transfer_type',
  'erp_inv_transfer_status',
  'erp_inv_stock_status'
)

const visible = ref(false)
const loading = ref(false)
const transfer = ref<InventoryTransfer>({})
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
  transfer.value = {}
  Promise.all([getTransfer(id), getSiteTree()])
    .then(([detail, tree]) => {
      transfer.value = detail.data || {}
      siteNames.value = flattenSites(tree.data || [], {})
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="调拨单详情" v-model="visible" size="1100px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="调拨单号">{{ transfer.transferNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="调拨类型">
          <dict-tag :options="erp_inv_transfer_type" :value="transfer.transferType" />
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <dict-tag :options="erp_inv_transfer_status" :value="transfer.status" />
        </el-descriptions-item>
        <el-descriptions-item label="调出仓库">{{ transfer.fromWarehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="调入仓库">{{ transfer.toWarehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="调拨日期">{{ transfer.transferDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="经手人">{{ transfer.handlerName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="总数量">{{ fmt(transfer.totalQty) }}</el-descriptions-item>
        <el-descriptions-item label="过账人">{{ transfer.postedBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账时间">{{ transfer.postedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ transfer.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ transfer.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="section-title">调拨明细</div>
      <el-table :data="transfer.items || []" border size="small" max-height="440">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="130" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="100" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.specModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="调拨数量" width="115" align="right">
          <template #default="scope">{{ fmt(scope.row.transferQty) }} {{ scope.row.baseUom || '' }}</template>
        </el-table-column>
        <el-table-column label="批次号" width="125" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="库存状态" width="105" align="center">
          <template #default="scope">
            <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
          </template>
        </el-table-column>
        <el-table-column label="调出库区" width="145" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.fromZoneSiteId) }}</template>
        </el-table-column>
        <el-table-column label="调出库位" width="145" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.fromLocationSiteId) }}</template>
        </el-table-column>
        <el-table-column label="调入库区" width="145" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.toZoneSiteId) }}</template>
        </el-table-column>
        <el-table-column label="调入库位" width="145" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.toLocationSiteId) }}</template>
        </el-table-column>
        <el-table-column label="记账成本" width="105" align="right">
          <template #default="scope">{{ fmt(scope.row.unitCost) }}</template>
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
