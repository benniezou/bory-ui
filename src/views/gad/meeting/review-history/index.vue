<script setup name="GadMeetingReviewHistory" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { listReviewHistories } from '@/api/gad/meeting/review-history'
import {
  REVIEW_BUSINESS_TYPE_OPTIONS,
  REVIEW_RESULT_OPTIONS,
  reviewBusinessTypeLabel,
  reviewResultLabel,
  reviewResultTagType,
  type ReviewHistoryVO
} from '@/types/gad/meeting/review-history'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 审批/复核历史页（菜单组件 gad/meeting/review-history/index）。
 *
 * - 只读查询，按公司隔离；按业务ID查询时必须指定业务类型；
 * - 返回非分页全量列表，按业务类型、业务ID、审核轮次、审核时间排序；
 * - 展示每条审核的轮次、结果、审核人与审核意见。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:review:list'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

const loading = ref(false)
const rows = ref<ReviewHistoryVO[]>([])

const query = reactive({
  businessType: '',
  businessId: ''
})

let listRequestSeq = 0

async function getList(notifyInvalid = true): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    return
  }
  const businessId = query.businessId.trim()
  if (businessId !== '' && query.businessType === '') {
    rows.value = []
    if (notifyInvalid) {
      ElMessage.warning('按业务ID查询审核历史时必须指定业务类型')
    }
    return
  }
  if (businessId !== '' && !isPositiveId(businessId)) {
    ElMessage.warning('业务ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listReviewHistories({
      companyId: companyKey.value,
      businessType: query.businessType || undefined,
      businessId: businessId || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  void getList(true)
}

function resetQuery(): void {
  query.businessType = ''
  query.businessId = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
}

// ---------------------------------------------------------------- 审核意见详情

const detailVisible = ref(false)
const detailRow = ref<ReviewHistoryVO | null>(null)

function openDetail(row: ReviewHistoryVO): void {
  detailRow.value = row
  detailVisible.value = true
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRow.value = null
  }
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detailRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  if (value === '') return
  void getList(false)
})

onMounted(() => {
  void getList(false)
})
</script>

<template>
  <div class="review-history-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="review-history-page__alert"
      title="缺少公司上下文：审核历史按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="review-history-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="业务类型">
          <el-select v-model="query.businessType" clearable placeholder="全部" style="width: 220px">
            <el-option
              v-for="item in REVIEW_BUSINESS_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务ID">
          <el-input
            v-model="query.businessId"
            clearable
            maxlength="19"
            placeholder="需同时选择业务类型"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="review-history-page__toolbar">
          <span class="review-history-page__title">会议审核历史</span>
          <span class="review-history-page__count">共 {{ rows.length }} 条（非分页全量列表）</span>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="review-history-page__tip"
        title="按业务ID查询审核历史时必须指定业务类型；不填业务ID时按业务类型返回当前公司下的全部审核记录。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无审核历史"
      >
        <el-table-column label="业务类型" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            {{ reviewBusinessTypeLabel(row.businessType) }}
          </template>
        </el-table-column>
        <el-table-column label="业务ID" prop="businessId" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.businessId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="审核轮次" prop="reviewSequence" width="100" align="center">
          <template #default="{ row }">
            {{ row.reviewSequence ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="审核结果" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="reviewResultTagType(row.reviewResult)" size="small">
              {{ reviewResultLabel(row.reviewResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="审核人ID" prop="reviewerId" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.reviewerId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="审核意见" prop="reviewComment" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.reviewComment || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="审核时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.reviewedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">
              查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-drawer
      :model-value="detailVisible"
      title="审核记录详情"
      size="680px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-if="detailRow" class="review-history-detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="记录ID">
            {{ detailRow.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detailRow.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="业务类型">
            {{ reviewBusinessTypeLabel(detailRow.businessType) }}
          </el-descriptions-item>
          <el-descriptions-item label="业务ID">
            {{ detailRow.businessId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审核轮次">
            {{ detailRow.reviewSequence ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审核结果">
            <el-tag :type="reviewResultTagType(detailRow.reviewResult)" size="small">
              {{ reviewResultLabel(detailRow.reviewResult) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="审核人ID">
            {{ detailRow.reviewerId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审核时间">
            {{ formatDateTime(detailRow.reviewedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="附件关联ID">
            {{ detailRow.attachmentRelationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detailRow.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="审核意见" :span="2">
            <span class="review-history-detail__comment">
              {{ detailRow.reviewComment || '—' }}
            </span>
          </el-descriptions-item>
        </el-descriptions>
      </div>
      <el-empty v-else :image-size="72" description="暂无审核记录" />

      <template #footer>
        <div class="review-history-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.review-history-page__alert {
  margin-bottom: 12px;
}

.review-history-page__filter {
  margin-bottom: 12px;
}

.review-history-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.review-history-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.review-history-page__title {
  font-size: 15px;
  font-weight: 600;
}

.review-history-page__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.review-history-page__tip {
  margin-bottom: 12px;
}

.review-history-detail__comment {
  white-space: pre-wrap;
  word-break: break-word;
}

.review-history-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
