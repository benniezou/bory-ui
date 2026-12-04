<template>
  <div class="sql-editor" :style="{ height }" @keydown.tab.prevent>
    <el-input
      v-model="model"
      type="textarea"
      resize="none"
      :placeholder="placeholder"
      class="sql-textarea"
    />
    <div class="sql-editor-footer">{{ (dialect || 'SQL').toUpperCase() }}</div>
  </div>
</template>

<script setup lang="ts" name="SqlEditor">
/**
 * SQL 编辑器（轻量）
 *
 * 基于 el-input textarea 的等宽字体编辑器，供 SQL 视图 / SQL 模板面板使用。
 * 支持 v-model 双向绑定、height 高度、dialect 数据库类型标签。
 */
const props = withDefaults(defineProps<{
  /** SQL 文本 */
  modelValue?: string
  /** 编辑器高度 */
  height?: string
  /** 数据库类型（仅用于右下角标识） */
  dialect?: string
  /** 占位文本 */
  placeholder?: string
}>(), {
  modelValue: '',
  height: '280px',
  dialect: 'SQL',
  placeholder: '在此输入 SQL（可用 #{param} 作为参数占位）'
})

const emit = defineEmits<{ 'update:modelValue': [v: string] }>()

const model = computed({
  get: () => props.modelValue,
  set: (v: string) => emit('update:modelValue', v)
})
</script>

<style scoped>
.sql-editor {
  position: relative;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
  background: #1e1e1e;
}

.sql-editor :deep(.el-textarea),
.sql-editor :deep(.el-textarea__inner) {
  height: 100% !important;
}

.sql-editor :deep(.el-textarea__inner) {
  background: #1e1e1e;
  color: #d4d4d4;
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 13px;
  line-height: 1.6;
  border: none;
  border-radius: 0;
  padding: 10px 12px;
  box-shadow: none;
}

.sql-editor-footer {
  position: absolute;
  right: 10px;
  bottom: 4px;
  font-size: 11px;
  color: #6b6b6b;
  pointer-events: none;
}
</style>
