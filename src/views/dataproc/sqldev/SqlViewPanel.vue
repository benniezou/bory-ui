<template>
  <div>
    <el-card shadow="never">
      <template #header>
        <div class="card-header">
          <span>SQL视图</span>
          <div>
            <el-button type="primary" @click="handleAdd" v-hasPermi="['dispatch:sqldev:add']">
              <el-icon><Plus /></el-icon> 新增视图
            </el-button>
          </div>
        </div>
      </template>

      <!-- 搜索区域 -->
      <el-form :model="queryParams" inline class="mb10">
        <el-form-item>
          <el-input v-model="queryParams.name" placeholder="搜索视图名称" clearable style="width: 200px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-select v-model="queryParams.sourceName" placeholder="选择数据源" clearable style="width: 180px">
            <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleQuery"><el-icon><Search /></el-icon> 搜索</el-button>
          <el-button @click="resetQuery"><el-icon><Refresh /></el-icon> 重置</el-button>
        </el-form-item>
      </el-form>

      <!-- 视图列表 -->
      <el-table :data="viewList" border stripe v-loading="loading" highlight-current-row>
        <el-table-column prop="name" label="视图名称" min-width="180" />
        <el-table-column prop="sourceName" label="数据源" width="160">
          <template #default="{ row }">
            <el-tag size="small">{{ getSourceLabel(row.sourceName) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="databaseName" label="数据库" width="120" />
        <el-table-column prop="isPublic" label="公开" width="80" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.isPublic === 1 ? 'success' : 'info'">{{ row.isPublic === 1 ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="sortOrder" label="排序" width="80" align="center" />
        <el-table-column prop="gmtCreate" label="创建时间" width="160" />
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="handleEdit(row)" v-hasPermi="['dispatch:sqldev:edit']">
              <el-icon><Edit /></el-icon> 编辑
            </el-button>
            <el-button type="success" link size="small" @click="handleTest(row)" :loading="testingId === row.id" v-hasPermi="['dispatch:sqldev:execute']">
              <el-icon><CaretRight /></el-icon> 测试
            </el-button>
            <el-button type="danger" link size="small" @click="handleDelete(row)" v-hasPermi="['dispatch:sqldev:remove']">
              <el-icon><Delete /></el-icon> 删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 新增/编辑对话框 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="90%" destroy-on-close top="5vh">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="80px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="视图名称" prop="name">
              <el-input v-model="form.name" placeholder="请输入视图名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数据源" prop="sourceName">
              <el-select v-model="form.sourceName" placeholder="选择数据源" @change="onSourceChange" style="width: 100%">
                <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数据库" prop="databaseName">
              <el-select v-model="form.databaseName" placeholder="选择数据库" filterable style="width: 100%">
                <el-option v-for="db in databases" :key="db" :label="db" :value="db" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="排序号">
              <el-input-number v-model="form.sortOrder" :min="0" :max="999" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="公开">
              <el-radio-group v-model="form.isPublic">
                <el-radio :value="1">是</el-radio>
                <el-radio :value="0">否</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="SQL语句" prop="sqlContent">
          <SqlEditor v-model="form.sqlContent" height="300px" :dialect="sourceDialect" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="请输入描述" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="primary" @click="submitForm" :loading="submitLoading">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 测试结果对话框 -->
    <el-dialog v-model="testDialogVisible" title="SQL执行结果" width="80%" destroy-on-close>
      <div v-if="testResult">
        <el-alert v-if="testResult.success" :title="`执行成功：${testResult.total}条 / ${testResult.executeTime}ms / ${testResult.columns?.length || 0}列`" type="success" :closable="false" show-icon />
        <el-alert v-else :title="testResult.errorMsg || '执行失败'" type="error" :closable="false" show-icon />
        <el-table v-if="testResult.columns" :data="testResult.rows || []" border stripe max-height="400" style="margin-top: 12px">
          <el-table-column v-for="col in testResult.columns" :key="col" :prop="col" :label="col" min-width="120" show-overflow-tooltip />
        </el-table>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="SqlViewPanel">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Edit, Delete, CaretRight, Search, Refresh } from '@element-plus/icons-vue'
import SqlEditor from '@/components/SqlEditor/index.vue'
import { listDataSources, listDatabases, listSqlView, getSqlView, addSqlView, updateSqlView, delSqlView, testSqlView } from '@/api/dataproc/sqldev/sqldev'

const dataSources = ref<any[]>([])
const databases = ref<string[]>([])
const viewList = ref<any[]>([])
const loading = ref(false)
const queryParams = reactive({ name: '', sourceName: '' })

const dialogVisible = ref(false)
const dialogTitle = ref('新增视图')
const formRef = ref<any>(null)
const submitLoading = ref(false)
const testingId = ref<number | null>(null)
const testDialogVisible = ref(false)
const testResult = ref<any>(null)

const form = reactive({
  id: null as number | null,
  name: '',
  groupId: null as number | null,
  sourceName: '',
  databaseName: '',
  sqlContent: '',
  paramConfig: '',
  description: '',
  isPublic: 0,
  sortOrder: 0
})

const rules = {
  name: [{ required: true, message: '视图名称不能为空', trigger: 'blur' }],
  sourceName: [{ required: true, message: '请选择数据源', trigger: 'change' }],
  sqlContent: [{ required: true, message: '请输入SQL语句', trigger: 'blur' }]
}

// 依据所选数据源(source_code)的 dbType 切换 SQL 编辑器方言
const sourceDialect = computed(() => {
  const ds = dataSources.value.find((d: any) => d.name === form.sourceName)
  return ds && String(ds.dbType).toUpperCase() === 'SQLSERVER' ? 'MSSQL' : 'MySQL'
})

onMounted(() => {
  loadDataSources()
  handleQuery()
})

function getSourceLabel(name: string) {
  const ds = dataSources.value.find((d: any) => d.name === name)
  return ds ? ds.label : name
}

async function loadDataSources() {
  const res = await listDataSources()
  dataSources.value = res.data || []
}

async function handleQuery() {
  loading.value = true
  try {
    const res = await listSqlView(queryParams)
    viewList.value = res.rows || []
  } finally {
    loading.value = false
  }
}

function resetQuery() {
  queryParams.name = ''
  queryParams.sourceName = ''
  handleQuery()
}

function resetForm() {
  form.id = null
  form.name = ''
  form.groupId = null
  form.sourceName = ''
  form.databaseName = ''
  form.sqlContent = ''
  form.paramConfig = ''
  form.description = ''
  form.isPublic = 0
  form.sortOrder = 0
  databases.value = []
}

async function handleAdd() {
  resetForm()
  dialogTitle.value = '新增SQL视图'
  dialogVisible.value = true
}

async function handleEdit(row: any) {
  resetForm()
  dialogTitle.value = '编辑SQL视图'
  const res = await getSqlView(row.id)
  const data = res.data
  form.id = data.id
  form.name = data.name
  form.groupId = data.groupId
  form.sourceName = data.sourceName || ''
  form.databaseName = data.databaseName || ''
  form.sqlContent = data.sqlContent || ''
  form.paramConfig = data.paramConfig || ''
  form.description = data.description || ''
  form.isPublic = data.isPublic || 0
  form.sortOrder = data.sortOrder || 0

  if (form.sourceName) {
    const dbRes = await listDatabases(form.sourceName)
    databases.value = dbRes.data || []
  }
  dialogVisible.value = true
}

async function handleDelete(row: any) {
  await ElMessageBox.confirm(`确认删除SQL视图 "${row.name}"？`, '提示', { type: 'warning' })
  await delSqlView(String(row.id))
  ElMessage.success('删除成功')
  handleQuery()
}

async function onSourceChange() {
  form.databaseName = ''
  databases.value = []
  if (form.sourceName) {
    const res = await listDatabases(form.sourceName)
    databases.value = res.data || []
  }
}

async function handleTest(row: any) {
  testingId.value = row.id
  testResult.value = null
  testDialogVisible.value = true
  try {
    const res = await testSqlView(row.id, {})
    testResult.value = res.data
  } catch (e: any) {
    // 拦截器 reject 的是 new Error(后端 msg)，不是带 msg 的对象：只读 e.msg 会把原话换成
    // 一句没信息量的「执行失败」，而这里是一块常驻的内联结果区，恰恰是要给人看原因的地方
    testResult.value = { success: false, errorMsg: e.message || e.msg || '执行失败' }
  } finally {
    testingId.value = null
  }
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate()

  submitLoading.value = true
  try {
    if (form.id) {
      await updateSqlView(form)
      ElMessage.success('修改成功')
    } else {
      await addSqlView(form)
      ElMessage.success('新增成功')
    }
    dialogVisible.value = false
    handleQuery()
  } catch {
    // 失败原因由响应拦截器按后端原话提示(视图保存期预检走的就是这条路)，
    // 这里不再补一条 e.msg(永远 undefined)拼出来的「操作失败」，弹窗保持打开好改正文
  } finally {
    submitLoading.value = false
  }
}
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
.mb10 { margin-bottom: 10px; }
</style>
