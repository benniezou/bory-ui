<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { nextCodeSequence } from '@/api/gad/base/code-sequence'
import {
  CODE_SEQUENCE_SCOPE_OPTIONS,
  sequenceScopeLabel,
  type CodeSequenceNextVO,
  type SequenceScope
} from '@/types/gad/base/code-sequence'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 生成下一编码弹窗。
 *
 * - 入参仅 sequenceKey + sequenceScope（与后端唯一键一致）；
 * - 成功后展示 code、最新 currentValue/stepValue/versionNo/updatedAt；
 * - 可从列表行带入预设流水键与范围，也可手工输入。
 */
const props = defineProps<{
  modelValue: boolean
  presetKey?: string
  presetScope?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  generated: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const submitting = ref(false)
const result = ref<CodeSequenceNextVO | null>(null)
let requestSeq = 0

const form = reactive({
  sequenceKey: '',
  sequenceScope: 'GLOBAL' as SequenceScope
})

function normalizeScope(value?: string | null): SequenceScope {
  return value === 'COMPANY' ? 'COMPANY' : 'GLOBAL'
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

watch(
  () => [props.modelValue, props.presetKey, props.presetScope] as const,
  ([isVisible, key, scope]: [boolean, string | undefined, string | undefined]) => {
    if (!isVisible) {
      requestSeq += 1
      submitting.value = false
      return
    }
    form.sequenceKey = key ?? ''
    form.sequenceScope = normalizeScope(scope)
    result.value = null
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const sequenceKey = form.sequenceKey.trim()
  if (sequenceKey === '') {
    ElMessage.warning('请输入流水类型编码')
    return
  }
  if (sequenceKey.length > 80) {
    ElMessage.warning('流水类型编码不能超过 80 个字符')
    return
  }
  const seq = requestSeq + 1
  requestSeq = seq
  submitting.value = true
  result.value = null
  try {
    const next = await nextCodeSequence({
      sequenceKey,
      sequenceScope: form.sequenceScope
    })
    if (seq !== requestSeq) return
    result.value = next
    ElMessage.success(`已生成编码：${next.code}`)
    emit('generated')
  } catch (error) {
    if (seq !== requestSeq) return
    ElMessage.error(errorText(error, '生成下一编码失败'))
  } finally {
    if (seq === requestSeq) submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="生成下一编码"
    width="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="next">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="next__alert"
        title="按 (流水类型编码, 流水范围) 事务行锁推进：currentValue = 原值 + 步长，编码 = 编码前缀 + 当前值；只增不减、不回收、不补零。"
      />

      <el-form label-width="120px" @submit.prevent="submit">
        <el-form-item label="流水类型编码" required>
          <el-input
            v-model="form.sequenceKey"
            maxlength="80"
            placeholder="需已存在的流水类型编码，如 GAD_CONTRACT_NO"
            style="width: 360px"
            @keyup.enter="submit"
          />
        </el-form-item>
        <el-form-item label="流水范围" required>
          <el-select v-model="form.sequenceScope" style="width: 240px">
            <el-option
              v-for="item in CODE_SEQUENCE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-form>

      <template v-if="result">
        <el-alert
          type="success"
          :closable="false"
          show-icon
          class="next__result-alert"
          :title="`生成成功：${result.code}`"
        />
        <div class="next__code-box">
          <span class="next__code-label">本次生成编码</span>
          <p class="next__code">{{ result.code }}</p>
        </div>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="流水类型编码">
            {{ result.sequenceKey }}
          </el-descriptions-item>
          <el-descriptions-item label="流水范围">
            {{ sequenceScopeLabel(result.sequenceScope) }}（{{ result.sequenceScope }}）
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ result.companyId || '—（集团级）' }}
          </el-descriptions-item>
          <el-descriptions-item label="编码前缀">
            {{ result.codePrefix || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="最新流水值">
            {{ result.currentValue ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="递增步长">
            {{ result.stepValue ?? '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="版本号">
            {{ `v${result.versionNo ?? 0}` }}
          </el-descriptions-item>
          <el-descriptions-item label="生成时间">
            {{ formatDateTime(result.updatedAt) }}
          </el-descriptions-item>
        </el-descriptions>
      </template>
    </div>

    <template #footer>
      <div class="next__footer">
        <el-button @click="visible = false">关 闭</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          生成下一编码
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.next__alert {
  margin-bottom: 12px;
}

.next__result-alert {
  margin-top: 4px;
  margin-bottom: 12px;
}

.next__code-box {
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 1px dashed var(--el-color-success);
  border-radius: 6px;
  background: var(--el-color-success-light-9);
}

.next__code-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.next__code {
  margin: 4px 0 0;
  font-size: 22px;
  font-weight: 700;
  font-family: 'Courier New', Courier, monospace;
  word-break: break-all;
}

.next__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
