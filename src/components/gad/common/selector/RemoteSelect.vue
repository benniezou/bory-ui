<script setup lang="ts">
import { computed, toRef, watch } from 'vue'

import type { Id, SelectOption, SelectQuery } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { useRemoteSelect } from '@/composables/gad/common/useRemoteSelect'

/**
 * GAD 通用远程选择器（GAD-FE-04.4.3）。
 *
 * 只负责 UI 和交互：远程搜索、竞态、编辑回显、公司切换清空、失败重试。
 * 具体接口由 loader 注入，组件本身不硬编码任何业务接口路径。
 *
 * 历史值只有 ID、又没有公开的“按 ID 查选项”接口时，会显示 fallbackLabel 或 `ID xxx`，
 * 并标记为 disabled：能看见历史值，但不能把它当成新的有效选项重新选中。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: Id | Id[] | null
    companyId?: Id
    loader: RemoteSelectLoader
    multiple?: boolean
    disabled?: boolean
    clearable?: boolean
    placeholder?: string
    /** 单选编辑回显：只有 ID 时显示的人类可读标签 */
    fallbackLabel?: string
    /** 地点选择器使用树形下拉；普通选择器保持平铺 */
    tree?: boolean
    /** 附加查询过滤条件（由 loaders 翻译为接口参数） */
    filters?: SelectQuery
  }>(),
  {
    multiple: false,
    disabled: false,
    clearable: true,
    placeholder: '请选择',
    fallbackLabel: '',
    tree: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id | Id[] | null]
}>()

const state = useRemoteSelect({
  modelValue: toRef(props, 'modelValue'),
  companyId: toRef(props, 'companyId'),
  multiple: props.multiple,
  loader: props.loader,
  filters: toRef(props, 'filters')
})

const { normalizedValue, optionsList, selectedOptions, loading, error, search } = state

const displayOptions = computed<SelectOption[]>(() => {
  const map = new Map<string, SelectOption>()
  optionsList.value.forEach((item: SelectOption) => map.set(item.id, item))
  selectedOptions.value.forEach((item: SelectOption) => map.set(item.id, item))

  normalizedValue.value.forEach((id: string) => {
    if (map.has(id)) return
    const label =
      props.fallbackLabel.trim() !== '' && normalizedValue.value.length === 1
        ? props.fallbackLabel.trim()
        : `ID ${id}`
    map.set(id, { id, label, disabled: true, fallback: true })
  })

  return Array.from(map.values())
})

function cloneOption(item: SelectOption): SelectOption {
  return {
    ...item,
    children: item.children?.map(cloneOption)
  }
}

/**
 * 地点树：后端若返回 children 就原样用；若只返回 parentId，则在前端组装。
 * 两者都没有时退化为平铺列表，不伪造层级。
 */
const treeOptions = computed<SelectOption[]>(() => {
  const list = displayOptions.value
  if (list.some((item: SelectOption) => Array.isArray(item.children) && item.children.length > 0)) {
    return list
  }

  const map = new Map<string, SelectOption>()
  list.forEach((item: SelectOption) => {
    map.set(item.id, { ...cloneOption(item), children: [] })
  })

  const roots: SelectOption[] = []
  map.forEach((node) => {
    const parent = node.parentId ? map.get(node.parentId) : undefined
    if (parent && parent.id !== node.id) {
      parent.children?.push(node)
    } else {
      roots.push(node)
    }
  })
  return roots
})

const selectValue = computed<string | string[] | undefined>({
  get: () => {
    if (props.multiple) return normalizedValue.value
    return normalizedValue.value[0] ?? undefined
  },
  set: (value: string | string[] | undefined) => {
    if (props.multiple) {
      const list = Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
        : []
      emit('update:modelValue', list)
      return
    }
    const single = Array.isArray(value) ? value[0] : value
    emit('update:modelValue', typeof single === 'string' && single.length > 0 ? single : null)
  }
})

function handleSearch(keyword: string): void {
  state.keyword.value = keyword
  void search()
}

function handleVisibleChange(visible: boolean): void {
  if (visible && (optionsList.value.length === 0 || error.value !== null)) {
    void search()
  }
}

/**
 * 公司切换时父页面应先清空旧业务 ID；组件这里再兜底清一次，
 * 避免旧公司的 ID 跟着新公司一起提交。初始挂载不触发清空。
 */
watch(
  () => props.companyId,
  (value: Id | undefined, oldValue: Id | undefined) => {
    if (oldValue === undefined || value === oldValue) return
    emit('update:modelValue', props.multiple ? [] : null)
  }
)
</script>

<template>
  <div class="gad-remote-select">
    <el-tree-select
      v-if="tree"
    v-model="selectValue"
    :data="treeOptions"
    node-key="id"
    :props="{ label: 'label', children: 'children', disabled: 'disabled' }"
    check-strictly
    filterable
    remote
    :remote-method="handleSearch"
    :loading="loading"
    :disabled="disabled"
    :clearable="clearable"
    :multiple="multiple"
    :placeholder="placeholder"
    style="width: 100%"
    @visible-change="handleVisibleChange"
  >
    <template #empty>
      <div class="gad-remote-select__empty">
        <span v-if="error">{{ error }}</span>
        <span v-else-if="loading">加载中…</span>
        <span v-else>未找到数据</span>
        <el-button v-if="error" link type="primary" size="small" @click="search">
          重试
        </el-button>
      </div>
    </template>
  </el-tree-select>

  <el-select
    v-else
    v-model="selectValue"
    filterable
    remote
    reserve-keyword
    :remote-method="handleSearch"
    :loading="loading"
    :disabled="disabled"
    :clearable="clearable"
    :multiple="multiple"
    collapse-tags
    :placeholder="placeholder"
    style="width: 100%"
    @visible-change="handleVisibleChange"
  >
    <el-option
      v-for="item in displayOptions"
      :key="item.id"
      :label="item.label"
      :value="item.id"
      :disabled="item.disabled"
    />
    <template #empty>
      <div class="gad-remote-select__empty">
        <span v-if="error">{{ error }}</span>
        <span v-else-if="loading">加载中…</span>
        <span v-else>未找到数据</span>
        <el-button v-if="error" link type="primary" size="small" @click="search">
          重试
        </el-button>
      </div>
    </template>
  </el-select>

    <p v-if="error" class="gad-remote-select__error">
      <span>{{ error }}</span>
      <el-button link type="primary" size="small" @click="search">重试</el-button>
    </p>
  </div>
</template>

<style scoped>
.gad-remote-select__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.gad-remote-select__error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}
</style>
