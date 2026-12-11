<script setup lang="ts" name="QmsCapa">
/**
 * CAPA 纠正预防
 *
 * - 生命周期 OPEN → ANALYZING → ACTION → VERIFYING → CLOSED；验证失败退回 ACTION
 * - 措施分围堵/纠正/预防三类，完成必须填写证据；验证留痕（QMS_VERIFY 编号）
 */
import type {
  QmsCapa,
  QmsCapaAction,
  QmsCapaActionCompleteDTO,
  QmsCapaActionDTO,
  QmsCapaCreateDTO,
  QmsCapaDetail,
  QmsCapaQueryParams,
  QmsCapaVerifyDTO
} from '@/types/api/qms'
import {
  addCapa,
  addCapaAction,
  analyzeCapa,
  cancelCapa,
  completeCapaAction,
  getCapa,
  listCapa,
  verifyCapa
} from '@/api/qms/capa'

const route = useRoute()
const { proxy } = getCurrentInstance()
const {
  qms_capa_status,
  qms_capa_type,
  qms_capa_source,
  qms_priority,
  qms_root_cause_method,
  qms_capa_action_type,
  qms_capa_action_status,
  qms_verify_result
} = useDict(
  'qms_capa_status',
  'qms_capa_type',
  'qms_capa_source',
  'qms_priority',
  'qms_root_cause_method',
  'qms_capa_action_type',
  'qms_capa_action_status',
  'qms_verify_result'
)

const list = ref<QmsCapa[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  capaNo: undefined,
  capaStatus: undefined,
  capaType: undefined,
  priority: undefined
} as QmsCapaQueryParams)

function getList() {
  loading.value = true
  listCapa(query)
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

/* ---------- 新建 ---------- */
const createVisible = ref(false)
const createRef = ref()
const createForm = reactive<QmsCapaCreateDTO>({
  capaType: 'CORRECTIVE',
  sourceType: 'MANUAL',
  title: '',
  problemDescription: ''
})
const createRules = {
  capaType: [{ required: true, message: '请选择 CAPA 类型', trigger: 'change' }],
  sourceType: [{ required: true, message: '请选择来源', trigger: 'change' }],
  title: [{ required: true, message: '请填写标题', trigger: 'blur' }],
  problemDescription: [{ required: true, message: '请填写问题描述', trigger: 'blur' }]
}

function openCreate() {
  Object.assign(createForm, {
    capaType: 'CORRECTIVE',
    sourceType: 'MANUAL',
    ncrId: undefined,
    title: '',
    problemDescription: '',
    priority: 'NORMAL',
    targetDate: undefined
  })
  createVisible.value = true
}

function submitCreate() {
  createRef.value.validate((valid: boolean) => {
    if (!valid) return
    addCapa(createForm).then(() => {
      proxy.$modal.msgSuccess('CAPA 已创建')
      createVisible.value = false
      getList()
    })
  })
}

/* ---------- 详情 ---------- */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<QmsCapaDetail>()

function openDetail(row: QmsCapa) {
  detailVisible.value = true
  detailLoading.value = true
  getCapa(row.id!)
    .then((res) => {
      detail.value = res.data
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function reloadDetail() {
  if (!detail.value) return
  return getCapa(detail.value.capa.id!).then((res) => {
    detail.value = res.data
    getList()
  })
}

const statusOf = computed(() => detail.value?.capa.capaStatus)

/* ---------- 根因分析 ---------- */
const analyzeVisible = ref(false)
const analyzeForm = reactive({ rootCauseMethod: '5WHY', rootCauseDescription: '' })

function openAnalyze() {
  analyzeForm.rootCauseMethod = '5WHY'
  analyzeForm.rootCauseDescription = ''
  analyzeVisible.value = true
}

function submitAnalyze() {
  if (!analyzeForm.rootCauseDescription) {
    proxy.$modal.msgWarning('请填写根本原因描述')
    return
  }
  analyzeCapa(detail.value!.capa.id!, analyzeForm.rootCauseMethod, analyzeForm.rootCauseDescription).then(() => {
    proxy.$modal.msgSuccess('已保存分析')
    analyzeVisible.value = false
    reloadDetail()
  })
}

/* ---------- 措施 ---------- */
const actionVisible = ref(false)
const actionForm = reactive<QmsCapaActionDTO>({ capaId: '', actionType: 'CORRECTIVE', actionDescription: '', plannedDate: undefined })

function openAddAction() {
  actionForm.capaId = detail.value!.capa.id!
  actionForm.actionType = 'CORRECTIVE'
  actionForm.actionDescription = ''
  actionForm.plannedDate = undefined
  actionVisible.value = true
}

function submitAddAction() {
  if (!actionForm.actionDescription) {
    proxy.$modal.msgWarning('请填写措施内容')
    return
  }
  addCapaAction({ ...actionForm }).then(() => {
    proxy.$modal.msgSuccess('措施已新增')
    actionVisible.value = false
    reloadDetail()
  })
}

const completeVisible = ref(false)
const completeForm = reactive<QmsCapaActionCompleteDTO>({ capaActionId: '', completionEvidence: '' })
const completeTarget = ref<QmsCapaAction>()

function openComplete(row: QmsCapaAction) {
  completeTarget.value = row
  completeForm.capaActionId = row.id!
  completeForm.completionEvidence = ''
  completeVisible.value = true
}

function submitComplete() {
  if (!completeForm.completionEvidence) {
    proxy.$modal.msgWarning('完成措施必须填写证据')
    return
  }
  completeCapaAction({ ...completeForm }).then(() => {
    proxy.$modal.msgSuccess('措施已完成')
    completeVisible.value = false
    reloadDetail()
  })
}

/* ---------- 验证 ---------- */
const verifyVisible = ref(false)
const verifyForm = reactive<QmsCapaVerifyDTO>({
  verificationMethod: '',
  verificationCriteria: '',
  verificationResult: 'PASS',
  verificationComment: '',
  nextReviewDate: undefined
})

function openVerify() {
  verifyForm.verificationMethod = ''
  verifyForm.verificationCriteria = ''
  verifyForm.verificationResult = 'PASS'
  verifyForm.verificationComment = ''
  verifyForm.nextReviewDate = undefined
  verifyVisible.value = true
}

function submitVerify() {
  if (!verifyForm.verificationMethod || !verifyForm.verificationCriteria) {
    proxy.$modal.msgWarning('请填写验证方法与验证标准')
    return
  }
  verifyCapa(detail.value!.capa.id!, { ...verifyForm }).then(() => {
    proxy.$modal.msgSuccess(verifyForm.verificationResult === 'PASS' ? '验证通过，CAPA 已关闭' : '验证不通过，已退回措施执行')
    verifyVisible.value = false
    reloadDetail()
  })
}

/* ---------- 取消 ---------- */
function handleCancel() {
  proxy.$prompt('请输入取消原因', '取消 CAPA', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelCapa(detail.value!.capa.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('CAPA 已取消')
      reloadDetail()
    })
    .catch(() => {})
}

getList()
if (route.query.capaId) {
  openDetail({ id: String(route.query.capaId) })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch">
      <el-form-item label="编号" prop="capaNo">
        <el-input v-model="query.capaNo" placeholder="CAPA 编号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="capaStatus">
        <el-select v-model="query.capaStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="d in qms_capa_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="类型" prop="capaType">
        <el-select v-model="query.capaType" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="d in qms_capa_type" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="优先级" prop="priority">
        <el-select v-model="query.priority" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="d in qms_priority" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:capa:add']" @click="openCreate">新建 CAPA</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="capaNo" label="编号" min-width="150" show-overflow-tooltip />
      <el-table-column label="类型" width="100">
        <template #default="{ row }">
          <dict-tag :options="qms_capa_type" :value="row.capaType" />
        </template>
      </el-table-column>
      <el-table-column label="来源" width="110">
        <template #default="{ row }">
          <dict-tag :options="qms_capa_source" :value="row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
      <el-table-column label="优先级" width="85" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_priority" :value="row.priority" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_capa_status" :value="row.capaStatus" />
        </template>
      </el-table-column>
      <el-table-column prop="targetDate" label="目标日期" width="120" />
      <el-table-column label="操作" width="90" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="openDetail(row)">处理</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 新建 -->
    <el-dialog v-model="createVisible" title="新建 CAPA" width="640px" append-to-body>
      <el-form ref="createRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="类型" prop="capaType">
              <el-select v-model="createForm.capaType" style="width: 100%">
                <el-option v-for="d in qms_capa_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源" prop="sourceType">
              <el-select v-model="createForm.sourceType" style="width: 100%">
                <el-option v-for="d in qms_capa_source" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="优先级">
              <el-select v-model="createForm.priority" style="width: 100%">
                <el-option v-for="d in qms_priority" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="关联NCR ID">
              <el-input v-model="createForm.ncrId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="目标日期">
              <el-date-picker v-model="createForm.targetDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="标题" prop="title">
              <el-input v-model="createForm.title" placeholder="CAPA 标题" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="问题描述" prop="problemDescription">
              <el-input v-model="createForm.problemDescription" type="textarea" :rows="3" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitCreate">创 建</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="detail ? `CAPA · ${detail.capa.capaNo}` : 'CAPA'" size="68%" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_capa_status" :value="detail.capa.capaStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="类型">
              <dict-tag :options="qms_capa_type" :value="detail.capa.capaType" />
            </el-descriptions-item>
            <el-descriptions-item label="来源">
              <dict-tag :options="qms_capa_source" :value="detail.capa.sourceType" />
            </el-descriptions-item>
            <el-descriptions-item label="标题" :span="3">{{ detail.capa.title }}</el-descriptions-item>
            <el-descriptions-item label="问题描述" :span="3">{{ detail.capa.problemDescription }}</el-descriptions-item>
            <el-descriptions-item label="分析方法">
              <dict-tag :options="qms_root_cause_method" :value="detail.capa.rootCauseMethod" />
            </el-descriptions-item>
            <el-descriptions-item label="根本原因" :span="2">{{ detail.capa.rootCauseDescription || '-' }}</el-descriptions-item>
            <el-descriptions-item label="目标日期">{{ detail.capa.targetDate || '-' }}</el-descriptions-item>
            <el-descriptions-item label="关闭时间">{{ detail.capa.closedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="优先级">
              <dict-tag :options="qms_priority" :value="detail.capa.priority" />
            </el-descriptions-item>
          </el-descriptions>

          <div class="qm-section-head">
            <span class="qm-section-title">措施清单（{{ detail.actions.length }}）</span>
            <el-button
              v-if="statusOf === 'ANALYZING' || statusOf === 'ACTION' || statusOf === 'OPEN'"
              size="small"
              type="primary"
              plain
              icon="Plus"
              v-hasPermi="['qms:capa:action']"
              @click="openAddAction"
            >新增措施</el-button>
          </div>
          <el-table :data="detail.actions" border size="small">
            <el-table-column label="类型" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_capa_action_type" :value="row.actionType" />
              </template>
            </el-table-column>
            <el-table-column prop="actionDescription" label="措施内容" min-width="220" show-overflow-tooltip />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <dict-tag :options="qms_capa_action_status" :value="row.actionStatus" />
              </template>
            </el-table-column>
            <el-table-column prop="plannedDate" label="计划日期" width="120" />
            <el-table-column prop="actualCompletedAt" label="完成时间" width="155" />
            <el-table-column prop="completionEvidence" label="完成证据" min-width="160" show-overflow-tooltip />
            <el-table-column label="操作" width="110" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="row.actionStatus !== 'COMPLETED' && row.actionStatus !== 'CANCELLED'"
                  link
                  type="primary"
                  v-hasPermi="['qms:capa:action']"
                  @click="openComplete(row)"
                >完成</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="qm-section-title">效果验证（{{ detail.verifications.length }}）</div>
          <el-table :data="detail.verifications" border size="small">
            <el-table-column prop="verificationNo" label="验证编号" min-width="150" />
            <el-table-column prop="verificationMethod" label="方法" min-width="140" show-overflow-tooltip />
            <el-table-column prop="verificationCriteria" label="标准" min-width="140" show-overflow-tooltip />
            <el-table-column label="结果" width="90">
              <template #default="{ row }">
                <dict-tag :options="qms_verify_result" :value="row.verificationResult" />
              </template>
            </el-table-column>
            <el-table-column prop="verifiedAt" label="验证时间" width="155" />
            <el-table-column prop="verificationComment" label="备注" min-width="140" show-overflow-tooltip />
          </el-table>

          <div class="qm-drawer-actions">
            <el-button v-if="statusOf === 'OPEN' || statusOf === 'ANALYZING'" type="primary" @click="openAnalyze">根因分析</el-button>
            <el-button v-if="statusOf === 'VERIFYING'" type="success" v-hasPermi="['qms:capa:verify']" @click="openVerify">效果验证</el-button>
            <el-button type="danger" plain v-hasPermi="['qms:capa:edit']" @click="handleCancel">取消 CAPA</el-button>
          </div>
        </template>
      </div>
    </el-drawer>

    <!-- 根因分析 -->
    <el-dialog v-model="analyzeVisible" title="根因分析" width="520px" append-to-body>
      <el-form :model="analyzeForm" label-width="100px">
        <el-form-item label="分析方法" required>
          <el-select v-model="analyzeForm.rootCauseMethod" style="width: 100%">
            <el-option v-for="d in qms_root_cause_method" :key="d.value" :label="d.label" :value="d.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="根本原因" required>
          <el-input v-model="analyzeForm.rootCauseDescription" type="textarea" :rows="4" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="analyzeVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitAnalyze">保 存</el-button>
      </template>
    </el-dialog>

    <!-- 新增措施 -->
    <el-dialog v-model="actionVisible" title="新增措施" width="520px" append-to-body>
      <el-form :model="actionForm" label-width="100px">
        <el-form-item label="措施类型" required>
          <el-select v-model="actionForm.actionType" style="width: 100%">
            <el-option v-for="d in qms_capa_action_type" :key="d.value" :label="d.label" :value="d.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="措施内容" required>
          <el-input v-model="actionForm.actionDescription" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="计划日期">
          <el-date-picker v-model="actionForm.plannedDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitAddAction">新 增</el-button>
      </template>
    </el-dialog>

    <!-- 完成措施 -->
    <el-dialog v-model="completeVisible" title="完成措施" width="520px" append-to-body>
      <el-form :model="completeForm" label-width="100px">
        <el-form-item label="措施">{{ completeTarget?.actionDescription }}</el-form-item>
        <el-form-item label="完成证据" required>
          <el-input v-model="completeForm.completionEvidence" type="textarea" :rows="3" placeholder="说明、文件链接或记录编号" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="completeVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitComplete">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 效果验证 -->
    <el-dialog v-model="verifyVisible" title="效果验证" width="560px" append-to-body>
      <el-form :model="verifyForm" label-width="100px">
        <el-form-item label="验证方法" required>
          <el-input v-model="verifyForm.verificationMethod" placeholder="如：连续 3 批抽检" />
        </el-form-item>
        <el-form-item label="验证标准" required>
          <el-input v-model="verifyForm.verificationCriteria" placeholder="如：不良率 < 0.5%" />
        </el-form-item>
        <el-form-item label="验证结果" required>
          <el-radio-group v-model="verifyForm.verificationResult">
            <el-radio v-for="d in qms_verify_result" :key="d.value" :value="d.value">{{ d.label }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="验证说明">
          <el-input v-model="verifyForm.verificationComment" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="下次复核">
          <el-date-picker v-model="verifyForm.nextReviewDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="verifyVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitVerify">提 交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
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
.qm-drawer-actions {
  margin-top: 20px;
  display: flex;
  gap: 8px;
}
</style>
