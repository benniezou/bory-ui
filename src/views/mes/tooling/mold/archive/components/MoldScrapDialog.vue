<script setup lang="ts" name="MoldScrapDialog">
/**
 * 报废弹窗（受保护操作）
 *
 * - 非 IN_USE 且无 USING 使用记录才允许（服务端守卫）
 * - 报废不可逆：状态置 SCRAPPED、enabled=0，状态日志记录来源与原因
 */
import type { Mold, MoldScrapForm } from '@/types/api/mes/tooling/mold/mold'
import { scrapMold } from '@/api/mes/tooling/mold/mold'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const mold = ref<Mold>({})
const form = reactive<MoldScrapForm>({ changeReason: '' })

const rules = {
  changeReason: [{ required: true, message: '报废原因不能为空', trigger: 'blur' }],
}

function open(row: Mold) {
  visible.value = true
  mold.value = row
  form.changeReason = ''
  formRef.value?.clearValidate()
}

function submit() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    proxy?.$modal
      .confirm(`报废模具「${mold.value.moldCode} ${mold.value.moldName}」后不可逆（enabled=0 且不可重新启用），是否继续？`)
      .then(() => {
        submitting.value = true
        return scrapMold(mold.value.id!, { changeReason: form.changeReason.trim() })
      })
      .then(() => {
        proxy?.$modal.msgSuccess('报废成功')
        visible.value = false
        emit('success')
      })
      .catch(() => {})
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="模具报废" width="520px" append-to-body destroy-on-close>
    <el-alert type="error" :closable="false" show-icon style="margin-bottom: 14px">
      <template #title>
        报废不可逆：模具「{{ mold.moldCode }}」将置为已报废并停用，不可重新启用；使用中的模具必须先下模。
      </template>
    </el-alert>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="报废原因" prop="changeReason">
        <el-input v-model="form.changeReason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="如：型腔严重损伤，无维修价值" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="danger" :loading="submitting" @click="submit">确认报废</el-button>
    </template>
  </el-dialog>
</template>
