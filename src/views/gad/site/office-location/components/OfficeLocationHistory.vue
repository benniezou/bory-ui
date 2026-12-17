<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { ref, watch } from 'vue'

import { listOfficeLocationHistory } from '@/api/gad/site/office-location'
import type { OfficeLocationHistoryItem } from '@/types/gad/site/office-location'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import {
  formatOfficeLocationDateTime,
  officeLocationActionTagType,
  officeLocationStatusLabel
} from '../office-location-view'

/**
 * 办公场所操作历史（GAD-FE-04.4.6.5）。
 *
 * 只读后端 `/gad/base/place/{id}/histories` 的追加式记录，不做本地拼装。
 * 请求带序号：切换档案或翻页时，旧的慢请求不允许回写覆盖新结果。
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

let requestSeq = 0

async function loadHistory(): Promise<void> {
  if (props.officeLocationId === '' || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await listOfficeLocationHistory(props.officeLocationId, props.companyId, {
      pageNum: pageNum.value,
      pageSize: pageSize.value
    })
    if (seq !== requestSeq) return
    rows.value = result.rows
    total.value = result.total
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
  void loadHistory()
}

function onSizeChange(size: number): void {
  pageSize.value = size
  pageNum.value = 1
  void loadHistory()
}

watch(
  () => [props.officeLocationId, props.companyId],
  () => {
    pageNum.value = 1
    rows.value = []
    total.value = 0
    errorMessage.value = ''
    // 使在途请求失效：即使旧请求随后返回，也会被序号判定丢弃
    requestSeq += 1
    void loadHistory()
  },
  { immediate: true }
)
</script>

<template>
  <div v-loading="loading" class="history">
    <el-empty
      v-if="!loading && errorMessage === '' && rows.length === 0"
      :image-size="72"
      description="暂无操作历史"
    />

    <el-empty
      v-else-if="!loading && errorMessage !== ''"
      :image-size="72"
      :description="errorMessage"
    >
      <el-button size="small" @click="loadHistory">重试</el-button>
    </el-empty>

    <el-timeline v-else>
      <el-timeline-item
        v-for="item in rows"
        :key="item.id"
        :timestamp="formatOfficeLocationDateTime(item.operatedAt)"
        placement="top"
        :type="officeLocationActionTagType(item.actionType)"
      >
        <div class="history__card">
          <div class="history__heading">
            <el-tag size="small" :type="officeLocationActionTagType(item.actionType)">
              {{ item.actionLabel }}
            </el-tag>
            <span class="history__operator">
              <template v-if="item.operatorName">{{ item.operatorName }}</template><GadRefLabel v-else kind="person" :value="item.operatorId" />
            </span>
            <span v-if="item.remark" class="history__summary">{{ item.remark }}</span>
          </div>
          <p v-if="item.beforeStatus || item.afterStatus" class="history__line">
            状态：{{ officeLocationStatusLabel(item.beforeStatus) }} →
            {{ officeLocationStatusLabel(item.afterStatus) }}
          </p>
          <p v-if="item.reason" class="history__line">原因：{{ item.reason }}</p>
        </div>
      </el-timeline-item>
    </el-timeline>

    <div v-if="total > 0" class="history__pagination">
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
.history__card {
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.history__heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.history__operator,
.history__summary {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history__line {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.history__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
