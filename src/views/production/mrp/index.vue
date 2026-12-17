<script setup lang="ts" name="ProductionMrp">
/**
 * MRP 采购建议页
 *
 * - 运算入口在 MRP 计划页（按计划发起、有批次留痕），本页只处理建议的忽略与转采购
 * - 勾选 OPEN 建议可合并转成一张草稿采购申请（后续审批与转单在采购模块完成）
 * - 忽略仅 OPEN 可行，忽略后该建议不再参与下一次净需求扣减
 * - 从计划页批次历史跳转时带 planRunId，只展示该批次产生的建议（历史建议 plan_run_id 为空，不受影响）
 */
import type { MrpPurchaseSuggestion } from '@/types/api/production/mrp'
import { ignoreSuggestion, listSuggestion } from '@/api/production/mrp'
import MrpConvertDialog from './MrpConvertDialog.vue'

const { proxy } = getCurrentInstance()
const route = useRoute()
const { erp_mrp_status } = useDict('erp_mrp_status')

const list = ref<MrpPurchaseSuggestion[]>([])
const loading = ref(false)
const showSearch = ref(true)
const total = ref(0)
const selection = ref<MrpPurchaseSuggestion[]>([])
const convertRef = ref<InstanceType<typeof MrpConvertDialog>>()

/** 只有待转采购（OPEN）的建议可以转单或忽略 */
function isOpen(row: MrpPurchaseSuggestion) {
  return row.status === 'OPEN'
}

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  suggestionNo: undefined,
  materialCode: undefined,
  sourceMoNo: undefined,
  status: 'OPEN',
  planRunId: (route.query.planRunId as string) || undefined,
} as Record<string, any>)

function getList() {
  loading.value = true
  listSuggestion(query)
    .then((res) => {
      list.value = res.rows
      total.value = res.total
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
  proxy.resetForm('queryRef')
  query.status = 'OPEN'
  query.planRunId = undefined
  handleQuery()
}

/** 清除批次过滤，回到全部 OPEN 建议 */
function clearPlanRunFilter() {
  query.planRunId = undefined
  handleQuery()
}

function handleIgnore(row: MrpPurchaseSuggestion) {
  proxy.$modal
    .confirm(`是否确认忽略建议「${row.suggestionNo}」（${row.materialCode} 缺口 ${row.shortageQty} ${row.baseUom || ''}）？忽略后不再参与净需求扣减。`)
    .then(() => ignoreSuggestion(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已忽略')
      getList()
    })
    .catch(() => {})
}

function handleSelectionChange(rows: MrpPurchaseSuggestion[]) {
  selection.value = rows
}

function handleConvert() {
  if (!selection.value.length) {
    proxy.$modal.msgWarning('请先勾选待转采购的采购建议')
    return
  }
  convertRef.value?.open(selection.value)
}

getList()
</script>

<template>
  <div class="app-container">
    <el-alert
      v-if="query.planRunId"
      type="info"
      :closable="false"
      show-icon
      class="mb8"
      title="当前仅显示指定运算批次产生的采购建议"
    >
      <template #default>
        批次ID：{{ query.planRunId }}
        <el-button link type="primary" @click="clearPlanRunFilter">查看全部建议</el-button>
      </template>
    </el-alert>

    <el-form :model="query" ref="queryRef" :inline="true" v-show="showSearch" label-width="80px">
      <el-form-item label="建议号" prop="suggestionNo">
        <el-input v-model="query.suggestionNo" placeholder="请输入建议号" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="物料编码" prop="materialCode">
        <el-input v-model="query.materialCode" placeholder="请输入物料编码" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="来源工单" prop="sourceMoNo">
        <el-input v-model="query.sourceMoNo" placeholder="请输入来源工单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_mrp_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="ShoppingCart" :disabled="!selection.length" @click="handleConvert" v-hasPermi="['production:mrp:convert']">
          转采购申请{{ selection.length ? `（${selection.length}）` : '' }}
        </el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" border @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="50" align="center" :selectable="isOpen" />
      <el-table-column label="建议号" prop="suggestionNo" width="170" />
      <el-table-column label="物料编码" prop="materialCode" width="140" />
      <el-table-column label="物料名称" prop="materialName" min-width="160" show-overflow-tooltip />
      <el-table-column label="单位" prop="baseUom" width="70" align="center" />
      <el-table-column label="毛需求" prop="grossReqQty" width="110" align="right" />
      <el-table-column label="即时可用" prop="availableStockQty" width="110" align="right" />
      <el-table-column label="净缺口" prop="shortageQty" width="110" align="right">
        <template #default="scope">
          <span class="mrp-shortage">{{ scope.row.shortageQty }}</span>
        </template>
      </el-table-column>
      <el-table-column label="需求日期" prop="requiredDate" width="120" align="center" />
      <el-table-column label="来源工单" prop="sourceMoNo" width="160">
        <template #default="scope">{{ scope.row.sourceMoNo || '全量运算' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mrp_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="采购申请号" prop="requisitionNo" width="160">
        <template #default="scope">{{ scope.row.requisitionNo || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" align="center" width="110" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button
            v-if="isOpen(scope.row)"
            link
            type="danger"
            icon="CircleClose"
            @click="handleIgnore(scope.row)"
            v-hasPermi="['production:mrp:ignore']"
          >
            忽略
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="query.pageNum" v-model:limit="query.pageSize" @pagination="getList" />

    <mrp-convert-dialog ref="convertRef" @success="getList" />
  </div>
</template>

<style scoped>
.mrp-shortage {
  color: var(--el-color-danger);
  font-weight: 600;
}
</style>
