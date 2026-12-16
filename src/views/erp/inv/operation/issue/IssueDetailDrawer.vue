<script setup lang="ts" name="IssueDetailDrawer">
/**
 * 出库单详情抽屉
 *
 * - 主档与明细只读展示，草稿编辑走列表页「编辑」
 * - 明细只落库区/库位 ID，名称由地点树在前端映射
 * - unitCost 为过账时按余额移动加权价回填的记账成本快照
 */
import type { InventoryIssue } from '@/types/api/erp/inv/operation/issue'
import type { SiteNode } from '@/types/api/gad/site'
import { getIssue } from '@/api/erp/inv/operation/issue'
import { getSiteTree } from '@/api/gad/site'

const { erp_inv_doc_status, erp_inv_issue_type, erp_inv_stock_status } = useDict(
  'erp_inv_doc_status',
  'erp_inv_issue_type',
  'erp_inv_stock_status'
)

const visible = ref(false)
const loading = ref(false)
const issue = ref<InventoryIssue>({})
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
  issue.value = {}
  Promise.all([getIssue(id), getSiteTree()])
    .then(([detail, tree]) => {
      issue.value = detail.data || {}
      siteNames.value = flattenSites(tree.data || [], {})
    })
    .finally(() => {
      loading.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="出库单详情" v-model="visible" size="1000px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="出库单号">{{ issue.issueNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="出库类型">
          <dict-tag :options="erp_inv_issue_type" :value="issue.issueType" />
        </el-descriptions-item>
        <el-descriptions-item label="单据状态">
          <dict-tag :options="erp_inv_doc_status" :value="issue.docStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="仓库">{{ issue.warehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="出库日期">{{ issue.issueDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="经手人">{{ issue.handlerName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="领用部门">{{ issue.receivingDept || '-' }}</el-descriptions-item>
        <el-descriptions-item label="总数量">{{ fmt(issue.totalQty) }}</el-descriptions-item>
        <el-descriptions-item label="来源单据号">{{ issue.sourceDocNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账人">{{ issue.postedBy || '-' }}</el-descriptions-item>
        <el-descriptions-item label="过账时间">{{ issue.postedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ issue.gmtCreate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ issue.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div class="section-title">出库明细</div>
      <el-table :data="issue.items || []" border size="small" max-height="440">
        <el-table-column label="行号" prop="lineNo" width="60" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" show-overflow-tooltip />
        <el-table-column label="物料名称" prop="materialName" min-width="140" show-overflow-tooltip />
        <el-table-column label="规格型号" prop="specModel" min-width="110" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.specModel || '-' }}</template>
        </el-table-column>
        <el-table-column label="出库数量" width="120" align="right">
          <template #default="scope">{{ fmt(scope.row.issueQty) }} {{ scope.row.baseUom || '' }}</template>
        </el-table-column>
        <el-table-column label="批次号" width="130" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="库存状态" width="110" align="center">
          <template #default="scope">
            <dict-tag :options="erp_inv_stock_status" :value="scope.row.stockStatus" />
          </template>
        </el-table-column>
        <el-table-column label="出库库区" width="150" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.zoneSiteId) }}</template>
        </el-table-column>
        <el-table-column label="出库库位" width="150" show-overflow-tooltip>
          <template #default="scope">{{ siteLabel(scope.row.locationSiteId) }}</template>
        </el-table-column>
        <el-table-column label="核销预占ID" width="150" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.reservationId || '-' }}</template>
        </el-table-column>
        <el-table-column label="记账成本" width="110" align="right">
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
