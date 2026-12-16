<script setup lang="ts" name="QmsStandardItem">
/**
 * 检验项目主数据
 *
 * - 项目被检验方案引用时生成快照，主数据修改不影响已发布方案与历史任务
 */
import type { QualityInspectionItem, ItemQueryParams } from '@/types/api/qms'
import { addItem, delItem, listItem, updateItem } from '@/api/qms/masterdata/master'

const { proxy } = getCurrentInstance()
const { qms_data_type } = useDict('qms_data_type')

const list = ref<QualityInspectionItem[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  itemCode: undefined,
  itemName: undefined,
  enabled: undefined
} as ItemQueryParams)

function getList() {
  loading.value = true
  listItem(query)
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
const form = reactive<QualityInspectionItem>({ enabled: 1, sortNo: 0 })
const rules = {
  itemCode: [{ required: true, message: '请输入项目编码', trigger: 'blur' }],
  itemName: [{ required: true, message: '请输入项目名称', trigger: 'blur' }],
  dataType: [{ required: true, message: '请选择数据类型', trigger: 'change' }]
}

function reset() {
  Object.assign(form, {
    id: undefined,
    itemCode: undefined,
    itemName: undefined,
    itemCategory: undefined,
    dataType: 'NUMBER',
    defaultMethod: undefined,
    defaultUnit: undefined,
    description: undefined,
    enabled: 1,
    sortNo: 0
  })
}

function handleAdd() {
  reset()
  title.value = '新增检验项目'
  open.value = true
}

function handleUpdate(row: QualityInspectionItem) {
  reset()
  Object.assign(form, row)
  title.value = '修改检验项目'
  open.value = true
}

function submitForm() {
  formRef.value.validate((valid: boolean) => {
    if (!valid) return
    const fn = form.id ? updateItem : addItem
    fn({ ...form }).then(() => {
      proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
      open.value = false
      getList()
    })
  })
}

function handleDelete(row: QualityInspectionItem) {
  proxy.$modal
    .confirm(`是否删除检验项目「${row.itemName}」？`)
    .then(() => delItem(row.id!))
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
      <el-form-item label="项目编码" prop="itemCode">
        <el-input v-model="query.itemCode" placeholder="项目编码" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="项目名称" prop="itemName">
        <el-input v-model="query.itemName" placeholder="项目名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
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
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:item:add']" @click="handleAdd">新增</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="itemCode" label="项目编码" width="140" />
      <el-table-column prop="itemName" label="项目名称" min-width="180" show-overflow-tooltip />
      <el-table-column prop="itemCategory" label="分类" width="120" />
      <el-table-column label="数据类型" width="100" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_data_type" :value="row.dataType" />
        </template>
      </el-table-column>
      <el-table-column prop="defaultMethod" label="默认方法" min-width="140" show-overflow-tooltip />
      <el-table-column prop="defaultUnit" label="单位" width="80" />
      <el-table-column prop="sortNo" label="排序" width="70" align="center" />
      <el-table-column label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="row.enabled === 1 ? 'success' : 'info'">{{ row.enabled === 1 ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="Edit" v-hasPermi="['qms:item:edit']" @click="handleUpdate(row)">修改</el-button>
          <el-button link type="danger" icon="Delete" v-hasPermi="['qms:item:remove']" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <el-dialog v-model="open" :title="title" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="项目编码" prop="itemCode">
              <el-input v-model="form.itemCode" placeholder="如 DIM-001" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目名称" prop="itemName">
              <el-input v-model="form.itemName" placeholder="项目名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分类">
              <el-input v-model="form.itemCategory" placeholder="分类" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数据类型" prop="dataType">
              <el-select v-model="form.dataType" style="width: 100%">
                <el-option v-for="d in qms_data_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认方法">
              <el-input v-model="form.defaultMethod" placeholder="检测方法" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认单位">
              <el-input v-model="form.defaultUnit" placeholder="如 mm" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="排序">
              <el-input-number v-model="form.sortNo" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="启用">
              <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="说明">
              <el-input v-model="form.description" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
