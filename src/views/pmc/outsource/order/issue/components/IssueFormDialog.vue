<script setup lang="ts" name="IssueFormDialog">
/**
 * 委外发料单表单（草稿新增 / 编辑）
 *
 * - 订单门槛：仅已审核/执行中订单可发料；用料行只取 supplyMode=COMPANY 的客供料
 * - 可发量 = 用料 planQty - issuedQty + returnedQty；同用料多批次拆行时按合计校验
 * - 位置三层：发料仓（WAREHOUSE）→ 库区（ZONE，仓子树）→ 库位（BIN，库区子树）
 * - 批次可空（空=无批次，后端按 FIFO 取库存）；单价/金额由服务端按库存成本回填
 */
import type { OsOrder } from '@/types/api/pmc/outsource/order/order'
import type { OsOrderMaterial } from '@/types/api/pmc/outsource/order/order'
import type { OsIssueForm, OsMaterialIssueDetailVO } from '@/types/api/pmc/outsource/order/issue'
import { addIssue, getIssue, updateIssue } from '@/api/pmc/outsource/order/issue'
import { getOrder } from '@/api/pmc/outsource/order/order'

/** 发料行编辑态：订单用料快照 + 位置 + 数量 */
interface IssueRow {
  orderMaterialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitName?: string
  planQty?: number
  issuedQty?: number
  returnedQty?: number
  /** 可发量（planQty - issuedQty + returnedQty） */
  availableQty?: number
  unitCost?: number
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
  qty?: number
}

const props = defineProps<{ orderOptions: OsOrder[] }>()
const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const { erp_os_order_status } = useDict('erp_os_order_status')

const visible = ref(false)
const submitting = ref(false)
const loading = ref(false)
const title = ref('新建发料单')
const orderInfo = ref<OsOrder | null>(null)
const orderMaterials = ref<OsOrderMaterial[]>([])
const rows = ref<IssueRow[]>([])

const form = reactive<OsIssueForm>({
  id: undefined,
  orderId: '',
  outWarehouseId: '',
  issueDate: '',
  remark: undefined,
  lines: [],
})

function today(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function num(value?: number | string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0'
  return String(Number(Number(value).toFixed(6)))
}

function fmtMoney(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.00'
  return Number(value).toFixed(2)
}

/** 合计数量与预估成本（前端估算，实际以服务端取数为准） */
const totalQty = computed(() =>
  rows.value.reduce((sum: number, row: IssueRow) => sum + num(row.qty), 0),
)
const totalCost = computed(() =>
  rows.value.reduce((sum: number, row: IssueRow) => sum + num(row.qty) * num(row.unitCost), 0),
)

function resetForm() {
  form.id = undefined
  form.orderId = ''
  form.outWarehouseId = ''
  form.issueDate = today()
  form.remark = undefined
  rows.value = []
  orderInfo.value = null
  orderMaterials.value = []
}

/** 加载订单快照：客供用料（COMPANY）参与发料 */
function loadOrder(orderId: string): Promise<unknown> {
  if (!orderId) return Promise.resolve()
  loading.value = true
  return getOrder(orderId)
    .then((res) => {
      orderInfo.value = res.data?.order || null
      const materials = (res.data?.materials || []).filter(
        (row: OsOrderMaterial) => row.supplyMode === 'COMPANY',
      )
      orderMaterials.value = materials
    })
    .finally(() => {
      loading.value = false
    })
}

function open(id?: string) {
  resetForm()
  visible.value = true
  if (id) {
    title.value = '编辑发料单'
    loadIssue(id)
  } else {
    title.value = '新建发料单'
    if (props.orderOptions.length === 1) {
      form.orderId = props.orderOptions[0].id || ''
      loadOrder(form.orderId)
    }
  }
}

function loadIssue(id: string) {
  loading.value = true
  getIssue(id)
    .then((res) => {
      const vo: OsMaterialIssueDetailVO = res.data || {}
      const issue = vo.issue || {}
      form.id = issue.id
      form.orderId = issue.orderId || ''
      form.outWarehouseId = issue.outWarehouseId || ''
      form.issueDate = issue.issueDate || today()
      form.remark = issue.remark
      rows.value = (vo.details || []).map((detail) => ({
        orderMaterialId: detail.orderMaterialId,
        materialCode: detail.materialCode,
        materialName: detail.materialName,
        specModel: detail.specModel,
        unitCost: detail.unitCost,
        zoneSiteId: detail.zoneSiteId,
        locationSiteId: detail.locationSiteId,
        lotNo: detail.lotNo,
        qty: detail.qty,
      }))
      if (form.orderId) {
        loadOrder(form.orderId).then(() => fillRowSnapshots())
      }
    })
    .finally(() => {
      loading.value = false
    })
}

/** 编辑回填：用订单用料补齐计划/已发/已退/可发量快照，不覆盖数量与位置 */
function fillRowSnapshots() {
  rows.value.forEach((row: IssueRow) => {
    const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === row.orderMaterialId)
    if (!material) return
    row.materialCode = row.materialCode || material.materialCode
    row.materialName = row.materialName || material.materialName
    row.specModel = row.specModel || material.specModel
    row.unitName = row.unitName || material.unitName
    row.planQty = material.planQty
    row.issuedQty = material.issuedQty
    row.returnedQty = material.returnedQty
    row.availableQty = num(material.planQty) - num(material.issuedQty) + num(material.returnedQty)
    row.unitCost = material.unitCost
  })
}

/** 订单切换：清空行，重新加载客供用料 */
function handleOrderChange(orderId: string) {
  rows.value = []
  loadOrder(orderId)
}

/** 发料仓切换：库区/库位基于仓子树，须整体清空 */
function handleWarehouseChange() {
  rows.value.forEach((row: IssueRow) => {
    row.zoneSiteId = undefined
    row.locationSiteId = undefined
  })
}

function handleZoneChange(row: IssueRow) {
  row.locationSiteId = undefined
}

function addRow() {
  if (!form.orderId) {
    proxy.$modal.msgWarning('请先选择订单')
    return
  }
  rows.value.push({ qty: undefined })
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function handleMaterialChange(row: IssueRow) {
  const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === row.orderMaterialId)
  if (!material) return
  row.materialCode = material.materialCode
  row.materialName = material.materialName
  row.specModel = material.specModel
  row.unitName = material.unitName
  row.planQty = material.planQty
  row.issuedQty = material.issuedQty
  row.returnedQty = material.returnedQty
  row.availableQty = num(material.planQty) - num(material.issuedQty) + num(material.returnedQty)
  row.unitCost = material.unitCost
  if (row.availableQty > 0) {
    row.qty = Number(row.availableQty.toFixed(6))
  }
}

/** 同用料多行合计可发量校验 */
function validateRows(): boolean {
  for (let index = 0; index < rows.value.length; index++) {
    const row = rows.value[index]
    const line = index + 1
    if (!row.orderMaterialId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择发料用料`)
      return false
    }
    if (!row.zoneSiteId || !row.locationSiteId) {
      proxy.$modal.msgWarning(`第 ${line} 行：请选择库区与库位`)
      return false
    }
    if (!row.qty || Number(row.qty) <= 0) {
      proxy.$modal.msgWarning(`第 ${line} 行：发料数量必须大于 0`)
      return false
    }
  }
  const usedQty = new Map<string, number>()
  rows.value.forEach((row: IssueRow) => {
    const key = row.orderMaterialId || ''
    usedQty.set(key, (usedQty.get(key) || 0) + num(row.qty))
  })
  for (const [materialId, qty] of usedQty.entries()) {
    const material = orderMaterials.value.find((item: OsOrderMaterial) => item.id === materialId)
    if (!material) continue
    const available = num(material.planQty) - num(material.issuedQty) + num(material.returnedQty)
    if (qty > available + 0.000001) {
      proxy.$modal.msgWarning(
        `用料 ${material.materialCode || ''} 本次合计 ${fmtQty(qty)} 超过可发量 ${fmtQty(available)}`,
      )
      return false
    }
  }
  return true
}

function submit() {
  if (!form.orderId) {
    proxy.$modal.msgWarning('请选择委外订单')
    return
  }
  if (!form.outWarehouseId) {
    proxy.$modal.msgWarning('请选择本厂发料仓')
    return
  }
  if (!form.issueDate) {
    proxy.$modal.msgWarning('请选择发料日期')
    return
  }
  if (rows.value.length === 0) {
    proxy.$modal.msgWarning('请至少添加一条发料明细')
    return
  }
  if (!validateRows()) return
  form.lines = rows.value.map((row: IssueRow, index: number) => ({
    lineNo: index + 1,
    orderMaterialId: row.orderMaterialId || '',
    zoneSiteId: row.zoneSiteId || '',
    locationSiteId: row.locationSiteId || '',
    lotNo: row.lotNo || undefined,
    qty: num(row.qty),
  }))
  submitting.value = true
  const request = form.id ? updateIssue(form.id, form) : addIssue(form)
  request
    .then(() => {
      proxy.$modal.msgSuccess('保存成功，确认发料后扣减库存')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" :title="title" width="1120px" append-to-body destroy-on-close :close-on-click-modal="false">
    <el-form :model="form" ref="formRef" label-width="90px" v-loading="loading">
      <el-row :gutter="16">
        <el-col :span="10">
          <el-form-item label="委外订单" required>
            <el-select
              v-model="form.orderId"
              placeholder="选择已审核/执行中订单"
              filterable
              style="width: 100%"
              @change="handleOrderChange"
            >
              <el-option
                v-for="item in orderOptions"
                :key="item.id"
                :label="`${item.orderNo} · ${item.supplierName || ''}`"
                :value="item.id!"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="7">
          <el-form-item label="发料仓" required>
            <site-selector
              v-model="form.outWarehouseId"
              domain-code="WAREHOUSE" usage-code="WAREHOUSE"
              placeholder="选择本厂发料仓"
              @change="handleWarehouseChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="7">
          <el-form-item label="发料日期" required>
            <el-date-picker v-model="form.issueDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item v-if="orderInfo" label="订单信息">
        <div class="order-info">
          <span>{{ orderInfo.supplierName || '-' }}</span>
          <dict-tag :options="erp_os_order_status" :value="orderInfo.orderStatus" />
          <span class="text-muted">期望交期 {{ orderInfo.expectedDate || '-' }}</span>
          <span class="text-muted">外协仓 {{ orderInfo.outWarehouseId ? '已绑定' : '未绑定' }}</span>
        </div>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" placeholder="选填" maxlength="255" />
      </el-form-item>
    </el-form>

    <el-row class="mb8">
      <el-col :span="18">
        <span class="text-muted">仅展示客供（COMPANY）用料；可发量 = 计划量 - 已发 + 已退；批次留空按先进先出取库存。</span>
      </el-col>
      <el-col :span="6" style="text-align: right">
        <el-button type="primary" plain icon="Plus" size="small" @click="addRow">添加发料行</el-button>
      </el-col>
    </el-row>

    <el-table :data="rows" border size="small" max-height="420">
      <el-table-column label="序号" type="index" width="55" align="center" />
      <el-table-column label="发料用料" min-width="210">
        <template #default="scope">
          <el-select
            v-model="scope.row.orderMaterialId"
            placeholder="选择客供用料"
            filterable
            style="width: 100%"
            @change="handleMaterialChange(scope.row)"
          >
            <el-option
              v-for="item in orderMaterials"
              :key="item.id"
              :label="`${item.materialCode} ${item.materialName}`"
              :value="item.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="规格型号" width="110" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.specModel || '-' }}</template>
      </el-table-column>
      <el-table-column label="计划 / 已发 / 已退" width="150" align="center">
        <template #default="scope">
          <div v-if="scope.row.planQty !== undefined">
            {{ fmtQty(scope.row.planQty) }} / {{ fmtQty(scope.row.issuedQty) }} / {{ fmtQty(scope.row.returnedQty) }}
          </div>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="可发量" width="95" align="right">
        <template #default="scope">
          <span :class="{ 'text-danger': num(scope.row.availableQty) <= 0 }">{{ fmtQty(scope.row.availableQty) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="批次号" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.lotNo" placeholder="可空" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="库区" width="140">
        <template #default="scope">
          <site-selector
            v-if="form.outWarehouseId"
            v-model="scope.row.zoneSiteId"
            domain-code="WAREHOUSE" usage-code="ZONE"
            :parent-id="form.outWarehouseId"
            placeholder="选择库区"
            @change="handleZoneChange(scope.row)"
          />
          <el-input v-else disabled placeholder="先选发料仓" />
        </template>
      </el-table-column>
      <el-table-column label="库位" width="140">
        <template #default="scope">
          <site-selector
            v-if="scope.row.zoneSiteId"
            v-model="scope.row.locationSiteId"
            domain-code="WAREHOUSE" usage-code="BIN"
            :parent-id="scope.row.zoneSiteId"
            placeholder="选择库位"
          />
          <el-input v-else disabled placeholder="先选库区" />
        </template>
      </el-table-column>
      <el-table-column label="发料数量" width="105">
        <template #default="scope">
          <el-input-number v-model="scope.row.qty" :min="0" :precision="6" :controls="false" style="width: 100%" />
        </template>
      </el-table-column>
      <el-table-column label="单位成本" width="90" align="right">
        <template #default="scope">{{ fmtMoney(scope.row.unitCost) }}</template>
      </el-table-column>
      <el-table-column label="预估金额" width="100" align="right">
        <template #default="scope">{{ fmtMoney(num(scope.row.qty) * num(scope.row.unitCost)) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="60" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="sum-bar">
      <span>共 {{ rows.length }} 行</span>
      <span>合计数量 <b>{{ fmtQty(totalQty) }}</b></span>
      <span>预估成本 <b>{{ fmtMoney(totalCost) }}</b>（以确认时库存成本为准）</span>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">保存草稿</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.text-muted {
  color: #909399;
  font-size: 12px;
}
.text-danger {
  color: #f56c6c;
}
.order-info {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}
.sum-bar {
  display: flex;
  gap: 24px;
  padding: 10px 4px 0;
  font-size: 13px;
  color: #606266;
}
.sum-bar b {
  color: #303133;
}
</style>
