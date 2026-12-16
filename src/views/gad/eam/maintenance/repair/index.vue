<script setup lang="ts" name="EamRepair">
/**
 * 设备维修工单
 *
 * - 手工报修与点检异常自动生成的工单统一在此处理
 * - 状态机：PENDING（待维修）→ REPAIRING（维修中）→ COMPLETED（已完结，资产按保管人恢复在用/闲置）
 *   PENDING/REPAIRING 可标记 UNREPAIRABLE（无法修复，资产保持维修中待报废）
 * - 维修状态/来源字典在 sql/ 无种子，按 DDL 枚举使用静态选项；故障类型走 erp_eam_fault_type 字典
 */
import { ElMessageBox } from 'element-plus'
import { checkPermi } from '@/utils/permission'
import type { RepairQuery, RepairRecord } from '@/types/api/gad/eam/maintenance/repair'
import { listRepair, startRepair, unrepairableRepair } from '@/api/gad/eam/maintenance/repair'
import RepairCreateDialog from './components/RepairCreateDialog.vue'
import RepairCompleteDialog from './components/RepairCompleteDialog.vue'
import RepairDetailDrawer from './components/RepairDetailDrawer.vue'

const { proxy } = getCurrentInstance() as any
const { erp_eam_fault_type } = useDict('erp_eam_fault_type')

const repairStatusOptions = [
  { label: '待维修', value: 'PENDING', elTagType: 'warning' },
  { label: '维修中', value: 'REPAIRING', elTagType: 'primary' },
  { label: '已完结', value: 'COMPLETED', elTagType: 'success' },
  { label: '无法修复', value: 'UNREPAIRABLE', elTagType: 'danger' },
]
const sourceOptions = [
  { label: '手工报修', value: 'MANUAL', elTagType: 'info' },
  { label: '点检异常', value: 'INSPECTION', elTagType: 'warning' },
]

const loading = ref(false)
const showSearch = ref(true)
const list = ref<RepairRecord[]>([])
const total = ref(0)
const dateRange = ref<string[]>([])
const createDialogRef = ref()
const completeDialogRef = ref()
const detailDrawerRef = ref()

const query = reactive<RepairQuery>({
  pageNum: 1,
  pageSize: 10,
  repairNo: undefined,
  assetCode: undefined,
  assetName: undefined,
  faultType: undefined,
  repairStatus: undefined,
  sourceType: undefined,
})

function getList() {
  loading.value = true
  listRepair(proxy?.addDateRange({ ...query }, dateRange.value))
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  dateRange.value = []
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleCreate() {
  createDialogRef.value.open()
}

function handleStart(row: RepairRecord) {
  proxy?.$modal
    .confirm(`是否开始维修工单「${row.repairNo}」？`)
    .then(() => startRepair(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已开始维修')
      getList()
    })
    .catch(() => {})
}

function handleDetail(row: RepairRecord) {
  // 双击入口与「详情」按钮同口径：详情含备件/费用查询接口，需 query 权限
  if (!checkPermi(['eam:repair:query'])) return
  detailDrawerRef.value.open(row)
}

function handleComplete(row: RepairRecord) {
  completeDialogRef.value.open(row)
}

function handleUnrepairable(row: RepairRecord) {
  ElMessageBox.prompt('请输入无法修复的原因', `无法修复 - ${row.repairNo}`, {
    inputType: 'textarea',
    inputPlaceholder: '如：主轴损坏，维修成本高于重置价值',
    inputValidator: (value: string) => (value && value.trim() ? true : '原因不能为空'),
  })
    .then(({ value }: { value: string }) =>
      unrepairableRepair(row.id!, { reason: value.trim() }).then(() => {
        proxy?.$modal.msgSuccess('已标记无法修复，资产保持维修中')
        getList()
      }),
    )
    .catch(() => {})
}

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

/** 停机分钟仅在完结/无法修复后才有业务含义；未完结的行恒为 0，展示为 '-' 避免误读为零停机 */
function downtimeText(value?: number, status?: string): string {
  const finished = status === 'COMPLETED' || status === 'UNREPAIRABLE'
  return finished && value != null ? `${value} 分钟` : '-'
}

function canOperate(row: RepairRecord): boolean {
  return row.repairStatus === 'PENDING' || row.repairStatus === 'REPAIRING'
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="维修单号" prop="repairNo">
        <el-input v-model="query.repairNo" placeholder="请输入维修单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="资产编号" prop="assetCode">
        <el-input v-model="query.assetCode" placeholder="请输入资产编号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="资产名称" prop="assetName">
        <el-input v-model="query.assetName" placeholder="请输入资产名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="故障类型" prop="faultType">
        <el-select v-model="query.faultType" placeholder="全部类型" clearable style="width: 130px">
          <el-option v-for="item in erp_eam_fault_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="维修状态" prop="repairStatus">
        <el-select v-model="query.repairStatus" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in repairStatusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="来源" prop="sourceType">
        <el-select v-model="query.sourceType" placeholder="全部来源" clearable style="width: 130px">
          <el-option v-for="item in sourceOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="创建日期">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="-"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleCreate" v-hasPermi="['eam:repair:add']">手工报修</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="维修单号" prop="repairNo" width="170" />
      <el-table-column label="资产编号" prop="assetCode" width="150" />
      <el-table-column label="资产名称" prop="assetName" min-width="140" show-overflow-tooltip />
      <el-table-column label="来源" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="sourceOptions" :value="scope.row.sourceType" />
        </template>
      </el-table-column>
      <el-table-column label="故障类型" width="110" align="center">
        <template #default="scope">
          <dict-tag :options="erp_eam_fault_type" :value="scope.row.faultType" />
        </template>
      </el-table-column>
      <el-table-column label="故障描述" prop="faultDesc" min-width="180" show-overflow-tooltip />
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="repairStatusOptions" :value="scope.row.repairStatus" />
        </template>
      </el-table-column>
      <el-table-column label="停机分钟" width="100" align="right">
        <template #default="scope">{{ downtimeText(scope.row.downtimeMinutes, scope.row.repairStatus) }}</template>
      </el-table-column>
      <el-table-column label="维修人" prop="repairPersonName" width="100" />
      <el-table-column label="维修费用" width="110" align="right">
        <template #default="scope">{{ money(scope.row.repairCost) }}</template>
      </el-table-column>
      <el-table-column label="完成时间" prop="completedTime" width="170" />
      <el-table-column label="操作" align="center" width="320" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['eam:repair:query']">
            详情
          </el-button>
          <el-button
            v-if="scope.row.repairStatus === 'PENDING'"
            link
            type="primary"
            icon="VideoPlay"
            @click="handleStart(scope.row)"
            v-hasPermi="['eam:repair:start']"
          >
            开始维修
          </el-button>
          <el-button
            v-if="canOperate(scope.row)"
            link
            type="success"
            icon="CircleCheck"
            @click="handleComplete(scope.row)"
            v-hasPermi="['eam:repair:complete']"
          >
            完结核验
          </el-button>
          <el-button
            v-if="canOperate(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleUnrepairable(scope.row)"
            v-hasPermi="['eam:repair:unrepairable']"
          >
            无法修复
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      @pagination="getList"
    />

    <RepairCreateDialog ref="createDialogRef" @success="getList" />
    <RepairCompleteDialog ref="completeDialogRef" @success="getList" />
    <RepairDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
