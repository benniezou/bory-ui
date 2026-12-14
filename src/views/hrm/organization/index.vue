<script setup lang="ts" name="HrmOrganization">
/**
 * HRM 组织架构
 *
 * - 左侧组织树（treeOrg）+ 右侧节点详情；公司根组织仅允许在空树时创建（POST /root）
 * - 所有结构写操作（新增/修改/移动/启停）回传 structureVersion 乐观锁；版本冲突（后端 500
 *   文案含「版本冲突」）提示并自动刷新树 + 版本
 * - 移动目标父节点选择器排除自身子树；orgCode 由服务端生成，只读展示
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
  { value: 'DEPT', label: '部门' },
  { value: 'TEAM', label: '班组' },
  { value: 'WORKSHOP', label: '车间' }
]

const treeProps = { label: 'orgName', children: 'children' }

const orgTree = ref<HrmOrg[]>([])
const loading = ref(false)
const treeVisible = ref(true)
const filterText = ref('')
const structureVersion = ref(0)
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

function loadVersion() {
  return getOrgVersion().then((res) => {
    structureVersion.value = Number(res.data ?? 0)
  })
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

/** 版本冲突统一处理：提示并刷新树 + 版本 */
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
  orgType: 'DEPT',
  managerEmployeeId: null as string | null,
  sortOrder: 0,
  effectiveStart: today(),
  effectiveEnd: null as string | null,
  remark: ''
})

const rules: FormRules = {
  orgName: [
    { required: true, message: '组织名称不能为空', trigger: 'blur' },
    { max: 64, message: '组织名称长度不能超过64个字符', trigger: 'blur' }
  ],
  orgType: [{ required: true, message: '组织类型不能为空', trigger: 'change' }],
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
  form.orgType = 'DEPT'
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
  orgFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    const payload: HrmOrgSaveDTO = {
      id: form.id,
      parentId: form.parentId,
      orgName: form.orgName.trim(),
      orgType: form.orgType,
      managerEmployeeId: form.managerEmployeeId || null,
      sortOrder: form.sortOrder,
      effectiveStart: form.effectiveStart,
      effectiveEnd: form.effectiveEnd || null,
      remark: form.remark || null,
      structureVersion: structureVersion.value
    }
    submitting.value = true
    const action = dialogMode.value === 'create' ? addOrg(payload) : updateOrg(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '组织已创建' : '组织已更新')
        dialogVisible.value = false
        return refreshAll()
      })
      .catch(handleVersionConflict)
      .finally(() => {
        submitting.value = false
      })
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

function submitMove() {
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
  moving.value = true
  moveOrg({ orgId: org.id, newParentId: moveTargetId.value, structureVersion: structureVersion.value })
    .then(() => {
      proxy.$modal.msgSuccess('组织已移动')
      moveVisible.value = false
      return refreshAll()
    })
    .catch(handleVersionConflict)
    .finally(() => {
      moving.value = false
    })
}

/* ==================== 启停 / 删除 ==================== */

const statusChanging = ref(false)
const deleting = ref(false)

function handleToggleStatus() {
  const org = selected.value
  if (!org) return
  const target = org.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  const actionText = target === 'ACTIVE' ? '启用' : '停用'
  ElMessageBox.confirm(`确认${actionText}组织「${org.orgName}」？`, `${actionText}组织`, {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => {
      statusChanging.value = true
      return changeOrgStatus({ orgId: org.id, status: target, structureVersion: structureVersion.value })
    })
    .then(() => {
      proxy.$modal.msgSuccess(`组织已${actionText}`)
      return refreshAll()
    })
    .catch(handleVersionConflict)
    .finally(() => {
      statusChanging.value = false
    })
}

function handleDelete() {
  const org = selected.value
  if (!org) return
  ElMessageBox.confirm(`确认删除组织「${org.orgName}」？删除后不可恢复。`, '删除组织', {
    type: 'warning',
    confirmButtonText: '确定',
    cancelButtonText: '取消'
  })
    .then(() => {
      deleting.value = true
      return delOrg(org.id)
    })
    .then(() => {
      proxy.$modal.msgSuccess('组织已删除')
      selected.value = null
      return refreshAll()
    })
    .catch(handleVersionConflict)
    .finally(() => {
      deleting.value = false
    })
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
                <span class="hrm-version">结构版本 v{{ structureVersion }}</span>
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
              <el-descriptions-item label="上级组织">{{ parentOrgLabel }}</el-descriptions-item>
              <el-descriptions-item label="负责人">{{ managerLabel }}</el-descriptions-item>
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
            <el-form-item label="组织编码">
              <el-input :model-value="form.orgCode" placeholder="保存后由系统生成" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织名称" prop="orgName">
              <el-input v-model="form.orgName" placeholder="请输入组织名称" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="组织类型" prop="orgType">
              <el-select v-model="form.orgType" placeholder="请选择组织类型" style="width: 100%">
                <el-option v-for="t in ORG_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="负责人">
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
