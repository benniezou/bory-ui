<script setup lang="ts" name="PrintDesignerComponentPanel">
import type { PrintElementType } from './types'

const emit = defineEmits<{
  (e: 'add', type: PrintElementType): void
}>()

const groups: Array<{
  title: string
  items: Array<{ type: PrintElementType; label: string; icon: string; desc: string }>
}> = [
  {
    title: '内容',
    items: [
      { type: 'text', label: '文本', icon: 'EditPen', desc: '静态文字' },
      { type: 'field', label: '业务字段', icon: 'Link', desc: '绑定打印数据' },
      { type: 'html', label: 'HTML 片段', icon: 'Document', desc: '高级自定义' }
    ]
  },
  {
    title: '表格与图形',
    items: [
      { type: 'table', label: '表格', icon: 'Grid', desc: '固定行列' },
      { type: 'qr', label: '二维码', icon: 'Postcard', desc: '字段拼接内容' },
      { type: 'logo', label: '公司LOGO', icon: 'Picture', desc: '渲染时替换' },
      { type: 'line', label: '分割线', icon: 'Minus', desc: '高度即线粗' }
    ]
  }
]
</script>

<template>
  <div class="pd-panel">
    <div v-for="group in groups" :key="group.title" class="pd-group">
      <div class="pd-group-title">{{ group.title }}</div>
      <button v-for="item in group.items" :key="item.type" type="button" class="pd-item" @click="emit('add', item.type)">
        <el-icon class="pd-item-icon"><component :is="item.icon" /></el-icon>
        <span class="pd-item-label">{{ item.label }}</span>
        <span class="pd-item-desc">{{ item.desc }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.pd-panel {
  width: 176px;
  flex: none;
  border-right: 1px solid var(--el-border-color-light);
  background: #fff;
  overflow-y: auto;
  padding: 12px;
}
.pd-group + .pd-group {
  margin-top: 14px;
}
.pd-group-title {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}
.pd-item {
  width: 100%;
  display: grid;
  grid-template-columns: 18px 1fr;
  grid-template-rows: auto auto;
  column-gap: 8px;
  align-items: center;
  padding: 8px 10px;
  margin-bottom: 6px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
  text-align: left;
  transition: all 0.15s;
  &:hover {
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
}
.pd-item-icon {
  grid-row: span 2;
  font-size: 16px;
}
.pd-item-label {
  font-size: 13px;
  line-height: 1.2;
}
.pd-item-desc {
  font-size: 11px;
  color: #a0a6b0;
  line-height: 1.2;
}
.pd-item:hover .pd-item-desc {
  color: var(--el-color-primary-light-3);
}
</style>
