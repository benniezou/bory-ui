<template>
  <router-view />
</template>

<script setup lang="ts">
import useSettingsStore from '@/store/modules/settings'
import useAppStore from '@/store/modules/app'
import { handleThemeStyle } from '@/utils/theme'
import { applyFontSize } from '@/utils/fontSize'

onMounted(() => {
  nextTick(() => {
    // 初始化主题样式
    handleThemeStyle(useSettingsStore().theme)
    // 应用字号档位（较大 / 默认 / 稍小），全站 --erp-font-* 随之生效
    applyFontSize(useAppStore().size)
  })
})
</script>
