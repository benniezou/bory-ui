<template>
  <router-view />
</template>

<script setup lang="ts">
import useSettingsStore from '@/store/modules/settings'
import useAppStore from '@/store/modules/app'
import { handleThemeStyle } from '@/utils/theme'
import { applyFontSize } from '@/utils/fontSize'
import { applyDensity } from '@/utils/density'

onMounted(() => {
  nextTick(() => {
    // 初始化主题样式
    handleThemeStyle(useSettingsStore().theme)
    // 应用字号档位（较大 / 默认 / 稍小），全站 --erp-font-* 随之生效
    applyFontSize(useAppStore().size)
    // 应用界面密度（紧凑 / 标准 / 宽松）
    applyDensity(useSettingsStore().density)
  })
})
</script>
