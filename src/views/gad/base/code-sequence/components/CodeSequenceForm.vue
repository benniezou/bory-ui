<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createCodeSequence,
  getCodeSequence,
  updateCodeSequence
} from '@/api/gad/base/code-sequence'
import {
  CODE_SEQUENCE_SCOPE_OPTIONS,
  sequenceScopeLabel,
  type CodeSequenceVO,
  type SequenceScope
} from '@/types/gad/base/code-sequence'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 编码流水新增 / 编辑抽屉。
 *
 * - 新建：按 (sequenceKey, sequenceScope) 唯一；GLOBAL 集团级不绑定公司（companyId 必须为空），
 *   COMPANY 公司级必须填写公司ID；初始步长默认 1、当前值默认 0；
 * - 编辑：仅允许调整编码前缀与递增步长，提交当前 versionNo 做乐观锁，当前值不可在本表单修改。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  sequenceId?: string
  companyId?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑编码流水' : '新增编码流水'))

interface SequenceFormModel {
  sequenceKey: string
  sequenceScope: SequenceScope
  companyId: string
  codePrefix: string
  stepValue: number | undefined
  currentValue: number | undefined
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<CodeSequenceVO | null>(null)
let detailSeq = 0

const form = reactive<SequenceFormModel>({
  sequenceKey: '',
  sequenceScope: 'GLOBAL',
  companyId: '',
  codePrefix: '',
  stepValue: 1,
  currentValue: 0
})

function normalizeScope(value?: string | null): SequenceScope {
  return value === 'COMPANY' ? 'COMPANY' : 'GLOBAL'
}

function resetForm(): void {
  Object.assign(form, {
    sequenceKey: '',
    sequenceScope: 'GLOBAL' as SequenceScope,
    companyId: (props.companyId ?? '').trim(),
    codePrefix: '',
    stepValue: 1,
    currentValue: 0
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateCompanyId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  if (isEdit.value || form.sequenceScope !== 'COMPANY') {
    callback()
    return
  }
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('公司级流水必须填写公司ID'))
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('公司ID必须为数字'))
    return
  }
  callback()
}

const rules: FormRules = {
  sequenceKey: [
    { required: true, message: '请输入流水类型编码', trigger: 'blur' },
    { max: 80, message: '流水类型编码不能超过 80 个字符', trigger: 'blur' }
  ],
  codePrefix: [
    { required: true, message: '请输入编码前缀', trigger: 'blur' },
    { max: 40, message: '编码前缀不能超过 40 个字符', trigger: 'blur' }
  ],
  companyId: [{ validator: validateCompanyId, trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.sequenceId) {
    throw new Error('编辑模式缺少编码流水 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getCodeSequence(props.sequenceId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      sequenceKey: detail.sequenceKey ?? '',
      sequenceScope: normalizeScope(detail.sequenceScope),
      companyId: detail.companyId ?? '',
      codePrefix: detail.codePrefix ?? '',
      stepValue: detail.stepValue ?? 1,
      currentValue: detail.currentValue ?? 0
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '编码流水详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.sequenceId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)

watch(
  () => form.sequenceScope,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['companyId']))
  }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (form.stepValue === undefined || !Number.isInteger(form.stepValue) || form.stepValue < 1) {
    ElMessage.warning('递增步长必须为大于 0 的整数')
    return
  }
  if (form.currentValue === undefined || !Number.isInteger(form.currentValue) || form.currentValue < 0) {
    ElMessage.warning('当前流水值必须为非负整数')
    return
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.sequenceId) throw new Error('缺少编码流水 ID')
      await updateCodeSequence(props.sequenceId, {
        codePrefix: form.codePrefix.trim(),
        stepValue: form.stepValue,
        versionNo: record.value?.versionNo ?? 0
      })
      ElMessage.success('编码流水已更新，版本号已递增')
    } else {
      const scope = form.sequenceScope
      await createCodeSequence({
        sequenceKey: form.sequenceKey.trim(),
        sequenceScope: scope,
        companyId: scope === 'COMPANY' ? form.companyId.trim() : null,
        codePrefix: form.codePrefix.trim(),
        stepValue: form.stepValue,
        currentValue: form.currentValue
      })
      ElMessage.success('编码流水已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存编码流水失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="seq-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="seq-form__alert"
        title="流水按 (流水类型编码, 流水范围) 唯一；GLOBAL 集团级不绑定公司，COMPANY 公司级必须指定公司ID；修改仅允许调整编码前缀与步长并递增版本，流水当前值只能通过「生成下一编码」推进。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="流水类型编码" prop="sequenceKey">
          <el-input
            v-model="form.sequenceKey"
            :disabled="isEdit"
            maxlength="80"
            placeholder="如 GAD_CONTRACT_NO"
          />
          <p v-if="isEdit" class="seq-form__hint">流水类型编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="流水范围" required>
          <el-select v-model="form.sequenceScope" :disabled="isEdit" style="width: 240px">
            <el-option
              v-for="item in CODE_SEQUENCE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <p v-if="!isEdit" class="seq-form__hint">
            GLOBAL 集团级流水不绑定公司；COMPANY 公司级流水需要填写公司ID。
          </p>
        </el-form-item>

        <el-form-item v-if="!isEdit && form.sequenceScope === 'COMPANY'" label="公司ID" prop="companyId">
          <el-input
            v-model="form.companyId"
            maxlength="19"
            placeholder="数字公司ID"
            style="width: 260px"
          />
          <p class="seq-form__hint">已自动预填当前公司上下文（如有），可按需修改；必须为数字。</p>
        </el-form-item>
        <el-form-item v-else-if="!isEdit" label="公司ID">
          <el-input model-value="（集团级流水不绑定公司）" disabled />
        </el-form-item>
        <el-form-item v-else label="公司ID">
          <el-input
            :model-value="record?.companyId || '（集团级流水不绑定公司）'"
            disabled
          />
        </el-form-item>

        <el-form-item label="编码前缀" prop="codePrefix">
          <el-input
            v-model="form.codePrefix"
            maxlength="40"
            placeholder="如 HT-"
          />
          <p class="seq-form__hint">生成编码 = 编码前缀 + 当前流水值（十进制拼接，不补零）。</p>
        </el-form-item>

        <el-form-item label="递增步长" required>
          <el-input-number
            v-model="form.stepValue"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 200px"
          />
          <p class="seq-form__hint">必须为大于 0 的整数；每次生成下一编码时 currentValue 增加该步长。</p>
        </el-form-item>

        <el-form-item v-if="!isEdit" label="初始当前值" required>
          <el-input-number
            v-model="form.currentValue"
            :min="0"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 200px"
          />
          <p class="seq-form__hint">必须为非负整数，默认 0；创建后不可在本表单修改。</p>
        </el-form-item>
        <template v-else>
          <el-form-item label="当前流水值">
            <el-input :model-value="String(record?.currentValue ?? 0)" disabled />
            <p class="seq-form__hint">当前流水值只能通过「生成下一编码」推进，不允许直接修改。</p>
          </el-form-item>
          <el-form-item label="版本号">
            <el-input :model-value="`v${record?.versionNo ?? 0}`" disabled />
            <p class="seq-form__hint">保存时携带当前版本做乐观锁校验，成功后版本号递增。</p>
          </el-form-item>
        </template>
      </el-form>
    </div>

    <template #footer>
      <div class="seq-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增流水' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.seq-form {
  padding: 0 12px;
}

.seq-form__alert {
  margin-bottom: 12px;
}

.seq-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.seq-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
