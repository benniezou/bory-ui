<script setup lang="ts" name="MoDetailDrawer">
/**
 * 生产工单详情抽屉：主档 + 用料行（含未领量/预占/已领） + 工序报工记录
 *
 * - 顶部按状态提供领料/报工/完工入口；领料、完工复用独立弹窗组件，报工用内联表单
 * - 详情同时拉取 MRP 溯源（来源建议/父链/子工单）与状态流转日志：
 *   MRP 下推工单可看到由哪条建议、哪个批次生成，以及每次状态变更是否触发重算
 * - 任何操作成功后重新拉取详情并通知列表刷新
 */
import type { ProductionOrder, ProductionOrderStateLog, ProductionOrderMrpTrace, ProductionWorkReport } from '@/types/api/mes/production/order/order'
import { getMo, getMoStateLogs, getMoTrace, reportMo } from '@/api/mes/production/order/order'
import MoPickDialog from './MoPickDialog.vue'
import MoCompleteDialog from './MoCompleteDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_mo_status, erp_mo_reserve_status, erp_mo_type } = useDict('erp_mo_status', 'erp_mo_reserve_status', 'erp_mo_type')

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const loading = ref(false)
const detail = ref<ProductionOrder>({})
const trace = ref<ProductionOrderMrpTrace>({})
const stateLogs = ref<ProductionOrderStateLog[]>([])

/** 事件编码 → 中文标签/tag 颜色 */
const eventMap: Record<string, { label: string; type: string }> = {
  MRP_PUSH_CREATE: { label: 'MRP下推建单', type: 'info' },
  RELEASE: { label: '下达锁料', type: '' },
  PICK: { label: '生产领料', type: 'warning' },
  REPORT: { label: '工序报工', type: '' },
  COMPLETE: { label: '完工入库', type: 'success' },
  VOID: { label: '工单作废', type: 'danger' },
}

const reportVisible = ref(false)
const reportSubmitting = ref(false)
const reportForm = reactive<ProductionWorkReport>({
  moId: undefined,
  operationSeq: 10,
  operationName: undefined,
  workstationSiteId: undefined,
  qualifiedQty: undefined,
  scrapQty: 0,
  workHours: undefined,
  remark: undefined,
})

const pickDialogRef = ref()
const completeDialogRef = ref()

function inProduction(): boolean {
  const s = detail.value.moStatus
  return s === 'RELEASED' || s === 'IN_PROGRESS' || s === 'PARTIAL_COMPLETED'
}

function load(id: string) {
  loading.value = true
  getMo(id)
    .then((res) => {
      detail.value = res.data || {}
    })
    .catch(() => {
      visible.value = false
    })
    .finally(() => {
      loading.value = false
    })
  loadTrace(id)
  loadStateLogs(id)
}

function loadTrace(id: string) {
  getMoTrace(id)
    .then((res) => {
      trace.value = res.data || {}
    })
    .catch(() => {
      trace.value = {}
    })
}

function loadStateLogs(id: string) {
  getMoStateLogs(id)
    .then((res) => {
      stateLogs.value = res.data || []
    })
    .catch(() => {
      stateLogs.value = []
    })
}

/** 只有 MRP 下推工单才展示溯源区块 */
function hasMrpTrace() {
  const t = trace.value
  return !!(
    t.mrpBatchNo ||
    t.parentOrderNo ||
    (t.suggestions && t.suggestions.length) ||
    (t.ancestors && t.ancestors.length) ||
    (t.children && t.children.length)
  )
}

function open(id?: string) {
  if (!id) return
  detail.value = {}
  trace.value = {}
  stateLogs.value = []
  visible.value = true
  load(id)
}

function refresh() {
  if (detail.value.id) load(detail.value.id)
  emit('success')
}

function handlePick() {
  pickDialogRef.value.open(detail.value.id)
}

function handleComplete() {
  completeDialogRef.value.open(detail.value.id)
}

function openReport() {
  reportForm.moId = detail.value.id
  reportForm.operationSeq = 10
  reportForm.operationName = undefined
  reportForm.workstationSiteId = detail.value.workshopSiteId
  reportForm.qualifiedQty = undefined
  reportForm.scrapQty = 0
  reportForm.workHours = undefined
  reportForm.remark = undefined
  reportVisible.value = true
}

function submitReport() {
  if (!reportForm.qualifiedQty && !reportForm.scrapQty) {
    proxy.$modal.msgError('本次合格数量与报废数量不能同时为 0')
    return
  }
  reportSubmitting.value = true
  reportMo({ ...reportForm })
    .then(() => {
      proxy.$modal.msgSuccess('报工成功')
      reportVisible.value = false
      refresh()
    })
    .finally(() => {
      reportSubmitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer title="生产工单详情" v-model="visible" size="76%" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-row class="mb8">
        <el-space>
          <el-button
            v-if="inProduction()"
            type="warning"
            icon="Box"
            @click="handlePick"
            v-hasPermi="['production:order:pick']"
          >
            领料
          </el-button>
          <el-button
            v-if="inProduction()"
            type="primary"
            icon="Tickets"
            @click="openReport"
            v-hasPermi="['production:order:report']"
          >
            报工
          </el-button>
          <el-button
            v-if="inProduction()"
            type="success"
            icon="Finished"
            @click="handleComplete"
            v-hasPermi="['production:order:complete']"
          >
            完工入库
          </el-button>
        </el-space>
      </el-row>

      <el-descriptions :column="3" border>
        <el-descriptions-item label="工单号">{{ detail.moNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="工单类型">
          <dict-tag :options="erp_mo_type" :value="detail.moType" />
        </el-descriptions-item>
        <el-descriptions-item label="来源类型">{{ detail.sourceType || '-' }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.mrpBatchNo" label="MRP批次">{{ detail.mrpBatchNo }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.bomLevel !== null && detail.bomLevel !== undefined" label="BOM层级">{{ detail.bomLevel }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.parentOrderNo" label="父工单">{{ detail.parentOrderNo }}</el-descriptions-item>
        <el-descriptions-item label="产品编码">{{ detail.productCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="产品名称">{{ detail.productName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="规格型号">{{ detail.specModel || '-' }}</el-descriptions-item>
        <el-descriptions-item label="BOM版本">{{ detail.bomVersion || '-' }}</el-descriptions-item>
        <el-descriptions-item label="基本单位">{{ detail.baseUom || '-' }}</el-descriptions-item>
        <el-descriptions-item label="生产车间">{{ detail.workshopSiteName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计划数量">{{ detail.planQty ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="完工数量">{{ detail.completedQty ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="报废数量">{{ detail.scrapQty ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="工单状态">
          <dict-tag :options="erp_mo_status" :value="detail.moStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="齐套状态">
          <dict-tag :options="erp_mo_reserve_status" :value="detail.materialReserveStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="缺口行数">{{ detail.kittingShortageCount ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="齐套时间">{{ detail.kittingReleasedTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="优先级">{{ detail.priority ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="计划开工">{{ detail.planStartDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计划完工">{{ detail.planEndDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="实际开工">{{ detail.actualStartTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="实际完工">{{ detail.actualEndTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="完工仓库">{{ detail.targetWarehouseName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="完工库位">{{ detail.targetLocationCode || '-' }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.voidReason" label="作废信息" :span="3">
          {{ detail.voidReason }} / {{ detail.voidBy || '-' }} / {{ detail.voidTime || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">用料行</el-divider>
      <el-table :data="detail.materials || []" border size="small">
        <el-table-column label="行号" prop="lineNo" width="70" align="center" />
        <el-table-column label="物料编码" prop="materialCode" width="140" />
        <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
        <el-table-column label="规格" prop="specModel" width="120" show-overflow-tooltip />
        <el-table-column label="单位" prop="baseUom" width="70" align="center" />
        <el-table-column label="单耗" prop="unitUsageQty" width="110" align="right" />
        <el-table-column label="损耗率%" prop="scrapRate" width="90" align="right" />
        <el-table-column label="需求量" prop="requiredQty" width="100" align="right" />
        <el-table-column label="预占" prop="reservedQty" width="90" align="right" />
        <el-table-column label="已领" prop="issuedQty" width="90" align="right" />
        <el-table-column label="已退" prop="returnedQty" width="90" align="right" />
        <el-table-column label="未领" prop="unissuedQty" width="90" align="right" />
        <el-table-column label="供料" width="90" align="center">
          <template #default="scope">
            <el-tag size="small" :type="scope.row.supplyType === 'BACKFLUSH' ? 'info' : ''">
              {{ scope.row.supplyType === 'BACKFLUSH' ? '倒冲' : '领料' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>

      <el-divider content-position="left">工序报工记录</el-divider>
      <el-table :data="detail.reports || []" border size="small" empty-text="暂无报工记录">
        <el-table-column label="报工单号" prop="reportNo" width="170" />
        <el-table-column label="工序号" prop="operationSeq" width="80" align="center" />
        <el-table-column label="工序名称" prop="operationName" min-width="140" show-overflow-tooltip />
        <el-table-column label="工位/产线" prop="workstationSiteName" width="140" show-overflow-tooltip />
        <el-table-column label="合格" prop="qualifiedQty" width="90" align="right" />
        <el-table-column label="报废" prop="scrapQty" width="90" align="right" />
        <el-table-column label="工时" prop="workHours" width="90" align="right" />
        <el-table-column label="报工人" prop="operatorName" width="110" />
        <el-table-column label="报工时间" prop="reportTime" width="160" />
      </el-table>

      <template v-if="hasMrpTrace()">
        <el-divider content-position="left">MRP 溯源</el-divider>
        <el-descriptions :column="4" border size="small">
          <el-descriptions-item label="来源批次">{{ trace.mrpBatchNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="BOM层级">{{ trace.bomLevel ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="父工单">{{ trace.parentOrderNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="并入建议数">{{ trace.suggestions?.length || 0 }}</el-descriptions-item>
        </el-descriptions>

        <div class="trace-title">来源建议</div>
        <el-table :data="trace.suggestions || []" border size="small" empty-text="无来源建议">
          <el-table-column label="建议号" prop="suggestionNo" width="180" />
          <el-table-column label="批次号" prop="mrpBatchNo" width="170" />
          <el-table-column label="BOM层级" prop="bomLevel" width="90" align="center" />
          <el-table-column label="建议数量" prop="suggestedQty" width="110" align="right" />
        </el-table>

        <el-row :gutter="16" v-if="(trace.ancestors && trace.ancestors.length) || (trace.children && trace.children.length)">
          <el-col :span="12" v-if="trace.ancestors && trace.ancestors.length">
            <div class="trace-title">父工单链（由近及远）</div>
            <el-table :data="trace.ancestors" border size="small">
              <el-table-column label="工单号" prop="moNo" width="170" />
              <el-table-column label="产品" prop="productName" min-width="120" show-overflow-tooltip />
              <el-table-column label="状态" width="110" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_mo_status" :value="scope.row.moStatus" />
                </template>
              </el-table-column>
            </el-table>
          </el-col>
          <el-col :span="12" v-if="trace.children && trace.children.length">
            <div class="trace-title">子工单</div>
            <el-table :data="trace.children" border size="small">
              <el-table-column label="工单号" prop="moNo" width="170" />
              <el-table-column label="产品" prop="productName" min-width="120" show-overflow-tooltip />
              <el-table-column label="计划数量" prop="planQty" width="100" align="right" />
              <el-table-column label="状态" width="110" align="center">
                <template #default="scope">
                  <dict-tag :options="erp_mo_status" :value="scope.row.moStatus" />
                </template>
              </el-table-column>
            </el-table>
          </el-col>
        </el-row>
      </template>

      <el-divider content-position="left">状态流转日志</el-divider>
      <el-table :data="stateLogs" border size="small" empty-text="暂无状态日志">
        <el-table-column label="事件" width="130" align="center">
          <template #default="scope">
            <el-tag size="small" :type="eventMap[scope.row.eventCode]?.type || 'info'">
              {{ eventMap[scope.row.eventCode]?.label || scope.row.eventCode }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="工单状态" width="210" align="center">
          <template #default="scope">{{ scope.row.fromMoStatus || '-' }} → {{ scope.row.toMoStatus || '-' }}</template>
        </el-table-column>
        <el-table-column label="齐套状态" width="210" align="center">
          <template #default="scope">{{ scope.row.fromKitStatus || '-' }} → {{ scope.row.toKitStatus || '-' }}</template>
        </el-table-column>
        <el-table-column label="MRP批次" prop="mrpBatchNo" width="160">
          <template #default="scope">{{ scope.row.mrpBatchNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="触发重算" width="90" align="center">
          <template #default="scope">
            <el-tag size="small" :type="scope.row.mrpRecalcTriggered === 1 ? 'success' : 'info'">
              {{ scope.row.mrpRecalcTriggered === 1 ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作人" prop="operator" width="110" />
        <el-table-column label="操作时间" prop="operateTime" width="160" />
      </el-table>
    </div>

    <!-- 报工内联表单 -->
    <el-dialog title="工序报工" v-model="reportVisible" width="560px" append-to-body>
      <el-form :model="reportForm" label-width="90px">
        <el-form-item label="工序序号">
          <el-input-number v-model="reportForm.operationSeq" :min="1" :step="10" controls-position="right" />
        </el-form-item>
        <el-form-item label="工序名称">
          <el-input v-model="reportForm.operationName" placeholder="选填，如 冲压 / 装配" maxlength="100" />
        </el-form-item>
        <el-form-item label="工位/产线">
          <site-selector v-model="reportForm.workstationSiteId" domain-code="PRODUCTION" usage-code="PRODUCTION" placeholder="请选择工位/产线" />
        </el-form-item>
        <el-form-item label="合格数量">
          <el-input-number v-model="reportForm.qualifiedQty" :min="0" :precision="4" :step="1" controls-position="right" style="width: 160px" />
        </el-form-item>
        <el-form-item label="报废数量">
          <el-input-number v-model="reportForm.scrapQty" :min="0" :precision="4" :step="1" controls-position="right" style="width: 160px" />
        </el-form-item>
        <el-form-item label="工时">
          <el-input-number v-model="reportForm.workHours" :min="0" :precision="2" :step="0.5" controls-position="right" style="width: 160px" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="reportForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reportVisible = false">取 消</el-button>
        <el-button type="primary" :loading="reportSubmitting" @click="submitReport">确 定</el-button>
      </template>
    </el-dialog>

    <MoPickDialog ref="pickDialogRef" @success="refresh" />
    <MoCompleteDialog ref="completeDialogRef" @success="refresh" />
  </el-drawer>
</template>

<style scoped>
.trace-title {
  margin: 10px 0 6px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}
</style>
