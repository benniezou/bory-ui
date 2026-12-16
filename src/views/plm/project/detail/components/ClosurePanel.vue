<script setup lang="ts" name="ProjectClosurePanel">
/**
 * 工作台-项目结项：实时检查清单 + 结项/重开
 * 结项必须满足后端全部硬门禁；未通过时后端拒绝并留痕
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import type { ProjectClosureCheck, ProjectClosureRecord, ProjectClosureSaveForm } from '@/types/api/plm/closure'
import { checkClosure, closeProject, getLatestClosure, reopenProject } from '@/api/plm/closure'
import { dictLabel, toDateText } from '../../../shared/utils'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const { proxy } = getCurrentInstance() as any
const { erp_pm_closure_status } = useDict('erp_pm_closure_status')

const loading = ref(false)
const checking = ref(false)
const check = ref<ProjectClosureCheck>({})
const latest = ref<ProjectClosureRecord>({})

function load() {
  loading.value = true
  Promise.all([
    getLatestClosure(props.projectId)
      .then((res) => {
        latest.value = res.data || {}
      })
      .catch(() => {
        latest.value = {}
      }),
    runCheck(),
  ]).finally(() => {
    loading.value = false
  })
}

function runCheck() {
  checking.value = true
  return checkClosure(props.projectId)
    .then((res) => {
      check.value = res.data || {}
    })
    .finally(() => {
      checking.value = false
    })
}

const items = computed(() => check.value.items || [])
const passed = computed(() => check.value.passed === true)
const isClosed = computed(() => latest.value.closureStatus === 'CLOSED')

/* ==================== 结项 ==================== */

const closeVisible = ref(false)
const closeSubmitting = ref(false)
const closeForm = reactive<ProjectClosureSaveForm>({})

function openClose() {
  Object.assign(closeForm, { summary: '', lessonsLearned: '', residualRisk: '' })
  closeVisible.value = true
}

function submitClose() {
  closeSubmitting.value = true
  closeProject(props.projectId, { ...closeForm })
    .then(() => {
      proxy?.$modal.msgSuccess('项目已结项')
      closeVisible.value = false
      load()
      emit('changed')
    })
    .finally(() => {
      closeSubmitting.value = false
    })
}

/* ==================== 重开 ==================== */

function handleReopen() {
  ElMessageBox.prompt('请输入项目重开原因', `重开项目 - ${latest.value.closureNo || ''}`, {
    inputType: 'textarea',
    inputValidator: (value: string) => (value && value.trim() ? true : '原因不能为空'),
  })
    .then(({ value }: { value: string }) => reopenProject(props.projectId, value))
    .then(() => {
      ElMessage.success('项目已重开')
      load()
      emit('changed')
    })
    .catch(() => {})
}

load()
</script>

<template>
  <div v-loading="loading">
    <div class="panel-toolbar">
      <el-button :loading="checking" @click="runCheck">重新检查</el-button>
      <el-button v-if="!isClosed" type="primary" :disabled="!passed" @click="openClose">执行结项</el-button>
      <el-button v-if="isClosed" type="danger" plain @click="handleReopen">重开项目</el-button>
      <span class="toolbar-tip">
        结项后项目锁定；任何检查项不通过都无法结项（后端强制校验并留痕）
      </span>
    </div>

    <el-alert
      v-if="!isClosed && !passed"
      type="warning"
      show-icon
      :closable="false"
      title="当前存在未通过的结项检查项，请先处理后再结项"
      class="check-alert"
    />

    <div class="check-summary">
      <span class="summary-label">实时检查结果</span>
      <el-tag :type="passed ? 'success' : 'danger'" effect="dark" size="small">
        {{ passed ? '全部通过' : '存在未通过项' }}
      </el-tag>
      <span class="summary-meta">未关闭问题：{{ check.unresolvedIssueCount ?? 0 }} · 待确认成本：{{ check.unconfirmedCostCount ?? 0 }}</span>
    </div>

    <el-table :data="items" size="small" border>
      <el-table-column label="检查项" prop="label" min-width="200" />
      <el-table-column label="结果" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="row.result === 'PASS' ? 'success' : 'danger'" effect="plain">
            {{ row.result === 'PASS' ? '通过' : '不通过' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="说明" prop="detail" min-width="280" show-overflow-tooltip />
    </el-table>

    <template v-if="latest.id">
      <div class="panel-title" style="margin-top: 14px">最近结项记录</div>
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="结项单号">{{ latest.closureNo || '-' }}</el-descriptions-item>
        <el-descriptions-item label="结项状态">{{ dictLabel(erp_pm_closure_status, latest.closureStatus) }}</el-descriptions-item>
        <el-descriptions-item label="申请时间">{{ latest.requestedAt || '-' }}</el-descriptions-item>
        <el-descriptions-item label="结项时间">{{ toDateText(latest.closedAt) }}</el-descriptions-item>
        <el-descriptions-item label="总结" :span="2">{{ latest.summary || '-' }}</el-descriptions-item>
        <el-descriptions-item label="经验教训" :span="3">{{ latest.lessonsLearned || '-' }}</el-descriptions-item>
        <el-descriptions-item label="遗留风险" :span="3">{{ latest.residualRisk || '-' }}</el-descriptions-item>
      </el-descriptions>
    </template>

    <el-dialog v-model="closeVisible" title="执行项目结项" width="560px" append-to-body :close-on-click-modal="false">
      <el-form :model="closeForm" label-width="90px">
        <el-form-item label="项目总结">
          <el-input v-model="closeForm.summary" type="textarea" :rows="3" maxlength="1000" placeholder="目标达成情况、交付结果" />
        </el-form-item>
        <el-form-item label="经验教训">
          <el-input v-model="closeForm.lessonsLearned" type="textarea" :rows="3" maxlength="1000" />
        </el-form-item>
        <el-form-item label="遗留风险">
          <el-input v-model="closeForm.residualRisk" type="textarea" :rows="2" maxlength="1000" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="closeVisible = false">取消</el-button>
        <el-button type="primary" :loading="closeSubmitting" @click="submitClose">确认结项</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.toolbar-tip {
  font-size: 12px;
  color: #909399;
}

.check-alert {
  margin-bottom: 10px;
}

.check-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.summary-label {
  font-weight: 600;
  color: #303133;
}

.summary-meta {
  margin-left: auto;
  font-size: 12px;
  color: #909399;
}

.panel-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}
</style>
