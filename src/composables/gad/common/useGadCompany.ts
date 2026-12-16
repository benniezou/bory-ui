import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { useRoute } from 'vue-router'

import { getGadCompanyScope } from '@/api/gad/common/company-scope'
import type { Id } from '@/types/gad/common/selector'

/**
 * GAD 页面公司上下文。
 *
 * 路由直挂时 Vue Router 不会给页面注入 props，历史写法（`defineProps<{ companyId }>()`）
 * 会让 companyId 永远为空；这里按「显式入参 → 路由 query → 后端可见范围」取值，
 * 全应用只请求一次 `/gad/supply/company/scope`。后端仍会独立收窄并拒绝越权公司。
 */

interface GadCompanyContext {
  companyId: ComputedRef<string>
  companyIds: Ref<Id[]>
  defaultCompanyId: Ref<Id | null>
  loading: Ref<boolean>
  error: Ref<string>
  ready: Promise<void>
}

interface Cache {
  companyIds: Ref<Id[]>
  defaultCompanyId: Ref<Id | null>
  loading: Ref<boolean>
  error: Ref<string>
  ready: Promise<void>
}

let cache: Cache | null = null

function scope(): Cache {
  if (cache) {
    return cache
  }
  const context: Cache = {
    companyIds: ref([]),
    defaultCompanyId: ref(null),
    loading: ref(false),
    error: ref(''),
    ready: Promise.resolve()
  }
  context.loading.value = true
  context.ready = getGadCompanyScope()
    .then((result) => {
      context.companyIds.value = result.companyIds
      context.defaultCompanyId.value = result.defaultCompanyId
    })
    .catch((err: unknown) => {
      context.error.value = err instanceof Error ? err.message : '公司范围加载失败'
    })
    .finally(() => {
      context.loading.value = false
    })
  cache = context
  return context
}

/**
 * @param explicit 显式公司（如 props.companyId），空值时回落到路由 query 与后端范围
 */
export function useGadCompany(explicit?: () => Id | undefined | null): GadCompanyContext {
  const route = useRoute()
  const context = scope()
  const companyId = computed(() => {
    const given = (explicit?.() ?? '').toString().trim()
    if (given !== '') {
      return given
    }
    const fromQuery = (route.query.companyId ?? '').toString().trim()
    if (fromQuery !== '') {
      return fromQuery
    }
    const fallback = context.defaultCompanyId.value ?? context.companyIds.value[0]
    return fallback ? String(fallback) : ''
  })
  return { ...context, companyId }
}

/** 仅供单测重置模块级缓存。 */
export function __resetGadCompanyCache(): void {
  cache = null
}
