<script setup lang="ts" name="PmClosure">
/**
 * 项目结项
 *
 * - 结项检查是 5 条硬门禁：交付物齐套 / 无未关闭高严重问题 / 成本全部确认 / 预算平衡 / BOM 关联一致
 * - 检查通过才能执行结项；提交时后端会在事务内重新检查，检查页与提交之间的数据漂移以后端为准，
 *   被后端拒绝时同样会落一条 REJECTED 记录，失败文案由全局响应拦截器弹出，页面不重复提示
 * - 结项记录不返回项目名称快照，按项目档案批量解析（无 pm:project:list 权限或解析失败时回退展示项目ID）
 * - 重新打开仅对已关闭项目有效（后端校验 status=CLOSED），原因必填
 * - 列表「检查通过」由记录冻结的 5 项门禁快照还原（三个 0/1 标记 + 两个未清数量）
 */
import type {
  ProjectClosureCheck,
  ProjectClosureCheckItem,
  ProjectClosureQuery,
  ProjectClosureRecord,
  ProjectClosureSaveForm,
} from '@/types/api/plm/closure'
import type { Project } from '@/types/api/plm/project'
import { checkClosure, closeProject, getLatestClosure, listClosure, reopenProject } from '@/api/plm/closure'
import { listProject } from '@/api/plm/project'
import { checkPermi } from '@/utils/permission'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const { erp_pm_closure_status } = useDict('erp_pm_closure_status')

/**
 * 结项记录不返回项目名称快照，按项目档案批量解析 projectId → 「编号 - 名称」（只解析一次）
 * 无 pm:project:list 权限或解析失败时回退展示项目ID，错误提示统一交给全局拦截器
 */
const projectNames = reactive<Record<string, string>>({})
let projectNamesRequested = false

function loadProjectNames() {
  if (projectNamesRequested || !checkPermi(['pm:project:list'])) return
  projectNamesRequested = true
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      (res.rows || []).forEach((item: Project) => {
        if (item.id) projectNames[item.id] = [item.projectNo, item.projectName].filter(Boolean).join(' - ')
      })
    })
    .catch(() => {
      // 辅助信息解析失败不影响结项主流程，允许下次刷新重试
      projectNamesRequested = false
    })
}

function projectLabel(projectId?: string): string {
  if (!projectId) return '-'
  return projectNames[projectId] || projectId
}

function formatTime(value?: string): string {
  if (!value) return '-'
  return String(value).replace('T', ' ').replace(/\.\d+$/, '')
}

function countText(value?: number | null): string {
  return value == null ? '-' : String(value)
}

/** 由记录冻结的门禁快照还原「检查是否通过」 */
function checkPassed(row: ProjectClosureRecord): boolean {
  return (
    row.deliverableComplete === 1 &&
    row.budgetReconciled === 1 &&
    row.bomConsistent === 1 &&
    (row.unresolvedIssueCount ?? 0) === 0 &&
    (row.unconfirmedCostCount ?? 0) === 0
  )
}

/** 失败项整行标红 */
function checkRowClass({ row }: any): string {
  return row?.result === 'PASS' ? '' : 'check-fail'
}

/** 解析记录里的 checklist_snapshot（JSON 数组），解析失败时按无快照处理 */
function parseSnapshot(snapshot?: string): ProjectClosureCheckItem[] {
  if (!snapshot) return []
  try {
    const parsed = JSON.parse(snapshot)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

// ===== 查询与列表 =====
const loading = ref(false)
const showSearch = ref(true)
const list = ref<ProjectClosureRecord[]>([])
const total = ref(0)

const query = reactive<ProjectClosureQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  closureStatus: undefined,
})

function getList() {
  loading.value = true
  listClosure({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      loadProjectNames()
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
  proxy?.resetForm('queryRef')
  handleQuery()
}

// ===== 结项检查 =====
const checkResult = ref<ProjectClosureCheck>({})
const checkLoading = ref(false)
const checkSeq = ref(0)
const checkProjectId = ref<string>()
const checkProjectLabel = computed(() => (checkProjectId.value ? projectLabel(checkProjectId.value) : '-'))

/** 运行结项检查；seq 守卫避免旧项目的慢响应覆盖新结果 */
function runCheck(projectId: string): Promise<boolean> {
  checkSeq.value += 1
  const seq = checkSeq.value
  checkLoading.value = true
  return checkClosure(projectId)
    .then((res) => {
      if (seq !== checkSeq.value) return false
      checkResult.value = res.data || {}
      return Boolean(checkResult.value.passed)
    })
    .catch(() => false)
    .finally(() => {
      if (seq === checkSeq.value) checkLoading.value = false
    })
}

const checkVisible = ref(false)

function handleCheck(row: ProjectClosureRecord) {
  if (!row.projectId) {
    proxy?.$modal.msgWarning('当前记录缺少项目ID，请刷新后重试')
    return
  }
  checkResult.value = {}
  checkProjectId.value = row.projectId
  checkVisible.value = true
  runCheck(row.projectId)
}

// ===== 执行结项 =====
const closeVisible = ref(false)
const closeSubmitting = ref(false)
const closeFormRef = ref()
const closeForm = reactive({
  projectId: undefined as string | undefined,
  summary: '',
  lessonsLearned: '',
  residualRisk: '',
})
const closeRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
}
/** 行内进入时项目已确定，只读展示（远程选项集不一定包含该项目，避免下拉回显成ID） */
const closeProjectLocked = ref(false)

/** 工具栏「发起结项」与行内「执行结项」共用同一弹窗（工具栏可选未产生结项记录的项目） */
function openClose(projectId?: string) {
  closeProjectLocked.value = Boolean(projectId)
  closeForm.projectId = projectId || query.projectId
  closeForm.summary = ''
  closeForm.lessonsLearned = ''
  closeForm.residualRisk = ''
  checkResult.value = {}
  checkProjectId.value = closeForm.projectId
  closeVisible.value = true
  nextTick(() => closeFormRef.value?.clearValidate())
  if (closeForm.projectId) runCheck(closeForm.projectId)
}

function onCloseProjectChange(value?: string) {
  closeForm.projectId = value
  checkProjectId.value = value
  checkResult.value = {}
}

function runCheckForClose() {
  if (!closeForm.projectId) {
    proxy?.$modal.msgWarning('请先选择项目')
    return
  }
  runCheck(closeForm.projectId)
}

function submitClose() {
  if (!checkResult.value.passed) {
    proxy?.$modal.msgWarning('结项检查未通过，请先运行检查并处理未通过项')
    return
  }
  closeFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      proxy?.$modal
        .confirm('结项后项目将关闭（不再允许录入成本/工时），是否继续？')
        .then(() => executeClose())
        .catch(() => {})
    })
}

function executeClose() {
  closeSubmitting.value = true
  const data: ProjectClosureSaveForm = {
    summary: closeForm.summary?.trim() || undefined,
    lessonsLearned: closeForm.lessonsLearned?.trim() || undefined,
    residualRisk: closeForm.residualRisk?.trim() || undefined,
  }
  closeProject(closeForm.projectId!, data)
    .then(() => {
      proxy?.$modal.msgSuccess('结项成功，项目已关闭')
      closeVisible.value = false
      getList()
    })
    .finally(() => {
      closeSubmitting.value = false
    })
}

// ===== 重新打开 =====
const reopenVisible = ref(false)
const reopenSubmitting = ref(false)
const reopenFormRef = ref()
const reopenTarget = ref<ProjectClosureRecord>({})
const reopenForm = reactive({ reason: '' })
const reopenRules = {
  reason: [{ required: true, message: '重开原因不能为空', trigger: 'blur' }],
}

function handleReopen(row: ProjectClosureRecord) {
  if (!checkPermi(['pm:closure:reopen'])) return
  reopenTarget.value = row
  reopenForm.reason = ''
  reopenVisible.value = true
  nextTick(() => reopenFormRef.value?.clearValidate())
}

function submitReopen() {
  reopenFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      proxy?.$modal
        .confirm(`是否重新打开项目「${projectLabel(reopenTarget.value.projectId)}」？重开后项目恢复为进行中。`)
        .then(() => {
          reopenSubmitting.value = true
          return reopenProject(reopenTarget.value.projectId!, reopenForm.reason.trim())
        })
        .then(() => {
          proxy?.$modal.msgSuccess('项目已重新打开')
          reopenVisible.value = false
          getList()
        })
        .catch(() => {})
        .finally(() => {
          reopenSubmitting.value = false
        })
    })
}

// ===== 查看最新 =====
const latestVisible = ref(false)
const latestLoading = ref(false)
const latestRecord = ref<ProjectClosureRecord>({})
const latestItems = ref<ProjectClosureCheckItem[]>([])
let latestSeq = 0

function handleLatest(row: ProjectClosureRecord) {
  if (!row.projectId) {
    proxy?.$modal.msgWarning('当前记录缺少项目ID，请刷新后重试')
    return
  }
  latestSeq += 1
  const seq = latestSeq
  latestRecord.value = {}
  latestItems.value = []
  latestVisible.value = true
  latestLoading.value = true
  getLatestClosure(row.projectId)
    .then((res) => {
      if (seq !== latestSeq) return
      if (!res.data) {
        latestVisible.value = false
        proxy?.$modal.msgWarning('该项目暂无结项记录')
        return
      }
      latestRecord.value = res.data
      latestItems.value = parseSnapshot(res.data.checklistSnapshot)
    })
    .finally(() => {
      if (seq === latestSeq) latestLoading.value = false
    })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="项目" prop="projectId">
        <div style="width: 220px">
          <ProjectSelect v-model="query.projectId" placeholder="按项目名称搜索" />
        </div>
      </el-form-item>
      <el-form-item label="结项状态" prop="closureStatus">
        <el-select v-model="query.closureStatus" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="item in erp_pm_closure_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:closure:close']" type="primary" plain icon="Finished" @click="openClose()">
          发起结项
        </el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border>
      <el-table-column label="结项单号" prop="closureNo" width="150" />
      <el-table-column label="项目" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ projectLabel(scope.row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="结项状态" width="130" align="center">
        <template #default="scope">
          <dict-tag :options="erp_pm_closure_status" :value="scope.row.closureStatus" />
        </template>
      </el-table-column>
      <el-table-column label="检查通过" width="90" align="center">
        <template #default="scope">
          <el-tag size="small" :type="checkPassed(scope.row) ? 'success' : 'danger'">
            {{ checkPassed(scope.row) ? '通过' : '未通过' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="未解决问题数" width="110" align="center">
        <template #default="scope">{{ countText(scope.row.unresolvedIssueCount) }}</template>
      </el-table-column>
      <el-table-column label="未确认成本数" width="110" align="center">
        <template #default="scope">{{ countText(scope.row.unconfirmedCostCount) }}</template>
      </el-table-column>
      <el-table-column label="总结摘要" prop="summary" min-width="200" show-overflow-tooltip />
      <el-table-column label="申请时间" width="165" align="center">
        <template #default="scope">{{ formatTime(scope.row.requestedAt) }}</template>
      </el-table-column>
      <el-table-column label="结项时间" width="165" align="center">
        <template #default="scope">{{ formatTime(scope.row.closedAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="290" align="center" fixed="right">
        <template #default="scope">
          <el-button v-hasPermi="['pm:closure:check']" link type="primary" @click="handleCheck(scope.row)">
            结项检查
          </el-button>
          <el-button
            v-if="scope.row.closureStatus !== 'CLOSED'"
            v-hasPermi="['pm:closure:close']"
            link
            type="success"
            @click="openClose(scope.row.projectId)"
          >执行结项</el-button>
          <el-button
            v-if="scope.row.closureStatus === 'CLOSED'"
            v-hasPermi="['pm:closure:reopen']"
            link
            type="warning"
            @click="handleReopen(scope.row)"
          >重新打开</el-button>
          <el-button v-hasPermi="['pm:closure:query']" link type="info" @click="handleLatest(scope.row)">
            查看最新
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="getList"
    />

    <!-- 结项检查结果 -->
    <el-dialog v-model="checkVisible" title="结项检查" width="760px" append-to-body>
      <div v-loading="checkLoading">
        <el-descriptions :column="2" size="small" border class="summary">
          <el-descriptions-item label="项目" :span="2">{{ checkProjectLabel }}</el-descriptions-item>
          <el-descriptions-item label="总体判定">
            <el-tag v-if="checkResult.items" size="small" :type="checkResult.passed ? 'success' : 'danger'">
              {{ checkResult.passed ? '通过' : '未通过' }}
            </el-tag>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="未关闭高/严重问题">
            {{ countText(checkResult.unresolvedIssueCount) }} / 未确认成本
            {{ countText(checkResult.unconfirmedCostCount) }}
          </el-descriptions-item>
        </el-descriptions>
        <el-table :data="checkResult.items || []" size="small" border :row-class-name="checkRowClass">
          <el-table-column label="检查项" prop="label" min-width="150" />
          <el-table-column label="编码" prop="code" width="190" />
          <el-table-column label="结果" width="90" align="center">
            <template #default="scope">
              <el-tag size="small" :type="scope.row.result === 'PASS' ? 'success' : 'danger'">
                {{ scope.row.result === 'PASS' ? '通过' : '未通过' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="详情" prop="detail" min-width="220" show-overflow-tooltip />
        </el-table>
        <el-empty v-if="!checkLoading && !checkResult.items" description="暂无检查结果" :image-size="60" />
      </div>
      <template #footer>
        <el-button @click="checkVisible = false">关闭</el-button>
        <el-button type="primary" :loading="checkLoading" @click="runCheck(checkProjectId!)">重新检查</el-button>
      </template>
    </el-dialog>

    <!-- 执行结项 -->
    <el-dialog v-model="closeVisible" title="执行结项" width="780px" append-to-body>
      <el-form ref="closeFormRef" :model="closeForm" :rules="closeRules" label-width="110px">
        <el-form-item label="项目" prop="projectId">
          <template v-if="closeProjectLocked">
            <el-input :model-value="projectLabel(closeForm.projectId)" disabled />
          </template>
          <template v-else>
            <ProjectSelect :model-value="closeForm.projectId" @update:model-value="onCloseProjectChange" />
            <div v-if="closeForm.projectId" class="form-tip">当前项目：{{ projectLabel(closeForm.projectId) }}</div>
          </template>
        </el-form-item>
        <el-form-item label="结项检查">
          <el-button :loading="checkLoading" icon="Search" @click="runCheckForClose">运行检查</el-button>
          <el-tag
            v-if="checkResult.items"
            size="small"
            :type="checkResult.passed ? 'success' : 'danger'"
            style="margin-left: 8px"
          >
            {{ checkResult.passed ? '检查通过，可以结项' : '存在未通过项，无法结项' }}
          </el-tag>
          <span v-else class="form-tip" style="margin-left: 8px">未运行检查，结项前必须通过 5 条硬门禁</span>
        </el-form-item>
        <el-form-item v-if="checkResult.items" label="检查明细">
          <el-table :data="checkResult.items || []" size="small" border :row-class-name="checkRowClass">
            <el-table-column label="检查项" prop="label" min-width="150" />
            <el-table-column label="结果" width="80" align="center">
              <template #default="scope">
                <el-tag size="small" :type="scope.row.result === 'PASS' ? 'success' : 'danger'">
                  {{ scope.row.result === 'PASS' ? '通过' : '未通过' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="详情" prop="detail" min-width="240" show-overflow-tooltip />
          </el-table>
        </el-form-item>
        <el-form-item label="项目总结" prop="summary">
          <el-input
            v-model="closeForm.summary"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="可选：项目交付成果与结论"
          />
        </el-form-item>
        <el-form-item label="经验教训" prop="lessonsLearned">
          <el-input
            v-model="closeForm.lessonsLearned"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="可选：可复用的做法与踩坑"
          />
        </el-form-item>
        <el-form-item label="遗留风险" prop="residualRisk">
          <el-input
            v-model="closeForm.residualRisk"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="可选：结项后仍需跟踪的风险"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="closeVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="closeSubmitting"
          :disabled="!checkResult.passed || checkLoading"
          @click="submitClose"
        >执行结项</el-button>
      </template>
    </el-dialog>

    <!-- 重新打开 -->
    <el-dialog v-model="reopenVisible" title="重新打开项目" width="540px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="结项单号">{{ reopenTarget.closureNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="项目">{{ projectLabel(reopenTarget.projectId) }}</el-descriptions-item>
        <el-descriptions-item label="结项时间">{{ formatTime(reopenTarget.closedAt) }}</el-descriptions-item>
      </el-descriptions>
      <el-form ref="reopenFormRef" :model="reopenForm" :rules="reopenRules" label-width="90px">
        <el-form-item label="重开原因" prop="reason">
          <el-input
            v-model="reopenForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="必填，写入项目状态履历"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reopenVisible = false">取消</el-button>
        <el-button type="warning" :loading="reopenSubmitting" @click="submitReopen">确认重开</el-button>
      </template>
    </el-dialog>

    <!-- 最新结项记录 -->
    <el-dialog v-model="latestVisible" title="最新结项记录" width="780px" append-to-body>
      <div v-loading="latestLoading">
        <el-descriptions :column="2" size="small" border class="summary">
          <el-descriptions-item label="结项单号">{{ latestRecord.closureNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="结项状态">
            <dict-tag :options="erp_pm_closure_status" :value="latestRecord.closureStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="项目">{{ projectLabel(latestRecord.projectId) }}</el-descriptions-item>
          <el-descriptions-item label="检查通过">
            {{ latestRecord.id ? (checkPassed(latestRecord) ? '通过' : '未通过') : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="未解决问题数">
            {{ countText(latestRecord.unresolvedIssueCount) }}
          </el-descriptions-item>
          <el-descriptions-item label="未确认成本数">
            {{ countText(latestRecord.unconfirmedCostCount) }}
          </el-descriptions-item>
          <el-descriptions-item label="申请时间">{{ formatTime(latestRecord.requestedAt) }}</el-descriptions-item>
          <el-descriptions-item label="结项时间">{{ formatTime(latestRecord.closedAt) }}</el-descriptions-item>
          <el-descriptions-item label="项目总结" :span="2">{{ latestRecord.summary || '-' }}</el-descriptions-item>
          <el-descriptions-item label="经验教训" :span="2">{{ latestRecord.lessonsLearned || '-' }}</el-descriptions-item>
          <el-descriptions-item label="遗留风险" :span="2">{{ latestRecord.residualRisk || '-' }}</el-descriptions-item>
        </el-descriptions>
        <template v-if="latestItems.length > 0">
          <div class="block-title">检查项快照</div>
          <el-table :data="latestItems" size="small" border :row-class-name="checkRowClass">
            <el-table-column label="检查项" prop="label" min-width="150" />
            <el-table-column label="编码" prop="code" width="190" />
            <el-table-column label="结果" width="90" align="center">
              <template #default="scope">
                <el-tag size="small" :type="scope.row.result === 'PASS' ? 'success' : 'danger'">
                  {{ scope.row.result === 'PASS' ? '通过' : '未通过' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="详情" prop="detail" min-width="220" show-overflow-tooltip />
          </el-table>
        </template>
        <el-empty v-else-if="!latestLoading" description="本记录没有检查项快照" :image-size="60" />
      </div>
      <template #footer>
        <el-button @click="latestVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.summary {
  margin-bottom: 14px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}

.block-title {
  margin: 16px 0 8px;
  font-weight: 600;
  color: #303133;
}

.el-table :deep(.check-fail) {
  color: #f56c6c;
}
</style>
