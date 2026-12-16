<script setup lang="ts" name="ToolingUsage">
/**
 * 生产使用页
 *
 * - 查询：使用单号模糊，类型/状态精确；分页走 TableDataInfo 约定
 * - 行内展示模具/物料/工单号快照（后端 VO 批量回填，不渲染雪花 ID）
 * - 上模走 StartUsageDialog（唯一入口 POST /tooling/usage/start）
 * - USING 记录可下模：FinishUsageDialog 展示系统自动值/车间确认值，
 *   提交 POST /tooling/usage/finish（重复提交幂等）；冲销属于 008
 */
import type { MoldUsage, MoldUsageQuery } from '@/types/api/mes/tooling/lifecycle/usage'
import { listUsage } from '@/api/mes/tooling/lifecycle/usage'
import StartUsageDialog from './components/StartUsageDialog.vue'
import FinishUsageDialog from './components/FinishUsageDialog.vue'

const { proxy } = getCurrentInstance()
const { erp_mold_usage_type, erp_mold_usage_status } = useDict('erp_mold_usage_type', 'erp_mold_usage_status')

const loading = ref(false)
const showSearch = ref(true)
const list = ref<MoldUsage[]>([])
const total = ref(0)
const startDialogRef = ref()
const finishDialogRef = ref()

const query = reactive<MoldUsageQuery>({
  pageNum: 1,
  pageSize: 10,
  usageNo: undefined,
  usageType: undefined,
  status: undefined,
})

function getList() {
  loading.value = true
  listUsage(query)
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
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleStart() {
  startDialogRef.value.open()
}

function handleFinish(row: MoldUsage) {
  finishDialogRef.value.open(row)
}

function num(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="使用单号" prop="usageNo">
        <el-input
          v-model="query.usageNo"
          placeholder="单号模糊查询"
          clearable
          style="width: 180px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="使用类型" prop="usageType">
        <el-select v-model="query.usageType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="item in erp_mold_usage_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="item in erp_mold_usage_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleStart" v-hasPermi="['tooling:usage:start']">
          上模
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column label="使用单号" prop="usageNo" width="170" />
      <el-table-column label="模具" min-width="180" show-overflow-tooltip>
        <template #default="scope">
          <span v-if="scope.row.moldCode">{{ scope.row.moldCode }} {{ scope.row.moldName || '' }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mold_usage_type" :value="scope.row.usageType" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mold_usage_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="工单号" width="170">
        <template #default="scope">{{ scope.row.productionOrderNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="产出物料" min-width="170" show-overflow-tooltip>
        <template #default="scope">
          <span v-if="scope.row.materialCode">{{ scope.row.materialCode }} {{ scope.row.materialName || '' }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="开始时间" prop="startTime" width="160" align="center" />
      <el-table-column label="结束时间" width="160" align="center">
        <template #default="scope">{{ scope.row.endTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="寿命消耗" width="110" align="right">
        <template #default="scope">{{ num(scope.row.lifeConsumption) }}</template>
      </el-table-column>
      <el-table-column label="操作人" prop="operatorName" width="110" />
      <el-table-column label="备注" prop="remark" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="90" align="center" fixed="right">
        <template #default="scope">
          <el-button
            v-if="scope.row.status === 'USING'"
            link
            type="primary"
            v-hasPermi="['tooling:usage:finish']"
            @click="handleFinish(scope.row)"
          >
            下模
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

    <StartUsageDialog ref="startDialogRef" @success="getList" />
    <FinishUsageDialog ref="finishDialogRef" @success="getList" />
  </div>
</template>
