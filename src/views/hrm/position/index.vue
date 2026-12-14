<script setup lang="ts" name="HrmPosition">
/**
 * HRM 岗位管理
 *
 * - positionCode 修改时由服务端沿用原值（编辑态只读）
 * - jobLevelId 非空时后端校验职级存在且 ACTIVE，下拉仅列启用的职级
 * - 修改接口会整体覆写 parentPositionId/description/qualificationRequired/remark，
 *   本页未开放这些字段，编辑提交时从行数据原样回传避免被清空
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmJobLevel, HrmPosition, HrmPositionQuery, HrmPositionSaveDTO } from '@/types/api/hrm'
import { addPosition, delPosition, listPosition, updatePosition } from '@/api/hrm/position'
import { listJobLevel } from '@/api/hrm/jobLevel'

const { proxy } = getCurrentInstance() as any

const list = ref<HrmPosition[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmPositionQuery>({
  pageNum: 1,
  pageSize: 10,
  positionCode: undefined,
  positionName: undefined,
  status: undefined
})

/** 职级下拉（仅启用职级可被岗位引用） */
const jobLevelOptions = ref<HrmJobLevel[]>([])

function loadJobLevels() {
  listJobLevel({ pageNum: 1, pageSize: 500, status: 'ACTIVE' })
    .then((res) => {
      jobLevelOptions.value = res.rows || []
    })
    .catch(() => {})
}

function jobLevelLabel(id?: string | null): string {
  if (!id) return '-'
  const hit = jobLevelOptions.value.find((l: HrmJobLevel) => l.id === id)
  return hit ? hit.levelName : id
}

function getList() {
  loading.value = true
  listPosition(query)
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
/** 编辑时原样回传的非表单字段（防止后端整体覆写被清空） */
const preserved = ref<Pick<HrmPosition, 'parentPositionId' | 'description' | 'qualificationRequired' | 'remark'>>({
  parentPositionId: null,
  description: null,
  qualificationRequired: null,
  remark: null
})

const form = reactive({
  id: undefined as string | undefined,
  positionCode: '',
  positionName: '',
  positionCategory: '',
  jobLevelId: null as string | null,
  status: 'ACTIVE'
})

const rules: FormRules = {
  positionCode: [
    { required: true, message: '岗位编码不能为空', trigger: 'blur' },
    { max: 32, message: '岗位编码长度不能超过32个字符', trigger: 'blur' }
  ],
  positionName: [
    { required: true, message: '岗位名称不能为空', trigger: 'blur' },
    { max: 100, message: '岗位名称长度不能超过100个字符', trigger: 'blur' }
  ]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增岗位' : '编辑岗位'))

function resetForm() {
  form.id = undefined
  form.positionCode = ''
  form.positionName = ''
  form.positionCategory = ''
  form.jobLevelId = null
  form.status = 'ACTIVE'
  preserved.value = { parentPositionId: null, description: null, qualificationRequired: null, remark: null }
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  if (jobLevelOptions.value.length === 0) {
    loadJobLevels()
  }
  dialogVisible.value = true
}

function openEdit(row: HrmPosition) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.positionCode = row.positionCode
  form.positionName = row.positionName
  form.positionCategory = row.positionCategory || ''
  form.jobLevelId = row.jobLevelId
  form.status = row.status
  preserved.value = {
    parentPositionId: row.parentPositionId,
    description: row.description,
    qualificationRequired: row.qualificationRequired,
    remark: row.remark
  }
  if (jobLevelOptions.value.length === 0) {
    loadJobLevels()
  }
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: HrmPositionSaveDTO = {
      id: form.id,
      positionCode: form.positionCode.trim(),
      positionName: form.positionName.trim(),
      positionCategory: form.positionCategory || null,
      jobLevelId: form.jobLevelId || null,
      status: form.status,
      parentPositionId: preserved.value.parentPositionId,
      description: preserved.value.description,
      qualificationRequired: preserved.value.qualificationRequired,
      remark: preserved.value.remark
    }
    const action = dialogMode.value === 'create' ? addPosition(payload) : updatePosition(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '岗位已新增' : '岗位已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: HrmPosition) {
  ElMessageBox.confirm(`确认删除岗位「${row.positionName}」？删除后不可恢复。`, '删除岗位', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delPosition(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('岗位已删除')
      getList()
    })
    .catch(() => {})
}

onMounted(() => {
  getList()
  loadJobLevels()
})
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="岗位编码" prop="positionCode">
          <el-input v-model="query.positionCode" placeholder="岗位编码" clearable style="width: 160px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="岗位名称" prop="positionName">
          <el-input v-model="query.positionName" placeholder="岗位名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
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
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:position:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="positionCode" label="岗位编码" min-width="120" show-overflow-tooltip />
        <el-table-column prop="positionName" label="岗位名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="positionCategory" label="岗位类别" min-width="110" show-overflow-tooltip />
        <el-table-column label="职级" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ jobLevelLabel(row.jobLevelId) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:position:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:position:remove']" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="岗位编码" prop="positionCode">
              <!-- 修改时服务端沿用原值（PositionServiceImpl.update 强制写回 positionCode） -->
              <el-input v-model="form.positionCode" placeholder="请输入岗位编码" maxlength="32" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="岗位名称" prop="positionName">
              <el-input v-model="form.positionName" placeholder="请输入岗位名称" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="岗位类别">
              <el-input v-model="form.positionCategory" placeholder="如 MANAGEMENT / TECHNICAL" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="默认职级">
              <el-select v-model="form.jobLevelId" placeholder="请选择职级（启用中）" clearable filterable style="width: 100%">
                <el-option v-for="l in jobLevelOptions" :key="l.id" :label="`${l.levelName}（${l.levelCode}）`" :value="l.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%">
                <el-option label="启用" value="ACTIVE" />
                <el-option label="停用" value="INACTIVE" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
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
