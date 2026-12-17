<template>
   <div class="app-container">
      <el-form :model="queryParams" ref="queryRef" :inline="true" v-show="showSearch" label-width="88px">
         <el-form-item label="规则标识" prop="ruleCode">
            <el-input
               v-model="queryParams.ruleCode"
               placeholder="请输入规则标识"
               clearable
               style="width: 240px"
               @keyup.enter="handleQuery"
            />
         </el-form-item>
         <el-form-item label="规则名称" prop="ruleName">
            <el-input
               v-model="queryParams.ruleName"
               placeholder="请输入规则名称"
               clearable
               style="width: 240px"
               @keyup.enter="handleQuery"
            />
         </el-form-item>
         <el-form-item label="状态" prop="status">
            <el-select v-model="queryParams.status" placeholder="规则状态" clearable style="width: 240px">
               <el-option
                  v-for="dict in sys_normal_disable"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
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
            <el-button
               type="primary"
               plain
               icon="Plus"
               @click="handleAdd"
               v-hasPermi="['system:coderule:add']"
            >新增</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button
               type="success"
               plain
               icon="Edit"
               :disabled="single"
               @click="handleUpdate"
               v-hasPermi="['system:coderule:edit']"
            >修改</el-button>
         </el-col>
         <el-col :span="1.5">
            <el-button
               type="danger"
               plain
               icon="Delete"
               :disabled="multiple"
               @click="handleDelete"
               v-hasPermi="['system:coderule:remove']"
            >删除</el-button>
         </el-col>
         <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
      </el-row>

      <el-table v-loading="loading" :data="codeRuleList" @selection-change="handleSelectionChange">
         <el-table-column type="selection" width="55" align="center" />
         <el-table-column label="规则标识" align="center" prop="ruleCode" :show-overflow-tooltip="true" />
         <el-table-column label="规则名称" align="center" prop="ruleName" :show-overflow-tooltip="true" />
         <el-table-column label="编码前缀" align="center" prop="prefix" />
         <el-table-column label="日期格式" align="center" prop="dateFormat" />
         <el-table-column label="流水位数" align="center" prop="sequenceLength" width="80" />
         <el-table-column label="重置周期" align="center" prop="resetType">
            <template #default="scope">
               <span>{{ resetTypeLabel(scope.row.resetType) }}</span>
            </template>
         </el-table-column>
         <el-table-column label="状态" align="center" prop="status">
            <template #default="scope">
               <dict-tag :options="sys_normal_disable" :value="scope.row.status" />
            </template>
         </el-table-column>
         <el-table-column label="更新时间" align="center" prop="gmtModified" width="180" />
         <el-table-column label="操作" align="center" width="150" class-name="small-padding fixed-width">
            <template #default="scope">
               <el-button link type="primary" icon="Edit" @click="handleUpdate(scope.row)" v-hasPermi="['system:coderule:edit']">修改</el-button>
               <el-button link type="primary" icon="Delete" @click="handleDelete(scope.row)" v-hasPermi="['system:coderule:remove']">删除</el-button>
            </template>
         </el-table-column>
      </el-table>

      <pagination
         v-show="total > 0"
         :total="total"
         v-model:page="queryParams.pageNum"
         v-model:limit="queryParams.pageSize"
         @pagination="getList"
      />

      <!-- 添加或修改编码规则对话框 -->
      <el-dialog :title="title" v-model="open" width="500px" append-to-body>
         <el-form ref="codeRuleRef" :model="form" :rules="rules" label-width="88px">
            <el-form-item label="规则标识" prop="ruleCode">
               <el-input v-model="form.ruleCode" placeholder="业务侧取号用的键，如 MATERIAL" maxlength="50" />
            </el-form-item>
            <el-form-item label="规则名称" prop="ruleName">
               <el-input v-model="form.ruleName" placeholder="请输入规则名称" maxlength="100" />
            </el-form-item>
            <el-form-item label="编码前缀" prop="prefix">
               <el-input v-model="form.prefix" placeholder="如 MAT" maxlength="20" />
            </el-form-item>
            <el-form-item label="重置周期" prop="resetType">
               <el-select v-model="form.resetType" placeholder="请选择重置周期" style="width: 100%">
                  <el-option
                     v-for="item in resetTypeOptions"
                     :key="item.value"
                     :label="item.label"
                     :value="item.value"
                  />
               </el-select>
            </el-form-item>
            <el-form-item label="日期格式" prop="dateFormat">
               <el-input v-model="form.dateFormat" :placeholder="dateFormatPlaceholder" maxlength="20" />
            </el-form-item>
            <el-form-item label="流水位数" prop="sequenceLength">
               <el-input-number v-model="form.sequenceLength" :min="1" :max="18" controls-position="right" />
            </el-form-item>
            <el-form-item label="状态" prop="status">
               <el-radio-group v-model="form.status">
                  <el-radio
                     v-for="dict in sys_normal_disable"
                     :key="dict.value"
                     :value="dict.value"
                  >{{ dict.label }}</el-radio>
               </el-radio-group>
            </el-form-item>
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

<script setup lang="ts" name="CodeRule">
import type { SysCodeRule, CodeRuleQueryParams } from '@/types/api/system/coderule'
import { listCodeRule, getCodeRule, delCodeRule, addCodeRule, updateCodeRule } from "@/api/system/coderule"

const { proxy } = getCurrentInstance()
const { sys_normal_disable } = useDict("sys_normal_disable")

/** 重置周期的取值集与后端发号实现一致（NEVER/YEAR/MONTH/DAY），非法值后端抛错不发号 */
const resetTypeOptions = [
  { value: "NEVER", label: "不重置" },
  { value: "YEAR", label: "按年" },
  { value: "MONTH", label: "按月" },
  { value: "DAY", label: "按日" }
]

const codeRuleList = ref<SysCodeRule[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<string[]>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const title = ref<string>("")

const data = reactive({
  form: {} as SysCodeRule,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    ruleCode: undefined,
    ruleName: undefined,
    status: undefined
  } as CodeRuleQueryParams,
  rules: {
    ruleCode: [{ required: true, message: "规则标识不能为空", trigger: "blur" }],
    ruleName: [{ required: true, message: "规则名称不能为空", trigger: "blur" }],
    prefix: [{ required: true, message: "编码前缀不能为空", trigger: "blur" }],
    resetType: [{ required: true, message: "重置周期不能为空", trigger: "change" }],
    sequenceLength: [{ required: true, message: "流水位数不能为空", trigger: "blur" }]
  }
})

const { queryParams, form, rules } = toRefs(data)

/** 日期格式输入框的提示；粒度是否粗于重置周期由后端发号实现拦（跨周期会重号），这里只做引导 */
const dateFormatHints: Record<string, string> = {
  NEVER: "留空则编码不带日期段",
  YEAR: "如 yyyy，需含 yy",
  MONTH: "如 yyyyMM，需含 MM",
  DAY: "如 yyyyMMdd，需含 dd"
}
const dateFormatPlaceholder = computed(() => dateFormatHints[form.value.resetType || ""] || "请输入日期格式")

/** 列表里显示周期名；库里存了未列出的值时原样显示，不静默变空 */
function resetTypeLabel(resetType?: string) {
  const item = resetTypeOptions.find(option => option.value === resetType)
  return item ? item.label : resetType
}

/** 查询编码规则列表 */
function getList() {
  loading.value = true
  listCodeRule(queryParams.value).then(response => {
    codeRuleList.value = response.rows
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
    id: undefined,
    ruleCode: undefined,
    ruleName: undefined,
    prefix: undefined,
    dateFormat: undefined,
    sequenceLength: undefined,
    resetType: undefined,
    status: "0"
  }
  proxy.resetForm("codeRuleRef")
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
function handleSelectionChange(selection: SysCodeRule[]) {
  ids.value = selection.map(item => item.id!)
  single.value = selection.length != 1
  multiple.value = !selection.length
}

/** 新增按钮操作 */
function handleAdd() {
  reset()
  open.value = true
  title.value = "添加编码规则"
}

/** 修改按钮操作 */
function handleUpdate(row: SysCodeRule) {
  reset()
  const id = row.id || ids.value[0]
  getCodeRule(id).then(response => {
    form.value = response.data!
    open.value = true
    title.value = "修改编码规则"
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["codeRuleRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.id != undefined) {
        updateCodeRule(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addCodeRule(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 删除按钮操作 */
function handleDelete(row: SysCodeRule) {
  const ruleIds = row.id || ids.value
  proxy.$modal.confirm('是否确认删除规则标识为"' + ruleIds + '"的数据项？').then(function () {
    return delCodeRule(ruleIds)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

getList()
</script>
