<script setup lang="ts" name="QmsTrace">
/**
 * 批次追溯
 *
 * - 按批次号聚合跨业务链路（来源/消耗/产出/出货/退货/返工/关联）与检验任务、NCR、冻结
 * - 按业务对象查询一跳链路及关联不合格/冻结
 */
import type { QmsBatchTraceResult, QmsBusinessTraceResult } from '@/types/api/qms'
import { traceByBatch, traceByBusiness } from '@/api/qms/trace'

const { proxy } = getCurrentInstance()
const {
  qms_trace_link_type,
  qms_inspection_type,
  qms_ncr_status,
  qms_defect_level,
  qms_hold_status,
  qms_source_type,
  qms_task_status
} = useDict(
  'qms_trace_link_type',
  'qms_inspection_type',
  'qms_ncr_status',
  'qms_defect_level',
  'qms_hold_status',
  'qms_source_type',
  'qms_task_status'
)

const businessTypes = [
  { value: 'PO_RECEIPT', label: '采购收货' },
  { value: 'MO', label: '生产工单' },
  { value: 'MO_OPERATION', label: '工序任务' },
  { value: 'SHIPMENT', label: '出货单' },
  { value: 'TASK', label: '检验任务' },
  { value: 'NCR', label: '不合格单' }
]

/* ---------- 批次追溯 ---------- */
const batchNo = ref('')
const batchLoading = ref(false)
const batchResult = ref<QmsBatchTraceResult>()

function searchBatch() {
  if (!batchNo.value) {
    proxy.$modal.msgWarning('请输入批次号')
    return
  }
  batchLoading.value = true
  traceByBatch(batchNo.value)
    .then((res) => {
      batchResult.value = res.data
    })
    .finally(() => {
      batchLoading.value = false
    })
}

/* ---------- 业务追溯 ---------- */
const bizType = ref('PO_RECEIPT')
const bizId = ref('')
const bizLoading = ref(false)
const bizResult = ref<QmsBusinessTraceResult>()

function searchBusiness() {
  if (!bizId.value) {
    proxy.$modal.msgWarning('请输入业务对象 ID')
    return
  }
  bizLoading.value = true
  traceByBusiness(bizType.value, bizId.value)
    .then((res) => {
      bizResult.value = res.data
    })
    .finally(() => {
      bizLoading.value = false
    })
}
</script>

<template>
  <div class="app-container">
    <el-card shadow="never" class="qm-search-card">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="批次号">
          <el-input v-model="batchNo" placeholder="输入批次号追溯" clearable style="width: 260px" @keyup.enter="searchBatch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" :loading="batchLoading" @click="searchBatch">批次追溯</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <template v-if="batchResult">
      <el-card shadow="never" class="qm-panel">
        <template #header>
          <span class="qm-panel-title">批次 {{ batchResult.batchNo }} · 流转链路（{{ batchResult.links.length }}）</span>
        </template>
        <el-table :data="batchResult.links" border size="small">
          <el-table-column label="关系" width="100">
            <template #default="{ row }">
              <dict-tag :options="qms_trace_link_type" :value="row.linkType" />
            </template>
          </el-table-column>
          <el-table-column prop="fromBusinessType" label="起点类型" width="130" />
          <el-table-column prop="fromBusinessId" label="起点ID" min-width="150" show-overflow-tooltip />
          <el-table-column prop="toBusinessType" label="终点类型" width="130" />
          <el-table-column prop="toBusinessId" label="终点ID" min-width="150" show-overflow-tooltip />
          <el-table-column prop="relationQty" label="数量" width="90" align="right" />
          <el-table-column prop="createdAt" label="建立时间" width="155" />
        </el-table>
      </el-card>

      <el-card shadow="never" class="qm-panel">
        <template #header>
          <span class="qm-panel-title">检验任务（{{ batchResult.tasks.length }}）</span>
        </template>
        <el-table :data="batchResult.tasks" border size="small">
          <el-table-column prop="taskNo" label="任务号" min-width="150" />
          <el-table-column label="类型" width="85">
            <template #default="{ row }">
              <dict-tag :options="qms_inspection_type" :value="row.inspectionType" />
            </template>
          </el-table-column>
          <el-table-column label="来源" width="110">
            <template #default="{ row }">
              <dict-tag :options="qms_source_type" :value="row.sourceType" />
            </template>
          </el-table-column>
          <el-table-column prop="lotQty" label="批量" width="90" align="right" />
          <el-table-column label="状态" width="95">
            <template #default="{ row }">
              <dict-tag :options="qms_task_status" :value="row.taskStatus" />
            </template>
          </el-table-column>
          <el-table-column prop="completedAt" label="完成时间" width="155" />
        </el-table>
      </el-card>

      <el-card shadow="never" class="qm-panel">
        <template #header>
          <span class="qm-panel-title">不合格单（{{ batchResult.ncrs.length }}）</span>
        </template>
        <el-table :data="batchResult.ncrs" border size="small">
          <el-table-column prop="ncrNo" label="单号" min-width="150" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <dict-tag :options="qms_ncr_status" :value="row.ncrStatus" />
            </template>
          </el-table-column>
          <el-table-column label="等级" width="80">
            <template #default="{ row }">
              <dict-tag :options="qms_defect_level" :value="row.defectLevel" />
            </template>
          </el-table-column>
          <el-table-column prop="defectQty" label="不良数" width="90" align="right" />
          <el-table-column prop="defectDescription" label="描述" min-width="200" show-overflow-tooltip />
        </el-table>
      </el-card>

      <el-card shadow="never" class="qm-panel">
        <template #header>
          <span class="qm-panel-title">质量冻结（{{ batchResult.holds.length }}）</span>
        </template>
        <el-table :data="batchResult.holds" border size="small">
          <el-table-column prop="holdNo" label="冻结单号" min-width="150" />
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <dict-tag :options="qms_hold_status" :value="row.holdStatus" />
            </template>
          </el-table-column>
          <el-table-column prop="holdQty" label="冻结数" width="90" align="right" />
          <el-table-column prop="releasedQty" label="已释放" width="90" align="right" />
          <el-table-column prop="heldAt" label="冻结时间" width="155" />
        </el-table>
      </el-card>
    </template>

    <el-card shadow="never" class="qm-panel">
      <template #header>
        <span class="qm-panel-title">按业务对象追溯</span>
      </template>
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="业务类型">
          <el-select v-model="bizType" style="width: 150px">
            <el-option v-for="t in businessTypes" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="对象ID">
          <el-input v-model="bizId" placeholder="业务对象 ID" clearable style="width: 220px" @keyup.enter="searchBusiness" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" :loading="bizLoading" @click="searchBusiness">查询</el-button>
        </el-form-item>
      </el-form>

      <template v-if="bizResult">
        <div class="qm-section-title">链路（{{ bizResult.links.length }}）</div>
        <el-table :data="bizResult.links" border size="small">
          <el-table-column label="关系" width="100">
            <template #default="{ row }">
              <dict-tag :options="qms_trace_link_type" :value="row.linkType" />
            </template>
          </el-table-column>
          <el-table-column prop="fromBusinessType" label="起点类型" width="130" />
          <el-table-column prop="fromBusinessId" label="起点ID" min-width="150" show-overflow-tooltip />
          <el-table-column prop="toBusinessType" label="终点类型" width="130" />
          <el-table-column prop="toBusinessId" label="终点ID" min-width="150" show-overflow-tooltip />
          <el-table-column prop="batchNo" label="批次" min-width="120" />
        </el-table>

        <template v-if="bizResult.ncr">
          <div class="qm-section-title">关联不合格单</div>
          <el-descriptions :column="4" border size="small">
            <el-descriptions-item label="单号">{{ bizResult.ncr.ncrNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_ncr_status" :value="bizResult.ncr.ncrStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="不良数量">{{ bizResult.ncr.defectQty }}</el-descriptions-item>
            <el-descriptions-item label="描述">{{ bizResult.ncr.defectDescription }}</el-descriptions-item>
          </el-descriptions>
        </template>

        <template v-if="bizResult.holds && bizResult.holds.length">
          <div class="qm-section-title">关联冻结（{{ bizResult.holds.length }}）</div>
          <el-table :data="bizResult.holds" border size="small">
            <el-table-column prop="holdNo" label="冻结单号" min-width="150" />
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <dict-tag :options="qms_hold_status" :value="row.holdStatus" />
              </template>
            </el-table-column>
            <el-table-column prop="holdQty" label="冻结数" width="90" align="right" />
            <el-table-column prop="releasedQty" label="已释放" width="90" align="right" />
          </el-table>
        </template>
      </template>
    </el-card>
  </div>
</template>

<style scoped>
.qm-search-card {
  margin-bottom: 14px;
  border: 1px solid var(--erp-border-light);
}
.qm-panel {
  margin-bottom: 14px;
  border: 1px solid var(--erp-border-light);
}
.qm-panel-title {
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-section-title {
  margin: 14px 0 10px;
  font-weight: 600;
  color: var(--erp-text-1);
}
</style>
