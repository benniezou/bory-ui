<script setup lang="ts" name="HrmOrganization">
/**
 * HRM 组织架构
 *
 * - 左侧组织树（treeOrg）+ 右侧节点详情；公司根组织仅允许在空树时创建（POST /root）
 * - 所有结构写操作（新增/修改/移动/启停/删除）回传/前置校验 structureVersion 乐观锁：
 *   版本初始为 null，写前未就绪则就地重取，仍取不到则中止提交（禁止以 0 兜底）；
 *   版本冲突（后端 500 文案含「版本冲突」）提示并刷新树 + 版本
 * - 移动目标父节点选择器排除自身子树；orgCode 创建时可选（留空由服务端生成），创建后不可变更
 * - 组织类型 orgType 仅在新建时可选，编辑态只读（后端 update 冻结该字段）
 * - 停用（INACTIVE）与删除（逻辑删除）是两件事，按钮按行状态显示
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmEmployeeVo, HrmOrg, HrmOrgSaveDTO } from '@/types/api/hrm'
import {
  addOrg,
  addOrgRoot,
  changeOrgStatus,
  delOrg,
  getOrgVersion,
  moveOrg,
  treeOrg,
  updateOrg
} from '@/api/hrm/organization'
import { getEmployee, listEmployee } from '@/api/hrm/employee'
import { parseTime } from '@/utils/ruoyi'

const { proxy } = getCurrentInstance() as any

const ORG_TYPES = [
  { value: 'COMPANY', label: '公司' },
  { value: 'FACTORY', label: '工厂' },
  { value: 'DIVISION', label: '事业部' },
  { value: 'DEPARTMENT', label: '部门' },
  { value: 'WORKSHOP', label: '车间' },
  { value: 'TEAM', label: '班组' },
  { value: 'PRODUCTION_LINE', label: '产线' },
  { value: 'OTHER', label: '其他' }
]

const treeProps = { label: 'orgName', children: 'children' }

const orgTree = ref<HrmOrg[]>([])
const loading = ref(false)
const treeVisible = ref(true)
const filterText = ref('')
/** 结构版本（乐观锁）：初始与获取失败时均为 null，写操作禁止以 0 兜底提交 */
const structureVersion = ref<number | null>(null)
const selected = ref<HrmOrg | null>(null)
const orgTreeRef = ref()

const orgTypeLabel = (type?: string) => ORG_TYPES.find((t) => t.value === type)?.label || type || '-'

/** 本地时区的 YYYY-MM-DD（避免 toISOString 的 UTC 偏移） */
function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function findOrg(list: HrmOrg[], id: string): HrmOrg | undefined {
  for (const item of list) {
    if (item.id === id) return item
    const hit = item.children && item.children.length ? findOrg(item.children, id) : undefined
    if (hit) return hit
  }
  return undefined
}

/** 排除指定节点的整棵子树（移动时目标父节点不能是自身或其后代） */
function pruneOrg(list: HrmOrg[], excludeId: string): HrmOrg[] {
  return list
    .filter((item) => item.id !== excludeId)
    .map((item) => ({
      ...item,
      children: item.children && item.children.length ? pruneOrg(item.children, excludeId) : undefined
    }))
}

/* ==================== 数据加载 ==================== */

function loadTree() {
  loading.value = true
  treeVisible.value = false
  return treeOrg()
    .then((res) => {
      orgTree.value = res.data || []
      return nextTick(() => {
        treeVisible.value = true
        const currentId = selected.value?.id
        const node = currentId ? findOrg(orgTree.value, currentId) : undefined
        selected.value = node || null
        orgTreeRef.value?.filter(filterText.value)
        if (node) {
          orgTreeRef.value?.setCurrentKey(node.id)
        }
      })
    })
    .finally(() => {
      loading.value = false
    })
}

/** 拉取结构版本；失败或无数据时置 null（区别于合法的版本号 0） */
function loadVersion() {
  return getOrgVersion()
    .then((res) => {
      const version = res.data == null ? NaN : Number(res.data)
      if (!Number.isFinite(version)) {
        structureVersion.value = null
        throw new Error('组织结构版本为空')
      }
      structureVersion.value = version
    })
    .catch((err) => {
      structureVersion.value = null
      throw err
    })
}

/**
 * 写操作前置校验：版本未就绪时就地重取，仍取不到（无权限/失败）则提示并中止提交。
 * 返回可用版本号；返回 null 表示调用方必须放弃本次提交。
 */
async function ensureStructureVersion(): Promise<number | null> {
  if (structureVersion.value === null) {
    // 失败提示由请求拦截器统一弹出，这里只负责把值置 null 并在下方中止提交
    await loadVersion().catch(() => {})
  }
  if (structureVersion.value === null) {
    ElMessage.error('无法获取组织架构版本，请刷新页面后重试')
    return null
  }
  return structureVersion.value
}

function refreshAll() {
  return Promise.all([loadTree(), loadVersion()])
}

watch(filterText, (val: string) => {
  orgTreeRef.value?.filter(val)
})

function filterNode(value: string, data: HrmOrg): boolean {
  if (!value) return true
  const kw = value.trim().toLowerCase()
  return (
    (data.orgName || '').toLowerCase().includes(kw) || (data.orgCode || '').toLowerCase().includes(kw)
  )
}

function handleNodeClick(data: HrmOrg) {
  selected.value = data
}

/** 版本冲突统一恢复链路：提示一次并刷新树 + 版本一次（后端文案含「版本冲突」时触发） */
function handleVersionConflict(err: any) {
  const msg = String(err?.message || err || '')
  if (msg.includes('版本冲突')) {
    ElMessage.warning('组织结构已被他人修改（版本冲突），已为你刷新最新结构，请重试')
    dialogVisible.value = false
    moveVisible.value = false
    refreshAll()
  }
}

/* ==================== 建根 ==================== */

function handleCreateRoot() {
  ElMessageBox.confirm('将创建本公司唯一根组织，创建后不可重复。是否继续？', '建根组织', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => addOrgRoot())
    .then(() => {
      proxy.$modal.msgSuccess('根组织已创建')
      return refreshAll()
    })
    .catch(handleVersionConflict)
}

/* ==================== 新增 / 编辑 ==================== */

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const submitting = ref(false)
const orgFormRef = ref<FormInstance>()

const form = reactive({
  id: undefined as string | undefined,
  parentId: null as string | null,
  orgCode: '',
  orgName: '',
  orgType: 'DEPARTMENT',
  shortName: '',
  alias: '',
  orgCategory: '',
  showInOrg: 1,
  isAccountingOrg: 0,
  ownerUserId: '',
  displayLevel: '',
  managerEmployeeId: null as string | null,
  sortOrder: 0,
  effectiveStart: today(),
  effectiveEnd: null as string | null,
  remark: ''
})

const rules: FormRules = {
  orgCode: [
    { max: 64, message: '组织编码长度不能超过64个字符', trigger: 'blur' },
    {
      pattern: /^[A-Za-z0-9_-]*$/,
      message: '组织编码只能包含字母、数字、下划线和中划线',
      trigger: 'blur'
    }
  ],
  orgName: [
    { required: true, message: '组织名称不能为空', trigger: 'blur' },
    { max: 64, message: '组织名称长度不能超过64个字符', trigger: 'blur' }
  ],
  orgType: [{ required: true, message: '组织类型不能为空', trigger: 'change' }],
  shortName: [{ max: 64, message: '组织简称长度不能超过64个字符', trigger: 'blur' }],
  alias: [{ max: 128, message: '组织别名长度不能超过128个字符', trigger: 'blur' }],
  orgCategory: [{ max: 64, message: '组织分类长度不能超过64个字符', trigger: 'blur' }],
  displayLevel: [{ max: 64, message: '展示层级长度不能超过64个字符', trigger: 'blur' }],
  effectiveStart: [{ required: true, message: '生效日期不能为空', trigger: 'change' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新建组织' : '编辑组织'))

const parentLabel = computed(() => {
  if (!selected.value) return '-'
  const parentId = dialogMode.value === 'create' ? form.parentId ?? selected.value.id : selected.value.parentId
  if (!parentId) return '公司根组织'
  return findOrg(orgTree.value, parentId)?.orgName || parentId
})

function resetForm() {
  form.id = undefined
  form.parentId = null
  form.orgCode = ''
  form.orgName = ''
  form.orgType = 'DEPARTMENT'
  form.shortName = ''
  form.alias = ''
  form.orgCategory = ''
  form.showInOrg = 1
  form.isAccountingOrg = 0
  form.ownerUserId = ''
  form.displayLevel = ''
  form.managerEmployeeId = null
  form.sortOrder = 0
  form.effectiveStart = today()
  form.effectiveEnd = null
  form.remark = ''
  proxy.resetForm('orgFormRef')
}

function openCreate() {
  if (!selected.value) {
    proxy.$modal.msgWarning('请先在左侧选择上级组织')
    return
  }
  dialogMode.value = 'create'
  resetForm()
  form.parentId = selected.value.id
  dialogVisible.value = true
}

function openEdit() {
  const org = selected.value
  if (!org) return
  dialogMode.value = 'edit'
  resetForm()
  form.id = org.id
  form.parentId = org.parentId
  form.orgCode = org.orgCode
  form.orgName = org.orgName
  form.orgType = org.orgType
  form.shortName = org.shortName || ''
  form.alias = org.alias || ''
  form.orgCategory = org.orgCategory || ''
  form.showInOrg = org.showInOrg ?? 1
  form.isAccountingOrg = org.isAccountingOrg ?? 0
  form.ownerUserId = org.ownerUserId || ''
  form.displayLevel = org.displayLevel || ''
  form.managerEmployeeId = org.managerEmployeeId
  form.sortOrder = org.sortOrder ?? 0
  form.effectiveStart = org.effectiveStart || today()
  form.effectiveEnd = org.effectiveEnd
  form.remark = org.remark || ''
  if (org.managerEmployeeId) {
    ensureEmployeeOption(org.managerEmployeeId)
  }
  dialogVisible.value = true
}

function submitForm() {
  orgFormRef.value?.validate(async (valid: boolean) => {
    if (!valid) return
    submitting.value = true
    try {
      const version = await ensureStructureVersion()
      if (version === null) return
      const payload: HrmOrgSaveDTO = {
        id: form.id,
        parentId: form.parentId,
        // orgCode 仅新建时可填；留空由服务端生成 orgType + "-" + id，创建后不可变更
        orgCode: dialogMode.value === 'create' ? form.orgCode.trim() || undefined : undefined,
        orgName: form.orgName.trim(),
        // orgType 编辑态不可变：下拉已禁用（表单模型不会被用户改动），后端 update 也冻结该字段沿用库中原值
        orgType: form.orgType,
        shortName: form.shortName.trim() || null,
        alias: form.alias.trim() || null,
        orgCategory: form.orgCategory.trim() || null,
        showInOrg: form.showInOrg,
        isAccountingOrg: form.isAccountingOrg,
        ownerUserId: form.ownerUserId.trim() || null,
        displayLevel: form.displayLevel.trim() || null,
        managerEmployeeId: form.managerEmployeeId || null,
        sortOrder: form.sortOrder,
        effectiveStart: form.effectiveStart,
        effectiveEnd: form.effectiveEnd || null,
        remark: form.remark || null,
        structureVersion: version
      }
      await (dialogMode.value === 'create' ? addOrg(payload) : updateOrg(payload))
      proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '组织已创建' : '组织已更新')
      dialogVisible.value = false
      await refreshAll()
    } catch (err) {
      handleVersionConflict(err)
    } finally {
      submitting.value = false
    }
  })
}

/* ==================== 负责人（员工远程搜索） ==================== */

const employeeOptions = ref<HrmEmployeeVo[]>([])
const employeeLoading = ref(false)

function remoteSearchEmployee(keyword: string) {
  employeeLoading.value = true
  listEmployee({ pageNum: 1, pageSize: 20, employeeName: keyword || undefined, employeeStatus: 'ACTIVE' })
    .then((res) => {
      employeeOptions.value = res.rows || []
    })
    .finally(() => {
      employeeLoading.value = false
    })
}

function ensureEmployeeOption(id: string) {
  if (employeeOptions.value.some((e: HrmEmployeeVo) => e.id === id)) return
  getEmployee(id)
    .then((res) => {
      if (res.data) {
        employeeOptions.value = [res.data, ...employeeOptions.value]
      }
    })
    .catch(() => {
      /* 员工不存在/无权限时保持 ID 回显 */
    })
}

function handleEmployeeVisible(visible: boolean) {
  if (visible && employeeOptions.value.length === 0) {
    remoteSearchEmployee('')
  }
}

/* ==================== 移动 ==================== */

const moveVisible = ref(false)
const moving = ref(false)
const moveTargetId = ref<string | undefined>(undefined)

const moveTreeData = computed<HrmOrg[]>(() =>
  selected.value ? pruneOrg(orgTree.value, selected.value.id) : orgTree.value
)

function openMove() {
  if (!selected.value) return
  moveTargetId.value = undefined
  moveVisible.value = true
}

async function submitMove() {
  const org = selected.value
  if (!org) return
  if (!moveTargetId.value) {
    proxy.$modal.msgWarning('请选择目标上级组织')
    return
  }
  if (moveTargetId.value === org.parentId) {
    proxy.$modal.msgWarning('目标上级与当前上级相同')
    return
  }
  const version = await ensureStructureVersion()
  if (version === null) return
  moving.value = true
  try {
    await moveOrg({ orgId: org.id, newParentId: moveTargetId.value, structureVersion: version })
    proxy.$modal.msgSuccess('组织已移动')
    moveVisible.value = false
    await refreshAll()
  } catch (err) {
    handleVersionConflict(err)
  } finally {
    moving.value = false
  }
}

/* ==================== 启停 / 删除 ==================== */

const statusChanging = ref(false)
const deleting = ref(false)

async function handleToggleStatus() {
  const org = selected.value
  if (!org) return
  const target = org.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  const actionText = target === 'ACTIVE' ? '启用' : '停用'
  try {
    await ElMessageBox.confirm(`确认${actionText}组织「${org.orgName}」？`, `${actionText}组织`, {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  const version = await ensureStructureVersion()
  if (version === null) return
  statusChanging.value = true
  try {
    await changeOrgStatus({ orgId: org.id, status: target, structureVersion: version })
    proxy.$modal.msgSuccess(`组织已${actionText}`)
    await refreshAll()
  } catch (err) {
    handleVersionConflict(err)
  } finally {
    statusChanging.value = false
  }
}

async function handleDelete() {
  const org = selected.value
  if (!org) return
  try {
    await ElMessageBox.confirm(`确认删除组织「${org.orgName}」？删除后不可恢复。`, '删除组织', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  // 删除接口本身不回传 structureVersion，但仍要求版本已就绪后再执行：
  // 避免在版本无法获取（无权限/失败）的会话里产生新的结构变更，保证删除后的统一刷新链路可用
  const versionReady = await ensureStructureVersion()
  if (versionReady === null) return
  deleting.value = true
  try {
    await delOrg(org.id)
    proxy.$modal.msgSuccess('组织已删除')
    selected.value = null
    await refreshAll()
  } catch (err) {
    handleVersionConflict(err)
  } finally {
    deleting.value = false
  }
}

/* ==================== 详情展示 ==================== */

const managerLabel = computed(() => {
  const id = selected.value?.managerEmployeeId
  if (!id) return '未设置'
  const emp = employeeOptions.value.find((e: HrmEmployeeVo) => e.id === id)
  return emp ? `${emp.employeeName}（${emp.employeeNo}）` : id
})

const parentOrgLabel = computed(() => {
  const parentId = selected.value?.parentId
  if (!parentId) return '公司根组织'
  return findOrg(orgTree.value, parentId)?.orgName || parentId
})

onMounted(() => {
  refreshAll().catch(() => {
    /* 失败提示由请求拦截器统一弹出 */
  })
})
</script>

<template>
  <div class="app-container">
    <el-row :gutter="14">
      <!-- ==================== 左：组织树 ==================== -->
      <el-col :span="8">
        <el-card shadow="never" class="hrm-panel">
          <template #header>
            <div class="hrm-panel-head">
              <span class="hrm-panel-title">组织结构</span>
              <div class="hrm-panel-actions">
                <span class="hrm-version">{{ structureVersion === null ? '结构版本未知' : `结构版本 v${structureVersion}` }}</span>
                <el-button
                  v-if="orgTree.length === 0"
                  type="primary"
                  link
                  icon="Plus"
                  v-hasPermi="['hrm:organization:root']"
                  @click="handleCreateRoot"
                >建根组织</el-button>
                <el-button link icon="Refresh" @click="refreshAll">刷新</el-button>
              </div>
            </div>
          </template>
          <el-input
            v-model="filterText"
            placeholder="按名称 / 编码过滤"
            clearable
            class="hrm-tree-filter"
          />
          <div v-loading="loading" class="hrm-tree-wrap">
            <el-tree
              v-if="treeVisible"
              ref="orgTreeRef"
              :data="orgTree"
              node-key="id"
              :props="treeProps"
              default-expand-all
              highlight-current
              :expand-on-click-node="false"
              :filter-node-method="filterNode"
              @node-click="handleNodeClick"
            >
              <template #default="{ data }">
                <span class="hrm-tree-node">
                  <span class="hrm-tree-label" :class="{ 'is-disabled': data.status !== 'ACTIVE' }">{{ data.orgName }}</span>
                  <el-tag v-if="data.status !== 'ACTIVE'" size="small" type="info">停用</el-tag>
                </span>
              </template>
            </el-tree>
            <el-empty
              v-else-if="!loading && orgTree.length === 0"
              description="暂无组织，请先创建根组织"
              :image-size="70"
            />
          </div>
        </el-card>
      </el-col>

      <!-- ==================== 右：节点详情 ==================== -->
      <el-col :span="16">
        <el-card shadow="never" class="hrm-panel">
          <template #header>
            <div class="hrm-panel-head">
              <span class="hrm-panel-title">组织详情</span>
              <div class="hrm-panel-actions">
                <el-button
                  type="primary"
                  plain
                  size="small"
                  icon="Plus"
                  :disabled="!selected"
                  v-hasPermi="['hrm:organization:add']"
                  @click="openCreate"
                >新建子组织</el-button>
                <el-button
                  plain
                  size="small"
                  icon="Edit"
                  :disabled="!selected"
                  v-hasPermi="['hrm:organization:edit']"
                  @click="openEdit"
                >编辑</el-button>
                <el-button
                  plain
                  size="small"
                  icon="Rank"
                  :disabled="!selected"
                  v-hasPermi="['hrm:organization:move']"
                  @click="openMove"
                >移动</el-button>
                <el-button
                  plain
                  size="small"
                  :type="selected && selected.status === 'ACTIVE' ? 'warning' : 'success'"
                  icon="SwitchButton"
                  :disabled="!selected"
                  :loading="statusChanging"
                  v-hasPermi="['hrm:organization:disable']"
                  @click="handleToggleStatus"
                >{{ selected && selected.status === 'ACTIVE' ? '停用' : '启用' }}</el-button>
                <el-button
                  type="danger"
                  plain
                  size="small"
                  icon="Delete"
                  :disabled="!selected"
                  :loading="deleting"
                  v-hasPermi="['hrm:organization:remove']"
                  @click="handleDelete"
                >删除</el-button>
              </div>
            </div>
          </template>

          <template v-if="selected">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="组织编码">{{ selected.orgCode }}</el-descriptions-item>
              <el-descriptions-item label="组织名称">{{ selected.orgName }}</el-descriptions-item>
              <el-descriptions-item label="组织类型">{{ orgTypeLabel(selected.orgType) }}</el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag size="small" :type="selected.status === 'ACTIVE' ? 'success' : 'info'">
                  {{ selected.status === 'ACTIVE' ? '启用' : '停用' }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="组织简称">{{ selected.shortName || '-' }}</el-descriptions-item>
              <el-descriptions-item label="组织别名">{{ selected.alias || '-' }}</el-descriptions-item>
              <el-descriptions-item label="组织分类">{{ selected.orgCategory || '-' }}</el-descriptions-item>
              <el-descriptions-item label="展示层级">{{ selected.displayLevel || '-' }}</el-descriptions-item>
              <el-descriptions-item label="组织图展示">{{ selected.showInOrg === 0 ? '否' : '是' }}</el-descriptions-item>
              <el-descriptions-item label="核算组织">{{ selected.isAccountingOrg === 1 ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="组织负责人">{{ selected.ownerUserId || '未设置' }}</el-descriptions-item>
              <el-descriptions-item label="上级组织">{{ parentOrgLabel }}</el-descriptions-item>
              <el-descriptions-item label="负责人员工">{{ managerLabel }}</el-descriptions-item>
              <el-descriptions-item label="同级排序">{{ selected.sortOrder }}</el-descriptions-item>
              <el-descriptions-item label="生效期间">
                {{ selected.effectiveStart }} ~ {{ selected.effectiveEnd || '长期' }}
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">
                {{ selected.gmtCreate ? parseTime(selected.gmtCreate) : '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="下级组织">{{ selected.children?.length || 0 }}</el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">{{ selected.remark || '-' }}</el-descriptions-item>
            </el-descriptions>
          </template>
          <el-empty v-else description="请在左侧选择一个组织节点" :image-size="90" />
        </el-card>
      </el-col>
    </el-row>

    <!-- ==================== 新增 / 编辑对话框 ==================== -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="620px" append-to-body>
      <el-form ref="orgFormRef" :model="form" :rules="rules" label-width="90px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="上级组织">
              <el-input :model-value="parentLabel" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织编码" prop="orgCode">
              <el-input
                v-model="form.orgCode"
                :placeholder="dialogMode === 'create' ? '留空由系统生成' : '创建后不可变更'"
                :disabled="dialogMode === 'edit'"
                maxlength="64"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织名称" prop="orgName">
              <el-input v-model="form.orgName" placeholder="请输入组织名称" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织类型" prop="orgType">
              <!-- 仅新建时可选；后端 update 冻结组织类型（OrganizationServiceImpl.update 沿用库中原值） -->
              <el-select
                v-model="form.orgType"
                placeholder="请选择组织类型"
                style="width: 100%"
                :disabled="dialogMode === 'edit'"
              >
                <el-option v-for="t in ORG_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织简称" prop="shortName">
              <el-input v-model="form.shortName" placeholder="请输入组织简称" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织别名" prop="alias">
              <el-input v-model="form.alias" placeholder="请输入组织别名" maxlength="128" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织分类" prop="orgCategory">
              <el-input v-model="form.orgCategory" placeholder="旧 CodeInfo 分类值" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="展示层级" prop="displayLevel">
              <el-input v-model="form.displayLevel" placeholder="请输入展示层级" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织图展示">
              <el-switch v-model="form.showInOrg" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="核算组织">
              <el-switch v-model="form.isAccountingOrg" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织负责人">
              <el-input v-model="form.ownerUserId" placeholder="负责人用户ID（可空）" maxlength="32" clearable />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="负责人员工">
              <el-select
                v-model="form.managerEmployeeId"
                placeholder="输入姓名搜索员工"
                filterable
                remote
                reserve-keyword
                clearable
                :remote-method="remoteSearchEmployee"
                :loading="employeeLoading"
                style="width: 100%"
                @visible-change="handleEmployeeVisible"
              >
                <el-option
                  v-for="emp in employeeOptions"
                  :key="emp.id"
                  :label="`${emp.employeeName}（${emp.employeeNo}）`"
                  :value="emp.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="同级排序">
              <el-input-number v-model="form.sortOrder" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveStart">
              <el-date-picker
                v-model="form.effectiveStart"
                type="date"
                placeholder="生效日期（含）"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期">
              <el-date-picker
                v-model="form.effectiveEnd"
                type="date"
                placeholder="留空表示长期有效"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
          <el-button @click="dialogVisible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- ==================== 移动对话框 ==================== -->
    <el-dialog v-model="moveVisible" title="移动组织" width="460px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="组织">
          <el-input :model-value="selected?.orgName" disabled />
        </el-form-item>
        <el-form-item label="目标上级">
          <el-tree-select
            v-model="moveTargetId"
            :data="moveTreeData"
            :props="{ value: 'id', label: 'orgName', children: 'children' }"
            value-key="id"
            check-strictly
            placeholder="选择目标上级组织（不含自身子树）"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button type="primary" :loading="moving" @click="submitMove">确 定</el-button>
          <el-button @click="moveVisible = false">取 消</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-panel {
  border: 1px solid var(--erp-border-light);
  min-height: 560px;
}
.hrm-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.hrm-panel-title {
  font-weight: 600;
  color: var(--erp-text-1);
}
.hrm-panel-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.hrm-version {
  font-size: 12px;
  color: var(--erp-text-3, #909399);
}
.hrm-tree-filter {
  margin-bottom: 10px;
}
.hrm-tree-wrap {
  min-height: 460px;
  max-height: 620px;
  overflow: auto;
}
.hrm-tree-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.hrm-tree-label.is-disabled {
  color: var(--erp-text-3, #909399);
}
</style>
