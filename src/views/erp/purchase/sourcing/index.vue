<script setup lang="ts" name="PurchaseSourcing">
/**
 * 物料供应商横向对比与智能选商
 *
 * - 输入物料 + 需求数量 + 期望交期，服务端按「合格供应商 → MOQ/倍数圆整 → 有效阶梯价
 *   → 合约有效性 → 含税/未税折算 → 交期/产能风险」逐家试算并排序
 * - 结果只做比价参考，不落单；确认后仍走采购订单流程
 * - 风险分三档：可下单 / 有风险（交期紧、产能不足、价格将失效）/ 不可下单
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { SourcingRecommendation } from '@/types/api/erp/purchase/sourcing/agreement'
import { evaluateSourcing } from '@/api/erp/purchase/sourcing/sourcing'
import { listPurchaseMaterialOptions } from '@/api/erp/purchase/sourcing/option'

const { proxy } = getCurrentInstance()
const { erp_price_type, erp_supplier_qual_status, erp_allocation_mode } = useDict(
  'erp_price_type',
  'erp_supplier_qual_status',
  'erp_allocation_mode',
)

const materialOptions = ref<MaterialOption[]>([])
const loading = ref(false)
const evaluated = ref(false)
const rows = ref<SourcingRecommendation[]>([])

const query = reactive({
  materialId: undefined as string | undefined,
  demandQty: 1 as number | undefined,
  expectedDate: undefined as string | undefined,
})

const summary = computed(() => {
  const usable = rows.value.filter((row: SourcingRecommendation) => row.riskLevel !== 'BLOCK')
  const best = usable.length
    ? usable.reduce((prev: SourcingRecommendation, curr: SourcingRecommendation) =>
        Number(curr.taxIncludedPrice || 0) < Number(prev.taxIncludedPrice || 0) ? curr : prev,
      )
    : undefined
  return {
    total: rows.value.length,
    usable: usable.length,
    blocked: rows.value.length - usable.length,
    bestPrice: best?.taxIncludedPrice,
    bestSupplier: best?.supplierName,
    bestAmount: best?.estimatedAmount,
  }
})

function handleEvaluate() {
  if (!query.materialId) {
    proxy.$modal.msgWarning('请先选择物料')
    return
  }
  if (!query.demandQty || query.demandQty <= 0) {
    proxy.$modal.msgWarning('需求数量必须大于 0')
    return
  }
  loading.value = true
  evaluateSourcing({
    materialId: query.materialId,
    demandQty: query.demandQty,
    expectedDate: query.expectedDate,
  })
    .then((res) => {
      rows.value = res.data || []
      evaluated.value = true
    })
    .finally(() => {
      loading.value = false
    })
}

function resetQuery() {
  query.materialId = undefined
  query.demandQty = 1
  query.expectedDate = undefined
  rows.value = []
  evaluated.value = false
}

function riskTag(riskLevel?: string): 'success' | 'warning' | 'danger' {
  if (riskLevel === 'OK') return 'success'
  if (riskLevel === 'WARN') return 'warning'
  return 'danger'
}

function riskLabel(riskLevel?: string): string {
  if (riskLevel === 'OK') return '可下单'
  if (riskLevel === 'WARN') return '有风险'
  return '不可下单'
}

/** 价位说明：类型 + 含税标记 + 原始报价 + 计价基数 */
function priceText(row: SourcingRecommendation): string {
  const typeLabel = erp_price_type.value.find((dict: any) => dict.value === row.priceType)?.label || row.priceType || ''
  const taxLabel = row.taxIncluded === 1 ? '含税' : '未税'
  return `${typeLabel} ${taxLabel} ${row.price} / ${row.priceUnitQty} ${row.priceUom || ''}`
}

function handleOrder(row: SourcingRecommendation) {
  proxy.$modal.msgInfo(
    `请到「采购订单」中按供应商「${row.supplierName}」下单，含税单价参考 ${row.taxIncludedPrice} ${row.currency || 'CNY'}。`,
  )
}

listPurchaseMaterialOptions().then((res) => (materialOptions.value = res.data || []))
</script>

<template>
  <div class="app-container">
    <el-card shadow="never" class="query-card">
      <el-form :model="query" inline label-width="90px">
        <el-form-item label="物料">
          <el-select v-model="query.materialId" placeholder="请选择物料" filterable style="width: 300px">
            <el-option
              v-for="material in materialOptions"
              :key="material.id"
              :label="`${material.materialCode} ${material.materialName}`"
              :value="material.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="需求数量">
          <el-input-number
            v-model="query.demandQty"
            :min="0.000001"
            :precision="4"
            :controls="false"
            style="width: 140px"
          />
        </el-form-item>
        <el-form-item label="期望交期">
          <el-date-picker
            v-model="query.expectedDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="为空按今天算"
            style="width: 170px"
          />
        </el-form-item>
        <el-form-item>
          <el-button
            v-hasPermi="['purchase:sourcing:evaluate']"
            type="primary"
            icon="Search"
            :loading="loading"
            @click="handleEvaluate"
          >
            试算比价
          </el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-row v-if="evaluated" :gutter="12" class="summary-row">
      <el-col :span="6">
        <el-card shadow="never"><div class="metric"><span>候选供应商</span><b>{{ summary.total }}</b></div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never"><div class="metric"><span>可下单</span><b class="ok">{{ summary.usable }}</b></div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never"><div class="metric"><span>不可下单</span><b class="bad">{{ summary.blocked }}</b></div></el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never">
          <div class="metric">
            <span>最低含税单价</span>
            <b class="ok">{{ summary.bestPrice ?? '-' }}</b>
          </div>
          <div class="metric-sub">{{ summary.bestSupplier || '' }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column label="供应商" min-width="200" fixed="left">
        <template #default="{ row }">
          <div class="supplier-cell">
            <span>{{ row.supplierName || row.supplierId }}</span>
            <el-tag v-if="row.preferredFlag === 1" type="success" size="small">优选</el-tag>
          </div>
          <div class="supplier-sub">{{ row.supplierCode }} {{ row.supplierPartNo ? `· 料号 ${row.supplierPartNo}` : '' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="供货资格" width="110" align="center">
        <template #default="{ row }">
          <dict-tag :options="erp_supplier_qual_status" :value="row.qualificationStatus" />
        </template>
      </el-table-column>
      <el-table-column label="含税单价" width="120" align="right">
        <template #default="{ row }">
          <b v-if="row.taxIncludedPrice">{{ row.taxIncludedPrice }}</b>
          <span v-else>-</span>
          <div class="cell-sub">{{ row.currency || 'CNY' }} / {{ row.purchaseUom }}</div>
        </template>
      </el-table-column>
      <el-table-column label="报价明细" min-width="190" show-overflow-tooltip>
        <template #default="{ row }">
          <span v-if="row.priceType">{{ priceText(row) }}</span>
          <span v-else class="cell-sub">无有效价格</span>
        </template>
      </el-table-column>
      <el-table-column label="建议采购量" width="120" align="right">
        <template #default="{ row }">{{ row.suggestQty }}</template>
      </el-table-column>
      <el-table-column label="预计金额" width="130" align="right">
        <template #default="{ row }">
          <b v-if="row.estimatedAmount">{{ row.estimatedAmount }}</b>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="MOQ / 倍数" width="130" align="center">
        <template #default="{ row }">{{ row.minOrderQty }} / {{ row.orderMultiple }}</template>
      </el-table-column>
      <el-table-column label="前置期 / 最晚下单" width="150" align="center">
        <template #default="{ row }">
          <div>{{ row.leadTime }} 天（{{ row.leadTimeType === 'WORKDAY' ? '工作日' : '自然日' }}）</div>
          <div class="cell-sub">{{ row.latestOrderDate || '-' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="月产能" width="100" align="right">
        <template #default="{ row }">{{ row.monthlyCapacity ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="分配策略" width="140" align="center">
        <template #default="{ row }">
          <div v-if="row.allocationMode">
            {{ erp_allocation_mode.find((dict: any) => dict.value === row.allocationMode)?.label || row.allocationMode }}
            <span v-if="row.allocationMode === 'FIXED_RATE'"> {{ row.allocationRate }}%</span>
          </div>
          <span v-else class="cell-sub">未配置</span>
        </template>
      </el-table-column>
      <el-table-column label="协议价来源" min-width="150" align="center">
        <template #default="{ row }">
          <span v-if="row.agreementNo">{{ row.agreementNo }}</span>
          <span v-else class="cell-sub">-</span>
        </template>
      </el-table-column>
      <el-table-column label="风险评估" min-width="200">
        <template #default="{ row }">
          <el-tag :type="riskTag(row.riskLevel)" size="small">{{ riskLabel(row.riskLevel) }}</el-tag>
          <div class="cell-sub">{{ row.riskMessage || '价格、交期、产能均满足' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right" align="center">
        <template #default="{ row }">
          <el-button
            v-if="row.riskLevel !== 'BLOCK'"
            link
            type="primary"
            @click="handleOrder(row)"
          >
            按此报价下单
          </el-button>
          <span v-else class="cell-sub">{{ row.blockedReason }}</span>
        </template>
      </el-table-column>
    </el-table>

    <el-empty v-if="evaluated && rows.length === 0" description="该物料暂无供应商供货能力，请先在「厂商合约 → 供货与报价」中维护" />
  </div>
</template>

<style scoped>
.query-card {
  margin-bottom: 12px;
}

.summary-row {
  margin-bottom: 12px;
}

.metric {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: #606266;
}

.metric b {
  font-size: 20px;
}

.metric b.ok {
  color: #67c23a;
}

.metric b.bad {
  color: #f56c6c;
}

.metric-sub {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.supplier-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.supplier-sub,
.cell-sub {
  font-size: 12px;
  color: #909399;
}
</style>
