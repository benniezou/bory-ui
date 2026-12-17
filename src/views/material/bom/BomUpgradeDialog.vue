<script setup lang="ts" name="BomUpgradeDialog">
/**
 * BOM 复制升版对话框
 *
 * - 新版本号留空由后端按源版本号尾部数字自增（V1.0 -> V1.1）
 * - 新单号留空由编码中心按 BOM 规则发号
 * - 变更原因必填，升版会同步生成一条「待审」ECN 记录
 * - 事件：@success — 升版成功后触发（父组件刷新列表）
 */
import type { MaterialBom } from '@/types/api/material/bom'
import { upgradeBom } from '@/api/material/bom'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = reactive({
  sourceBomId: '',
  sourceVersion: '',
  newBomNo: '',
  newVersion: '',
  changeReason: '',
})

const rules = reactive({
  changeReason: [{ required: true, message: '变更原因不能为空', trigger: 'blur' }],
})

/** 打开对话框（传入源BOM） */
function open(bom: MaterialBom) {
  form.sourceBomId = bom.id || ''
  form.sourceVersion = bom.bomVersion || ''
  form.newBomNo = ''
  form.newVersion = ''
  form.changeReason = ''
  visible.value = true
}

function submit() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    upgradeBom({
      sourceBomId: form.sourceBomId,
      newBomNo: form.newBomNo || undefined,
      newVersion: form.newVersion || undefined,
      changeReason: form.changeReason,
    })
      .then(() => {
        proxy.$modal.msgSuccess('升版成功：新草稿已生成，请维护明细后发布')
        visible.value = false
        emit('success')
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

defineExpose({ open })
</script>

<template>
  <el-dialog title="复制升版" v-model="visible" width="560px" append-to-body destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-form-item label="源版本">
        <span>{{ form.sourceVersion || '-' }}</span>
      </el-form-item>
      <el-form-item label="新版本号" prop="newVersion">
        <el-input v-model="form.newVersion" placeholder="留空按源版本号尾部数字自增，如 V1.1" maxlength="32" />
      </el-form-item>
      <el-form-item label="新BOM单号" prop="newBomNo">
        <el-input v-model="form.newBomNo" placeholder="留空由编码中心自动发号" maxlength="64" />
      </el-form-item>
      <el-form-item label="变更原因" prop="changeReason">
        <el-input v-model="form.changeReason" type="textarea" :rows="3" placeholder="请填写本次变更原因" maxlength="255" />
      </el-form-item>
    </el-form>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="升版将复制当前子件与替代料为新草稿，并生成一条待审 ECN 记录；新版本发布前不生效。"
    />
    <template #footer>
      <div class="dialog-footer">
        <el-button type="primary" :loading="submitting" @click="submit">确 定</el-button>
        <el-button @click="visible = false">取 消</el-button>
      </div>
    </template>
  </el-dialog>
</template>
