<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { ref, watch } from 'vue'

import { listVendorStatusHistory } from '@/api/gad/vendor/vendor'
import type { VendorStatusHistoryItem } from '@/types/gad/vendor/vendor'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 服务商状态变更历史（GAD-FE-04.4.7.5）。
 *
 * 后端只有 `/histories`，这里通过 `historyType=STATUS` + 前端兜底过滤派生，
 * `backendFiltered=false` 时必须在页面上标注，否则「总数变少」会被当成丢数据。
 */
const props = defineProps<{
  vendorId: string
  companyId: string
}>()

const loading = ref(false)
const rows = ref<VendorStatusHistoryItem[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const errorMessage = ref('')
const backendFiltered = ref(true)

let requestSeq = 0

async function loadStatusHistory(): Promise<void> {
  if (props.vendorId === '' || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await listVendorStatusHistory(props.vendorId, props.companyId, {
      pageNum: pageNum.value,
      pageSize: pageSize.value
    })
    if (seq !== requestSeq) return
    rows.value = result.rows
    total.value = result.total
    backendFiltered.value = result.backendFiltered
  } catch (error) {
    if (seq !== requestSeq) return
    rows.value = []
    total.value = 0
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
  () => [props.vendorId, props.companyId],
  () => {
    pageNum.value = 1
    rows.value = []
    total.value = 0
    errorMessage.value = ''
    requestSeq += 1
    void loadStatusHistory()
  },
  { immediate: true }
)
</script>

<template>
  <el-card shadow="never" class="status-history">
    <template #header>
      <div class="status-history__header">
        <strong>状态变更历史</strong>
        <el-tag v-if="!backendFiltered" type="warning" size="small">
          后端未按状态过滤，当前为按页派生
        </el-tag>
      </div>
    </template>

    <el-empty
      v-if="!loading && errorMessage !== ''"
      :image-size="64"
      :description="errorMessage"
    >
      <el-button size="small" @click="loadStatusHistory">重试</el-button>
    </el-empty>

    <template v-else>
      <el-table v-loading="loading" :data="rows" row-key="id" border size="small">
        <el-table-column label="原状态" min-width="110">
          <template #default="{ row }">
            {{ row.fromStatusName || '新建' }}
          </template>
        </el-table-column>
        <el-table-column label="新状态" min-width="110">
          <template #default="{ row }">
            {{ row.toStatusName }}
          </template>
        </el-table-column>
        <el-table-column prop="reason" label="变更原因" min-width="200" show-overflow-tooltip />
        <el-table-column label="操作人" width="140">
          <template #default="{ row }">
            <template v-if="row.operatorName">{{ row.operatorName }}</template><GadRefLabel v-else kind="person" :value="row.operatorId" />
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.operatedAt) }}
          </template>
        </el-table-column>

        <template #empty>
          <el-empty :image-size="64" description="暂无状态变更记录" />
        </template>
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
    </template>
  </el-card>
</template>

<style scoped>
.status-history {
  margin-bottom: 12px;
}

.status-history__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.status-history__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
