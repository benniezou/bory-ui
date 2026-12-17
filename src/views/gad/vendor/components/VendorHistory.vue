<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { ref, watch } from 'vue'

import { listVendorHistory } from '@/api/gad/vendor/vendor'
import type { VendorHistoryItem } from '@/types/gad/vendor/vendor'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime, actionTagType } from '@/utils/gad/common/display'
import { vendorStatusName } from '@/utils/gad/vendor/vendor-history'

/**
 * 服务商操作历史（GAD-FE-04.4.7.5）。
 *
 * 只消费后端追加式审计记录，不根据当前状态拼历史。
 * 时间格式与动作标签色走 `utils/gad/common/display` 的统一口径。
 */
const props = defineProps<{
  vendorId: string
  companyId: string
}>()

const loading = ref(false)
const rows = ref<VendorHistoryItem[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const errorMessage = ref('')

let requestSeq = 0

async function loadHistory(): Promise<void> {
  if (props.vendorId === '' || props.companyId === '') return

  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await listVendorHistory(props.vendorId, props.companyId, {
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
  () => [props.vendorId, props.companyId],
  () => {
    pageNum.value = 1
    rows.value = []
    total.value = 0
    errorMessage.value = ''
    requestSeq += 1
    void loadHistory()
  },
  { immediate: true }
)
</script>

<template>
  <el-card shadow="never" class="history-card">
    <template #header>
      <strong>操作历史</strong>
    </template>

    <div v-loading="loading">
      <el-empty
        v-if="!loading && errorMessage === '' && rows.length === 0"
        :image-size="64"
        description="暂无操作历史"
      />
      <el-empty v-else-if="!loading && errorMessage !== ''" :image-size="64" :description="errorMessage">
        <el-button size="small" @click="loadHistory">重试</el-button>
      </el-empty>

      <el-timeline v-else>
        <el-timeline-item
          v-for="item in rows"
          :key="item.id"
          :timestamp="formatDateTime(item.operatedAt)"
          placement="top"
          :type="actionTagType(item.actionType)"
        >
          <div class="history-card__item">
            <div class="history-card__title">
              <el-tag size="small" :type="actionTagType(item.actionType)">
                {{ item.actionLabel || item.actionType }}
              </el-tag>
              <span class="history-card__meta">
                <template v-if="item.operatorName">{{ item.operatorName }}</template><GadRefLabel v-else kind="person" :value="item.operatorId" />
              </span>
            </div>
            <p v-if="item.beforeStatus || item.afterStatus" class="history-card__line">
              状态：{{ vendorStatusName(item.beforeStatus) }} →
              {{ vendorStatusName(item.afterStatus) }}
            </p>
            <p v-if="item.reason" class="history-card__line">原因：{{ item.reason }}</p>
            <p v-if="item.remark" class="history-card__line">备注：{{ item.remark }}</p>
          </div>
        </el-timeline-item>
      </el-timeline>

      <div v-if="total > 0" class="history-card__pagination">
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
  </el-card>
</template>

<style scoped>
.history-card {
  margin-bottom: 12px;
}

.history-card__item {
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.history-card__title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.history-card__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history-card__line {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.history-card__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
