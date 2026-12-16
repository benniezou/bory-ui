<script setup lang="ts" name="SourceDialog">
/**
 * 数据源新增/编辑对话框
 *
 * 功能：
 * - 数据源编码(业务主键，唯一) + 连接信息表单
 * - 数据库类型切换自动填充默认端口
 * - 测试连接、表单校验与提交（新增/编辑自适应）
 * - 密码不回显（后端 WRITE_ONLY，编辑时留空表示不修改）
 *
 * 事件：@success — 提交成功后触发（父组件据此刷新列表）
 */
import type { DispatchSource } from '@/types/api/dataproc/dispatch/source'
import { addSource, updateSource, getSource, testSourceConnection } from '@/api/dataproc/dispatch/source'
import { sourceCategoryOptions, dbTypeOptions, dbTypeDefaultPort } from './shared'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()

const visible = ref(false)
const title = ref('')
const formRef = ref()
const testing = ref(false)
const testResult = ref<{ success: boolean; message: string } | null>(null)

const form = ref<DispatchSource>({} as DispatchSource)
const rules = reactive({
   // 编码由服务端按规则 dispatch_source.code 发（allow_manual=0），填了什么都会被作废，所以不设必填
   name: [{ required: true, message: '数据源名称不能为空', trigger: 'blur' }],
   sourceCategory: [{ required: true, message: '数据源分类不能为空', trigger: 'change' }],
   dbType: [{ required: true, message: '数据库类型不能为空', trigger: 'change' }]
})

/** 打开对话框（传入 row 为编辑，不传为新增） */
function open(row?: DispatchSource) {
   testResult.value = null
   if (row?.id) {
      getSource(row.id).then(res => {
         form.value = res.data
         form.value.password = ''
         title.value = '修改数据源'
         visible.value = true
      })
   } else {
      form.value = { status: '1' } as DispatchSource
      title.value = '添加数据源'
      visible.value = true
   }
}

/** 数据库类型切换时自动填充默认端口 */
function onDbTypeChange(dbType: string) {
   const defaultPort = dbTypeDefaultPort[dbType]
   if (defaultPort && !form.value.port) form.value.port = defaultPort
}

/** 测试连接 */
function handleTestConnection() {
   if (!form.value.dbType) {
      proxy.$modal.msgWarning('请先选择数据库类型')
      return
   }
   if (!form.value.host && !form.value.jdbcUrl) {
      proxy.$modal.msgWarning('请填写主机地址或JDBC连接串')
      return
   }
   testing.value = true
   testResult.value = null
   testSourceConnection(form.value).then(res => {
      testResult.value = res.data
   }).catch(() => {
      testResult.value = { success: false, message: '请求失败，请检查服务是否可用' }
   }).finally(() => {
      testing.value = false
   })
}

/** 提交表单 */
function submit() {
   formRef.value.validate((valid: boolean) => {
      if (!valid) return
      const action = form.value.id ? updateSource(form.value) : addSource(form.value)
      action.then(() => {
         proxy.$modal.msgSuccess(form.value.id ? '修改成功' : '新增成功')
         visible.value = false
         emit('success')
      })
   })
}

defineExpose({ open })
</script>

<template>
   <el-dialog :title="title" v-model="visible" width="650px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
         <el-row :gutter="20">
            <el-col :span="12">
               <el-form-item label="数据源编码" prop="code">
                  <el-input v-model="form.code" placeholder="留空，保存时由系统发号" disabled />
               </el-form-item>
            </el-col>
            <el-col :span="12">
               <el-form-item label="数据源名称" prop="name">
                  <el-input v-model="form.name" placeholder="请输入数据源名称" />
               </el-form-item>
            </el-col>
         </el-row>
         <el-row :gutter="20">
            <el-col :span="12">
               <el-form-item label="数据源分类" prop="sourceCategory">
                  <el-select v-model="form.sourceCategory" placeholder="请选择" style="width: 100%">
                     <el-option v-for="item in sourceCategoryOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
               </el-form-item>
            </el-col>
            <el-col :span="12">
               <el-form-item label="数据库类型" prop="dbType">
                  <el-select v-model="form.dbType" placeholder="请选择" style="width: 100%" @change="onDbTypeChange">
                     <el-option v-for="item in dbTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
               </el-form-item>
            </el-col>
         </el-row>
         <el-row :gutter="20">
            <el-col :span="12">
               <el-form-item label="主机地址" prop="host">
                  <el-input v-model="form.host" placeholder="IP地址或域名" />
               </el-form-item>
            </el-col>
            <el-col :span="12">
               <el-form-item label="端口" prop="port">
                  <el-input-number v-model="form.port" :min="1" :max="65535" style="width: 100%" />
               </el-form-item>
            </el-col>
         </el-row>
         <el-row :gutter="20">
            <el-col :span="12">
               <el-form-item label="用户名" prop="userName">
                  <el-input v-model="form.userName" placeholder="请输入用户名" />
               </el-form-item>
            </el-col>
            <el-col :span="12">
               <el-form-item label="密码" prop="password">
                  <el-input v-model="form.password" :placeholder="form.id ? '留空表示不修改' : '请输入密码'" type="password" show-password />
               </el-form-item>
            </el-col>
         </el-row>
         <el-row :gutter="20">
            <el-col :span="12">
               <el-form-item label="状态" prop="status">
                  <el-radio-group v-model="form.status">
                     <el-radio value="1">启用</el-radio>
                     <el-radio value="0">停用</el-radio>
                  </el-radio-group>
               </el-form-item>
            </el-col>
            <el-col :span="12">
               <el-form-item label="链接服务器名" prop="dbLinkName">
                  <el-input v-model="form.dbLinkName" placeholder="SQL Server链接服务器名(跨库查询用)" />
               </el-form-item>
            </el-col>
         </el-row>
         <el-form-item label="JDBC连接串" prop="jdbcUrl">
            <el-input v-model="form.jdbcUrl" placeholder="完整JDBC连接串(优先使用,为空则自动拼接)" />
         </el-form-item>

         <!-- 测试连接 -->
         <el-form-item>
            <div class="test-conn-row">
               <el-button type="warning" plain :loading="testing" @click="handleTestConnection">测试连接</el-button>
               <el-tag v-if="testResult && testResult.success" type="success">{{ testResult.message }}</el-tag>
               <div v-else-if="testResult && !testResult.success" class="test-conn-error">{{ testResult.message }}</div>
            </div>
         </el-form-item>

         <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" placeholder="请输入内容" />
         </el-form-item>
      </el-form>
      <template #footer>
         <div class="dialog-footer">
            <el-button type="primary" @click="submit">确 定</el-button>
            <el-button @click="visible = false">取 消</el-button>
         </div>
      </template>
   </el-dialog>
</template>

<style scoped>
.test-conn-row {
   display: flex;
   align-items: flex-start;
   gap: 12px;
   width: 100%;
   min-width: 0;
}
.test-conn-row .el-tag {
   height: auto;
   white-space: normal;
   line-height: 1.5;
   padding: 4px 10px;
}
.test-conn-error {
   flex: 1;
   min-width: 0;
   padding: 6px 10px;
   color: var(--el-color-danger);
   background: var(--el-color-danger-light-9);
   border: 1px solid var(--el-color-danger-light-7);
   border-radius: 4px;
   line-height: 1.5;
   white-space: normal;
   word-break: break-word;
}
</style>
