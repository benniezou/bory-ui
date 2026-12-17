<script setup lang="ts" name="ProjectSelect">
/**
 * 项目选择器（远程搜索，按项目名称过滤）
 * 用法：<ProjectSelect v-model="projectId" :status="'ACTIVE'" />
 */
import type { PmProject } from '@/types/api/pm/project'
import { listProject } from '@/api/pm/project'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    placeholder?: string
    /** 仅查询指定状态的项目 */
    status?: string
    disabled?: boolean
    clearable?: boolean
    /** 是否默认加载首屏候选 */
    autoLoad?: boolean
  }>(),
  {
    modelValue: undefined,
    placeholder: '按项目编号/名称搜索',
    status: undefined,
    disabled: false,
    clearable: true,
    autoLoad: true,
  },
)

const emit = defineEmits<{ (e: 'update:modelValue', value?: string): void }>()

const options = ref<PmProject[]>([])
const loading = ref(false)

function label(item: PmProject): string {
  return [item.projectNo, item.projectName].filter(Boolean).join(' - ')
}

function load(keyword?: string) {
  loading.value = true
  listProject({ pageNum: 1, pageSize: 50, projectName: keyword || undefined, status: props.status })
    .then((res) => {
      options.value = res.rows || []
    })
    .finally(() => {
      loading.value = false
    })
}

if (props.autoLoad) load()

defineExpose({ load })
</script>

<template>
  <el-select
    :model-value="modelValue"
    filterable
    remote
    :remote-method="load"
    :loading="loading"
    :placeholder="placeholder"
    :disabled="disabled"
    :clearable="clearable"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option v-for="item in options" :key="item.id!" :label="label(item)" :value="item.id!" />
  </el-select>
</template>
