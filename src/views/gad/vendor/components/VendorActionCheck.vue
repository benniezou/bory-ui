<script setup lang="ts">
import type { VendorBlocker } from '@/types/gad/vendor/vendor'

/**
 * 业务动作前置检查结果（GAD-FE-04.4.7.6）。
 *
 * 规格稿把这块写进 `VendorBlockers.vue`；仓库里原来的同名文件是
 * 动作失败弹窗，已在 GAD-FE-04.4.7.6 删除（动作统一走 check → execute），
 * 这里作为检查结果面板由动作对话框内联使用。
 *
 * 后端 blocker 只有 `code / message / relatedBusiness*`，没有 severity，
 * 所以这里不造「阻止 / 提示」级别，只用 blockers / warnings 两个数组区分。
 */
const props = withDefaults(
  defineProps<{
    blockers?: VendorBlocker[]
    warnings?: VendorBlocker[]
    loading?: boolean
    /** 检查尚未开始时不要显示「未发现阻止事项」，那会误导 */
    checked?: boolean
  }>(),
  {
    blockers: () => [],
    warnings: () => [],
    loading: false,
    checked: false
  }
)
</script>

<template>
  <div v-loading="props.loading" class="action-check">
    <el-alert
      v-if="props.blockers.length > 0"
      type="error"
      :closable="false"
      show-icon
      title="存在阻止事项，当前业务动作不能执行。"
    />
    <el-alert
      v-else-if="props.checked && !props.loading"
      type="success"
      :closable="false"
      show-icon
      title="未发现阻止事项。最终执行仍以服务端重新校验结果为准。"
    />
    <el-alert
      v-else-if="!props.loading"
      type="info"
      :closable="false"
      show-icon
      title="正在等待业务条件检查结果。"
    />

    <el-table
      v-if="props.blockers.length > 0"
      :data="props.blockers"
      row-key="code"
      border
      size="small"
      class="action-check__table"
    >
      <el-table-column prop="code" label="代码" width="180" show-overflow-tooltip />
      <el-table-column prop="message" label="阻止原因" min-width="240" show-overflow-tooltip />
      <el-table-column label="关联单据" min-width="160">
        <template #default="{ row }">
          {{ row.relatedBusinessNo || row.relatedBusinessId || '—' }}
        </template>
      </el-table-column>
    </el-table>

    <template v-if="props.warnings.length > 0">
      <el-divider content-position="left">风险提示</el-divider>

      <el-table :data="props.warnings" row-key="code" border size="small">
        <el-table-column prop="code" label="代码" width="180" show-overflow-tooltip />
        <el-table-column prop="message" label="提示内容" min-width="240" show-overflow-tooltip />
        <el-table-column label="关联单据" min-width="160">
          <template #default="{ row }">
            {{ row.relatedBusinessNo || row.relatedBusinessId || '—' }}
          </template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>

<style scoped>
.action-check {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 40px;
}

.action-check__table {
  margin-top: 4px;
}
</style>
