<script setup lang="ts" name="QmsStandardDefect">
/**
 * 缺陷代码主数据
 *
 * - 缺陷等级默认带入检验执行缺陷登记与不合格单
 */
import type { QmsDefectCode, QmsDefectQueryParams } from '@/types/api/qms'
import { addDefect, delDefect, listDefect, updateDefect } from '@/api/qms/master'

const { proxy } = getCurrentInstance()
const { qms_defect_level } = useDict('qms_defect_level')

const list = ref<QmsDefectCode[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  defectCode: undefined,
  defectName: undefined,
  enabled: undefined
} as QmsDefectQueryParams)

function getList() {
  loading.value = true
  listDefect(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy.resetForm('queryRef')
  handleQuery()
}

/* ---------- 编辑 ---------- */
const open = ref(false)
const formRef = ref()
const title = ref('')
const form = reactive<QmsDefectCode>({ enabled: 1, defectLevel: 'MINOR' })
const rules = {
  defectCode: [{ required: true, message: '请输入缺陷代码', trigger: 'blur' }],
  defectName: [{ required: true, message: '请输入缺陷名称', trigger: 'blur' }],
  defectLevel: [{ required: true, message: '请选择缺陷等级', trigger: 'change' }]
}

function reset() {
  Object.assign(form, {
    id: undefined,
    defectCode: undefined,
    defectName: undefined,
    defectCategory: undefined,
    defectLevel: 'MINOR',
    description: undefined,
    enabled: 1
  })
}

function handleAdd() {
  reset()
  title.value = '新增缺陷代码'
  open.value = true
}

function handleUpdate(row: QmsDefectCode) {
  reset()
  Object.assign(form, row)
  title.value = '修改缺陷代码'
  open.value = true
}

function submitForm() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const fn = form.id ? updateDefect : addDefect
    fn({ ...form }).then(() => {
      proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
      open.value = false
      getList()
    })
  })
}

function handleDelete(row: QmsDefectCode) {
  proxy.$modal
    .confirm(`是否删除缺陷代码「${row.defectName}」？`)
    .then(() => delDefect(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch">
      <el-form-item label="缺陷代码" prop="defectCode">
        <el-input v-model="query.defectCode" placeholder="缺陷代码" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="缺陷名称" prop="defectName">
        <el-input v-model="query.defectName" placeholder="缺陷名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="enabled">
        <el-select v-model="query.enabled" placeholder="全部" clearable style="width: 100px">
          <el-option label="启用" :value="1" />
          <el-option label="停用" :value="0" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:defect:add']" @click="handleAdd">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="defectCode" label="缺陷代码" width="140" />
      <el-table-column prop="defectName" label="缺陷名称" min-width="180" show-overflow-tooltip />
      <el-table-column prop="defectCategory" label="分类" width="140" />
      <el-table-column label="等级" width="90" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_defect_level" :value="row.defectLevel" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="Edit" v-hasPermi="['qms:defect:edit']" @click="handleUpdate(row)">修改</el-button>
          <el-button link type="danger" icon="Delete" v-hasPermi="['qms:defect:remove']" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <el-dialog v-model="open" :title="title" width="520px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="缺陷代码" prop="defectCode">
          <el-input v-model="form.defectCode" placeholder="如 DEF-001" />
        </el-form-item>
        <el-form-item label="缺陷名称" prop="defectName">
          <el-input v-model="form.defectName" placeholder="缺陷名称" />
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="form.defectCategory" placeholder="分类" />
        </el-form-item>
        <el-form-item label="等级" prop="defectLevel">
          <el-select v-model="form.defectLevel" style="width: 100%">
            <el-option v-for="d in qms_defect_level" :key="d.value" :label="d.label" :value="d.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
