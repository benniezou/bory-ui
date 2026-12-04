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
          <label>操作地址</label>
          <el-input v-model="queryParams.operIp" placeholder="请输入操作地址" clearable />
        </div>

        <div class="erp-field">
          <label>系统模块</label>
          <el-input v-model="queryParams.title" placeholder="请输入系统模块" clearable />
        </div>

        <div class="erp-field">
          <label>操作人员</label>
          <el-input v-model="queryParams.operName" placeholder="请输入操作人员" clearable />
        </div>

        <div class="erp-field">
          <label>操作类型</label>
          <el-select v-model="queryParams.businessType" placeholder="操作类型" clearable>
            <el-option
              v-for="dict in sys_oper_type"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>

        <div class="erp-field">
          <label>操作状态</label>
          <el-select v-model="queryParams.status" placeholder="操作状态" clearable>
            <el-option
              v-for="dict in sys_common_status"
              :key="dict.value"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </div>

        <div class="erp-field erp-field--span-2">
          <label>操作时间</label>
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
          v-hasPermi="['monitor:operlog:remove']"
        >删除</el-button>

        <el-button
          type="danger"
          plain
          icon="Delete"
          @click="handleClean"
          v-hasPermi="['monitor:operlog:remove']"
        >清空</el-button>

        <el-button
          type="warning"
          plain
          icon="Download"
          @click="handleExport"
          v-hasPermi="['monitor:operlog:export']"
        >导出</el-button>

        <div class="right">
          <span class="hint">共 <b>{{ total }}</b> 条</span>
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        ref="operlogTableRef"
        :columns="columns"
        :data="operlogList"
        :loading="loading"
        :default-sort="defaultSort"
        :operation-width="90"
        selectable
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
      >
        <template #operation="{ row }">
          <el-button
            link
            type="primary"
            icon="View"
            @click="handleDetail(row)"
            v-hasPermi="['monitor:operlog:query']"
          >详细</el-button>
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

    <operlog-detail v-model:visible="detailVisible" :row="detailRow" />
  </div>
</template>

<script setup lang="ts" name="Operlog">
import OperlogDetail from './detail.vue'
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import { list, delOperlog, cleanOperlog } from '@/api/monitor/operlog'
import { parseTime } from '@/utils/ruoyi'
import type { SysOperLog, OperlogQueryParams } from '@/types/api/monitor/operlog'
import type { ErpColumn } from '@/components/DataTable/types'
import { dictToStatusMap } from '@/components/DataTable/dict'

const { proxy } = getCurrentInstance()
const { sys_oper_type, sys_common_status } = useDict('sys_oper_type', 'sys_common_status')

const operlogList = ref<SysOperLog[]>([])
const detailVisible = ref<boolean>(false)
const detailRow = ref<SysOperLog>({})
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const ids = ref<number[]>([])
const multiple = ref<boolean>(true)
const total = ref<number>(0)
const dateRange = ref<string[]>([])
// 默认排序：对象引用保持稳定，避免 el-table 反复重算
const defaultSort = { prop: 'operTime', order: 'descending' as const }
// 重置排序时抑制 sort-change 触发的重复查询
const suppressSortQuery = ref(false)

const operlogTableRef = ref<{ sort: (prop: string, order: 'ascending' | 'descending') => void }>()

const data = reactive({
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    operIp: undefined,
    title: undefined,
    operName: undefined,
    businessType: undefined,
    status: undefined
  } as OperlogQueryParams
})

const { queryParams } = toRefs(data)

const operTypeMap = computed(() => dictToStatusMap(sys_oper_type.value))
const operStatusMap = computed(() => dictToStatusMap(sys_common_status.value))

/** 列配置：对齐、格式化、状态标签由 DataTable 统一处理 */
const columns = computed<ErpColumn<SysOperLog>[]>(() => [
  { prop: 'operId', label: '日志编号', width: 100, align: 'center' },
  { prop: 'title', label: '系统模块', minWidth: 150 },
  {
    prop: 'businessType',
    label: '操作类型',
    width: 110,
    align: 'center',
    type: 'status',
    statusMap: operTypeMap.value
  },
  {
    prop: 'operName',
    label: '操作人员',
    width: 120,
    sortable: 'custom',
    sortOrders: ['descending', 'ascending']
  },
  { prop: 'operIp', label: '操作地址', width: 140 },
  {
    prop: 'status',
    label: '操作状态',
    width: 100,
    align: 'center',
    type: 'status',
    statusMap: operStatusMap.value
  },
  {
    prop: 'operTime',
    label: '操作日期',
    width: 170,
    align: 'center',
    sortable: 'custom',
    sortOrders: ['descending', 'ascending'],
    formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
  },
  {
    prop: 'costTime',
    label: '消耗时间',
    width: 110,
    align: 'right',
    sortable: 'custom',
    sortOrders: ['descending', 'ascending'],
    formatter: (value: any) => (value === null || value === undefined || value === '' ? '—' : `${value} ms`)
  }
])

/** 查询操作日志 */
function getList() {
  loading.value = true
  list(proxy!.addDateRange(queryParams.value, dateRange.value)).then(response => {
    operlogList.value = response.rows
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
    operIp: undefined,
    title: undefined,
    operName: undefined,
    businessType: undefined,
    status: undefined,
    orderByColumn: undefined,
    isAsc: undefined
  })
  // 表头箭头回到默认排序，同时抑制由此触发的重复查询
  suppressSortQuery.value = true
  operlogTableRef.value?.sort(defaultSort.prop, defaultSort.order)
  nextTick(() => {
    suppressSortQuery.value = false
  })
  getList()
}

/** 多选框选中数据 */
function handleSelectionChange(selection: SysOperLog[]) {
  ids.value = selection.map(item => item.operId!)
  multiple.value = !selection.length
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

/** 详细按钮操作 */
function handleDetail(row: SysOperLog) {
  detailRow.value = row
  detailVisible.value = true
}

/** 删除按钮操作 */
function handleDelete(row?: SysOperLog) {
  const operIds = row?.operId || ids.value
  proxy!.$modal.confirm('是否确认删除日志编号为"' + operIds + '"的数据项?').then(function () {
    return delOperlog(operIds)
  }).then(() => {
    getList()
    proxy!.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

/** 清空按钮操作 */
function handleClean() {
  proxy!.$modal.confirm("是否确认清空所有操作日志数据项?").then(function () {
    return cleanOperlog()
  }).then(() => {
    getList()
    proxy!.$modal.msgSuccess("清空成功")
  }).catch(() => {})
}

/** 导出按钮操作 */
function handleExport() {
  proxy!.download("monitor/operlog/export", {
    ...queryParams.value,
  }, `config_${new Date().getTime()}.xlsx`)
}

getList()
</script>