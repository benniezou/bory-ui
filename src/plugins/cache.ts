import { safeGetItem, safeSetItem, safeRemoveItem, safeGetJSON } from '@/utils/storage'
import type { StorageKind } from '@/utils/storage'

interface CacheInterface {
  set(key: string, value: string): void
  get(key: string): string | null
  setJSON(key: string, jsonValue: any): void
  getJSON(key: string): any
  remove(key: string): void
}

function createCache(kind: StorageKind): CacheInterface {
  return {
    set(key: string, value: string) {
      if (key != null && value != null) {
        safeSetItem(key, value, kind)
      }
    },
    get(key: string): string | null {
      if (key == null) {
        return null
      }
      const result = safeGetItem(key, kind)
      return result.ok ? result.value : null
    },
    setJSON(key: string, jsonValue: any) {
      if (jsonValue == null) {
        return
      }
      let serialized: string
      try {
        serialized = JSON.stringify(jsonValue)
      } catch (error) {
        console.warn('[cache]', 'setJSON failed', {
          key,
          kind,
          errorName: error instanceof Error ? error.name : undefined
        })
        return
      }
      if (serialized !== undefined) {
        safeSetItem(key, serialized, kind)
      }
    },
    getJSON(key: string): any {
      const result = safeGetJSON<any>(key, { kind })
      return result.ok ? result.value : null
    },
    remove(key: string) {
      if (key != null) {
        safeRemoveItem(key, kind)
      }
    }
  }
}

const sessionCache = createCache('session')
const localCache = createCache('local')

export default {
  /**
   * 会话级缓存
   */
  session: sessionCache,
  /**
   * 本地缓存
   */
  local: localCache
}
