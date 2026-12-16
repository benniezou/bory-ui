<script setup lang="ts">
import type { VendorBlocker } from '@/types/gad/vendor/vendor'

/**
 * 当前业务限制（详情页只读卡片，GAD-FE-04.4.7.5）。
 *
 * 与动作对话框里的 `VendorActionCheck.vue` 分开：
 * 那个是执行前的前置检查结果（带 blockers/warnings、loading），
 * 这里是详情页常驻卡片，纯展示当前限制。
 *
 * 后端 blocker 模型只有 `code / message / relatedBusiness*`，没有 severity，
 * 所以这里按「阻止」统一呈现，不自造级别。
 */
const props = withDefaults(
  defineProps<{
    blockers?: VendorBlocker[]
  }>(),
  {
    blockers: () => []
  }
)
</script>

<template>
  <el-card v-if="props.blockers.length > 0" shadow="never" class="blocker-card">
    <template #header>
      <div class="blocker-card__title">
        <strong>当前业务限制</strong>
        <el-tag type="warning" size="small">{{ props.blockers.length }} 项</el-tag>
      </div>
    </template>

    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="存在未处理事项，相关操作会被后端拒绝；以下内容由后端返回，前端不推断。"
    />

    <el-table :data="props.blockers" row-key="code" border size="small" class="blocker-card__table">
      <el-table-column prop="code" label="代码" width="200" show-overflow-tooltip />
      <el-table-column prop="message" label="限制事项" min-width="260" show-overflow-tooltip />
      <el-table-column label="关联单据" min-width="180">
        <template #default="{ row }">
          {{ row.relatedBusinessNo || row.relatedBusinessId || '—' }}
        </template>
      </el-table-column>
    </el-table>
  </el-card>
</template>

<style scoped>
.blocker-card {
  margin-bottom: 12px;
}

.blocker-card__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.blocker-card__table {
  margin-top: 12px;
}
</style>
