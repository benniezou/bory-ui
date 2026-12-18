import cache from '@/plugins/cache'
import useSettingsStore from '@/store/modules/settings'
import { STORAGE_KEYS } from '@/utils/storage'

export const MAX_CACHED_VIEWS = 20
const EXCLUDED_COMPONENT_NAMES = new Set(['Layout', 'ParentView', 'InnerLink'])

function componentNameOf(component: any): string | undefined {
  if (!component) return undefined
  if (typeof component === 'function') {
    const explicitName = typeof component.name === 'string' ? component.name : ''
    if (explicitName && explicitName !== 'component') return explicitName
    const inferred = component.__name
    return typeof inferred === 'string' && inferred ? inferred : undefined
  }
  const candidates = [
    component.name,
    component.__name,
    component.default?.name,
    component.default?.__name
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate) {
      return candidate
    }
  }
  return undefined
}

export function resolveRouteComponentName(route: any): string | undefined {
  if (!route) return undefined
  const matched = Array.isArray(route.matched) ? route.matched : []
  for (let i = matched.length - 1; i >= 0; i--) {
    const component = matched[i]?.components?.default
    const name = componentNameOf(component)
    if (name && !EXCLUDED_COMPONENT_NAMES.has(name)) {
      return name
    }
  }
  const direct = componentNameOf(route.components?.default || route.component)
  if (direct && !EXCLUDED_COMPONENT_NAMES.has(direct)) {
    return direct
  }
  return undefined
}

export function resolveViewComponentName(view: any): string | undefined {
  if (!view) return undefined
  if (typeof view.componentName === 'string' && view.componentName) {
    return view.componentName
  }
  const resolved = resolveRouteComponentName(view)
  if (resolved) return resolved
  if (typeof view.name === 'string' && view.name && !EXCLUDED_COMPONENT_NAMES.has(view.name)) {
    return view.name
  }
  return undefined
}

function saveVisitedViews(views: any) {
  if (!useSettingsStore().tagsViewPersist) return
  const toSave = views
    .filter((v: any) => !(v.meta && v.meta.affix))
    .map((v: any) => ({
      path: v.path,
      fullPath: v.fullPath,
      name: v.name,
      componentName: v.componentName,
      title: v.title,
      query: v.query,
      meta: v.meta
    }))
  cache.local.setJSON(STORAGE_KEYS.TAGS_VIEW_VISITED, toSave)
}

function loadVisitedViews(): any[] {
  const views = cache.local.getJSON(STORAGE_KEYS.TAGS_VIEW_VISITED)
  return Array.isArray(views) ? views : []
}

function clearVisitedViews() {
  cache.local.remove(STORAGE_KEYS.TAGS_VIEW_VISITED)
}

interface ViewMeta {
  title?: string
  noCache?: boolean
  affix?: boolean
  link?: string
  [key: string]: any
}

interface View {
  path: string
  name?: string
  componentName?: string
  meta: ViewMeta
  [key: string]: any
}

const useTagsViewStore = defineStore(
  'tags-view',
  {
    state: () => ({
      visitedViews: [] as View[],
      cachedViews: [] as string[],
      iframeViews: [] as View[]
    }),

    actions: {
      addView(view: any) {
        this.addVisitedView(view)
        this.addCachedView(view)
      },

      addIframeView(view: any) {
        if (this.iframeViews.some((v: any) => v.path === view.path)) return
        this.iframeViews.push(
          Object.assign({}, view, {
            title: view.meta?.title || 'no-name'
          })
        )
      },

      addVisitedView(view: any) {
        const componentName = resolveViewComponentName(view)
        const existing = this.visitedViews.find((v: any) => v.path === view.path)
        if (existing) {
          if (componentName) {
            existing.componentName = componentName
          }
          return
        }
        const next: any = Object.assign({}, view, {
          title: view.meta?.title || 'no-name'
        })
        if (componentName) {
          next.componentName = componentName
        }
        this.visitedViews.push(next)
        saveVisitedViews(this.visitedViews)
      },

      addAffixView(view: any) {
        if (this.visitedViews.some((v: any) => v.path === view.path)) return
        const componentName = resolveViewComponentName(view)
        const next: any = Object.assign({}, view, {
          title: view.meta.title || 'no-name'
        })
        if (componentName) {
          next.componentName = componentName
        }
        this.visitedViews.unshift(next)
      },

      addCachedView(view: any) {
        if (!view || view.meta?.noCache) return
        const componentName = resolveViewComponentName(view)
        if (!componentName || EXCLUDED_COMPONENT_NAMES.has(componentName)) return
        const index = this.cachedViews.indexOf(componentName)
        if (index > -1) {
          this.cachedViews.splice(index, 1)
          this.cachedViews.push(componentName)
          return
        }
        this.cachedViews.push(componentName)
        while (this.cachedViews.length > MAX_CACHED_VIEWS) {
          this.cachedViews.shift()
        }
      },

      delView(view: any) {
        return new Promise<{ visitedViews: View[], cachedViews: string[] }>(resolve => {
          this.delVisitedView(view)
          this.delCachedView(view)
          resolve({
            visitedViews: [...this.visitedViews],
            cachedViews: [...this.cachedViews]
          })
        })
      },

      delVisitedView(view: any) {
        return new Promise<View[]>(resolve => {
          for (const [i, v] of this.visitedViews.entries()) {
            if (v.path === view.path) {
              this.visitedViews.splice(i, 1)
              break
            }
          }
          this.iframeViews = this.iframeViews.filter((item: any) => item.path !== view.path)
          saveVisitedViews(this.visitedViews)
          resolve([...this.visitedViews])
        })
      },

      delIframeView(view: any) {
        return new Promise<View[]>(resolve => {
          this.iframeViews = this.iframeViews.filter((item: any) => item.path !== view.path)
          resolve([...this.iframeViews])
        })
      },

      delCachedView(view: any) {
        return new Promise<string[]>(resolve => {
          if (view) {
            const componentName = resolveViewComponentName(view)
            const index = componentName ? this.cachedViews.indexOf(componentName) : -1
            if (index > -1) {
              this.cachedViews.splice(index, 1)
            }
          }
          resolve([...this.cachedViews])
        })
      },

      delOthersViews(view: any) {
        return new Promise<{ visitedViews: View[], cachedViews: string[] }>(resolve => {
          this.delOthersVisitedViews(view)
          this.delOthersCachedViews(view)
          resolve({
            visitedViews: [...this.visitedViews],
            cachedViews: [...this.cachedViews]
          })
        })
      },

      delOthersVisitedViews(view: any) {
        return new Promise<View[]>(resolve => {
          this.visitedViews = this.visitedViews.filter((v: any) => {
            return v.meta?.affix || v.path === view.path
          })
          this.iframeViews = this.iframeViews.filter((item: any) => item.path === view.path)
          saveVisitedViews(this.visitedViews)
          resolve([...this.visitedViews])
        })
      },

      delOthersCachedViews(view: any) {
        return new Promise<string[]>(resolve => {
          const componentName = resolveViewComponentName(view)
          if (componentName && this.cachedViews.includes(componentName)) {
            this.cachedViews = [componentName]
          } else {
            this.cachedViews = []
          }
          resolve([...this.cachedViews])
        })
      },

      delAllViews(view?: any) {
        return new Promise<{ visitedViews: View[], cachedViews: string[] }>(resolve => {
          this.delAllVisitedViews(view)
          this.delAllCachedViews(view)
          resolve({
            visitedViews: [...this.visitedViews],
            cachedViews: [...this.cachedViews]
          })
        })
      },

      delAllVisitedViews(view: any) {
        return new Promise<View[]>(resolve => {
          const affixTags = this.visitedViews.filter((tag: any) => tag.meta?.affix)
          this.visitedViews = affixTags
          this.iframeViews = []
          clearVisitedViews()
          resolve([...this.visitedViews])
        })
      },

      delAllCachedViews(view: any) {
        return new Promise<string[]>(resolve => {
          this.cachedViews = []
          resolve([...this.cachedViews])
        })
      },

      updateVisitedView(view: any) {
        const componentName = resolveViewComponentName(view)
        for (let v of this.visitedViews) {
          if (v.path === view.path) {
            v = Object.assign(v, view)
            if (componentName) {
              v.componentName = componentName
            }
            break
          }
        }
      },

      delRightTags(view: any) {
        return new Promise<View[]>(resolve => {
          const index = this.visitedViews.findIndex((v: any) => v.path === view.path)
          if (index === -1) {
            resolve([...this.visitedViews])
            return
          }
          this.visitedViews = this.visitedViews.filter((item: any, idx: number) => {
            if (idx <= index || (item.meta && item.meta.affix)) {
              return true
            }
            const componentName = resolveViewComponentName(item)
            if (componentName) {
              const i = this.cachedViews.indexOf(componentName)
              if (i > -1) {
                this.cachedViews.splice(i, 1)
              }
            }
            if (item.meta?.link) {
              const fi = this.iframeViews.findIndex((v: any) => v.path === item.path)
              if (fi > -1) {
                this.iframeViews.splice(fi, 1)
              }
            }
            return false
          })
          saveVisitedViews(this.visitedViews)
          resolve([...this.visitedViews])
        })
      },

      delLeftTags(view: any) {
        return new Promise<View[]>(resolve => {
          const index = this.visitedViews.findIndex((v: any) => v.path === view.path)
          if (index === -1) {
            resolve([...this.visitedViews])
            return
          }
          this.visitedViews = this.visitedViews.filter((item: any, idx: number) => {
            if (idx >= index || (item.meta && item.meta.affix)) {
              return true
            }
            const componentName = resolveViewComponentName(item)
            if (componentName) {
              const i = this.cachedViews.indexOf(componentName)
              if (i > -1) {
                this.cachedViews.splice(i, 1)
              }
            }
            if (item.meta?.link) {
              const fi = this.iframeViews.findIndex((v: any) => v.path === item.path)
              if (fi > -1) {
                this.iframeViews.splice(fi, 1)
              }
            }
            return false
          })
          saveVisitedViews(this.visitedViews)
          resolve([...this.visitedViews])
        })
      },
      // 恢复持久化的 tags
      loadPersistedViews() {
        const views = loadVisitedViews()
        views.forEach((view: any) => {
          this.addVisitedView(view)
        })
      }
    }
  }
)

export default useTagsViewStore
