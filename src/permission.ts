import router from './router'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import { getToken } from '@/utils/auth'
import { isPathMatch } from '@/utils/validate'
import useUserStore from '@/store/modules/user'
import useLockStore from '@/store/modules/lock'
import useSettingsStore from '@/store/modules/settings'
import usePermissionStore, {
  initRoutes,
  isAuthFailure,
  RouteInitFailure
} from '@/store/modules/permission'

NProgress.configure({ showSpinner: false })

const whiteList = ['/login', '/register']
if (import.meta.env.DEV) whiteList.push('/dev/erp-kit')

const isWhiteList = (path: string): boolean => {
  return whiteList.some((pattern: string) => isPathMatch(pattern, path))
}

function clearSessionQuietly(): void {
  try {
    useUserStore().clearLocalSession()
  } catch (error) {
    console.warn('[permission] clear session failed', {
      errorName: error instanceof Error ? error.name : undefined
    })
  }
}

function routeInitFailureKind(error: unknown): string {
  if (error instanceof RouteInitFailure) return error.kind
  return 'service'
}

router.beforeEach(async (to) => {
  NProgress.start()
  try {
    if (getToken()) {
      if (to.meta.title) {
        useSettingsStore().setTitle(to.meta.title as string)
      }
      if (to.path === '/login') {
        return { path: '/' }
      }
      // 重试页自身放行，避免再次触发路由初始化循环
      if (to.path === '/route-init-error') {
        return true
      }
      if (isWhiteList(to.path)) {
        return true
      }
      const isLock = useLockStore().isLock
      if (isLock && to.path !== '/lock') {
        return { path: '/lock' }
      }
      if (!isLock && to.path === '/lock') {
        return { path: '/' }
      }

      const permissionStore = usePermissionStore()
      if (permissionStore.routeInitStatus === 'SUCCESS') {
        return true
      }
      try {
        await initRoutes()
        return { path: to.path, query: to.query, hash: to.hash, replace: true }
      } catch (error) {
        if (isAuthFailure(error) || !getToken()) {
          clearSessionQuietly()
          return { path: '/login', query: { redirect: to.fullPath }, replace: true }
        }
        console.warn('[permission] route init failed', {
          kind: routeInitFailureKind(error),
          path: to.path
        })
        return { path: '/route-init-error', query: { redirect: to.fullPath }, replace: true }
      }
    } else {
      if (isWhiteList(to.path)) {
        return true
      }
      return { path: '/login', query: { redirect: to.fullPath }, replace: true }
    }
  } catch (error) {
    console.warn('[permission] navigation guard failed', {
      errorName: error instanceof Error ? error.name : undefined
    })
    if (getToken()) {
      if (isAuthFailure(error)) {
        clearSessionQuietly()
        return { path: '/login', query: { redirect: to.fullPath }, replace: true }
      }
      return { path: '/route-init-error', query: { redirect: to.fullPath }, replace: true }
    }
    if (isWhiteList(to.path)) {
      return true
    }
    return { path: '/login', query: { redirect: to.fullPath }, replace: true }
  } finally {
    NProgress.done()
  }
})

router.afterEach(() => {
  NProgress.done()
})
