<template>
  <el-dialog v-model="dialogOpen" :title="isEdit ? '编辑应用' : '新增应用'" width="600px" append-to-body>
    <el-form :model="form" label-width="100px">
      <el-row :gutter="16">
        <el-col :span="12"><el-form-item label="应用名称" required><el-input v-model="form.appName" placeholder="请输入应用名称" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="应用Key" required><el-input v-model="form.appKey" placeholder="请输入应用Key" /></el-form-item></el-col>
        <el-col :span="24"><el-form-item label="应用Secret" required><el-input v-model="form.appSecret" type="textarea" placeholder="请输入应用Secret" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="密钥版本号"><el-input-number v-model="form.secretVersion" :precision="0" :min="1" controls-position="right" style="width:100%" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="加密方式">
          <el-select v-model="form.encryptType" placeholder="请选择加密方式" clearable filterable>
            <el-option label="NO" value="NO" />
            <el-option label="AES" value="AES" />
            <el-option label="RSA" value="RSA" />
          </el-select>
        </el-form-item></el-col>
        <el-col :span="24"><el-form-item label="扩展认证"><el-input v-model="form.authConfig" placeholder="扩展认证配置" /></el-form-item></el-col>
      </el-row>
    </el-form>
    <template #footer>
      <el-button type="primary" @click="handleSave">确 定</el-button>
      <el-button @click="dialogOpen = false">取 消</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="AppDialog">
import { addApp, updateApp } from "@/api/dataproc/auth/app"

const { proxy } = getCurrentInstance() as any
const dialogOpen = ref(false)
const isEdit = ref(false)
const form = reactive<any>({})
const corpId = ref<any>(null)

const emit = defineEmits(['success'])

function open(corpIdVal: any) {
  isEdit.value = false
  corpId.value = corpIdVal
  Object.assign(form, { id: null, appName: null, appKey: null, appSecret: null, secretVersion: null, encryptType: null, authConfig: null })
  dialogOpen.value = true
}

function openEdit(data: any) {
  isEdit.value = true
  corpId.value = data.corpId
  Object.assign(form, { id: data.id, appName: data.appName, appKey: data.appKey, appSecret: data.appSecret, secretVersion: data.secretVersion, encryptType: data.encryptType, authConfig: data.authConfig })
  dialogOpen.value = true
}

function handleSave() {
  if (!form.appName || !form.appKey || !form.appSecret) { proxy.$modal.msgError('请填写必填项'); return }
  form.corpId = corpId.value
  const action = isEdit.value ? updateApp(form) : addApp(form)
  action.then(() => {
    proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
    dialogOpen.value = false
    emit('success')
  })
}

defineExpose({ open, openEdit })
</script>
