import { computed, onUnmounted, ref, watch, type Ref } from 'vue'

import type { Id, SelectOption, SelectQuery } from '@/types/gad/common/selector'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

export interface RemoteSelectLoader {
  search: (query: SelectQuery, signal?: AbortSignal) => Promise<SelectOption[]>
  /**
   * 按 ID 回显。后端没有公开的“按 ID 查选项”接口时返回 null 即可，
   * 调用方用 fallbackLabel / 详情里的名称兜底，不能伪造一条有效选项。
   */
  loadSelected: (
    id: Id,
    companyId?: Id,
    signal?: AbortSignal
  ) => Promise<SelectOption | null>
}

export interface UseRemoteSelectOptions {
  modelValue: Ref<Id | Id[] | null | undefined>
  companyId?: Ref<Id | undefined>
  multiple?: boolean
  loader: RemoteSelectLoader
  /** 附加查询过滤条件（如地点 V2 领域/用途/物理类型） */
  filters?: Ref<SelectQuery | undefined>
}

function mergeOptions(
  current: SelectOption[],
  incoming: SelectOption[]
): SelectOption[] {
  const map = new Map(current.map((item) => [item.id, item]))
  incoming.forEach((item) => {
    map.set(item.id, item)
  })
  return Array.from(map.values())
}

/**
 * GAD 远程选择器核心逻辑。
 *
 * 请求序列号是防止旧结果覆盖新结果的最终保护；AbortController 只是尽量省流量，
 * 底层 request 不传 signal 时也不会产生竞态。
 */
export function useRemoteSelect(options: UseRemoteSelectOptions) {
  const keyword = ref('')
  const optionsList = ref<SelectOption[]>([])
  const selectedOptions = ref<SelectOption[]>([])
  const unresolvedIds = ref<Id[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  let searchSequence = 0
  let selectedSequence = 0
  let searchController: AbortController | null = null
  let selectedController: AbortController | null = null

  const companyId = computed(() => options.companyId?.value)

  const normalizedValue = computed<Id[]>(() => {
    const value = options.modelValue.value
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    }
    return typeof value === 'string' && value.length > 0 ? [value] : []
  })

  const selectedLabel = computed<string[]>(() => {
    const selectedMap = new Map(selectedOptions.value.map((item: SelectOption) => [item.id, item.label]))
    return normalizedValue.value.map((id: Id) => selectedMap.get(id) ?? id)
  })

  const hasUnresolvedSelection = computed(() => unresolvedIds.value.length > 0)

  async function search(): Promise<void> {
    const sequence = ++searchSequence
    searchController?.abort()
    searchController = new AbortController()
    loading.value = true
    error.value = null

    try {
      const filters = options.filters?.value ?? {}
      const result = await options.loader.search(
        {
          ...filters,
          keyword: keyword.value.trim(),
          companyId: companyId.value,
          pageNum: 1,
          pageSize: 30,
          includeDisabled: false
        },
        searchController.signal
      )
      if (sequence !== searchSequence) return
      optionsList.value = mergeOptions(selectedOptions.value, result)
    } catch (cause) {
      if (sequence !== searchSequence) return
      if (cause instanceof Error && cause.name === 'AbortError') return
      error.value = normalizeError(cause).message || '选项加载失败，请重试'
      optionsList.value = selectedOptions.value.slice()
    } finally {
      if (sequence === searchSequence) loading.value = false
    }
  }

  async function loadSelected(): Promise<void> {
    const sequence = ++selectedSequence
    selectedController?.abort()
    selectedController = new AbortController()
    const ids = normalizedValue.value

    if (ids.length === 0) {
      selectedOptions.value = []
      unresolvedIds.value = []
      return
    }

    try {
      const results = await Promise.all(
        ids.map((id: Id) =>
          options.loader.loadSelected(id, companyId.value, selectedController?.signal)
        )
      )
      if (sequence !== selectedSequence) return

      const loaded = results.filter((item): item is SelectOption => item !== null)
      selectedOptions.value = loaded
      unresolvedIds.value = ids.filter(
        (id: Id) => !loaded.some((item: SelectOption) => item.id === id)
      )
      optionsList.value = mergeOptions(optionsList.value, loaded)
    } catch (cause) {
      if (sequence !== selectedSequence) return
      selectedOptions.value = []
      unresolvedIds.value = ids.slice()
      error.value = normalizeError(cause).message || '已选数据回显失败'
    }
  }

  function reset(): void {
    searchSequence++
    selectedSequence++
    searchController?.abort()
    selectedController?.abort()
    keyword.value = ''
    optionsList.value = []
    selectedOptions.value = []
    unresolvedIds.value = []
    error.value = null
    loading.value = false
  }

  watch(
    normalizedValue,
    () => {
      void loadSelected()
    },
    { immediate: true }
  )

  watch(companyId, () => {
    reset()
    void loadSelected()
    void search()
  })

  watch(
    () => JSON.stringify(options.filters?.value ?? {}),
    () => {
      reset()
      void loadSelected()
      void search()
    }
  )

  onUnmounted(() => {
    searchController?.abort()
    selectedController?.abort()
  })

  return {
    keyword,
    normalizedValue,
    optionsList,
    selectedOptions,
    selectedLabel,
    unresolvedIds,
    hasUnresolvedSelection,
    loading,
    error,
    search,
    loadSelected,
    reset
  }
}
