<script setup lang="ts" name="QmsNcr">
/**
 * 不合格品单（NCR）
 *
 * - 检验 FAIL 自动建单（同事务冻结）；手工登记支持直接指定冻结范围与数量
 * - 处置决定 申报 → 审批 → 执行（执行单记录返工/退货/报废数量）→ 数量闭合后关闭
 * - 关闭前置：处置完成数量等于不良数量，且无活动冻结
 */
import type {
  QmsActionCompleteDTO,
  QmsDisposition,
  QmsDispositionAction,
  QmsDispositionApproveDTO,
  QmsDispositionCreateDTO,
  QmsHoldReleaseDTO,
  QmsNcrCreateDTO,
  QmsNcrDetail,
  QmsNcrQueryParams,
  QmsNonconformance
} from '@/types/api/qms'
import {
  addDisposition,
  addDispositionAction,
  addNcr,
  approveDisposition,
  cancelNcr,
  closeNcr,
  completeAction,
  getNcr,
  listNcr
} from '@/api/qms/ncr'
import { cancelHold, releaseHold } from '@/api/qms/hold'

const route = useRoute()
const { proxy } = getCurrentInstance()
const {
  qms_ncr_status,
  qms_ncr_source,
  qms_defect_level,
  qms_disposition_type,
  qms_disposition_status,
  qms_ncr_action_status,
  qms_hold_status,
  qms_hold_scope,
  qms_inventory_ref_type
} = useDict(
  'qms_ncr_status',
  'qms_ncr_source',
  'qms_defect_level',
  'qms_disposition_type',
  'qms_disposition_status',
  'qms_ncr_action_status',
  'qms_hold_status',
  'qms_hold_scope',
  'qms_inventory_ref_type'
)

const list = ref<QmsNonconformance[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  ncrNo: undefined,
  ncrStatus: undefined,
  materialCodeSnapshot: undefined,
  batchNo: undefined,
  sourceType: undefined,
  defectLevel: undefined
} as QmsNcrQueryParams)

function getList() {
  loading.value = true
  listNcr(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ---------- 手工登记 ---------- */
const createVisible = ref(false)
const createRef = ref()
const createForm = reactive<QmsNcrCreateDTO>({
  sourceType: 'MANUAL',
  affectedQty: 1,
  defectQty: 1,
  defectLevel: 'MINOR',
  defectDescription: '',
  holdRequired: true,
  holdScope: 'LOT',
  inventoryRefType: 'OTHER'
})
const createRules = {
  sourceType: [{ required: true, message: '请选择来源', trigger: 'change' }],
  affectedQty: [{ required: true, message: '请输入影响数量', trigger: 'blur' }],
  defectQty: [{ required: true, message: '请输入不良数量', trigger: 'blur' }],
  defectLevel: [{ required: true, message: '请选择不良等级', trigger: 'change' }],
  defectDescription: [{ required: true, message: '请填写不良描述', trigger: 'blur' }]
}

function openCreate() {
  Object.assign(createForm, {
    sourceType: 'MANUAL',
    materialId: undefined,
    materialCodeSnapshot: undefined,
    materialNameSnapshot: undefined,
    batchNo: undefined,
    affectedQty: 1,
    defectQty: 1,
    defectLevel: 'MINOR',
    defectDescription: '',
    holdRequired: true,
    holdScope: 'LOT',
    inventoryRefType: 'OTHER',
    inventoryRefId: undefined,
    holdQty: undefined
  })
  createVisible.value = true
}

function submitCreate() {
  createRef.value.validate((valid: boolean) => {
    if (!valid) return
    addNcr(createForm).then(() => {
      proxy.$modal.msgSuccess('不合格单已登记')
      createVisible.value = false
      getList()
    })
  })
}

/* ==================== 详情 ==================== */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<QmsNcrDetail>()

function openDetail(row: QmsNonconformance) {
  detailVisible.value = true
  detailLoading.value = true
  getNcr(row.id!)
    .then((res) => {
      detail.value = res.data
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function reloadDetail() {
  if (!detail.value) return
  return getNcr(detail.value.ncr.id!).then((res) => {
    detail.value = res.data
    getList()
  })
}

const ncrEditable = computed(() => {
  const s = detail.value?.ncr.ncrStatus
  return s !== 'CLOSED' && s !== 'CANCELLED'
})

function actionsOf(dispositionId?: string): QmsDispositionAction[] {
  return (detail.value?.actions || []).filter((a: QmsDispositionAction) => a.dispositionId === dispositionId)
}

function fmt(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return Number(value).toString()
}

/* ---------- 处置申报 ---------- */
const dispVisible = ref(false)
const dispForm = reactive<QmsDispositionCreateDTO>({ dispositionType: 'REWORK', dispositionQty: 1, decisionReason: '' })

function openDisposition() {
  dispForm.dispositionType = 'REWORK'
  dispForm.dispositionQty = detail.value?.ncr.defectQty || 1
  dispForm.decisionReason = ''
  dispVisible.value = true
}

function submitDisposition() {
  addDisposition(detail.value!.ncr.id!, { ...dispForm }).then(() => {
    proxy.$modal.msgSuccess('处置决定已提交')
    dispVisible.value = false
    reloadDetail()
  })
}

/* ---------- 处置审批 ---------- */
const approveVisible = ref(false)
const approveForm = reactive<QmsDispositionApproveDTO>({ dispositionId: '', approved: true, remark: '' })
const approveTarget = ref<QmsDisposition>()

function openApprove(row: QmsDisposition, approved: boolean) {
  approveTarget.value = row
  approveForm.dispositionId = row.id!
  approveForm.approved = approved
  approveForm.remark = ''
  approveVisible.value = true
}

function submitApprove() {
  approveDisposition({ ...approveForm }).then(() => {
    proxy.$modal.msgSuccess(approveForm.approved ? '已批准' : '已驳回')
    approveVisible.value = false
    reloadDetail()
  })
}

/* ---------- 创建执行 ---------- */
function createAction(row: QmsDisposition) {
  addDispositionAction(row.id!).then(() => {
    proxy.$modal.msgSuccess('处置执行单已创建')
    reloadDetail()
  })
}

/* ---------- 完成执行 ---------- */
const actionVisible = ref(false)
const actionRef = ref()
const actionForm = reactive<QmsActionCompleteDTO>({
  actionId: '',
  handledQty: 0,
  goodQty: 0,
  badQty: 0,
  actionResult: '',
  needVerify: false
})
const actionTarget = ref<QmsDispositionAction>()

function openActionComplete(row: QmsDispositionAction) {
  actionTarget.value = row
  actionForm.actionId = row.id!
  actionForm.handledQty = Number(row.handledQty || 0)
  actionForm.goodQty = 0
  actionForm.badQty = 0
  actionForm.actionResult = ''
  actionForm.needVerify = false
  actionVisible.value = true
}

function submitActionComplete() {
  completeAction({ ...actionForm }).then(() => {
    proxy.$modal.msgSuccess('执行已登记')
    actionVisible.value = false
    reloadDetail()
  })
}

/* ---------- 关闭 / 取消 ---------- */
function handleClose() {
  proxy.$modal
    .confirm('关闭前需确认：处置完成数量已等于不良数量，且无活动冻结。是否关闭？')
    .then(() => closeNcr(detail.value!.ncr.id!))
    .then(() => {
      proxy.$modal.msgSuccess('不合格单已关闭')
      reloadDetail()
    })
    .catch(() => {})
}

function handleCancel() {
  proxy.$prompt('请输入取消原因', '取消不合格单', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelNcr(detail.value!.ncr.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('已取消')
      reloadDetail()
    })
    .catch(() => {})
}

/* ---------- 冻结释放 ---------- */
const releaseVisible = ref(false)
const releaseForm = reactive<QmsHoldReleaseDTO>({ releaseQty: 0, reason: '' })

function openRelease(hold: any) {
  releaseForm.releaseQty = Number(hold.holdQty || 0) - Number(hold.releasedQty || 0)
  releaseForm.reason = ''
  releaseVisible.value = true
  releaseTargetId.value = hold.id
}

const releaseTargetId = ref('')

function submitRelease() {
  releaseHold(releaseTargetId.value, { ...releaseForm }).then(() => {
    proxy.$modal.msgSuccess('已释放')
    releaseVisible.value = false
    reloadDetail()
  })
}

function cancelHoldRow(hold: any) {
  proxy.$prompt('请输入取消原因', '取消冻结', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelHold(hold.id, value))
    .then(() => {
      proxy.$modal.msgSuccess('冻结已取消')
      reloadDetail()
    })
    .catch(() => {})
}

getList()
if (route.query.ncrId) {
  openDetail({ id: String(route.query.ncrId) })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch" class="qm-search">
      <el-form-item label="单号" prop="ncrNo">
        <el-input v-model="query.ncrNo" placeholder="不合格单号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="ncrStatus">
        <el-select v-model="query.ncrStatus" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_ncr_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="物料" prop="materialCodeSnapshot">
        <el-input v-model="query.materialCodeSnapshot" placeholder="物料编码" clearable style="width: 140px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="批次" prop="batchNo">
        <el-input v-model="query.batchNo" placeholder="批次号" clearable style="width: 140px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="来源" prop="sourceType">
        <el-select v-model="query.sourceType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_ncr_source" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="等级" prop="defectLevel">
        <el-select v-model="query.defectLevel" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="d in qms_defect_level" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:ncr:add']" @click="openCreate">手工登记</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="ncrNo" label="单号" min-width="155" show-overflow-tooltip />
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_ncr_status" :value="row.ncrStatus" />
        </template>
      </el-table-column>
      <el-table-column label="来源" width="100">
        <template #default="{ row }">
          <dict-tag :options="qms_ncr_source" :value="row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column label="等级" width="80" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_defect_level" :value="row.defectLevel" />
        </template>
      </el-table-column>
      <el-table-column label="物料" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">
          <div>{{ row.materialCodeSnapshot || '-' }}</div>
          <div class="qm-sub">{{ row.materialNameSnapshot }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="batchNo" label="批次" min-width="110" show-overflow-tooltip />
      <el-table-column prop="affectedQty" label="影响数" width="90" align="right" />
      <el-table-column prop="defectQty" label="不良数" width="90" align="right" />
      <el-table-column prop="reportedAt" label="报告时间" width="155" />
      <el-table-column label="操作" width="90" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="openDetail(row)">处理</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 手工登记 -->
    <el-dialog v-model="createVisible" title="手工登记不合格单" width="720px" append-to-body>
      <el-form ref="createRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="来源" prop="sourceType">
              <el-select v-model="createForm.sourceType" style="width: 100%">
                <el-option v-for="d in qms_ncr_source" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="不良等级" prop="defectLevel">
              <el-select v-model="createForm.defectLevel" style="width: 100%">
                <el-option v-for="d in qms_defect_level" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="批次号">
              <el-input v-model="createForm.batchNo" placeholder="批次号" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="物料编码">
              <el-input v-model="createForm.materialCodeSnapshot" placeholder="物料编码" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="物料名称">
              <el-input v-model="createForm.materialNameSnapshot" placeholder="物料名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="影响数量" prop="affectedQty">
              <el-input-number v-model="createForm.affectedQty" :min="0.001" :precision="3" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="不良数量" prop="defectQty">
              <el-input-number v-model="createForm.defectQty" :min="0.001" :precision="3" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="不良描述" prop="defectDescription">
              <el-input v-model="createForm.defectDescription" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="冻结">
              <el-switch v-model="createForm.holdRequired" active-text="自动冻结" />
            </el-form-item>
          </el-col>
          <template v-if="createForm.holdRequired">
            <el-col :span="8">
              <el-form-item label="冻结范围">
                <el-select v-model="createForm.holdScope" style="width: 100%">
                  <el-option v-for="d in qms_hold_scope" :key="d.value" :label="d.label" :value="d.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="库存对象">
                <el-select v-model="createForm.inventoryRefType" style="width: 100%">
                  <el-option v-for="d in qms_inventory_ref_type" :key="d.value" :label="d.label" :value="d.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="冻结数量">
                <el-input-number v-model="createForm.holdQty" :min="0.001" :precision="3" style="width: 100%" placeholder="默认不良数量" />
              </el-form-item>
            </el-col>
          </template>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitCreate">登 记</el-button>
      </template>
    </el-dialog>

    <!-- 详情处理 -->
    <el-drawer v-model="detailVisible" :title="detail ? `不合格品处理 · ${detail.ncr.ncrNo}` : '不合格品处理'" size="72%" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="4" border size="small">
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_ncr_status" :value="detail.ncr.ncrStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="来源">
              <dict-tag :options="qms_ncr_source" :value="detail.ncr.sourceType" />
            </el-descriptions-item>
            <el-descriptions-item label="等级">
              <dict-tag :options="qms_defect_level" :value="detail.ncr.defectLevel" />
            </el-descriptions-item>
            <el-descriptions-item label="报告时间">{{ detail.ncr.reportedAt }}</el-descriptions-item>
            <el-descriptions-item label="物料">{{ detail.ncr.materialCodeSnapshot }} {{ detail.ncr.materialNameSnapshot }}</el-descriptions-item>
            <el-descriptions-item label="批次">{{ detail.ncr.batchNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="影响数量">{{ fmt(detail.ncr.affectedQty) }}</el-descriptions-item>
            <el-descriptions-item label="不良数量">{{ fmt(detail.ncr.defectQty) }}</el-descriptions-item>
            <el-descriptions-item label="不良描述" :span="4">{{ detail.ncr.defectDescription }}</el-descriptions-item>
          </el-descriptions>

          <div class="qm-section-head">
            <span class="qm-section-title">处置决定（{{ detail.dispositions.length }}）</span>
            <el-button v-if="ncrEditable" type="primary" plain size="small" icon="Plus" v-hasPermi="['qms:ncr:edit']" @click="openDisposition">
              申报处置
            </el-button>
          </div>
          <el-table :data="detail.dispositions" border size="small">
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="qm-expand">
                  <div class="qm-expand-head">
                    <span>处置执行（{{ actionsOf(row.id).length }}）</span>
                    <el-button
                      v-if="row.decisionStatus === 'APPROVED'"
                      size="small"
                      type="primary"
                      plain
                      icon="Plus"
                      v-hasPermi="['qms:action:add']"
                      @click="createAction(row)"
                    >创建执行</el-button>
                  </div>
                  <el-table :data="actionsOf(row.id)" border size="small">
                    <el-table-column prop="actionNo" label="执行单号" min-width="150" />
                    <el-table-column label="状态" width="100">
                      <template #default="{ row: a }">
                        <dict-tag :options="qms_ncr_action_status" :value="a.actionStatus" />
                      </template>
                    </el-table-column>
                    <el-table-column prop="handledQty" label="处理数" width="90" align="right" />
                    <el-table-column prop="goodQty" label="良品" width="90" align="right" />
                    <el-table-column prop="badQty" label="不良" width="90" align="right" />
                    <el-table-column prop="actionResult" label="结果" min-width="140" show-overflow-tooltip />
                    <el-table-column label="操作" width="110" align="center">
                      <template #default="{ row: a }">
                        <el-button
                          v-if="a.actionStatus !== 'COMPLETED' && a.actionStatus !== 'CANCELLED'"
                          link
                          type="primary"
                          v-hasPermi="['qms:action:complete']"
                          @click="openActionComplete(a)"
                        >登记完成</el-button>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="方式" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_disposition_type" :value="row.dispositionType" />
              </template>
            </el-table-column>
            <el-table-column prop="dispositionQty" label="数量" width="90" align="right" />
            <el-table-column label="状态" width="110" align="center">
              <template #default="{ row }">
                <dict-tag :options="qms_disposition_status" :value="row.decisionStatus" />
              </template>
            </el-table-column>
            <el-table-column prop="decisionReason" label="理由" min-width="160" show-overflow-tooltip />
            <el-table-column prop="approvedAt" label="审批时间" width="155" />
            <el-table-column label="操作" width="150" align="center">
              <template #default="{ row }">
                <template v-if="row.decisionStatus === 'PENDING'">
                  <el-button link type="success" v-hasPermi="['qms:disposition:approve']" @click="openApprove(row, true)">批准</el-button>
                  <el-button link type="danger" v-hasPermi="['qms:disposition:approve']" @click="openApprove(row, false)">驳回</el-button>
                </template>
              </template>
            </el-table-column>
          </el-table>

          <div class="qm-section-title">质量冻结（{{ detail.holds.length }}）</div>
          <el-table :data="detail.holds" border size="small">
            <el-table-column prop="holdNo" label="冻结单号" min-width="150" />
            <el-table-column label="范围" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_hold_scope" :value="row.holdScope" />
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <dict-tag :options="qms_hold_status" :value="row.holdStatus" />
              </template>
            </el-table-column>
            <el-table-column prop="holdQty" label="冻结数" width="90" align="right" />
            <el-table-column prop="releasedQty" label="已释放" width="90" align="right" />
            <el-table-column label="操作" width="150" align="center">
              <template #default="{ row }">
                <template v-if="row.holdStatus === 'HELD' || row.holdStatus === 'PARTIAL_RELEASE'">
                  <el-button link type="primary" v-hasPermi="['qms:hold:release']" @click="openRelease(row)">释放</el-button>
                  <el-button link type="danger" v-hasPermi="['qms:hold:cancel']" @click="cancelHoldRow(row)">取消</el-button>
                </template>
              </template>
            </el-table-column>
          </el-table>

          <div class="qm-drawer-actions">
            <el-button type="success" v-hasPermi="['qms:ncr:close']" @click="handleClose">关闭不合格单</el-button>
            <el-button type="danger" plain v-hasPermi="['qms:ncr:edit']" @click="handleCancel">取消不合格单</el-button>
          </div>
        </template>
      </div>
    </el-drawer>

    <!-- 申报处置 -->
    <el-dialog v-model="dispVisible" title="申报处置决定" width="440px" append-to-body>
      <el-form :model="dispForm" label-width="90px">
        <el-form-item label="处置方式" required>
          <el-select v-model="dispForm.dispositionType" style="width: 100%">
            <el-option v-for="d in qms_disposition_type" :key="d.value" :label="d.label" :value="d.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="处置数量" required>
          <el-input-number v-model="dispForm.dispositionQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="理由">
          <el-input v-model="dispForm.decisionReason" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dispVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitDisposition">提 交</el-button>
      </template>
    </el-dialog>

    <!-- 处置审批 -->
    <el-dialog v-model="approveVisible" :title="approveForm.approved ? '批准处置决定' : '驳回处置决定'" width="440px" append-to-body>
      <el-form :model="approveForm" label-width="90px">
        <el-form-item label="处置方式">
          <dict-tag :options="qms_disposition_type" :value="approveTarget?.dispositionType" />
        </el-form-item>
        <el-form-item label="数量">{{ approveTarget?.dispositionQty }}</el-form-item>
        <el-form-item label="审批意见">
          <el-input v-model="approveForm.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="approveVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitApprove">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 完成执行 -->
    <el-dialog v-model="actionVisible" title="登记处置执行" width="480px" append-to-body>
      <el-form :model="actionForm" label-width="100px">
        <el-form-item label="执行单">{{ actionTarget?.actionNo }}</el-form-item>
        <el-form-item label="处理数量" required>
          <el-input-number v-model="actionForm.handledQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="良品数量">
          <el-input-number v-model="actionForm.goodQty" :min="0" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="不良数量">
          <el-input-number v-model="actionForm.badQty" :min="0" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="执行结果">
          <el-input v-model="actionForm.actionResult" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="需转验证单">
          <el-switch v-model="actionForm.needVerify" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitActionComplete">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 冻结释放 -->
    <el-dialog v-model="releaseVisible" title="释放冻结" width="440px" append-to-body>
      <el-form :model="releaseForm" label-width="90px">
        <el-form-item label="释放数量" required>
          <el-input-number v-model="releaseForm.releaseQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="释放原因" required>
          <el-input v-model="releaseForm.reason" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="releaseVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitRelease">释 放</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-search :deep(.el-form-item) {
  margin-bottom: 8px;
}
.qm-sub {
  font-size: 12px;
  color: var(--erp-text-4);
  line-height: 1.4;
}
.qm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 18px 0 10px;
}
.qm-section-title {
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-expand {
  padding: 10px 16px;
  background: var(--erp-surface-2);
}
.qm-expand-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12.5px;
  color: var(--erp-text-2);
}
.qm-drawer-actions {
  margin-top: 20px;
  display: flex;
  gap: 8px;
}
</style>
