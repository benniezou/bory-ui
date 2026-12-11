<script setup lang="ts" name="PrintDesignerPropertyPanel">
import type { PrintDesignElement, PrintElementProps, PrintFieldOption } from './types'
import { ELEMENT_TYPE_LABELS } from './types'

const props = defineProps<{
  element: PrintDesignElement | null
  fields: PrintFieldOption[]
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<PrintDesignElement> & { props?: Partial<PrintElementProps> }): void
  (e: 'remove'): void
  (e: 'edit-table'): void
}>()

const hasFont = computed(() => {
  const t = props.element?.type
  return t === 'text' || t === 'field' || t === 'table'
})

const isPageField = computed(() => {
  const key = props.element?.props.field
  return key === 'pageNo' || key === 'pageCount'
})

const TOKEN_HINT = '{{字段key}}'
const LOOP_TIP = '数据行按明细逐条展开，行内用 {{item.字段}} 占位（如 {{item.materialCode}}）'
const STATIC_TIP = `单元格内可直接写 ${TOKEN_HINT} 占位`

function setNum(field: 'x' | 'y' | 'w' | 'h', value: number | undefined): void {
  if (typeof value === 'number') emit('update', { [field]: value })
}

function setProp(patch: Partial<PrintElementProps>): void {
  emit('update', { props: patch })
}
</script>

<template>
  <div class="pd-props">
    <template v-if="element">
      <div class="pd-props-head">
        <span>{{ ELEMENT_TYPE_LABELS[element.type] }}</span>
        <span class="pd-props-id">{{ element.id }}</span>
      </div>

      <div class="pd-section">
        <div class="pd-section-title">位置与尺寸（mm）</div>
        <div class="pd-grid2">
          <el-input-number :model-value="element.x" :min="0" :step="1" size="small" controls-position="right" @update:model-value="setNum('x', $event)">
            <template #prefix>X</template>
          </el-input-number>
          <el-input-number :model-value="element.y" :min="0" :step="1" size="small" controls-position="right" @update:model-value="setNum('y', $event)">
            <template #prefix>Y</template>
          </el-input-number>
          <el-input-number :model-value="element.w" :min="2" :step="1" size="small" controls-position="right" @update:model-value="setNum('w', $event)">
            <template #prefix>宽</template>
          </el-input-number>
          <el-input-number
            :model-value="element.h"
            :min="element.type === 'line' ? 0.2 : 2"
            :step="element.type === 'line' ? 0.1 : 1"
            size="small"
            controls-position="right"
            @update:model-value="setNum('h', $event)"
          >
            <template #prefix>{{ element.type === 'line' ? '粗' : '高' }}</template>
          </el-input-number>
        </div>
      </div>

      <div v-if="element.type === 'text'" class="pd-section">
        <div class="pd-section-title">文本内容</div>
        <el-input
          type="textarea"
          :rows="3"
          :model-value="element.props.text"
          @update:model-value="setProp({ text: $event })"
        />
      </div>

      <div v-if="element.type === 'html'" class="pd-section">
        <div class="pd-section-title">HTML 片段（原样输出）</div>
        <el-input
          type="textarea"
          :rows="8"
          :model-value="element.props.text"
          placeholder="仅支持 CSS 2.1 子集（渲染引擎为 openhtmltopdf）"
          @update:model-value="setProp({ text: $event })"
        />
      </div>

      <div v-if="element.type === 'field'" class="pd-section">
        <div class="pd-section-title">绑定业务字段</div>
        <el-select
          :model-value="element.props.field"
          size="small"
          filterable
          style="width: 100%"
          @update:model-value="setProp({ field: $event })"
        >
          <el-option v-for="item in fields" :key="item.key" :label="`${item.label} (${item.key})`" :value="item.key" />
        </el-select>
        <el-input
          :model-value="element.props.fallback"
          size="small"
          placeholder="字段为空时的占位文案（可选）"
          style="margin-top: 8px"
          @update:model-value="setProp({ fallback: $event })"
        />
        <div class="pd-tip">{{ isPageField ? '页码/总页数由渲染服务逐页代入，空值文案不生效' : '落纸时替换为业务数据' }}</div>
      </div>

      <div v-if="element.type === 'qr'" class="pd-section">
        <div class="pd-section-title">二维码内容字段</div>
        <el-select
          :model-value="element.props.qrFields || []"
          size="small"
          multiple
          collapse-tags
          style="width: 100%"
          placeholder="选择参与拼接的字段"
          @update:model-value="setProp({ qrFields: $event })"
        >
          <el-option v-for="item in fields" :key="item.key" :label="`${item.label} (${item.key})`" :value="item.key" />
        </el-select>
        <div class="pd-tip">按选择顺序拼接字段值，二维码图像由渲染服务生成</div>
      </div>

      <div v-if="element.type === 'table'" class="pd-section">
        <div class="pd-section-title">
          表格
          <el-tag v-if="element.props.table?.loop" size="small" type="warning" effect="plain">明细循环</el-tag>
        </div>
        <el-button size="small" icon="Grid" style="width: 100%" @click="emit('edit-table')">编辑表格内容</el-button>
        <div class="pd-tip">{{ element.props.table?.loop ? LOOP_TIP : STATIC_TIP }}</div>
      </div>

      <div v-if="element.type === 'line'" class="pd-section">
        <div class="pd-tip">分割线粗细 = 高度（mm），最小 0.2mm</div>
      </div>

      <div v-if="element.type === 'logo'" class="pd-section">
        <div class="pd-tip">渲染时替换为系统配置的公司 LOGO（保持宽高比缩放）</div>
      </div>

      <div v-if="hasFont" class="pd-section">
        <div class="pd-section-title">字体与对齐</div>
        <div class="pd-row">
          <el-input-number
            :model-value="element.props.fontSize ?? 12"
            :min="6"
            :max="48"
            size="small"
            controls-position="right"
            style="width: 110px"
            @update:model-value="setProp({ fontSize: $event })"
          />
          <span class="pd-unit">pt</span>
          <el-switch
            :model-value="element.props.bold"
            size="small"
            active-text="加粗"
            @update:model-value="(v: string | number | boolean) => setProp({ bold: Boolean(v) })"
          />
        </div>
        <div class="pd-row" style="margin-top: 8px">
          <el-radio-group
            :model-value="element.props.align ?? 'left'"
            size="small"
            @update:model-value="(v: string | number | boolean) => setProp({ align: v as 'left' | 'center' | 'right' })"
          >
            <el-radio-button value="left">左</el-radio-button>
            <el-radio-button value="center">中</el-radio-button>
            <el-radio-button value="right">右</el-radio-button>
          </el-radio-group>
          <el-color-picker
            :model-value="element.props.color || '#000000'"
            size="small"
            @update:model-value="setProp({ color: $event || '#000000' })"
          />
        </div>
      </div>

      <div class="pd-props-foot">
        <el-button size="small" type="danger" plain icon="Delete" style="width: 100%" @click="emit('remove')">删除元素</el-button>
      </div>
    </template>
    <div v-else class="pd-props-placeholder">选中画布元素后编辑属性</div>
  </div>
</template>

<style scoped lang="scss">
.pd-props {
  width: 268px;
  flex: none;
  border-left: 1px solid var(--el-border-color-light);
  background: #fff;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
}
.pd-props-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 14px;
  font-weight: 600;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.pd-props-id {
  font-size: 11px;
  color: #b0b6bf;
  font-weight: 400;
}
.pd-section {
  padding: 10px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}
.pd-section-title {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}
.pd-grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.pd-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pd-unit {
  font-size: 12px;
  color: #909399;
}
.pd-tip {
  font-size: 11px;
  color: #a0a6b0;
  margin-top: 6px;
  line-height: 1.5;
}
.pd-props-foot {
  margin-top: auto;
  padding-top: 12px;
}
.pd-props-placeholder {
  margin: auto;
  color: #b9bec7;
  font-size: 13px;
}
</style>
