<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createServiceConfig, getServiceConfig, updateServiceConfig } from '@/api/gad/base/service-config'
import {
  SERVICE_CONFIG_VALUE_TYPE_OPTIONS,
  configEnabledLabel,
  configEnabledTagType,
  type ConfigValueType,
  type ServiceConfigUpsertPayload,
  type ServiceConfigVO
} from '@/types/gad/base/service-config'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 行政服务配置新增 / 编辑抽屉。
 *
 * - 新建写入 (companyId, configGroup, configKey) 唯一主档并生成 v1 历史；
 * - 编辑时配置分组/配置键不可变，必须填写变更原因，后端递增版本并写历史；
 * - 启用/停用不在编辑表单里修改，由列表启停动作负责；
 * - config_value 是 MySQL JSON 列，前端按 valueType 校验 JSON 文本形状，后端与数据库仍是最终权威。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  configId?: string
  companyId: string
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
const title = computed(() => (isEdit.value ? '编辑服务配置' : '新增服务配置'))

interface ConfigFormModel {
  configGroup: string
  configKey: string
  configName: string
  valueType: ConfigValueType
  configValue: string
  description: string
  isEnabled: number
  effectiveAt: string
  changeReason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ServiceConfigVO | null>(null)

const form = reactive<ConfigFormModel>({
  configGroup: '',
  configKey: '',
  configName: '',
  valueType: 'JSON',
  configValue: '',
  description: '',
  isEnabled: 1,
  effectiveAt: '',
  changeReason: ''
})

let detailSeq = 0

const displayCompanyId = computed(() => record.value?.companyId || props.companyId || '—')

const valuePlaceholder = computed<string>(() => {
  if (form.valueType === 'STRING') return '带双引号的 JSON 字符串，如 "CNY"'
  if (form.valueType === 'NUMBER') return 'JSON 数字，如 30 或 3.14'
  if (form.valueType === 'BOOLEAN') return 'true 或 false'
  return 'JSON 对象或数组，如 {"enabled":true}'
})

function normalizeValueType(value?: string | null): ConfigValueType {
  if (value === 'STRING' || value === 'NUMBER' || value === 'BOOLEAN' || value === 'JSON') {
    return value
  }
  return 'JSON'
}

function toPickerDateTime(value?: string | null): string {
  if (!value) return ''
  return value.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

function resetForm(): void {
  Object.assign(form, {
    configGroup: '',
    configKey: '',
    configName: '',
    valueType: 'JSON',
    configValue: '',
    description: '',
    isEnabled: 1,
    effectiveAt: '',
    changeReason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateConfigValue(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入配置值'))
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    callback(new Error('配置值必须是合法 JSON 文本，字符串需加双引号，如 "CNY"'))
    return
  }
  if (form.valueType === 'STRING' && typeof parsed !== 'string') {
    callback(new Error('STRING 类型配置值必须是带双引号的 JSON 字符串，如 "CNY"'))
    return
  }
  if (form.valueType === 'NUMBER' && typeof parsed !== 'number') {
    callback(new Error('NUMBER 类型配置值必须是合法数字，如 30'))
    return
  }
  if (form.valueType === 'BOOLEAN' && typeof parsed !== 'boolean') {
    callback(new Error('BOOLEAN 类型配置值只能是 true 或 false'))
    return
  }
  if (
    form.valueType === 'JSON'
    && (parsed === null || typeof parsed !== 'object')
  ) {
    callback(new Error('JSON 类型配置值必须是 JSON 对象或数组，如 {"enabled":true}'))
    return
  }
  callback()
}

function validateChangeReason(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  if (!isEdit.value) {
    callback()
    return
  }
  if ((value ?? '').trim() === '') {
    callback(new Error('请输入变更原因'))
    return
  }
  callback()
}

const rules: FormRules = {
  configGroup: [
    { required: true, message: '请输入配置分组', trigger: 'blur' },
    { max: 64, message: '配置分组不能超过 64 个字符', trigger: 'blur' }
  ],
  configKey: [
    { required: true, message: '请输入配置键', trigger: 'blur' },
    { max: 128, message: '配置键不能超过 128 个字符', trigger: 'blur' }
  ],
  configName: [
    { required: true, message: '请输入配置名称', trigger: 'blur' },
    { max: 128, message: '配置名称不能超过 128 个字符', trigger: 'blur' }
  ],
  valueType: [{ required: true, message: '请选择值类型', trigger: 'change' }],
  configValue: [{ validator: validateConfigValue, trigger: 'blur' }],
  description: [{ max: 500, message: '配置说明不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [
    { validator: validateChangeReason, trigger: 'blur' },
    { max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }
  ]
}

async function loadEditDetail(): Promise<void> {
  if (!props.configId) {
    throw new Error('编辑模式缺少配置 ID')
  }
  if (!props.companyId) {
    throw new Error('编辑模式缺少公司上下文，无法按公司取详情')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getServiceConfig(props.configId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      configGroup: detail.configGroup ?? '',
      configKey: detail.configKey ?? '',
      configName: detail.configName ?? '',
      valueType: normalizeValueType(detail.valueType),
      configValue: detail.configValue ?? '',
      description: detail.description ?? '',
      isEnabled: detail.isEnabled === 0 ? 0 : 1,
      effectiveAt: toPickerDateTime(detail.effectiveAt),
      changeReason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '服务配置详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.configId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    } else if (!props.companyId) {
      ElMessage.warning('缺少公司上下文，无法新增服务配置')
    }
  },
  { immediate: true }
)

function optionalText(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text
}

function buildPayload(): ServiceConfigUpsertPayload {
  const payload: ServiceConfigUpsertPayload = {
    companyId: props.companyId,
    configGroup: form.configGroup.trim(),
    configKey: form.configKey.trim(),
    configName: form.configName.trim(),
    configValue: form.configValue.trim(),
    valueType: form.valueType,
    description: optionalText(form.description),
    effectiveAt: form.effectiveAt || null
  }
  if (isEdit.value) {
    payload.changeReason = form.changeReason.trim()
  } else {
    payload.isEnabled = form.isEnabled
  }
  return payload
}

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
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法保存服务配置')
    return
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.configId) throw new Error('缺少配置 ID')
      await updateServiceConfig(props.configId, buildPayload())
      ElMessage.success('配置修改已保存，并生成新的变更版本')
    } else {
      await createServiceConfig(buildPayload())
      ElMessage.success('服务配置已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存服务配置失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="config-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="config-form__alert"
        title="按公司维护 (配置分组, 配置键) 唯一配置；修改会递增版本并记录变更历史，新值仅对后续读取生效。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="所属公司">
          <el-input :model-value="displayCompanyId" disabled />
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-tag :type="configEnabledTagType(record?.isEnabled)" size="small">
            {{ configEnabledLabel(record?.isEnabled) }}
          </el-tag>
          <p class="config-form__hint">启用/停用请使用列表中的启停操作，编辑不会改变启用状态。</p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="版本号">
          <el-input :model-value="record?.versionNo ? `v${record.versionNo}` : '—'" disabled />
        </el-form-item>

        <el-form-item label="配置分组" prop="configGroup">
          <el-input
            v-model="form.configGroup"
            :disabled="isEdit"
            maxlength="64"
            placeholder="如 CONTRACT / APPROVAL / VISITOR"
          />
          <p v-if="isEdit" class="config-form__hint">配置分组创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="配置键" prop="configKey">
          <el-input
            v-model="form.configKey"
            :disabled="isEdit"
            maxlength="128"
            placeholder="如 DEFAULT_CURRENCY"
          />
          <p v-if="isEdit" class="config-form__hint">配置键创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="配置名称" prop="configName">
          <el-input
            v-model="form.configName"
            maxlength="128"
            show-word-limit
            placeholder="请输入配置名称"
          />
        </el-form-item>

        <el-form-item label="值类型" prop="valueType">
          <el-select v-model="form.valueType" style="width: 240px">
            <el-option
              v-for="item in SERVICE_CONFIG_VALUE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="配置值" prop="configValue">
          <el-input
            v-model="form.configValue"
            type="textarea"
            :rows="6"
            maxlength="65535"
            :placeholder="valuePlaceholder"
          />
          <p class="config-form__hint">
            配置值写入 MySQL JSON 列，必须是合法 JSON 文本且与所选值类型匹配：
            STRING 用双引号包裹，NUMBER 用 JSON 数字，BOOLEAN 用 true/false，JSON 用对象或数组。
          </p>
        </el-form-item>

        <el-form-item label="配置说明" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>

        <el-form-item v-if="!isEdit" label="初始状态">
          <el-select v-model="form.isEnabled" style="width: 180px">
            <el-option :value="1" label="启用" />
            <el-option :value="0" label="停用" />
          </el-select>
        </el-form-item>

        <el-form-item label="生效时间">
          <el-date-picker
            v-model="form.effectiveAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            format="YYYY-MM-DD HH:mm:ss"
            clearable
            :placeholder="isEdit ? '留空表示不修改原生效时间' : '选填'"
            style="width: 100%"
          />
          <p class="config-form__hint">
            {{ isEdit ? '选填；编辑时留空不会清空原生效时间。' : '选填；记录配置计划生效时间，当前后端仅落库不做到期生效拦截。' }}
          </p>
        </el-form-item>

        <template v-if="isEdit">
          <el-divider content-position="left">变更信息</el-divider>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input
              v-model="form.changeReason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="必填，将记录到配置变更历史"
            />
          </el-form-item>
        </template>
      </el-form>
    </div>

    <template #footer>
      <div class="config-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增配置' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.config-form {
  padding: 0 12px;
}

.config-form__alert {
  margin-bottom: 12px;
}

.config-form__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.config-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
