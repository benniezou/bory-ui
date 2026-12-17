<script setup lang="ts">
import { computed } from 'vue'

import type { GadFileStatus } from '@/types/gad/common/file'

const props = defineProps<{
  status: GadFileStatus
}>()

const STATUS_META: Record<
  GadFileStatus,
  { label: string; type: 'primary' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  UPLOADING: { label: '上传中', type: 'primary' },
  TEMPORARY: { label: '待绑定', type: 'warning' },
  BOUND: { label: '已绑定', type: 'success' },
  FAILED: { label: '失败', type: 'danger' },
  EXPIRED: { label: '已过期', type: 'info' }
}

const meta = computed(
  () =>
    STATUS_META[props.status as GadFileStatus] ?? {
      label: props.status,
      type: 'info' as const
    }
)
</script>

<template>
  <el-tag :type="meta.type" effect="plain" size="small">{{ meta.label }}</el-tag>
</template>
