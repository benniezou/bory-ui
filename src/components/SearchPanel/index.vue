<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'

/**
 * SearchPanel —— 统一查询条件区
 *
 * 结构：查询条件标题 + 自动列数栅格 + 重置/查询按钮
 * 交互：Enter 查询；重置只清空条件，不动业务数据
 *
 * 用法：
 *   <SearchPanel title="查询条件" @search="onSearch" @reset="onReset">
 *     <div class="erp-field">
 *       <label>采购单号</label>
 *       <el-input v-model="q.orderNo" placeholder="如 PO20261126001" />
 *     </div>
 *     <template #advanced>
 *       <div class="erp-field">...</div>
 *     </template>
 *   </SearchPanel>
 */

const props = withDefaults(
  defineProps<{
    title?: string
    searchText?: string
    resetText?: string
    loading?: boolean
    /** 宽屏下的最大列数 */
    columns?: number
  }>(),
  {
    title: '查询条件',
    searchText: '查询',
    resetText: '重置',
    loading: false,
    columns: 4,
  }
)

const emit = defineEmits<{
  (e: 'search'): void
  (e: 'reset'): void
}>()

const slots = useSlots()
const hasAdvanced = computed(() => Boolean(slots.advanced))
const advancedOpen = ref(false)

const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))`,
}))

function onEnter(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  // 文本域内的回车是换行，不触发查询
  if (target?.tagName === 'TEXTAREA') return
  emit('search')
}
</script>

<template>
  <div class="erp-search" @keydown.enter.capture="onEnter">
    <div class="erp-search__legend">{{ title }}</div>

    <div class="erp-search__grid" :style="gridStyle">
      <slot />
    </div>

    <div v-if="hasAdvanced && advancedOpen" class="erp-search__grid is-advanced" :style="gridStyle">
      <slot name="advanced" />
    </div>

    <div class="erp-search__foot">
      <span v-if="hasAdvanced" class="more" @click="advancedOpen = !advancedOpen">
        {{ advancedOpen ? '收起筛选' : '高级筛选' }}
      </span>

      <el-button size="small" @click="emit('reset')">{{ resetText }}</el-button>
      <el-button
        type="primary"
        size="small"
        :loading="props.loading"
        @click="emit('search')"
      >
        {{ searchText }}
      </el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-search {
  padding: 10px 14px 2px;
}

.erp-search__legend {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: t.$font-sm;
  letter-spacing: .3px;
  color: t.$text-3;

  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: t.$border;
  }
}

.erp-search__grid {
  display: grid;
  gap: 8px 12px;

  @media (max-width: 1440px) {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
  @media (max-width: 1100px) {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  @media (max-width: 760px) {
    grid-template-columns: 1fr !important;
  }
}

.erp-search__grid.is-advanced {
  margin-top: 8px;
}

.erp-search__foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px 0 10px;
}

.more {
  margin-right: auto;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: t.$font-sm;
  color: t.$accent-600;
  cursor: pointer;
  user-select: none;
}
</style>
