<template>
  <div>
    <el-dropdown trigger="click" @command="handleSetDensity">
      <div class="density-icon--style">
        <svg-icon class-name="density-icon" icon-class="component" />
      </div>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="item of densityOptions" :key="item.value" :disabled="density === item.value" :command="item.value">
            {{ item.label }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script setup lang="ts">
import useSettingsStore from '@/store/modules/settings'

interface DensityOption {
  label: string
  value: 'compact' | 'standard' | 'loose'
}

const settingsStore = useSettingsStore()
const density = computed(() => settingsStore.density)
const densityOptions = ref<DensityOption[]>([
  { label: '紧凑', value: 'compact' },
  { label: '标准', value: 'standard' },
  { label: '宽松', value: 'loose' }
])

function handleSetDensity(value: string): void {
  settingsStore.setDensity(value)
}
</script>

<style lang="scss" scoped>
.density-icon--style {
  font-size: 18px;
  line-height: 50px;
  padding-right: 7px;
}
</style>
