<script setup name="GadVisitorReview" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  confirmVisitorReview,
  getVisitorReview,
  listVisitorReviews,
  rejectVisitorReview,
  returnVisitorReview
} from '@/api/gad/visitor/review'
import type { VisitorReviewAction, VisitorReviewVO } from '@/types/gad/visitor/review'
import { VISITOR_REVIEW_STATUS_FILTER_OPTIONS } from '@/types/gad/visitor/review'
import type {
  VisitorAppointmentStatus,
  VisitorAppointmentType,
  VisitorConfirmResult,
  VisitorRequirementType,
  VisitorSourceType
} from '@/types/gad/visitor/appointment'
import {
  VISITOR_APPOINTMENT_STATUS_LABELS,
  VISITOR_APPOINTMENT_TYPE_LABELS,
  VISITOR_CONFIRM_RESULT_LABELS,
  VISITOR_REQUIREMENT_TYPE_LABELS,
  VISITOR_SOURCE_TYPE_LABELS,
  visitorAppointmentStatusTagType,
  visitorConfirmResultTagType
} from '@/types/gad/visitor/appointment'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.4 来访审核页（menuDir = review）。
 *
 * 口径：
 * - 列表 status 为空 = 仅待审核（SUBMITTED，后端默认）；ALL = 全部状态；其余按枚举精确过滤；
 * - 通过 / 驳回 / 退回修改共用「审核」对话框：动作单选默认通过；驳回与退回必须填写意见；
 * - 仅 SUBMITTED 单据展示审核动作按钮，并按 review:confirm / review:reject / review:return 权限码显隐；
 * - 详情与预约同构（含 guests / requirements / reviews）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:review:list',
  query: 'gad:visitor:review:query',
  confirm: 'gad:visitor:review:confirm',
  reject: 'gad:visitor:review:reject',
  return: 'gad:visitor:review:return'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function statusLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_APPOINTMENT_STATUS_LABELS[value as VisitorAppointmentStatus] ?? value
}

function typeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_APPOINTMENT_TYPE_LABELS[value as VisitorAppointmentType] ?? value
}

function sourceTypeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_SOURCE_TYPE_LABELS[value as VisitorSourceType] ?? value
}

function confirmResultLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_CONFIRM_RESULT_LABELS[value as VisitorConfirmResult] ?? value
}

function requirementTypeLabel(value?: string): string {
  if (!value) return '—'
  return VISITOR_REQUIREMENT_TYPE_LABELS[value as VisitorRequirementType] ?? value
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<VisitorReviewVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  status: '',
  appointmentType: '' as VisitorAppointmentType | '',
  hostEmployeeId: '',
  dateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法查询来访审核')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有来访审核查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVisitorReviews({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      // 空串不传 = 后端默认仅待审核（SUBMITTED）；ALL 原样传 = 全部
      status: query.status || undefined,
      appointmentType: query.appointmentType || undefined,
      hostEmployeeId: query.hostEmployeeId.trim() || undefined,
      dateFrom: query.dateRange?.[0],
      dateTo: query.dateRange?.[1]
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.keyword = ''
  query.status = ''
  query.appointmentType = ''
  query.hostEmployeeId = ''
  query.dateRange = null
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 审核对话框（通过 / 驳回 / 退回修改）

const reviewVisible = ref(false)
const reviewTarget = ref<VisitorReviewVO | null>(null)
const reviewSaving = ref(false)
const reviewForm = reactive({
  action: 'confirm' as VisitorReviewAction,
  comment: ''
})

function openReview(row: VisitorReviewVO, action: VisitorReviewAction): void {
  reviewTarget.value = row
  reviewForm.action = action
  reviewForm.comment = ''
  reviewVisible.value = true
}

async function handleReviewSubmit(): Promise<void> {
  if (reviewSaving.value) return
  const target = reviewTarget.value
  if (!target) return
  if (target.version === undefined || target.version === null) {
    ElMessage.warning('缺少版本号，请刷新后重试')
    return
  }
  const version = target.version
  const comment = reviewForm.comment.trim()
  if (reviewForm.action !== 'confirm' && comment === '') {
    ElMessage.warning('驳回或退回修改时必须填写审核意见')
    return
  }
  reviewSaving.value = true
  try {
    const params = {
      companyId: companyKey.value,
      version,
      comment: comment || undefined
    }
    if (reviewForm.action === 'confirm') {
      await confirmVisitorReview(target.id, params)
      ElMessage.success('审核已通过')
    } else if (reviewForm.action === 'reject') {
      await rejectVisitorReview(target.id, params)
      ElMessage.success('已驳回')
    } else {
      await returnVisitorReview(target.id, params)
      ElMessage.success('已退回修改')
    }
    reviewVisible.value = false
    await getList()
    if (detailVisible.value && detail.value?.id === target.id) {
      await loadDetail(target.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
    await getList()
  } finally {
    reviewSaving.value = false
  }
}

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<VisitorReviewVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(id: string): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法加载详情')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const loaded = await getVisitorReview(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = loaded
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function openDetail(id: string): void {
  detail.value = null
  detailVisible.value = true
  void loadDetail(id)
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container gadget-visitor-review">

    <!-- 搜索卡 -->
    <el-card shadow="never" class="vr__card">
      <el-form :inline="true" :model="query" class="vr__filters" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="单号 / 主题 / 访客"
            style="width: 170px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" placeholder="待审核（默认）" style="width: 150px">
            <el-option
              v-for="item in VISITOR_REVIEW_STATUS_FILTER_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="预约类型">
          <el-select v-model="query.appointmentType" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="(label, value) in VISITOR_APPOINTMENT_TYPE_LABELS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="被访人">
          <GadRefInput v-model="query.hostEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择被访人" style="width: 140px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="到访日期">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button v-if="checkPermi([PERM.list])" type="primary" icon="Search" @click="handleQuery">
            查询
          </el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 表格卡 -->
    <el-card shadow="never" class="vr__card">
      <div class="vr__toolbar">
        <div class="vr__toolbar-left">
          <span class="vr__muted">状态默认仅看待审核（SUBMITTED），可切换为全部状态。</span>
        </div>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="appointmentNo" label="单号" width="150" show-overflow-tooltip />
        <el-table-column label="来源" width="95" align="center">
          <template #default="scope">
            <el-tag type="info" size="small">{{ sourceTypeLabel(scope.row.sourceType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="visitSubject" label="来访主题" min-width="160" show-overflow-tooltip />
        <el-table-column label="访客姓名" width="100" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.visitorName || '—' }}</template>
        </el-table-column>
        <el-table-column label="访客单位" min-width="140" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.visitorOrgName || '—' }}</template>
        </el-table-column>
        <el-table-column label="来访人数" width="85" align="center">
          <template #default="scope">{{ scope.row.visitorCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="预计到达" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.expectedArrivalAt) }}</template>
        </el-table-column>
        <el-table-column label="预计离开" width="150">
          <template #default="scope">{{ formatDateTime(scope.row.expectedLeaveAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="visitorAppointmentStatusTagType(scope.row.status)" size="small">
              {{ statusLabel(scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="确认结果" width="100" align="center">
          <template #default="scope">
            <el-tag
              v-if="scope.row.confirmResult"
              :type="visitorConfirmResultTagType(scope.row.confirmResult)"
              size="small"
            >
              {{ confirmResultLabel(scope.row.confirmResult) }}
            </el-tag>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
          <template #default="scope">
            <el-button link type="primary" @click="openDetail(scope.row.id)">详情</el-button>
            <el-button
              v-if="checkPermi([PERM.confirm]) && scope.row.status === 'SUBMITTED'"
              link
              type="success"
              @click="openReview(scope.row as VisitorReviewVO, 'confirm')"
            >
              通过
            </el-button>
            <el-button
              v-if="checkPermi([PERM.reject]) && scope.row.status === 'SUBMITTED'"
              link
              type="danger"
              @click="openReview(scope.row as VisitorReviewVO, 'reject')"
            >
              驳回
            </el-button>
            <el-button
              v-if="checkPermi([PERM.return]) && scope.row.status === 'SUBMITTED'"
              link
              type="warning"
              @click="openReview(scope.row as VisitorReviewVO, 'return')"
            >
              退回
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无待审核来访单" />
        </template>
      </el-table>

      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vr__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 审核对话框（通过 / 驳回 / 退回修改） -->
    <el-dialog v-model="reviewVisible" title="来访审核" width="540px" append-to-body>
      <el-descriptions v-if="reviewTarget" :column="2" border size="small" class="vr__review-desc">
        <el-descriptions-item label="单号">{{ reviewTarget.appointmentNo }}</el-descriptions-item>
        <el-descriptions-item label="来源">
          {{ sourceTypeLabel(reviewTarget.sourceType) }}
        </el-descriptions-item>
        <el-descriptions-item label="来访主题" :span="2">
          {{ reviewTarget.visitSubject || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="访客姓名">
          {{ reviewTarget.visitorName || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来访人数">
          {{ reviewTarget.visitorCount ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="预计到达">
          {{ formatDateTime(reviewTarget.expectedArrivalAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="预计离开">
          {{ formatDateTime(reviewTarget.expectedLeaveAt) }}
        </el-descriptions-item>
      </el-descriptions>
      <el-form label-width="90px">
        <el-form-item label="审核动作" required>
          <el-radio-group v-model="reviewForm.action">
            <el-radio value="confirm">通过</el-radio>
            <el-radio value="reject">驳回</el-radio>
            <el-radio value="return">退回修改</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见" :required="reviewForm.action !== 'confirm'">
          <el-input
            v-model="reviewForm.comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            :placeholder="reviewForm.action === 'confirm' ? '选填' : '驳回或退回修改时必填'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewSaving" @click="handleReviewSubmit">提交审核</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="来访审核详情" size="880px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="单号">{{ detail.appointmentNo }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="visitorAppointmentStatusTagType(detail.status)" size="small">
                {{ statusLabel(detail.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="来源">{{ sourceTypeLabel(detail.sourceType) }}</el-descriptions-item>
            <el-descriptions-item label="预约类型">{{ typeLabel(detail.appointmentType) }}</el-descriptions-item>
            <el-descriptions-item label="来访主题" :span="2">
              {{ detail.visitSubject || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="来访目的" :span="2">
              {{ detail.visitPurpose || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="访客姓名">{{ detail.visitorName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客手机">{{ detail.visitorMobile || '—' }}</el-descriptions-item>
            <el-descriptions-item label="访客单位">{{ detail.visitorOrgName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="来访人数">{{ detail.visitorCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="被访人"><GadRefLabel kind="employee" :value="detail.hostEmployeeId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="被访部门"><GadRefLabel kind="department" :value="detail.hostDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="接待部门"><GadRefLabel kind="department" :value="detail.receptionDeptId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="访客档案"><GadRefLabel kind="visitor" :value="detail.visitorId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="预计到达">
              {{ formatDateTime(detail.expectedArrivalAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="预计离开">
              {{ formatDateTime(detail.expectedLeaveAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="来访地点"><GadRefLabel kind="location" :value="detail.visitLocationId" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="入厂门岗">
              <GadRefLabel kind="location" :value="detail.entryGateLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="关联会议">{{ detail.meetingId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">
              {{ formatDateTime(detail.submittedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人"><GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认结果">
              <el-tag
                v-if="detail.confirmResult"
                :type="visitorConfirmResultTagType(detail.confirmResult)"
                size="small"
              >
                {{ confirmResultLabel(detail.confirmResult) }}
              </el-tag>
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="确认意见" :span="2">
              {{ detail.confirmComment || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="取消原因" :span="2">
              {{ detail.cancelReason || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新人"><GadRefLabel kind="person" :value="detail.updatedBy" :company-id="companyKey" /></el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="版本号">{{ detail.version ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          </el-descriptions>

          <div class="vr__section-title">来访人员</div>
          <el-table :data="detail.guests || []" border size="small">
            <el-table-column label="序号" width="60" align="center">
              <template #default="scope">{{ scope.row.guestSequence ?? '—' }}</template>
            </el-table-column>
            <el-table-column label="姓名" width="100" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.guestName || '—' }}</template>
            </el-table-column>
            <el-table-column label="手机号" width="120">
              <template #default="scope">{{ scope.row.mobile || '—' }}</template>
            </el-table-column>
            <el-table-column label="所属单位" min-width="140" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.organizationName || '—' }}</template>
            </el-table-column>
            <el-table-column label="证件类型" width="100">
              <template #default="scope">{{ scope.row.identityType || '—' }}</template>
            </el-table-column>
            <el-table-column label="主要联系人" width="90" align="center">
              <template #default="scope">
                <el-tag v-if="scope.row.isPrimaryContact" type="success" size="small">是</el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
            <el-table-column label="核验状态" width="90">
              <template #default="scope">{{ scope.row.checkStatus || '—' }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="100" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.remark || '—' }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无来访人员" />
            </template>
          </el-table>

          <div class="vr__section-title">接待要求</div>
          <el-table :data="detail.requirements || []" border size="small">
            <el-table-column label="要求类型" width="90">
              <template #default="scope">{{ requirementTypeLabel(scope.row.requirementType) }}</template>
            </el-table-column>
            <el-table-column label="要求说明" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.requirementDesc || '—' }}</template>
            </el-table-column>
            <el-table-column label="要求时间" width="150">
              <template #default="scope">{{ formatDateTime(scope.row.requiredAt) }}</template>
            </el-table-column>
            <el-table-column label="地点" width="100">
              <template #default="scope"><GadRefLabel kind="location" :value="scope.row.locationId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="scope">{{ scope.row.status || '—' }}</template>
            </el-table-column>
            <el-table-column label="执行人" width="100">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.assignedTo" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="结果说明" min-width="120" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.resultNote || '—' }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无接待要求" />
            </template>
          </el-table>

          <div class="vr__section-title">审核记录</div>
          <el-table :data="detail.reviews || []" border size="small">
            <el-table-column label="审核结果" width="100">
              <template #default="scope">
                <el-tag :type="visitorConfirmResultTagType(scope.row.reviewResult)" size="small">
                  {{ confirmResultLabel(scope.row.reviewResult) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="审核意见" min-width="180" show-overflow-tooltip>
              <template #default="scope">{{ scope.row.reviewComment || '—' }}</template>
            </el-table-column>
            <el-table-column label="审核人" width="110">
              <template #default="scope"><GadRefLabel kind="person" :value="scope.row.reviewerId" :company-id="companyKey" /></template>
            </el-table-column>
            <el-table-column label="审核时间" width="150">
              <template #default="scope">{{ formatDateTime(scope.row.reviewedAt) }}</template>
            </el-table-column>
            <template #empty>
              <el-empty :image-size="60" description="暂无审核记录" />
            </template>
          </el-table>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.gadget-visitor-review {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vr__card {
  margin-bottom: 0;
}

.vr__alert {
  margin-top: 0;
  margin-bottom: 0;
}

.vr__filters {
  margin-top: 0;
}

.vr__toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.vr__toolbar-left {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vr__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 32px;
}

.vr__pagination {
  margin-top: 8px;
  justify-content: flex-end;
}

.vr__section-title {
  font-weight: 600;
  margin: 14px 0 8px;
}

.vr__review-desc {
  margin-bottom: 12px;
}
</style>
