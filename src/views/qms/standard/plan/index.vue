<script setup lang="ts" name="QmsStandardPlan">
/**
 * 检验方案
 *
 * - 方案 = 主表 + 适用范围（物料/产品/工序/供应商/设备，具体优先于通配）+ 检验项目配置
 * - 已发布方案不可修改；调整走新版本；任务创建按适用范围匹配并快照
 */
import type {
  QmsInspectionItem,
  QmsInspectionPlan,
  QmsInspectionPlanItem,
  QmsInspectionPlanScope,
  QmsPlanQueryParams,
  QmsPlanSaveDTO,
  QmsSamplingPlan
} from '@/types/api/qms'
import {
  addPlan,
  delPlan,
  getPlan,
  listPlan,
  newPlanVersion,
  obsoletePlan,
  publishPlan,
  updatePlan
} from '@/api/qms/plan'
import { itemOptions } from '@/api/qms/master'
import { publishedSampling } from '@/api/qms/sampling'

const { proxy } = getCurrentInstance()
const {
  qms_plan_status,
  qms_inspection_type,
  qms_trigger_mode,
  qms_scope_type,
  qms_judgement_type,
  qms_data_type
} = useDict(
  'qms_plan_status',
  'qms_inspection_type',
  'qms_trigger_mode',
  'qms_scope_type',
  'qms_judgement_type',
  'qms_data_type'
)

const list = ref<QmsInspectionPlan[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  planCode: undefined,
  planName: undefined,
  inspectionType: undefined,
  status: undefined
} as QmsPlanQueryParams)

function getList() {
  loading.value = true
  listPlan(query)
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
const form = reactive<QmsInspectionPlan>({ versionNo: 1, status: 'DRAFT', inspectionType: 'IQC', triggerMode: 'MANUAL' })
const scopes = ref<QmsInspectionPlanScope[]>([])
const items = ref<QmsInspectionPlanItem[]>([])
const masterItems = ref<QmsInspectionItem[]>([])
const samplingPlans = ref<QmsSamplingPlan[]>([])
const editRules = {
  planCode: [{ required: true, message: '请输入方案编码', trigger: 'blur' }],
  planName: [{ required: true, message: '请输入方案名称', trigger: 'blur' }],
  inspectionType: [{ required: true, message: '请选择检验类型', trigger: 'change' }]
}

function reset() {
  Object.assign(form, {
    id: undefined,
    planCode: undefined,
    planName: undefined,
    versionNo: 1,
    inspectionType: 'IQC',
    triggerMode: 'MANUAL',
    description: undefined,
    status: 'DRAFT',
    effectiveFrom: undefined,
    effectiveTo: undefined
  })
  scopes.value = []
  items.value = []
}

function loadRefs() {
  if (masterItems.value.length === 0) {
    itemOptions().then((res) => {
      masterItems.value = res.data || []
    })
  }
  if (samplingPlans.value.length === 0) {
    publishedSampling().then((res) => {
      samplingPlans.value = res.data || []
    })
  }
}

function handleAdd() {
  reset()
  loadRefs()
  title.value = '新增检验方案'
  open.value = true
}

function handleUpdate(row: QmsInspectionPlan) {
  reset()
  loadRefs()
  getPlan(row.id!).then((res) => {
    Object.assign(form, res.data!.plan)
    scopes.value = res.data!.scopes || []
    items.value = res.data!.items || []
    title.value = `修改检验方案 v${res.data!.plan.versionNo}`
    open.value = true
  })
}

/* ---------- 范围 ---------- */
function addScope() {
  scopes.value.push({ scopeType: 'MATERIAL', scopeRefId: undefined, priorityNo: scopes.value.length + 1 } as QmsInspectionPlanScope)
}

function removeScope(index: number) {
  scopes.value.splice(index, 1)
}

/* ---------- 项目 ---------- */
const itemPickVisible = ref(false)
const itemPickId = ref<string>()

function openPickItem() {
  itemPickId.value = undefined
  itemPickVisible.value = true
}

function confirmPickItem() {
  const master = masterItems.value.find((m: QmsInspectionItem) => m.id === itemPickId.value)
  if (!master) {
    proxy.$modal.msgWarning('请选择检验项目')
    return
  }
  items.value.push({
    inspectionItemId: master.id,
    itemCodeSnapshot: master.itemCode,
    itemNameSnapshot: master.itemName,
    dataType: master.dataType,
    judgementType: master.dataType === 'TEXT' ? 'TEXT' : 'RANGE',
    standardText: undefined,
    targetValue: undefined,
    lowerLimit: undefined,
    upperLimit: undefined,
    unitCode: master.defaultUnit,
    inspectionMethod: master.defaultMethod,
    requiredFlag: 1,
    allowNa: 0,
    sortNo: items.value.length + 1
  })
  itemPickVisible.value = false
}

function removeItem(index: number) {
  items.value.splice(index, 1)
}

/* ---------- 选项配置 ---------- */
const optionVisible = ref(false)
const optionRows = ref<Array<{ value: string; label: string; pass: boolean }>>([])
const optionTarget = ref<QmsInspectionPlanItem>()

function openOptions(row: QmsInspectionPlanItem) {
  optionTarget.value = row
  optionRows.value = []
  try {
    const parsed = row.optionValuesJson ? JSON.parse(row.optionValuesJson) : []
    if (Array.isArray(parsed)) {
      optionRows.value = parsed.map((o: any) => ({ value: String(o.value ?? ''), label: String(o.label ?? ''), pass: !!o.pass }))
    }
  } catch {
    optionRows.value = []
  }
  if (optionRows.value.length === 0) {
    optionRows.value.push({ value: 'OK', label: '合格', pass: true })
    optionRows.value.push({ value: 'NG', label: '不合格', pass: false })
  }
  optionVisible.value = true
}

function saveOptions() {
  if (optionRows.value.some((o: { value: string; label: string; pass: boolean }) => !o.value || !o.label)) {
    proxy.$modal.msgWarning('选项值与标签不能为空')
    return
  }
  optionTarget.value!.optionValuesJson = JSON.stringify(optionRows.value)
  optionVisible.value = false
}

/* ---------- 保存 ---------- */
function submitForm() {
  editRef.value.validate((valid: boolean) => {
    if (!valid) return
    if (items.value.length === 0) {
      proxy.$modal.msgWarning('至少添加一个检验项目')
      return
    }
    const payload: QmsPlanSaveDTO = {
      plan: { ...form },
      scopes: scopes.value.map((s: QmsInspectionPlanScope) => ({ ...s })),
      items: items.value.map((i: QmsInspectionPlanItem) => ({ ...i }))
    }
    const fn = form.id ? updatePlan(form.id, payload) : addPlan(payload)
    fn.then(() => {
      proxy.$modal.msgSuccess(form.id ? '修改成功' : '新增成功')
      open.value = false
      getList()
    })
  })
}

/* ---------- 状态流转 ---------- */
function handlePublish(row: QmsInspectionPlan) {
  proxy.$modal
    .confirm(`发布后方案不可修改，是否发布「${row.planName}」v${row.versionNo}？`)
    .then(() => publishPlan(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已发布')
      getList()
    })
    .catch(() => {})
}

function handleObsolete(row: QmsInspectionPlan) {
  proxy.$modal
    .confirm(`是否停用「${row.planName}」v${row.versionNo}？`)
    .then(() => obsoletePlan(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('已停用')
      getList()
    })
    .catch(() => {})
}

function handleNewVersion(row: QmsInspectionPlan) {
  newPlanVersion(row.id!).then(() => {
    proxy.$modal.msgSuccess('已创建新版本草稿')
    getList()
  })
}

function handleDelete(row: QmsInspectionPlan) {
  proxy.$modal
    .confirm(`是否删除草稿「${row.planName}」v${row.versionNo}？`)
    .then(() => delPlan(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

getList()
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch">
      <el-form-item label="方案编码" prop="planCode">
        <el-input v-model="query.planCode" placeholder="方案编码" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="方案名称" prop="planName">
        <el-input v-model="query.planName" placeholder="方案名称" clearable style="width: 150px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="检验类型" prop="inspectionType">
        <el-select v-model="query.inspectionType" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_inspection_type" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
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
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:plan:add']" @click="handleAdd">新增方案</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="planCode" label="方案编码" width="150" />
      <el-table-column prop="planName" label="方案名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="检验类型" width="90" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_inspection_type" :value="row.inspectionType" />
        </template>
      </el-table-column>
      <el-table-column label="触发方式" width="100">
        <template #default="{ row }">
          <dict-tag :options="qms_trigger_mode" :value="row.triggerMode" />
        </template>
      </el-table-column>
      <el-table-column prop="versionNo" label="版本" width="70" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_plan_status" :value="row.status" />
        </template>
      </el-table-column>
      <el-table-column prop="effectiveFrom" label="生效日期" width="110" />
      <el-table-column prop="publishedAt" label="发布时间" width="155" />
      <el-table-column label="操作" width="240" fixed="right" align="center">
        <template #default="{ row }">
          <el-button v-if="row.status === 'DRAFT'" link type="primary" v-hasPermi="['qms:plan:edit']" @click="handleUpdate(row)">编辑</el-button>
          <el-button v-if="row.status === 'DRAFT'" link type="success" v-hasPermi="['qms:plan:publish']" @click="handlePublish(row)">发布</el-button>
          <el-button v-if="row.status === 'PUBLISHED'" link type="warning" v-hasPermi="['qms:plan:edit']" @click="handleObsolete(row)">停用</el-button>
          <el-button v-if="row.status !== 'DRAFT'" link type="primary" v-hasPermi="['qms:plan:add']" @click="handleNewVersion(row)">新版本</el-button>
          <el-button v-if="row.status === 'DRAFT'" link type="danger" v-hasPermi="['qms:plan:remove']" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 编辑 -->
    <el-dialog v-model="open" :title="title" width="1080px" append-to-body>
      <el-form ref="editRef" :model="form" :rules="editRules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="方案编码" prop="planCode">
              <el-input v-model="form.planCode" placeholder="如 IPQC-STD-01" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="方案名称" prop="planName">
              <el-input v-model="form.planName" placeholder="方案名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="检验类型" prop="inspectionType">
              <el-select v-model="form.inspectionType" style="width: 100%">
                <el-option v-for="d in qms_inspection_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="触发方式">
              <el-select v-model="form.triggerMode" style="width: 100%">
                <el-option v-for="d in qms_trigger_mode" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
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
        <span class="qm-section-title">适用范围（具体对象优先于通配，priority 小者优先）</span>
        <el-button size="small" type="primary" plain icon="Plus" @click="addScope">添加范围</el-button>
      </div>
      <el-table :data="scopes" border size="small">
        <el-table-column label="范围类型" width="180">
          <template #default="{ row }">
            <el-select v-model="row.scopeType" size="small">
              <el-option v-for="d in qms_scope_type" :key="d.value" :label="d.label" :value="d.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="对象ID" width="220">
          <template #default="{ row }">
            <el-input v-model="row.scopeRefId" size="small" placeholder="业务对象 ID（通配可空）" />
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="140">
          <template #default="{ row }">
            <el-input-number v-model="row.priorityNo" :controls="false" :min="1" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="" width="60" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" @click="removeScope($index)" />
          </template>
        </el-table-column>
      </el-table>

      <div class="qm-section-head">
        <span class="qm-section-title">检验项目（发布时校验抽样方案区间与判定参数）</span>
        <el-button size="small" type="primary" plain icon="Plus" @click="openPickItem">添加项目</el-button>
      </div>
      <el-table :data="items" border size="small">
        <el-table-column prop="sortNo" label="序" width="50" align="center" />
        <el-table-column label="项目" min-width="150">
          <template #default="{ row }">
            <div>{{ row.itemCodeSnapshot }}</div>
            <div class="qm-sub">{{ row.itemNameSnapshot }}</div>
          </template>
        </el-table-column>
        <el-table-column label="判定方式" width="120">
          <template #default="{ row }">
            <el-select v-model="row.judgementType" size="small">
              <el-option v-for="d in qms_judgement_type" :key="d.value" :label="d.label" :value="d.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="标准描述" min-width="150">
          <template #default="{ row }">
            <el-input v-model="row.standardText" size="small" placeholder="如 10±0.2mm" />
          </template>
        </el-table-column>
        <el-table-column label="下限" width="100">
          <template #default="{ row }">
            <el-input-number v-model="row.lowerLimit" :controls="false" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="上限" width="100">
          <template #default="{ row }">
            <el-input-number v-model="row.upperLimit" :controls="false" size="small" style="width: 100%" />
          </template>
        </el-table-column>
        <el-table-column label="抽样方案" width="170">
          <template #default="{ row }">
            <el-select v-model="row.samplingPlanId" size="small" clearable placeholder="默认全检">
              <el-option
                v-for="s in samplingPlans"
                :key="s.id"
                :label="`${s.samplingName} v${s.versionNo}`"
                :value="s.id!"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="必检" width="70" align="center">
          <template #default="{ row }">
            <el-switch v-model="row.requiredFlag" :active-value="1" :inactive-value="0" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="允许NA" width="80" align="center">
          <template #default="{ row }">
            <el-switch v-model="row.allowNa" :active-value="1" :inactive-value="0" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="选项" width="80" align="center">
          <template #default="{ row }">
            <el-button v-if="row.judgementType === 'OPTIONS'" link type="primary" size="small" @click="openOptions(row)">配置</el-button>
          </template>
        </el-table-column>
        <el-table-column label="" width="60" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" @click="removeItem($index)" />
          </template>
        </el-table-column>
      </el-table>

      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" @click="submitForm">保 存</el-button>
      </template>
    </el-dialog>

    <!-- 选项目 -->
    <el-dialog v-model="itemPickVisible" title="选择检验项目" width="440px" append-to-body>
      <el-select v-model="itemPickId" filterable placeholder="选择检验项目" style="width: 100%">
        <el-option
          v-for="m in masterItems"
          :key="m.id"
          :label="`${m.itemCode} ${m.itemName}`"
          :value="m.id!"
        />
      </el-select>
      <template #footer>
        <el-button @click="itemPickVisible = false">取 消</el-button>
        <el-button type="primary" @click="confirmPickItem">添 加</el-button>
      </template>
    </el-dialog>

    <!-- 选项配置 -->
    <el-dialog v-model="optionVisible" title="选项与判定" width="520px" append-to-body>
      <el-table :data="optionRows" border size="small">
        <el-table-column label="选项值" width="150">
          <template #default="{ row }">
            <el-input v-model="row.value" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="显示标签" min-width="150">
          <template #default="{ row }">
            <el-input v-model="row.label" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="判定合格" width="100" align="center">
          <template #default="{ row }">
            <el-switch v-model="row.pass" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="" width="60" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" icon="Delete" @click="optionRows.splice($index, 1)" />
          </template>
        </el-table-column>
      </el-table>
      <el-button class="qm-add-option" size="small" plain icon="Plus" @click="optionRows.push({ value: '', label: '', pass: true })">
        添加选项
      </el-button>
      <template #footer>
        <el-button @click="optionVisible = false">取 消</el-button>
        <el-button type="primary" @click="saveOptions">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-sub {
  font-size: 12px;
  color: var(--erp-text-4);
  line-height: 1.4;
}
.qm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 0 10px;
}
.qm-section-title {
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-add-option {
  margin-top: 8px;
}
</style>
