<script setup lang="ts" name="HrmJobLevel">
/**
 * HRM 职级管理
 *
 * - levelCode 修改时由服务端沿用原值（编辑态只读，禁止误导性修改）
 * - 删除为逻辑删除
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmJobLevel, HrmJobLevelQuery, HrmJobLevelSaveDTO } from '@/types/api/hrm'
import { addJobLevel, delJobLevel, listJobLevel, updateJobLevel } from '@/api/hrm/jobLevel'

const { proxy } = getCurrentInstance() as any

const list = ref<HrmJobLevel[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmJobLevelQuery>({
  pageNum: 1,
  pageSize: 10,
  levelCode: undefined,
  levelName: undefined,
  status: undefined
})

function getList() {
  loading.value = true
  listJobLevel(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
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

/* ==================== 新增 / 编辑 ==================== */

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  id: undefined as string | undefined,
  levelCode: '',
  levelName: '',
  levelRank: 1 as number | null,
  status: 'ACTIVE',
  remark: ''
})

const rules: FormRules = {
  levelCode: [
    { required: true, message: '职级编码不能为空', trigger: 'blur' },
    { max: 32, message: '职级编码长度不能超过32个字符', trigger: 'blur' }
  ],
  levelName: [
    { required: true, message: '职级名称不能为空', trigger: 'blur' },
    { max: 100, message: '职级名称长度不能超过100个字符', trigger: 'blur' }
  ],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增职级' : '编辑职级'))

function resetForm() {
  form.id = undefined
  form.levelCode = ''
  form.levelName = ''
  form.levelRank = 1
  form.status = 'ACTIVE'
  form.remark = ''
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmJobLevel) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.levelCode = row.levelCode
  form.levelName = row.levelName
  form.levelRank = row.levelRank ?? 0
  form.status = row.status
  form.remark = row.remark || ''
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: HrmJobLevelSaveDTO = {
      id: form.id,
      levelCode: form.levelCode.trim(),
      levelName: form.levelName.trim(),
      levelRank: form.levelRank,
      status: form.status,
      remark: form.remark || null
    }
    const action = dialogMode.value === 'create' ? addJobLevel(payload) : updateJobLevel(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '职级已新增' : '职级已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: HrmJobLevel) {
  ElMessageBox.confirm(`确认删除职级「${row.levelName}」？删除后不可恢复。`, '删除职级', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delJobLevel(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('职级已删除')
      getList()
    })
    .catch(() => {})
}

onMounted(getList)
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="职级编码" prop="levelCode">
          <el-input v-model="query.levelCode" placeholder="职级编码" clearable style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="职级名称" prop="levelName">
          <el-input v-model="query.levelName" placeholder="职级名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:job-level:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="levelCode" label="职级编码" min-width="120" show-overflow-tooltip />
        <el-table-column prop="levelName" label="职级名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="levelRank" label="职级排序" width="90" align="center" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:job-level:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:job-level:remove']" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-show="total > 0"
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="hrm-pagination"
        @size-change="handleQuery"
        @current-change="getList"
      />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="480px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="职级编码" prop="levelCode">
          <!-- 修改时服务端沿用原值（JobLevelServiceImpl.update 强制写回 levelCode） -->
          <el-input v-model="form.levelCode" placeholder="请输入职级编码" maxlength="32" :disabled="dialogMode === 'edit'" />
        </el-form-item>
        <el-form-item label="职级名称" prop="levelName">
          <el-input v-model="form.levelName" placeholder="请输入职级名称" maxlength="100" />
        </el-form-item>
        <el-form-item label="职级排序">
          <el-input-number v-model="form.levelRank" controls-position="right" :min="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
</style>
