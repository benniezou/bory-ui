<script setup lang="ts" name="AssetDepreciationReverseDialog">
/**
 * 折旧冲销对话框
 *
 * - 仅 POSTED 且非 REVERSAL 批次可冲销（按钮侧已过滤，这里再兜底提示）
 * - 原因必填（≤200 字），服务端会把冲销批与原批双向回写
 */
import type { AssetDepreciation } from '@/types/api/gad/asset/base/depreciation'
import { reverseDepreciation } from '@/api/gad/asset/base/depreciation'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const current = ref<AssetDepreciation>({})
const reason = ref('')

/** 实例序号：旧请求的响应不得关闭/污染新实例 */
let token = 0

function open(row: AssetDepreciation) {
  token++
  current.value = row
  reason.value = ''
  submitting.value = false
  visible.value = true
}

/** 提交中禁止 X/ESC/遮罩关闭，避免关闭后重开造成重复回写 */
function handleBeforeClose(done: () => void) {
  if (submitting.value) return
  done()
}

function submitForm() {
  if (current.value.batchType === 'REVERSAL') {
    proxy?.$modal.msgWarning('冲销批次不能再冲销')
    return
  }
  const text = reason.value.trim()
  if (!text) {
    proxy?.$modal.msgWarning('请填写冲销原因')
    return
  }
  if (text.length > 200) {
    proxy?.$modal.msgWarning('冲销原因不能超过 200 字')
    return
  }
  submitting.value = true
  const myToken = token
  reverseDepreciation(current.value.id!, { reason: text })
    .then((res) => {
      if (myToken !== token) return
      proxy?.$modal.msgSuccess(`冲销成功，冲销批次ID：${res.data || '-'}`)
      visible.value = false
      emit('success')
    })
    .finally(() => {
      if (myToken === token) submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    title="折旧冲销"
    width="520px"
    append-to-body
    :close-on-click-modal="false"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    :before-close="handleBeforeClose"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="冲销会生成一张负额冲销批次，并把原批置为「已冲销」；账期释放后可重算。"
      style="margin-bottom: 12px"
    />
    <el-descriptions :column="1" border size="small" class="summary">
      <el-descriptions-item label="批次号">{{ current.batchNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="计提期间">{{ current.periodMonth || '-' }}</el-descriptions-item>
      <el-descriptions-item label="计提总额">{{ Number(current.totalDepreciationAmount ?? 0).toFixed(2) }}</el-descriptions-item>
    </el-descriptions>
    <el-form label-width="90px">
      <el-form-item label="冲销原因" required>
        <el-input v-model="reason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="如：计提期间选错" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button :disabled="submitting" @click="visible = false">取消</el-button>
      <el-button type="danger" :loading="submitting" @click="submitForm">确认冲销</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.summary {
  margin-bottom: 12px;
}
</style>
