<script setup lang="ts" name="SupplyPanel">
/**
 * 供货能力 / 阶梯价格 / 分配策略维护抽屉
 *
 * - 供货能力：供应商 + 物料维度的准入、MOQ/倍数、前置期、月产能，同供应商同物料唯一
 * - 阶梯价格：挂在供货能力下，按数量区间与有效期维护，服务端做区间/有效期防重叠
 * - 分配策略：按物料维护多家供应商的比例（固定比例合计必须 100%）或优先级
 */
import type { MaterialOption } from '@/types/api/plm/material/info'
import type { Supplier } from '@/types/api/erp/supplier/info'
import type {
  Agreement,
  SupplierMaterial,
  SupplierMaterialQueryParams,
  SupplierPrice,
  SupplierPriceQueryParams,
  SupplierSourceRule,
} from '@/types/api/erp/purchase/sourcing/agreement'
import { listAgreement } from '@/api/erp/purchase/sourcing/agreement'
import {
  delPrice,
  delSupply,
  listPrice,
  listRules,
  listSupply,
  savePrice,
  saveRules,
  saveSupply,
} from '@/api/erp/purchase/sourcing/sourcing'
import { listPurchaseMaterialOptions, listPurchaseSupplierOptions } from '@/api/erp/purchase/sourcing/option'

const emit = defineEmits<{ success: [] }>()
const { proxy } = getCurrentInstance()
const {
  erp_supplier_qual_status,
  erp_lead_time_type,
  erp_price_type,
  erp_price_status,
  erp_allocation_mode,
} = useDict(
  'erp_supplier_qual_status',
  'erp_lead_time_type',
  'erp_price_type',
  'erp_price_status',
  'erp_allocation_mode',
)

const visible = ref(false)
const activeTab = ref('supply')
const materialOptions = ref<MaterialOption[]>([])
const supplierOptions = ref<Supplier[]>([])
const agreementOptions = ref<Agreement[]>([])
const optionsLoaded = ref(false)

/* ---------------- 供货能力 ---------------- */
const supplyQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  supplierId: undefined,
  materialId: undefined,
  qualificationStatus: undefined,
} as SupplierMaterialQueryParams)
const supplyList = ref<SupplierMaterial[]>([])
const supplyTotal = ref(0)
const supplyLoading = ref(false)
const supplyDialogVisible = ref(false)
const supplyDialogTitle = ref('')
const supplyFormRef = ref()
const supplySubmitting = ref(false)
const supplyForm = ref<SupplierMaterial>({})

const supplyRules = reactive({
  supplierId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  materialId: [{ required: true, message: '请选择物料', trigger: 'change' }],
  purchaseUom: [{ required: true, message: '采购单位不能为空', trigger: 'blur' }],
})

/* ---------------- 阶梯价格 ---------------- */
const priceQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  supplierId: undefined,
  materialId: undefined,
  priceType: undefined,
  priceStatus: undefined,
} as SupplierPriceQueryParams)
const priceList = ref<SupplierPrice[]>([])
const priceTotal = ref(0)
const priceLoading = ref(false)
const priceDialogVisible = ref(false)
const priceDialogTitle = ref('')
const priceFormRef = ref()
const priceSubmitting = ref(false)
const priceForm = ref<SupplierPrice>({})

const priceRules = reactive({
  supplierMaterialId: [{ required: true, message: '请选择供货关系', trigger: 'change' }],
  price: [{ required: true, message: '价格不能为空', trigger: 'blur' }],
  effectiveDate: [{ required: true, message: '生效日期不能为空', trigger: 'change' }],
  expiryDate: [{ required: true, message: '失效日期不能为空', trigger: 'change' }],
})

/* ---------------- 分配策略 ---------------- */
const ruleMaterialId = ref<string>()
const ruleGroup = ref('DEFAULT')
const ruleRows = ref<SupplierSourceRule[]>([])
const ruleSupplyOptions = ref<SupplierMaterial[]>([])
const ruleLoading = ref(false)
const ruleSaving = ref(false)

const rateSum = computed(() =>
  ruleRows.value
    .filter((row: SupplierSourceRule) => row.allocationMode === 'FIXED_RATE')
    .reduce((sum: number, row: SupplierSourceRule) => sum + Number(row.allocationRate || 0), 0),
)

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`
}

function oneYearLater(): string {
  const now = new Date()
  const next = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())
  return `${next.getFullYear()}-${`${next.getMonth() + 1}`.padStart(2, '0')}-${`${next.getDate()}`.padStart(2, '0')}`
}

function ensureOptions() {
  if (optionsLoaded.value) return
  optionsLoaded.value = true
  listPurchaseMaterialOptions().then((res) => (materialOptions.value = res.data || []))
  listPurchaseSupplierOptions().then((res) => (supplierOptions.value = res.data || []))
  listAgreement({ pageNum: 1, pageSize: 200, status: 'ACTIVE' }).then(
    (res) => (agreementOptions.value = res.rows || []),
  )
}

function open() {
  ensureOptions()
  visible.value = true
  loadSupply()
  loadPrice()
}

/* ---------------- 供货能力操作 ---------------- */
function loadSupply() {
  supplyLoading.value = true
  listSupply(supplyQuery)
    .then((res) => {
      supplyList.value = res.rows
      supplyTotal.value = res.total
    })
    .finally(() => {
      supplyLoading.value = false
    })
}

function openSupplyDialog(row?: SupplierMaterial) {
  if (row?.id) {
    supplyForm.value = { ...row }
    supplyDialogTitle.value = '修改供货能力'
  } else {
    supplyForm.value = {
      purchaseUom: 'PC',
      leadTime: 7,
      leadTimeType: 'CALENDAR_DAY',
      minOrderQty: 0,
      orderMultiple: 1,
      weightPricing: 0,
      preferredFlag: 0,
      qualificationStatus: 'QUALIFIED',
    }
    supplyDialogTitle.value = '新增供货能力'
  }
  supplyDialogVisible.value = true
}

function submitSupply() {
  supplyFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    supplySubmitting.value = true
    saveSupply(supplyForm.value)
      .then(() => {
        proxy.$modal.msgSuccess('保存成功')
        supplyDialogVisible.value = false
        loadSupply()
        emit('success')
      })
      .finally(() => {
        supplySubmitting.value = false
      })
  })
}

function handleDeleteSupply(row: SupplierMaterial) {
  proxy.$modal
    .confirm(`是否删除「${row.supplierName || ''} - ${row.materialName || ''}」的供货能力？其价格与策略将一并删除。`)
    .then(() => delSupply(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      loadSupply()
    })
    .catch(() => {})
}

/* ---------------- 阶梯价格操作 ---------------- */
function loadPrice() {
  priceLoading.value = true
  listPrice(priceQuery)
    .then((res) => {
      priceList.value = res.rows
      priceTotal.value = res.total
    })
    .finally(() => {
      priceLoading.value = false
    })
}

function openPriceDialog(row?: SupplierPrice, supply?: SupplierMaterial) {
  if (row?.id) {
    priceForm.value = { ...row }
    priceDialogTitle.value = '修改阶梯价格'
  } else {
    priceForm.value = {
      supplierMaterialId: supply?.id,
      priceType: 'AGREEMENT',
      currency: 'CNY',
      priceUom: supply?.purchaseUom,
      priceUnitQty: 1,
      taxIncluded: 1,
      taxRate: 13,
      minQty: 0,
      effectiveDate: today(),
      expiryDate: oneYearLater(),
      priceStatus: 'ACTIVE',
    }
    priceDialogTitle.value = '新增阶梯价格'
  }
  priceDialogVisible.value = true
}

/** 从供货行跳转维护价格：切到价格页签并按该供货关系过滤 */
function jumpToPrice(row: SupplierMaterial) {
  activeTab.value = 'price'
  priceQuery.supplierId = row.supplierId
  priceQuery.materialId = row.materialId
  priceQuery.pageNum = 1
  loadPrice()
  openPriceDialog(undefined, row)
}

function submitPrice() {
  priceFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    priceSubmitting.value = true
    savePrice(priceForm.value)
      .then(() => {
        proxy.$modal.msgSuccess('保存成功')
        priceDialogVisible.value = false
        loadPrice()
      })
      .finally(() => {
        priceSubmitting.value = false
      })
  })
}

function handleDeletePrice(row: SupplierPrice) {
  proxy.$modal
    .confirm('是否确认删除该条阶梯价格？')
    .then(() => delPrice(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      loadPrice()
    })
    .catch(() => {})
}

/* ---------------- 分配策略操作 ---------------- */
function loadSupplyOptionsByMaterial(materialId: string) {
  return listSupply({ pageNum: 1, pageSize: 200, materialId } as SupplierMaterialQueryParams).then(
    (res) => (ruleSupplyOptions.value = res.rows || []),
  )
}

function loadRules() {
  if (!ruleMaterialId.value) {
    ruleRows.value = []
    return
  }
  ruleLoading.value = true
  loadSupplyOptionsByMaterial(ruleMaterialId.value)
  listRules(ruleMaterialId.value)
    .then((res) => {
      ruleRows.value = (res.data || []).map((row) => ({ ...row }))
    })
    .finally(() => {
      ruleLoading.value = false
    })
}

function addRuleRow() {
  ruleRows.value.push({
    supplierMaterialId: undefined,
    allocationMode: 'FIXED_RATE',
    allocationRate: 0,
    priority: ruleRows.value.length + 1,
    effectiveDate: today(),
    expiryDate: oneYearLater(),
  })
}

function removeRuleRow(index: number) {
  ruleRows.value = ruleRows.value.filter((_: SupplierSourceRule, idx: number) => idx !== index)
}

function saveRuleRows() {
  if (!ruleMaterialId.value) {
    proxy.$modal.msgWarning('请先选择物料')
    return
  }
  if (ruleRows.value.some((row: SupplierSourceRule) => !row.supplierMaterialId)) {
    proxy.$modal.msgWarning('存在未选择供应商的策略行')
    return
  }
  if (ruleRows.value.some((row: SupplierSourceRule) => row.allocationMode === 'FIXED_RATE') && Math.abs(rateSum.value - 100) > 0.0001) {
    proxy.$modal.msgWarning(`固定比例模式下分配比例合计必须为 100%，当前为 ${rateSum.value}%`)
    return
  }
  ruleSaving.value = true
  saveRules({
    materialId: ruleMaterialId.value,
    allocationGroup: ruleGroup.value || 'DEFAULT',
    rules: ruleRows.value,
  })
    .then(() => {
      proxy.$modal.msgSuccess('策略已保存')
      loadRules()
    })
    .finally(() => {
      ruleSaving.value = false
    })
}

/** 供货物料下拉的显示文案 */
function supplyLabel(supply?: SupplierMaterial): string {
  if (!supply) return ''
  return `${supply.supplierName || supply.supplierId} - ${supply.materialName || supply.materialId}`
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" title="供货能力与报价" size="82%" append-to-body destroy-on-close>
    <el-tabs v-model="activeTab">
      <!-- 供货能力 -->
      <el-tab-pane label="供货能力" name="supply">
        <el-form :model="supplyQuery" inline>
          <el-form-item label="供应商">
            <el-select v-model="supplyQuery.supplierId" placeholder="全部" clearable filterable style="width: 180px">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="supplier.supplierName"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="物料">
            <el-select
              v-model="supplyQuery.materialId"
              placeholder="全部"
              clearable
              filterable
              style="width: 220px"
            >
              <el-option
                v-for="material in materialOptions"
                :key="material.id"
                :label="`${material.materialCode} ${material.materialName}`"
                :value="material.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="供货资格">
            <el-select v-model="supplyQuery.qualificationStatus" placeholder="全部" clearable style="width: 140px">
              <el-option
                v-for="dict in erp_supplier_qual_status"
                :key="dict.value"
                :label="dict.label"
                :value="dict.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="loadSupply">搜索</el-button>
            <el-button v-hasPermi="['purchase:supply:edit']" type="primary" plain icon="Plus" @click="openSupplyDialog()">
              新增
            </el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="supplyLoading" :data="supplyList" border size="small">
          <el-table-column label="供应商" prop="supplierName" min-width="170" show-overflow-tooltip />
          <el-table-column label="物料" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.materialCode }} {{ row.materialName }}</template>
          </el-table-column>
          <el-table-column label="厂商料号" prop="supplierPartNo" width="120" show-overflow-tooltip />
          <el-table-column label="采购单位" prop="purchaseUom" width="90" align="center" />
          <el-table-column label="MOQ" prop="minOrderQty" width="90" align="right" />
          <el-table-column label="倍数" prop="orderMultiple" width="80" align="right" />
          <el-table-column label="前置期" width="100" align="center">
            <template #default="{ row }">{{ row.leadTime }} 天</template>
          </el-table-column>
          <el-table-column label="月产能" prop="monthlyCapacity" width="100" align="right" />
          <el-table-column label="资格" width="100" align="center">
            <template #default="{ row }">
              <dict-tag :options="erp_supplier_qual_status" :value="row.qualificationStatus" />
            </template>
          </el-table-column>
          <el-table-column label="优选" width="70" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.preferredFlag === 1" type="success" size="small">是</el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="价格数" prop="priceCount" width="80" align="center" />
          <el-table-column label="操作" width="180" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-hasPermi="['purchase:price:edit']" link type="primary" @click="jumpToPrice(row)">
                价格
              </el-button>
              <el-button v-hasPermi="['purchase:supply:edit']" link type="primary" @click="openSupplyDialog(row)">
                编辑
              </el-button>
              <el-button v-hasPermi="['purchase:supply:edit']" link type="danger" @click="handleDeleteSupply(row)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <pagination
          v-show="supplyTotal > 0"
          v-model:page="supplyQuery.pageNum"
          v-model:limit="supplyQuery.pageSize"
          :total="supplyTotal"
          @pagination="loadSupply"
        />
      </el-tab-pane>

      <!-- 阶梯价格 -->
      <el-tab-pane label="阶梯价格" name="price">
        <el-form :model="priceQuery" inline>
          <el-form-item label="供应商">
            <el-select v-model="priceQuery.supplierId" placeholder="全部" clearable filterable style="width: 180px">
              <el-option
                v-for="supplier in supplierOptions"
                :key="supplier.id"
                :label="supplier.supplierName"
                :value="supplier.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="物料">
            <el-select v-model="priceQuery.materialId" placeholder="全部" clearable filterable style="width: 220px">
              <el-option
                v-for="material in materialOptions"
                :key="material.id"
                :label="`${material.materialCode} ${material.materialName}`"
                :value="material.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="价格类型">
            <el-select v-model="priceQuery.priceType" placeholder="全部" clearable style="width: 130px">
              <el-option v-for="dict in erp_price_type" :key="dict.value" :label="dict.label" :value="dict.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" icon="Search" @click="loadPrice">搜索</el-button>
            <el-button v-hasPermi="['purchase:price:edit']" type="primary" plain icon="Plus" @click="openPriceDialog()">
              新增
            </el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="priceLoading" :data="priceList" border size="small">
          <el-table-column label="供应商" prop="supplierName" min-width="160" show-overflow-tooltip />
          <el-table-column label="物料" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">{{ row.materialCode }} {{ row.materialName }}</template>
          </el-table-column>
          <el-table-column label="类型" width="100" align="center">
            <template #default="{ row }">
              <dict-tag :options="erp_price_type" :value="row.priceType" />
            </template>
          </el-table-column>
          <el-table-column label="报价" width="130" align="right">
            <template #default="{ row }">
              {{ row.taxIncluded === 1 ? '含税' : '未税' }} {{ row.price }}
            </template>
          </el-table-column>
          <el-table-column label="计价基数" width="110" align="right">
            <template #default="{ row }">{{ row.priceUnitQty }} {{ row.priceUom }}</template>
          </el-table-column>
          <el-table-column label="阶梯区间" width="140" align="center">
            <template #default="{ row }">
              {{ row.minQty }} ~ {{ row.maxQty ?? '∞' }}
            </template>
          </el-table-column>
          <el-table-column label="有效期" width="200" align="center">
            <template #default="{ row }">{{ row.effectiveDate }} ~ {{ row.expiryDate }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <dict-tag :options="erp_price_status" :value="row.priceStatus" />
            </template>
          </el-table-column>
          <el-table-column label="合约" prop="agreementNo" width="140" align="center" />
          <el-table-column label="操作" width="130" fixed="right" align="center">
            <template #default="{ row }">
              <el-button v-hasPermi="['purchase:price:edit']" link type="primary" @click="openPriceDialog(row)">
                编辑
              </el-button>
              <el-button v-hasPermi="['purchase:price:edit']" link type="danger" @click="handleDeletePrice(row)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <pagination
          v-show="priceTotal > 0"
          v-model:page="priceQuery.pageNum"
          v-model:limit="priceQuery.pageSize"
          :total="priceTotal"
          @pagination="loadPrice"
        />
      </el-tab-pane>

      <!-- 分配策略 -->
      <el-tab-pane label="分配策略" name="rule">
        <el-form inline>
          <el-form-item label="物料">
            <el-select
              v-model="ruleMaterialId"
              placeholder="请选择物料"
              filterable
              style="width: 280px"
              @change="loadRules"
            >
              <el-option
                v-for="material in materialOptions"
                :key="material.id"
                :label="`${material.materialCode} ${material.materialName}`"
                :value="material.id!"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="策略组">
            <el-input v-model="ruleGroup" placeholder="DEFAULT" style="width: 140px" />
          </el-form-item>
          <el-form-item>
            <el-button v-hasPermi="['purchase:rule:edit']" type="primary" plain icon="Plus" @click="addRuleRow">
              添加供应商
            </el-button>
            <el-button
              v-hasPermi="['purchase:rule:edit']"
              type="success"
              icon="Check"
              :loading="ruleSaving"
              @click="saveRuleRows"
            >
              保存策略
            </el-button>
          </el-form-item>
        </el-form>
        <el-alert
          class="rule-tip"
          type="info"
          :closable="false"
          show-icon
          title="固定比例模式下同组比例合计必须等于 100%；优先采购模式按优先级从小到大顺位下单。"
        />
        <el-table v-loading="ruleLoading" :data="ruleRows" border size="small">
          <el-table-column label="供应商 / 供货关系" min-width="240">
            <template #default="{ row }">
              <el-select v-model="row.supplierMaterialId" placeholder="选择供货关系" filterable style="width: 100%">
                <el-option
                  v-for="supply in ruleSupplyOptions"
                  :key="supply.id"
                  :label="supplyLabel(supply)"
                  :value="supply.id!"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="分配模式" width="140">
            <template #default="{ row }">
              <el-select v-model="row.allocationMode">
                <el-option
                  v-for="dict in erp_allocation_mode"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="分配比例(%)" width="130">
            <template #default="{ row }">
              <el-input-number
                v-model="row.allocationRate"
                :min="0"
                :max="100"
                :precision="2"
                :controls="false"
                style="width: 100%"
                :disabled="row.allocationMode !== 'FIXED_RATE'"
              />
            </template>
          </el-table-column>
          <el-table-column label="优先级" width="100">
            <template #default="{ row }">
              <el-input-number v-model="row.priority" :min="1" :precision="0" :controls="false" style="width: 100%" />
            </template>
          </el-table-column>
          <el-table-column label="生效日期" width="150">
            <template #default="{ row }">
              <el-date-picker v-model="row.effectiveDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </template>
          </el-table-column>
          <el-table-column label="结束日期" width="150">
            <template #default="{ row }">
              <el-date-picker v-model="row.expiryDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" @click="removeRuleRow($index)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="rule-total">
          固定比例合计：<b :class="{ 'rule-total-bad': Math.abs(rateSum - 100) > 0.0001 }">{{ rateSum }}%</b>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 供货能力编辑 -->
    <el-dialog v-model="supplyDialogVisible" :title="supplyDialogTitle" width="720px" append-to-body destroy-on-close>
      <el-form ref="supplyFormRef" :model="supplyForm" :rules="supplyRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="供应商" prop="supplierId">
              <el-select
                v-model="supplyForm.supplierId"
                filterable
                style="width: 100%"
                :disabled="!!supplyForm.id"
              >
                <el-option
                  v-for="supplier in supplierOptions"
                  :key="supplier.id"
                  :label="`${supplier.supplierCode || ''} ${supplier.supplierName || ''}`"
                  :value="supplier.id!"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="物料" prop="materialId">
              <el-select
                v-model="supplyForm.materialId"
                filterable
                style="width: 100%"
                :disabled="!!supplyForm.id"
              >
                <el-option
                  v-for="material in materialOptions"
                  :key="material.id"
                  :label="`${material.materialCode} ${material.materialName}`"
                  :value="material.id!"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="厂商料号">
              <el-input v-model="supplyForm.supplierPartNo" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="采购单位" prop="purchaseUom">
              <el-input v-model="supplyForm.purchaseUom" maxlength="16" placeholder="PC / KG / M" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="前置期(天)">
              <el-input-number
                v-model="supplyForm.leadTime"
                :min="0"
                :precision="0"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="前置期口径">
              <el-select v-model="supplyForm.leadTimeType" style="width: 100%">
                <el-option
                  v-for="dict in erp_lead_time_type"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="最小采购量">
              <el-input-number
                v-model="supplyForm.minOrderQty"
                :min="0"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="采购倍数">
              <el-input-number
                v-model="supplyForm.orderMultiple"
                :min="0.0001"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="经济订购量">
              <el-input-number
                v-model="supplyForm.eoq"
                :min="0"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="月供应能力">
              <el-input-number
                v-model="supplyForm.monthlyCapacity"
                :min="0"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="产能单位">
              <el-input v-model="supplyForm.capacityUom" maxlength="16" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="材料来源地">
              <el-input v-model="supplyForm.sourcePlace" maxlength="32" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供货资格">
              <el-select v-model="supplyForm.qualificationStatus" style="width: 100%">
                <el-option
                  v-for="dict in erp_supplier_qual_status"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="优选">
              <el-switch v-model="supplyForm.preferredFlag" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="重量计价">
              <el-switch v-model="supplyForm.weightPricing" :active-value="1" :inactive-value="0" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="supplyForm.remark" type="textarea" :rows="2" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="supplyDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="supplySubmitting" @click="submitSupply">确定</el-button>
      </template>
    </el-dialog>

    <!-- 阶梯价格编辑 -->
    <el-dialog v-model="priceDialogVisible" :title="priceDialogTitle" width="720px" append-to-body destroy-on-close>
      <el-form ref="priceFormRef" :model="priceForm" :rules="priceRules" label-width="100px">
        <el-row :gutter="16">
          <el-col :span="24">
            <el-form-item label="供货关系" prop="supplierMaterialId">
              <el-select v-model="priceForm.supplierMaterialId" filterable style="width: 100%">
                <el-option
                  v-for="supply in supplyList.concat(ruleSupplyOptions)"
                  :key="supply.id"
                  :label="supplyLabel(supply)"
                  :value="supply.id!"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="价格类型">
              <el-select v-model="priceForm.priceType" style="width: 100%">
                <el-option v-for="dict in erp_price_type" :key="dict.value" :label="dict.label" :value="dict.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源合约">
              <el-select
                v-model="priceForm.agreementId"
                clearable
                filterable
                style="width: 100%"
                :disabled="priceForm.priceType !== 'AGREEMENT'"
              >
                <el-option
                  v-for="agreement in agreementOptions"
                  :key="agreement.id"
                  :label="`${agreement.agreementNo} ${agreement.agreementName}`"
                  :value="agreement.id!"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="报价" prop="price">
              <el-input-number
                v-model="priceForm.price"
                :min="0"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计价基数">
              <el-input-number
                v-model="priceForm.priceUnitQty"
                :min="0.0001"
                :precision="4"
                :controls="false"
                style="width: 60%"
              />
              <el-input v-model="priceForm.priceUom" maxlength="16" style="width: 38%; margin-left: 2%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="是否含税">
              <el-radio-group v-model="priceForm.taxIncluded">
                <el-radio :value="1">含税</el-radio>
                <el-radio :value="0">未税</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="税率(%)">
              <el-input-number
                v-model="priceForm.taxRate"
                :min="0"
                :max="100"
                :precision="2"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="阶梯下限">
              <el-input-number
                v-model="priceForm.minQty"
                :min="0"
                :precision="4"
                :controls="false"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="阶梯上限">
              <el-input-number
                v-model="priceForm.maxQty"
                :min="0"
                :precision="4"
                :controls="false"
                placeholder="空表示无上限"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveDate">
              <el-date-picker
                v-model="priceForm.effectiveDate"
                type="date"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期" prop="expiryDate">
              <el-date-picker
                v-model="priceForm.expiryDate"
                type="date"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="价格状态">
              <el-select v-model="priceForm.priceStatus" style="width: 100%">
                <el-option
                  v-for="dict in erp_price_status"
                  :key="dict.value"
                  :label="dict.label"
                  :value="dict.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="调价原因">
              <el-input v-model="priceForm.changeReason" type="textarea" :rows="2" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="priceDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="priceSubmitting" @click="submitPrice">确定</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<style scoped>
.rule-tip {
  margin-bottom: 10px;
}

.rule-total {
  margin-top: 10px;
  text-align: right;
  font-size: 13px;
  color: #606266;
}

.rule-total-bad {
  color: #f56c6c;
}
</style>
