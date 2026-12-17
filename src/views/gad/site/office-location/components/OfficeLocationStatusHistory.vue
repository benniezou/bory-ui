<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { ref, watch } from 'vue'

import { listOfficeLocationStatusHistory } from '@/api/gad/site/office-location'
import type { OfficeLocationHistoryItem } from '@/types/gad/site/office-location'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import {
  formatOfficeLocationDateTime,
  officeLocationStatusLabel
} from '../office-location-view'

/**
 * 办公场所状态变更历史（GAD-FE-04.4.6.5）。
 *
 * 与「操作历史」分开成独立组件，原因有两点：
 * 1. 只有状态变化才允许出现在这里，普通编辑、附件变动不能混进来；
 * 2. 状态历史将来可能由独立审计表提供，页面只依赖本组件，不依赖具体数据来源。
 *
 * 当前后端没有 `/status-history` 端点，API 层用 `historyType=STATUS` 请求
 * `/histories` 并在必要时兜底过滤；一旦兜底生效，页面必须明确提示
 * 「总数按当前页过滤结果统计」，不能让用户以为这是精确分页。
 */
const props = defineProps<{
  officeLocationId: string
  companyId: string
}>()

const rows = ref<OfficeLocationHistoryItem[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const errorMessage = ref('')
const approximatedTotal = ref(false)

let requestSeq = 0

async function loadStatusHistory(): Promise<void> {
  if (props.officeLocationId === '' || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await listOfficeLocationStatusHistory(props.officeLocationId, props.companyId, {
      pageNum: pageNum.value,
      pageSize: pageSize.value
    })
    if (seq !== requestSeq) return
    rows.value = result.rows
    total.value = result.total
    approximatedTotal.value = !result.backendFiltered
  } catch (error) {
    if (seq !== requestSeq) return
    rows.value = []
    total.value = 0
    approximatedTotal.value = false
    errorMessage.value = normalizeError(error).message
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function onPageChange(page: number): void {
  pageNum.value = page
  void loadStatusHistory()
}

function onSizeChange(size: number): void {
  pageSize.value = size
  pageNum.value = 1
  void loadStatusHistory()
}

watch(
  () => [props.officeLocationId, props.companyId],
  () => {
    pageNum.value = 1
    rows.value = []
    total.value = 0
    errorMessage.value = ''
    approximatedTotal.value = false
    requestSeq += 1
    void loadStatusHistory()
  },
  { immediate: true }
)
</script>

<template>
  <div v-loading="loading" class="status-history">
    <el-alert
      v-if="approximatedTotal"
      type="info"
      :closable="false"
      show-icon
      title="状态历史按当前页过滤统计"
      description="后端暂未提供状态历史过滤参数，本表从操作历史中提取状态变更；总数不等于状态变更的真实总数，后端补充过滤后自动恢复精确分页。"
      class="status-history__alert"
    />

    <el-empty
      v-if="!loading && errorMessage === '' && rows.length === 0"
      :image-size="72"
      description="暂无状态变更记录"
    />

    <el-empty
      v-else-if="!loading && errorMessage !== ''"
      :image-size="72"
      :description="errorMessage"
    >
      <el-button size="small" @click="loadStatusHistory">重试</el-button>
    </el-empty>

    <el-table v-else :data="rows" border size="small" empty-text="暂无状态变更记录">
      <el-table-column label="变更时间" width="170">
        <template #default="{ row }">
          {{ formatOfficeLocationDateTime(row.operatedAt) }}
        </template>
      </el-table-column>
      <el-table-column label="变更前" width="100">
        <template #default="{ row }">
          {{ officeLocationStatusLabel(row.beforeStatus) }}
        </template>
      </el-table-column>
      <el-table-column label="变更后" width="100">
        <template #default="{ row }">
          {{ officeLocationStatusLabel(row.afterStatus) }}
        </template>
      </el-table-column>
      <el-table-column label="动作" min-width="120">
        <template #default="{ row }">
          {{ row.actionLabel || row.actionType }}
        </template>
      </el-table-column>
      <el-table-column label="操作人" min-width="120">
        <template #default="{ row }">
          <template v-if="row.operatorName">{{ row.operatorName }}</template><GadRefLabel v-else kind="person" :value="row.operatorId" />
        </template>
      </el-table-column>
      <el-table-column prop="reason" label="变更原因" min-width="200" show-overflow-tooltip />
    </el-table>

    <div v-if="total > 0" class="status-history__pagination">
      <el-pagination
        :current-page="pageNum"
        :page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        small
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </div>
  </div>
</template>

<style scoped>
.status-history__alert {
  margin-bottom: 12px;
}

.status-history__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
