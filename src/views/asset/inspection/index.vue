<script setup lang="ts" name="AssetInspection">
/**
 * 资产点检
 *
 * - 模板 Tab：维护点检模板与检查项（明细整单保存），已被记录引用的模板仅可停用
 * - 记录 Tab：执行点检（异常自动报修）与历史记录查询，详情展示逐项结论
 */
import type {
  AssetInspectionDetail,
  AssetInspectionRecord,
  AssetInspectionRecordQuery,
  AssetInspectionTemplate,
  AssetInspectionTemplateQuery,
} from '@/types/api/asset/inspection'
import { delTemplate, getRecord, listRecord, listTemplate } from '@/api/asset/inspection'
import TemplateDialog from './components/TemplateDialog.vue'
import InspectionExecuteDrawer from './components/InspectionExecuteDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_asset_category, erp_asset_inspection_cycle, erp_asset_inspection_result } = useDict(
  'erp_asset_category',
  'erp_asset_inspection_cycle',
  'erp_asset_inspection_result',
)

const activeTab = ref('template')
const templateDialogRef = ref()
const executeDrawerRef = ref()

// ---------- 模板 Tab ----------
const templateLoading = ref(false)
const showTemplateSearch = ref(true)
const templateList = ref<AssetInspectionTemplate[]>([])
const templateTotal = ref(0)

const templateQuery = reactive<AssetInspectionTemplateQuery>({
  pageNum: 1,
  pageSize: 10,
  templateCode: undefined,
  templateName: undefined,
  assetCategory: undefined,
  status: undefined,
})

// ---------- 记录 Tab ----------
const recordLoading = ref(false)
const showRecordSearch = ref(true)
const recordList = ref<AssetInspectionRecord[]>([])
const recordTotal = ref(0)
const recordDateRange = ref<string[]>([])
const detailVisible = ref(false)
const detail = ref<AssetInspectionDetail>({})
const detailLoading = ref(false)

const recordQuery = reactive<AssetInspectionRecordQuery>({
  pageNum: 1,
  pageSize: 10,
  recordNo: undefined,
  assetCode: undefined,
  overallResult: undefined,
})

function templateStatusLabel(status?: string): string {
  return status === '1' ? '停用' : '正常'
}

function templateStatusTag(status?: string): string {
  return status === '1' ? 'info' : 'success'
}

function getTemplateList() {
  templateLoading.value = true
  listTemplate(templateQuery)
    .then((res) => {
      templateList.value = res.rows || []
      templateTotal.value = res.total || 0
    })
    .finally(() => {
      templateLoading.value = false
    })
}

function handleTemplateQuery() {
  templateQuery.pageNum = 1
  getTemplateList()
}

function resetTemplateQuery() {
  proxy?.resetForm('templateQueryRef')
  handleTemplateQuery()
}

function handleTemplateAdd() {
  templateDialogRef.value.open()
}

function handleTemplateEdit(row: AssetInspectionTemplate) {
  templateDialogRef.value.open(row.id)
}

function handleTemplateDelete(row: AssetInspectionTemplate) {
  proxy?.$modal
    .confirm(`是否确认删除点检模板「${row.templateCode} ${row.templateName}」？已被点检记录引用的模板仅允许停用。`)
    .then(() => delTemplate(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getTemplateList()
    })
    .catch(() => {})
}

// ---------- 记录 Tab ----------
function getRecordList() {
  recordLoading.value = true
  listRecord(proxy?.addDateRange({ ...recordQuery }, recordDateRange.value))
    .then((res) => {
      recordList.value = res.rows || []
      recordTotal.value = res.total || 0
    })
    .finally(() => {
      recordLoading.value = false
    })
}

function handleRecordQuery() {
  recordQuery.pageNum = 1
  getRecordList()
}

function resetRecordQuery() {
  recordDateRange.value = []
  proxy?.resetForm('recordQueryRef')
  handleRecordQuery()
}

function handleExecute() {
  executeDrawerRef.value.open()
}

function handleRecordRefresh() {
  getRecordList()
}

function handleRecordDetail(row: AssetInspectionRecord) {
  detailVisible.value = true
  detail.value = { record: row, details: [] }
  detailLoading.value = true
  getRecord(row.id!)
    .then((res) => {
      detail.value = res.data || { record: row, details: [] }
    })
    .finally(() => {
      detailLoading.value = false
    })
}

getTemplateList()
getRecordList()
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="点检模板" name="template">
        <el-form v-show="showTemplateSearch" ref="templateQueryRef" :model="templateQuery" :inline="true" label-width="82px">
          <el-form-item label="模板编码" prop="templateCode">
            <el-input
              v-model="templateQuery.templateCode"
              placeholder="请输入模板编码"
              clearable
              style="width: 170px"
              @keyup.enter="handleTemplateQuery"
            />
          </el-form-item>
          <el-form-item label="模板名称" prop="templateName">
            <el-input
              v-model="templateQuery.templateName"
              placeholder="请输入模板名称"
              clearable
              style="width: 170px"
              @keyup.enter="handleTemplateQuery"
            />
          </el-form-item>
          <el-form-item label="适用大类" prop="assetCategory">
            <el-select v-model="templateQuery.assetCategory" placeholder="全部大类" clearable style="width: 140px">
              <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态" prop="status">
            <el-select v-model="templateQuery.status" placeholder="全部状态" clearable style="width: 120px">
              <el-option label="正常" value="0" />
              <el-option label="停用" value="1" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleTemplateQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetTemplateQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button
              type="primary"
              plain
              icon="Plus"
              @click="handleTemplateAdd"
              v-hasPermi="['asset:inspectTemplate:add']"
            >
              新增模板
            </el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showTemplateSearch" @queryTable="getTemplateList"></right-toolbar>
        </el-row>

        <el-table v-loading="templateLoading" :data="templateList" @row-dblclick="handleTemplateEdit">
          <el-table-column label="模板编码" prop="templateCode" width="160" />
          <el-table-column label="模板名称" prop="templateName" min-width="180" show-overflow-tooltip />
          <el-table-column label="适用大类" width="110" align="center">
            <template #default="scope">
              <dict-tag :options="erp_asset_category" :value="scope.row.assetCategory" />
            </template>
          </el-table-column>
          <el-table-column label="点检周期" width="110" align="center">
            <template #default="scope">
              <dict-tag :options="erp_asset_inspection_cycle" :value="scope.row.cycleType" />
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center">
            <template #default="scope">
              <el-tag :type="templateStatusTag(scope.row.status)" size="small">
                {{ templateStatusLabel(scope.row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip />
          <el-table-column label="更新人" prop="updateByName" width="110" />
          <el-table-column label="操作" align="center" width="160" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button
                link
                type="primary"
                icon="Edit"
                @click="handleTemplateEdit(scope.row)"
                v-hasPermi="['asset:inspectTemplate:edit']"
              >
                修改
              </el-button>
              <el-button
                link
                type="danger"
                icon="Delete"
                @click="handleTemplateDelete(scope.row)"
                v-hasPermi="['asset:inspectTemplate:remove']"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="templateTotal > 0"
          :total="templateTotal"
          v-model:page="templateQuery.pageNum"
          v-model:limit="templateQuery.pageSize"
          @pagination="getTemplateList"
        />
      </el-tab-pane>

      <el-tab-pane label="点检记录" name="record">
        <el-form v-show="showRecordSearch" ref="recordQueryRef" :model="recordQuery" :inline="true" label-width="82px">
          <el-form-item label="点检单号" prop="recordNo">
            <el-input
              v-model="recordQuery.recordNo"
              placeholder="请输入点检单号"
              clearable
              style="width: 170px"
              @keyup.enter="handleRecordQuery"
            />
          </el-form-item>
          <el-form-item label="资产编号" prop="assetCode">
            <el-input
              v-model="recordQuery.assetCode"
              placeholder="请输入资产编号"
              clearable
              style="width: 170px"
              @keyup.enter="handleRecordQuery"
            />
          </el-form-item>
          <el-form-item label="总判定" prop="overallResult">
            <el-select v-model="recordQuery.overallResult" placeholder="全部判定" clearable style="width: 130px">
              <el-option
                v-for="item in erp_asset_inspection_result"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="点检日期">
            <el-date-picker
              v-model="recordDateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="-"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              style="width: 240px"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="handleRecordQuery">搜索</el-button>
            <el-button icon="Refresh" @click="resetRecordQuery">重置</el-button>
          </el-form-item>
        </el-form>

        <el-row :gutter="10" class="mb8">
          <el-col :span="1.5">
            <el-button
              type="primary"
              plain
              icon="Finished"
              @click="handleExecute"
              v-hasPermi="['asset:inspectRecord:add']"
            >
              执行点检
            </el-button>
          </el-col>
          <right-toolbar v-model:showSearch="showRecordSearch" @queryTable="getRecordList"></right-toolbar>
        </el-row>

        <el-table v-loading="recordLoading" :data="recordList">
          <el-table-column label="点检单号" prop="recordNo" width="170" />
          <el-table-column label="资产编号" prop="assetCode" width="150" />
          <el-table-column label="资产名称" prop="assetName" min-width="160" show-overflow-tooltip />
          <el-table-column label="点检人" prop="inspectorName" width="100" />
          <el-table-column label="点检时间" prop="inspectTime" width="170" />
          <el-table-column label="总判定" width="90" align="center">
            <template #default="scope">
              <dict-tag :options="erp_asset_inspection_result" :value="scope.row.overallResult" />
            </template>
          </el-table-column>
          <el-table-column label="自动报修" width="100" align="center">
            <template #default="scope">
              <el-tag v-if="scope.row.triggeredRepairId" type="warning" size="small">已生成</el-tag>
              <span v-else class="muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" align="center" width="90" fixed="right" class-name="small-padding fixed-width">
            <template #default="scope">
              <el-button
                link
                type="primary"
                icon="View"
                @click="handleRecordDetail(scope.row)"
                v-hasPermi="['asset:inspectRecord:query']"
              >
                详情
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <pagination
          v-show="recordTotal > 0"
          :total="recordTotal"
          v-model:page="recordQuery.pageNum"
          v-model:limit="recordQuery.pageSize"
          @pagination="getRecordList"
        />
      </el-tab-pane>
    </el-tabs>

    <TemplateDialog ref="templateDialogRef" @success="getTemplateList" />
    <InspectionExecuteDrawer ref="executeDrawerRef" @success="handleRecordRefresh" />

    <el-dialog v-model="detailVisible" title="点检记录详情" width="760px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="点检单号">{{ detail.record?.recordNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="总判定">
            <dict-tag :options="erp_asset_inspection_result" :value="detail.record?.overallResult" />
          </el-descriptions-item>
          <el-descriptions-item label="资产编号">{{ detail.record?.assetCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="资产名称">{{ detail.record?.assetName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="点检人">{{ detail.record?.inspectorName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="点检时间">{{ detail.record?.inspectTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="自动报修" :span="2">
            {{ detail.record?.triggeredRepairId ? `已生成维修工单（${detail.record.triggeredRepairId}）` : '无' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="section-title">检查项结论</div>
        <el-table :data="detail.details || []" border size="small">
          <el-table-column label="检查项" prop="itemName" min-width="160" show-overflow-tooltip />
          <el-table-column label="实测值" prop="measuredVal" width="110" align="right" />
          <el-table-column label="结论" width="90" align="center">
            <template #default="scope">
              <el-tag :type="scope.row.checkResult === 'ABNORMAL' ? 'danger' : 'success'" size="small">
                {{ scope.row.checkResult === 'ABNORMAL' ? '异常' : '正常' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="异常描述" prop="abnormalDesc" min-width="200" show-overflow-tooltip />
        </el-table>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.section-title {
  margin: 18px 0 8px;
  font-weight: 600;
  font-size: 14px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
.muted {
  color: #c0c4cc;
}
</style>
