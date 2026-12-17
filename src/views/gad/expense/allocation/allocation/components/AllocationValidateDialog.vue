<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { validateAllocation } from '@/api/gad/expense/allocation'
import {
  allocationStatusLabel,
  type AllocationValidateVO,
  type AllocationVO
} from '@/types/gad/expense/allocation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊单校验弹窗（只读 POST /validate）。
 *
 * - 打开时自动执行一次校验，可手动重新校验；
 * - 校验结果展示明细行数、明细金额合计、剩余金额、是否平衡/通过及后端提示信息；
 * - 校验不限制分摊单状态（草稿/已确认/已取消均可查看），不会修改数据。
 */
const props = defineProps<{
  modelValue: boolean
  record: AllocationVO | null
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const loading = ref(false)
const result = ref<AllocationValidateVO | null>(null)
let requestSeq = 0

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

async function runValidate(): Promise<void> {
  if (!props.record) {
    ElMessage.warning('缺少分摊单记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法校验')
    return
  }
  const seq = requestSeq + 1
  requestSeq = seq
  loading.value = true
  try {
    const data = await validateAllocation(props.record.id, props.companyId)
    if (seq !== requestSeq) return
    result.value = data
  } catch (error) {
    if (seq !== requestSeq) return
    result.value = null
    ElMessage.error(errorText(error, '分摊单校验失败'))
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.record] as const,
  ([isVisible]: [boolean, AllocationVO | null]) => {
    requestSeq += 1
    loading.value = false
    result.value = null
    if (!isVisible || !props.record) return
    void runValidate()
  },
  { immediate: true }
)
</script>

<template>
  <el-dialog
    v-model="visible"
    title="分摊单校验"
    width="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="validate-dialog">
      <el-alert
        v-if="result"
        :type="result.valid ? 'success' : 'error'"
        :closable="false"
        show-icon
        class="validate-dialog__alert"
        :title="result.valid ? '校验通过' : '校验未通过'"
        :description="result.message || '—'"
      />
      <el-alert
        v-else-if="!loading"
        type="info"
        :closable="false"
        show-icon
        class="validate-dialog__alert"
        title="暂无校验结果，请点击「重新校验」。"
      />

      <el-descriptions v-if="result" :column="2" border>
        <el-descriptions-item label="分摊单号">
          {{ result.allocationNo || record?.allocationNo || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="分摊单状态">
          {{ allocationStatusLabel(result.allocationStatus ?? record?.allocationStatus) }}
        </el-descriptions-item>
        <el-descriptions-item label="币种">
          {{ result.currencyCode || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="分摊总额">
          {{ result.totalAmount ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="明细行数">
          {{ result.lineCount ?? 0 }}
        </el-descriptions-item>
        <el-descriptions-item label="明细金额合计">
          {{ result.linesTotal ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="剩余金额">
          {{ result.remainingAmount ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="是否平衡">
          <el-tag :type="result.balanced ? 'success' : 'danger'" size="small">
            {{ result.balanced ? '已平衡' : '未平衡' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="校验结论">
          <el-tag :type="result.valid ? 'success' : 'danger'" size="small">
            {{ result.valid ? '通过' : '未通过' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="提示信息" :span="2">
          {{ result.message || '—' }}
        </el-descriptions-item>
      </el-descriptions>
    </div>
    <template #footer>
      <div class="validate-dialog__footer">
        <el-button @click="visible = false">关 闭</el-button>
        <el-button type="primary" :loading="loading" @click="runValidate">重新校验</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.validate-dialog {
  min-height: 100px;
}

.validate-dialog__alert {
  margin-bottom: 12px;
}

.validate-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
