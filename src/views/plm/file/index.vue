<script setup lang="ts" name="PmFile">
/**
 * 项目管理-文件中心（单文件聚合页）
 *
 * - 目录：folder/tree 返回平铺列表，前端按 parentFolderId 组树；新建根目录/重命名/删除（后端拦截非空目录）
 * - 文件：list 分页，扫描状态 CLEAN 之前下载会被后端拒绝并写访问审计；上传/追加版本后回到 PENDING
 * - 详情抽屉：元数据 + 版本历史 + 权限列表 + 业务关联 + 访问日志分页
 * - 权限/关系/日志接口的权限码按控制器：folder=pm:file:folder，permission=pm:file:permission，
 *   relation 增删=pm:file:upload、查询=pm:file:query，access-log=pm:file:query
 * - 列表接口不返回 versionNo / 业务对象类型：前者按行查 meta 补最新版本号，后者复用项目关系列表按 fileId 关联
 */
import type {
  ProjectFileAccessLog,
  ProjectFileAccessLogQuery,
  ProjectFileFolder,
  ProjectFileFolderForm,
  ProjectFileObject,
  ProjectFilePermission,
  ProjectFilePermissionForm,
  ProjectFileQuery,
  ProjectFileRelation,
  ProjectFileRelationForm,
  ProjectFileVersion,
} from '@/types/api/plm/file'
import {
  addFileFolder,
  addFilePermission,
  addFileRelation,
  delFile,
  delFileFolder,
  delFilePermission,
  delFileRelation,
  downloadFile,
  getFileMeta,
  listFile,
  listFileAccessLog,
  listFileFolderTree,
  listFilePermission,
  listFileRelation,
  updateFileFolder,
  uploadFile,
  uploadFileVersion,
} from '@/api/plm/file'
import ProjectSelect from '@/views/plm/shared/ProjectSelect.vue'
import { useRoute } from 'vue-router'

const { proxy } = getCurrentInstance() as any

const {
  erp_pm_file_scan_status,
  erp_pm_file_status,
  erp_pm_file_object_type,
  erp_pm_file_folder_type,
  erp_pm_file_target_type,
  erp_pm_file_resource_type,
  erp_pm_file_relation_type,
  erp_pm_file_access_action,
  erp_pm_file_access_result,
} = useDict(
  'erp_pm_file_scan_status',
  'erp_pm_file_status',
  'erp_pm_file_object_type',
  'erp_pm_file_folder_type',
  'erp_pm_file_target_type',
  'erp_pm_file_resource_type',
  'erp_pm_file_relation_type',
  'erp_pm_file_access_action',
  'erp_pm_file_access_result',
)

/** relation/permission/access-log 查询权限（与控制器 @PreAuthorize 一致） */
const hasQueryPermi = proxy?.$auth?.hasPermi('pm:file:query') ?? false

/** 树上的「全部文件」虚拟根节点 */
const FOLDER_ALL = '__all__'
const TREE_PROPS = { label: 'folderName', children: 'children' }
const PERMISSION_CODE_OPTIONS = [
  { label: '查看 VIEW', value: 'VIEW' },
  { label: '下载 DOWNLOAD', value: 'DOWNLOAD' },
  { label: '编辑 EDIT', value: 'EDIT' },
  { label: '管理 MANAGE', value: 'MANAGE' },
]

/** 后端仅支持 FILE/FOLDER 两种资源（VERSION 在常量校验内被拒） */
const resourceTypeOptions = computed(() =>
  (erp_pm_file_resource_type.value || []).filter((item: any) => item.value === 'FILE' || item.value === 'FOLDER'),
)

// ==================== 查询 / 列表 ====================

const queryRef = ref()
const showSearch = ref(true)
const loading = ref(false)
const list = ref<ProjectFileObject[]>([])
const total = ref(0)
const selectedRows = ref<ProjectFileObject[]>([])
const route = useRoute()
const initialProjectId = typeof route.query.projectId === 'string' ? route.query.projectId : undefined
const query = reactive<ProjectFileQuery>({
  pageNum: 1,
  pageSize: 10,
  projectId: initialProjectId,
  folderId: undefined,
  keyword: undefined,
  scanStatus: undefined,
})
/** 列表行 → 最新版本号（list 接口只回 currentVersionId） */
const versionNoMap = ref<Record<string, number>>({})

function shortSha(value?: string): string {
  if (!value) return '-'
  return value.length > 12 ? value.slice(0, 12) + '…' : value
}

function formatFileSize(size?: string | number): string {
  const bytes = Number(size)
  if (!bytes || bytes < 0) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB'
}

function getList() {
  query.fileName = query.keyword?.trim() || undefined
  loading.value = true
  listFile({ ...query })
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      loadVersionNos()
    })
    .finally(() => {
      loading.value = false
    })
}

/** 补齐列表版本号：逐行查 meta（列表接口无 versionNo），无 query 权限时保持 '-' */
function loadVersionNos() {
  if (!hasQueryPermi) return
  const target = list.value.filter((row: ProjectFileObject) => !!row.id)
  if (!target.length) {
    versionNoMap.value = {}
    return
  }
  const map: Record<string, number> = {}
  const tasks = target.map((row: ProjectFileObject) =>
    getFileMeta(row.id!)
      .then((res) => {
        const latest = res.data?.versions?.[0]
        if (latest?.versionNo != null) map[row.id!] = latest.versionNo
      })
      .catch(() => undefined),
  )
  Promise.all(tasks).then(() => {
    versionNoMap.value = map
  })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('queryRef')
  query.projectId = undefined
  query.folderId = undefined
  query.keyword = undefined
  query.fileName = undefined
  query.scanStatus = undefined
  query.pageNum = 1
  folders.value = []
  loadRelations()
  folderTreeRef.value?.setCurrentKey(FOLDER_ALL)
  getList()
}

function handleSelectionChange(rows: ProjectFileObject[]) {
  selectedRows.value = rows
}

// ==================== 目录树 ====================

const folders = ref<ProjectFileFolder[]>([])
const folderLoading = ref(false)
const folderTreeRef = ref()

function buildFolderTree(source: ProjectFileFolder[]): ProjectFileFolder[] {
  const nodes = new Map<string, ProjectFileFolder>()
  source.forEach((item) => {
    if (item.id) nodes.set(item.id, { ...item, children: [] })
  })
  const roots: ProjectFileFolder[] = []
  nodes.forEach((node) => {
    const parent = node.parentFolderId ? nodes.get(node.parentFolderId) : undefined
    if (parent) parent.children!.push(node)
    else roots.push(node)
  })
  return roots
}

const folderNodes = computed(() => buildFolderTree(folders.value))
/** 左树带「全部文件」虚拟根 */
const treeData = computed<ProjectFileFolder[]>(() => [
  { id: FOLDER_ALL, folderName: '全部文件', children: folderNodes.value },
])

function syncTreeCurrent() {
  folderTreeRef.value?.setCurrentKey(query.folderId || FOLDER_ALL)
}

function loadFolders() {
  if (!query.projectId) {
    folders.value = []
    return
  }
  folderLoading.value = true
  listFileFolderTree(query.projectId)
    .then((res) => {
      folders.value = res.data || []
      nextTick(() => syncTreeCurrent())
    })
    .finally(() => {
      folderLoading.value = false
    })
}

/** 查询栏项目变更：清空目录过滤并重载目录树/关系/列表 */
function handleQueryProjectChange(value?: string) {
  query.projectId = value
  query.folderId = undefined
  query.pageNum = 1
  folderTreeRef.value?.setCurrentKey(FOLDER_ALL)
  loadFolders()
  loadRelations()
  getList()
}

function handleFolderClick(data: ProjectFileFolder) {
  query.folderId = data.id === FOLDER_ALL ? undefined : data.id
  query.pageNum = 1
  getList()
}

function handleFolderSelectChange() {
  query.pageNum = 1
  syncTreeCurrent()
  getList()
}

// ==================== 业务关联（列表对象类型 + 详情共用） ====================

const relations = ref<ProjectFileRelation[]>([])

function loadRelations() {
  if (!hasQueryPermi) return
  listFileRelation({ projectId: query.projectId })
    .then((res) => {
      relations.value = res.data || []
    })
    .catch(() => undefined)
}

const relationMap = computed<Record<string, ProjectFileRelation>>(() => {
  const map: Record<string, ProjectFileRelation> = {}
  relations.value.forEach((item: ProjectFileRelation) => {
    if (item.fileId && !map[item.fileId]) map[item.fileId] = item
  })
  return map
})

const fileRelations = computed(() => relations.value.filter((item: ProjectFileRelation) => item.fileId === currentFile.value.id))

// ==================== 新建 / 重命名目录 ====================

const folderVisible = ref(false)
const folderSubmitting = ref(false)
const folderEditId = ref<string>()
const folderFormRef = ref()
const folderForm = reactive<ProjectFileFolderForm>({ folderName: '', folderType: 'PROJECT', sortOrder: 0 })
const folderRules = {
  folderName: [{ required: true, message: '目录名称不能为空', trigger: 'blur' }],
}

function openCreateFolder() {
  if (!query.projectId) {
    proxy?.$modal.msgWarning('请先在查询条件中选择项目')
    return
  }
  folderEditId.value = undefined
  Object.assign(folderForm, { folderName: '', folderType: 'PROJECT', sortOrder: 0 })
  folderVisible.value = true
  nextTick(() => folderFormRef.value?.clearValidate())
}

function openRenameFolder(data: ProjectFileFolder) {
  if (!query.projectId) return
  folderEditId.value = data.id
  Object.assign(folderForm, {
    folderName: data.folderName || '',
    folderType: data.folderType || 'PROJECT',
    sortOrder: data.sortOrder ?? 0,
  })
  folderVisible.value = true
  nextTick(() => folderFormRef.value?.clearValidate())
}

function submitFolder() {
  folderFormRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!query.projectId) return
      folderSubmitting.value = true
      const task = folderEditId.value
        ? updateFileFolder(folderEditId.value, { folderName: folderForm.folderName })
        : addFileFolder({
            projectId: query.projectId,
            folderName: folderForm.folderName,
            folderType: folderForm.folderType,
            sortOrder: folderForm.sortOrder,
          })
      task
        .then(() => {
          proxy?.$modal.msgSuccess(folderEditId.value ? '重命名成功' : '目录创建成功')
          folderVisible.value = false
          loadFolders()
          getList()
        })
        .finally(() => {
          folderSubmitting.value = false
        })
    })
}

function handleDeleteFolder(data: ProjectFileFolder) {
  proxy?.$modal
    .confirm(`确认删除目录「${data.folderName}」？存在子目录或文件时后端会拒绝。`)
    .then(() => {
      return delFileFolder(data.id!).then(() => {
        proxy?.$modal.msgSuccess('删除成功')
        if (query.folderId === data.id) query.folderId = undefined
        loadFolders()
        getList()
      })
    })
    .catch(() => undefined)
}

// ==================== 上传文件 / 新版本 ====================

const uploadVisible = ref(false)
const uploadSubmitting = ref(false)
const uploadFormRef = ref()
const uploadFileList = ref<any[]>([])
const uploadFolders = ref<ProjectFileFolder[]>([])
const uploadForm = reactive({
  projectId: undefined as string | undefined,
  folderId: undefined as string | undefined,
  objectType: undefined as string | undefined,
  objectId: '',
  remark: '',
})
const uploadRules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
}

const uploadFolderNodes = computed(() => buildFolderTree(uploadFolders.value))

function loadUploadFolders(projectId?: string) {
  if (!projectId) {
    uploadFolders.value = []
    return
  }
  listFileFolderTree(projectId)
    .then((res) => {
      uploadFolders.value = res.data || []
    })
    .catch(() => undefined)
}

function handleUploadProjectChange(value?: string) {
  uploadForm.projectId = value
  uploadForm.folderId = undefined
  loadUploadFolders(value)
}

function handleUpload() {
  Object.assign(uploadForm, {
    projectId: query.projectId,
    folderId: query.folderId,
    objectType: undefined,
    objectId: '',
    remark: '',
  })
  uploadFileList.value = []
  uploadVisible.value = true
  loadUploadFolders(query.projectId)
  nextTick(() => uploadFormRef.value?.clearValidate())
}

function submitUpload() {
  uploadFormRef.value
    .validate()
    .catch(() => false)
    .then(async (valid: boolean) => {
      if (!valid) return
      const raw = uploadFileList.value[0]?.raw as File | undefined
      if (!raw) {
        proxy?.$modal.msgWarning('请选择要上传的文件')
        return
      }
      const formData = new FormData()
      formData.append('projectId', uploadForm.projectId!)
      if (uploadForm.folderId) formData.append('folderId', uploadForm.folderId)
      if (uploadForm.remark.trim()) formData.append('remark', uploadForm.remark.trim())
      formData.append('file', raw)
      uploadSubmitting.value = true
      try {
        const res = await uploadFile(formData)
        const fileId = res.data?.id
        if (fileId && uploadForm.objectType && uploadForm.objectId.trim()) {
          try {
            await addFileRelation(fileId, {
              objectType: uploadForm.objectType,
              objectId: uploadForm.objectId.trim(),
              relationType: 'ATTACHMENT',
            })
          } catch {
            proxy?.$modal.msgWarning('文件已上传，但业务对象关联失败，请到详情中重新关联')
          }
        }
        proxy?.$modal.msgSuccess('上传成功，文件待安全扫描通过后可下载')
        uploadVisible.value = false
        getList()
        loadRelations()
      } finally {
        uploadSubmitting.value = false
      }
    })
}

const versionVisible = ref(false)
const versionSubmitting = ref(false)
const versionTarget = ref<ProjectFileObject>({})
const versionFileList = ref<any[]>([])
const versionForm = reactive({ remark: '' })

function handleVersion(row: ProjectFileObject) {
  versionTarget.value = row
  versionForm.remark = ''
  versionFileList.value = []
  versionVisible.value = true
}

function submitVersion() {
  const raw = versionFileList.value[0]?.raw as File | undefined
  if (!raw) {
    proxy?.$modal.msgWarning('请选择新版本文件')
    return
  }
  const target = versionTarget.value
  if (!target.id) return
  const formData = new FormData()
  if (versionForm.remark.trim()) formData.append('remark', versionForm.remark.trim())
  formData.append('file', raw)
  versionSubmitting.value = true
  uploadFileVersion(target.id, formData)
    .then(() => {
      proxy?.$modal.msgSuccess('新版本已上传，扫描通过后可下载')
      versionVisible.value = false
      getList()
      if (detailVisible.value && detailFile.value.id === target.id) loadMeta()
    })
    .finally(() => {
      versionSubmitting.value = false
    })
}

/** 下载失败（含未扫描通过的 JSON 拒绝）由 api 层/interceptor 提示，这里只兜底 unhandled rejection */
function handleDownload(row: ProjectFileObject) {
  if (!row.id) return
  downloadFile(row.id, row.fileName).catch(() => undefined)
}

// ==================== 批量删除 ====================

function handleBatchDelete() {
  const ids = selectedRows.value.map((row: ProjectFileObject) => row.id).filter((id: string | undefined): id is string => !!id)
  if (!ids.length) {
    proxy?.$modal.msgWarning('请先勾选要删除的文件')
    return
  }
  proxy?.$modal
    .confirm(`确认删除选中的 ${ids.length} 个文件？逻辑删除后不可恢复。`)
    .then(() => {
      return delFile(ids).then(() => {
        proxy?.$modal.msgSuccess('删除成功')
        if (detailVisible.value && ids.includes(String(currentFile.value.id))) detailVisible.value = false
        getList()
      })
    })
    .catch(() => undefined)
}

// ==================== 详情抽屉 ====================

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<{ file?: ProjectFileObject; versions?: ProjectFileVersion[] }>({})
const currentFile = ref<ProjectFileObject>({})
const activeTab = ref('meta')

const detailFile = computed<ProjectFileObject>(() => detail.value.file || currentFile.value)
const detailVersions = computed<ProjectFileVersion[]>(() => detail.value.versions || [])

function loadMeta() {
  const id = currentFile.value.id
  if (!id) return
  detailLoading.value = true
  getFileMeta(id)
    .then((res) => {
      detail.value = res.data || {}
      const latest = res.data?.versions?.[0]
      if (latest?.versionNo != null) versionNoMap.value[id] = latest.versionNo
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function handleDetail(row: ProjectFileObject) {
  currentFile.value = row
  detail.value = { file: row, versions: [] }
  activeTab.value = 'meta'
  detailVisible.value = true
  loadMeta()
  loadPermissions()
  loadRelations()
  logQuery.pageNum = 1
  loadAccessLogs()
}

// ==================== 权限 ====================

const permissions = ref<ProjectFilePermission[]>([])
const permissionVisible = ref(false)
const permissionSubmitting = ref(false)
const permissionForm = reactive<ProjectFilePermissionForm>({
  projectId: undefined,
  targetType: 'USER',
  targetId: '',
  resourceType: 'FILE',
  resourceId: '',
  permissionCode: 'VIEW',
})

function currentProjectId(): string | undefined {
  return detailFile.value.projectId || query.projectId
}

function loadPermissions() {
  const projectId = currentProjectId()
  if (!projectId) {
    permissions.value = []
    return
  }
  listFilePermission(projectId)
    .then((res) => {
      permissions.value = res.data || []
    })
    .catch(() => undefined)
}

/** 抽屉：当前文件的授权（permission/list 只按项目过滤，这里按资源再过滤） */
const filePermissions = computed(() =>
  permissions.value.filter((item: ProjectFilePermission) => item.resourceType === 'FILE' && item.resourceId === detailFile.value.id),
)

/** 弹窗：按弹窗资源条件过滤 */
const dialogPermissions = computed(() =>
  permissions.value.filter(
    (item: ProjectFilePermission) =>
      item.resourceType === permissionForm.resourceType &&
      String(item.resourceId ?? '') === String(permissionForm.resourceId ?? '').trim(),
  ),
)

function openPermissionDialog() {
  Object.assign(permissionForm, {
    projectId: currentProjectId(),
    targetType: 'USER',
    targetId: '',
    resourceType: 'FILE',
    resourceId: detailFile.value.id || '',
    permissionCode: 'VIEW',
  })
  permissionVisible.value = true
  loadPermissions()
}

function submitPermission() {
  const targetId = String(permissionForm.targetId ?? '').trim()
  const resourceId = String(permissionForm.resourceId ?? '').trim()
  if (!permissionForm.projectId) {
    proxy?.$modal.msgWarning('缺少项目信息，请从文件详情进入')
    return
  }
  if (!permissionForm.targetType) {
    proxy?.$modal.msgWarning('请选择授权对象类型')
    return
  }
  if (!targetId) {
    proxy?.$modal.msgWarning('请输入授权对象ID')
    return
  }
  if (!permissionForm.resourceType) {
    proxy?.$modal.msgWarning('请选择资源类型')
    return
  }
  if (!resourceId) {
    proxy?.$modal.msgWarning('请输入资源ID')
    return
  }
  if (!permissionForm.permissionCode) {
    proxy?.$modal.msgWarning('请选择权限码')
    return
  }
  permissionSubmitting.value = true
  addFilePermission({ ...permissionForm, targetId, resourceId })
    .then(() => {
      proxy?.$modal.msgSuccess('授权成功')
      loadPermissions()
    })
    .finally(() => {
      permissionSubmitting.value = false
    })
}

function revokePermission(row: ProjectFilePermission) {
  proxy?.$modal
    .confirm('确认撤销该授权？')
    .then(() => {
      return delFilePermission(row.id!).then(() => {
        proxy?.$modal.msgSuccess('已撤销')
        loadPermissions()
      })
    })
    .catch(() => undefined)
}

// ==================== 业务关联增删 ====================

const relationForm = reactive<ProjectFileRelationForm>({
  objectType: 'PROJECT',
  objectId: '',
  relationType: 'ATTACHMENT',
})

function submitRelation() {
  const fileId = currentFile.value.id
  const objectId = String(relationForm.objectId ?? '').trim()
  if (!fileId) return
  if (!relationForm.objectType || !objectId) {
    proxy?.$modal.msgWarning('请选择对象类型并填写对象ID')
    return
  }
  addFileRelation(fileId, {
    objectType: relationForm.objectType,
    objectId,
    relationType: relationForm.relationType,
    isPrimary: 0,
  }).then(() => {
    proxy?.$modal.msgSuccess('关联成功')
    relationForm.objectId = ''
    loadRelations()
  })
}

function removeRelation(row: ProjectFileRelation) {
  proxy?.$modal
    .confirm('确认解除该业务关联？')
    .then(() => {
      return delFileRelation(row.id!).then(() => {
        proxy?.$modal.msgSuccess('已解除')
        loadRelations()
      })
    })
    .catch(() => undefined)
}

// ==================== 访问日志 ====================

const logs = ref<ProjectFileAccessLog[]>([])
const logTotal = ref(0)
const logLoading = ref(false)
const logQuery = reactive<ProjectFileAccessLogQuery>({ pageNum: 1, pageSize: 10 })

function loadAccessLogs() {
  const fileId = currentFile.value.id
  if (!fileId) return
  logLoading.value = true
  listFileAccessLog({ ...logQuery, fileId, projectId: currentFile.value.projectId })
    .then((res) => {
      logs.value = res.rows || []
      logTotal.value = res.total || 0
    })
    .finally(() => {
      logLoading.value = false
    })
}

if (initialProjectId) {
  loadFolders()
}
getList()
loadRelations()
</script>

<template>
  <div class="app-container">
    <!-- 查询条件 -->
    <el-form ref="queryRef" v-show="showSearch" :model="query" inline>
      <el-form-item label="项目" prop="projectId">
        <div style="width: 220px">
          <ProjectSelect :model-value="query.projectId" @update:model-value="handleQueryProjectChange" />
        </div>
      </el-form-item>
      <el-form-item label="目录" prop="folderId">
        <el-tree-select
          v-model="query.folderId"
          :data="folderNodes"
          :props="TREE_PROPS"
          node-key="id"
          check-strictly
          clearable
          filterable
          :disabled="!query.projectId"
          placeholder="全部目录"
          style="width: 200px"
          @change="handleFolderSelectChange"
        />
      </el-form-item>
      <el-form-item label="关键字" prop="keyword">
        <el-input
          v-model="query.keyword"
          placeholder="文件名关键字"
          clearable
          style="width: 180px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="扫描状态" prop="scanStatus">
        <el-select v-model="query.scanStatus" placeholder="全部" clearable style="width: 140px">
          <el-option
            v-for="item in erp_pm_file_scan_status"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button v-hasPermi="['pm:file:upload']" type="primary" plain icon="Upload" @click="handleUpload">
          上传文件
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          v-hasPermi="['pm:file:remove']"
          type="danger"
          plain
          icon="Delete"
          :disabled="!selectedRows.length"
          @click="handleBatchDelete"
        >
          批量删除
        </el-button>
      </el-col>
      <right-toolbar v-model:show-search="showSearch" @query-table="getList" />
    </el-row>

    <el-row :gutter="12">
      <!-- 左侧：项目目录树 -->
      <el-col :span="6">
        <el-card shadow="never" class="folder-panel">
          <template #header>
            <div class="panel-head">
              <span class="panel-title">项目目录</span>
              <el-button
                v-hasPermi="['pm:file:folder']"
                link
                type="primary"
                icon="Plus"
                :disabled="!query.projectId"
                @click="openCreateFolder"
              >
                新建目录
              </el-button>
            </div>
          </template>
          <el-empty v-if="!query.projectId" description="请先选择项目" :image-size="60" />
          <el-tree
            v-else
            ref="folderTreeRef"
            v-loading="folderLoading"
            :data="treeData"
            :props="TREE_PROPS"
            node-key="id"
            highlight-current
            default-expand-all
            :expand-on-click-node="false"
            @node-click="handleFolderClick"
          >
            <template #default="{ data }">
              <div class="folder-node">
                <span class="folder-name">{{ data.folderName }}</span>
                <span v-if="data.id !== FOLDER_ALL" class="folder-actions">
                  <el-button
                    v-hasPermi="['pm:file:folder']"
                    link
                    type="primary"
                    icon="Edit"
                    @click.stop="openRenameFolder(data)"
                  />
                  <el-button
                    v-hasPermi="['pm:file:folder']"
                    link
                    type="danger"
                    icon="Delete"
                    @click.stop="handleDeleteFolder(data)"
                  />
                </span>
              </div>
            </template>
          </el-tree>
        </el-card>
      </el-col>

      <!-- 右侧：文件列表 -->
      <el-col :span="18">
        <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
          <el-table-column type="selection" width="45" align="center" />
          <el-table-column label="文件名" prop="fileName" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="file-name">{{ row.fileName }}</span>
              <el-tag v-if="row.fileExt" size="small" effect="plain">{{ row.fileExt }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="对象类型" width="130" align="center">
            <template #default="{ row }">
              <template v-if="relationMap[row.id]">
                <dict-tag :options="erp_pm_file_object_type" :value="relationMap[row.id].objectType" />
                <div class="sub-text">ID: {{ relationMap[row.id].objectId }}</div>
              </template>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="版本" width="70" align="center">
            <template #default="{ row }">{{ versionNoMap[row.id] ? 'V' + versionNoMap[row.id] : '-' }}</template>
          </el-table-column>
          <el-table-column label="大小" width="100" align="center">
            <template #default="{ row }">{{ formatFileSize(row.fileSize) }}</template>
          </el-table-column>
          <el-table-column label="SHA256" width="140">
            <template #default="{ row }">
              <span class="mono" :title="row.sha256">{{ shortSha(row.sha256) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="扫描状态" width="110" align="center">
            <template #default="{ row }">
              <dict-tag :options="erp_pm_file_scan_status" :value="row.scanStatus" />
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <dict-tag :options="erp_pm_file_status" :value="row.fileStatus" />
            </template>
          </el-table-column>
          <el-table-column label="上传人" width="110" align="center">
            <template #default="{ row }">{{ row.updateByName || row.uploadedBy || '-' }}</template>
          </el-table-column>
          <el-table-column label="上传时间" prop="uploadedAt" width="160" align="center" />
          <el-table-column label="操作" width="190" align="center" fixed="right">
            <template #default="{ row }">
              <el-button
                v-hasPermi="['pm:file:download']"
                link
                type="primary"
                icon="Download"
                @click="handleDownload(row)"
              >
                下载
              </el-button>
              <el-button v-hasPermi="['pm:file:upload']" link type="primary" @click="handleVersion(row)">
                新版本
              </el-button>
              <el-button v-hasPermi="['pm:file:query']" link type="primary" @click="handleDetail(row)">
                详情
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="total > 0"
          v-model:page="query.pageNum"
          v-model:limit="query.pageSize"
          :total="total"
          @pagination="getList"
        />
      </el-col>
    </el-row>

    <!-- 新建 / 重命名目录 -->
    <el-dialog
      v-model="folderVisible"
      :title="folderEditId ? '重命名目录' : '新建项目目录'"
      width="480px"
      append-to-body
    >
      <el-form ref="folderFormRef" :model="folderForm" :rules="folderRules" label-width="90px">
        <el-form-item label="目录名称" prop="folderName">
          <el-input v-model="folderForm.folderName" placeholder="如 需求文档" maxlength="150" />
        </el-form-item>
        <template v-if="!folderEditId">
          <el-form-item label="目录类型" prop="folderType">
            <el-select v-model="folderForm.folderType" style="width: 100%">
              <el-option
                v-for="item in erp_pm_file_folder_type"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="排序" prop="sortOrder">
            <el-input-number
              v-model="folderForm.sortOrder"
              :min="0"
              :precision="0"
              :controls="false"
              style="width: 100%"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="folderVisible = false">取消</el-button>
        <el-button type="primary" :loading="folderSubmitting" @click="submitFolder">确定</el-button>
      </template>
    </el-dialog>

    <!-- 上传文件 -->
    <el-dialog v-model="uploadVisible" title="上传文件" width="560px" append-to-body>
      <el-form ref="uploadFormRef" :model="uploadForm" :rules="uploadRules" label-width="110px">
        <el-form-item label="项目" prop="projectId">
          <ProjectSelect :model-value="uploadForm.projectId" @update:model-value="handleUploadProjectChange" />
        </el-form-item>
        <el-form-item label="目录" prop="folderId">
          <el-tree-select
            v-model="uploadForm.folderId"
            :data="uploadFolderNodes"
            :props="TREE_PROPS"
            node-key="id"
            check-strictly
            clearable
            filterable
            :disabled="!uploadForm.projectId"
            placeholder="不选则挂在项目根下"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="业务对象类型" prop="objectType">
          <el-select v-model="uploadForm.objectType" clearable placeholder="可选，填写后上传成功自动建附件关联" style="width: 100%">
            <el-option
              v-for="item in erp_pm_file_object_type"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="业务对象ID" prop="objectId">
          <el-input v-model="uploadForm.objectId" clearable placeholder="可选，与业务对象类型成对填写" maxlength="19" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="uploadForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="可选" />
        </el-form-item>
        <el-form-item label="文件" required>
          <el-upload v-model:file-list="uploadFileList" :auto-upload="false" :limit="1" action="#">
            <el-button type="primary" plain icon="Upload">选择文件</el-button>
          </el-upload>
          <div class="form-tip">单个文件；如需更换请先移除已选文件。上传后需安全扫描通过才可下载。</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button type="primary" :loading="uploadSubmitting" @click="submitUpload">上传</el-button>
      </template>
    </el-dialog>

    <!-- 上传新版本 -->
    <el-dialog v-model="versionVisible" title="上传新版本" width="480px" append-to-body>
      <el-descriptions :column="1" size="small" border class="summary">
        <el-descriptions-item label="文件">{{ versionTarget.fileName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="当前扫描状态">
          <dict-tag :options="erp_pm_file_scan_status" :value="versionTarget.scanStatus" />
        </el-descriptions-item>
      </el-descriptions>
      <el-form label-width="90px">
        <el-form-item label="版本说明">
          <el-input v-model="versionForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="可选" />
        </el-form-item>
        <el-form-item label="文件" required>
          <el-upload v-model:file-list="versionFileList" :auto-upload="false" :limit="1" action="#">
            <el-button type="primary" plain icon="Upload">选择文件</el-button>
          </el-upload>
        </el-form-item>
      </el-form>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="历史版本只追加不覆盖；新版本上传后文件回到待扫描，扫描通过前禁止下载。"
      />
      <template #footer>
        <el-button @click="versionVisible = false">取消</el-button>
        <el-button type="primary" :loading="versionSubmitting" @click="submitVersion">上传</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="文件详情" size="760px" append-to-body>
      <div v-loading="detailLoading">
        <el-tabs v-model="activeTab">
          <!-- 元数据 + 版本历史 -->
          <el-tab-pane label="元数据" name="meta">
            <el-descriptions :column="2" size="small" border>
              <el-descriptions-item label="文件名" :span="2">{{ detailFile.fileName || '-' }}</el-descriptions-item>
              <el-descriptions-item label="扩展名">{{ detailFile.fileExt || '-' }}</el-descriptions-item>
              <el-descriptions-item label="MIME">{{ detailFile.mimeType || '-' }}</el-descriptions-item>
              <el-descriptions-item label="大小">{{ formatFileSize(detailFile.fileSize) }}</el-descriptions-item>
              <el-descriptions-item label="扫描状态">
                <dict-tag :options="erp_pm_file_scan_status" :value="detailFile.scanStatus" />
              </el-descriptions-item>
              <el-descriptions-item label="文件状态">
                <dict-tag :options="erp_pm_file_status" :value="detailFile.fileStatus" />
              </el-descriptions-item>
              <el-descriptions-item label="当前版本ID">{{ detailFile.currentVersionId || '-' }}</el-descriptions-item>
              <el-descriptions-item label="存储方式">{{ detailFile.storageProvider || '-' }}</el-descriptions-item>
              <el-descriptions-item label="存储Key" :span="2">
                <span class="mono">{{ detailFile.storageKey || '-' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="SHA256" :span="2">
                <span class="mono">{{ detailFile.sha256 || '-' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="上传人">
                {{ detailFile.updateByName || detailFile.uploadedBy || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="上传时间">{{ detailFile.uploadedAt || '-' }}</el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">{{ detailFile.remark || '-' }}</el-descriptions-item>
            </el-descriptions>

            <div class="section-title">版本历史</div>
            <el-table :data="detailVersions" size="small" border>
              <el-table-column label="版本" width="70" align="center">
                <template #default="{ row }">V{{ row.versionNo }}</template>
              </el-table-column>
              <el-table-column label="大小" width="100" align="center">
                <template #default="{ row }">{{ formatFileSize(row.fileSize) }}</template>
              </el-table-column>
              <el-table-column label="扫描状态" width="110" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_scan_status" :value="row.scanStatus" />
                </template>
              </el-table-column>
              <el-table-column label="上传时间" prop="uploadedAt" width="160" align="center" />
              <el-table-column label="版本说明" prop="versionRemark" min-width="150" show-overflow-tooltip />
            </el-table>
          </el-tab-pane>

          <!-- 权限列表 -->
          <el-tab-pane v-if="hasQueryPermi" label="权限" name="permission">
            <div class="tab-toolbar">
              <el-button
                v-hasPermi="['pm:file:permission']"
                type="primary"
                plain
                icon="Setting"
                @click="openPermissionDialog"
              >
                权限管理
              </el-button>
            </div>
            <el-table :data="filePermissions" size="small" border>
              <el-table-column label="目标类型" width="100" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_target_type" :value="row.targetType" />
                </template>
              </el-table-column>
              <el-table-column label="目标ID" prop="targetId" width="130" />
              <el-table-column label="权限码" prop="permissionCode" width="100" align="center" />
              <el-table-column label="授权时间" prop="grantedAt" width="160" align="center" />
              <el-table-column label="有效期至" prop="expiresAt" min-width="150" align="center" />
              <el-table-column label="操作" width="80" align="center">
                <template #default="{ row }">
                  <el-button v-hasPermi="['pm:file:permission']" link type="danger" @click="revokePermission(row)">
                    撤销
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- 业务关联 -->
          <el-tab-pane v-if="hasQueryPermi" label="关系" name="relation">
            <el-form :model="relationForm" inline class="relation-form">
              <el-form-item label="对象类型">
                <el-select v-model="relationForm.objectType" style="width: 130px">
                  <el-option
                    v-for="item in erp_pm_file_object_type"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="对象ID">
                <el-input v-model="relationForm.objectId" clearable maxlength="19" style="width: 150px" />
              </el-form-item>
              <el-form-item label="关系类型">
                <el-select v-model="relationForm.relationType" style="width: 120px">
                  <el-option
                    v-for="item in erp_pm_file_relation_type"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item>
                <el-button
                  v-hasPermi="['pm:file:upload']"
                  type="primary"
                  plain
                  icon="Plus"
                  @click="submitRelation"
                >
                  新增关联
                </el-button>
              </el-form-item>
            </el-form>
            <el-table :data="fileRelations" size="small" border>
              <el-table-column label="对象类型" width="100" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_object_type" :value="row.objectType" />
                </template>
              </el-table-column>
              <el-table-column label="对象ID" prop="objectId" width="130" />
              <el-table-column label="关系类型" width="100" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_relation_type" :value="row.relationType" />
                </template>
              </el-table-column>
              <el-table-column label="主文件" width="80" align="center">
                <template #default="{ row }">{{ row.isPrimary === 1 ? '是' : '否' }}</template>
              </el-table-column>
              <el-table-column label="关联时间" prop="linkedAt" width="160" align="center" />
              <el-table-column label="操作" width="80" align="center">
                <template #default="{ row }">
                  <el-button v-hasPermi="['pm:file:upload']" link type="danger" @click="removeRelation(row)">
                    解除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- 访问日志 -->
          <el-tab-pane v-if="hasQueryPermi" label="访问日志" name="log">
            <el-table v-loading="logLoading" :data="logs" size="small" border>
              <el-table-column label="动作" width="90" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_access_action" :value="row.actionCode" />
                </template>
              </el-table-column>
              <el-table-column label="结果" width="90" align="center">
                <template #default="{ row }">
                  <dict-tag :options="erp_pm_file_access_result" :value="row.resultCode" />
                </template>
              </el-table-column>
              <el-table-column label="操作人" width="120" align="center">
                <template #default="{ row }">{{ row.updateByName || row.operatorUserId || '-' }}</template>
              </el-table-column>
              <el-table-column label="操作时间" prop="operatedAt" width="170" align="center" />
              <el-table-column label="IP" prop="ipAddress" min-width="120" />
              <el-table-column label="版本ID" prop="fileVersionId" width="130" />
            </el-table>
            <pagination
              v-show="logTotal > 0"
              v-model:page="logQuery.pageNum"
              v-model:limit="logQuery.pageSize"
              :total="logTotal"
              @pagination="loadAccessLogs"
            />
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <!-- 权限管理弹窗 -->
    <el-dialog v-model="permissionVisible" title="文件权限管理" width="760px" append-to-body>
      <el-form :model="permissionForm" inline label-width="90px">
        <el-form-item label="目标类型">
          <el-select v-model="permissionForm.targetType" style="width: 120px">
            <el-option
              v-for="item in erp_pm_file_target_type"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="目标ID">
          <el-input v-model="permissionForm.targetId" placeholder="用户/角色/部门ID" clearable style="width: 150px" />
        </el-form-item>
        <el-form-item label="资源类型">
          <el-select v-model="permissionForm.resourceType" style="width: 110px">
            <el-option
              v-for="item in resourceTypeOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="资源ID">
          <el-input v-model="permissionForm.resourceId" placeholder="文件/目录ID" clearable style="width: 150px" />
        </el-form-item>
        <el-form-item label="权限码">
          <el-select v-model="permissionForm.permissionCode" style="width: 130px">
            <el-option
              v-for="item in PERMISSION_CODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="permissionSubmitting" @click="submitPermission">授权</el-button>
        </el-form-item>
      </el-form>
      <el-table :data="dialogPermissions" size="small" border>
        <el-table-column label="目标类型" width="100" align="center">
          <template #default="{ row }">
            <dict-tag :options="erp_pm_file_target_type" :value="row.targetType" />
          </template>
        </el-table-column>
        <el-table-column label="目标ID" prop="targetId" width="120" />
        <el-table-column label="资源类型" width="100" align="center">
          <template #default="{ row }">
            <dict-tag :options="erp_pm_file_resource_type" :value="row.resourceType" />
          </template>
        </el-table-column>
        <el-table-column label="资源ID" prop="resourceId" width="120" />
        <el-table-column label="权限码" prop="permissionCode" width="100" align="center" />
        <el-table-column label="授权时间" prop="grantedAt" width="160" align="center" />
        <el-table-column label="操作" width="80" align="center">
          <template #default="{ row }">
            <el-button v-hasPermi="['pm:file:permission']" link type="danger" @click="revokePermission(row)">
              撤销
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<style scoped>
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.panel-title {
  font-weight: 600;
}

.folder-panel {
  min-height: 420px;
}

.folder-node {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding-right: 4px;
}

.folder-actions {
  display: none;
}

.folder-node:hover .folder-actions {
  display: inline-flex;
  align-items: center;
}

.folder-actions .el-button + .el-button {
  margin-left: 2px;
}

.file-name {
  margin-right: 6px;
}

.sub-text {
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}

.mono {
  font-family: Menlo, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
}

.section-title {
  margin: 14px 0 8px;
  font-weight: 600;
}

.tab-toolbar {
  margin-bottom: 8px;
}

.summary {
  margin-bottom: 12px;
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
}

.relation-form {
  margin-bottom: 4px;
}
</style>
