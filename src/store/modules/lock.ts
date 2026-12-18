import { safeGetItem, safeGetJSON, safeSetItem, STORAGE_KEYS } from '@/utils/storage'

interface LockState {
  isLock: boolean
  lockPath: string
}

function loadLockState(): boolean {
  const result = safeGetJSON<boolean>(STORAGE_KEYS.SCREEN_LOCK, {
    fallback: false,
    validate: (value) => typeof value === 'boolean'
  })
  return result.ok ? result.value : false
}

function loadLockPath(): string {
  const result = safeGetItem(STORAGE_KEYS.SCREEN_LOCK_PATH)
  return result.ok && result.value ? result.value : '/index'
}

export const useLockStore = defineStore('lock', {
  state: (): LockState => ({
    isLock: loadLockState(),
    lockPath: loadLockPath()
  }),
  actions: {
    // 锁定屏幕，同时记录当前路径
    lockScreen(currentPath: string) {
      this.lockPath = currentPath || '/index'
      safeSetItem(STORAGE_KEYS.SCREEN_LOCK_PATH, this.lockPath)
      this.isLock = true
      safeSetItem(STORAGE_KEYS.SCREEN_LOCK, 'true')
    },
    // 解锁屏幕，清除路径
    unlockScreen() {
      this.isLock = false
      safeSetItem(STORAGE_KEYS.SCREEN_LOCK, 'false')
      this.lockPath = '/index'
      safeSetItem(STORAGE_KEYS.SCREEN_LOCK_PATH, '/index')
    }
  }
})

export default useLockStore
