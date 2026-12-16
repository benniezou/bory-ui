<template>
  <el-dialog v-model="visible" title="字段处理函数库" width="900px" append-to-body destroy-on-close top="6vh">
    <div class="mb10">
      <el-input v-model="query.name" placeholder="搜索函数名称" clearable style="width: 200px" @keyup.enter="loadList" />
      <el-button type="primary" @click="loadList" style="margin-left: 8px"><el-icon><Search /></el-icon> 搜索</el-button>
      <el-button type="success" @click="handleAdd" style="margin-left: 8px"><el-icon><Plus /></el-icon> 新增函数</el-button>
    </div>
    <el-table :data="list" border stripe v-loading="loading" max-height="420">
      <el-table-column prop="name" label="函数名称" min-width="120" />
      <el-table-column prop="code" label="编码" min-width="120" />
      <el-table-column prop="funcType" label="类型" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="funcTypeMeta(row.funcType).tag">
            {{ funcTypeMeta(row.funcType).label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="expression" label="表达式" min-width="180" show-overflow-tooltip />
      <el-table-column prop="category" label="分类" width="80" />
      <el-table-column prop="isEnabled" label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="row.isEnabled === '1' ? 'success' : 'info'">{{ row.isEnabled === '1' ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="130" align="center" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link size="small" @click="handleEdit(row)">编辑</el-button>
          <el-button type="danger" link size="small" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 编辑子对话框 -->
    <el-dialog v-model="editVisible" :title="editTitle" width="520px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="函数名称" prop="name">
          <el-input v-model="form.name" placeholder="如 转大写" maxlength="64" />
        </el-form-item>
        <el-form-item label="函数编码" prop="code">
          <el-input v-model="form.code" placeholder="唯一编码;内置需对应规则码" maxlength="64" />
        </el-form-item>
        <el-form-item label="类型" prop="funcType">
          <el-radio-group v-model="form.funcType">
            <el-radio value="BUILTIN">内置</el-radio>
            <el-radio value="EXPRESSION">表达式</el-radio>
            <el-radio value="LOOKUP">查找</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.funcType === 'EXPRESSION' || form.funcType === 'LOOKUP'" label="表达式" prop="expression">
          <el-input v-model="form.expression" type="textarea" :rows="2" :placeholder="form.funcType === 'LOOKUP' ? '如 SELECT id FROM t_customer WHERE code = {custCode}' : '如 UPPER({VALUE}) 或 CONCAT({first},{last})'" />
          <div v-if="form.funcType === 'LOOKUP'" class="tip">目标库反查：只支持「SELECT 单列 FROM 单表 [WHERE 条件]」，条件里至少一个 {源列} 占位。</div>
          <div v-else class="tip">占位：{VALUE}=当前字段值，{列名}=同行其他字段。支持 UPPER/LOWER/TRIM/SUBSTR/CONCAT/IF/COALESCE。</div>
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="form.category" placeholder="文本/数值/日期/加密" maxlength="32" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.isEnabled" active-value="1" inactive-value="0" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.description" type="textarea" :rows="2" maxlength="255" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitLoading" @click="submit">确 定</el-button>
        <el-button @click="editVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script setup lang="ts" name="FieldFunctionDialog">
import { ref, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import { listFunction, addFunction, updateFunction, delFunction } from '@/api/dataproc/dispatch/info'

const visible = ref(false)
const loading = ref(false)
const list = ref<any[]>([])
const query = reactive({ name: '' })

const editVisible = ref(false)
const editTitle = ref('新增函数')
const submitLoading = ref(false)
const formRef = ref<any>(null)
const form = reactive({
  id: null as number | string | null,
  name: '',
  code: '',
  funcType: 'BUILTIN',
  expression: '',
  category: '',
  isEnabled: '1',
  description: ''
})
const rules = {
  name: [{ required: true, message: '函数名称不能为空', trigger: 'blur' }],
  code: [{ required: true, message: '函数编码不能为空', trigger: 'blur' }],
  expression: [{ required: true, message: '表达式不能为空', trigger: 'blur' }]
}

const FUNC_TYPE_META: Record<string, { label: string; tag: 'info' | 'warning' | 'success' }> = {
  BUILTIN: { label: '内置', tag: 'info' },
  EXPRESSION: { label: '表达式', tag: 'warning' },
  LOOKUP: { label: '查找', tag: 'success' }
}

function funcTypeMeta(type?: string) {
  return FUNC_TYPE_META[type || ''] || { label: type || '-', tag: 'info' as const }
}

function open() {
  visible.value = true
  loadList()
}

async function loadList() {
  loading.value = true
  try {
    const res = await listFunction(query)
    list.value = res.rows || []
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.id = null
  form.name = ''
  form.code = ''
  form.funcType = 'BUILTIN'
  form.expression = ''
  form.category = ''
  form.isEnabled = '1'
  form.description = ''
}

function handleAdd() {
  resetForm()
  editTitle.value = '新增函数'
  editVisible.value = true
}

function handleEdit(row: any) {
  form.id = row.id
  form.name = row.name
  form.code = row.code
  form.funcType = row.funcType || 'BUILTIN'
  form.expression = row.expression || ''
  form.category = row.category || ''
  form.isEnabled = row.isEnabled || '1'
  form.description = row.description || ''
  editTitle.value = '编辑函数'
  editVisible.value = true
}

async function submit() {
  if (!formRef.value) return
  await formRef.value.validate()
  submitLoading.value = true
  try {
    if (form.id) {
      await updateFunction({ ...form })
      ElMessage.success('修改成功')
    } else {
      await addFunction({ ...form })
      ElMessage.success('新增成功')
    }
    editVisible.value = false
    loadList()
  } catch (e: any) {
    ElMessage.error('保存字段处理函数失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    submitLoading.value = false
  }
}

async function handleDelete(row: any) {
  await ElMessageBox.confirm(`确认删除函数 "${row.name}"？`, '提示', { type: 'warning' })
  await delFunction(String(row.id))
  ElMessage.success('删除成功')
  loadList()
}

defineExpose({ open })
</script>

<style scoped>
.mb10 { margin-bottom: 10px; }
.tip { color: #909399; font-size: 12px; line-height: 1.4; }
</style>
