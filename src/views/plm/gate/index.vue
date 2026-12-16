<script setup lang="ts" name="ProjectGate">
/**
 * 阶段关卡检查
 *
 * - 展示项目各阶段的评审门禁状态（是否需要评审、当前结论、是否允许进入下一阶段）
 * - 登记评审会写入评审履历，并联动阶段 gateResult / allowNextPhase
 * - 阶段完成（completePhase）要求评审门禁满足，未通过时需先登记结论
 */
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import useUserStore from '@/store/modules/user'
import type { ProjectGateReview, ProjectGateReviewSaveForm } from '@/types/api/plm/phase'
import type { ProjectPhase } from '@/types/api/plm/project'
import { listPhaseGateReviews, listProjectGateReviews, submitGateReview } from '@/api/plm/gate'
import { listProjectPhases } from '@/api/plm/phase'
import ProjectSelect from '../shared/ProjectSelect.vue'
import { useUserOptions } from '../shared/useUserOptions'
import { dictLabel, todayStr } from '../shared/utils'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { users, userName } = useUserOptions()
const { erp_pm_phase_status, erp_pm_gate_result, erp_pm_gate_review_type } = useDict(
  'erp_pm_phase_status',
  'erp_pm_gate_result',
  'erp_pm_gate_review_type',
)

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const loading = ref(false)
const phases = ref<ProjectPhase[]>([])
const reviews = ref<ProjectGateReview[]>([])
const drawerVisible = ref(false)
const drawerLoading = ref(false)
const phaseReviews = ref<ProjectGateReview[]>([])
const currentPhase = ref<ProjectPhase>()

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = reactive<ProjectGateReviewSaveForm>({
  reviewType: 'EXIT',
  reviewResult: 'PASS',
  reviewSummary: '',
  reviewerUserId: String(userStore.id ?? ''),
  reviewedAt: todayStr(),
  conditionItems: '',
})
const rules = {
  reviewType: [{ required: true, message: '请选择评审类型', trigger: 'change' }],
  reviewResult: [{ required: true, message: '请选择评审结论', trigger: 'change' }],
  reviewerUserId: [{ required: true, message: '请选择评审人', trigger: 'change' }],
}

watch(projectId, (val: string | undefined) => {
  router.replace({ query: { ...route.query, projectId: val } })
  load()
})

function load() {
  if (!projectId.value) {
    phases.value = []
    reviews.value = []
    return
  }
  loading.value = true
  const pid = projectId.value
  Promise.all([
    listProjectPhases(pid).then((res) => {
      phases.value = res.data || []
    }),
    listProjectGateReviews(pid).then((res) => {
      reviews.value = res.data || []
    }),
  ]).finally(() => {
    loading.value = false
  })
}

function phaseName(id?: string): string {
  return phases.value.find((item: ProjectPhase) => item.id === id)?.phaseName || '-'
}

function openDialog(phase: ProjectPhase) {
  currentPhase.value = phase
  Object.assign(form, {
    projectId: projectId.value,
    phaseId: phase.id,
    reviewType: phase.status === 'NOT_STARTED' ? 'ENTRY' : 'EXIT',
    reviewResult: 'PASS',
    reviewSummary: '',
    reviewerUserId: String(userStore.id ?? ''),
    reviewedAt: todayStr(),
    conditionItems: '',
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      submitting.value = true
      submitGateReview({ ...form, projectId: projectId.value })
        .then(() => {
          proxy?.$modal.msgSuccess('评审已登记')
          dialogVisible.value = false
          load()
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

function openHistory(phase: ProjectPhase) {
  currentPhase.value = phase
  drawerVisible.value = true
  drawerLoading.value = true
  listPhaseGateReviews(phase.id!)
    .then((res) => {
      phaseReviews.value = res.data || []
    })
    .finally(() => {
      drawerLoading.value = false
    })
}

load()
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="阶段完成前必须满足评审门禁：需要评审的阶段，须登记评审结论为“通过”或“有条件通过”且允许进入下一阶段。"
      class="tip"
    />
    <div class="page-toolbar">
      <ProjectSelect v-model="projectId" style="width: 300px" placeholder="选择项目" />
    </div>

    <el-empty v-if="!projectId" description="请选择项目查看阶段关卡" :image-size="80" />
    <template v-else>
      <el-table v-loading="loading" :data="phases" size="small" border>
        <el-table-column label="顺序" prop="phaseOrder" width="70" align="center" />
        <el-table-column label="阶段编号" prop="phaseCode" width="140" show-overflow-tooltip />
        <el-table-column label="阶段名称" min-width="160" show-overflow-tooltip />
        <el-table-column label="阶段状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ dictLabel(erp_pm_phase_status, row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="需要评审" width="86" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.gateRequired === 1 ? 'warning' : 'info'" effect="plain">
              {{ row.gateRequired === 1 ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="评审结论" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.gateResult"
              size="small"
              effect="plain"
              :type="row.gateResult === 'PASS' ? 'success' : row.gateResult === 'FAIL' ? 'danger' : 'warning'"
            >
              {{ dictLabel(erp_pm_gate_result, row.gateResult) }}
            </el-tag>
            <span v-else class="muted">未登记</span>
          </template>
        </el-table-column>
        <el-table-column label="允许下一阶段" width="110" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.allowNextPhase === 1 ? 'success' : 'danger'" effect="plain">
              {{ row.allowNextPhase === 1 ? '允许' : '不允许' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="评审备注" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.gateRemark || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">登记评审</el-button>
            <el-button link type="primary" @click="openHistory(row)">评审履历</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!loading && phases.length === 0" description="该项目暂无阶段" :image-size="70" />

      <el-card shadow="never" class="review-card">
        <template #header><span class="card-title">本项目评审履历（{{ reviews.length }}）</span></template>
        <el-table :data="reviews" size="small" border>
          <el-table-column label="评审编号" prop="reviewNo" width="140" show-overflow-tooltip />
          <el-table-column label="阶段" width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ phaseName(row.phaseId) }}</template>
          </el-table-column>
          <el-table-column label="类型" width="90" align="center">
            <template #default="{ row }">{{ dictLabel(erp_pm_gate_review_type, row.reviewType) }}</template>
          </el-table-column>
          <el-table-column label="结论" width="110" align="center">
            <template #default="{ row }">{{ dictLabel(erp_pm_gate_result, row.reviewResult) }}</template>
          </el-table-column>
          <el-table-column label="评审人" width="100" align="center">
            <template #default="{ row }">{{ userName(row.reviewerUserId) }}</template>
          </el-table-column>
          <el-table-column label="评审时间" prop="reviewedAt" width="160" align="center" />
          <el-table-column label="评审意见" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.reviewSummary || '-' }}</template>
          </el-table-column>
        </el-table>
        <el-empty v-if="reviews.length === 0" description="暂无评审履历" :image-size="60" />
      </el-card>
    </template>

    <el-dialog v-model="dialogVisible" :title="`登记评审 - ${currentPhase?.phaseName || ''}`" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
        <el-form-item label="评审类型" prop="reviewType">
          <el-select v-model="form.reviewType" style="width: 100%">
            <el-option v-for="item in erp_pm_gate_review_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="评审结论" prop="reviewResult">
          <el-select v-model="form.reviewResult" style="width: 100%">
            <el-option v-for="item in erp_pm_gate_result" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="评审人" prop="reviewerUserId">
          <el-select v-model="form.reviewerUserId" filterable style="width: 100%">
            <el-option
              v-for="item in users"
              :key="item.userId!"
              :label="item.cnName || item.userName || '-'"
              :value="String(item.userId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="评审日期">
          <el-date-picker v-model="form.reviewedAt" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="评审意见">
          <el-input v-model="form.reviewSummary" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="条件事项">
          <el-input v-model="form.conditionItems" type="textarea" :rows="2" placeholder="有条件通过时填写待办条件" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">提交评审</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="drawerVisible" size="560px" append-to-body>
      <template #header>
        <span class="card-title">评审履历 - {{ currentPhase?.phaseName || '' }}</span>
      </template>
      <div v-loading="drawerLoading">
        <el-timeline>
          <el-timeline-item v-for="review in phaseReviews" :key="review.id" :timestamp="review.reviewedAt" placement="top">
            <div class="review-line">
              {{ dictLabel(erp_pm_gate_review_type, review.reviewType) }} ·
              {{ dictLabel(erp_pm_gate_result, review.reviewResult) }}
            </div>
            <div class="review-sub">评审人：{{ userName(review.reviewerUserId) }}</div>
            <div v-if="review.reviewSummary" class="review-sub">意见：{{ review.reviewSummary }}</div>
            <div v-if="review.conditionItems" class="review-sub">条件：{{ review.conditionItems }}</div>
          </el-timeline-item>
        </el-timeline>
        <el-empty v-if="phaseReviews.length === 0" description="该阶段暂无评审记录" :image-size="60" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.tip {
  margin-bottom: 10px;
}

.page-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.review-card {
  margin-top: 10px;
}

.card-title {
  font-weight: 600;
  font-size: 13px;
}

.review-line {
  font-size: 13px;
  color: #303133;
}

.review-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}

.muted {
  color: #c0c4cc;
}
</style>
