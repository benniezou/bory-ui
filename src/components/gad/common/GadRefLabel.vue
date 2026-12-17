<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { GadRefKind } from '@/api/gad/common/ref-label'
import { resolveGadRefLabel } from '@/api/gad/common/ref-label'

const props = withDefaults(
  defineProps<{
    kind: GadRefKind
    value?: string | number | null
    companyId?: string | number | null
    emptyText?: string
  }>(),
  {
    value: '',
    companyId: '',
    emptyText: '—'
  }
)

const resolved = ref<string | null>(null)
const loading = ref(false)
let sequence = 0

const normalized = computed(() => {
  const value = props.value
  if (value === null || value === undefined) return ''
  return String(value).trim()
})

const display = computed(() => {
  if (normalized.value === '') return props.emptyText
  if (resolved.value) return resolved.value
  if (loading.value) return '…'
  return normalized.value
})

async function resolve(): Promise<void> {
  const current = normalized.value
  const seq = ++sequence
  if (current === '') {
    resolved.value = null
    loading.value = false
    return
  }
  resolved.value = null
  loading.value = true
  const label = await resolveGadRefLabel(props.kind, current, props.companyId)
  if (seq !== sequence) return
  resolved.value = label
  loading.value = false
}

watch(
  () => [props.kind, props.value, props.companyId] as const,
  () => {
    void resolve()
  },
  { immediate: true }
)
</script>

<template>
  <span class="gad-ref-label">{{ display }}</span>
</template>

<style scoped>
.gad-ref-label {
  word-break: break-all;
}
</style>
