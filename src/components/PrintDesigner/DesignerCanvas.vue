<script setup lang="ts" name="PrintDesignerCanvas">
/**
 * 设计器画布：mm 坐标系（基准 3.2px/mm × 缩放），支持拖拽移动与右下角缩放
 */
import type { PrintDesign, PrintDesignElement } from './types'

const props = defineProps<{
  design: PrintDesign
  selectedId: string | null
  zoom: number
}>()

const emit = defineEmits<{
  (e: 'select', id: string | null): void
  (e: 'update', payload: { id: string; patch: Partial<PrintDesignElement> }): void
}>()

const PX_PER_MM = 3.2
const scale = computed(() => PX_PER_MM * props.zoom)

const pageStyle = computed(() => ({
  width: `${props.design.page.widthMm * scale.value}px`,
  height: `${props.design.page.heightMm * scale.value}px`
}))

function px(mm: number): string {
  return `${mm * scale.value}px`
}

function fontPx(pt: number): string {
  return `${Math.max(6, pt * 0.3528 * scale.value)}px`
}

function elStyle(e: PrintDesignElement): Record<string, string> {
  return { left: px(e.x), top: px(e.y), width: px(e.w), height: px(e.h) }
}

function textStyle(e: PrintDesignElement): Record<string, string> {
  const p = e.props
  return {
    fontSize: fontPx(p.fontSize ?? 12),
    fontWeight: p.bold ? 'bold' : 'normal',
    textAlign: p.align ?? 'left',
    color: p.color || '#000'
  }
}

function lineStyle(e: PrintDesignElement): Record<string, string> {
  return { borderTop: `${px(Math.max(e.h, 0.2))} solid #000` }
}

function tableCellText(e: PrintDesignElement, r: number, c: number): string {
  return e.props.table?.cells[r]?.[c] ?? ''
}

function colWidthStyle(e: PrintDesignElement, c: number): Record<string, string> | undefined {
  const t = e.props.table
  if (!t || !t.colWidths || t.colWidths.length !== t.cols || !t.colWidths.every((w) => w > 0)) return undefined
  const sum = t.colWidths.reduce((a, b) => a + b, 0)
  return { width: `${((t.colWidths[c] * 100) / sum).toFixed(2)}%` }
}

function cellPadStyle(e: PrintDesignElement): Record<string, string> {
  const pad = Math.min(Math.max(e.props.table?.cellPaddingMm ?? 1, 0.2), 4)
  return { padding: `${Math.max(1, pad * scale.value)}px` }
}

function tokenLabel(e: PrintDesignElement): string {
  return '{' + '{' + (e.props.field || '') + '}' + '}'
}

let drag: {
  id: string
  mode: 'move' | 'resize'
  startX: number
  startY: number
  x: number
  y: number
  w: number
  h: number
  minW: number
  minH: number
} | null = null

function roundHalf(value: number): number {
  return Math.round(value * 2) / 2
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function onPointerDown(ev: PointerEvent, el: PrintDesignElement, mode: 'move' | 'resize'): void {
  ev.preventDefault()
  ev.stopPropagation()
  emit('select', el.id)
  drag = {
    id: el.id,
    mode,
    startX: ev.clientX,
    startY: ev.clientY,
    x: el.x,
    y: el.y,
    w: el.w,
    h: el.h,
    minW: el.type === 'line' ? 5 : 4,
    minH: el.type === 'line' ? 0.2 : 2
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag, { once: true })
  window.addEventListener('pointercancel', endDrag, { once: true })
}

function onPointerMove(ev: PointerEvent): void {
  if (!drag) return
  const dx = (ev.clientX - drag.startX) / scale.value
  const dy = (ev.clientY - drag.startY) / scale.value
  const page = props.design.page
  if (drag.mode === 'move') {
    emit('update', {
      id: drag.id,
      patch: {
        x: clamp(roundHalf(drag.x + dx), 0, Math.max(page.widthMm - drag.w, 0)),
        y: clamp(roundHalf(drag.y + dy), 0, Math.max(page.heightMm - drag.h, 0))
      }
    })
  } else {
    emit('update', {
      id: drag.id,
      patch: {
        w: clamp(roundHalf(drag.w + dx), drag.minW, page.widthMm - drag.x),
        h: clamp(roundHalf(drag.h + dy), drag.minH, page.heightMm - drag.y)
      }
    })
  }
}

function endDrag(): void {
  drag = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
})
</script>

<template>
  <div class="pd-canvas-scroll">
    <div class="pd-page" :style="pageStyle" @pointerdown.self="emit('select', null)">
      <div
        v-for="el in design.elements"
        :key="el.id"
        class="pd-el"
        :class="{ selected: el.id === selectedId }"
        :style="elStyle(el)"
        @pointerdown="onPointerDown($event, el, 'move')"
      >
        <div v-if="el.type === 'text'" class="pd-text" :style="textStyle(el)">{{ el.props.text }}</div>
        <div v-else-if="el.type === 'field'" class="pd-text pd-token" :style="textStyle(el)">
          {{ tokenLabel(el) }}
        </div>
        <div v-else-if="el.type === 'html'" class="pd-html" v-html="el.props.text || ''"></div>
        <div v-else-if="el.type === 'qr'" class="pd-ph">二维码</div>
        <div v-else-if="el.type === 'logo'" class="pd-ph">LOGO</div>
        <div v-else-if="el.type === 'line'" class="pd-line" :style="lineStyle(el)"></div>
        <table v-else-if="el.type === 'table'" class="pd-table" :style="{ fontSize: fontPx(el.props.fontSize ?? 10) }">
          <tbody>
            <tr v-for="r in (el.props.table?.rows || 0)" :key="r">
              <td
                v-for="c in (el.props.table?.cols || 0)"
                :key="c"
                :class="{ 'is-header': el.props.table?.header && r === 1 }"
                :style="[r === 1 ? colWidthStyle(el, c - 1) : undefined, cellPadStyle(el)]"
              >
                {{ tableCellText(el, r - 1, c - 1) }}
              </td>
            </tr>
            <template v-if="el.props.table?.loop">
              <tr v-for="(srow, si) in (el.props.table?.summaryRows || [])" :key="`s${si}`" class="is-summary">
                <td v-for="c in (el.props.table?.cols || 0)" :key="c" :style="cellPadStyle(el)">
                  {{ srow[c - 1] }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
        <div v-if="el.id === selectedId" class="pd-handle" @pointerdown.stop="onPointerDown($event, el, 'resize')"></div>
      </div>
      <div v-if="!design.elements.length" class="pd-empty">从左侧「组件」面板添加元素开始设计</div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.pd-canvas-scroll {
  height: 100%;
  overflow: auto;
  padding: 24px;
  background: #eef0f3;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}
.pd-page {
  position: relative;
  flex: none;
  background: #fff;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
  background-image:
    repeating-linear-gradient(0deg, rgba(64, 158, 255, 0.08) 0 1px, transparent 1px 16px),
    repeating-linear-gradient(90deg, rgba(64, 158, 255, 0.08) 0 1px, transparent 1px 16px);
}
.pd-el {
  position: absolute;
  box-sizing: border-box;
  cursor: move;
  outline: 1px dashed transparent;
  &:hover {
    outline-color: #a8c6f0;
  }
  &.selected {
    outline: 1.5px solid #409eff;
    z-index: 10;
  }
}
.pd-text {
  width: 100%;
  height: 100%;
  overflow: hidden;
  white-space: pre-wrap;
  line-height: 1.3;
  word-break: break-all;
}
.pd-token {
  color: #7a5af8;
}
.pd-html {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.pd-ph {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed #bbb;
  color: #aaa;
  font-size: 12px;
  box-sizing: border-box;
  background: rgba(250, 250, 250, 0.6);
}
.pd-line {
  width: 100%;
}
.pd-table {
  width: 100%;
  height: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  td {
    border: 1px solid #999;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    &.is-header {
      font-weight: bold;
      background: #f7f8fa;
    }
  }
  tr.is-summary td {
    font-weight: 600;
    background: #fdf6e8;
  }
}
.pd-handle {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 9px;
  height: 9px;
  background: #409eff;
  border-radius: 2px;
  cursor: nwse-resize;
  z-index: 11;
}
.pd-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #b9bec7;
  font-size: 14px;
  pointer-events: none;
}
</style>
