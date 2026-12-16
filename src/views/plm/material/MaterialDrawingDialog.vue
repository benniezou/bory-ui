<script setup lang="ts" name="MaterialDrawingDialog">
/**
 * 物料图纸管理对话框
 *
 * - 从物料列表行操作进入，open(material) 后按 materialId 拉图纸分页列表
 * - 上传：元数据 + 文件一次 multipart 提交，后端落盘并写 material_drawing
 * - 版本模型：同一图纸编号下多版本，is_current=1 为当前生效版本（同组互斥，后端保证）
 * - 编辑只改元数据；换文件需重新上传一个新版本
 * - 删除为逻辑删除，物理文件保留（质量追溯）
 */
import type { Material } from '@/types/api/plm/material/info'
import type { MaterialDrawing, MaterialDrawingQueryParams } from '@/types/api/plm/material/drawing'
import {
  delDrawing,
  downloadDrawing,
  listDrawing,
  obsoleteDrawing,
  setDrawingCurrent,
  updateDrawing,
  uploadDrawing
} from '@/api/plm/material/drawing'
import { checkPermi } from '@/utils/permission'

const { proxy } = getCurrentInstance()

/** 更多菜单内各操作的权限（设当前/作废与删除是两套权限） */
const canEdit = computed(() => checkPermi(['material:drawing:edit']))
const canRemove = computed(() => checkPermi(['material:drawing:remove']))

/** 图纸类型（与 material_drawing.drawing_type 取值一致） */
const DRAWING_TYPES = [
  { value: '1', label: '二维工程图' },
  { value: '2', label: '三维模型图' },
  { value: '3', label: '装配图' },
  { value: '4', label: '规格书/检具图' }
]

/** 图纸状态（与 material_drawing.status 取值一致） */
const DRAWING_STATUS = [
  { value: '0', label: '草稿', tag: 'info' },
  { value: '1', label: '生效', tag: 'success' },
  { value: '2', label: '已作废', tag: 'danger' }
]

/** 允许上传的扩展名（与后端 MaterialDrawingStorage 白名单一致） */
const ACCEPT_EXT = '.pdf,.dwg,.dxf,.step,.stp,.stpz,.igs,.iges,.x_t,.x_b,.prt,.sldprt,.sldasm,.ipt,.iam,.jpg,.jpeg,.png,.tif,.tiff,.bmp,.zip,.rar,.7z,.doc,.docx,.xls,.xlsx'

const visible = ref(false)
const material = ref<Material>({})
const loading = ref(false)
const list = ref<MaterialDrawing[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  drawingNo: undefined,
  drawingName: undefined,
  drawingType: undefined,
  status: undefined
} as MaterialDrawingQueryParams)

/* ========== 上传 ========== */
const uploadVisible = ref(false)
const uploading = ref(false)
const uploadRef = ref()
const uploadFormRef = ref()
const selectedFile = ref<File>()
const uploadForm = ref<MaterialDrawing>({})

const uploadRules = reactive({
  drawingNo: [{ required: true, message: '图纸编号不能为空', trigger: 'blur' }],
  drawingName: [{ required: true, message: '图纸名称不能为空', trigger: 'blur' }],
  drawingVersion: [{ required: true, message: '图纸版本不能为空', trigger: 'blur' }]
})

/* ========== 编辑 ========== */
const editVisible = ref(false)
const editing = ref(false)
const editFormRef = ref()
const editForm = ref<MaterialDrawing>({})

const editRules = reactive({
  drawingName: [{ required: true, message: '图纸名称不能为空', trigger: 'blur' }],
  drawingVersion: [{ required: true, message: '图纸版本不能为空', trigger: 'blur' }]
})

/** 打开对话框：material 来自列表行，只用 id/编码/名称/规格 */
function open(row?: Material) {
  if (!row?.id) return
  material.value = row
  visible.value = true
  resetQuery()
  getList()
}

function resetQuery() {
  query.pageNum = 1
  query.drawingNo = undefined
  query.drawingName = undefined
  query.drawingType = undefined
  query.status = undefined
}

function getList() {
  if (!material.value.id) return
  loading.value = true
  listDrawing({ ...query, materialId: material.value.id })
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

/* ========== 展示辅助 ========== */
function typeLabel(value?: string): string {
  return DRAWING_TYPES.find((item) => item.value === value)?.label || '-'
}

function statusMeta(value?: string) {
  return DRAWING_STATUS.find((item) => item.value === value) || { label: '-', tag: 'info' }
}

/** 文件大小（后端 Long 序列化为字符串） */
function formatSize(value?: string): string {
  const size = Number(value || 0)
  if (!size) return '-'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(2)} MB`
}

/* ========== 上传 ========== */
function handleUploadOpen() {
  selectedFile.value = undefined
  uploadForm.value = {
    drawingType: '1',
    drawingVersion: 'A0',
    isCurrent: '0'
  }
  uploadVisible.value = true
}

function handleFileChange(file: any) {
  selectedFile.value = file.raw
}

function handleFileRemove() {
  selectedFile.value = undefined
}

function submitUpload() {
  uploadFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    if (!selectedFile.value) {
      proxy.$modal.msgWarning('请选择要上传的图纸文件')
      return
    }
    const formData = new FormData()
    formData.append('materialId', material.value.id!)
    formData.append('file', selectedFile.value)
    const form = uploadForm.value
    formData.append('drawingNo', (form.drawingNo || '').trim())
    formData.append('drawingName', (form.drawingName || '').trim())
    formData.append('drawingType', form.drawingType || '1')
    formData.append('drawingVersion', (form.drawingVersion || 'A0').trim())
    formData.append('isCurrent', form.isCurrent || '0')
    if (form.effectiveDate) formData.append('effectiveDate', form.effectiveDate)
    if (form.remark) formData.append('remark', form.remark)

    uploading.value = true
    uploadDrawing(formData)
      .then((res) => {
        const saved = res.data
        if (saved?.isCurrent === '1') {
          proxy.$modal.msgSuccess('上传成功，已设为当前生效版本')
        } else {
          proxy.$modal.msgSuccess('上传成功，当前为草稿版本')
        }
        uploadVisible.value = false
        getList()
      })
      .finally(() => {
        uploading.value = false
      })
  })
}

/* ========== 编辑 ========== */
function handleEdit(row: MaterialDrawing) {
  editForm.value = {
    id: row.id,
    drawingNo: row.drawingNo,
    drawingName: row.drawingName,
    drawingType: row.drawingType,
    drawingVersion: row.drawingVersion,
    effectiveDate: row.effectiveDate,
    remark: row.remark
  }
  editVisible.value = true
}

function submitEdit() {
  editFormRef.value.validate((valid: boolean) => {
    if (!valid) return
    editing.value = true
    updateDrawing(editForm.value)
      .then(() => {
        proxy.$modal.msgSuccess('修改成功')
        editVisible.value = false
        getList()
      })
      .finally(() => {
        editing.value = false
      })
  })
}

/* ========== 行操作 ========== */
function handleDownload(row: MaterialDrawing) {
  downloadDrawing(row.id!, row.fileName)
}

function handleSetCurrent(row: MaterialDrawing) {
  proxy.$modal
    .confirm(`是否将图纸「${row.drawingNo} ${row.drawingVersion}」设为当前生效版本？同编号下其它版本会自动取消当前标记。`)
    .then(() => setDrawingCurrent(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已设为当前版本')
      getList()
    })
    .catch(() => {})
}

function handleObsolete(row: MaterialDrawing) {
  proxy.$modal
    .confirm(`是否作废图纸「${row.drawingNo} ${row.drawingVersion}」？作废后不可再设为当前版本。`)
    .then(() => obsoleteDrawing(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已作废')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: MaterialDrawing) {
  proxy.$modal
    .confirm(`是否删除图纸「${row.drawingNo} ${row.drawingVersion}」？删除后列表不再展示，物理文件保留用于追溯。`)
    .then(() => delDrawing(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function handleCommand(command: string, row: MaterialDrawing) {
  if (command === 'current') handleSetCurrent(row)
  else if (command === 'obsolete') handleObsolete(row)
  else if (command === 'delete') handleDelete(row)
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="物料图纸" width="1180px" top="5vh" append-to-body destroy-on-close>
    <!-- 物料信息 -->
    <el-descriptions :column="3" size="small" border class="mb8">
      <el-descriptions-item label="物料编码">{{ material.materialCode || '-' }}</el-descriptions-item>
      <el-descriptions-item label="物料名称">{{ material.materialName || '-' }}</el-descriptions-item>
      <el-descriptions-item label="规格型号">{{ material.specModel || '-' }}</el-descriptions-item>
    </el-descriptions>

    <!-- 查询条件 -->
    <el-form :model="query" :inline="true" label-width="76px" class="drawing-query">
      <el-form-item label="图纸编号">
        <el-input v-model="query.drawingNo" placeholder="图纸编号" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="图纸名称">
        <el-input v-model="query.drawingName" placeholder="图纸名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="图纸类型">
        <el-select v-model="query.drawingType" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="item in DRAWING_TYPES" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 110px">
          <el-option v-for="item in DRAWING_STATUS" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="handleQuery">重置</el-button>
      </el-form-item>
      <el-form-item class="upload-action">
        <el-button type="primary" plain icon="Upload" @click="handleUploadOpen" v-hasPermi="['material:drawing:add']">上传图纸</el-button>
      </el-form-item>
    </el-form>

    <!-- 图纸列表 -->
    <el-table v-loading="loading" :data="list" border size="small" max-height="440">
      <el-table-column label="图纸编号" prop="drawingNo" width="150" :show-overflow-tooltip="true" />
      <el-table-column label="图纸名称" prop="drawingName" min-width="170" :show-overflow-tooltip="true" />
      <el-table-column label="类型" align="center" width="110">
        <template #default="scope">{{ typeLabel(scope.row.drawingType) }}</template>
      </el-table-column>
      <el-table-column label="版本" align="center" prop="drawingVersion" width="80" />
      <el-table-column label="文件名" prop="fileName" min-width="170" :show-overflow-tooltip="true" />
      <el-table-column label="大小" align="right" width="95">
        <template #default="scope">{{ formatSize(scope.row.fileSize) }}</template>
      </el-table-column>
      <el-table-column label="当前版本" align="center" width="90">
        <template #default="scope">
          <el-tag v-if="scope.row.isCurrent === '1'" type="success" effect="plain" size="small">当前</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" align="center" width="90">
        <template #default="scope">
          <el-tag :type="statusMeta(scope.row.status).tag" effect="plain" size="small">
            {{ statusMeta(scope.row.status).label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="生效日期" align="center" prop="effectiveDate" width="105" />
      <el-table-column label="上传人" prop="createBy" width="100" :show-overflow-tooltip="true" />
      <el-table-column label="上传时间" prop="gmtCreate" width="155" :show-overflow-tooltip="true" />
      <el-table-column label="操作" align="center" width="190" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Download" @click="handleDownload(scope.row)" v-hasPermi="['material:drawing:query']">下载</el-button>
          <el-button link type="primary" icon="Edit" @click="handleEdit(scope.row)" v-hasPermi="['material:drawing:edit']">编辑</el-button>
          <el-dropdown v-if="canEdit || canRemove" trigger="click" @command="(cmd: string) => handleCommand(cmd, scope.row)">
            <el-button link type="primary" icon="MoreFilled">更多</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="canEdit" command="current" :disabled="scope.row.isCurrent === '1' || scope.row.status === '2'">设为当前版本</el-dropdown-item>
                <el-dropdown-item v-if="canEdit" command="obsolete" :disabled="scope.row.status === '2'">作废</el-dropdown-item>
                <el-dropdown-item v-if="canRemove" command="delete" divided>删除</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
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
      class="drawing-pagination"
      @size-change="handleQuery"
      @current-change="getList"
    />

    <!-- 上传图纸 -->
    <el-dialog v-model="uploadVisible" title="上传图纸" width="720px" append-to-body destroy-on-close>
      <el-form ref="uploadFormRef" :model="uploadForm" :rules="uploadRules" label-width="100px" class="drawing-form-grid">
        <el-form-item label="图纸编号" prop="drawingNo">
          <el-input v-model="uploadForm.drawingNo" placeholder="同一编号下管理多个版本，如 DWG-0001" maxlength="64" />
        </el-form-item>
        <el-form-item label="图纸名称" prop="drawingName">
          <el-input v-model="uploadForm.drawingName" placeholder="请输入图纸名称" maxlength="128" />
        </el-form-item>
        <el-form-item label="图纸类型" prop="drawingType">
          <el-select v-model="uploadForm.drawingType" style="width: 100%">
            <el-option v-for="item in DRAWING_TYPES" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="图纸版本" prop="drawingVersion">
          <el-input v-model="uploadForm.drawingVersion" placeholder="如 A0、A1、V1.0" maxlength="32" />
        </el-form-item>
        <el-form-item label="生效日期" prop="effectiveDate">
          <el-date-picker v-model="uploadForm.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="留空则设为当前版本时取当天" style="width: 100%" />
        </el-form-item>
        <el-form-item label="当前版本" prop="isCurrent">
          <el-radio-group v-model="uploadForm.isCurrent">
            <el-radio value="0">草稿（暂不生效）</el-radio>
            <el-radio value="1">设为当前生效版本</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="图纸文件" class="form-item-full">
          <el-upload
            ref="uploadRef"
            :auto-upload="false"
            :limit="1"
            :accept="ACCEPT_EXT"
            :on-change="handleFileChange"
            :on-remove="handleFileRemove"
            drag
            class="drawing-uploader"
          >
            <el-icon class="el-icon--upload"><upload-filled /></el-icon>
            <div class="el-upload__text">将文件拖到此处，或<em>点击选择</em></div>
            <template #tip>
              <div class="el-upload__tip">支持 pdf / dwg / dxf / step / stp / igs / 图片 / 压缩包 / Office 文档，单文件不超过 100MB</div>
            </template>
          </el-upload>
        </el-form-item>
        <el-form-item label="备注" class="form-item-full">
          <el-input v-model="uploadForm.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" :loading="uploading" @click="submitUpload">上 传</el-button>
          <el-button @click="uploadVisible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 编辑元数据 -->
    <el-dialog v-model="editVisible" title="修改图纸" width="720px" append-to-body destroy-on-close>
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-width="100px" class="drawing-form-grid">
        <el-form-item label="图纸编号">
          <el-input v-model="editForm.drawingNo" disabled />
        </el-form-item>
        <el-form-item label="图纸名称" prop="drawingName">
          <el-input v-model="editForm.drawingName" placeholder="请输入图纸名称" maxlength="128" />
        </el-form-item>
        <el-form-item label="图纸类型" prop="drawingType">
          <el-select v-model="editForm.drawingType" style="width: 100%">
            <el-option v-for="item in DRAWING_TYPES" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="图纸版本" prop="drawingVersion">
          <el-input v-model="editForm.drawingVersion" placeholder="如 A0、A1、V1.0" maxlength="32" />
        </el-form-item>
        <el-form-item label="生效日期" prop="effectiveDate">
          <el-date-picker v-model="editForm.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="生效日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注" class="form-item-full">
          <el-input v-model="editForm.remark" type="textarea" :rows="2" placeholder="备注信息" maxlength="500" />
        </el-form-item>
      </el-form>
      <el-alert type="info" :closable="false" show-icon title="文件不可替换：需要换文件请上传同图纸编号的新版本。" class="mb8" />
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" :loading="editing" @click="submitEdit">确 定</el-button>
          <el-button @click="editVisible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<style scoped>
.drawing-query {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.drawing-query .upload-action {
  margin-left: auto;
}
.drawing-pagination {
  margin-top: 12px;
  justify-content: flex-end;
}
.drawing-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.drawing-form-grid .el-form-item {
  margin-bottom: 18px;
}
.drawing-form-grid .form-item-full {
  grid-column: 1 / -1;
}
.drawing-uploader {
  width: 100%;
}
:deep(.el-table .el-dropdown) {
  margin-left: 10px;
  vertical-align: middle;
}
</style>
