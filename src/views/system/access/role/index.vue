<template>
  <div class="app-container role-hub">
    <el-tabs v-model="activeRoleTab" class="role-hub__tabs">
      <el-tab-pane label="系统角色" name="system">
    <!-- ==================== 查询条件 ==================== -->
    <div class="erp-panel" v-show="showSearch">
      <SearchPanel :columns="4" :loading="loading" @search="handleQuery" @reset="resetQuery">
        <div class="erp-field">
          <label>角色名称</label>
          <el-input v-model="queryParams.roleName" placeholder="请输入角色名称" clearable />
        </div>

        <div class="erp-field">
          <label>权限字符</label>
          <el-input v-model="queryParams.roleKey" placeholder="请输入权限字符" clearable />
        </div>

        <div class="erp-field">
          <label>状态</label>
          <el-select v-model="queryParams.status" placeholder="角色状态" clearable>
            <el-option v-for="dict in sys_normal_disable" :key="dict.value" :label="dict.label" :value="dict.value" />
          </el-select>
        </div>

        <div class="erp-field erp-field--span-2">
          <label>创建时间</label>
          <el-date-picker
            v-model="dateRange"
            value-format="YYYY-MM-DD"
            type="daterange"
            range-separator="-"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
          />
        </div>
      </SearchPanel>
    </div>

    <!-- ==================== 操作工具条 + 表格 ==================== -->
    <div class="erp-panel erp-panel--table">
      <div class="erp-toolbar">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['system:role:add']">新增</el-button>
        <el-button icon="Edit" :disabled="single" @click="handleUpdate()" v-hasPermi="['system:role:edit']">修改</el-button>
        <el-button type="danger" plain icon="Delete" :disabled="multiple" @click="handleDelete()" v-hasPermi="['system:role:remove']">删除</el-button>
        <el-button type="warning" plain icon="Download" @click="handleExport" v-hasPermi="['system:role:export']">导出</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ total }}</b> 条</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" :columns="columns" :storage-key="'system-role-columns'" />
        </div>
      </div>

      <DataTable
        :columns="tableColumns"
        :data="roleList"
        :loading="loading"
        :operation-width="220"
        selectable
        @selection-change="handleSelectionChange"
      >
        <!-- 状态：启停开关 -->
        <template #col-status="{ row }">
          <el-switch v-model="row.status" active-value="0" inactive-value="1" @change="handleStatusChange(row)" />
        </template>

        <template #operation="{ row }">
          <template v-if="row.roleId !== 1">
            <el-button link type="primary" @click="handleUpdate(row)" v-hasPermi="['system:role:edit']">修改</el-button>
            <el-button link type="danger" @click="handleDelete(row)" v-hasPermi="['system:role:remove']">删除</el-button>
            <el-button link type="primary" @click="handleDataScope(row)" v-hasPermi="['system:role:edit']">数据权限</el-button>
            <el-button link type="primary" @click="handleAuthUser(row)" v-hasPermi="['system:role:edit']">分配用户</el-button>
          </template>
        </template>
      </DataTable>

      <div class="erp-table-foot" v-show="total > 0">
        <pagination
          :total="total"
          v-model:page="queryParams.pageNum"
          v-model:limit="queryParams.pageSize"
          @pagination="getList"
        />
      </div>
    </div>

    <!-- 添加或修改角色配置对话框 -->
    <el-dialog :title="title" v-model="open" width="500px" append-to-body>
       <el-form ref="roleRef" :model="form" :rules="rules" label-width="100px">
          <el-form-item label="角色名称" prop="roleName">
             <el-input v-model="form.roleName" placeholder="请输入角色名称" />
          </el-form-item>
          <el-form-item prop="roleKey">
             <template #label>
                <span>
                   <el-tooltip content="控制器中定义的权限字符，如：@PreAuthorize(`@ss.hasRole('admin')`)" placement="top">
                      <el-icon><question-filled /></el-icon>
                   </el-tooltip>
                   权限字符
                </span>
             </template>
             <el-input v-model="form.roleKey" placeholder="请输入权限字符" />
          </el-form-item>
          <el-form-item label="角色顺序" prop="roleSort">
             <el-input-number v-model="form.roleSort" controls-position="right" :min="0" />
          </el-form-item>
          <el-form-item label="状态">
             <el-radio-group v-model="form.status">
                <el-radio
                   v-for="dict in sys_normal_disable"
                   :key="dict.value"
                   :value="dict.value"
                >{{ dict.label }}</el-radio>
             </el-radio-group>
          </el-form-item>
          <el-form-item label="菜单权限">
             <el-checkbox v-model="menuExpand" @change="handleCheckedTreeExpand($event, 'menu')">展开/折叠</el-checkbox>
             <el-checkbox v-model="menuNodeAll" @change="handleCheckedTreeNodeAll($event, 'menu')">全选/全不选</el-checkbox>
             <el-checkbox v-model="form.menuCheckStrictly" @change="handleCheckedTreeConnect($event, 'menu')">父子联动</el-checkbox>
             <el-tree
                class="tree-border"
                :data="menuOptions"
                show-checkbox
                ref="menuRef"
                node-key="id"
                :check-strictly="!form.menuCheckStrictly"
                empty-text="加载中，请稍候"
                :props="{ label: 'label', children: 'children' }"
             ></el-tree>
          </el-form-item>
          <el-form-item label="备注">
             <el-input v-model="form.remark" type="textarea" placeholder="请输入内容"></el-input>
          </el-form-item>
       </el-form>
       <template #footer>
          <div class="dialog-footer">
             <el-button type="primary" @click="submitForm">确 定</el-button>
             <el-button @click="cancel">取 消</el-button>
          </div>
       </template>
    </el-dialog>

    <!-- 分配角色数据权限对话框 -->
    <el-dialog :title="title" v-model="openDataScope" width="500px" append-to-body>
       <el-form :model="form" label-width="80px">
          <el-form-item label="角色名称">
             <el-input v-model="form.roleName" :disabled="true" />
          </el-form-item>
          <el-form-item label="权限字符">
             <el-input v-model="form.roleKey" :disabled="true" />
          </el-form-item>
          <el-form-item label="权限范围">
             <el-select v-model="form.dataScope" @change="dataScopeSelectChange">
                <el-option
                   v-for="item in dataScopeOptions"
                   :key="item.value"
                   :label="item.label"
                   :value="item.value"
                ></el-option>
             </el-select>
          </el-form-item>
          <el-form-item label="数据权限" v-show="form.dataScope == 2">
             <el-checkbox v-model="deptExpand" @change="handleCheckedTreeExpand($event, 'dept')">展开/折叠</el-checkbox>
             <el-checkbox v-model="deptNodeAll" @change="handleCheckedTreeNodeAll($event, 'dept')">全选/全不选</el-checkbox>
             <el-checkbox v-model="form.deptCheckStrictly" @change="handleCheckedTreeConnect($event, 'dept')">父子联动</el-checkbox>
             <el-tree
                class="tree-border"
                :data="deptOptions"
                show-checkbox
                default-expand-all
                ref="deptRef"
                node-key="id"
                :check-strictly="!form.deptCheckStrictly"
                empty-text="加载中，请稍候"
                :props="{ label: 'label', children: 'children' }"
             ></el-tree>
          </el-form-item>
       </el-form>
       <template #footer>
          <div class="dialog-footer">
             <el-button type="primary" @click="submitDataScope">确 定</el-button>
             <el-button @click="cancelDataScope">取 消</el-button>
          </div>
       </template>
    </el-dialog>
      </el-tab-pane>

      <el-tab-pane label="行政角色" name="admin" lazy>
        <GadRoleManagementPanel />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts" name="Role">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import GadRoleManagementPanel from '@/views/gad/base/role/RoleManagementPanel.vue'
import { addRole, changeRoleStatus, dataScope, delRole, getRole, listRole, updateRole, deptTreeSelect } from "@/api/system/access/role"
import { roleMenuTreeselect, treeselect as menuTreeselect } from "@/api/system/access/menu"
import { parseTime } from '@/utils/ruoyi'
import type { Role, RoleQueryParams } from '@/types/api/system/access/role'
import type { TreeSelect, TableShowColumns } from '@/types/api/common'
import type { RoleDeptTreeResult } from '@/types/api/system/access/role'
import type { RoleMenuTreeselectResult } from '@/types/api/system/access/menu'
import type { ErpColumn } from '@/components/DataTable/types'

const router = useRouter()
const route = useRoute()
const { proxy } = getCurrentInstance()
const { sys_normal_disable } = useDict("sys_normal_disable")

/** 统一角色管理：系统角色（sys_role）与行政角色（gad_role）双页签 */
const GAD_ROLE_TAB_ALIASES = ['admin', 'gad', 'gad-role']
const activeRoleTab = ref<'system' | 'admin'>(
  GAD_ROLE_TAB_ALIASES.includes(String(route.query.tab ?? '')) ? 'admin' : 'system'
)

watch(
  () => route.query.tab,
  (tab: unknown) => {
    if (GAD_ROLE_TAB_ALIASES.includes(String(tab ?? ''))) {
      activeRoleTab.value = 'admin'
    }
  }
)

const roleList = ref<Role[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const title = ref<string>("")
const dateRange = ref<string[]>([])
const menuOptions = ref<TreeSelect[]>([])
const menuExpand = ref<boolean>(false)
const menuNodeAll = ref<boolean>(false)
const deptExpand = ref<boolean>(true)
const deptNodeAll = ref<boolean>(false)
const deptOptions = ref<TreeSelect[]>([])
const openDataScope = ref<boolean>(false)
const menuRef = ref<any | null>(null)
const deptRef = ref<any | null>(null)
// 列显隐信息（交给 right-toolbar 维护）
const columns = ref<Record<string, TableShowColumns>>({
  roleId: { label: '角色编号', visible: true },
  roleName: { label: '角色名称', visible: true },
  roleKey: { label: '权限字符', visible: true },
  roleSort: { label: '显示顺序', visible: true },
  status: { label: '状态', visible: true },
  gmtCreate: { label: '创建时间', visible: true }
})

/** 数据范围选项*/
const dataScopeOptions = ref([
  { value: "1", label: "全部数据权限" },
  { value: "2", label: "自定数据权限" },
  { value: "3", label: "本部门数据权限" },
  { value: "4", label: "本部门及以下数据权限" },
  { value: "5", label: "仅本人数据权限" }
])

const data = reactive({
  form: {} as Role,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    roleName: undefined,
    roleKey: undefined,
    status: undefined
  } as RoleQueryParams,
  rules: {
    roleName: [{ required: true, message: "角色名称不能为空", trigger: "blur" }],
    roleKey: [{ required: true, message: "权限字符不能为空", trigger: "blur" }],
    roleSort: [{ required: true, message: "角色顺序不能为空", trigger: "blur" }]
  },
})

const { queryParams, form, rules } = toRefs(data)

/** 表格列：跟随 right-toolbar 的显隐配置动态生成 */
const tableColumns = computed<ErpColumn<Role>[]>(() => {
  const visible = columns.value
  const list: ErpColumn<Role>[] = []
  if (visible.roleId.visible) {
    list.push({ prop: 'roleId', label: '角色编号', width: 100, align: 'center' })
  }
  if (visible.roleName.visible) {
    list.push({ prop: 'roleName', label: '角色名称', minWidth: 150 })
  }
  if (visible.roleKey.visible) {
    list.push({ prop: 'roleKey', label: '权限字符', minWidth: 160, type: 'code' })
  }
  if (visible.roleSort.visible) {
    list.push({ prop: 'roleSort', label: '显示顺序', width: 100, align: 'center' })
  }
  if (visible.status.visible) {
    list.push({ prop: 'status', label: '状态', width: 90, align: 'center' })
  }
  if (visible.gmtCreate.visible) {
    list.push({
      prop: 'gmtCreate',
      label: '创建时间',
      width: 170,
      align: 'center',
      formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
    })
  }
  return list
})

/** 查询角色列表 */
function getList() {
  loading.value = true
  listRole(proxy.addDateRange(queryParams.value, dateRange.value)).then(response => {
    roleList.value = response.rows
    total.value = response.total
  }).finally(() => {
    loading.value = false
  })
}

/** 搜索按钮操作 */
function handleQuery() {
  queryParams.value.pageNum = 1
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  dateRange.value = []
  Object.assign(queryParams.value, {
    pageNum: 1,
    roleName: undefined,
    roleKey: undefined,
    status: undefined
  })
  getList()
}

/** 删除按钮操作 */
function handleDelete(row?: Role) {
  const roleIds = row?.roleId || ids.value
  proxy.$modal.confirm('是否确认删除角色编号为"' + roleIds + '"的数据项?').then(function () {
    return delRole(roleIds)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy.download("system/role/export", {
    ...queryParams.value,
  }, `role_${new Date().getTime()}.xlsx`)
}

/** 多选框选中数据 */
function handleSelectionChange(selection: Role[]) {
  ids.value = selection.map(item => item.roleId!)
  single.value = selection.length != 1
  multiple.value = !selection.length
}

/** 角色状态修改 */
function handleStatusChange(row: Role) {
  const text = row.status === "0" ? "启用" : "停用"
  proxy.$modal.confirm('确认要"' + text + '""' + row.roleName + '"角色吗?').then(function () {
    return changeRoleStatus(row.roleId!, row.status!)
  }).then(() => {
    proxy.$modal.msgSuccess(text + "成功")
  }).catch(function () {
    row.status = row.status === "0" ? "1" : "0"
  })
}

/** 分配用户 */
function handleAuthUser(row: Role) {
  router.push("/system/role-auth/user/" + row.roleId)
}

/** 查询菜单树结构 */
function getMenuTreeselect() {
  menuTreeselect().then(response => {
    menuOptions.value = response.data
  })
}

/** 所有部门节点数据 */
function getDeptAllCheckedKeys(): number[] {
  // 目前被选中的部门节点
  let checkedKeys = deptRef.value.getCheckedKeys()
  // 半选中的部门节点
  let halfCheckedKeys = deptRef.value.getHalfCheckedKeys()
  checkedKeys.unshift.apply(checkedKeys, halfCheckedKeys)
  return checkedKeys
}

/** 重置新增的表单以及其他数据  */
function reset() {
  if (menuRef.value != undefined) {
    menuRef.value.setCheckedKeys([])
  }
  menuExpand.value = false
  menuNodeAll.value = false
  deptExpand.value = true
  deptNodeAll.value = false
  form.value = {
    roleId: undefined,
    roleName: undefined,
    roleKey: undefined,
    roleSort: 0,
    status: "0",
    menuIds: [],
    deptIds: [],
    menuCheckStrictly: true,
    deptCheckStrictly: true,
    remark: undefined
  }
  proxy.resetForm("roleRef")
}

/** 添加角色 */
function handleAdd() {
  reset()
  getMenuTreeselect()
  open.value = true
  title.value = "添加角色"
}

/** 修改角色 */
function handleUpdate(row?: Role) {
  reset()
  const roleId = row?.roleId || ids.value[0]
  const roleMenu = getRoleMenuTreeselect(roleId)
  getRole(roleId).then(response => {
    form.value = response.data!
    form.value.roleSort = Number(form.value.roleSort)
    open.value = true
    nextTick(() => {
      roleMenu.then((res: RoleMenuTreeselectResult) => {
        const checkedKeys = res.checkedKeys
        checkedKeys.forEach((v) => {
          nextTick(() => {
            menuRef.value?.setChecked(v, true, false)
          })
        })
      })
    })
  })
  title.value = "修改角色"
}

/** 根据角色ID查询菜单树结构 */
function getRoleMenuTreeselect(roleId: number): Promise<RoleMenuTreeselectResult> {
  return roleMenuTreeselect(roleId).then(response => {
    menuOptions.value = response.menus
    return response
  })
}

/** 根据角色ID查询部门树结构 */
function getDeptTree(roleId: number) { Promise<RoleDeptTreeResult>
  return deptTreeSelect(roleId).then(response => {
    deptOptions.value = response.depts
    return response
  })
}

/** 树权限（展开/折叠）*/
function handleCheckedTreeExpand(value: boolean, type: string) {
  if (type == "menu") {
    let treeList = menuOptions.value
    for (let i = 0; i < treeList.length; i++) {
      menuRef.value.store.nodesMap[treeList[i].id].expanded = value
    }
  } else if (type == "dept") {
    let treeList = deptOptions.value
    for (let i = 0; i < treeList.length; i++) {
      deptRef.value.store.nodesMap[treeList[i].id].expanded = value
    }
  }
}

/** 树权限（全选/全不选） */
function handleCheckedTreeNodeAll(value: boolean, type: string) {
  if (type == "menu") {
    menuRef.value.setCheckedNodes(value ? menuOptions.value : [])
  } else if (type == "dept") {
    deptRef.value.setCheckedNodes(value ? deptOptions.value : [])
  }
}

/** 树权限（父子联动） */
function handleCheckedTreeConnect(value: boolean, type: string) {
  if (type == "menu") {
    form.value.menuCheckStrictly = value ? true : false
  } else if (type == "dept") {
    form.value.deptCheckStrictly = value ? true : false
  }
}

/** 所有菜单节点数据 */
function getMenuAllCheckedKeys(): number[] {
  // 目前被选中的菜单节点
  let checkedKeys = menuRef.value.getCheckedKeys()
  // 半选中的菜单节点
  let halfCheckedKeys = menuRef.value.getHalfCheckedKeys()
  checkedKeys.unshift.apply(checkedKeys, halfCheckedKeys)
  return checkedKeys
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["roleRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.roleId != undefined) {
        form.value.menuIds = getMenuAllCheckedKeys()
        updateRole(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        form.value.menuIds = getMenuAllCheckedKeys()
        addRole(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 取消按钮 */
function cancel() {
  open.value = false
  reset()
}

/** 选择角色权限范围触发 */
function dataScopeSelectChange(value: string) {
  if (value !== "2") {
    deptRef.value.setCheckedKeys([])
  }
}

/** 分配数据权限操作 */
function handleDataScope(row: Role) {
  reset()
  const deptTreeSelect = getDeptTree(row.roleId!)
  getRole(row.roleId!).then(response => {
    form.value = response.data!
    openDataScope.value = true
    nextTick(() => {
      deptTreeSelect.then(res => {
        nextTick(() => {
          if (deptRef.value) {
            deptRef.value.setCheckedKeys(res.checkedKeys)
          }
        })
      })
    })
  })
  title.value = "分配数据权限"
}

/** 提交按钮（数据权限） */
function submitDataScope() {
  if (form.value.roleId != undefined) {
    form.value.deptIds = getDeptAllCheckedKeys()
    dataScope(form.value).then(() => {
      proxy.$modal.msgSuccess("修改成功")
      openDataScope.value = false
      getList()
    })
  }
}

/** 取消按钮（数据权限）*/
function cancelDataScope() {
  openDataScope.value = false
  reset()
}

getList()
</script>

<style scoped>
.role-hub__tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}
</style>
