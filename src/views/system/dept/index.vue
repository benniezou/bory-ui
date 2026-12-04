<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <div class="erp-panel" v-show="showSearch">
      <SearchPanel :columns="4" :loading="loading" @search="handleQuery" @reset="resetQuery">
        <div class="erp-field">
          <label>部门名称</label>
          <el-input v-model="queryParams.deptName" placeholder="请输入部门名称" clearable />
        </div>

        <div class="erp-field">
          <label>部门编号</label>
          <el-input v-model="queryParams.deptCode" placeholder="请输入部门编号" clearable />
        </div>

        <div class="erp-field">
          <label>状态</label>
          <el-select v-model="queryParams.status" placeholder="部门状态" clearable>
            <el-option v-for="dict in sys_normal_disable" :key="dict.value" :label="dict.label" :value="dict.value" />
          </el-select>
        </div>
      </SearchPanel>
    </div>

    <!-- ==================== 操作工具条 + 树形表格 ==================== -->
    <div class="erp-panel erp-panel--table">
      <div class="erp-toolbar">
        <el-button type="primary" plain icon="Plus" @click="handleAdd()" v-hasPermi="['system:dept:add']">新增</el-button>
        <el-button type="warning" plain icon="Check" @click="handleSaveSort" v-hasPermi="['system:dept:edit']">保存排序</el-button>
        <el-button icon="Sort" @click="toggleExpandAll">{{ isExpandAll ? '全部折叠' : '全部展开' }}</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ deptCount }}</b> 个部门</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        v-if="refreshTable"
        :columns="tableColumns"
        :data="deptList"
        :loading="loading"
        :operation-width="160"
        row-key="deptId"
        :default-expand-all="isExpandAll"
        :tree-props="{ children: 'children', hasChildren: 'hasChildren' }"
      >
        <!-- 排序：行内直接改，配合工具条「保存排序」 -->
        <template #col-orderNum="{ row }">
          <el-input-number v-model="row.orderNum" controls-position="right" :min="0" style="width: 96px" />
        </template>

        <template #operation="{ row }">
          <el-button link type="primary" @click="handleUpdate(row)" v-hasPermi="['system:dept:edit']">修改</el-button>
          <el-button link type="primary" @click="handleAdd(row)" v-hasPermi="['system:dept:add']">新增</el-button>
          <el-button v-if="row.parentId != 0" link type="danger" @click="handleDelete(row)" v-hasPermi="['system:dept:remove']">删除</el-button>
        </template>
      </DataTable>
    </div>

    <!-- 添加或修改部门对话框 -->
    <el-dialog :title="title" v-model="open" width="600px" append-to-body>
       <el-form ref="deptRef" :model="form" :rules="rules" label-width="80px">
          <el-row>
             <el-col :span="24" v-if="form.parentId !== 0">
                <el-form-item label="上级部门" prop="parentId">
                   <el-tree-select
                      v-model="form.parentId"
                      :data="deptOptions"
                      :props="{ value: 'deptId', label: 'deptName', children: 'children' }"
                      value-key="deptId"
                      placeholder="选择上级部门"
                      check-strictly
                   />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="部门名称" prop="deptName">
                   <el-input v-model="form.deptName" placeholder="请输入部门名称" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="部门编号" prop="deptCode">
                   <el-input v-model="form.deptCode" placeholder="请输入部门编号" maxlength="30" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="显示排序" prop="orderNum">
                   <el-input-number v-model="form.orderNum" controls-position="right" :min="0" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="负责人" prop="leader">
                   <el-input v-model="form.leader" placeholder="请输入负责人" maxlength="20" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="联系电话" prop="phone">
                   <el-input v-model="form.phone" placeholder="请输入联系电话" maxlength="11" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="邮箱" prop="email">
                   <el-input v-model="form.email" placeholder="请输入邮箱" maxlength="50" />
                </el-form-item>
             </el-col>
             <el-col :span="12">
                <el-form-item label="部门状态">
                   <el-radio-group v-model="form.status">
                      <el-radio
                         v-for="dict in sys_normal_disable"
                         :key="dict.value"
                         :value="dict.value"
                      >{{ dict.label }}</el-radio>
                   </el-radio-group>
                </el-form-item>
             </el-col>
          </el-row>
       </el-form>
       <template #footer>
          <div class="dialog-footer">
             <el-button type="primary" @click="submitForm">确 定</el-button>
             <el-button @click="cancel">取 消</el-button>
          </div>
       </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="Dept">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import { listDept, getDept, delDept, addDept, updateDept, updateDeptSort, listDeptExcludeChild } from "@/api/system/dept"
import { dictToStatusMap } from '@/components/DataTable/dict'
import { parseTime } from '@/utils/ruoyi'
import type { SysDept, DeptQueryParams } from '@/types/api/system/dept'
import type { TreeSelect } from '@/types/api/common'
import type { ErpColumn } from '@/components/DataTable/types'

const { proxy } = getCurrentInstance()
const { sys_normal_disable } = useDict("sys_normal_disable")

const deptList = ref<any[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const title = ref<string>("")
const deptOptions = ref<TreeSelect[]>([])
const isExpandAll = ref<boolean>(true)
const refreshTable = ref<boolean>(true)
const originalOrders = ref<Record<number, number>>({})

const data = reactive({
  form: {} as SysDept,
  queryParams: {
    deptName: undefined,
    deptCode: undefined,
    status: undefined
  } as DeptQueryParams,
  rules: {
    parentId: [{ required: true, message: "上级部门不能为空", trigger: "blur" }],
    deptName: [{ required: true, message: "部门名称不能为空", trigger: "blur" }],
    orderNum: [{ required: true, message: "显示排序不能为空", trigger: "blur" }],
    email: [{ type: "email", message: "请输入正确的邮箱地址", trigger: ["blur", "change"] }],
    phone: [{ pattern: /^1[3|4|5|6|7|8|9][0-9]\d{8}$/, message: "请输入正确的手机号码", trigger: "blur" }]
  },
})

const { queryParams, form, rules } = toRefs(data)

const statusMap = computed(() => dictToStatusMap(sys_normal_disable.value))

/** 表格列：部门名称是树列，不参与隐藏（字典异步加载，列需随 statusMap 重算） */
const tableColumns = computed<ErpColumn<SysDept>[]>(() => [
  { prop: 'deptName', label: '部门名称', width: 260 },
  { prop: 'deptCode', label: '部门编号', width: 160 },
  { prop: 'orderNum', label: '排序', width: 200 },
  { prop: 'status', label: '状态', width: 100, align: 'center', type: 'status', statusMap: statusMap.value },
  {
    prop: 'gmtCreate',
    label: '创建时间',
    width: 200,
    align: 'center',
    formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
  }
])

/** 部门总数（含子部门） */
const deptCount = computed(() => {
  let count = 0
  const walk = (list: SysDept[]) => {
    list.forEach(item => {
      count++
      if (item.children && item.children.length) {
        walk(item.children)
      }
    })
  }
  walk(deptList.value)
  return count
})

/** 查询部门列表 */
function getList() {
  loading.value = true
  listDept(queryParams.value).then(response => {
    deptList.value = proxy.handleTree(response.data, "deptId")
    recordOriginalOrders(deptList.value)
  }).finally(() => {
    loading.value = false
  })
}

/** 取消按钮 */
function cancel() {
  open.value = false
  reset()
}

/** 表单重置 */
function reset() {
  form.value = {
    deptId: undefined,
    parentId: undefined,
    deptName: undefined,
    deptCode: undefined,
    orderNum: 0,
    leader: undefined,
    phone: undefined,
    email: undefined,
    status: "0"
  }
  proxy.resetForm("deptRef")
}

/** 搜索按钮操作 */
function handleQuery() {
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  Object.assign(queryParams.value, {
    deptName: undefined,
    deptCode: undefined,
    status: undefined
  })
  getList()
}

/** 新增按钮操作 */
function handleAdd(row?: SysDept) {
  reset()
  listDept().then(response => {
    deptOptions.value = proxy.handleTree(response.data, "deptId")
  })
  if (row != undefined) {
    form.value.parentId = row.deptId
  }
  open.value = true
  title.value = "添加部门"
}

/** 展开/折叠操作 */
function toggleExpandAll() {
  refreshTable.value = false
  isExpandAll.value = !isExpandAll.value
  nextTick(() => {
    refreshTable.value = true
  })
}

/** 修改按钮操作 */
function handleUpdate(row: SysDept) {
  reset()
  listDeptExcludeChild(row.deptId!).then(response => {
    deptOptions.value = proxy.handleTree(response.data, "deptId")
  })
  getDept(row.deptId!).then(response => {
    form.value = response.data!
    open.value = true
    title.value = "修改部门"
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["deptRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.deptId != undefined) {
        updateDept(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addDept(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 递归记录原始排序 */
function recordOriginalOrders(list: SysDept[]) {
  list.forEach(item => {
    originalOrders.value[item.deptId!] = item.orderNum
    if (item.children && item.children.length) {
      recordOriginalOrders(item.children)
    }
  })
}

/** 保存排序 */
function handleSaveSort() {
  const changedDeptIds: number[] = []
  const changedOrderNums: number[] = []
  const collectChanged = (list: SysDept[]) => {
    list.forEach(item => {
      if (String(originalOrders.value[item.deptId!]) !== String(item.orderNum)) {
        changedDeptIds.push(item.deptId!)
        changedOrderNums.push(item.orderNum!)
      }
      if (item.children && item.children.length) {
        collectChanged(item.children)
      }
    })
  }
  collectChanged(deptList.value)
  if (changedDeptIds.length === 0) {
   proxy.$modal.msgWarning("未检测到排序修改")
    return
  }
  updateDeptSort({ deptIds: changedDeptIds.join(","), orderNums: changedOrderNums.join(",") }).then(() => {
   proxy.$modal.msgSuccess("排序保存成功")
    recordOriginalOrders(deptList.value)
  })
}

/** 删除按钮操作 */
function handleDelete(row: SysDept) {
  proxy.$modal.confirm('是否确认删除名称为"' + row.deptName + '"的数据项?').then(function() {
    return delDept(row.deptId!)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

getList()
</script>
