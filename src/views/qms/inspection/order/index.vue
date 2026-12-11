<script setup lang="ts" name="QmsInspectionOrder">
/**
 * 检验执行单
 *
 * - 按任务快照逐项录入样本结果：数值型自动判 RANGE/EXACT，选项型按 pass 标记判定
 * - 人工改判必须填写备注（后端强校验）；提交后锁定结果，判定确认 PASS/FAIL/CONCESSION
 * - FAIL 确认自动创建 NCR 并冻结（同事务），可发起复检新开一轮
 */
import type {
  QmsDefectCode,
  QmsDefectEntryDTO,
  QmsInspectionDefect,
  QmsInspectionOrder,
  QmsInspectionResult,
  QmsInspectionTaskItem,
  QmsOrderDetail,
  QmsOrderQueryParams,
  QmsResultEntry
} from '@/types/api/qms'
import {
  addDefect,
  cancelOrder,
  confirmOrder,
  getOrder,
  listOrder,
  reinspect,
  saveResults,
  submitOrder
} from '@/api/qms/order'
import { defectOptions } from '@/api/qms/master'

const route = useRoute()
const { proxy } = getCurrentInstance()
const {
  qms_inspection_type,
  qms_order_status,
  qms_overall_result,
  qms_item_judgement,
  qms_judgement_type,
  qms_data_type,
  qms_defect_level
} = useDict(
  'qms_inspection_type',
  'qms_order_status',
  'qms_overall_result',
  'qms_item_judgement',
  'qms_judgement_type',
  'qms_data_type',
  'qms_defect_level'
)

const list = ref<QmsInspectionOrder[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  inspectionNo: undefined,
  orderStatus: undefined,
  overallResult: undefined
} as QmsOrderQueryParams)

function getList() {
  loading.value = true
  listOrder(query)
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

/* ==================== 执行抽屉 ==================== */
const execVisible = ref(false)
const execLoading = ref(false)
const exec = ref<QmsOrderDetail>()
const edits = ref<Record<string, QmsResultEntry>>({})
const optionCache = reactive<Record<string, Array<{ value: string; label: string; pass?: boolean }>>>({})

function keyOf(taskItemId?: string, sampleNo?: number): string {
  return `${taskItemId}:${sampleNo}`
}

function parseOptions(item: QmsInspectionTaskItem): Array<{ value: string; label: string; pass?: boolean }> {
  const id = item.id || ''
  if (optionCache[id]) return optionCache[id]
  let parsed: Array<{ value: string; label: string; pass?: boolean }> = []
  try {
    const raw = item.optionValuesJson ? JSON.parse(item.optionValuesJson) : []
    if (Array.isArray(raw)) {
      parsed = raw.map((o: any) =>
        typeof o === 'string' ? { value: o, label: o } : { value: String(o.value), label: String(o.label ?? o.value), pass: o.pass }
      )
    }
  } catch {
    parsed = []
  }
  optionCache[id] = parsed
  return parsed
}

/** 输入控件形态：优先按判定方式，其次按数据类型 */
function inputKind(item: QmsInspectionTaskItem): 'number' | 'text' | 'option' | 'boolean' {
  if (item.judgementType === 'RANGE' || item.judgementType === 'EXACT') return 'number'
  if (item.judgementType === 'OPTIONS') return 'option'
  if (item.judgementType === 'BOOLEAN') return 'boolean'
  if (item.dataType === 'NUMBER' || item.dataType === 'INTEGER' || item.dataType === 'DECIMAL') return 'number'
  return 'text'
}

function initEdits(detail: QmsOrderDetail) {
  Object.keys(optionCache).forEach((k) => delete optionCache[k])
  const map: Record<string, QmsResultEntry> = {}
  for (const item of detail.items) {
    const samples = item.sampleQty && item.sampleQty > 0 ? item.sampleQty : 1
    for (let n = 1; n <= samples; n++) {
      map[keyOf(item.id, n)] = {
        taskItemId: item.id!,
        sampleNo: n,
        resultNumeric: null,
        resultText: undefined,
        resultOption: undefined,
        resultBoolean: null,
        judgement: undefined,
        remark: undefined
      }
    }
  }
  for (const r of detail.results || []) {
    const k = keyOf(r.taskItemId, r.sampleNo)
    if (!map[k]) {
      map[k] = { taskItemId: r.taskItemId!, sampleNo: r.sampleNo || 1 }
    }
    Object.assign(map[k], {
      resultNumeric: r.resultNumeric ?? null,
      resultText: r.resultText ?? undefined,
      resultOption: r.resultOption ?? undefined,
      resultBoolean: r.resultBoolean ?? null,
      judgement: r.judgement,
      remark: r.remark ?? undefined
    })
  }
  edits.value = map
}

function openExec(row: QmsInspectionOrder) {
  execVisible.value = true
  execLoading.value = true
  getOrder(row.id!)
    .then((res) => {
      exec.value = res.data
      initEdits(res.data!)
    })
    .finally(() => {
      execLoading.value = false
    })
}

function reloadExec() {
  if (!exec.value) return
  return getOrder(exec.value.order.id!).then((res) => {
    exec.value = res.data
    initEdits(res.data!)
  })
}

function rowsOf(item: QmsInspectionTaskItem): Array<{ sampleNo: number; entry: QmsResultEntry }> {
  const n = item.sampleQty && item.sampleQty > 0 ? item.sampleQty : 1
  return Array.from({ length: n }, (_, i) => {
    const sampleNo = i + 1
    return { sampleNo, entry: edits.value[keyOf(item.id, sampleNo)] }
  })
}

function hasValue(e?: QmsResultEntry): boolean {
  if (!e) return false
  return (
    (e.resultNumeric !== null && e.resultNumeric !== undefined) ||
    (e.resultText !== undefined && e.resultText !== '') ||
    (e.resultOption !== undefined && e.resultOption !== '') ||
    (e.resultBoolean !== null && e.resultBoolean !== undefined)
  )
}

function resultOf(item: QmsInspectionTaskItem, sampleNo: number): QmsInspectionResult | undefined {
  return (exec.value?.results || []).find((r: QmsInspectionResult) => r.taskItemId === item.id && r.sampleNo === sampleNo)
}

const editable = computed(() => exec.value?.order.orderStatus === 'IN_PROGRESS')

/* ---------- 保存结果 ---------- */
function save() {
  if (!exec.value) return
  const entries = Object.values(edits.value) as QmsResultEntry[]
  const results: QmsResultEntry[] = entries
    .filter((e) => hasValue(e))
    .map((e) => ({
      ...e,
      resultText: e.resultText === '' ? undefined : e.resultText,
      resultOption: e.resultOption === '' ? undefined : e.resultOption,
      remark: e.remark === '' ? undefined : e.remark
    }))
  execLoading.value = true
  saveResults({ orderId: exec.value.order.id!, results })
    .then(() => {
      proxy.$modal.msgSuccess('结果已保存并自动判定')
      return reloadExec()
    })
    .finally(() => {
      execLoading.value = false
    })
}

/* ---------- 登记缺陷 ---------- */
const defectVisible = ref(false)
const defectOptionsList = ref<QmsDefectCode[]>([])
const defectForm = reactive<QmsDefectEntryDTO>({ orderId: '', taskItemId: undefined, defectCodeId: '', defectQty: 1, description: undefined })

function openDefect() {
  if (!exec.value) return
  defectForm.orderId = exec.value.order.id!
  defectForm.taskItemId = undefined
  defectForm.defectCodeId = ''
  defectForm.defectQty = 1
  defectForm.description = undefined
  defectVisible.value = true
  if (defectOptionsList.value.length === 0) {
    defectOptions().then((res) => {
      defectOptionsList.value = res.data || []
    })
  }
}

function submitDefect() {
  if (!defectForm.defectCodeId) {
    proxy.$modal.msgWarning('请选择缺陷代码')
    return
  }
  addDefect(defectForm).then(() => {
    proxy.$modal.msgSuccess('缺陷已登记')
    defectVisible.value = false
    reloadExec()
  })
}

/* ---------- 提交 ---------- */
const submitVisible = ref(false)
const submitForm = reactive({ inspectedQty: undefined as number | undefined, passQty: undefined as number | undefined, failQty: undefined as number | undefined, conclusion: undefined as string | undefined })

function openSubmit() {
  if (!exec.value) return
  submitForm.inspectedQty = exec.value.task.lotQty ?? exec.value.order.inspectedQty
  submitForm.passQty = undefined
  submitForm.failQty = undefined
  submitForm.conclusion = undefined
  submitVisible.value = true
}

function doSubmit() {
  if (!exec.value) return
  submitOrder(exec.value.order.id!, { ...submitForm }).then(() => {
    proxy.$modal.msgSuccess('已提交，等待判定确认')
    submitVisible.value = false
    reloadExec()
    getList()
  })
}

/* ---------- 确认判定 ---------- */
const confirmVisible = ref(false)
const confirmForm = reactive({ result: 'PASS', conclusion: undefined as string | undefined })

function openConfirm() {
  confirmForm.result = 'PASS'
  confirmForm.conclusion = undefined
  confirmVisible.value = true
}

function doConfirm() {
  if (!exec.value) return
  confirmOrder(exec.value.order.id!, { ...confirmForm }).then(() => {
    proxy.$modal.msgSuccess(confirmForm.result === 'FAIL' ? '已确认不合格，系统已生成 NCR 与冻结' : '判定已确认')
    confirmVisible.value = false
    reloadExec()
    getList()
  })
}

/* ---------- 复检 ---------- */
const reinspectVisible = ref(false)
const reinspectForm = reactive({ taskId: '', reason: '' })

function openReinspect(row: QmsInspectionOrder) {
  reinspectForm.taskId = row.taskId!
  reinspectForm.reason = ''
  reinspectVisible.value = true
}

function doReinspect() {
  if (!reinspectForm.reason) {
    proxy.$modal.msgWarning('请填写复检原因')
    return
  }
  reinspect({ taskId: reinspectForm.taskId, reason: reinspectForm.reason }).then(() => {
    proxy.$modal.msgSuccess('已发起复检，新执行单已创建')
    reinspectVisible.value = false
    getList()
  })
}

/* ---------- 取消 ---------- */
function handleCancel(row: QmsInspectionOrder) {
  proxy.$prompt('请输入取消原因', '取消执行单', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelOrder(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('执行单已取消')
      getList()
    })
    .catch(() => {})
}

function itemDefectCount(itemId?: string): number {
  return (exec.value?.defects || []).filter((d: QmsInspectionDefect) => d.taskItemId === itemId).length
}

function defectSampleTag(item: QmsInspectionTaskItem): string {
  const cnt = itemDefectCount(item.id)
  return cnt > 0 ? `缺陷 ${cnt}` : ''
}

getList()
if (route.query.orderId) {
  openExec({ id: String(route.query.orderId) })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch" class="qm-search">
      <el-form-item label="执行单号" prop="inspectionNo">
        <el-input v-model="query.inspectionNo" placeholder="执行单号" clearable style="width: 170px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="orderStatus">
        <el-select v-model="query.orderStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="d in qms_order_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="判定" prop="overallResult">
        <el-select v-model="query.overallResult" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="d in qms_overall_result" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="inspectionNo" label="执行单号" min-width="160" show-overflow-tooltip />
      <el-table-column prop="attemptNo" label="轮次" width="60" align="center" />
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_order_status" :value="row.orderStatus" />
        </template>
      </el-table-column>
      <el-table-column label="判定" width="100" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_overall_result" :value="row.overallResult" />
        </template>
      </el-table-column>
      <el-table-column prop="inspectedQty" label="检验数" width="90" align="right" />
      <el-table-column prop="passQty" label="合格数" width="90" align="right" />
      <el-table-column prop="failQty" label="不合格数" width="90" align="right" />
      <el-table-column prop="submittedAt" label="提交时间" width="155" />
      <el-table-column prop="confirmedAt" label="判定时间" width="155" />
      <el-table-column label="操作" width="180" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="Edit" @click="openExec(row)">
            {{ row.orderStatus === 'IN_PROGRESS' ? '执行' : '查看' }}
          </el-button>
          <el-button
            v-if="row.orderStatus === 'CONFIRMED' && row.overallResult !== 'PASS'"
            link
            type="warning"
            icon="RefreshRight"
            v-hasPermi="['qms:order:reinspect']"
            @click="openReinspect(row)"
          >复检</el-button>
          <el-button
            v-if="row.orderStatus === 'IN_PROGRESS'"
            link
            type="danger"
            icon="CircleClose"
            v-hasPermi="['qms:order:cancel']"
            @click="handleCancel(row)"
          >取消</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 执行抽屉 -->
    <el-drawer v-model="execVisible" :title="exec ? `检验执行 · ${exec.order.inspectionNo}` : '检验执行'" size="82%" append-to-body>
      <div v-loading="execLoading">
        <template v-if="exec">
          <el-descriptions :column="4" border size="small">
            <el-descriptions-item label="任务号">{{ exec.task.taskNo }}</el-descriptions-item>
            <el-descriptions-item label="类型">
              <dict-tag :options="qms_inspection_type" :value="exec.task.inspectionType" />
            </el-descriptions-item>
            <el-descriptions-item label="物料">{{ exec.task.materialCodeSnapshot }} {{ exec.task.materialNameSnapshot }}</el-descriptions-item>
            <el-descriptions-item label="批次">{{ exec.task.batchNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="批量">{{ exec.task.lotQty }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_order_status" :value="exec.order.orderStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="轮次">{{ exec.order.attemptNo }}</el-descriptions-item>
            <el-descriptions-item label="判定">
              <dict-tag :options="qms_overall_result" :value="exec.order.overallResult" />
            </el-descriptions-item>
          </el-descriptions>

          <div class="qm-toolbar">
            <template v-if="editable">
              <el-button type="primary" icon="Check" @click="save">保存结果</el-button>
              <el-button icon="Plus" @click="openDefect">登记缺陷</el-button>
              <el-button type="success" icon="Upload" @click="openSubmit">提交检验</el-button>
            </template>
            <el-button v-if="exec.order.orderStatus === 'SUBMITTED'" type="warning" icon="Stamp" @click="openConfirm">判定确认</el-button>
            <span class="qm-hint">人工改判需填写备注；保存后系统按标准自动判定</span>
          </div>

          <div v-for="item in exec.items" :key="item.id" class="qm-item-block">
            <div class="qm-item-head">
              <div class="qm-item-title">
                <span class="qm-item-code">{{ item.itemCodeSnapshot }}</span>
                <span>{{ item.itemNameSnapshot }}</span>
                <el-tag v-if="item.requiredFlag === 1" size="small" type="danger">必检</el-tag>
                <el-tag v-if="item.allowNa === 1" size="small" type="info">允许 NA</el-tag>
                <el-tag v-if="defectSampleTag(item)" size="small" type="warning">{{ defectSampleTag(item) }}</el-tag>
              </div>
              <div class="qm-item-meta">
                <dict-tag :options="qms_judgement_type" :value="item.judgementType" />
                <span>标准：{{ item.standardText || '-' }}</span>
                <span>样本 {{ item.sampleQty }} / Ac {{ item.acceptQty }} / Re {{ item.rejectQty }}</span>
                <span v-if="item.unitCode">单位 {{ item.unitCode }}</span>
              </div>
            </div>

            <el-table :data="rowsOf(item)" size="small" border>
              <el-table-column label="#" width="52" align="center">
                <template #default="{ row: r }">{{ r.sampleNo }}</template>
              </el-table-column>
              <el-table-column label="实测值" min-width="200">
                <template #default="{ row: r }">
                  <el-input-number
                    v-if="inputKind(item) === 'number'"
                    v-model="r.entry.resultNumeric"
                    :precision="3"
                    :controls="false"
                    :disabled="!editable"
                    style="width: 100%"
                  />
                  <el-select
                    v-else-if="inputKind(item) === 'option'"
                    v-model="r.entry.resultOption"
                    :disabled="!editable"
                    clearable
                    style="width: 100%"
                  >
                    <el-option v-for="o in parseOptions(item)" :key="o.value" :label="o.label" :value="o.value" />
                  </el-select>
                  <el-select
                    v-else-if="inputKind(item) === 'boolean'"
                    v-model="r.entry.resultBoolean"
                    :disabled="!editable"
                    clearable
                    style="width: 100%"
                  >
                    <el-option label="合格" :value="1" />
                    <el-option label="不合格" :value="0" />
                  </el-select>
                  <el-input v-else v-model="r.entry.resultText" :disabled="!editable" placeholder="实测描述" />
                </template>
              </el-table-column>
              <el-table-column label="系统判定" width="110" align="center">
                <template #default="{ row: r }">
                  <dict-tag
                    v-if="resultOf(item, r.sampleNo)"
                    :options="qms_item_judgement"
                    :value="resultOf(item, r.sampleNo)!.judgement"
                  />
                  <span v-else class="qm-hint">待保存</span>
                </template>
              </el-table-column>
              <el-table-column label="改判" width="120">
                <template #default="{ row: r }">
                  <el-select v-model="r.entry.judgement" :disabled="!editable" clearable placeholder="自动">
                    <el-option v-for="d in qms_item_judgement" :key="d.value" :label="d.label" :value="d.value" />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="备注" min-width="160">
                <template #default="{ row: r }">
                  <el-input v-model="r.entry.remark" :disabled="!editable" placeholder="改判必填" />
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div class="qm-section-title">缺陷登记（{{ exec.defects.length }}）</div>
          <el-table :data="exec.defects" border size="small">
            <el-table-column prop="defectCodeSnapshot" label="缺陷代码" width="130" />
            <el-table-column prop="defectNameSnapshot" label="缺陷名称" min-width="150" />
            <el-table-column label="等级" width="90">
              <template #default="{ row }">
                <dict-tag :options="qms_defect_level" :value="row.defectLevel" />
              </template>
            </el-table-column>
            <el-table-column prop="defectQty" label="数量" width="90" align="right" />
            <el-table-column prop="description" label="描述" min-width="200" show-overflow-tooltip />
          </el-table>
        </template>
      </div>
    </el-drawer>

    <!-- 登记缺陷 -->
    <el-dialog v-model="defectVisible" title="登记缺陷" width="460px" append-to-body>
      <el-form :model="defectForm" label-width="90px">
        <el-form-item label="关联项目">
          <el-select v-model="defectForm.taskItemId" clearable placeholder="可选" style="width: 100%">
            <el-option
              v-for="it in exec?.items || []"
              :key="it.id"
              :label="`${it.itemCodeSnapshot} ${it.itemNameSnapshot}`"
              :value="it.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="缺陷代码" required>
          <el-select v-model="defectForm.defectCodeId" filterable placeholder="选择缺陷代码" style="width: 100%">
            <el-option
              v-for="d in defectOptionsList"
              :key="d.id"
              :label="`${d.defectCode || ''} ${d.defectName || ''}`"
              :value="d.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="缺陷数量" required>
          <el-input-number v-model="defectForm.defectQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="defectForm.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="defectVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitDefect">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 提交检验 -->
    <el-dialog v-model="submitVisible" title="提交检验" width="460px" append-to-body>
      <el-form :model="submitForm" label-width="100px">
        <el-form-item label="检验数量">
          <el-input-number v-model="submitForm.inspectedQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="合格数量">
          <el-input-number v-model="submitForm.passQty" :min="0" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="不合格数量">
          <el-input-number v-model="submitForm.failQty" :min="0" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="结论说明">
          <el-input v-model="submitForm.conclusion" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="submitVisible = false">取 消</el-button>
        <el-button type="primary" @click="doSubmit">提 交</el-button>
      </template>
    </el-dialog>

    <!-- 判定确认 -->
    <el-dialog v-model="confirmVisible" title="判定确认" width="440px" append-to-body>
      <el-alert
        v-if="confirmForm.result === 'FAIL'"
        type="warning"
        :closable="false"
        show-icon
        title="确认不合格将自动生成不合格单（NCR）并冻结相关数量"
        class="mb16"
      />
      <el-form :model="confirmForm" label-width="90px">
        <el-form-item label="判定结果">
          <el-select v-model="confirmForm.result" style="width: 100%">
            <el-option label="合格（PASS）" value="PASS" />
            <el-option label="不合格（FAIL）" value="FAIL" />
            <el-option label="让步接收（CONCESSION）" value="CONCESSION" />
          </el-select>
        </el-form-item>
        <el-form-item label="结论说明">
          <el-input v-model="confirmForm.conclusion" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取 消</el-button>
        <el-button type="primary" @click="doConfirm">确 定</el-button>
      </template>
    </el-dialog>

    <!-- 复检 -->
    <el-dialog v-model="reinspectVisible" title="发起复检" width="440px" append-to-body>
      <el-form :model="reinspectForm" label-width="90px">
        <el-form-item label="复检原因" required>
          <el-input v-model="reinspectForm.reason" type="textarea" :rows="3" placeholder="填写复检原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reinspectVisible = false">取 消</el-button>
        <el-button type="primary" @click="doReinspect">发 起</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-search :deep(.el-form-item) {
  margin-bottom: 8px;
}
.qm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 16px 0 10px;
  flex-wrap: wrap;
}
.qm-hint {
  font-size: 12px;
  color: var(--erp-text-4);
}
.qm-item-block {
  margin-bottom: 16px;
  border: 1px solid var(--erp-border-light);
  border-radius: 4px;
  padding: 12px;
  background: var(--erp-surface);
}
.qm-item-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  gap: 8px;
  flex-wrap: wrap;
}
.qm-item-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-item-code {
  color: var(--erp-accent);
  font-family: var(--erp-code, monospace);
}
.qm-item-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--erp-text-3);
}
.qm-section-title {
  margin: 18px 0 10px;
  font-weight: 600;
  color: var(--erp-text-1);
}
</style>
