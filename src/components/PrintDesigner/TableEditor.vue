<script setup lang="ts" name="PrintDesignerTableEditor">
import type { PrintFieldOption, PrintTableModel } from './types'

const props = defineProps<{
  modelValue: boolean
  table: PrintTableModel | null
  /** 明细循环可绑定的字段（来自业务类型的明细字段目录） */
  itemFields?: PrintFieldOption[]
  /** 表格元素宽度(mm)，用于「均分」列宽的默认值 */
  boxWidthMm?: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'apply', table: PrintTableModel): void
}>()

const draft = reactive<PrintTableModel>({
  rows: 2,
  cols: 3,
  header: true,
  loop: false,
  cells: [],
  colWidths: [],
  cellPaddingMm: 1,
  summaryRows: []
})

function evenWidths(cols: number): number[] {
  const box = props.boxWidthMm && props.boxWidthMm > 0 ? props.boxWidthMm : 120
  const each = Math.round((box / cols) * 10) / 10
  return Array.from({ length: cols }, () => each)
}

const TOKEN_HINT = '{{字段key}}'
const ITEM_TOKEN_HINT = '{{item.字段}}'
const ITEM_TOKEN_EXAMPLE = '{{item.materialCode}}'

function itemToken(key: string): string {
  return `{{item.${key}}}`
}

watch(
  () => props.modelValue,
  (open: boolean) => {
    if (!open) return
    const src = props.table
    draft.rows = src?.rows ?? 2
    draft.cols = src?.cols ?? 3
    draft.header = src?.header ?? true
    draft.loop = src?.loop ?? false
    draft.cells = normalize(src?.cells, draft.rows, draft.cols)
    draft.cellPaddingMm = src?.cellPaddingMm ?? 1
    draft.summaryRows = (src?.summaryRows ?? []).map((row: string[]) => [...row])
    const widths = src?.colWidths
    draft.colWidths =
      widths && widths.length === draft.cols && widths.every((w: number) => w > 0) ? [...widths] : evenWidths(draft.cols)
  }
)

function normalize(cells: string[][] | undefined, rows: number, cols: number): string[][] {
  const next: string[][] = []
  for (let r = 0; r < rows; r++) {
    next.push(Array.from({ length: cols }, (_, c) => cells?.[r]?.[c] ?? ''))
  }
  return next
}

watch(
  () => [draft.rows, draft.cols] as const,
  ([rows, cols]: readonly [number, number]) => {
    draft.cells = normalize(draft.cells, rows, cols)
  }
)

watch(
  () => draft.cols,
  (cols: number) => {
    if (draft.colWidths.length !== cols) draft.colWidths = evenWidths(cols)
    draft.summaryRows = draft.summaryRows.map((row: string[]) => Array.from({ length: cols }, (_, c) => row[c] ?? ''))
  }
)

function addSummaryRow(): void {
  draft.summaryRows.push(Array.from({ length: draft.cols }, () => ''))
}

function removeSummaryRow(index: number): void {
  draft.summaryRows.splice(index, 1)
}

function visible(): void {
  emit('update:modelValue', true)
}

function close(): void {
  emit('update:modelValue', false)
}

function apply(): void {
  const summary = draft.loop
    ? draft.summaryRows
        .map((row: string[]) => Array.from({ length: draft.cols }, (_, c) => row[c] ?? ''))
        .filter((row: string[]) => row.some((cell: string) => cell.trim() !== ''))
    : []
  emit('apply', {
    rows: draft.rows,
    cols: draft.cols,
    header: draft.header,
    loop: draft.loop,
    cells: normalize(draft.cells, draft.rows, draft.cols),
    colWidths: draft.colWidths.every((w: number) => w > 0) ? [...draft.colWidths] : undefined,
    cellPaddingMm: Math.min(Math.max(draft.cellPaddingMm ?? 1, 0.2), 4),
    summaryRows: summary.length ? summary : undefined
  })
  close()
}

defineExpose({ visible })
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="编辑表格"
    width="720px"
    append-to-body
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="te-toolbar">
      <span class="te-label">行</span>
      <el-input-number v-model="draft.rows" :min="1" :max="30" size="small" controls-position="right" style="width: 100px" />
      <span class="te-label">列</span>
      <el-input-number v-model="draft.cols" :min="1" :max="10" size="small" controls-position="right" style="width: 100px" />
      <el-checkbox v-model="draft.header">首行为表头</el-checkbox>
      <el-checkbox v-model="draft.loop">明细循环</el-checkbox>
      <span class="te-tip">{{ draft.loop ? '数据行按明细逐条展开' : '单元格内可直接写占位' }}</span>
    </div>
    <div class="te-toolbar">
      <span class="te-label">行密度</span>
      <el-input-number
        v-model="draft.cellPaddingMm"
        :min="0.2"
        :max="4"
        :step="0.1"
        :precision="1"
        size="small"
        controls-position="right"
        style="width: 100px"
      />
      <span class="te-tip-inline">mm 内边距，越小行越紧</span>
      <span class="te-label" style="margin-left: 12px">列宽</span>
      <div v-for="c in draft.cols" :key="`w${c}`" class="te-width-item">
        <span class="te-width-label">{{ c }}</span>
        <el-input-number
          :model-value="draft.colWidths[c - 1]"
          :min="2"
          :max="200"
          :step="0.5"
          :precision="1"
          size="small"
          controls-position="right"
          style="width: 92px"
          @update:model-value="(v: number | undefined) => (draft.colWidths[c - 1] = Number(v) || 0)"
        />
      </div>
      <el-button size="small" @click="draft.colWidths = evenWidths(draft.cols)">均分</el-button>
      <span class="te-tip-inline">按比例分配表宽，合计无需准确</span>
    </div>
    <div v-if="draft.loop" class="te-loop-hint">
      表头行写列标题；数据行写 {{ ITEM_TOKEN_HINT }} 占位，例如 {{ ITEM_TOKEN_EXAMPLE }}。可用明细字段：
      <el-tag v-for="field in itemFields || []" :key="field.key" size="small" type="info" class="te-field-tag">
        {{ field.label }} {{ itemToken(field.key) }}
      </el-tag>
    </div>
    <template v-if="draft.loop">
      <div class="te-toolbar">
        <el-button size="small" @click="addSummaryRow">＋ 添加汇总行（仅末页）</el-button>
        <span class="te-tip-inline">打印时汇总行只追加在最后一页的数据行之后，单元格可写 {{ TOKEN_HINT }} 引用主表字段</span>
      </div>
      <div v-if="draft.summaryRows.length" class="te-summary">
        <div
          v-for="(srow, si) in draft.summaryRows"
          :key="`s${si}`"
          class="te-summary-row"
          :style="{ gridTemplateColumns: `repeat(${draft.cols}, minmax(0, 1fr)) 28px` }"
        >
          <el-input
            v-for="c in draft.cols"
            :key="c"
            :model-value="srow[c - 1]"
            size="small"
            class="te-cell is-summary"
            placeholder="合计"
            @update:model-value="(v: string) => (draft.summaryRows[si][c - 1] = v)"
          />
          <el-button size="small" text type="danger" icon="Delete" @click="removeSummaryRow(si)" />
        </div>
      </div>
    </template>
    <div class="te-grid" :style="{ gridTemplateColumns: `repeat(${draft.cols}, minmax(0, 1fr))` }">
      <template v-for="r in draft.rows" :key="r">
        <el-input
          v-for="c in draft.cols"
          :key="`c${r}-${c}`"
          :model-value="draft.cells[r - 1]?.[c - 1]"
          size="small"
          class="te-cell"
          :class="{ 'is-header': draft.header && r === 1 }"
          @update:model-value="(v: string) => (draft.cells[r - 1][c - 1] = v)"
        />
      </template>
    </div>
    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" @click="apply">应用</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.te-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.te-label {
  font-size: 13px;
  color: #606266;
}
.te-tip {
  font-size: 12px;
  color: #a0a6b0;
  margin-left: auto;
}
.te-tip-inline {
  font-size: 12px;
  color: #a0a6b0;
}
.te-width-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.te-width-label {
  font-size: 12px;
  color: #909399;
}
.te-loop-hint {
  font-size: 12px;
  color: #606266;
  line-height: 1.9;
  margin-bottom: 12px;
}
.te-field-tag {
  margin-left: 6px;
}
.te-grid {
  display: grid;
  gap: 6px;
  max-height: 420px;
  overflow: auto;
}
.te-cell.is-header :deep(.el-input__wrapper) {
  background: #f5f7fa;
  font-weight: 600;
}
.te-summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}
.te-summary-row {
  display: grid;
  gap: 6px;
  align-items: center;
}
.te-cell.is-summary :deep(.el-input__wrapper) {
  background: #fdf6e8;
  font-weight: 600;
}
</style>
