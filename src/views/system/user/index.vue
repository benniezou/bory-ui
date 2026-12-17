<template>
  <div class="app-container tree-sidebar-manage-wrap">
    <tree-panel
      title="组织机构"
      :tree-data="deptOptions"
      search-placeholder="请输入部门名称"
      storage-key="dept-sidebar-width"
      :defaultExpandAll="true"
      @node-click="handleNodeClick"
      @refresh="getDeptTree"
      ref="deptTreeRef"
    />
    <div class="tree-sidebar-content">
      <div class="content-inner">
        <!-- ==================== 查询条件 ==================== -->
        <div class="erp-panel" v-show="showSearch">
          <SearchPanel
            :columns="4"
            :loading="loading"
            @search="handleQuery"
            @reset="resetQuery"
          >
            <div class="erp-field">
              <label>账号</label>
              <el-input v-model="queryParams.userName" placeholder="请输入账号" clearable />
            </div>

            <div class="erp-field">
              <label>用户工号</label>
              <el-input v-model="queryParams.jobCode" placeholder="请输入用户工号" clearable />
            </div>

            <div class="erp-field">
              <label>手机号码</label>
              <el-input v-model="queryParams.phoneNumber" placeholder="请输入手机号码" clearable />
            </div>

            <div class="erp-field">
              <label>状态</label>
              <el-select v-model="queryParams.status" placeholder="用户状态" clearable>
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
            <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['system:user:add']">新增</el-button>
            <el-button icon="Edit" :disabled="single" @click="handleUpdate()" v-hasPermi="['system:user:edit']">修改</el-button>
            <el-button type="danger" plain icon="Delete" :disabled="multiple" @click="handleDelete()" v-hasPermi="['system:user:remove']">删除</el-button>
            <el-button icon="Upload" @click="handleImport" v-hasPermi="['system:user:import']">导入</el-button>
            <el-button type="warning" plain icon="Download" @click="handleExport" v-hasPermi="['system:user:export']">导出</el-button>

            <div class="right">
              <span class="hint">共 <b>{{ total }}</b> 条</span>
              <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" :columns="columns" :storage-key="'system-user-columns'" />
            </div>
          </div>

          <DataTable
            :columns="tableColumns"
            :data="userList"
            :loading="loading"
            :operation-width="210"
            selectable
            @selection-change="handleSelectionChange"
          >
            <!-- 账号：点击打开详情抽屉 -->
            <template #col-userName="{ row }">
              <el-link type="primary" :underline="false" @click="handleViewData(row)">{{ row.userName }}</el-link>
            </template>

            <!-- 状态：启停开关 -->
            <template #col-status="{ row }">
              <el-switch
                v-model="row.status"
                active-value="0"
                inactive-value="1"
                @change="handleStatusChange(row)"
              />
            </template>

            <template #operation="{ row }">
              <template v-if="row.userId !== 1">
                <el-button link type="primary" @click="handleUpdate(row)" v-hasPermi="['system:user:edit']">修改</el-button>
                <el-button link type="danger" @click="handleDelete(row)" v-hasPermi="['system:user:remove']">删除</el-button>
                <el-button link type="primary" @click="handleResetPwd(row)" v-hasPermi="['system:user:resetPwd']">重置密码</el-button>
                <el-button link type="primary" @click="handleAuthRole(row)" v-hasPermi="['system:user:edit']">分配角色</el-button>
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
      </div>
    </div>

    <!-- 添加或修改用户配置对话框 -->
    <el-dialog :title="title" v-model="open" width="680px" append-to-body>
      <el-form :model="form" :rules="rules" ref="userRef" label-width="80px" class="user-form-grid">
        <el-form-item label="用户工号" prop="jobCode">
          <el-input v-model="form.jobCode" placeholder="请输入用户工号" maxlength="30" />
        </el-form-item>
        <el-form-item label="中文名" prop="cnName">
          <el-input v-model="form.cnName" placeholder="请输入中文名" maxlength="30" />
        </el-form-item>
        <el-form-item label="归属部门" prop="deptId">
          <el-tree-select v-model="form.deptId" :data="enabledDeptOptions" :props="{ value: 'id', label: 'label', children: 'children' }" value-key="id" placeholder="请选择归属部门" clearable check-strictly default-expand-all />
        </el-form-item>
        <el-form-item label="手机号码" prop="phoneNumber">
          <el-input v-model="form.phoneNumber" placeholder="请输入手机号码" maxlength="11" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="form.email" placeholder="请输入邮箱" maxlength="50" />
        </el-form-item>
        <el-form-item v-if="form.userId == undefined" label="账号" prop="userName">
          <el-input v-model="form.userName" placeholder="请输入账号" maxlength="30" />
        </el-form-item>
        <el-form-item v-if="form.userId == undefined" label="用户密码" prop="password" :rules="pwdValidator">
          <el-input v-model="form.password" placeholder="请输入用户密码" type="password" maxlength="20" show-password />
        </el-form-item>
        <el-form-item label="用户性别">
          <el-select v-model="form.sex" placeholder="请选择">
            <el-option v-for="dict in sys_user_sex" :key="dict.value" :label="dict.label" :value="dict.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio v-for="dict in sys_normal_disable" :key="dict.value" :value="dict.value">{{ dict.label }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="岗位">
          <el-select v-model="form.postIds" multiple placeholder="请选择">
            <el-option v-for="item in postOptions" :key="item.postId" :label="item.postName" :value="item.postId" :disabled="item.status == 1"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="角色" class="form-item-full">
          <el-select v-model="form.roleIds" multiple placeholder="请选择">
            <el-option v-for="item in roleOptions" :key="item.roleId" :label="item.roleName" :value="item.roleId" :disabled="item.status == 1"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="备注" class="form-item-full">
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

    <!-- 用户详情抽屉 -->
    <user-view-drawer ref="userViewRef" />
    <!-- 用户导入对话框 -->
    <excel-import-dialog ref="importUserRef" title="用户导入" action="/system/user/importData" template-action="/system/user/importTemplate" template-file-name="user_template" update-support-label="是否更新已经存在的用户数据" @success="getList" />
  </div>
</template>

<script setup lang="ts" name="User">
import TreePanel from "@/components/TreePanel/index.vue"
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import ExcelImportDialog from "@/components/ExcelImportDialog/index.vue"
import UserViewDrawer from "./view.vue"
import { usePasswordRule } from "@/utils/passwordRule"
import { changeUserStatus, listUser, resetUserPwd, delUser, getUser, updateUser, addUser, deptTreeSelect } from "@/api/system/user"
import { parseTime } from '@/utils/ruoyi'
import type { SysUser, UserQueryParams } from '@/types/api/system/user'
import type { SysRole } from '@/types/api/system/role'
import type { SysPost } from '@/types/api/system/post'
import type { ErpColumn } from '@/components/DataTable/types'
import type { TreeSelect, TableShowColumns, AjaxResult } from '@/types/api/common'

const router = useRouter()
const { proxy } = getCurrentInstance()
const { pwdValidator, pwdPromptValidator } = usePasswordRule()
const { sys_normal_disable, sys_user_sex } = useDict("sys_normal_disable", "sys_user_sex")

const userList = ref<SysUser[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const title = ref<string>("")
const dateRange = ref<string[]>([])
const deptOptions = ref<TreeSelect[] | undefined>(undefined)
const enabledDeptOptions = ref<TreeSelect[] | undefined>(undefined)
const initPassword = ref<string | undefined>(undefined)
const postOptions = ref<SysPost[]>([])
const roleOptions = ref<SysRole[]>([])
// 列显隐信息（交给 right-toolbar 维护）
const columns = ref<Record<string, TableShowColumns>>({
  userId: { label: '用户编号', visible: true },
  userName: { label: '账号', visible: true },
  jobCode: { label: '用户工号', visible: true },
  cnName: { label: '中文名', visible: true },
  deptName: { label: '部门', visible: true },
  phoneNumber: { label: '手机号码', visible: true },
  status: { label: '状态', visible: true },
  gmtCreate: { label: '创建时间', visible: true }
})

const data = reactive({
  form: {} as SysUser,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    userName: undefined,
    jobCode: undefined,
    phoneNumber: undefined,
    status: undefined,
    deptId: undefined
  } as UserQueryParams,
  rules: {
    userName: [{ required: true, message: "账号不能为空", trigger: "blur" }, { min: 2, max: 20, message: "账号长度必须介于 2 和 20 之间", trigger: "blur" }],
    cnName: [{ required: true, message: "中文名不能为空", trigger: "blur" }],
    email: [{ type: "email", message: "请输入正确的邮箱地址", trigger: ["blur", "change"] }],
    phoneNumber: [{ pattern: /^1[3|4|5|6|7|8|9][0-9]\d{8}$/, message: "请输入正确的手机号码", trigger: "blur" }]
  }
})

const { queryParams, form, rules } = toRefs(data)

/** 表格列：跟随 right-toolbar 的显隐配置动态生成 */
const tableColumns = computed<ErpColumn<SysUser>[]>(() => {
  const visible = columns.value
  const list: ErpColumn<SysUser>[] = []
  if (visible.userId.visible) {
    list.push({ prop: 'userId', label: '用户编号', width: 90, align: 'center' })
  }
  if (visible.userName.visible) {
    list.push({ prop: 'userName', label: '账号', minWidth: 120 })
  }
  if (visible.jobCode.visible) {
    list.push({ prop: 'jobCode', label: '用户工号', width: 120, align: 'center' })
  }
  if (visible.cnName.visible) {
    list.push({ prop: 'cnName', label: '中文名', minWidth: 120 })
  }
  if (visible.deptName.visible) {
    list.push({
      prop: 'deptName',
      label: '部门',
      minWidth: 130,
      value: (row: SysUser) => row.dept?.deptName
    })
  }
  if (visible.phoneNumber.visible) {
    list.push({ prop: 'phoneNumber', label: '手机号码', width: 130, align: 'center' })
  }
  if (visible.status.visible) {
    list.push({ prop: 'status', label: '状态', width: 80, align: 'center' })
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

/** 查询用户列表 */
function getList() {
  loading.value = true
  listUser(proxy.addDateRange(queryParams.value, dateRange.value)).then(res => {
    userList.value = res.rows
    total.value = res.total
  }).finally(() => {
    loading.value = false
  })
}

/** 查询部门下拉树结构 */
function getDeptTree() {
  deptTreeSelect().then(response => {
    deptOptions.value = response.data
    enabledDeptOptions.value = filterDisabledDept(normalizeDeptNodeIds(JSON.parse(JSON.stringify(response.data))))
  })
}

/**
 * 部门树节点 id 统一成字符串：用户出参里 deptId 是字符串（后端 Long 转 String 防精度丢失），
 * 而 deptTree 的节点 id 还是数字，el-tree-select 匹配不到节点时会直接显示原始值，
 * 表现为修改用户时「归属部门」显示成 100 而不是部门名称。
 */
function normalizeDeptNodeIds(deptList: TreeSelect[]): TreeSelect[] {
  return deptList.map(dept => ({
    ...dept,
    id: dept.id == undefined ? dept.id : String(dept.id),
    children: dept.children ? normalizeDeptNodeIds(dept.children) : dept.children
  }))
}

/** 过滤禁用的部门 */
function filterDisabledDept(deptList: TreeSelect[]) {
  return deptList.filter(dept => {
    if (dept.disabled) {
      return false
    }
    if (dept.children && dept.children.length) {
      dept.children = filterDisabledDept(dept.children)
    }
    return true
  })
}

/** 节点单击事件 */
function handleNodeClick(data: any) {
  queryParams.value.deptId = data.id
  handleQuery()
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
    userName: undefined,
    jobCode: undefined,
    phoneNumber: undefined,
    status: undefined,
    deptId: undefined
  })
  // 树节点选中态一并清空
  proxy.$refs.deptTreeRef.setCurrentKey(null)
  getList()
}

/** 删除按钮操作 */
function handleDelete(row?: SysUser) {
  const userIds = row?.userId || ids.value
  proxy.$modal.confirm('是否确认删除用户编号为"' + userIds + '"的数据项？').then(function () {
    return delUser(userIds)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy.download("system/user/export", {
    ...queryParams.value,
  }, `user_${new Date().getTime()}.xlsx`)
}

/** 用户状态修改  */
function handleStatusChange(row: SysUser) {
  const text = row.status === "0" ? "启用" : "停用"
  proxy.$modal.confirm('确认要"' + text + '""' + row.userName + '"用户吗?').then(function () {
    return changeUserStatus(row.userId!, row.status!)
  }).then(() => {
    proxy.$modal.msgSuccess(text + "成功")
  }).catch(function () {
    row.status = row.status === "0" ? "1" : "0"
  })
}

/** 跳转角色分配 */
function handleAuthRole(row: SysUser) {
  const userId = row.userId
  router.push("/system/user-auth/role/" + userId)
}

/** 重置密码按钮操作 */
function handleResetPwd(row: SysUser) {
  proxy.$prompt(`请输入「${row.userName}」的新密码`, "重置密码", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    closeOnClickModal: false,
    inputValidator: pwdPromptValidator
  }).then(({ value }: { value: string }) => {
    resetUserPwd(row.userId!, value).then(() => {
      proxy.$modal.msgSuccess("修改成功，新密码是：" + value)
    })
  }).catch(() => {})
}

/** 选择条数  */
function handleSelectionChange(selection: SysUser[]) {
  ids.value = selection.map(item => item.userId!)
  single.value = selection.length != 1
  multiple.value = !selection.length
}

/** 详情按钮操作 */
function handleViewData(row: SysUser) {
  proxy.$refs["userViewRef"].open(row.userId)
}

/** 导入按钮操作 */
function handleImport() {
  proxy.$refs["importUserRef"].open()
}

/** 重置操作表单 */
function reset() {
  form.value = {
    userId: undefined,
    deptId: undefined,
    userName: undefined,
    jobCode: undefined,
    cnName: undefined,
    password: undefined,
    phoneNumber: undefined,
    email: undefined,
    sex: undefined,
    status: "0",
    remark: undefined,
    postIds: [],
    roleIds: []
  }
  proxy.resetForm("userRef")
}

/** 取消按钮 */
function cancel() {
  open.value = false
  reset()
}

/** 新增按钮操作 */
function handleAdd() {
  reset()
  getUser().then(response => {
    postOptions.value = response.posts
    roleOptions.value = response.roles
    open.value = true
    title.value = "添加用户"
    form.value.password = initPassword.value
  })
}

/** 修改按钮操作 */
function handleUpdate(row?: SysUser) {
  reset()
  const userId = row?.userId || ids.value[0]
  getUser(userId).then(response => {
    form.value = response.data!
    postOptions.value = response.posts
    roleOptions.value = response.roles
    form.value.postIds = response.postIds
    form.value.roleIds = response.roleIds
    open.value = true
    title.value = "修改用户"
    form.value.password = ""
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["userRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.userId != undefined) {
        updateUser(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addUser(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

onMounted(() => {
  getDeptTree()
  getList()
  proxy.getConfigKey("sys.user.initPassword").then((response: AjaxResult) => {
    initPassword.value = response.msg
  })
})
</script>

<style scoped>
.user-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}

.user-form-grid :deep(.el-form-item) {
  min-width: 0;
  margin-bottom: 18px;
}

.user-form-grid :deep(.el-form-item__content) {
  min-width: 0;
}

.user-form-grid .form-item-full {
  grid-column: 1 / -1;
}
</style>
