<script setup lang="ts" name="PrintDesignerPreview">
import type { PrintDesign } from './types'
import { sampleDataFor, sampleItemsFor } from './types'
import { buildPreviewHtml } from './html'

const props = defineProps<{
  design: PrintDesign
  bizType?: string | null
}>()

const PX_PER_MM = 3.2

const html = computed(() =>
  buildPreviewHtml(props.design, sampleDataFor(props.bizType), sampleItemsFor(props.bizType))
)

const frameStyle = computed(() => ({
  width: `${props.design.page.widthMm * PX_PER_MM + 32}px`,
  height: `${Math.min(props.design.page.heightMm * PX_PER_MM + 32, 760)}px`
}))
</script>

<template>
  <div class="pd-preview">
    <iframe :srcdoc="html" class="pd-preview-frame" :style="frameStyle" title="打印预览" />
    <div class="pd-preview-tip">样例数据预览；二维码与 LOGO 以虚线占位示意，最终由渲染服务生成</div>
  </div>
</template>

<style scoped lang="scss">
.pd-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.pd-preview-frame {
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: #f0f1f3;
  max-width: 100%;
}
.pd-preview-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #a0a6b0;
}
</style>
