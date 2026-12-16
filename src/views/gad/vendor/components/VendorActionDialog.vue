<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  checkVendorAction,
  executeVendorAction,
  isVendorVersionConflict
} from '@/api/gad/vendor/vendor-action'
import type {
  VendorActionCheckResult,
  VendorActionCode
} from '@/types/gad/vendor/vendor-action'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import VendorActionCheck from './VendorActionCheck.vue'

/**
 * 服务商业务动作对话框（GAD-FE-04.4.7.6）。
 *
 * 三条硬规则：
 * 1. 打开即调 `/actions/check`，只有 `executable && blockers.length === 0` 才允许点执行；
 * 2. 检查结果只是「给人看的」，后端执行时必须重跑全部检查，前端不据此跳过任何校验；
 * 3. 幂等键在「一次打开」内固定：网络超时重试复用同一个 key，
 *    只有重新打开 / 换动作才换新 key——否则后端幂等记录形同虚设。
 *
 * 版本：DDL 无 `version` 列，`version` 为 `undefined` 时前端**不做**比对，
 * 但这不是「默认通过」——后端仍须用自己掌握的状态/版本拒绝陈旧请求，
 * 页面把这件事交给 409。
 */
const props = defineProps<{
  modelValue: boolean
  vendorId: string
  companyId: string
  actionCode: VendorActionCode
  /** DDL 无乐观锁列时保持 undefined */
  version?: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'success'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const ACTION_TITLES: Record<VendorActionCode, string> = {
  ACTIVATE: '启用服务商',
  SUSPEND: '暂停服务商',
  CLOSE: '关闭服务商'
}

const actionTitle = computed(() => ACTION_TITLES[props.actionCode as VendorActionCode])
const reasonRequired = computed(() => props.actionCode !== 'ACTIVATE')

const checking = ref(false)
const submitting = ref(false)
const checkResult = ref<VendorActionCheckResult>()
const checkError = ref('')
const reason = ref('')
/** 一次打开内固定，重试不换 */
const idempotencyKey = ref('')

let checkSeq = 0

function buildIdempotencyKey(): string {
  const suffix = Math.random().toString(36).slice(2, 10)
  return `sp-${props.vendorId}-${props.actionCode}-${Date.now()}-${suffix}`
}

const versionConsistent = computed(() => {
  const result = checkResult.value
  if (!result) return false
  // 没有乐观锁列的阶段，前端无从比对，交给后端 409 兜底
  if (props.version === undefined || result.currentVersion === undefined) return true
  return result.currentVersion === props.version
})

const canExecute = computed(() => {
  const result = checkResult.value
  if (!result) return false
  if (!result.executable) return false
  if (result.blockers.length > 0) return false
  return versionConsistent.value
})

const disabledHint = computed(() => {
  if (checking.value) return '正在检查业务条件'
  if (checkError.value !== '') return '业务条件检查失败，请重试'
  if (!checkResult.value) return '尚未取得检查结果'
  if (!versionConsistent.value) return '记录已发生变化，请重新检查'
  if (checkResult.value.blockers.length > 0) return '存在阻止事项，不能执行'
  if (!checkResult.value.executable) return '后端未允许执行该动作'
  return ''
})

async function loadCheck(): Promise<void> {
  if (props.vendorId === '' || props.companyId === '') return

  const seq = checkSeq + 1
  checkSeq = seq
  checking.value = true
  checkError.value = ''
  checkResult.value = undefined

  try {
    const result = await checkVendorAction(props.vendorId, {
      actionCode: props.actionCode,
      version: props.version,
      companyId: props.companyId
    })
    if (seq !== checkSeq) return
    checkResult.value = result
  } catch (error) {
    if (seq !== checkSeq) return
    checkError.value = normalizeError(error).message
    checkResult.value = undefined
  } finally {
    if (seq === checkSeq) checking.value = false
  }
}

async function submit(): Promise<void> {
  if (submitting.value || !canExecute.value) return

  const text = reason.value.trim()
  if (reasonRequired.value && text === '') {
    ElMessage.warning('请填写操作原因，原因会写入操作历史')
    return
  }
  if (text.length > 500) {
    ElMessage.warning('操作原因不能超过 500 个字符')
    return
  }

  submitting.value = true
  try {
    await executeVendorAction(props.vendorId, {
      actionCode: props.actionCode,
      reason: text,
      version: props.version,
      idempotencyKey: idempotencyKey.value,
      companyId: props.companyId
    })
    ElMessage.success(`${actionTitle.value}成功`)
    visible.value = false
    emit('success')
  } catch (error) {
    const normalized = normalizeError(error)
    if (isVendorVersionConflict(normalized.httpStatus, Number(normalized.code))) {
      ElMessage.error('记录已被他人修改，已重新检查，请确认后重试')
      // 版本已变，幂等键随之作废：这次是新的一次业务尝试
      idempotencyKey.value = buildIdempotencyKey()
      await loadCheck()
      return
    }
    if (normalized.blockers.length > 0) {
      // 执行时后端才发现新的阻止事项：直接展示，不要让用户对着空对话框重试
      checkResult.value = {
        vendorId: props.vendorId,
        actionCode: props.actionCode,
        status: 'BLOCKED',
        executable: false,
        currentVersion: props.version,
        blockers: normalized.blockers.map((item) => ({
          code: item.code,
          message: item.message,
          relatedBusinessType: item.businessType,
          relatedBusinessId: item.businessId,
          relatedBusinessNo: item.businessNo
        })),
        warnings: checkResult.value?.warnings ?? [],
        checkedAt: new Date().toISOString()
      }
      ElMessage.error(normalized.message || '存在阻止事项，未执行')
      return
    }
    ElMessage.error(normalized.message || '业务动作执行失败')
  } finally {
    submitting.value = false
  }
}

watch(
  () => [props.modelValue, props.vendorId, props.actionCode] as const,
  ([isVisible]: [boolean, string, VendorActionCode]) => {
    if (!isVisible) {
      checkSeq += 1
      checkResult.value = undefined
      checkError.value = ''
      checking.value = false
      reason.value = ''
      idempotencyKey.value = ''
      return
    }
    reason.value = ''
    idempotencyKey.value = buildIdempotencyKey()
    void loadCheck()
  },
  { immediate: true }
)
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="actionTitle"
    width="650px"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <el-alert
      v-if="props.actionCode === 'CLOSE'"
      type="warning"
      :closable="false"
      show-icon
      title="关闭后不可恢复，请确认相关业务已妥善处理。"
      class="action-dialog__alert"
    />
    <el-alert
      v-else-if="props.actionCode === 'SUSPEND'"
      type="warning"
      :closable="false"
      show-icon
      title="暂停后服务商将不能正常承接新的服务业务。"
      class="action-dialog__alert"
    />

    <VendorActionCheck
      :blockers="checkResult?.blockers"
      :warnings="checkResult?.warnings"
      :loading="checking"
      :checked="checkResult !== undefined"
    />

    <el-alert
      v-if="checkError !== ''"
      type="error"
      :closable="false"
      show-icon
      :title="checkError"
      class="action-dialog__alert"
    >
      <el-button size="small" @click="loadCheck">重新检查</el-button>
    </el-alert>

    <el-form label-width="100px" class="action-dialog__form">
      <el-form-item :label="reasonRequired ? '操作原因' : '操作说明'" :required="reasonRequired">
        <el-input
          v-model="reason"
          type="textarea"
          :rows="4"
          maxlength="500"
          show-word-limit
          :placeholder="reasonRequired ? '请填写本次操作的原因，会写入操作历史' : '可选：说明本次启用背景'"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="action-dialog__footer">
        <span v-if="disabledHint !== ''" class="action-dialog__hint">{{ disabledHint }}</span>
        <el-button @click="visible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="submitting"
          :disabled="checking || !canExecute"
          @click="submit"
        >
          确认{{ actionTitle }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.action-dialog__alert {
  margin-bottom: 12px;
}

.action-dialog__form {
  margin-top: 12px;
}

.action-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.action-dialog__hint {
  margin-right: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
