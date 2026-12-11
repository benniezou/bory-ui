<script setup lang="ts" name="QmsStandardSampling">
/**
 * 抽样方案
 *
 * - 规则集按批量区间匹配：区间闭区间、不允许重叠、无上限规则必须为最后一条、Re > Ac
 * - 已发布方案不可修改，调整需基于新版本；任务创建时快照命中规则
 */
import type { QmsSamplingPlan, QmsSamplingPreview, QmsSamplingQueryParams, QmsSamplingRule } from '@/types/api/qms'
import {
  addSampling,
  delSampling,
  getSampling,
  listSampling,
  newSamplingVersion,
  obsoleteSampling,
  previewSampling,
  publishSampling,
  updateSampling
} from '@/api/qms/sampling'

const { proxy } = getCurrentInstance()
const { qms_plan_status, qms_sampling_mode } = useDict('qms_plan_status', 'qms_sampling_mode')

const list = ref<QmsSamplingPlan[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  samplingCode: undefined,
  samplingName: undefined,
  status: undefined
} as QmsSamplingQueryParams)

function getList() {
  loading.value = true
  listSampling(query)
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
  handleQuery()
}

/* ---------- 编辑 ---------- */
const open = ref(false)
const editRef = ref()
const title = ref('')
const form = reactive<QmsSamplingPlan>({ versionNo: 1, status: 'DRAFT' })
const rules = ref<QmsSamplingRule[]>([])
const editRules = {
  samplingCode: [{ required: true, message: '请输入方案编码', trigger: 'blur' }],
  samplingName: [{ required: true, message: '请输入方案名称', trigger: 'blur' }]
}

function reset() {
  Object.assign(form, {
    id: undefined,
    samplingCode: undefined,
    samplingName: undefined,
    versionNo: 1,
    samplingBasis: undefined,
    description: undefined,
    status: 'DRAFT',
    effectiveFrom: undefined,
    effectiveTo: undefined
  })
  rules.value = []
}

function defaultRule(index: number): QmsSamplingRule {
  return {
    ruleNo: `R${index + 1}`,
    lotQtyMin: index === 0 ? 1 : undefined,
    lotQtyMax: undefined,
    sampleSizeMode: 'FIXED',
    sampleSizeValue: 5,
    minSampleQty: 1,
    maxSampleQty: undefined,
    acceptQty: 0,
    rejectQty: 1,
    sortNo: index + 1
  }
}

function handleAdd() {
  reset()
  title.value = '新增抽样方案'
  open.value = true
  addRule()
}

function handleUpdate(row: QmsSamplingPlan) {
  reset()
  getSampling(row.id!).then((res) => {
    Object.assign(form, res.data!.plan)
    rules.value = res.data!.rules || []
    title.value = `修改抽样方案 v${res.data!.plan.versionNo}`
    open.value = true
  })
}

function addRule() {
  rules.value.push(defaultRule(rules.value.length))
}

function removeRule(index: number) {
  rules.value.splice(index, 1)
}

function submitForm() {
  editRef.value.validate((valid: boolean) => {
    if (!valid) return
    if (rules.value.length === 0) {
      proxy.$modal.msgWarning('至少配置一条抽样规则')
      return
    }
    const payload = { plan: { ...form }, rules: rules.value.map((r: QmsSamplingRule) => ({ ...r })) }
    const fn = form.id ? updateSampling(form.id, payload) : addSampling(payload)
    fn.then(() => {
      proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
      open.value = false
      getList()
    })
  })
}

/* ---------- 状态流转 ---------- */
function handlePublish(row: QmsSamplingPlan) {
  proxy.$modal
    .confirm(`发布后方案不可修改，是否发布「${row.samplingName}」v${row.versionNo}？`)
    .then(() => publishSampling(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已发布')
      getList()
    })
    .catch(() => {})
}

function handleObsolete(row: QmsSamplingPlan) {
  proxy.$modal
    .confirm(`是否停用「${row.samplingName}」v${row.versionNo}？停用后不再参与任务匹配。`)
    .then(() => obsoleteSampling(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已停用')
      getList()
    })
    .catch(() => {})
}

function handleNewVersion(row: QmsSamplingPlan) {
  newSamplingVersion(row.id!).then(() => {
    proxy.$modal.msgSuccess('已创建新版本草稿')
    getList()
  })
}

function handleDelete(row: QmsSamplingPlan) {
  proxy.$modal
    .confirm(`是否删除草稿「${row.samplingName}」v${row.versionNo}？`)
    .then(() => delSampling(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

/* ---------- 试算 ---------- */
const previewVisible = ref(false)
const previewLotQty = ref(1000)
const previewResult = ref<QmsSamplingPreview>()
const previewTarget = ref<QmsSamplingPlan>()

function openPreview(row: QmsSamplingPlan) {
  previewTarget.value = row
  previewResult.value = undefined
  previewLotQty.value = 1000
  previewVisible.value = true
}

function doPreview() {
  previewSampling(previewTarget.value!.id!, previewLotQty.value).then((res) => {
    previewResult.value = res.data
  })
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch">
      <el-form-item label="方案编码" prop="samplingCode">
        <el-input v-model="query.samplingCode" placeholder="方案编码" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="方案名称" prop="samplingName">
        <el-input v-model="query.samplingName" placeholder="方案名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_plan_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:sampling:add']" @click="handleAdd">新增方案</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="samplingCode" label="方案编码" width="150" />
      <el-table-column prop="samplingName" label="方案名称" min-width="180" show-overflow-tooltip />
      <el-table-column prop="versionNo" label="版本" width="70" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_plan_status" :value="row.status" />
        </template>
      </el-table-column>
      <el-table-column prop="samplingBasis" label="抽样依据" min-width="140" show-overflow-tooltip />
      <el-table-column prop="effectiveFrom" label="生效日期" width="110" />
      <el-table-column prop="publishedAt" label="发布时间" width="155" />
      <el-table-column label="操作" width="260" fixed="right" align="center">
        <template #default="{ row }">
          <el-button v-if="row.status === 'DRAFT'" link type="primary" v-hasPermi="['qms:sampling:edit']" @click="handleUpdate(row)">编辑</el-button>
          <el-button v-if="row.status === 'DRAFT'" link type="success" v-hasPermi="['qms:sampling:publish']" @click="handlePublish(row)">发布</el-button>
          <el-button v-if="row.status === 'PUBLISHED'" link type="warning" v-hasPermi="['qms:sampling:edit']" @click="handleObsolete(row)">停用</el-button>
          <el-button v-if="row.status !== 'DRAFT'" link type="primary" v-hasPermi="['qms:sampling:add']" @click="handleNewVersion(row)">新版本</el-button>
          <el-button v-if="row.status === 'DRAFT'" link type="danger" v-hasPermi="['qms:sampling:remove']" @click="handleDelete(row)">删除</el-button>
          <el-button v-if="row.status === 'PUBLISHED'" link type="primary" @click="openPreview(row)">试算</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 编辑 -->
    <el-dialog v-model="open" :title="title" width="1000px" append-to-body>
      <el-form ref="editRef" :model="form" :rules="editRules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="方案编码" prop="samplingCode">
              <el-input v-model="form.samplingCode" placeholder="如 SPL-AQL-01" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="方案名称" prop="samplingName">
              <el-input v-model="form.samplingName" placeholder="方案名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="抽样依据">
              <el-input v-model="form.samplingBasis" placeholder="如 GB/T 2828.1" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="生效日期">
              <el-date-picker v-model="form.effectiveFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="失效日期">
              <el-date-picker v-model="form.effectiveTo" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="说明">
              <el-input v-model="form.description" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div class="qm-section-head">
        <span class="qm-section-title">抽样规则（按批量闭区间匹配，禁止重叠）</span>
        <el-button size="small" type="primary" plain icon="Plus" @click="addRule">添加规则</el-button>
      </div>
      <el-table :data="rules" border size="small">
        <el-table-column label="规则号" width="90">
          <template #default="{ row }">
            <el-input v-model="row.ruleNo" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="批量下限" width="110">
          <template #default="{ row }">
            <el-input-number v-model="row.lotQtyMin" :controls="false" :min="0" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="批量上限" width="110">
          <template #default="{ row }">
            <el-input-number v-model="row.lotQtyMax" :controls="false" :min="0" size="small" style="width: 100%" placeholder="空=∞" />
          </template>
        </el-table-column>
        <el-table-column label="模式" width="110">
          <template #default="{ row }">
            <el-select v-model="row.sampleSizeMode" size="small">
              <el-option v-for="d in qms_sampling_mode" :key="d.value" :label="d.label" :value="d.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="模式值" width="100">
          <template #default="{ row }">
            <el-input-number v-model="row.sampleSizeValue" :controls="false" :min="0" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="最小样本" width="95">
          <template #default="{ row }">
            <el-input-number v-model="row.minSampleQty" :controls="false" :min="1" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="最大样本" width="95">
          <template #default="{ row }">
            <el-input-number v-model="row.maxSampleQty" :controls="false" :min="1" size="small" style="width: 100%" placeholder="空=∞" />
          </template>
        </el-table-column>
        <el-table-column label="Ac" width="70">
          <template #default="{ row }">
            <el-input-number v-model="row.acceptQty" :controls="false" :min="0" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="Re" width="70">
          <template #default="{ row }">
            <el-input-number v-model="row.rejectQty" :controls="false" :min="1" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="AQL" width="90">
          <template #default="{ row }">
            <el-input v-model="row.aqlLevel" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="" width="60" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" @click="removeRule($index)" />
          </template>
        </el-table-column>
      </el-table>

      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" @click="submitForm">保 存</el-button>
      </template>
    </el-dialog>

    <!-- 试算 -->
    <el-dialog v-model="previewVisible" title="样本量试算" width="420px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="待检批量">
          <el-input-number v-model="previewLotQty" :min="1" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="">
          <el-button type="primary" @click="doPreview">计 算</el-button>
        </el-form-item>
        <el-form-item v-if="previewResult" label="结果">
          <div class="qm-preview">
            <div>命中规则：{{ previewResult.ruleNo }}（{{ previewResult.samplingMode }}）</div>
            <div>样本数：<b>{{ previewResult.sampleQty }}</b></div>
            <div>Ac = {{ previewResult.acceptQty }} / Re = {{ previewResult.rejectQty }}</div>
          </div>
        </el-form-item>
      </el-form>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 10px;
}
.qm-section-title {
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-preview {
  line-height: 1.9;
  font-size: 13px;
}
</style>
