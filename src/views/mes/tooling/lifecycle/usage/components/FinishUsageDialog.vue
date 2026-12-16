<script setup lang="ts" name="FinishUsageDialog">
/**
 * 下模结算弹窗（design §5.2 / §11）
 *
 * - COUNTER：填写结束读数，系统自动值 = 结束 - 开始（前端实时算，后端复核）
 * - OUTPUT_QTY：系统自动值取详情接口的实时预览（当前报工累计 - 上模基线）；
 *   车间确认值默认等于自动值，改动确认值必须填写修正原因
 * - 重复提交由后端幂等兜底（COMPLETED 直接返回，不再扣减寿命）
 */
import type { FinishUsageForm, MoldUsage } from '@/types/api/mes/tooling/lifecycle/usage'
import { finishUsage, getUsage } from '@/api/mes/tooling/lifecycle/usage'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const detail = ref<MoldUsage>()
const formRef = ref()

const usageId = ref('')
const form = reactive<{ endCounter?: number; outputQty?: number; adjustReason: string }>({
  endCounter: undefined,
  outputQty: undefined,
  adjustReason: '',
})

const isCounter = computed(() => detail.value?.lifeMethod === 'COUNTER')
const startCounter = computed(() => Number(detail.value?.startCounter ?? 0))
const autoOutputQty = computed(() => Number(detail.value?.autoOutputQty ?? 0))

/** COUNTER 的系统自动值 = 结束读数 - 开始读数（<0 由校验拦截，后端仍会复核） */
const autoCycles = computed(() => {
  if (!isCounter.value || form.endCounter === undefined || form.endCounter === null) return undefined
  return Number(form.endCounter) - startCounter.value
})

/** 产量计量：确认值与系统自动值不一致时需要填原因 */
const outputAdjusted = computed(() => {
  if (isCounter.value || form.outputQty === undefined || form.outputQty === null) return false
  return Number(form.outputQty) !== autoOutputQty.value
})

const rules = {
  endCounter: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (!isCounter.value) {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('请填写结束计数器读数'))
          return
        }
        if (Number(value) < startCounter.value) {
          callback(new Error(`结束读数不能小于开始读数 ${startCounter.value}`))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  outputQty: [
    {
      validator: (_rule: unknown, value: number | undefined, callback: (error?: Error) => void) => {
        if (isCounter.value) {
          callback()
          return
        }
        if (value === undefined || value === null) {
          callback(new Error('请填写车间确认产量'))
          return
        }
        if (Number(value) < 0) {
          callback(new Error('车间确认产量不能为负'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  adjustReason: [
    {
      validator: (_rule: unknown, value: string | undefined, callback: (error?: Error) => void) => {
        if (outputAdjusted.value && !value?.trim()) {
          callback(new Error('确认值与系统自动值不一致，必须填写修正原因'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
}

function open(row: MoldUsage) {
  usageId.value = row.id || ''
  detail.value = undefined
  Object.assign(form, { endCounter: undefined, outputQty: undefined, adjustReason: '' })
  visible.value = true
  nextTick(() => formRef.value?.clearValidate())
  loadDetail()
}

function loadDetail() {
  if (!usageId.value) return
  loading.value = true
  getUsage(usageId.value)
    .then((res) => {
      detail.value = res.data
      if (detail.value?.lifeMethod === 'OUTPUT_QTY') {
        form.outputQty = Number(detail.value.autoOutputQty ?? 0)
      }
    })
    .finally(() => {
      loading.value = false
    })
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    const payload: FinishUsageForm = {
      usageId: usageId.value,
      endCounter: isCounter.value ? form.endCounter : undefined,
      outputQty: isCounter.value ? undefined : form.outputQty,
      adjustReason: !isCounter.value && outputAdjusted.value ? form.adjustReason.trim() : undefined,
    }
    submitting.value = true
    finishUsage(payload)
      .then(() => {
        proxy?.$modal.msgSuccess('下模成功')
        visible.value = false
        emit('success')
      })
      .catch(() => {})
      .finally(() => {
        submitting.value = false
      })
  })
}

function num(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="下模结算" width="640px" append-to-body destroy-on-close>
    <el-alert
      v-if="detail && detail.status === 'COMPLETED'"
      type="success"
      :closable="false"
      show-icon
      style="margin-bottom: 14px"
    >
      <template #title>该记录已完成下模，重复提交不会重复扣减寿命。</template>
    </el-alert>
    <el-descriptions v-loading="loading" :column="2" border size="small" style="margin-bottom: 16px">
      <el-descriptions-item label="使用单号">{{ detail?.usageNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="模具">
        {{ detail ? `${detail.moldCode || ''} ${detail.moldName || ''}` : '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="工单号">{{ detail?.productionOrderNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="上模时间">{{ detail?.startTime || '-' }}</el-descriptions-item>
      <el-descriptions-item label="计量方式">
        {{ isCounter ? '模次计量' : '产量计量' }}
      </el-descriptions-item>
      <el-descriptions-item :label="isCounter ? '开始读数' : '上模报工基线'">
        {{ isCounter ? num(detail?.startCounter) : num(detail?.startBaselineQty) }}
      </el-descriptions-item>
    </el-descriptions>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="118px">
      <template v-if="isCounter">
        <el-form-item label="结束计数器读数" prop="endCounter">
          <el-input-number v-model="form.endCounter" :min="0" :precision="3" style="width: 220px" />
        </el-form-item>
        <el-form-item label="系统自动值">
          <span class="auto-value">{{ num(autoCycles) }} 模次</span>
          <span class="auto-hint">按结束读数 - 开始读数结算，无需人工确认</span>
        </el-form-item>
      </template>
      <template v-else>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="系统自动值">
              <span class="auto-value">{{ num(autoOutputQty) }}</span>
              <span class="auto-hint">当前报工累计 - 上模基线</span>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车间确认值" prop="outputQty">
              <el-input-number v-model="form.outputQty" :min="0" :precision="3" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item v-if="outputAdjusted" label="修正原因" prop="adjustReason">
          <el-input
            v-model="form.adjustReason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="确认值与系统自动值不一致，必须说明原因"
          />
        </el-form-item>
        <el-alert v-else type="info" :closable="false" show-icon>
          系统自动值 = 当前工单累计报工（合格+报废）- 上模基线；确认值与自动值不一致时必须填写原因。
        </el-alert>
      </template>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">确认下模</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.auto-value {
  font-weight: 600;
}

.auto-hint {
  margin-left: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
