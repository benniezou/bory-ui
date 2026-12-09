<template>
  <dict-tag v-if="options && options.length" :options="options" :value="value" />
  <el-tag v-else-if="value" disable-transitions type="info">{{ value }}</el-tag>
  <span v-else class="qm-status-empty">-</span>
</template>

<script setup lang="ts" name="QmStatusTag">
interface DictOption {
  label: string
  value: string
  elTagType?: string
  elTagClass?: string
  raw?: Record<string, unknown>
}

defineProps<{
  /** useDict 返回的字典数组 */
  options?: DictOption[]
  /** 当前状态值 */
  value?: string
}>()
</script>

<style scoped>
.qm-status-empty {
  color: var(--erp-text-4);
}
</style>
