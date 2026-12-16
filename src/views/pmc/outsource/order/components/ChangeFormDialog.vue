<script setup lang="ts" name="ChangeFormDialog">
/**
 * 订单变更对话框（仅已审核 / 执行中订单可发起）
 *
 * - 变更行必须携带完整 planQty / unitPrice（只改交期也要带原值），交期不得早于今天
 * - 计划数量不得低于已收货量；用料按行调整 perQty / lossRate，需求由服务端重算
 * - 变更单提交后为草稿，需审批通过才回写订单；审批/驳回后通知列表刷新
 */
import type {
  OsOrderDetailVO,
  OsOrderDetail,
  OsOrderMaterial,
  OsOrderChange,
  OsOrderChangeForm,
  OsChangeLine,
} from '@/types/api/pmc/outsource/order/order'
import { addChange, approveChange, getOrder, listChanges, rejectChange } from '@/api/pmc/outsource/order/order'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_change_type, erp_os_change_status } = useDict('erp_os_change_type', 'erp_os_change_status')

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const changeList = ref<OsOrderChange[]>([])
const details = ref<OsOrderDetail[]>([])
const detailMap = computed(() => {
  const map = new Map<string, OsOrderDetail>()
  details.value.forEach((row: OsOrderDetail) => {
    if (row.id) map.set(row.id, row)
  })
  return map
})

const form = reactive<OsOrderChangeForm>({
  orderId: '',
  changeType: 'QTY',
  changeReason: undefined,
  lines: [],
})

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function open(id?: string) {
  if (!id) return
  form.orderId = id
  form.changeType = 'QTY'
  form.changeReason = undefined
  form.lines = []
  details.value = []
  changeList.value = []
  visible.value = true
  load(id)
}

function load(id: string) {
  loading.value = true
  getOrder(id)
    .then((res) => {
      const vo: OsOrderDetailVO = res.data || {}
      details.value = vo.details || []
      form.lines = (vo.details || []).map((detail: OsOrderDetail) => ({
        orderDetailId: detail.id!,
        planQty: Number(detail.planQty || 0),
        unitPrice: Number(detail.unitPrice || 0),
        expectedDate: detail.expectedDate,
        materials: (vo.materials || [])
          .filter((row: OsOrderMaterial) => row.orderDetailId === detail.id)
          .map((row: OsOrderMaterial) => ({
            id: row.id,
            materialId: row.materialId,
            materialCode: row.materialCode,
            materialName: row.materialName,
            specModel: row.specModel,
            unitName: row.unitName,
            perQty: Number(row.perQty || 0),
            lossRate: Number(row.lossRate || 0),
          })),
      }))
      loadChanges()
    })
    .finally(() => {
      loading.value = false
    })
}

function loadChanges() {
  if (!form.orderId) return
  listChanges({ pageNum: 1, pageSize: 100, orderId: form.orderId }).then(
    (res) => (changeList.value = res.rows || []),
  )
}

/** 需求预览：计划量 × 单件用量 × (1+损耗率) */
function materialPlanQty(line: OsChangeLine, material: OsOrderMaterial): number {
  return Number(
    (
      (Number(line.planQty) || 0) * (Number(material.perQty) || 0) * (1 + (Number(material.lossRate) || 0))
    ).toFixed(6),
  )
}

function validate(): string | null {
  if (!form.changeType) return '请选择变更类型'
  if (!form.lines.length) return '订单没有可变更的明细行'
  for (const line of form.lines) {
    const detail = detailMap.value.get(line.orderDetailId)
    const lineNo = detail?.lineNo ?? '-'
    if (!(Number(line.planQty) > 0)) return `第 ${lineNo} 行变更后计划数量必须大于 0`
    if (Number(line.planQty) < Number(detail?.receivedQty || 0)) {
      return `第 ${lineNo} 行变更后计划数量不能低于已收货量 ${detail?.receivedQty || 0}`
    }
    if (line.unitPrice === null || line.unitPrice === undefined || !Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0) {
      return `第 ${lineNo} 行变更后单价不能为空且不能为负`
    }
    if (line.expectedDate && line.expectedDate < today()) return `第 ${lineNo} 行变更后交期不能早于今天`
    for (const material of line.materials || []) {
      if (Number(material.perQty) < 0) return `第 ${lineNo} 行用料单件用量不能为负`
      if (Number(material.lossRate) < 0) return `第 ${lineNo} 行用料损耗率不能为负`
    }
  }
  return null
}

function toPayload(): OsOrderChangeForm {
  return {
    orderId: form.orderId,
    changeType: form.changeType,
    changeReason: form.changeReason,
    lines: form.lines.map((line: OsChangeLine) => ({
      orderDetailId: line.orderDetailId,
      planQty: Number(line.planQty),
      unitPrice: Number(line.unitPrice),
      expectedDate: line.expectedDate,
      materials: (line.materials || []).map((material: OsOrderMaterial) => ({
        id: material.id,
        materialId: material.materialId,
        perQty: Number(material.perQty),
        lossRate: Number(material.lossRate),
      })),
    })),
  }
}

function handleSubmit() {
  const error = validate()
  if (error) {
    proxy.$modal.msgWarning(error)
    return
  }
  submitting.value = true
  addChange(toPayload())
    .then(() => {
      proxy.$modal.msgSuccess('变更单已提交，审批通过后生效')
      form.changeReason = undefined
      loadChanges()
    })
    .finally(() => {
      submitting.value = false
    })
}

function handleApprove(row: OsOrderChange) {
  proxy.$modal
    .confirm(`是否审批通过变更单「${row.changeNo}」？通过后将立即回写订单明细与金额。`)
    .then(() => approveChange(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('变更已生效')
      // 审批后订单明细/金额已回写，必须重载快照，否则下一次提交会带旧 planQty 回退数量
      load(form.orderId)
      emit('success')
    })
    .catch(() => {})
}

function handleReject(row: OsOrderChange) {
  proxy.$modal
    .confirm(`是否驳回变更单「${row.changeNo}」？`)
    .then(() => rejectChange(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已驳回')
      loadChanges()
    })
    .catch(() => {})
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="订单变更" width="980px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <el-form :model="form" label-width="90px" :inline="true">
        <el-form-item label="变更类型" required>
          <el-select v-model="form.changeType" style="width: 160px">
            <el-option v-for="item in erp_os_change_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="form.changeReason" placeholder="变更原因（可选）" style="width: 420px" maxlength="200" />
        </el-form-item>
      </el-form>

      <el-table :data="form.lines" size="small" border max-height="330">
        <el-table-column type="expand">
          <template #default="scope">
            <div class="expand-wrap">
              <div class="expand-title">用料调整（仅修改单件用量 / 损耗率，需求数量自动重算）</div>
              <el-table :data="scope.row.materials || []" size="small" border>
                <el-table-column label="物料" min-width="190" show-overflow-tooltip>
                  <template #default="inner">
                    <div>{{ inner.row.materialCode }}</div>
                    <small class="text-muted">{{ inner.row.materialName }}</small>
                  </template>
                </el-table-column>
                <el-table-column label="规格" prop="specModel" min-width="120" show-overflow-tooltip />
                <el-table-column label="单件用量" width="150">
                  <template #default="inner">
                    <el-input-number v-model="inner.row.perQty" :min="0" :precision="6" :step="0.1" size="small" controls-position="right" style="width: 130px" />
                  </template>
                </el-table-column>
                <el-table-column label="损耗率" width="140">
                  <template #default="inner">
                    <el-input-number v-model="inner.row.lossRate" :min="0" :precision="6" :step="0.01" size="small" controls-position="right" style="width: 120px" />
                  </template>
                </el-table-column>
                <el-table-column label="需求（预览）" width="120" align="right">
                  <template #default="inner">{{ materialPlanQty(scope.row, inner.row) }}</template>
                </el-table-column>
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="行号" width="60" align="center">
          <template #default="scope">{{ detailMap.get(scope.row.orderDetailId)?.lineNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="委外物料" min-width="190" show-overflow-tooltip>
          <template #default="scope">
            <div>{{ detailMap.get(scope.row.orderDetailId)?.materialCode }}</div>
            <small class="text-muted">{{ detailMap.get(scope.row.orderDetailId)?.materialName }}</small>
          </template>
        </el-table-column>
        <el-table-column label="已收货" width="90" align="right">
          <template #default="scope">{{ detailMap.get(scope.row.orderDetailId)?.receivedQty ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="计划数量" width="180">
          <template #default="scope">
            <el-input-number v-model="scope.row.planQty" :min="0" :precision="3" size="small" controls-position="right" style="width: 150px" />
            <div class="text-muted">原 {{ detailMap.get(scope.row.orderDetailId)?.planQty ?? 0 }}</div>
          </template>
        </el-table-column>
        <el-table-column label="单价" width="170">
          <template #default="scope">
            <el-input-number v-model="scope.row.unitPrice" :min="0" :precision="4" size="small" controls-position="right" style="width: 140px" />
            <div class="text-muted">原 {{ detailMap.get(scope.row.orderDetailId)?.unitPrice ?? 0 }}</div>
          </template>
        </el-table-column>
        <el-table-column label="期望交期" width="170">
          <template #default="scope">
            <el-date-picker v-model="scope.row.expectedDate" type="date" value-format="YYYY-MM-DD" size="small" style="width: 150px" />
            <div class="text-muted">原 {{ detailMap.get(scope.row.orderDetailId)?.expectedDate || '-' }}</div>
          </template>
        </el-table-column>
      </el-table>
      <div class="hint">仅调整需变更的字段，其余保持原值；所有行均会按变更后快照校验并重算金额。</div>

      <div class="history-title">变更记录</div>
      <el-table :data="changeList" size="small" border max-height="220">
        <el-table-column label="变更单号" prop="changeNo" width="200" show-overflow-tooltip />
        <el-table-column label="类型" width="90" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_change_type" :value="scope.row.changeType" />
          </template>
        </el-table-column>
        <el-table-column label="原因" prop="changeReason" min-width="160" show-overflow-tooltip />
        <el-table-column label="状态" width="100" align="center">
          <template #default="scope">
            <dict-tag :options="erp_os_change_status" :value="scope.row.auditStatus" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" align="center">
          <template #default="scope">
            <template v-if="scope.row.auditStatus === 'DRAFT'">
              <el-button link type="success" icon="Check" @click="handleApprove(scope.row)">审批</el-button>
              <el-button link type="danger" icon="Close" @click="handleReject(scope.row)">驳回</el-button>
            </template>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="visible = false">取 消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">提交变更单</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.expand-wrap {
  padding: 8px 16px;
}
.expand-title {
  font-size: 12px;
  color: #909399;
  margin-bottom: 6px;
}
.hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
.history-title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
</style>
