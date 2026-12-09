<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'
import { ElMessage } from 'element-plus'
import type { ErpColumn } from './types'
import { TONE_CLASS } from './types'

/**
 * DataTable —— 列配置驱动的业务表格
 *
 * 只传 columns 与 data，对齐方式、数字格式、状态标签自动生效，
 * 页面里不再出现列级 style 和重复的格式化逻辑。
 *
 * 用法：
 *   <DataTable :columns="columns" :data="list" :loading="loading">
 *     <template #operation="{ row }">
 *       <el-button link type="primary" @click="detail(row)">详情</el-button>
 *     </template>
 *   </DataTable>
 */

const props = withDefaults(
  defineProps<{
    columns: ErpColumn[]
    data: any[]
    loading?: boolean
    /** 行高，紧凑型默认 34 */
    rowHeight?: number
    /** 是否显示多选列 */
    selectable?: boolean
    /** 操作列宽度 */
    operationWidth?: number | string
    emptyText?: string
    /** 初始排序，服务端排序时用于显示表头箭头 */
    defaultSort?: { prop: string; order: 'ascending' | 'descending' }
    /** 树形表格：行主键字段名，传入则启用横树 */
    rowKey?: string
    /** 树形表格：挂载时是否展开全部节点 */
    defaultExpandAll?: boolean
    /** 树形表格：子节点字段映射 */
    treeProps?: { children?: string; hasChildren?: string }
  }>(),
  {
    loading: false,
    rowHeight: 34,
    selectable: false,
    operationWidth: 120,
    emptyText: '暂无数据',
    rowKey: undefined,
    defaultExpandAll: false,
    treeProps: () => ({ children: 'children', hasChildren: 'hasChildren' }),
  }
)

const emit = defineEmits<{
  (e: 'selection-change', rows: any[]): void
  (e: 'sort-change', payload: { prop: string; order: string | null }): void
}>()

const slots = useSlots()
const hasOperation = computed(() => Boolean(slots.operation))

/** 列自定义插槽：#col-<prop>，用于链接、下拉、开关等单元格 */
function hasColumnSlot(prop: string) {
  return Boolean(slots[`col-${prop}`])
}

const tableRef = ref<{ sort: (prop: string, order: string) => void }>()

// 允许页面重置排序箭头（重置查询时回到默认排序）
defineExpose({
  sort: (prop: string, order: 'ascending' | 'descending') => tableRef.value?.sort(prop, order),
})

function resolveAlign(col: ErpColumn): 'left' | 'center' | 'right' {
  if (col.align) return col.align
  if (col.type === 'number' || col.type === 'money') return 'right'
  if (col.type === 'status' || col.type === 'date' || col.type === 'index') return 'center'
  return 'left'
}

function isNumeric(col: ErpColumn) {
  return col.type === 'number' || col.type === 'money'
}

function rawValue(row: any, col: ErpColumn) {
  if (col.value) return col.value(row)
  return row?.[col.prop]
}

function formatNumber(v: any, precision?: number) {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (Number.isNaN(n)) return String(v)
  if (precision === undefined) return n.toLocaleString('zh-CN')
  return n.toLocaleString('zh-CN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  })
}

function cellText(row: any, col: ErpColumn): string {
  const v = rawValue(row, col)
  if (col.formatter) return col.formatter(v, row)
  switch (col.type) {
    case 'number':
      return formatNumber(v)
    case 'money':
      return formatNumber(v, col.precision ?? 2)
    default:
      return v === null || v === undefined || v === '' ? '—' : String(v)
  }
}

function statusOf(row: any, col: ErpColumn) {
  const key = String(rawValue(row, col))
  return col.statusMap?.[key] ?? { text: key || '—', tone: 'mute' as const }
}

async function copyCode(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success({ message: '已复制', duration: 1500 })
  } catch {
    ElMessage.warning({ message: '复制失败，请手动选择', duration: 2000 })
  }
}
</script>

<template>
  <el-table
    ref="tableRef"
    :data="data"
    :row-style="{ height: `${rowHeight}px` }"
    :empty-text="emptyText"
    :default-sort="defaultSort"
    :row-key="rowKey"
    :default-expand-all="defaultExpandAll"
    :tree-props="treeProps"
    v-loading="loading"
    element-loading-text="加载中…"
    size="small"
    border
    @selection-change="(rows: any[]) => emit('selection-change', rows)"
    @sort-change="(payload: any) => emit('sort-change', payload)"
  >
    <el-table-column
      v-if="selectable"
      type="selection"
      width="40"
      align="center"
      fixed="left"
    />

    <el-table-column
      v-for="col in columns"
      :key="col.prop"
      :prop="col.prop"
      :label="col.label"
      :width="col.width"
      :min-width="col.minWidth"
      :align="resolveAlign(col)"
      :fixed="col.fixed"
      :sortable="col.sortable ?? false"
      :sort-orders="col.sortOrders"
      show-overflow-tooltip
    >
      <template #default="{ row, $index }">
        <!-- el-table-column 会以 row={} / $index=-1 在 .hidden-columns 预渲染一次插槽，
             若其中挂载开关等有副作用的组件（如 el-switch 会校验 modelValue 并 emit change），
             会误触业务回调，因此隐藏渲染时不渲染任何单元格内容。
             注意：若未来支持 type="expand" 列，EP 的 renderExpanded 会复用 default 插槽，
             隐藏预渲染同样会以 row={} / $index=-1 调用，展开内容必须同样加 $index >= 0 守卫；
             #header 插槽走 renderHeader，不经过隐藏预渲染，无需处理。
             原生 el-table 迁移场景可复用 @/utils/table 的 isRealRow()。 -->
        <template v-if="$index >= 0">
          <!-- 列自定义插槽：链接、下拉、开关 -->
          <slot
            v-if="hasColumnSlot(col.prop)"
            :name="`col-${col.prop}`"
            :row="row"
            :value="rawValue(row, col)"
            :index="$index"
          />

          <!-- 状态标签 -->
          <span
            v-else-if="col.type === 'status'"
            class="erp-tag"
            :class="TONE_CLASS[statusOf(row, col).tone]"
          >
            {{ statusOf(row, col).text }}
          </span>

          <!-- 编码：等宽字体 + 悬停复制 -->
          <span v-else-if="col.type === 'code'" class="erp-code">
            {{ cellText(row, col) }}
            <span class="copy" title="复制" @click.stop="copyCode(cellText(row, col))">⧉</span>
          </span>

          <!-- 序号：indexBase 用于前端分页时续号 -->
          <span v-else-if="col.type === 'index'" class="text-muted">{{ $index + 1 + (col.indexBase ?? 0) }}</span>

          <!-- 数字 / 金额 / 普通文本 -->
          <span v-else :class="{ num: isNumeric(col) }">{{ cellText(row, col) }}</span>
        </template>
      </template>
    </el-table-column>

    <el-table-column
      v-if="hasOperation"
      label="操作"
      :width="operationWidth"
      align="right"
      fixed="right"
    >
      <template #default="{ row, $index }">
        <div v-if="$index >= 0" class="row-ops">
          <slot name="operation" :row="row" />
        </div>
      </template>
    </el-table-column>
  </el-table>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.row-ops {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  white-space: nowrap;

  :deep(.el-button.is-link) {
    height: auto;
    padding: 0;
    font-size: t.$font-sm;
    font-weight: 400;
  }

  /* Element Plus 默认给相邻按钮加 margin-left: 12px，会和 gap 叠加导致内容溢出错位，
     4 个操作按钮时会把最左侧的「修改」挤出单元格被裁掉，这里统一清除。 */
  :deep(.el-button + .el-button) {
    margin-left: 0;
  }
}
</style>
