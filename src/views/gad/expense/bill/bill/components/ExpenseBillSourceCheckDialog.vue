<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { checkExpenseBillSource } from '@/api/gad/expense/bill'
import type { ExpenseBillSourceCheckVO } from '@/types/gad/expense/bill'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用单来源幂等校验弹窗（GET /gad/expense/bill/source-check，权限 gad:expense:bill:query）。
 *
 * - 校验条件：需提供「来源域 + 来源业务类型」或「来源事件ID」；
 * - 返回 sourceKeyDuplicate（来源业务键：域名+业务类型+业务ID+明细ID 是否已登记）、
 *   sourceEventDuplicate（来源事件ID 是否已登记）与 duplicate（任一重复）；
 * - 重复时禁止再次登记费用单，可据此调整来源字段后再走来源归集新增。
 */
const props = defineProps<{
  modelValue: boolean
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
const result = ref<ExpenseBillSourceCheckVO | null>(null)
let checkRequestSeq = 0

const form = reactive({
  sourceDomain: '',
  sourceBusinessType: '',
  sourceBusinessId: '',
  sourceLineId: '',
  sourceEventId: ''
})

function resetState(): void {
  form.sourceDomain = ''
  form.sourceBusinessType = ''
  form.sourceBusinessId = ''
  form.sourceLineId = ''
  form.sourceEventId = ''
  result.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => props.modelValue,
  (isVisible: boolean) => {
    if (!isVisible) {
      checkRequestSeq += 1
      loading.value = false
      return
    }
    resetState()
  },
  { immediate: true }
)

function flagText(value?: boolean | null): string {
  return value === true ? '是' : '否'
}

async function runCheck(): Promise<void> {
  if (loading.value) return
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法进行来源校验')
    return
  }
  const domain = form.sourceDomain.trim()
  const businessType = form.sourceBusinessType.trim()
  const businessId = form.sourceBusinessId.trim()
  const lineId = form.sourceLineId.trim()
  const eventId = form.sourceEventId.trim()
  if ((domain === '' || businessType === '') && eventId === '') {
    ElMessage.warning('来源校验需同时提供来源域与来源业务类型，或提供来源事件ID')
    return
  }
  if (businessId !== '' && !/^\d+$/.test(businessId)) {
    ElMessage.warning('来源业务ID必须为数字')
    return
  }
  if (lineId !== '' && !/^\d+$/.test(lineId)) {
    ElMessage.warning('来源明细ID必须为数字')
    return
  }
  const seq = checkRequestSeq + 1
  checkRequestSeq = seq
  loading.value = true
  try {
    const response = await checkExpenseBillSource({
      companyId: props.companyId,
      sourceDomain: domain || null,
      sourceBusinessType: businessType || null,
      sourceBusinessId: businessId || null,
      sourceLineId: lineId || null,
      sourceEventId: eventId || null
    })
    if (seq !== checkRequestSeq) return
    result.value = response
  } catch (error) {
    if (seq !== checkRequestSeq) return
    result.value = null
    ElMessage.error(errorText(error, '费用单来源校验失败'))
  } finally {
    if (seq === checkRequestSeq) loading.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="费用单来源校验"
    width="660px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="source-check__alert"
      title="校验条件：需提供「来源域 + 来源业务类型」或「来源事件ID」；来源域与来源业务类型提交时按大写比较；来源业务键（来源域+来源业务类型+来源业务ID+来源明细ID）与来源事件ID 在同一公司内均不可重复登记费用单。"
    />

    <el-form label-width="120px">
      <el-form-item label="来源域">
        <el-input
          v-model="form.sourceDomain"
          maxlength="32"
          clearable
          placeholder="如 GAD（与来源业务类型配合使用）"
          style="width: 320px"
        />
      </el-form-item>
      <el-form-item label="来源业务类型">
        <el-input
          v-model="form.sourceBusinessType"
          maxlength="48"
          clearable
          placeholder="如 VEHICLE（与来源域配合使用）"
          style="width: 320px"
        />
      </el-form-item>
      <el-form-item label="来源业务ID">
        <el-input
          v-model="form.sourceBusinessId"
          maxlength="19"
          clearable
          placeholder="选填，来源业务数字ID"
          style="width: 260px"
        />
      </el-form-item>
      <el-form-item label="来源明细ID">
        <el-input
          v-model="form.sourceLineId"
          maxlength="19"
          clearable
          placeholder="选填，来源业务明细数字ID"
          style="width: 260px"
        />
      </el-form-item>
      <el-form-item label="来源事件ID">
        <el-input
          v-model="form.sourceEventId"
          maxlength="128"
          clearable
          placeholder="选填，来源事件ID（可单独校验）"
          style="width: 320px"
        />
      </el-form-item>
    </el-form>

    <div v-if="result" class="source-check__result">
      <el-alert
        :type="result.duplicate ? 'error' : 'success'"
        :closable="false"
        show-icon
        class="source-check__result-alert"
        :title="
          result.duplicate
            ? '该来源已登记费用单，禁止重复登记'
            : '该来源未登记费用单，可继续新增（来源归集新增需提供来源业务ID）'
        "
        :description="
          result.duplicate
            ? `来源业务键重复：${flagText(result.sourceKeyDuplicate)}；来源事件ID重复：${flagText(result.sourceEventDuplicate)}`
            : undefined
        "
      />
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="公司ID">
          {{ result.companyId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="是否重复">
          <el-tag :type="result.duplicate ? 'danger' : 'success'" size="small">
            {{ flagText(result.duplicate) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="来源域">
          {{ result.sourceDomain || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源业务类型">
          {{ result.sourceBusinessType || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源业务ID">
          {{ result.sourceBusinessId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源明细ID">
          {{ result.sourceLineId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源事件ID">
          {{ result.sourceEventId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="来源业务键重复">
          {{ flagText(result.sourceKeyDuplicate) }}
        </el-descriptions-item>
        <el-descriptions-item label="来源事件重复">
          {{ flagText(result.sourceEventDuplicate) }}
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <template #footer>
      <div class="source-check__footer">
        <el-button @click="visible = false">关 闭</el-button>
        <el-button type="primary" :loading="loading" @click="runCheck">校验来源</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.source-check__alert {
  margin-bottom: 12px;
}

.source-check__result {
  margin-top: 8px;
}

.source-check__result-alert {
  margin-bottom: 10px;
}

.source-check__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
