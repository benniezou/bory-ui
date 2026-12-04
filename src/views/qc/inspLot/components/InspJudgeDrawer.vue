<script setup lang="ts" name="InspJudgeDrawer">
/**
 * 检验判定抽屉
 *
 * - 明细来自 /qc/insp-lot/{id}：主档 + 库存桥接（含库位编码）+ 基线项目 × 实测结果
 * - 每个待检库存行必须满足「放行数量 + 冻结数量 = 待检数量」，冻结行由后端生成 NCR
 * - 提交后库存 IQC_PENDING → AVAILABLE/HOLD 与单据结案在同一事务完成
 */
import type {
  QcInspLot,
  QcInspResult,
  QcItemResultVO,
  QcJudgeDecision,
  QcLotDetailVO,
  QcResultItem,
} from '@/types/api/qc/inspLot'
import { completeJudge, getInspLotDetail } from '@/api/qc/inspLot'

interface ItemRow {
  itemId?: string
  itemCode?: string
  itemName?: string
  valueType?: string
  standardVal?: number
  upperLimit?: number
  lowerLimit?: number
  unit?: string
  inspectionMethod?: string
  isMandatory?: string
  measuredVal?: number
  measuredText?: string
  itemResult?: string
  defectDesc?: string
}

interface DecisionRow {
  linkId: string
  stockId?: string
  locationCode?: string
  qtySource: number
  passQty: number
  holdQty: number
  remark?: string
}

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { qc_defect_level, qc_insp_result } = useDict('qc_defect_level', 'qc_insp_result')

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const readonly = ref(false)
const inspId = ref('')
const detail = ref<QcLotDetailVO>({})
const itemRows = ref<ItemRow[]>([])
const decisions = ref<DecisionRow[]>([])

const judgeForm = reactive({
  inspResult: 'PASS',
  defectLevel: 'MAJOR',
  defectSummary: '',
})

/** 整批结论候选：NONE 仅作未判定占位，不出现在可选列表 */
const resultOptions = computed(() =>
  (qc_insp_result.value || []).filter((item: any) => item.value !== 'NONE'),
)

const totalPassQty = computed(() =>
  decisions.value.reduce((sum: number, row: DecisionRow) => sum + Number(row.passQty || 0), 0),
)
const totalHoldQty = computed(() =>
  decisions.value.reduce((sum: number, row: DecisionRow) => sum + Number(row.holdQty || 0), 0),
)

function lot(): QcInspLot {
  return detail.value.lot || {}
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toFixed(3)
}

function round6(value: number): number {
  return Number(value.toFixed(6))
}

function pickResult(vo: QcItemResultVO): QcInspResult {
  const results = vo.results || []
  const summary = results.find((row) => Number(row.sampleSeq) === 0)
  return summary || results[0] || {}
}

function toItemRow(vo: QcItemResultVO): ItemRow {
  const item = vo.item || {}
  const result = pickResult(vo)
  return {
    itemId: item.id,
    itemCode: item.itemCode,
    itemName: item.itemName,
    valueType: item.valueType,
    standardVal: item.standardVal,
    upperLimit: item.upperLimit,
    lowerLimit: item.lowerLimit,
    unit: item.unit,
    inspectionMethod: item.inspectionMethod,
    isMandatory: item.isMandatory,
    measuredVal: result.measuredVal,
    measuredText: result.measuredText,
    itemResult: result.itemResult,
    defectDesc: result.defectDesc,
  }
}

function toDecisionRow(vo: { link?: any; locationCode?: string }): DecisionRow {
  const link = vo.link || {}
  const qtySource = Number(link.qtySource || 0)
  return {
    linkId: String(link.id),
    stockId: link.stockId ? String(link.stockId) : undefined,
    locationCode: vo.locationCode,
    qtySource,
    passQty: readonly.value ? Number(link.qtyReleased || 0) : qtySource,
    // qtyHold 会在 NCR 处置后清零，只读历史应展示判定时的不良数量 qtyRejected
    holdQty: readonly.value ? Number(link.qtyRejected ?? link.qtyHold ?? 0) : 0,
    remark: '',
  }
}

function load(id: string) {
  loading.value = true
  getInspLotDetail(id)
    .then((res) => {
      detail.value = res.data || {}
      itemRows.value = (detail.value.items || []).map(toItemRow)
      decisions.value = (detail.value.stockLinks || []).map(toDecisionRow)
      const result = lot().inspResult
      judgeForm.inspResult = result && result !== 'NONE' ? result : 'PASS'
      judgeForm.defectLevel = 'MAJOR'
      judgeForm.defectSummary = ''
    })
    .finally(() => {
      loading.value = false
    })
}

function open(id?: string, asReadonly?: boolean) {
  if (!id) return
  inspId.value = id
  readonly.value = !!asReadonly
  visible.value = true
  detail.value = {}
  itemRows.value = []
  decisions.value = []
  load(id)
}

function autoEvaluateItem(row: ItemRow) {
  if (row.valueType !== 'NUMERIC' || row.measuredVal === null || row.measuredVal === undefined) return
  const measured = Number(row.measuredVal)
  const lower = row.lowerLimit === null || row.lowerLimit === undefined ? null : Number(row.lowerLimit)
  const upper = row.upperLimit === null || row.upperLimit === undefined ? null : Number(row.upperLimit)
  if (lower === null && upper === null) return
  row.itemResult = (lower === null || measured >= lower) && (upper === null || measured <= upper) ? 'PASS' : 'FAIL'
}

function fillAllPass() {
  itemRows.value.forEach((row: ItemRow) => {
    row.itemResult = 'PASS'
  })
}

function onPassQtyChange(row: DecisionRow) {
  const diff = round6(row.qtySource - Number(row.passQty || 0))
  row.holdQty = diff >= 0 ? diff : 0
  syncOverallResult()
}

function onHoldQtyChange(row: DecisionRow) {
  const diff = round6(row.qtySource - Number(row.holdQty || 0))
  row.passQty = diff >= 0 ? diff : 0
  syncOverallResult()
}

/** 整批结论随数量分配联动：无冻结即合格，无放行即不合格，其余部分合格 */
function syncOverallResult() {
  if (totalHoldQty.value === 0) {
    judgeForm.inspResult = 'PASS'
  } else if (totalPassQty.value === 0) {
    judgeForm.inspResult = 'REJECT'
  } else {
    judgeForm.inspResult = 'PARTIAL_PASS'
  }
}

function collectItems(): QcResultItem[] {
  const rows: QcResultItem[] = []
  for (const row of itemRows.value) {
    const hasInput =
      (row.itemResult !== null && row.itemResult !== undefined && row.itemResult !== '') ||
      (row.measuredVal !== null && row.measuredVal !== undefined) ||
      (row.measuredText !== null && row.measuredText !== undefined && row.measuredText !== '') ||
      (row.defectDesc !== null && row.defectDesc !== undefined && row.defectDesc !== '')
    if (!hasInput) continue
    rows.push({
      itemId: row.itemId,
      itemCode: row.itemCode,
      itemName: row.itemName,
      sampleSeq: 0,
      valueType: row.valueType,
      measuredVal: row.measuredVal,
      measuredText: row.measuredText,
      itemResult: row.itemResult,
      defectDesc: row.defectDesc,
    })
  }
  return rows
}

function submitJudge() {
  for (const row of decisions.value) {
    const sum = round6(Number(row.passQty || 0) + Number(row.holdQty || 0))
    if (sum !== round6(row.qtySource)) {
      proxy.$modal.msgError(`库位 [${row.locationCode || row.stockId}] 的放行与冻结数量之和必须等于待检数量 ${row.qtySource}`)
      return
    }
  }
  if (totalHoldQty.value > 0 && !judgeForm.defectSummary.trim()) {
    proxy.$modal.msgWarning('存在不合格冻结数量，请填写不合格现象描述')
    return
  }

  const payload = {
    inspId: inspId.value,
    inspResult: judgeForm.inspResult,
    defectLevel: totalHoldQty.value > 0 ? judgeForm.defectLevel : undefined,
    defectSummary: totalHoldQty.value > 0 ? judgeForm.defectSummary : undefined,
    decisions: (decisions.value as DecisionRow[]).map((row): QcJudgeDecision => ({
      linkId: row.linkId,
      passQty: Number(row.passQty || 0),
      holdQty: Number(row.holdQty || 0),
      remark: row.remark,
    })),
    items: collectItems(),
  }

  submitting.value = true
  completeJudge(payload)
    .then(() => {
      proxy.$modal.msgSuccess('判定已保存，库存状态已同步转换')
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
  <el-drawer
    :title="readonly ? `检验批详情 - ${lot().inspNo || ''}` : `检验判定 - ${lot().inspNo || ''}`"
    v-model="visible"
    size="74%"
    append-to-body
    destroy-on-close
  >
    <div v-loading="loading">
      <el-descriptions :column="3" border size="small" class="mb16">
        <el-descriptions-item label="检验单号">{{ lot().inspNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="来源单据">
          {{ lot().sourceNo || '-' }}（行 {{ lot().sourceLineNo || '-' }}）
        </el-descriptions-item>
        <el-descriptions-item label="供应商">{{ lot().supplierName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料编码">{{ lot().materialCode || '-' }}</el-descriptions-item>
        <el-descriptions-item label="物料名称">{{ lot().materialName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="仓库 / 批次">
          {{ lot().whCode || '-' }} / {{ lot().batchNo || '无批次' }}
        </el-descriptions-item>
        <el-descriptions-item label="报检总数量">
          <b>{{ fmt(lot().totalQty) }}</b> {{ lot().unit }}
        </el-descriptions-item>
        <el-descriptions-item label="期望放行">{{ lot().expectedReleaseAt || '未设定' }}</el-descriptions-item>
        <el-descriptions-item label="检验状态">
          <el-tag :type="lot().inspStatus === 'COMPLETED' ? 'success' : lot().inspStatus === 'CANCELLED' ? 'info' : 'warning'">
            {{ lot().inspStatus }}
          </el-tag>
        </el-descriptions-item>
      </el-descriptions>

      <div class="section-header">
        <span>一、检验项目实测录入</span>
        <el-button v-if="!readonly" size="small" type="success" plain @click="fillAllPass">一键全项合格</el-button>
      </div>
      <el-table :data="itemRows" border size="small" class="mb20">
        <el-table-column label="项目编码" prop="itemCode" width="120" show-overflow-tooltip />
        <el-table-column label="检验项目" prop="itemName" min-width="150" show-overflow-tooltip />
        <el-table-column label="标准 / 公差范围" width="185">
          <template #default="scope">
            <span v-if="scope.row.valueType === 'NUMERIC'">
              {{ scope.row.standardVal }}（{{ scope.row.lowerLimit }} ~ {{ scope.row.upperLimit }} {{ scope.row.unit }}）
            </span>
            <span v-else>{{ scope.row.inspectionMethod || '目视/功能判定' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="实测值 / 记录" width="185">
          <template #default="scope">
            <el-input-number
              v-if="scope.row.valueType === 'NUMERIC'"
              v-model="scope.row.measuredVal"
              :disabled="readonly"
              :precision="3"
              :controls="false"
              size="small"
              style="width: 100%"
              @change="autoEvaluateItem(scope.row)"
            />
            <el-input v-else v-model="scope.row.measuredText" :disabled="readonly" size="small" placeholder="输入检测情况" />
          </template>
        </el-table-column>
        <el-table-column label="单项判定" width="130" align="center">
          <template #default="scope">
            <el-radio-group v-model="scope.row.itemResult" :disabled="readonly" size="small">
              <el-radio-button value="PASS">合格</el-radio-button>
              <el-radio-button value="FAIL">不合格</el-radio-button>
            </el-radio-group>
          </template>
        </el-table-column>
        <el-table-column label="不良现象描述" min-width="160">
          <template #default="scope">
            <el-input v-model="scope.row.defectDesc" :disabled="readonly" size="small" placeholder="不合格时填写原因" />
          </template>
        </el-table-column>
      </el-table>

      <div class="section-header">
        <span>二、库存状态转换（IQC_PENDING → AVAILABLE / HOLD）</span>
        <span class="tip-text">提交后同事务完成库存转换，冻结数量自动生成 NCR</span>
      </div>
      <el-table :data="decisions" border size="small" class="mb16">
        <el-table-column label="库存余额ID" prop="stockId" width="180" show-overflow-tooltip />
        <el-table-column label="所在库位" width="120">
          <template #default="scope">{{ scope.row.locationCode || '-' }}</template>
        </el-table-column>
        <el-table-column label="待检数量" width="140" align="right">
          <template #default="scope">
            <b>{{ fmt(scope.row.qtySource) }}</b> {{ lot().unit }}
          </template>
        </el-table-column>
        <el-table-column label="合格放行（转 AVAILABLE）" width="200">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.passQty"
              :disabled="readonly"
              :min="0"
              :max="Number(scope.row.qtySource)"
              :precision="3"
              :controls="false"
              size="small"
              style="width: 100%"
              @change="onPassQtyChange(scope.row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="不合格冻结（转 HOLD + NCR）" width="210">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.holdQty"
              :disabled="readonly"
              :min="0"
              :max="Number(scope.row.qtySource)"
              :precision="3"
              :controls="false"
              size="small"
              style="width: 100%"
              @change="onHoldQtyChange(scope.row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="处置备注" min-width="150">
          <template #default="scope">
            <el-input v-model="scope.row.remark" :disabled="readonly" size="small" placeholder="可选备注" />
          </template>
        </el-table-column>
      </el-table>

      <el-form :model="judgeForm" label-width="120px" size="small" class="judge-box">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="整批判定结论" required>
              <el-select v-model="judgeForm.inspResult" :disabled="readonly" style="width: 100%">
                <el-option v-for="item in resultOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8" v-if="totalHoldQty > 0">
            <el-form-item label="NCR 缺陷等级" required>
              <el-select v-model="judgeForm.defectLevel" :disabled="readonly" style="width: 100%">
                <el-option v-for="item in qc_defect_level" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数量校验汇总">
              <el-tag type="success">放行: {{ fmt(totalPassQty) }}</el-tag>
              <el-tag type="danger" class="ml8">冻结(NCR): {{ fmt(totalHoldQty) }}</el-tag>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item v-if="totalHoldQty > 0" label="不合格现象" required>
          <el-input
            v-model="judgeForm.defectSummary"
            :disabled="readonly"
            type="textarea"
            :rows="2"
            placeholder="存在冻结数量，系统将自动创建 NCR，请填写不合格现象描述"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer v-if="!readonly">
      <div style="flex: auto">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitJudge">确认判定并转换库存</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.mb16 {
  margin-bottom: 16px;
}
.mb20 {
  margin-bottom: 20px;
}
.ml8 {
  margin-left: 8px;
}
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 10px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
.tip-text {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}
.judge-box {
  background: #f8fafc;
  padding: 14px 16px 4px;
  border-radius: 6px;
  border: 1px solid #ebeef5;
}
</style>
