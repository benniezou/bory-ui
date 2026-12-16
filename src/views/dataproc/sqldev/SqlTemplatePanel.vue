<template>
  <div>
    <!-- 主页面：模板库 -->
    <el-card shadow="never">
      <template #header>
        <div class="card-header">
          <span>SQL 模板库</span>
          <div>
            <el-button type="primary" @click="handleCreate" v-hasPermi="['dispatch:sqldev:add']">
              <el-icon><Plus /></el-icon> 新增SQL
            </el-button>
          </div>
        </div>
      </template>

      <!-- 搜索区域 -->
      <el-form :model="templateQuery" inline class="mb10">
        <el-form-item>
          <el-input v-model="templateQuery.templateName" placeholder="搜索模板名称" clearable style="width: 200px" @keyup.enter="loadTemplates" />
        </el-form-item>
        <el-form-item>
          <el-select v-model="templateQuery.category" placeholder="选择分类" clearable style="width: 150px">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-select v-model="templateQuery.sourceName" placeholder="选择数据源" clearable style="width: 180px">
            <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadTemplates">搜索</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <!-- 模板列表 -->
      <el-table :data="templateList" border stripe v-loading="loading" highlight-current-row>
        <el-table-column prop="templateName" label="模板名称" width="200">
          <template #default="{ row }">
            <el-link type="primary" @click="handleEdit(row)">{{ row.templateName }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="category" label="分类" width="120" />
        <el-table-column prop="sourceName" label="数据源" width="160">
          <template #default="{ row }">
            <el-tag size="small">{{ getSourceLabel(row.sourceName) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="databaseName" label="数据库" width="150" />
        <el-table-column prop="sqlContent" label="SQL语句" show-overflow-tooltip />
        <el-table-column prop="description" label="描述" width="180" show-overflow-tooltip />
        <el-table-column prop="gmtCreate" label="创建时间" width="160" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="handleEdit(row)" v-hasPermi="['dispatch:sqldev:edit']">
              <el-icon><Edit /></el-icon> 编辑
            </el-button>
            <el-button type="success" link size="small" @click="handleRun(row)" v-hasPermi="['dispatch:sqldev:execute']">
              <el-icon><CaretRight /></el-icon> 执行
            </el-button>
            <el-button type="danger" link size="small" @click="handleDelete(row)" v-hasPermi="['dispatch:sqldev:remove']">
              <el-icon><Delete /></el-icon> 删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 新增/编辑模板对话框 -->
    <el-dialog v-model="showEditorDialog" :title="editorTitle" width="1000px" destroy-on-close top="5vh" class="sql-editor-dialog">
      <el-form :model="editorForm" label-width="100px">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="模板名称" required>
              <el-input v-model="editorForm.templateName" placeholder="输入模板名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="分类">
              <el-select v-model="editorForm.category" placeholder="选择或输入分类" filterable allow-create>
                <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="描述">
              <el-input v-model="editorForm.description" placeholder="模板描述（可选）" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="数据源">
              <el-select v-model="editorForm.sourceName" placeholder="请选择数据源" @change="onEditorSourceChange">
                <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数据库">
              <el-select v-model="editorForm.databaseName" placeholder="请选择数据库" filterable>
                <el-option v-for="db in editorDatabases" :key="db" :label="db" :value="db" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="SQL语句">
          <SqlEditor v-model="editorForm.sqlContent" height="280px" :dialect="editorDialect" />
        </el-form-item>

        <!-- 参数输入区域 -->
        <div v-if="editorDetectedParams.length > 0" class="params-section">
          <el-divider content-position="left">查询参数</el-divider>
          <el-form inline>
            <el-form-item v-for="param in editorDetectedParams" :key="param" :label="param">
              <el-input v-model="editorParams[param]" :placeholder="'输入 ' + param" clearable style="width: 200px" />
            </el-form-item>
          </el-form>
        </div>

        <!-- 查询结果 -->
        <div v-if="editorQueryResult">
          <el-divider content-position="left">
            查询结果
            <el-tag size="small" type="info">{{ editorQueryResult.total || 0 }} 条</el-tag>
            <el-tag size="small" type="success">{{ editorQueryResult.executeTime || 0 }}ms</el-tag>
          </el-divider>
          <el-table :data="editorQueryResult.rows" border stripe max-height="260" size="small">
            <el-table-column v-for="col in editorQueryResult.columns" :key="col" :prop="col" :label="col" min-width="150" show-overflow-tooltip />
          </el-table>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="handleExecuteInEditor" :loading="editorExecuting" type="primary" v-hasPermi="['dispatch:sqldev:execute']">
          <el-icon><CaretRight /></el-icon> 执行
        </el-button>
        <el-button @click="confirmSaveTemplate" type="warning">保存模板</el-button>
        <el-button @click="showEditorDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="SqlTemplatePanel">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Edit, Delete, CaretRight } from '@element-plus/icons-vue'
import SqlEditor from '@/components/SqlEditor/index.vue'
import {
  listDataSources, listDatabases, executeSql,
  listSqlTemplate, getSqlTemplate, addSqlTemplate, updateSqlTemplate, delSqlTemplate, listCategories
} from '@/api/dataproc/sqldev/sqldev'

const dataSources = ref<any[]>([])
const categories = ref<string[]>([])

const templateList = ref<any[]>([])
const loading = ref(false)
const templateQuery = reactive({ templateName: '', category: '', sourceName: '' })

const showEditorDialog = ref(false)
const editorTitle = ref('新增SQL')
const editorForm = reactive({ id: null as number | null, templateName: '', category: '', sourceName: '', databaseName: '', sqlContent: '', description: '' })
const editorDatabases = ref<string[]>([])
const editorParams = reactive<Record<string, string>>({})
const editorQueryResult = ref<any>(null)
const editorExecuting = ref(false)

const editorDetectedParams = computed(() => {
  const matches = editorForm.sqlContent.match(/#\{(\w+)}/g)
  if (!matches) return []
  return [...new Set(matches.map((m: string) => m.replace(/[#{}]/g, '')))]
})

// 依据所选数据源(source_code)的 dbType 切换 SQL 编辑器方言
const editorDialect = computed(() => {
  const ds = dataSources.value.find((d: any) => d.name === editorForm.sourceName)
  return ds && String(ds.dbType).toUpperCase() === 'SQLSERVER' ? 'MSSQL' : 'MySQL'
})

onMounted(() => {
  loadDataSources()
  loadCategories()
  loadTemplates()
})

async function loadDataSources() {
  const res = await listDataSources()
  dataSources.value = res.data || []
}

async function loadCategories() {
  try { const res = await listCategories(); categories.value = res.data || [] } catch (e) { /* ignore */ }
}

async function loadTemplates() {
  loading.value = true
  try {
    const res = await listSqlTemplate(templateQuery)
    templateList.value = res.rows || []
  } finally { loading.value = false }
}

function resetQuery() {
  templateQuery.templateName = ''; templateQuery.category = ''; templateQuery.sourceName = ''
  loadTemplates()
}

function getSourceLabel(name: string) {
  const ds = dataSources.value.find((d: any) => d.name === name)
  return ds ? ds.label : name
}

function handleCreate() {
  editorTitle.value = '新增SQL'
  editorForm.id = null; editorForm.templateName = ''; editorForm.category = ''
  editorForm.sourceName = ''; editorForm.databaseName = ''; editorForm.sqlContent = ''; editorForm.description = ''
  editorQueryResult.value = null
  Object.keys(editorParams).forEach(k => delete editorParams[k])
  editorDatabases.value = []
  showEditorDialog.value = true
}

async function handleEdit(row: any) {
  editorTitle.value = '编辑SQL模板'
  const res = await getSqlTemplate(row.id)
  const tpl = res.data
  editorForm.id = tpl.id; editorForm.templateName = tpl.templateName; editorForm.category = tpl.category || ''
  editorForm.sourceName = tpl.sourceName || ''; editorForm.databaseName = tpl.databaseName || ''
  editorForm.sqlContent = tpl.sqlContent || ''; editorForm.description = tpl.description || ''
  editorQueryResult.value = null
  Object.keys(editorParams).forEach(k => delete editorParams[k])
  if (tpl.sourceName) {
    const dbRes = await listDatabases(tpl.sourceName)
    editorDatabases.value = dbRes.data || []
  }
  showEditorDialog.value = true
}

function handleRun(row: any) {
  handleEdit(row)
  setTimeout(() => handleExecuteInEditor(), 300)
}

async function handleDelete(row: any) {
  await ElMessageBox.confirm(`确认删除模板 "${row.templateName}"？`, '提示', { type: 'warning' })
  await delSqlTemplate(String(row.id))
  ElMessage.success('删除成功')
  loadTemplates()
  loadCategories()
}

async function onEditorSourceChange() {
  editorForm.databaseName = ''
  editorDatabases.value = []
  if (editorForm.sourceName) {
    const res = await listDatabases(editorForm.sourceName)
    editorDatabases.value = res.data || []
  }
}

async function handleExecuteInEditor() {
  if (!editorForm.sourceName) { ElMessage.warning('请选择数据源'); return }
  if (!editorForm.sqlContent.trim()) { ElMessage.warning('请输入SQL语句'); return }
  editorExecuting.value = true
  try {
    const params: Record<string, any> = {}
    for (const key of editorDetectedParams.value) { if (editorParams[key]) params[key] = editorParams[key] }
    const res = await executeSql({
      sourceName: editorForm.sourceName, databaseName: editorForm.databaseName,
      sql: editorForm.sqlContent, params, pageNum: 1, pageSize: 1000
    })
    editorQueryResult.value = res.data
    ElMessage.success(`查询完成，耗时 ${res.data.executeTime}ms`)
  } catch (e: any) { ElMessage.error('执行失败：' + (e?.msg || e?.message || '接口没有返回原因')) }
  finally { editorExecuting.value = false }
}

async function confirmSaveTemplate() {
  if (!editorForm.templateName.trim()) { ElMessage.warning('请输入模板名称'); return }
  if (!editorForm.sqlContent.trim()) { ElMessage.warning('请输入SQL语句'); return }
  const data = { ...editorForm }
  if (data.id) {
    await updateSqlTemplate(data)
    ElMessage.success('模板更新成功')
  } else {
    await addSqlTemplate(data)
    ElMessage.success('模板保存成功')
  }
  showEditorDialog.value = false
  loadTemplates()
  loadCategories()
}
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
.params-section { margin-top: 10px; }
.mb10 { margin-bottom: 10px; }
</style>

<style>
.sql-editor-dialog {
  display: flex;
  flex-direction: column;
  max-height: 90vh !important;
}
.sql-editor-dialog .el-dialog__body {
  flex: 1;
  overflow-y: auto;
  padding-bottom: 0;
}
.sql-editor-dialog .el-dialog__footer {
  flex-shrink: 0;
  border-top: 1px solid var(--el-border-color-light);
  padding-top: 12px;
  padding-bottom: 12px;
  background: var(--el-bg-color);
}
</style>
