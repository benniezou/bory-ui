<template>
  <div class="def-editor" v-if="showEditor">
    <el-divider content-position="left">{{ editorTitle }}</el-divider>
    <el-form :model="form" label-width="80px" size="small">
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="接口名称" required>
            <el-input v-model="form.apiName" placeholder="请输入接口名称"/>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="请求方式" required>
            <el-select v-model="form.requestMethod" placeholder="选择请求方式" @change="onMethodChange">
              <el-option label="GET" value="GET"/>
              <el-option label="POST" value="POST"/>
              <el-option label="PUT" value="PUT"/>
              <el-option label="DELETE" value="DELETE"/>
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="是否启用">
            <el-select v-model="form.status" placeholder="选择状态">
              <el-option v-for="dict in sys_yes_no" :key="dict.value" :label="dict.label" :value="dict.value"/>
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="相对路径" required>
            <el-input v-model="form.apiUrl" placeholder="如 /api/v1/users">
              <template #prepend v-if="baseUrl">{{ baseUrl }}</template>
            </el-input>
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <div class="param-section">
      <div class="param-header">
        <span>接口参数</span>
        <el-button type="primary" size="small" icon="Plus" @click="addParam">添加</el-button>
      </div>
      <el-table :data="paramList" size="small" max-height="200">
        <el-table-column label="#" width="40">
          <template #default="{ $index }">{{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column label="参数名称" min-width="120">
          <template #default="{ row }">
            <el-input v-model="row.paramName" placeholder="参数名" size="small"/>
          </template>
        </el-table-column>
        <el-table-column label="位置" width="130">
          <template #default="{ row }">
            <el-select v-model="row.paramLocation" size="small">
              <el-option label="HEADER" value="HEADER"/>
              <el-option label="QUERY" value="QUERY"/>
              <el-option label="BODY" value="BODY"/>
              <el-option label="FORM_DATA" value="FORM_DATA"/>
              <el-option label="PATH" value="PATH"/>
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="120">
          <template #default="{ row }">
            <el-select v-model="row.paramType" size="small">
              <el-option label="STRING" value="STRING"/>
              <el-option label="INT" value="INT"/>
              <el-option label="LONG" value="LONG"/>
              <el-option label="DOUBLE" value="DOUBLE"/>
              <el-option label="BOOLEAN" value="BOOLEAN"/>
              <el-option label="JSON" value="JSON"/>
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="默认值" width="100">
          <template #default="{ row }">
            <el-input v-model="row.defaultValue" placeholder="默认值" size="small"/>
          </template>
        </el-table-column>
        <el-table-column label="必填" width="70" align="center">
          <template #default="{ row }">
            <el-checkbox v-model="row.required" true-value="Y" false-value="N"/>
          </template>
        </el-table-column>
        <el-table-column label="" width="50" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" size="small" @click="removeParam($index)"/>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="editor-footer">
      <el-button type="primary" @click="handleSave">保 存</el-button>
      <el-button @click="handleCancel">取 消</el-button>
    </div>
  </div>
</template>

<script setup lang="ts" name="DefEditor">
import {addDefinition, updateDefinition,getDefinition} from "@/api/dataproc/auth/definition"

const {proxy} = getCurrentInstance() as any
const {sys_yes_no} = useDict('sys_yes_no')

const showEditor = ref(false)
const editorTitle = ref('')
const form = reactive<any>({})
const paramList = ref<any[]>([])
const baseUrl = ref<any>(null)
const appId = ref<any>(null)

const emit = defineEmits(['success', 'cancel'])

function openAdd(appIdVal: any, baseUrlVal: any) {
  appId.value = appIdVal
  baseUrl.value = baseUrlVal
  Object.assign(form, {id: null, apiName: null, appId: appIdVal, apiUrl: null, requestMethod: 'GET', status: 'Y'})
  paramList.value = [

    {paramName: 'pageNo', paramLocation: 'QUERY', defaultValue: '1', paramType: 'STRING', sortOrder: 2, required: 'Y'},
    {
      paramName: 'pageSize',
      paramLocation: 'QUERY',
      defaultValue: '10',
      paramType: 'STRING',
      sortOrder: 3,
      required: 'Y'
    },
  ]
  editorTitle.value = '新增接口定义'
  showEditor.value = true
}

function openEdit(def: any, baseUrlVal: any) {
  baseUrl.value = baseUrlVal
  getDefinition(def.id).then((res: any) => {
    const data = res.data
    if (data) {
      appId.value = data.appId
      data.status = data.status != null ? String(data.status) : null
      Object.assign(form, data)
      paramList.value = data.apiParamList ?? []
      editorTitle.value = `编辑: ${def.requestMethod} ${def.apiUrl}`
      showEditor.value = true
    }
  })
}

function handleSave() {
  if (!form.apiName || !form.apiUrl || !form.requestMethod) {
    proxy.$modal.msgError('请填写必填项');
    return
  }
  const isEdit = !!form.id
  const msg = isEdit ? '确认修改该接口定义？' : '确认新增接口定义？'
  proxy.$modal.confirm(msg).then(() => {
    form.appId = appId.value
    const submitData = {
      ...form,
      apiParamList: [...paramList.value],
      status: form.status != null ? String(form.status) : null
    }
    const action = isEdit ? updateDefinition(submitData) : addDefinition(submitData)
    action.then(() => {
      proxy.$modal.msgSuccess(isEdit ? '修改成功' : '新增成功')
      showEditor.value = false
      emit('success')
    })
  }).catch(() => {})
}

function handleCancel() {
  showEditor.value = false;
  emit('cancel')
}

function onMethodChange(method: any) {
  const loc = method === 'GET' ? 'QUERY' : 'BODY'
  paramList.value.forEach((p: any) => {
    if (!p.paramLocation) p.paramLocation = loc
  })
}

function addParam() {
  paramList.value.push({
    paramName: undefined,
    paramLocation: form.requestMethod === 'GET' ? 'QUERY' : 'BODY',
    defaultValue: undefined,
    paramType: 'STRING',
    sortOrder: paramList.value.length + 1,
    required: undefined
  })
}

function removeParam(index: number) {
  paramList.value.splice(index, 1)
}

defineExpose({openAdd, openEdit, showEditor})
</script>

<style scoped lang="scss">
.def-editor {
  padding: 12px 16px;
  max-height: 50%;
  overflow-y: auto;
}

.param-section {
  margin-top: 8px;
}

.param-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.editor-footer {
  margin-top: 12px;
  text-align: right;
}
</style>
