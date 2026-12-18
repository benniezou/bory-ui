import defaultSettings from '@/settings'
import { useDark, useToggle } from '@vueuse/core'
import { useDynamicTitle } from '@/utils/dynamicTitle'
import { handleThemeStyle } from '@/utils/theme'
import { applyDensity, normalizeDensity } from '@/utils/density'
import { safeGetJSON, safeSetItem, STORAGE_KEYS } from '@/utils/storage'

const isDark = useDark()
const toggleDark = useToggle(isDark)

const { sideTheme, showSettings, navType, topMenuCount, tagsView, tagsViewPersist, tagsIcon, tagsViewStyle, density, fixedHeader, sidebarLogo, dynamicTitle, footerVisible, footerContent } = defaultSettings

function isPlainObject(value: unknown): value is Record<string, any> {
  return Object.prototype.toString.call(value) === '[object Object]'
}

const layoutSettingResult = safeGetJSON<Record<string, any>>(STORAGE_KEYS.LAYOUT_SETTING, {
  fallback: {},
  validate: isPlainObject
})
const storageSetting: Record<string, any> = layoutSettingResult.value || {}

interface SettingsState {
  title: string
  theme: string
  sideTheme: string
  showSettings: boolean
  navType: number
  topMenuCount: number
  tagsView: boolean
  tagsViewPersist: boolean
  tagsViewStyle: string
  tagsIcon: boolean
  density: string
  fixedHeader: boolean
  sidebarLogo: boolean
  dynamicTitle: boolean
  footerVisible: boolean
  footerContent: string
  isDark: boolean
}

const useSettingsStore = defineStore(
  'settings',
  {
    state: (): SettingsState => ({
      title: '',
      // 历史默认值（Element 蓝 / 旧工业蓝）统一迁移为文档主色，避免旧 localStorage 覆盖设计令牌
      theme: !storageSetting.theme || ['#409EFF', '#2878A8'].includes(String(storageSetting.theme).toUpperCase())
        ? '#1D4ED8'
        : storageSetting.theme,
      sideTheme: storageSetting.sideTheme || sideTheme,
      showSettings: showSettings,
      navType: storageSetting.navType === undefined ? navType : storageSetting.navType,
      topMenuCount: storageSetting.topMenuCount === undefined ? topMenuCount : storageSetting.topMenuCount,
      tagsView: storageSetting.tagsView === undefined ? tagsView : storageSetting.tagsView,
      tagsViewPersist: storageSetting.tagsViewPersist === undefined ? tagsViewPersist : storageSetting.tagsViewPersist,
      tagsIcon: storageSetting.tagsIcon === undefined ? tagsIcon : storageSetting.tagsIcon,
      tagsViewStyle: storageSetting.tagsViewStyle === undefined ? tagsViewStyle : storageSetting.tagsViewStyle,
      density: normalizeDensity(storageSetting.density || density),
      fixedHeader: storageSetting.fixedHeader === undefined ? fixedHeader : storageSetting.fixedHeader,
      sidebarLogo: storageSetting.sidebarLogo === undefined ? sidebarLogo : storageSetting.sidebarLogo,
      dynamicTitle: storageSetting.dynamicTitle === undefined ? dynamicTitle : storageSetting.dynamicTitle,
      footerVisible: storageSetting.footerVisible === undefined ? footerVisible : storageSetting.footerVisible,
      footerContent: footerContent,
      isDark: isDark.value
    }),
    actions: {
      // 修改布局设置
      changeSetting(data: { key: string; value: any }) {
        const { key, value } = data
        if (this.hasOwnProperty(key)) {
          (this as any)[key] = value
        }
      },
      // 设置网页标题
      setTitle(title: string) {
        this.title = title
        useDynamicTitle()
      },
      // 切换界面密度并立即生效、持久化
      setDensity(value: string) {
        const next = normalizeDensity(value)
        this.density = next
        applyDensity(next)
        const savedResult = safeGetJSON<Record<string, any>>(STORAGE_KEYS.LAYOUT_SETTING, {
          fallback: {},
          validate: isPlainObject
        })
        const saved = savedResult.value || {}
        saved.density = next
        try {
          safeSetItem(STORAGE_KEYS.LAYOUT_SETTING, JSON.stringify(saved))
        } catch {
          // 本地存储不可用时只保留当前会话内的密度
        }
      },
      // 切换暗黑模式
      toggleTheme() {
        this.isDark = !this.isDark
        toggleDark()
        nextTick(() => {
          handleThemeStyle(this.theme)
        })
      }
    }
  })

export default useSettingsStore
