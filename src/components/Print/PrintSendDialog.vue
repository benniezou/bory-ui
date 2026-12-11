<script setup lang="ts" name="PrintSendDialog">
import { printerOptions } from '@/api/print/printer'
import type { PrintPrinter } from '@/types/api/print/printer'

const props = withDefaults(defineProps<{ modelValue: boolean; subject?: string }>(), { subject: '' })

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm', payload: { printerCode?: string; copies: number }): void
}>()

const printers = ref<PrintPrinter[]>([])
const printerCode = ref<string>()
const copies = ref(1)

watch(
  () => props.modelValue,
  (open: boolean) => {
    if (!open) return
    printerCode.value = undefined
    copies.value = 1
    printerOptions()
      .then((res) => {
        printers.value = res.data || []
        const preferred = printers.value.find((item: PrintPrinter) => item.isDefault === '1' && item.status === '0')
        printerCode.value = preferred?.printerCode
      })
      .catch(() => {})
  }
)

function close(): void {
  emit('update:modelValue', false)
}

function confirm(): void {
  emit('confirm', { printerCode: printerCode.value || undefined, copies: copies.value })
  close()
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="打印"
    width="420px"
    append-to-body
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="subject" class="ps-subject">{{ subject }}</div>
    <el-form label-width="70px">
      <el-form-item label="打印机">
        <el-select
          v-model="printerCode"
          clearable
          filterable
          placeholder="不绑定打印机（仅生成任务）"
          style="width: 100%"
        >
          <el-option
            v-for="p in printers"
            :key="p.printerCode"
            :label="`${p.printerName}（${p.printerCode}）`"
            :value="p.printerCode!"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="份数">
        <el-input-number v-model="copies" :min="1" :max="99" controls-position="right" style="width: 120px" />
      </el-form-item>
    </el-form>
    <div class="ps-hint">将按业务类型取已批准模板渲染 PDF 并归档；绑定打印机后由对应打印代理自动认领出纸。</div>
    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" @click="confirm">打印</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.ps-subject {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 12px;
}
.ps-hint {
  font-size: 12px;
  color: #a0a6b0;
  line-height: 1.7;
}
</style>
