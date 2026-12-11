<script setup lang="ts" name="QmsHold">
/**
 * 质量冻结
 *
 * - 冻结/释放/取消全部落事件流水（变更前后数量、授权人、时间）
 * - 累计释放不得超过冻结数量；取消冻结对剩余数量记质量放行事件
 */
import type { QmsHoldCreateDTO, QmsHoldDetail, QmsHoldQueryParams, QmsHoldReleaseDTO, QmsQualityHold } from '@/types/api/qms'
import { addHold, cancelHold, getHold, listHold, releaseHold } from '@/api/qms/hold'

const route = useRoute()
const { proxy } = getCurrentInstance()
const {
  qms_hold_status,
  qms_hold_scope,
  qms_inventory_ref_type,
  qms_hold_event_type
} = useDict('qms_hold_status', 'qms_hold_scope', 'qms_inventory_ref_type', 'qms_hold_event_type')

const list = ref<QmsQualityHold[]>([])
const loading = ref(false)
const total = ref(0)
const showSearch = ref(true)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  holdNo: undefined,
  holdStatus: undefined,
  batchNo: undefined
} as QmsHoldQueryParams)

function getList() {
  loading.value = true
  listHold(query)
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

/* ---------- 创建冻结 ---------- */
const createVisible = ref(false)
const createRef = ref()
const createForm = reactive<QmsHoldCreateDTO>({
  ncrId: undefined,
  holdScope: 'LOT',
  inventoryRefType: 'OTHER',
  holdQty: 1,
  holdReason: ''
})
const createRules = {
  holdScope: [{ required: true, message: '请选择冻结范围', trigger: 'change' }],
  inventoryRefType: [{ required: true, message: '请选择库存对象类型', trigger: 'change' }],
  holdQty: [{ required: true, message: '请输入冻结数量', trigger: 'blur' }],
  holdReason: [{ required: true, message: '请填写冻结原因', trigger: 'blur' }]
}

function openCreate() {
  Object.assign(createForm, {
    ncrId: undefined,
    holdScope: 'LOT',
    inventoryRefType: 'OTHER',
    inventoryRefId: undefined,
    batchNo: undefined,
    holdQty: 1,
    holdReason: ''
  })
  createVisible.value = true
}

function submitCreate() {
  createRef.value.validate((valid: boolean) => {
    if (!valid) return
    addHold(createForm).then(() => {
      proxy.$modal.msgSuccess('冻结已创建')
      createVisible.value = false
      getList()
    })
  })
}

/* ---------- 详情 ---------- */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<QmsHoldDetail>()

function openDetail(row: QmsQualityHold) {
  detailVisible.value = true
  detailLoading.value = true
  getHold(row.id!)
    .then((res) => {
      detail.value = res.data
    })
    .finally(() => {
      detailLoading.value = false
    })
}

function reloadDetail() {
  if (!detail.value) return
  return getHold(detail.value.hold.id!).then((res) => {
    detail.value = res.data
    getList()
  })
}

function remaining(row?: QmsQualityHold): number {
  return Number(row?.holdQty || 0) - Number(row?.releasedQty || 0)
}

function canOperate(row?: QmsQualityHold): boolean {
  return row?.holdStatus === 'HELD' || row?.holdStatus === 'PARTIAL_RELEASE'
}

/* ---------- 释放 ---------- */
const releaseVisible = ref(false)
const releaseForm = reactive<QmsHoldReleaseDTO>({ releaseQty: 0, reason: '' })
const releaseTarget = ref<QmsQualityHold>()

function openRelease(row: QmsQualityHold) {
  releaseTarget.value = row
  releaseForm.releaseQty = remaining(row)
  releaseForm.reason = ''
  releaseVisible.value = true
}

function submitRelease() {
  releaseHold(releaseTarget.value!.id!, { ...releaseForm }).then(() => {
    proxy.$modal.msgSuccess('已释放')
    releaseVisible.value = false
    reloadDetail()
  })
}

/* ---------- 取消 ---------- */
function handleCancel(row: QmsQualityHold) {
  proxy.$prompt('请输入取消原因', '取消冻结', { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' })
    .then(({ value }: { value: string }) => cancelHold(row.id!, value))
    .then(() => {
      proxy.$modal.msgSuccess('冻结已取消')
      reloadDetail()
    })
    .catch(() => {})
}

getList()
if (route.query.holdId) {
  openDetail({ id: String(route.query.holdId) })
}
</script>

<template>
  <div class="app-container">
    <el-form ref="queryRef" :model="query" :inline="true" v-show="showSearch">
      <el-form-item label="冻结单号" prop="holdNo">
        <el-input v-model="query.holdNo" placeholder="冻结单号" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="holdStatus">
        <el-select v-model="query.holdStatus" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="d in qms_hold_status" :key="d.value" :label="d.label" :value="d.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="批次" prop="batchNo">
        <el-input v-model="query.batchNo" placeholder="批次号" clearable style="width: 140px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['qms:hold:add']" @click="openCreate">创建冻结</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList" />
    </el-row>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column prop="holdNo" label="冻结单号" min-width="150" show-overflow-tooltip />
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <dict-tag :options="qms_hold_status" :value="row.holdStatus" />
        </template>
      </el-table-column>
      <el-table-column label="范围" width="90">
        <template #default="{ row }">
          <dict-tag :options="qms_hold_scope" :value="row.holdScope" />
        </template>
      </el-table-column>
      <el-table-column label="库存对象" width="100">
        <template #default="{ row }">
          <dict-tag :options="qms_inventory_ref_type" :value="row.inventoryRefType" />
        </template>
      </el-table-column>
      <el-table-column prop="batchNo" label="批次" min-width="120" show-overflow-tooltip />
      <el-table-column prop="holdQty" label="冻结数" width="90" align="right" />
      <el-table-column prop="releasedQty" label="已释放" width="90" align="right" />
      <el-table-column prop="heldAt" label="冻结时间" width="155" />
      <el-table-column label="操作" width="170" fixed="right" align="center">
        <template #default="{ row }">
          <el-button link type="primary" icon="View" @click="openDetail(row)">详情</el-button>
          <el-button v-if="canOperate(row)" link type="success" v-hasPermi="['qms:hold:release']" @click="openRelease(row)">释放</el-button>
          <el-button v-if="canOperate(row)" link type="danger" v-hasPermi="['qms:hold:cancel']" @click="handleCancel(row)">取消</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="getList" />

    <!-- 创建冻结 -->
    <el-dialog v-model="createVisible" title="创建质量冻结" width="560px" append-to-body>
      <el-form ref="createRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="冻结范围" prop="holdScope">
              <el-select v-model="createForm.holdScope" style="width: 100%">
                <el-option v-for="d in qms_hold_scope" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="库存对象" prop="inventoryRefType">
              <el-select v-model="createForm.inventoryRefType" style="width: 100%">
                <el-option v-for="d in qms_inventory_ref_type" :key="d.value" :label="d.label" :value="d.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="批次号">
              <el-input v-model="createForm.batchNo" placeholder="批次号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="冻结数量" prop="holdQty">
              <el-input-number v-model="createForm.holdQty" :min="0.001" :precision="3" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="关联NCR ID">
              <el-input v-model="createForm.ncrId" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="冻结原因" prop="holdReason">
              <el-input v-model="createForm.holdReason" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitCreate">创 建</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" :title="detail ? `冻结详情 · ${detail.hold.holdNo}` : '冻结详情'" size="62%" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="状态">
              <dict-tag :options="qms_hold_status" :value="detail.hold.holdStatus" />
            </el-descriptions-item>
            <el-descriptions-item label="范围">
              <dict-tag :options="qms_hold_scope" :value="detail.hold.holdScope" />
            </el-descriptions-item>
            <el-descriptions-item label="库存对象">
              <dict-tag :options="qms_inventory_ref_type" :value="detail.hold.inventoryRefType" />
            </el-descriptions-item>
            <el-descriptions-item label="批次">{{ detail.hold.batchNo || '-' }}</el-descriptions-item>
            <el-descriptions-item label="冻结数量">{{ detail.hold.holdQty }}</el-descriptions-item>
            <el-descriptions-item label="已释放">{{ detail.hold.releasedQty }}</el-descriptions-item>
            <el-descriptions-item label="冻结时间">{{ detail.hold.heldAt }}</el-descriptions-item>
            <el-descriptions-item label="冻结原因" :span="2">{{ detail.hold.holdReason }}</el-descriptions-item>
          </el-descriptions>

          <div class="qm-section-title">事件流水（{{ detail.events.length }}）</div>
          <el-table :data="detail.events" border size="small">
            <el-table-column prop="eventNo" label="事件号" min-width="150" />
            <el-table-column label="类型" width="110">
              <template #default="{ row }">
                <dict-tag :options="qms_hold_event_type" :value="row.eventType" />
              </template>
            </el-table-column>
            <el-table-column prop="eventQty" label="数量" width="90" align="right" />
            <el-table-column prop="beforeHeldQty" label="变更前" width="90" align="right" />
            <el-table-column prop="afterHeldQty" label="变更后" width="90" align="right" />
            <el-table-column prop="reason" label="原因" min-width="160" show-overflow-tooltip />
            <el-table-column prop="authorizedBy" label="授权人" width="90" />
            <el-table-column prop="authorizedAt" label="授权时间" width="155" />
          </el-table>

          <div class="qm-drawer-actions">
            <el-button v-if="canOperate(detail.hold)" type="primary" @click="openRelease(detail.hold)">释放</el-button>
            <el-button v-if="canOperate(detail.hold)" type="danger" plain @click="handleCancel(detail.hold)">取消冻结</el-button>
          </div>
        </template>
      </div>
    </el-drawer>

    <!-- 释放 -->
    <el-dialog v-model="releaseVisible" title="释放冻结" width="440px" append-to-body>
      <el-form :model="releaseForm" label-width="90px">
        <el-form-item label="冻结单号">{{ releaseTarget?.holdNo }}</el-form-item>
        <el-form-item label="释放数量" required>
          <el-input-number v-model="releaseForm.releaseQty" :min="0.001" :precision="3" style="width: 100%" />
        </el-form-item>
        <el-form-item label="释放原因" required>
          <el-input v-model="releaseForm.reason" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="releaseVisible = false">取 消</el-button>
        <el-button type="primary" @click="submitRelease">释 放</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.qm-section-title {
  margin: 18px 0 10px;
  font-weight: 600;
  color: var(--erp-text-1);
}
.qm-drawer-actions {
  margin-top: 20px;
  display: flex;
  gap: 8px;
}
</style>
