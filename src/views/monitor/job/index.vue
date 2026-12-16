<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <div class="erp-panel" v-show="showSearch">
      <SearchPanel
        :columns="3"
        :loading="loading"
        @search="handleQuery"
        @reset="resetQuery"
      >
        <div class="erp-field">
          <label>任务名称</label>
          <el-input v-model="queryParams.jobName" placeholder="请输入任务名称" clearable />
        </div>

        <div class="erp-field">
          <label>任务组名</label>
          <el-select v-model="queryParams.jobGroup" placeholder="任务组名" clearable>
            <el-option
              v-for="dict in sys_job_group"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>

        <div class="erp-field">
          <label>任务状态</label>
          <el-select v-model="queryParams.status" placeholder="任务状态" clearable>
            <el-option
              v-for="dict in sys_job_status"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>
      </SearchPanel>
    </div>

    <!-- ==================== 操作工具条 + 表格 ==================== -->
    <div class="erp-panel erp-panel--table">
      <div class="erp-toolbar">
        <el-button
          type="primary"
          plain
          icon="Plus"
          @click="handleAdd"
          v-hasPermi="['monitor:job:add']"
        >新增</el-button>

        <el-button
          icon="Edit"
          :disabled="single"
          @click="handleUpdate()"
          v-hasPermi="['monitor:job:edit']"
        >修改</el-button>

        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete()"
          v-hasPermi="['monitor:job:remove']"
        >删除</el-button>

        <el-button
          type="warning"
          plain
          icon="Download"
          @click="handleExport"
          v-hasPermi="['monitor:job:export']"
        >导出</el-button>

        <el-button
          icon="Operation"
          @click="handleJobLog()"
          v-hasPermi="['monitor:job:query']"
        >日志</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ total }}</b> 条</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        :columns="columns"
        :data="jobList"
        :loading="loading"
        :operation-width="200"
        selectable
        @selection-change="handleSelectionChange"
      >
        <!-- 任务名称：点击查看详情 -->
        <template #col-jobName="{ row }">
          <el-link type="primary" :underline="false" @click="handleView(row)">{{ row.jobName }}</el-link>
        </template>

        <!-- 任务组名：字典标签 -->
        <template #col-jobGroup="{ row }">
          <dict-tag :options="sys_job_group" :value="row.jobGroup" />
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
          <el-button link type="primary" @click="handleUpdate(row)" v-hasPermi="['monitor:job:edit']">修改</el-button>
          <el-button link type="danger" @click="handleDelete(row)" v-hasPermi="['monitor:job:remove']">删除</el-button>
          <el-button link type="primary" @click="handleRun(row)" v-hasPermi="['monitor:job:changeStatus']">执行</el-button>
          <el-button link type="primary" @click="handleJobLog(row)" v-hasPermi="['monitor:job:query']">日志</el-button>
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

    <!-- 添加或修改定时任务对话框 -->
    <el-dialog :title="title" v-model="open" width="820px" append-to-body>
      <el-form ref="jobRef" :model="form" :rules="rules" label-width="120px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="任务名称" prop="jobName">
              <el-input v-model="form.jobName" placeholder="请输入任务名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="任务分组" prop="jobGroup">
              <el-select v-model="form.jobGroup" placeholder="请选择">
                <el-option
                  v-for="dict in sys_job_group"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                ></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="invokeTarget">
              <template #label>
                <span>
                  调用方法
                  <el-tooltip placement="top">
                    <template #content>
                      <div>
                        Bean调用示例：ryTask.ryParams('ry')
                        <br />Class类调用示例：com.ruoyi.quartz.task.RyTask.ryParams('ry')
                        <br />参数说明：支持字符串，布尔类型，长整型，浮点型，整型
                      </div>
                    </template>
                    <el-icon><question-filled /></el-icon>
                  </el-tooltip>
                </span>
              </template>
              <el-input v-model="form.invokeTarget" placeholder="请输入调用目标字符串" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="cron表达式" prop="cronExpression">
              <el-input v-model="form.cronExpression" placeholder="请输入cron执行表达式">
                <template #append>
                  <el-button type="primary" @click="handleShowCron">
                    生成表达式
                    <i class="el-icon-time el-icon--right"></i>
                  </el-button>
                </template>
              </el-input>
            </el-form-item>
          </el-col>
          <el-col :span="24" v-if="form.jobId !== undefined">
            <el-form-item label="状态">
              <el-radio-group v-model="form.status">
                <el-radio
                  v-for="dict in sys_job_status"
                  :key="dict.value"
                  :value="dict.value"
                >{{ dict.label }}</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="执行策略" prop="misfirePolicy">
              <el-radio-group v-model="form.misfirePolicy">
                <el-radio-button value="1">立即执行</el-radio-button>
                <el-radio-button value="2">执行一次</el-radio-button>
                <el-radio-button value="3">放弃执行</el-radio-button>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="是否并发" prop="concurrent">
              <el-radio-group v-model="form.concurrent">
                <el-radio-button value="0">允许</el-radio-button>
                <el-radio-button value="1">禁止</el-radio-button>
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

    <el-dialog title="Cron表达式生成器" v-model="openCron" append-to-body destroy-on-close>
      <crontab ref="crontabRef" @hide="openCron = false" @fill="crontabFill" :expression="expression"></crontab>
    </el-dialog>

    <!-- 任务详情 -->
    <job-detail v-model:visible="openView" :row="form" type="job" />
  </div>
</template>

<script setup lang="ts" name="Job">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import JobDetail from './detail.vue'
import Crontab from '@/components/Crontab/index.vue'
import { listJob, getJob, delJob, addJob, updateJob, runJob, changeJobStatus } from "@/api/monitor/job"
import type { JobQueryParams, ScheduleJob } from '@/types/api/monitor/job'
import type { ErpColumn } from '@/components/DataTable/types'

const router = useRouter()
const { proxy } = getCurrentInstance()
const { sys_job_group, sys_job_status } = useDict("sys_job_group", "sys_job_status")

const jobList = ref<ScheduleJob[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const title = ref<string>("")
const openView = ref<boolean>(false)
const openCron = ref<boolean>(false)
const expression = ref<string>("")

const data = reactive({
  form: {} as ScheduleJob,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    jobName: undefined,
    jobGroup: undefined,
    status: undefined
  } as JobQueryParams,
  rules: {
    jobName: [{ required: true, message: "任务名称不能为空", trigger: "blur" }],
    invokeTarget: [{ required: true, message: "调用目标字符串不能为空", trigger: "blur" }],
    cronExpression: [{ required: true, message: "cron执行表达式不能为空", trigger: "change" }]
  }
})

const { queryParams, form, rules } = toRefs(data)

/** 列配置：任务名称 / 任务组名 / 状态通过插槽渲染 */
const columns: ErpColumn<ScheduleJob>[] = [
  { prop: 'jobId', label: '任务编号', width: 100, align: 'center' },
  { prop: 'jobName', label: '任务名称', minWidth: 150 },
  { prop: 'jobGroup', label: '任务组名', width: 110, align: 'center' },
  { prop: 'invokeTarget', label: '调用目标字符串', minWidth: 240, type: 'code' },
  { prop: 'cronExpression', label: 'cron 执行表达式', minWidth: 160, type: 'code' },
  { prop: 'status', label: '状态', width: 80, align: 'center' }
]

/** 查询定时任务列表 */
function getList() {
  loading.value = true
  listJob(queryParams.value).then(response => {
    jobList.value = response.rows
    total.value = response.total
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
    jobId: undefined,
    jobName: undefined,
    jobGroup: undefined,
    invokeTarget: undefined,
    cronExpression: undefined,
    misfirePolicy: '1',
    concurrent: '1',
    status: "0"
  }
  proxy.resetForm("jobRef")
}

/** 搜索按钮操作 */
function handleQuery() {
  queryParams.value.pageNum = 1
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  Object.assign(queryParams.value, {
    pageNum: 1,
    jobName: undefined,
    jobGroup: undefined,
    status: undefined
  })
  getList()
}

// 多选框选中数据
function handleSelectionChange(selection: ScheduleJob[]) {
  ids.value = selection.map(item => item.jobId!)
  single.value = selection.length != 1
  multiple.value = !selection.length
}

// 任务状态修改
function handleStatusChange(row: ScheduleJob) {
  const text = row.status === "0" ? "启用" : "停用"
  proxy.$modal.confirm('确认要"' + text + '"' + row.jobName + '"任务吗?').then(function () {
    return changeJobStatus(row.jobId!, row.status!)
  }).then(() => {
    proxy.$modal.msgSuccess(text + "成功")
  }).catch(function () {
    row.status = row.status === "0" ? "1" : "0"
  })
}

/* 立即执行一次 */
function handleRun(row: ScheduleJob) {
  proxy.$modal.confirm('确认要立即执行一次"' + row.jobName + '"任务吗?').then(function () {
    return runJob(row.jobId!, row.jobGroup!)
  }).then(() => {
    proxy.$modal.msgSuccess("执行成功")
  }).catch(() => {})
}

/** 任务详细信息 */
function handleView(row: ScheduleJob) {
  getJob(row.jobId!).then(response => {
    form.value = response.data!
    openView.value = true
  })
}

/** cron表达式按钮操作 */
function handleShowCron() {
  expression.value = form.value.cronExpression || ""
  openCron.value = true
}

/** 确定后回传值 */
function crontabFill(value: string) {
  form.value.cronExpression = value
}

/** 任务日志列表查询 */
function handleJobLog(row?: ScheduleJob) {
  const jobId = row?.jobId || 0
  router.push('/monitor/job-log/index/' + jobId)
}

/** 新增按钮操作 */
function handleAdd() {
  reset()
  open.value = true
  title.value = "添加任务"
}

/** 修改按钮操作 */
function handleUpdate(row?: ScheduleJob) {
  reset()
  const jobId = row?.jobId || ids.value[0]
  getJob(jobId).then(response => {
    form.value = response.data!
    open.value = true
    title.value = "修改任务"
  })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["jobRef"].validate((valid: boolean) => {
    if (valid) {
      if (form.value.jobId != undefined) {
        updateJob(form.value).then(() => {
          proxy.$modal.msgSuccess("修改成功")
          open.value = false
          getList()
        })
      } else {
        addJob(form.value).then(() => {
          proxy.$modal.msgSuccess("新增成功")
          open.value = false
          getList()
        })
      }
    }
  })
}

/** 删除按钮操作 */
function handleDelete(row?: ScheduleJob) {
  const jobIds = row?.jobId || ids.value
  proxy.$modal.confirm('是否确认删除定时任务编号为"' + jobIds + '"的数据项?').then(function () {
    return delJob(jobIds)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy.download("monitor/job/export", {
    ...queryParams.value,
  }, `job_${new Date().getTime()}.xlsx`)
}

getList()
</script>