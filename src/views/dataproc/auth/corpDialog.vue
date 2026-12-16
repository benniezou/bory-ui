<template>
  <el-dialog v-model="dialogOpen" :title="isEdit ? '编辑公司' : '新增公司'" width="500px" append-to-body>
    <el-form :model="form" label-width="110px">
      <el-form-item label="公司名称" required>
        <el-input v-model="form.corpName" placeholder="请输入公司名称"/>
      </el-form-item>
      <el-form-item label="企业标识" required>
        <el-input v-model="form.corpId" placeholder="三方平台企业标识"/>
      </el-form-item>
      <el-form-item label="API基础地址" required>
        <el-input v-model="form.baseUrl" placeholder="如 https://oapi.dingtalk.com"/>
      </el-form-item>
      <el-form-item label="接口类型">
        <el-select v-model="form.apiType" placeholder="请选择接口类型" clearable filterable>
          <el-option label="微信" value="WECHAT"/>
          <el-option label="钉钉" value="DINGTALK"/>
          <el-option label="泛微" value="WEAVER"/>
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" @click="handleSave">确 定</el-button>
      <el-button @click="dialogOpen = false">取 消</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="CorpDialog">
import {addCorp, updateCorp} from "@/api/dataproc/auth/corp"

const {proxy} = getCurrentInstance() as any
const dialogOpen = ref(false)
const isEdit = ref(false)
const form = reactive<any>({})

const emit = defineEmits(['success'])

function open() {
  isEdit.value = false
  Object.assign(form, {id: null, corpName: null, corpId: null, baseUrl: null, apiType: null})
  dialogOpen.value = true
}

function openEdit(data: any) {
  isEdit.value = true
  Object.assign(form, {
    id: data.id,
    corpName: data.corpName,
    corpId: data.corpId,
    baseUrl: data.baseUrl,
    apiType: data.apiType
  })
  dialogOpen.value = true
}

function handleSave() {
  if (!form.corpName || !form.corpId || !form.baseUrl) {
    proxy.$modal.msgError('请填写必填项');
    return
  }
  const action = isEdit.value ? updateCorp(form) : addCorp(form)
  action.then(() => {
    proxy.$modal.msgSuccess(isEdit.value ? '修改成功' : '新增成功')
    dialogOpen.value = false
    emit('success')
  })
}

defineExpose({open, openEdit})
</script>
