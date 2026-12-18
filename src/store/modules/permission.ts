import auth from '@/plugins/auth'
import router, { constantRoutes, dynamicRoutes } from '@/router'
import { getRouters } from '@/api/menu'
import Layout from '@/layout/index.vue'
import ParentView from '@/components/ParentView/index.vue'
import InnerLink from '@/layout/components/InnerLink/index.vue'
import { isHttp } from '@/utils/validate'
import useUserStore from '@/store/modules/user'

// 匹配views里面所有的.vue文件
const modules = import.meta.glob('./../../views/**/*.vue')

const viewModuleMap = new Map<string, () => Promise<any>>()
for (const path of Object.keys(modules)) {
  const marker = 'views/'
  const index = path.indexOf(marker)
  if (index === -1) continue
  const normalized = path.slice(index + marker.length).replace(/\.vue$/, '')
  viewModuleMap.set(normalized, modules[path] as () => Promise<any>)
}

export type RouteInitStatus = 'IDLE' | 'LOADING' | 'SUCCESS' | 'FAILED' | 'TIMEOUT'
export type RouteInitErrorKind = 'timeout' | 'network' | 'service' | 'auth'

export interface RouteInitErrorSummary {
  kind: RouteInitErrorKind
  status?: number
  timestamp: number
}

interface PermissionState {
  routes: any[]
  addRoutes: any[]
  defaultRoutes: any[]
  topbarRouters: any[]
  sidebarRouters: any[]
  routeInitStatus: RouteInitStatus
  routeInitError: RouteInitErrorSummary | null
}

export const ROUTE_INIT_TIMEOUT_MS = 15000

export class RouteInitFailure extends Error {
  kind: RouteInitErrorKind
  status?: number
  code?: number | string

  constructor(kind: RouteInitErrorKind, options: { status?: number; code?: number | string; message?: string } = {}) {
    super(options.message || `Route initialization failed: ${kind}`)
    this.name = 'RouteInitFailure'
    this.kind = kind
    this.status = options.status
    if (options.code !== undefined) {
      this.code = options.code
    }
  }
}

const DISCARDED = Symbol('route-init-discarded')

// 非响应式请求句柄/定时器/路由卸载句柄，避免进入 Pinia state
let routeGeneration = 0
let routeInflight: Promise<any[]> | null = null
let routeTimer: ReturnType<typeof setTimeout> | null = null
let routeCancel: (() => void) | null = null
let installedRouteRemovers: Array<() => void> = []

function normalizeViewPath(view: string): string {
  let normalized = String(view || '').trim().replace(/\\/g, '/')
  const marker = 'views/'
  const index = normalized.indexOf(marker)
  if (index !== -1) {
    normalized = normalized.slice(index + marker.length)
  }
  return normalized.replace(/^\.?\//, '').replace(/\.vue$/, '')
}

export function loadView(view: string): any {
  const normalized = normalizeViewPath(view)
  const loader = viewModuleMap.get(normalized) || viewModuleMap.get(String(view || ''))
  if (!loader) {
    console.warn('[permission] view component not found', { component: normalized })
    throw new Error(`VIEW_COMPONENT_NOT_FOUND:${normalized}`)
  }
  return () => loader()
}

export function isAuthFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as any
  return candidate.kind === 'auth'
    || candidate.code === 401
    || candidate.code === '401'
    || candidate.status === 401
    || candidate.response?.status === 401
    || candidate.isSessionInvalid === true
}

function normalizeRouteInitError(error: unknown): RouteInitFailure {
  if (error instanceof RouteInitFailure) {
    return error
  }
  if (isAuthFailure(error)) {
    return new RouteInitFailure('auth', { status: 401, code: 401, message: 'AUTH_FAILURE' })
  }
  const candidate = (error || {}) as any
  const status = typeof candidate.response?.status === 'number'
    ? candidate.response.status
    : (typeof candidate.status === 'number' ? candidate.status : undefined)
  const code = candidate.code
  const message = typeof candidate.message === 'string' ? candidate.message : ''
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || /timeout/i.test(message)) {
    return new RouteInitFailure('timeout', { status, code, message: 'ROUTE_INIT_TIMEOUT' })
  }
  if (code === 'ERR_NETWORK' || /Network Error/i.test(message)) {
    return new RouteInitFailure('network', { status, code, message: 'ROUTE_INIT_NETWORK' })
  }
  return new RouteInitFailure('service', { status, code, message: 'ROUTE_INIT_SERVICE' })
}

function summarizeRouteError(error: RouteInitFailure): RouteInitErrorSummary {
  return {
    kind: error.kind,
    status: error.status,
    timestamp: Date.now()
  }
}

function removeRouteRemovers(removers: Array<() => void>): void {
  for (let i = removers.length - 1; i >= 0; i--) {
    try {
      removers[i]()
    } catch (error) {
      console.warn('[permission] route remove failed', {
        errorName: error instanceof Error ? error.name : undefined
      })
    }
  }
}

export function installDynamicRoutes(routes: any[]): void {
  const previous = installedRouteRemovers
  installedRouteRemovers = []
  removeRouteRemovers(previous)

  const installed: Array<() => void> = []
  try {
    for (const route of routes) {
      if (!route || typeof route.path !== 'string' || isHttp(route.path)) continue
      const removeRoute = router.addRoute(route)
      if (typeof removeRoute === 'function') {
        installed.push(removeRoute)
      }
    }
    installedRouteRemovers = installed
  } catch (error) {
    removeRouteRemovers(installed)
    installedRouteRemovers = []
    throw error
  }
}

export function resetDynamicRoutes(): void {
  routeGeneration += 1
  if (routeTimer) {
    clearTimeout(routeTimer)
    routeTimer = null
  }
  const cancel = routeCancel
  routeCancel = null
  routeInflight = null
  if (cancel) {
    try {
      cancel()
    } catch (error) {
      console.warn('[permission] cancel route init failed', {
        errorName: error instanceof Error ? error.name : undefined
      })
    }
  }
  const previous = installedRouteRemovers
  installedRouteRemovers = []
  removeRouteRemovers(previous)

  const store = usePermissionStore()
  store.routes = []
  store.addRoutes = []
  store.defaultRoutes = []
  store.topbarRouters = []
  store.sidebarRouters = []
  store.routeInitStatus = 'IDLE'
  store.routeInitError = null
}

interface PreparedRoutes {
  rewriteRoutes: any[]
  sidebarRoutes: any[]
  defaultRoutes: any[]
  asyncRoutes: any[]
}

async function prepareRoutes(isActive: () => boolean): Promise<PreparedRoutes | typeof DISCARDED> {
  const userStore = useUserStore()
  if (userStore.roles.length === 0) {
    await userStore.getInfo({ silentAuthDialog: true, silentErrorMessage: true })
    if (!isActive()) return DISCARDED
  }
  const res: any = await getRouters({ silentAuthDialog: true, silentErrorMessage: true })
  if (!isActive()) return DISCARDED
  const rawRoutes = res?.data
  if (!Array.isArray(rawRoutes)) {
    throw new RouteInitFailure('service', { message: 'ROUTE_DATA_INVALID' })
  }
  const clone = () => JSON.parse(JSON.stringify(rawRoutes))
  const sdata = clone()
  const rdata = clone()
  const defaultData = clone()
  const sidebarRoutes = filterAsyncRouter(sdata)
  const rewriteRoutes = filterAsyncRouter(rdata, false, true)
  ensureUniqueRouteNames(rewriteRoutes)
  const defaultRoutes = filterAsyncRouter(defaultData)
  const asyncRoutes = filterDynamicRoutes(dynamicRoutes)
  if (!isActive()) return DISCARDED
  return { rewriteRoutes, sidebarRoutes, defaultRoutes, asyncRoutes }
}

export function initRoutes(): Promise<any[]> {
  const store = usePermissionStore()
  if (routeInflight) {
    return routeInflight
  }
  if (store.routeInitStatus === 'SUCCESS') {
    return Promise.resolve([...store.addRoutes])
  }

  const generation = ++routeGeneration
  store.routeInitStatus = 'LOADING'
  store.routeInitError = null

  let resolveOuter!: (routes: any[]) => void
  let rejectOuter!: (error: RouteInitFailure) => void
  let settled = false
  const outer = new Promise<any[]>((resolve, reject) => {
    resolveOuter = resolve
    rejectOuter = reject
  })
  routeInflight = outer

  const cleanup = () => {
    if (routeTimer) {
      clearTimeout(routeTimer)
      routeTimer = null
    }
    if (routeInflight === outer) {
      routeInflight = null
    }
    routeCancel = null
  }

  const settleFailure = (failure: RouteInitFailure) => {
    if (settled) return
    settled = true
    cleanup()
    if (store.routeInitStatus === 'LOADING') {
      store.routeInitStatus = 'FAILED'
      store.routeInitError = summarizeRouteError(failure)
    }
    rejectOuter(failure)
  }

  routeCancel = () => {
    if (settled) return
    settled = true
    cleanup()
    rejectOuter(new RouteInitFailure('service', { message: 'ROUTE_INIT_CANCELLED' }))
  }

  const isActive = () => !settled && generation === routeGeneration && store.routeInitStatus === 'LOADING'

  routeTimer = setTimeout(() => {
    if (settled) return
    settled = true
    cleanup()
    routeGeneration += 1
    if (store.routeInitStatus === 'LOADING') {
      store.routeInitStatus = 'TIMEOUT'
      store.routeInitError = { kind: 'timeout', timestamp: Date.now() }
    }
    rejectOuter(new RouteInitFailure('timeout', { message: 'ROUTE_INIT_TIMEOUT' }))
  }, ROUTE_INIT_TIMEOUT_MS)

  void prepareRoutes(isActive).then(
    (prepared) => {
      if (settled) return
      if (prepared === DISCARDED || generation !== routeGeneration || store.routeInitStatus !== 'LOADING') {
        settleFailure(new RouteInitFailure('service', { message: 'ROUTE_INIT_STALE' }))
        return
      }
      try {
        installDynamicRoutes([...prepared.asyncRoutes, ...prepared.rewriteRoutes])
        store.setRoutes(prepared.rewriteRoutes)
        store.setSidebarRouters(constantRoutes.concat(prepared.sidebarRoutes))
        store.setDefaultRoutes(prepared.sidebarRoutes)
        store.setTopbarRoutes(prepared.defaultRoutes)
        store.routeInitStatus = 'SUCCESS'
        store.routeInitError = null
        settled = true
        cleanup()
        resolveOuter(prepared.rewriteRoutes)
      } catch (error) {
        settleFailure(normalizeRouteInitError(error))
      }
    },
    (error) => {
      if (settled) return
      if (generation !== routeGeneration || store.routeInitStatus !== 'LOADING') {
        settleFailure(new RouteInitFailure('service', { message: 'ROUTE_INIT_STALE' }))
        return
      }
      settleFailure(normalizeRouteInitError(error))
    }
  )

  return outer
}

export function retryInitRoutes(): Promise<any[]> {
  const store = usePermissionStore()
  if (routeInflight) {
    return routeInflight
  }
  if (store.routeInitStatus === 'SUCCESS') {
    return Promise.resolve([...store.addRoutes])
  }
  if (store.routeInitStatus !== 'FAILED' && store.routeInitStatus !== 'TIMEOUT' && store.routeInitStatus !== 'IDLE') {
    return Promise.reject(new RouteInitFailure('service', { message: 'ROUTE_INIT_NOT_RETRYABLE' }))
  }
  return initRoutes()
}

const usePermissionStore = defineStore(
  'permission',
  {
    state: (): PermissionState => ({
      routes: [],
      addRoutes: [],
      defaultRoutes: [],
      topbarRouters: [],
      sidebarRouters: [],
      routeInitStatus: 'IDLE',
      routeInitError: null
    }),
    actions: {
      setRoutes(routes: any[]) {
        this.addRoutes = routes
        this.routes = constantRoutes.concat(routes)
      },
      setDefaultRoutes(routes: any[]) {
        this.defaultRoutes = constantRoutes.concat(routes)
      },
      setTopbarRoutes(routes: any[]) {
        this.topbarRouters = routes
      },
      setSidebarRouters(routes: any[]) {
        this.sidebarRouters = routes
      },
      generateRoutes(roles?: any[]): Promise<any[]> {
        return initRoutes()
      }
    }
  })

// 跨模块同名路由（如 Workbench/Inspection/Task/Standard）会在 addRoute 时互相覆盖，
// 导致后注册模块整棵子树无法访问；用顶级模块路径前缀消解重名，先注册者保持原名。
function ensureUniqueRouteNames(routes: any[]) {
  const used = new Set<string>()
  const walk = (node: any, topName: string) => {
    if (node && typeof node.name === 'string' && node.name) {
      let name = node.name
      if (used.has(name)) {
        const base = topName + name
        name = base
        let i = 2
        while (used.has(name)) name = base + i++
      }
      node.name = name
      used.add(name)
    }
    ;(node?.children || []).forEach((child: any) => walk(child, topName))
  }
  routes.forEach((top: any) => {
    const seg = String(top.path || '').split('/').filter(Boolean).pop() || 'Root'
    const topName = seg.charAt(0).toUpperCase() + seg.slice(1)
    walk(top, topName)
  })
}

// 遍历后台传来的路由字符串，转换为组件对象
function filterAsyncRouter(asyncRouterMap: any[], lastRouter = false, type = false) {
  return asyncRouterMap.filter(route => {
    if (type && route.children) {
      route.children = filterChildren(route.children)
    }
    if (route.component) {
      // Layout ParentView 组件特殊处理
      if (route.component === 'Layout') {
        route.component = Layout
      } else if (route.component === 'ParentView') {
        route.component = ParentView
      } else if (route.component === 'InnerLink') {
        route.component = InnerLink
      } else {
        route.component = loadView(route.component)
      }
    }
    if (route.children != null && route.children && route.children.length) {
      route.children = filterAsyncRouter(route.children, route, type)
    } else {
      delete route['children']
      delete route['redirect']
    }
    return true
  })
}

function filterChildren(childrenMap: any[], lastRouter: any = false) {
  var children: any[] = []
  childrenMap.forEach(el => {
    el.path = lastRouter ? lastRouter.path + '/' + el.path : el.path
    if (el.children && el.children.length && el.component === 'ParentView') {
      children = children.concat(filterChildren(el.children, el))
    } else {
      children.push(el)
    }
  })
  return children
}

// 动态路由遍历，验证是否具备权限
export function filterDynamicRoutes(routes: any[]): any[] {
  const res: any[] = []
  routes.forEach(route => {
    if (route.permissions) {
      if (auth.hasPermiOr(route.permissions)) {
        res.push(route)
      }
    } else if (route.roles) {
      if (auth.hasRoleOr(route.roles)) {
        res.push(route)
      }
    }
  })
  return res
}

export default usePermissionStore
