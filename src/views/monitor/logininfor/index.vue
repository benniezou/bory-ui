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
          <label>登录地址</label>
          <el-input v-model="queryParams.ipaddr" placeholder="请输入登录地址" clearable />
        </div>

        <div class="erp-field">
          <label>账号</label>
          <el-input v-model="queryParams.userName" placeholder="请输入账号" clearable />
        </div>

        <div class="erp-field">
          <label>登录状态</label>
          <el-select v-model="queryParams.status" placeholder="登录状态" clearable>
            <el-option
              v-for="dict in sys_common_status"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>

        <div class="erp-field erp-field--span-2">
          <label>登录时间</label>
          <el-date-picker
            v-model="dateRange"
            value-format="YYYY-MM-DD HH:mm:ss"
            type="daterange"
            range-separator="-"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :default-time="[new Date(2000, 1, 1, 0, 0, 0), new Date(2000, 1, 1, 23, 59, 59)]"
            :editable="false"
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
          @click="handleDelete()"
          v-hasPermi="['monitor:logininfor:remove']"
        >删除</el-button>

        <el-button
          type="danger"
          plain
          icon="Delete"
          @click="handleClean"
          v-hasPermi="['monitor:logininfor:remove']"
        >清空</el-button>

        <el-button
          type="primary"
          plain
          icon="Unlock"
          :disabled="single"
          @click="handleUnlock"
          v-hasPermi="['monitor:logininfor:unlock']"
        >解锁</el-button>

        <el-button
          type="warning"
          plain
          icon="Download"
          @click="handleExport"
          v-hasPermi="['monitor:logininfor:export']"
        >导出</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ total }}</b> 条</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        ref="logininforTableRef"
        :columns="columns"
        :data="logininforList"
        :loading="loading"
        :default-sort="defaultSort"
        selectable
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
      />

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
</template>

<script setup lang="ts" name="Logininfor">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import { dictToStatusMap } from '@/components/DataTable/dict'
import { list, delLogininfor, cleanLogininfor, unlockLogininfor } from "@/api/monitor/logininfor"
import { parseTime } from '@/utils/ruoyi'
import type { SysLogininfor, LogininforQueryParams } from '@/types/api/monitor/logininfor'
import type { ErpColumn } from '@/components/DataTable/types'

const { proxy } = getCurrentInstance()
const { sys_common_status } = useDict("sys_common_status")

const logininforList = ref<SysLogininfor[]>([])
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const single = ref<boolean>(true)
const multiple = ref<boolean>(true)
const selectName = ref<string[]>([])
const total = ref<number>(0)
const dateRange = ref<string[]>([])
// 默认排序：对象引用保持稳定，避免 el-table 反复重算
const defaultSort = { prop: 'loginTime', order: 'descending' as const }
// 重置排序时抑制 sort-change 触发的重复查询
const suppressSortQuery = ref(false)

const logininforTableRef = ref<{ sort: (prop: string, order: 'ascending' | 'descending') => void }>()

// 查询参数
const queryParams = ref<LogininforQueryParams>({
  pageNum: 1,
  pageSize: 10,
  ipaddr: undefined,
  userName: undefined,
  status: undefined
})

const loginStatusMap = computed(() => dictToStatusMap(sys_common_status.value))

/** 列配置：对齐、格式化、状态标签由 DataTable 统一处理 */
const columns = computed<ErpColumn<SysLogininfor>[]>(() => [
  { prop: 'infoId', label: '访问编号', width: 100, align: 'center' },
  {
    prop: 'userName',
    label: '账号',
    minWidth: 120,
    sortable: 'custom',
    sortOrders: ['descending', 'ascending']
  },
  { prop: 'ipaddr', label: '地址', width: 130 },
  { prop: 'loginLocation', label: '登录地点', minWidth: 140 },
  { prop: 'os', label: '操作系统', width: 130 },
  { prop: 'browser', label: '浏览器', width: 130 },
  {
    prop: 'status',
    label: '登录状态',
    width: 100,
    align: 'center',
    type: 'status',
    statusMap: loginStatusMap.value
  },
  { prop: 'msg', label: '描述', minWidth: 160 },
  {
    prop: 'loginTime',
    label: '访问时间',
    width: 170,
    align: 'center',
    sortable: 'custom',
    sortOrders: ['descending', 'ascending'],
    formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
  }
])

/** 查询登录日志列表 */
function getList() {
  loading.value = true
  list(proxy!.addDateRange(queryParams.value, dateRange.value)).then(response => {
    logininforList.value = response.rows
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
    ipaddr: undefined,
    userName: undefined,
    status: undefined,
    orderByColumn: undefined,
    isAsc: undefined
  })
  // 表头箭头回到默认排序，同时抑制由此触发的重复查询
  suppressSortQuery.value = true
  logininforTableRef.value?.sort(defaultSort.prop, defaultSort.order)
  nextTick(() => {
    suppressSortQuery.value = false
  })
  getList()
}

/** 多选框选中数据 */
function handleSelectionChange(selection: SysLogininfor[]) {
  ids.value = selection.map(item => item.infoId!)
  multiple.value = !selection.length
  single.value = selection.length != 1
  selectName.value = selection.map(item => item.userName!)
}

/** 排序触发事件 */
function handleSortChange(column: { prop: string; order: string | null }) {
  if (suppressSortQuery.value) return
  Object.assign(queryParams.value, {
    orderByColumn: column.prop,
    isAsc: column.order ?? undefined
  })
  getList()
}

/** 删除按钮操作 */
function handleDelete(row?: SysLogininfor) {
  const infoIds = row?.infoId || ids.value
  proxy!.$modal.confirm('是否确认删除访问编号为"' + infoIds + '"的数据项?').then(function () {
    return delLogininfor(infoIds)
  }).then(() => {
    getList()
    proxy!.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 清空按钮操作 */
function handleClean() {
  proxy!.$modal.confirm("是否确认清空所有登录日志数据项?").then(function () {
    return cleanLogininfor()
  }).then(() => {
    getList()
    proxy!.$modal.msgSuccess("清空成功")
  }).catch(() => {})
}

/** 解锁按钮操作 */
function handleUnlock() {
  const username = selectName.value
  proxy!.$modal.confirm('是否确认解锁用户"' + username + '"数据项?').then(function () {
    return unlockLogininfor(username)
  }).then(() => {
    proxy!.$modal.msgSuccess("用户" + username + "解锁成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy!.download("monitor/logininfor/export", {
    ...queryParams.value,
  }, `logininfor_${new Date().getTime()}.xlsx`)
}

getList()
</script>