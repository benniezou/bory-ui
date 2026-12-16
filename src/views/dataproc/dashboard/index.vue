<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryRef" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="看板名称" prop="name">
        <el-input
          v-model="queryParams.name"
          placeholder="请输入看板名称"
          clearable
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button
          type="primary"
          plain
          icon="Plus"
          @click="handleAdd"
          v-hasPermi="['dashboard:info:add']"
        >新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="success"
          plain
          icon="Edit"
          :disabled="single"
          @click="handleUpdate"
          v-hasPermi="['dashboard:info:edit']"
        >修改</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete"
          v-hasPermi="['dashboard:info:remove']"
        >删除</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="warning"
          plain
          icon="Download"
          @click="handleExport"
          v-hasPermi="['dashboard:info:export']"
        >导出</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="dashboardList" @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="55" align="center" />
      <el-table-column label="主键ID" align="center" prop="id" />
      <el-table-column label="看板编码" align="center" prop="code" />
      <el-table-column label="看板名称" align="center" prop="name" />
      <el-table-column label="IP地址" align="center" prop="ipAddress" />
      <el-table-column label="MAC地址" align="center" prop="macAddress" />
      <el-table-column label="链接地址" align="center" prop="firstLinkUrl" />
      <el-table-column label="状态" align="center" prop="status">
        <template #default="scope">
          <el-switch
              v-model="scope.row.status"
              active-value="0"
              inactive-value="1"
              @change="handleStatusChange(scope.row)"
          ></el-switch>
        </template>
      </el-table-column>
      <el-table-column label="排序号" align="center" prop="sortOrder" />
      <el-table-column label="接口定义" align="center" prop="definitionIds">
        <template #default="scope">
          <el-tag
            v-for="id in scope.row.definitionIds"
            :key="id"
            class="mx-1"
            size="small"
          >
            {{ definitionList.find((d: Definition) => d.id === id)?.apiName || id }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" align="center" prop="remark" />
      <el-table-column label="操作" align="center" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['dashboard:info:edit']">修改</el-button>
          <el-button link type="primary" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['dashboard:info:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    
    <pagination
      v-show="total>0"
      :total="total"
      v-model:page="queryParams.pageNum"
      v-model:limit="queryParams.pageSize"
      @pagination="getList"
    />

    <!-- 添加或修改看板信息对话框 -->
    <el-dialog :title="title" v-model="open" width="500px" append-to-body>
      <el-form ref="dashboardRef" :model="form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="24">
            <el-form-item label="看板编码" prop="code">
              <el-input v-model="form.code" placeholder="请输入看板编码" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="看板名称" prop="name">
              <el-input v-model="form.name" placeholder="请输入看板名称" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="IP地址" prop="ipAddress">
              <el-input v-model="form.ipAddress" placeholder="请输入IP地址" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="MAC地址" prop="macAddress">
              <el-input v-model="form.macAddress" placeholder="请输入MAC地址" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="首次链接地址" prop="firstLinkUrl">
              <el-input v-model="form.firstLinkUrl" placeholder="请输入首次链接地址" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="排序号" prop="sortOrder">
              <el-input-number v-model="form.sortOrder" :precision="0" :min="0" controls-position="right" placeholder="请输入排序号" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="状态" prop="status">
              <el-select v-model="form.status" placeholder="请选择状态">
                <el-option label="正常" value="0" />
                <el-option label="停用" value="1" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="接口定义" prop="definitionIds">
              <el-select
                v-model="form.definitionIds"
                multiple
                filterable
                clearable
                placeholder="请选择接口定义"
                style="width: 100%"
              >
                <el-option
                  v-for="item in definitionList"
                  :key="item.id"
                  :label="item.apiName"
                  :value="item.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" placeholder="请输入内容" />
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

<script setup lang="ts" name="Dashboard">
import type { Dashboard, DashboardQueryParams } from "@/types/api/dataproc/dashboard/dashboard"
import { listDashboard, getDashboard, delDashboard, addDashboard, updateDashboard ,changeDashboardStatus} from "@/api/dataproc/dashboard/dashboard"
import type { Definition } from "@/types/api/dataproc/auth/definition"
import { listDefinition } from "@/api/dataproc/auth/definition"

const { proxy } = getCurrentInstance()

const dashboardList = ref<Dashboard[]>([])
const definitionList = ref<Definition[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<Array<number | string>>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const title = ref<string>("")

const data = reactive({
  form: {} as Dashboard,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    name: undefined,
    status: undefined,
  } as DashboardQueryParams,
  rules: {
    code: [
      { required: true, message: "看板编码不能为空", trigger: "blur" }
    ],
    name: [
      { required: true, message: "看板名称不能为空", trigger: "blur" }
    ],
    ipAddress: [
      { pattern: /^(\d{1,3}\.){3}\d{1,3}$/, message: "请输入正确的IP地址，如 192.168.1.1", trigger: "blur" }
    ],
    macAddress: [
      { pattern: /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/, message: "请输入正确的MAC地址，如 00:1A:2B:3C:4D:5E", trigger: "blur" }
    ],
    status: [
      { required: true, message: "状态：0-正常，1-停用不能为空", trigger: "change" }
    ],
  }
})

const { queryParams, form, rules } = toRefs(data)

/** 查询接口定义列表 */
function getDefinitionList() {
  listDefinition({ pageNum: 1, pageSize: 1000 } as any).then(response => {
    definitionList.value = response.rows
  })
}

/** 查询看板信息列表 */
function getList() {
  loading.value = true
  listDashboard(queryParams.value).then(response => {
    dashboardList.value = response.rows
    total.value = response.total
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
    id: null,
    code: null,
    name: null,
    ipAddress: null,
    macAddress: null,
    firstLinkUrl: null,
    status: null,
    sortOrder: null,
    remark: null,
    definitionIds: [],
    createBy: null,
    gmtCreate: null,
    updateBy: null,
    gmtModified: null
  }
  proxy.resetForm("dashboardRef")
}
/** 用户状态修改  */
function handleStatusChange(row: Dashboard) {
  const text = row.status === "0" ? "启用" : "停用"
  proxy.$modal.confirm('确认要"' + text + '""' + row.name + '"看板吗?').then(function () {
    return changeDashboardStatus(row.id!, row.status!)
  }).then(() => {
    proxy.$modal.msgSuccess(text + "成功")
  }).catch(function () {
    row.status = row.status === "0" ? "1" : "0"
  })
}

/** 搜索按钮操作 */
function handleQuery() {
  queryParams.value.pageNum = 1
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  proxy.resetForm("queryRef")
  handleQuery()
}

/** 多选框选中数据 */
function handleSelectionChange(selection: Dashboard[]) {
  ids.value = selection.map(item => item.id)
  single.value = selection.length != 1
  multiple.value = !selection.length
}

/** 新增按钮操作 */
function handleAdd() {
  reset()
  open.value = true
  title.value = "添加看板信息"
}

/** 修改按钮操作 */
function handleUpdate(row: Dashboard) {
  reset()
  const _id = row.id || ids.value[0]
  getDashboard(_id).then(response => {
    form.value = response.data
    open.value = true
    title.value = "修改看板信息"
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["dashboardRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.id != null) {
        updateDashboard(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addDashboard(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 删除按钮操作 */
function handleDelete(row: Dashboard) {
  const _ids = row.id || ids.value
  proxy.$modal.confirm('是否确认删除看板信息编号为"' + _ids + '"的数据项？').then(function() {
    return delDashboard(_ids)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy.download('dashboard/info/export', {
    ...queryParams.value
  }, `dashboard_${new Date().getTime()}.xlsx`)
}

getList()
getDefinitionList()
</script>
