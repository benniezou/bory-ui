<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <div class="erp-panel" v-show="showSearch">
      <SearchPanel
        :columns="4"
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
          <label>执行状态</label>
          <el-select v-model="queryParams.status" placeholder="执行状态" clearable>
            <el-option
              v-for="dict in sys_common_status"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>

        <div class="erp-field erp-field--span-2">
          <label>执行时间</label>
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
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="multiple"
          @click="handleDelete"
          v-hasPermi="['monitor:job:remove']"
        >删除</el-button>

        <el-button
          type="danger"
          plain
          icon="Delete"
          @click="handleClean"
          v-hasPermi="['monitor:job:remove']"
        >清空</el-button>

        <el-button
          type="warning"
          plain
          icon="Download"
          @click="handleExport"
          v-hasPermi="['monitor:job:export']"
        >导出</el-button>

        <el-button icon="Back" @click="handleClose">关闭</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ total }}</b> 条</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        :columns="columns"
        :data="jobLogList"
        :loading="loading"
        :operation-width="80"
        selectable
        @selection-change="handleSelectionChange"
      >
        <!-- 任务组名：字典标签 -->
        <template #col-jobGroup="{ row }">
          <dict-tag :options="sys_job_group" :value="row.jobGroup" />
        </template>

        <template #operation="{ row }">
          <el-button link type="primary" @click="handleView(row)" v-hasPermi="['monitor:job:query']">详细</el-button>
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

    <!-- 调度日志详细 -->
    <job-detail v-model:visible="open" :row="form" type="log" />
  </div>
</template>

<script setup lang="ts" name="JobLog">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import { dictToStatusMap } from '@/components/DataTable/dict'
import JobDetail from './detail.vue'
import { getJob } from "@/api/monitor/job"
import { listJobLog, delJobLog, cleanJobLog } from "@/api/monitor/jobLog"
import { parseTime } from '@/utils/ruoyi'
import type { ScheduleJobLog, JobLogQueryParams } from '@/types/api/monitor/jobLog'
import type { ErpColumn } from '@/components/DataTable/types'

const { proxy } = getCurrentInstance()
const { sys_common_status, sys_job_group } = useDict("sys_common_status", "sys_job_group")

const jobLogList = ref<ScheduleJobLog[]>([])
const open = ref<boolean>(false)
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const dateRange = ref<string[]>([])
const route = useRoute()

const data = reactive({
  form: {} as ScheduleJobLog,
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    jobName: undefined,
    jobGroup: undefined,
    status: undefined
  } as JobLogQueryParams
})

const { queryParams, form } = toRefs(data)

const statusMap = computed(() => dictToStatusMap(sys_common_status.value))

/** 列配置：任务组名通过插槽渲染字典标签 */
const columns = computed<ErpColumn<ScheduleJobLog>[]>(() => [
  { prop: 'jobLogId', label: '日志编号', width: 90, align: 'center' },
  { prop: 'jobName', label: '任务名称', minWidth: 140 },
  { prop: 'jobGroup', label: '任务组名', width: 110, align: 'center' },
  { prop: 'invokeTarget', label: '调用目标字符串', minWidth: 220, type: 'code' },
  { prop: 'jobMessage', label: '日志信息', minWidth: 200 },
  { prop: 'status', label: '执行状态', width: 100, align: 'center', type: 'status', statusMap: statusMap.value },
  {
    prop: 'gmtCreate',
    label: '执行时间',
    width: 170,
    align: 'center',
    formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
  }
])

/** 查询调度日志列表 */
function getList() {
  loading.value = true
  listJobLog(proxy.addDateRange(queryParams.value, dateRange.value)).then(response => {
    jobLogList.value = response.rows
    total.value = response.total
  }).finally(() => {
    loading.value = false
  })
}

// 返回按钮
function handleClose() {
  const obj = { path: "/monitor/job" }
  proxy.$tab.closeOpenPage(obj)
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
    jobName: undefined,
    jobGroup: undefined,
    status: undefined
  })
  getList()
}

// 多选框选中数据
function handleSelectionChange(selection: ScheduleJobLog[]) {
  ids.value = selection.map(item => item.jobLogId!)
  multiple.value = !selection.length
}

/** 详细按钮操作 */
function handleView(row: ScheduleJobLog) {
  open.value = true
  form.value = row
}

/** 删除按钮操作 */
function handleDelete() {
  proxy.$modal.confirm('是否确认删除调度日志编号为"' + ids.value + '"的数据项?').then(function () {
    return delJobLog(ids.value)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 清空按钮操作 */
function handleClean() {
  proxy.$modal.confirm("是否确认清空所有调度日志数据项?").then(function () {
    return cleanJobLog()
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("清空成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy.download("monitor/jobLog/export", {
    ...queryParams.value,
  }, `job_log_${new Date().getTime()}.xlsx`)
}

(() => {
  const jobId = route.params && Number(route.params.jobId)
  if (jobId !== undefined && jobId != 0) {
    getJob(jobId).then(response => {
      queryParams.value.jobName = response.data!.jobName
      queryParams.value.jobGroup = response.data!.jobGroup
      getList()
    })
  } else {
    getList()
  }
})()
</script>