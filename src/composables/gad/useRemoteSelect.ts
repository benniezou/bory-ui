import { computed, onUnmounted, ref, watch, type Ref } from 'vue'

import type { GadId, GadSelectOption, GadSelectQuery } from '@/types/gad/selector'
import { normalizeGadError } from '@/utils/gad/error-normalizer'

export interface GadRemoteSelectLoader {
  search: (query: GadSelectQuery, signal?: AbortSignal) => Promise<GadSelectOption[]>
  /**
   * 按 ID 回显。后端没有公开的“按 ID 查选项”接口时返回 null 即可，
   * 调用方用 fallbackLabel / 详情里的名称兜底，不能伪造一条有效选项。
   */
  loadSelected: (
    id: GadId,
    companyId?: GadId,
    signal?: AbortSignal
  ) => Promise<GadSelectOption | null>
}

export interface UseGadRemoteSelectOptions {
  modelValue: Ref<GadId | GadId[] | null | undefined>
  companyId?: Ref<GadId | undefined>
  multiple?: boolean
  loader: GadRemoteSelectLoader
}

function mergeOptions(
  current: GadSelectOption[],
  incoming: GadSelectOption[]
): GadSelectOption[] {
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
export function useRemoteSelect(options: UseGadRemoteSelectOptions) {
  const keyword = ref('')
  const optionsList = ref<GadSelectOption[]>([])
  const selectedOptions = ref<GadSelectOption[]>([])
  const unresolvedIds = ref<GadId[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  let searchSequence = 0
  let selectedSequence = 0
  let searchController: AbortController | null = null
  let selectedController: AbortController | null = null

  const companyId = computed(() => options.companyId?.value)

  const normalizedValue = computed<GadId[]>(() => {
    const value = options.modelValue.value
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    }
    return typeof value === 'string' && value.length > 0 ? [value] : []
  })

  const selectedLabel = computed<string[]>(() => {
    const selectedMap = new Map(selectedOptions.value.map((item: GadSelectOption) => [item.id, item.label]))
    return normalizedValue.value.map((id: GadId) => selectedMap.get(id) ?? id)
  })

  const hasUnresolvedSelection = computed(() => unresolvedIds.value.length > 0)

  async function search(): Promise<void> {
    const sequence = ++searchSequence
    searchController?.abort()
    searchController = new AbortController()
    loading.value = true
    error.value = null

    try {
      const result = await options.loader.search(
        {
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
      error.value = normalizeGadError(cause).message || '选项加载失败，请重试'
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
        ids.map((id: GadId) =>
          options.loader.loadSelected(id, companyId.value, selectedController?.signal)
        )
      )
      if (sequence !== selectedSequence) return

      const loaded = results.filter((item): item is GadSelectOption => item !== null)
      selectedOptions.value = loaded
      unresolvedIds.value = ids.filter(
        (id: GadId) => !loaded.some((item: GadSelectOption) => item.id === id)
      )
      optionsList.value = mergeOptions(optionsList.value, loaded)
    } catch (cause) {
      if (sequence !== selectedSequence) return
      selectedOptions.value = []
      unresolvedIds.value = ids.slice()
      error.value = normalizeGadError(cause).message || '已选数据回显失败'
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
