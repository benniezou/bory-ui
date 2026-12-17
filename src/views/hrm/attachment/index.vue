<script setup lang="ts" name="HrmAttachment">
/**
 * HRM 员工附件（仅元数据登记）
 *
 * - 文件本体走系统通用上传；本页只登记元数据（fileName/filePath/fileSize/...）并说明用途
 * - filePath 必须落在系统上传目录前缀下（后端 AttachmentServiceImpl 校验），建议使用上传接口返回路径
 * - 删除为物理删除（元数据行直接移除），密级白名单 PUBLIC/INTERNAL/PRIVATE
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmAttachment, HrmAttachmentQuery, HrmAttachmentSaveDTO, HrmAttachmentUpdateDTO } from '@/types/api/hrm'
import { addAttachment, delAttachment, listAttachment, updateAttachment } from '@/api/hrm/attachment'
import EmployeeSelect from '../components/EmployeeSelect.vue'

const { proxy } = getCurrentInstance() as any

const SECURITY_LEVELS = [
  { value: 'PUBLIC', label: '公开' },
  { value: 'INTERNAL', label: '内部' },
  { value: 'PRIVATE', label: '私密' }
]

const securityLevelLabel = (v?: string | null) => SECURITY_LEVELS.find((s) => s.value === v)?.label || v || '-'

const list = ref<HrmAttachment[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmAttachmentQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  attachmentType: undefined
})

function getList() {
  loading.value = true
  listAttachment(query)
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
  employeeId: null as string | null,
  employmentId: null as string | null,
  attachmentType: '',
  fileName: '',
  filePath: '',
  fileSize: null as number | null,
  fileExtension: '',
  securityLevel: 'PRIVATE',
  remark: ''
})

const rules: FormRules = {
  employeeId: [{ required: true, message: '员工不能为空', trigger: 'change' }],
  attachmentType: [
    { required: true, message: '附件类型不能为空', trigger: 'blur' },
    { max: 30, message: '附件类型长度不能超过30个字符', trigger: 'blur' }
  ],
  fileName: [
    { required: true, message: '文件名不能为空', trigger: 'blur' },
    { max: 255, message: '文件名长度不能超过255个字符', trigger: 'blur' }
  ],
  filePath: [
    { required: true, message: '文件路径不能为空', trigger: 'blur' },
    { max: 1000, message: '文件路径长度不能超过1000个字符', trigger: 'blur' }
  ],
  fileExtension: [{ max: 20, message: '文件扩展名长度不能超过20个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '登记附件元数据' : '编辑附件元数据'))

function resetForm() {
  form.id = undefined
  form.employeeId = null
  form.employmentId = null
  form.attachmentType = ''
  form.fileName = ''
  form.filePath = ''
  form.fileSize = null
  form.fileExtension = ''
  form.securityLevel = 'PRIVATE'
  form.remark = ''
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmAttachment) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.employeeId = row.employeeId
  form.employmentId = row.employmentId
  form.attachmentType = row.attachmentType
  form.fileName = row.fileName
  form.filePath = row.filePath
  form.fileSize = row.fileSize == null ? null : Number(row.fileSize)
  form.fileExtension = row.fileExtension || ''
  form.securityLevel = row.securityLevel || 'PRIVATE'
  form.remark = row.remark || ''
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    if (dialogMode.value === 'create') {
      const payload: HrmAttachmentSaveDTO = {
        employeeId: form.employeeId as string,
        employmentId: form.employmentId || null,
        attachmentType: form.attachmentType.trim(),
        fileName: form.fileName.trim(),
        filePath: form.filePath.trim(),
        fileSize: form.fileSize,
        fileExtension: form.fileExtension || null,
        securityLevel: form.securityLevel,
        remark: form.remark || null
      }
      addAttachment(payload).then(onSaved).finally(() => (submitting.value = false))
    } else {
      const payload: HrmAttachmentUpdateDTO = {
        id: form.id as string,
        fileName: form.fileName.trim(),
        securityLevel: form.securityLevel,
        remark: form.remark || null
      }
      updateAttachment(payload).then(onSaved).finally(() => (submitting.value = false))
    }
  })
}

function onSaved() {
  proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '附件元数据已登记' : '附件元数据已更新')
  dialogVisible.value = false
  getList()
}

function handleDelete(row: HrmAttachment) {
  ElMessageBox.confirm(`确认删除附件「${row.fileName}」？该操作为物理删除（仅元数据行）。`, '删除附件', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => delAttachment(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('附件已删除')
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
        <el-form-item label="员工" prop="employeeId">
          <div style="width: 220px">
            <EmployeeSelect v-model="query.employeeId" placeholder="搜索员工" />
          </div>
        </el-form-item>
        <el-form-item label="附件类型" prop="attachmentType">
          <el-input v-model="query.attachmentType" placeholder="附件类型" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-attachment:add']" @click="openCreate">登记附件</el-button>
        </el-col>
      </el-row>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mb8"
        title="附件仅登记元数据：文件本体请先通过系统通用上传接口上传，再在此登记文件名/路径/大小等信息（路径须位于系统上传目录前缀下）"
      />

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column prop="employeeId" label="员工ID" width="130" show-overflow-tooltip />
        <el-table-column prop="attachmentType" label="附件类型" width="110" show-overflow-tooltip />
        <el-table-column prop="fileName" label="文件名" min-width="150" show-overflow-tooltip />
        <el-table-column prop="filePath" label="文件路径" min-width="200" show-overflow-tooltip />
        <el-table-column label="密级" width="90" align="center">
          <template #default="{ row }">{{ securityLevelLabel(row.securityLevel) }}</template>
        </el-table-column>
        <el-table-column prop="uploadTime" label="上传时间" width="160" align="center">
          <template #default="{ row }">{{ row.uploadTime || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:employee-attachment:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:employee-attachment:remove']" @click="handleDelete(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="员工" prop="employeeId">
              <EmployeeSelect v-model="form.employeeId" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="附件类型" prop="attachmentType">
              <el-input v-model="form.attachmentType" placeholder="如 ID_CARD / DIPLOMA / CONTRACT" maxlength="30" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件名" prop="fileName">
              <el-input v-model="form.fileName" placeholder="文件名（含扩展名）" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="密级">
              <el-select v-model="form.securityLevel" style="width: 100%">
                <el-option v-for="s in SECURITY_LEVELS" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="文件路径" prop="filePath">
              <el-input
                v-model="form.filePath"
                placeholder="上传接口返回的文件路径（须位于系统上传目录前缀下）"
                maxlength="1000"
                :disabled="dialogMode === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件大小">
              <el-input-number v-model="form.fileSize" controls-position="right" :min="0" style="width: 100%" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="扩展名" prop="fileExtension">
              <el-input v-model="form.fileExtension" placeholder="如 pdf / jpg" maxlength="20" :disabled="dialogMode === 'edit'" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hrm-form-tip">仅元数据登记：文件本体不在此上传。编辑时仅文件名/密级/备注可改。</div>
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
.hrm-form-tip {
  font-size: 12px;
  color: var(--erp-text-3, #909399);
}
</style>
