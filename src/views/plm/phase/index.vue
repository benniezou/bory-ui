<script setup lang="ts" name="ProjectPhase">
/**
 * 阶段计划（跨项目入口，必须先选项目）
 * 左侧：阶段时间线（按顺序）；右侧：阶段详情 + 开始/完成/评审登记 + 评审履历
 */
import { useRoute, useRouter } from 'vue-router'
import type { ProjectPhase, ProjectPhaseGateForm } from '@/types/api/plm/phase'
import type { ProjectGateReview } from '@/types/api/plm/phase'
import { completePhase, delPhase, listProjectPhases, startPhase, updatePhaseGate } from '@/api/plm/phase'
import { listPhaseGateReviews } from '@/api/plm/gate'
import ProjectSelect from '../shared/ProjectSelect.vue'
import PhaseFormDialog from '../shared/PhaseFormDialog.vue'
import { useUserOptions } from '../shared/useUserOptions'
import { dictLabel, fmtPercent, toDateText } from '../shared/utils'

const route = useRoute()
const router = useRouter()
const { proxy } = getCurrentInstance() as any
const { userName } = useUserOptions()
const { erp_pm_phase_status, erp_pm_gate_result, erp_pm_gate_review_type } = useDict(
  'erp_pm_phase_status',
  'erp_pm_gate_result',
  'erp_pm_gate_review_type',
)

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const loading = ref(false)
const phases = ref<ProjectPhase[]>([])
const selectedId = ref<string>()
const phaseDialog = ref<InstanceType<typeof PhaseFormDialog>>()

const selected = computed(() => phases.value.find((item: ProjectPhase) => item.id === selectedId.value))

/** 评审履历（右侧展示选中阶段） */
const reviewsLoading = ref(false)
const reviews = ref<ProjectGateReview[]>([])

function loadPhases() {
  if (!projectId.value) {
    phases.value = []
    selectedId.value = undefined
    return
  }
  loading.value = true
  listProjectPhases(projectId.value)
    .then((res) => {
      phases.value = res.data || []
      if (!selectedId.value || !phases.value.some((item: ProjectPhase) => item.id === selectedId.value)) {
        selectedId.value = phases.value[0]?.id
      }
      loadReviews()
    })
    .finally(() => {
      loading.value = false
    })
}

function loadReviews() {
  if (!selectedId.value) {
    reviews.value = []
    return
  }
  reviewsLoading.value = true
  listPhaseGateReviews(selectedId.value)
    .then((res) => {
      reviews.value = res.data || []
    })
    .finally(() => {
      reviewsLoading.value = false
    })
}

watch(projectId, (val: string | undefined) => {
  selectedId.value = undefined
  router.replace({ query: { ...route.query, projectId: val } })
  loadPhases()
})

watch(selectedId, loadReviews)

function statusTone(status?: string): 'info' | 'primary' | 'success' | 'warning' {
  if (status === 'IN_PROGRESS') return 'primary'
  if (status === 'COMPLETED') return 'success'
  if (status === 'CANCELLED') return 'info'
  return 'warning'
}

function canEdit(row?: ProjectPhase): boolean {
  return !!row && row.status !== 'COMPLETED' && row.status !== 'CANCELLED'
}

function canDelete(row?: ProjectPhase): boolean {
  return !!row && (row.status === 'NOT_STARTED' || row.status === 'CANCELLED')
}

function handleStart(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`确认开始阶段「${row.phaseName}」？`)
    .then(() => startPhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已开始')
      loadPhases()
    })
    .catch(() => {})
}

function handleComplete(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`确认完成阶段「${row.phaseName}」？需要评审结果 PASS / CONDITIONAL_PASS。`)
    .then(() => completePhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已完成')
      loadPhases()
    })
    .catch(() => {})
}

function handleDelete(row: ProjectPhase) {
  proxy?.$modal
    .confirm(`是否删除阶段「${row.phaseName}」？仅未开始或已取消阶段可删除。`)
    .then(() => delPhase(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('阶段已删除')
      loadPhases()
    })
    .catch(() => {})
}

/* ==================== 评审登记 ==================== */

const gateVisible = ref(false)
const gateSubmitting = ref(false)
const gateFormRef = ref()
const gateForm = reactive<ProjectPhaseGateForm>({})
const gateRules = {
  gateResult: [{ required: true, message: '请选择评审结果', trigger: 'change' }],
}

function openGate(row: ProjectPhase) {
  gateForm.gateResult = row.gateResult
  gateForm.gateRemark = row.gateRemark || ''
  gateVisible.value = true
  nextTick(() => gateFormRef.value?.clearValidate())
}

function submitGate() {
  gateFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid || !selected.value) return
      gateSubmitting.value = true
      updatePhaseGate(selected.value.id!, { ...gateForm })
        .then(() => {
          proxy?.$modal.msgSuccess('阶段评审结果已登记')
          gateVisible.value = false
          loadPhases()
        })
        .finally(() => {
          gateSubmitting.value = false
        })
    })
}

if (projectId.value) loadPhases()
</script>

<template>
  <div class="app-container phase-page">
    <div class="page-toolbar">
      <div class="toolbar-left">
        <span class="toolbar-label">项目</span>
        <ProjectSelect v-model="projectId" style="width: 320px" />
      </div>
      <div class="toolbar-right">
        <el-button type="primary" plain :disabled="!projectId" @click="phaseDialog?.open()">新增阶段</el-button>
      </div>
    </div>

    <el-empty v-if="!projectId" description="请选择一个项目查看阶段计划" :image-size="80" />

    <el-row v-else v-loading="loading" :gutter="12">
      <el-col :span="7">
        <el-card shadow="never" class="erp-card phase-tree">
          <template #header>
            <div class="panel-head">
              <span>阶段时间线</span>
              <span class="sub-count">{{ phases.length }} 个阶段</span>
            </div>
          </template>
          <div
            v-for="item in phases"
            :key="item.id"
            class="phase-item"
            :class="{ active: item.id === selectedId }"
            @click="selectedId = item.id"
          >
            <div class="phase-order">{{ item.phaseOrder }}</div>
            <div class="phase-main">
              <div class="phase-name">{{ item.phaseName }}</div>
              <div class="phase-meta">{{ toDateText(item.plannedStartDate) }} ~ {{ toDateText(item.plannedEndDate) }}</div>
            </div>
            <el-tag size="small" effect="plain" :type="statusTone(item.status)">{{ dictLabel(erp_pm_phase_status, item.status) }}</el-tag>
          </div>
          <el-empty v-if="phases.length === 0" description="暂无阶段" :image-size="60" />
        </el-card>
      </el-col>

      <el-col :span="17">
        <el-card v-if="selected" shadow="never" class="erp-card">
          <template #header>
            <div class="panel-head">
              <span>阶段详情 - {{ selected.phaseName }}</span>
              <div class="detail-actions">
                <el-button v-if="canEdit(selected)" link type="primary" @click="phaseDialog?.open(selected)">编辑</el-button>
                <el-button v-if="selected.status === 'NOT_STARTED'" link type="primary" @click="handleStart(selected)">开始</el-button>
                <el-button v-if="selected.status === 'IN_PROGRESS'" link type="primary" @click="handleComplete(selected)">完成</el-button>
                <el-button v-if="selected.gateRequired === 1" link type="primary" @click="openGate(selected)">评审登记</el-button>
                <el-button v-if="canDelete(selected)" link type="danger" @click="handleDelete(selected)">删除</el-button>
              </div>
            </div>
          </template>
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="阶段编号">{{ selected.phaseCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="状态">{{ dictLabel(erp_pm_phase_status, selected.status) }}</el-descriptions-item>
            <el-descriptions-item label="进度">{{ fmtPercent(selected.progressPercent) }}</el-descriptions-item>
            <el-descriptions-item label="计划开始">{{ toDateText(selected.plannedStartDate) }}</el-descriptions-item>
            <el-descriptions-item label="计划结束">{{ toDateText(selected.plannedEndDate) }}</el-descriptions-item>
            <el-descriptions-item label="负责人">{{ userName(selected.ownerUserId) }}</el-descriptions-item>
            <el-descriptions-item label="需要评审">{{ selected.gateRequired === 1 ? '是' : '否' }}</el-descriptions-item>
            <el-descriptions-item label="评审结果">{{ dictLabel(erp_pm_gate_result, selected.gateResult) }}</el-descriptions-item>
            <el-descriptions-item label="评审说明">{{ selected.gateRemark || '-' }}</el-descriptions-item>
            <el-descriptions-item label="完成标准" :span="3">{{ (selected as any).completionCriteria || '-' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="3">{{ (selected as any).remark || '-' }}</el-descriptions-item>
          </el-descriptions>

          <div class="panel-title" style="margin-top: 14px">评审履历</div>
          <el-table v-loading="reviewsLoading" :data="reviews" size="small" border>
            <el-table-column label="评审单号" prop="reviewNo" width="150" show-overflow-tooltip />
            <el-table-column label="类型" width="90" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_gate_review_type, row.reviewType) }}</template>
            </el-table-column>
            <el-table-column label="结果" width="100" align="center">
              <template #default="{ row }">{{ dictLabel(erp_pm_gate_result, row.reviewResult) }}</template>
            </el-table-column>
            <el-table-column label="评审人" width="90" align="center">
              <template #default="{ row }">{{ userName(row.reviewerUserId) }}</template>
            </el-table-column>
            <el-table-column label="评审时间" prop="reviewedAt" width="160" align="center" />
            <el-table-column label="评审结论" prop="reviewSummary" min-width="180" show-overflow-tooltip />
          </el-table>
          <el-empty v-if="!reviewsLoading && reviews.length === 0" description="暂无评审记录" :image-size="54" />
        </el-card>
        <el-empty v-else description="请选择左侧阶段" :image-size="70" />
      </el-col>
    </el-row>

    <PhaseFormDialog v-if="projectId" ref="phaseDialog" :project-id="projectId!" @saved="loadPhases" />

    <el-dialog v-model="gateVisible" title="阶段评审结果登记" width="480px" append-to-body>
      <el-form ref="gateFormRef" :model="gateForm" :rules="gateRules" label-width="90px">
        <el-form-item label="阶段">
          <el-input :model-value="selected?.phaseName" disabled />
        </el-form-item>
        <el-form-item label="评审结果" prop="gateResult">
          <el-select v-model="gateForm.gateResult" placeholder="请选择" style="width: 100%">
            <el-option v-for="item in erp_pm_gate_result" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="评审说明">
          <el-input v-model="gateForm.gateRemark" type="textarea" :rows="3" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="gateVisible = false">取消</el-button>
        <el-button type="primary" :loading="gateSubmitting" @click="submitGate">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.phase-page {
  background: #f5f6f8;
}

.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar-label {
  font-size: 13px;
  color: #606266;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
}

.sub-count {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.detail-actions {
  display: flex;
  gap: 4px;
  font-weight: 400;
}

.phase-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid #ebeef5;
  border-left: 3px solid #c0c4cc;
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.15s;
}

.phase-item:hover {
  border-color: #93b4f5;
}

.phase-item.active {
  border-left-color: #1d4ed8;
  background: #f0f5ff;
}

.phase-order {
  width: 24px;
  height: 24px;
  line-height: 24px;
  text-align: center;
  font-size: 12px;
  color: #fff;
  background: #64748b;
}

.phase-item.active .phase-order {
  background: #1d4ed8;
}

.phase-main {
  flex: 1;
  min-width: 0;
}

.phase-name {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.phase-meta {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}

.panel-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}
</style>
