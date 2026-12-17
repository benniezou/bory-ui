<script setup name="GadMeetingAttendeeHistory" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { listAttendeeHistories } from '@/api/gad/meeting/attendee-history'
import {
  ATTENDEE_HISTORY_CHANGE_TYPE_OPTIONS,
  attendeeHistoryChangeTypeLabel,
  attendeeHistoryChangeTypeTagType,
  formatAttendeeSnapshot,
  type AttendeeHistoryVO
} from '@/types/gad/meeting/attendee-history'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 参会人员变更历史页（菜单组件 gad/meeting/attendee-history/index）。
 *
 * - 只读查询，按公司隔离；后端要求必须指定会议ID或参会人员ID之一；
 * - 返回非分页全量列表，按操作时间、ID 升序；
 * - 展示变更前后快照、变更原因与操作人。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:attendee-history:list'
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
const rows = ref<AttendeeHistoryVO[]>([])

const query = reactive({
  meetingId: '',
  attendeeId: '',
  changeType: ''
})

let listRequestSeq = 0

async function getList(notifyMissing = true): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    return
  }
  const meetingId = query.meetingId.trim()
  const attendeeId = query.attendeeId.trim()
  if (meetingId === '' && attendeeId === '') {
    rows.value = []
    if (notifyMissing) {
      ElMessage.warning('查询参会人员变更历史时必须指定会议ID或参会人员ID')
    }
    return
  }
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  if (attendeeId !== '' && !isPositiveId(attendeeId)) {
    ElMessage.warning('参会人员ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listAttendeeHistories({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      attendeeId: attendeeId || undefined,
      changeType: query.changeType || undefined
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
  query.meetingId = ''
  query.attendeeId = ''
  query.changeType = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
}

// ---------------------------------------------------------------- 变更快照详情

const detailVisible = ref(false)
const detailRow = ref<AttendeeHistoryVO | null>(null)

function openDetail(row: AttendeeHistoryVO): void {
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
  <div class="att-history-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="att-history-page__alert"
      title="缺少公司上下文：参会人员变更历史按公司隔离，请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="att-history-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="与参会人员ID至少填一项"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="参会人员ID">
          <el-input
            v-model="query.attendeeId"
            clearable
            maxlength="19"
            placeholder="与会议ID至少填一项"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="变更类型">
          <el-select v-model="query.changeType" clearable placeholder="全部" style="width: 220px">
            <el-option
              v-for="item in ATTENDEE_HISTORY_CHANGE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="att-history-page__toolbar">
          <span class="att-history-page__title">参会人员变更历史</span>
          <span class="att-history-page__count">共 {{ rows.length }} 条（非分页全量列表）</span>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="att-history-page__tip"
        title="查询参会人员变更历史时必须指定会议ID或参会人员ID；两者同时指定时后端会校验参会人员归属该会议。"
      />

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="请填写会议ID或参会人员ID后查询"
      >
        <el-table-column label="变更类型" width="140" align="center">
          <template #default="{ row }">
            <el-tag :type="attendeeHistoryChangeTypeTagType(row.changeType)" size="small">
              {{ attendeeHistoryChangeTypeLabel(row.changeType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="参会人员ID" prop="attendeeId" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.attendeeId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="变更原因" prop="changeReason" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.changeReason || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作人ID" prop="operatorId" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.operatorId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.operatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">
              查看快照
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-drawer
      :model-value="detailVisible"
      title="参会人员变更快照"
      size="760px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-if="detailRow" class="att-history-detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="记录ID">
            {{ detailRow.id || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="变更类型">
            <el-tag :type="attendeeHistoryChangeTypeTagType(detailRow.changeType)" size="small">
              {{ attendeeHistoryChangeTypeLabel(detailRow.changeType) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="会议ID">
            {{ detailRow.meetingId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="参会人员ID">
            {{ detailRow.attendeeId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作人ID">
            {{ detailRow.operatorId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="操作时间">
            {{ formatDateTime(detailRow.operatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detailRow.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="变更原因">
            {{ detailRow.changeReason || '—' }}
          </el-descriptions-item>
        </el-descriptions>

        <h4 class="att-history-detail__title">变更前快照</h4>
        <pre class="att-history-detail__pre">{{ formatAttendeeSnapshot(detailRow.beforeSnapshot) }}</pre>

        <h4 class="att-history-detail__title">变更后快照</h4>
        <pre class="att-history-detail__pre">{{ formatAttendeeSnapshot(detailRow.afterSnapshot) }}</pre>
      </div>
      <el-empty v-else :image-size="72" description="暂无快照数据" />

      <template #footer>
        <div class="att-history-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.att-history-page__alert {
  margin-bottom: 12px;
}

.att-history-page__filter {
  margin-bottom: 12px;
}

.att-history-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.att-history-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.att-history-page__title {
  font-size: 15px;
  font-weight: 600;
}

.att-history-page__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.att-history-page__tip {
  margin-bottom: 12px;
}

.att-history-detail__title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.att-history-detail__pre {
  margin: 0;
  padding: 12px;
  max-height: 260px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}

.att-history-detail__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
