<template>
  <div class="app-container">
    <!-- ==================== 查询条件 ==================== -->
    <div class="erp-panel" v-show="showSearch">
      <SearchPanel
        :columns="2"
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
      </SearchPanel>
    </div>

    <!-- ==================== 工具条 + 表格 ==================== -->
    <div class="erp-panel erp-panel--table">
      <div class="erp-toolbar">
        <span class="hint">当前在线会话 <b>{{ total }}</b> 个</span>
        <div class="right">
          <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
        </div>
      </div>

      <DataTable
        :columns="columns"
        :data="pagedList"
        :loading="loading"
        :operation-width="80"
      >
        <template #operation="{ row }">
          <el-button
            link
            type="primary"
            icon="Delete"
            @click="handleForceLogout(row)"
            v-hasPermi="['monitor:online:forceLogout']"
          >强退</el-button>
        </template>
      </DataTable>

      <div class="erp-table-foot" v-show="total > 0">
        <pagination
          :total="total"
          v-model:page="pageNum"
          v-model:limit="pageSize"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="Online">
import SearchPanel from '@/components/SearchPanel/index.vue'
import DataTable from '@/components/DataTable/index.vue'
import { forceLogout, list as initData } from "@/api/monitor/online"
import { parseTime } from '@/utils/ruoyi'
import type { SysUserOnline, OnlineQueryParams } from '@/types/api/monitor/online'
import type { ErpColumn } from '@/components/DataTable/types'

const { proxy } = getCurrentInstance()

const onlineList = ref<SysUserOnline[]>([])
const loading = ref<boolean>(true)
const showSearch = ref<boolean>(true)
const total = ref<number>(0)
const pageNum = ref<number>(1)
const pageSize = ref<number>(10)

const queryParams = ref<OnlineQueryParams>({
  ipaddr: undefined,
  userName: undefined
})

// 在线会话接口返回全量列表，这里仍按页切片展示
const pagedList = computed(() =>
  onlineList.value.slice((pageNum.value - 1) * pageSize.value, pageNum.value * pageSize.value)
)

/** 列配置：序号按分页续号，会话编号支持悬停复制 */
const columns = computed<ErpColumn<SysUserOnline>[]>(() => [
  {
    prop: 'index',
    label: '序号',
    width: 60,
    type: 'index',
    indexBase: (pageNum.value - 1) * pageSize.value
  },
  { prop: 'tokenId', label: '会话编号', minWidth: 200, type: 'code' },
  { prop: 'userName', label: '登录名称', width: 120 },
  { prop: 'deptName', label: '所属部门', minWidth: 140 },
  { prop: 'ipaddr', label: '主机', width: 130 },
  { prop: 'loginLocation', label: '登录地点', minWidth: 140 },
  { prop: 'os', label: '操作系统', width: 130 },
  { prop: 'browser', label: '浏览器', width: 130 },
  {
    prop: 'loginTime',
    label: '登录时间',
    width: 170,
    align: 'center',
    formatter: (value: any) => (value ? parseTime(value) || '—' : '—')
  }
])

/** 查询在线用户列表 */
function getList() {
  loading.value = true
  initData(queryParams.value).then(response => {
    onlineList.value = response.rows
    total.value = response.total
  }).finally(() => {
    loading.value = false
  })
}

/** 搜索按钮操作 */
function handleQuery() {
  pageNum.value = 1
  getList()
}

/** 重置按钮操作 */
function resetQuery() {
  Object.assign(queryParams.value, {
    ipaddr: undefined,
    userName: undefined
  })
  handleQuery()
}

/** 强退按钮操作 */
function handleForceLogout(row: SysUserOnline) {
  proxy!.$modal.confirm('是否确认强退名称为"' + row.userName + '"的用户?').then(function () {
    return forceLogout(row.tokenId!)
  }).then(() => {
    getList()
    proxy!.$modal.msgSuccess("删除成功")
  }).catch(() => {})
}

getList()
</script>