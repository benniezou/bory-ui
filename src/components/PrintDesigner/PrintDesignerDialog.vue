<script setup lang="ts" name="PrintDesignerDialog">
/**
 * 可视化设计器（Word 风格画布）
 *
 * - 仅草稿可编辑；保存时同步写回 htmlContent（渲染用 XHTML 片段）与 designJson（画布快照）
 * - 已批准的模板需先在列表「升版」生成新草稿后再设计
 */
import type { PrintTemplate } from '@/types/api/print/template'
import type { PrintDesign, PrintDesignElement, PrintElementProps, PrintElementType, PrintTableModel } from './types'
import { createElement, emptyDesign, fieldsOf, itemFieldsOf, parseDesign } from './types'
import { buildTemplateFragment } from './html'
import { getTemplate, updateTemplate } from '@/api/print/template'
import ComponentPanel from './ComponentPanel.vue'
import DesignerCanvas from './DesignerCanvas.vue'
import PropertyPanel from './PropertyPanel.vue'
import TableEditor from './TableEditor.vue'
import PrintPreview from './PrintPreview.vue'

const emit = defineEmits<{
  (e: 'saved'): void
}>()

const { proxy } = getCurrentInstance()

const PRESETS: Record<string, { label: string; w: number; h: number }> = {
  A4: { label: 'A4 纵向', w: 210, h: 297 },
  A5: { label: 'A5 纵向', w: 148, h: 210 },
  LABEL100: { label: '标签 100×100', w: 100, h: 100 }
}

const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const dirty = ref(false)
const zoom = ref(1)
const presetKey = ref('A4')
const selectedId = ref<string | null>(null)
const template = ref<PrintTemplate | null>(null)
const design = reactive<PrintDesign>(emptyDesign())
const previewVisible = ref(false)
const tableEditorVisible = ref(false)

const fields = computed(() => fieldsOf(template.value?.bizType))
const itemFields = computed(() => itemFieldsOf(template.value?.bizType))
const selectedElement = computed(() => design.elements.find((item: PrintDesignElement) => item.id === selectedId.value) ?? null)
const selectedTable = computed<PrintTableModel | null>(() =>
  selectedElement.value?.type === 'table' ? selectedElement.value.props.table ?? null : null
)

watch(
  design,
  () => {
    if (visible.value && !loading.value) dirty.value = true
  },
  { deep: true }
)

async function open(id: string): Promise<void> {
  visible.value = true
  loading.value = true
  saving.value = false
  dirty.value = false
  zoom.value = 1
  selectedId.value = null
  template.value = null
  Object.assign(design, emptyDesign())
  try {
    const res = await getTemplate(id)
    const tpl = res.data
    if (!tpl) {
      proxy.$modal.msgError('模板不存在')
      visible.value = false
      return
    }
    if (tpl.stat !== '0') {
      proxy.$modal.msgError('仅草稿可设计，已批准模板请先「升版」生成新草稿')
      visible.value = false
      return
    }
    template.value = tpl
    const loaded = parseDesign(tpl.designJson, tpl.widthMm || 210, tpl.heightMm || 297)
    if (!loaded.elements.length && tpl.htmlContent) {
      loaded.elements.push({
        id: 'el_legacy_html',
        type: 'html',
        x: 0,
        y: 0,
        w: loaded.page.widthMm,
        h: loaded.page.heightMm,
        props: { fontSize: 12, align: 'left', color: '#000000', text: tpl.htmlContent }
      })
    }
    Object.assign(design, loaded)
    presetKey.value = detectPreset()
    await nextTick()
    dirty.value = false
  } finally {
    loading.value = false
  }
}

defineExpose({ open })

function detectPreset(): string {
  for (const [key, preset] of Object.entries(PRESETS)) {
    if (design.page.widthMm === preset.w && design.page.heightMm === preset.h) return key
  }
  return 'CUSTOM'
}

function applyPreset(key: string): void {
  const preset = PRESETS[key]
  if (!preset) return
  design.page.widthMm = preset.w
  design.page.heightMm = preset.h
}

function zoomBy(delta: number): void {
  zoom.value = Math.min(2, Math.max(0.5, Math.round((zoom.value + delta) * 10) / 10))
}

function addElement(type: PrintElementType): void {
  const index = design.elements.length
  const element = createElement(type, 15 + (index % 5) * 6, 20 + (index % 8) * 6)
  design.elements.push(element)
  selectedId.value = element.id
}

type ElementPatch = Partial<PrintDesignElement> & { props?: Partial<PrintElementProps> }

function applyPatch(payload: { id: string; patch: ElementPatch }): void {
  const element = design.elements.find((item: PrintDesignElement) => item.id === payload.id)
  if (!element) return
  const { props: propsPatch, ...rest } = payload.patch
  Object.assign(element, rest)
  if (propsPatch) Object.assign(element.props, propsPatch)
}

function onPropertyUpdate(patch: ElementPatch): void {
  if (selectedId.value) applyPatch({ id: selectedId.value, patch })
}

function removeSelected(): void {
  design.elements = design.elements.filter((item: PrintDesignElement) => item.id !== selectedId.value)
  selectedId.value = null
}

function applyTable(table: PrintTableModel): void {
  if (selectedElement.value?.type === 'table') {
    selectedElement.value.props.table = table
  }
}

function save(): void {
  const tpl = template.value
  if (!tpl) return
  saving.value = true
  const payload: PrintTemplate = {
    ...tpl,
    widthMm: design.page.widthMm,
    heightMm: design.page.heightMm,
    paperSize: `${design.page.widthMm}×${design.page.heightMm} mm`,
    designJson: JSON.stringify(design),
    htmlContent: buildTemplateFragment(design)
  }
  updateTemplate(payload)
    .then(() => {
      template.value = { ...tpl, ...payload }
      dirty.value = false
      proxy.$modal.msgSuccess('草稿已保存')
      emit('saved')
    })
    .finally(() => {
      saving.value = false
    })
}

function beforeClose(done: () => void): void {
  if (!dirty.value) {
    done()
    return
  }
  proxy.$modal
    .confirm('设计内容尚未保存，确定关闭？')
    .then(() => {
      dirty.value = false
      done()
    })
    .catch(() => {})
}
</script>

<template>
  <el-dialog
    v-model="visible"
    fullscreen
    class="pd-designer-dialog"
    :close-on-click-modal="false"
    :before-close="beforeClose"
    destroy-on-close
  >
    <template #header>
      <div class="pd-header">
        <div class="pd-header-title">
          模板设计器
          <span v-if="template" class="pd-header-sub">{{ template.templateCode }} · v{{ template.version }}</span>
        </div>
        <div class="pd-header-actions">
          <el-select v-model="presetKey" size="small" style="width: 128px" @change="applyPreset">
            <el-option v-for="(preset, key) in PRESETS" :key="key" :label="preset.label" :value="key" />
            <el-option label="自定义" value="CUSTOM" />
          </el-select>
          <el-input-number
            v-model="design.page.widthMm"
            :min="40"
            :max="500"
            :step="1"
            size="small"
            controls-position="right"
            style="width: 110px"
            @change="presetKey = detectPreset()"
          />
          <span class="pd-times">×</span>
          <el-input-number
            v-model="design.page.heightMm"
            :min="40"
            :max="500"
            :step="1"
            size="small"
            controls-position="right"
            style="width: 110px"
            @change="presetKey = detectPreset()"
          />
          <span class="pd-unit">mm</span>
          <el-divider direction="vertical" />
          <el-button size="small" circle icon="ZoomOut" @click="zoomBy(-0.1)" />
          <span class="pd-zoom">{{ Math.round(zoom * 100) }}%</span>
          <el-button size="small" circle icon="ZoomIn" @click="zoomBy(0.1)" />
          <el-divider direction="vertical" />
          <el-button size="small" icon="View" @click="previewVisible = true">预览</el-button>
          <el-button size="small" type="primary" icon="Check" :loading="saving" @click="save">保存草稿</el-button>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="pd-body">
      <ComponentPanel @add="addElement" />
      <DesignerCanvas
        class="pd-canvas"
        :design="design"
        :selected-id="selectedId"
        :zoom="zoom"
        @select="selectedId = $event"
        @update="applyPatch"
      />
      <PropertyPanel
        :element="selectedElement"
        :fields="fields"
        @update="onPropertyUpdate"
        @remove="removeSelected"
        @edit-table="tableEditorVisible = true"
      />
    </div>
  </el-dialog>

  <TableEditor
    v-model="tableEditorVisible"
    :table="selectedTable"
    :item-fields="itemFields"
    :box-width-mm="selectedElement?.w ?? 120"
    @apply="applyTable"
  />

  <el-dialog v-model="previewVisible" title="打印预览（样例数据）" width="760px" append-to-body>
    <PrintPreview :design="design" :biz-type="template?.bizType" />
  </el-dialog>
</template>

<style scoped lang="scss">
.pd-designer-dialog {
  :deep(.el-dialog__header) {
    padding: 10px 16px;
    border-bottom: 1px solid var(--el-border-color-light);
  }
  :deep(.el-dialog__body) {
    padding: 0;
  }
}
.pd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.pd-header-title {
  font-size: 16px;
  font-weight: 600;
}
.pd-header-sub {
  margin-left: 10px;
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}
.pd-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pd-times {
  color: #909399;
}
.pd-unit {
  font-size: 12px;
  color: #909399;
}
.pd-zoom {
  font-size: 12px;
  color: #606266;
  min-width: 42px;
  text-align: center;
}
.pd-body {
  display: flex;
  height: calc(100vh - 96px);
  overflow: hidden;
}
.pd-canvas {
  flex: 1;
  min-width: 0;
}
</style>
