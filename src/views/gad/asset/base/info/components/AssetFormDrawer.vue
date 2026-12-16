<script setup lang="ts" name="AssetFormDrawer">
/**
 * 资产建档 / 主档编辑抽屉
 *
 * - 建档：基础信息 + 分类扩展（按大类动态渲染，全部可选填）+ 采购关联 + 可生产产品（仅设备）整单提交
 * - 编辑：后端只允许维护基础信息（扩展/产品/采购关联显式拒绝），部门/保管人/地点走变更单
 * - 编号留空由编码中心发号；编辑时编号与大类不可变
 * - 资产分类只能选择启用中的末级分类，建档必填；已归类资产不允许直接改分类
 * - 分类默认折旧参数在选中分类时带出，允许按资产实际情况修改；带出值不落库不缓存
 * - 财务锁（已计提折旧）下原值/残值率/寿命/折旧方法只读
 * - 已报废资产仅备注可改（与后端 updateAsset 守卫一致）
 */
import type { AssetDetail, AssetInfoForm } from '@/types/api/gad/asset/base/info'
import type { SiteNode } from '@/types/api/gad/site'
import type { User, TreeSelect } from '@/types'
import { addAsset, getAsset, updateAsset } from '@/api/gad/asset/base/info'
import { getCategoryDepreciation, listLeafCategories } from '@/api/gad/asset/base/category'
import type { AssetCategoryNode } from '@/types/api/gad/asset/base/category'
import { querySelectableSites } from '@/api/gad/site'
import { deptTreeSelect, listUser } from '@/api/system/access/user'
import EquipmentForm from './EquipmentForm.vue'
import ComputerForm from './ComputerForm.vue'
import ServerForm from './ServerForm.vue'
import CameraForm from './CameraForm.vue'
import PurchaseRelationForm from './PurchaseRelationForm.vue'
import ProductEditor from './ProductEditor.vue'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const {
  erp_asset_category,
  erp_asset_depreciation_method,
  erp_asset_depreciation_start_rule,
  erp_asset_source_type,
  erp_asset_tax_type,
} = useDict(
  'erp_asset_category',
  'erp_asset_depreciation_method',
  'erp_asset_depreciation_start_rule',
  'erp_asset_source_type',
  'erp_asset_tax_type',
)

const visible = ref(false)
const activeTab = ref('base')
const submitting = ref(false)
const loading = ref(false)
const isEdit = ref(false)
const financeLocked = ref(false)
const scrappedLocked = ref(false)
const formRef = ref()
const siteOptions = ref<SiteNode[]>([])
const deptOptions = ref<TreeSelect[]>([])
const userOptions = ref<User[]>([])
const categoryOptions = ref<AssetCategoryNode[]>([])
/** 分类默认折旧参数带出提示 */
const categoryHint = ref('')
/** 分类树选择器选项：编码 + 名称，非末级节点禁用 */
const categorySelectOptions = computed(() => toSelectOptions(categoryOptions.value))
/** 已归类资产不允许直接改分类（变更需走资产分类调整流程） */
const categoryLocked = ref(false)

const form = reactive<AssetInfoForm>({})

const rules = {
  assetName: [{ required: true, message: '资产名称不能为空', trigger: 'blur' }],
  assetCategory: [{ required: true, message: '资产大类不能为空', trigger: 'change' }],
  categoryId: [{ required: true, message: '请选择末级资产分类', trigger: 'change' }],
  acquisitionType: [{ required: true, message: '请选择取得方式', trigger: 'change' }],
  originalValue: [{ required: true, message: '原值不能为空', trigger: 'blur' }],
}

/** 预计净残值预览（与服务端口径一致：原值 × 残值率 / 100，两位小数） */
const residualPreview = computed(() => {
  const original = Number(form.originalValue ?? 0)
  const rate = Number(form.residualRate ?? 0)
  return ((original * rate) / 100).toFixed(2)
})

/** 大类字典标签：分类扩展页提示用（未选大类时为空） */
const assetCategoryLabel = computed(
  () => erp_asset_category.value.find((item: any) => item.value === form.assetCategory)?.label || '',
)

function resetForm() {
  Object.assign(form, {
    id: undefined,
    assetCode: '',
    assetName: '',
    aliasName: '',
    assetCategory: undefined,
    specModel: '',
    serialNo: '',
    nameplateNo: '',
    brand: '',
    manufacturer: '',
    agent: '',
    taxType: undefined,
    unit: '台',
    acquisitionType: undefined,
    purchaseDate: undefined,
    enableDate: undefined,
    originalValue: undefined,
    categoryId: undefined,
    categoryCode: '',
    categoryName: '',
    residualRate: undefined,
    usefulLifeMonths: undefined,
    depreciationMethod: 'STRAIGHT_LINE',
    depreciationStartRule: 'NEXT_MONTH',
    depreciationStartDate: undefined,
    deptId: undefined,
    responsiblePerson: '',
    mgmtCategory: '',
    custodianId: undefined,
    siteId: undefined,
    remark: '',
    equipment: { equipmentType: '', maintenanceCycleDays: 30, runningStatus: 'NORMAL' },
    computer: { computerType: '' },
    server: { hostname: '' },
    camera: { cameraType: '', onlineStatus: 'ONLINE' },
    purchaseRelation: {},
    products: [],
  })
  financeLocked.value = false
  scrappedLocked.value = false
  categoryLocked.value = false
  categoryHint.value = ''
}

function loadOptions() {
  if (siteOptions.value.length === 0) {
    querySelectableSites({ onlyEnabled: true }).then((res) => {
      siteOptions.value = res.data || []
    })
  }
  if (deptOptions.value.length === 0) {
    deptTreeSelect().then((res) => {
      deptOptions.value = (res.data as unknown as TreeSelect[]) || []
    })
  }
  if (userOptions.value.length === 0) {
    listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
      userOptions.value = res.rows || []
    })
  }
  if (categoryOptions.value.length === 0) {
    listLeafCategories().then((res) => {
      categoryOptions.value = res.data || []
    })
  }
}

function open(id?: string) {
  visible.value = true
  activeTab.value = 'base'
  isEdit.value = !!id
  resetForm()
  loadOptions()
  if (id) {
    loadAsset(id)
  }
}

function loadAsset(id: string) {
  loading.value = true
  getAsset(id)
    .then((res) => {
      const detail: AssetDetail = res.data || ({} as AssetDetail)
      const asset = detail.asset
      if (!asset) return
      Object.assign(form, {
        id: asset.id,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        aliasName: asset.aliasName,
        assetCategory: asset.assetCategory,
        categoryId: asset.categoryId,
        categoryCode: asset.categoryCode,
        categoryName: asset.categoryName,
        specModel: asset.specModel,
        serialNo: asset.serialNo,
        nameplateNo: asset.nameplateNo,
        brand: asset.brand,
        manufacturer: asset.manufacturer,
        agent: asset.agent,
        unit: asset.unit,
        acquisitionType: asset.acquisitionType,
        taxType: asset.taxType,
        purchaseDate: asset.purchaseDate,
        enableDate: asset.enableDate,
        originalValue: asset.originalValue,
        residualRate: asset.residualRate,
        usefulLifeMonths: asset.usefulLifeMonths,
        depreciationMethod: asset.depreciationMethod,
        depreciationStartRule: asset.depreciationStartRule || 'NEXT_MONTH',
        depreciationStartDate: asset.depreciationStartDate,
        deptId: asset.deptId,
        responsiblePerson: asset.responsiblePerson,
        mgmtCategory: asset.mgmtCategory,
        custodianId: asset.custodianId,
        siteId: asset.siteId,
        remark: asset.remark,
      })
      financeLocked.value = Number(asset.accumulatedDepreciation ?? 0) > 0
      scrappedLocked.value = asset.assetStatus === 'SCRAPPED'
      categoryLocked.value = !!asset.categoryId
    })
    .finally(() => {
      loading.value = false
    })
}

function toSelectOptions(nodes: AssetCategoryNode[]): Record<string, any>[] {
  return nodes.map((node) => ({
    id: node.id,
    label: node.categoryCode + ' ' + node.categoryName,
    disabled: node.disabled === true || node.isLeaf !== 1,
    children: node.children && node.children.length > 0 ? toSelectOptions(node.children) : undefined,
  }))
}

function flattenCategory(nodes: AssetCategoryNode[], result: AssetCategoryNode[] = []): AssetCategoryNode[] {
  nodes.forEach((node) => {
    result.push(node)
    if (node.children && node.children.length > 0) {
      flattenCategory(node.children, result)
    }
  })
  return result
}

/**
 * 选中末级分类后带出分类快照与默认折旧参数。
 * 只服务于前端回填：保存时以后端解析结果为准，分类默认值不会覆盖已建档资产。
 */
function handleCategoryChange(value?: string) {
  categoryHint.value = ''
  if (!value) {
    form.categoryCode = ''
    form.categoryName = ''
    return
  }
  const node = flattenCategory(categoryOptions.value).find((item) => item.id === value)
  form.categoryCode = node?.categoryCode || ''
  form.categoryName = node?.categoryName || ''
  // 已计提折旧的资产不允许覆盖实际折旧参数，只更新分类快照
  if (isEdit.value && financeLocked.value) return
  getCategoryDepreciation(value)
    .then((res) => {
      const rule = res.data
      if (!rule || rule.configured !== true) {
        categoryHint.value = '该分类尚未配置完整的默认折旧参数，请人工填写预计使用年限与净残值率。'
        return
      }
      categoryHint.value = '已带出分类默认折旧参数，可按资产实际情况调整；保存后以资产档案参数为准。'
      form.depreciationMethod = rule.depreciationMethod || form.depreciationMethod || 'STRAIGHT_LINE'
      form.usefulLifeMonths = rule.usefulLifeMonths ?? form.usefulLifeMonths
      form.residualRate = rule.residualRate ?? form.residualRate
      form.depreciationStartRule = rule.depreciationStartRule || form.depreciationStartRule || 'NEXT_MONTH'
    })
    .catch(() => undefined)
}

/** 折旧参数提交前校验：年限/残值率为空时由用户补齐，不由前端臆造默认值 */
function validateDepreciation(): boolean {
  if (financeLocked.value || scrappedLocked.value) return true
  if (form.usefulLifeMonths === undefined || form.usefulLifeMonths === null) {
    proxy?.$modal.msgError('请填写预计使用年限（月），分类未配置默认值时必须人工填写')
    return false
  }
  if (form.residualRate === undefined || form.residualRate === null) {
    proxy?.$modal.msgError('请填写预计净残值率，分类未配置默认值时必须人工填写')
    return false
  }
  if (form.depreciationStartRule === 'MANUAL' && !form.depreciationStartDate) {
    proxy?.$modal.msgError('折旧起算规则为「人工指定」时必须填写折旧开始日期')
    return false
  }
  return true
}

/**
 * 提交前校验：分类扩展全部可选填（不是所有固定资产都是设备），
 * 仅在已添加「可生产产品」行时要求行内完整。
 */
function validateExtension(): boolean {
  const products = form.products || []
  const materials = new Set<string>()
  for (let i = 0; i < products.length; i++) {
    const row = products[i]
    if (!row.materialId) {
      proxy?.$modal.msgError(`第 ${i + 1} 个可生产产品未选择物料`)
      return false
    }
    if (materials.has(row.materialId)) {
      proxy?.$modal.msgError(`可生产产品存在重复物料（第 ${i + 1} 行）`)
      return false
    }
    materials.add(row.materialId)
  }
  return true
}

function hasPurchasePayload(): boolean {
  const relation = form.purchaseRelation || {}
  return !!(relation.purchaseOrderNo || relation.receiptNo || relation.supplierName || relation.warrantyExpireDate)
}

function buildCreatePayload(): AssetInfoForm {
  const category = form.assetCategory
  const payload: AssetInfoForm = {
    assetCode: form.assetCode?.trim() || undefined,
    assetName: form.assetName,
    aliasName: form.aliasName,
    assetCategory: category,
    specModel: form.specModel,
    serialNo: form.serialNo,
    nameplateNo: form.nameplateNo,
    brand: form.brand,
    manufacturer: form.manufacturer,
    agent: form.agent,
    unit: form.unit,
    acquisitionType: form.acquisitionType,
    taxType: form.taxType,
    purchaseDate: form.purchaseDate,
    enableDate: form.enableDate,
    originalValue: form.originalValue,
    categoryId: form.categoryId,
    depreciationMethod: form.depreciationMethod,
    usefulLifeMonths: form.usefulLifeMonths,
    residualRate: form.residualRate,
    depreciationStartRule: form.depreciationStartRule,
    depreciationStartDate: form.depreciationStartDate,
    deptId: form.deptId || undefined,
    responsiblePerson: form.responsiblePerson,
    mgmtCategory: form.mgmtCategory,
    custodianId: form.custodianId || undefined,
    siteId: form.siteId || undefined,
    remark: form.remark,
  }
  if (category === 'EQUIPMENT') payload.equipment = form.equipment
  if (category === 'COMPUTER') payload.computer = form.computer
  if (category === 'SERVER') payload.server = form.server
  if (category === 'CAMERA') payload.camera = form.camera
  if (hasPurchasePayload()) payload.purchaseRelation = form.purchaseRelation
  if (category === 'EQUIPMENT' && form.products && form.products.length > 0) {
    payload.products = form.products
  }
  return payload
}

/** 编辑只回传基础信息：归属字段置空表示不变，扩展/产品/采购关联后端显式拒绝 */
function buildUpdatePayload(): AssetInfoForm {
  return {
    id: form.id,
    assetCode: form.assetCode,
    assetName: form.assetName,
    aliasName: form.aliasName,
    assetCategory: form.assetCategory,
    specModel: form.specModel,
    serialNo: form.serialNo,
    nameplateNo: form.nameplateNo,
    brand: form.brand,
    manufacturer: form.manufacturer,
    agent: form.agent,
    unit: form.unit,
    acquisitionType: form.acquisitionType,
    taxType: form.taxType,
    purchaseDate: form.purchaseDate,
    enableDate: form.enableDate,
    originalValue: form.originalValue,
    categoryId: form.categoryId,
    depreciationMethod: form.depreciationMethod,
    usefulLifeMonths: form.usefulLifeMonths,
    residualRate: form.residualRate,
    depreciationStartRule: form.depreciationStartRule,
    depreciationStartDate: form.depreciationStartDate,
    remark: form.remark,
  }
}

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!isEdit.value && !validateExtension()) return
      if (!validateDepreciation()) return
      submitting.value = true
      const action = isEdit.value
        ? updateAsset(buildUpdatePayload())
        : addAsset(buildCreatePayload())
      action
        .then(() => {
          proxy?.$modal.msgSuccess(isEdit.value ? '修改成功' : '建档成功')
          visible.value = false
          emit('success')
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

defineExpose({ open })
</script>

<template>
  <el-drawer v-model="visible" :title="isEdit ? '编辑资产' : '资产建档'" size="760px" destroy-on-close>
    <el-alert
      v-if="scrappedLocked"
      type="warning"
      :closable="false"
      show-icon
      title="资产已报废：仅备注可修改，其余字段只读。"
      style="margin-bottom: 12px"
    />
    <el-alert
      v-else-if="isEdit"
      type="info"
      :closable="false"
      show-icon
      title="主档编辑仅支持基础信息；部门/保管人/存放区域请通过变更单调整，分类扩展与采购关联只在建档时维护。"
      style="margin-bottom: 12px"
    />
    <el-alert
      v-else
      type="info"
      :closable="false"
      show-icon
      title="资产编号留空将由编码中心自动发号；指定保管人后资产状态自动置为「在用」，否则为「闲置」。"
      style="margin-bottom: 12px"
    />

    <el-form ref="formRef" :model="form" :rules="rules" v-loading="loading" label-width="100px">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基础信息" name="base">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="资产编号" prop="assetCode">
                <el-input
                  v-model="form.assetCode"
                  :disabled="isEdit"
                  placeholder="留空自动发号（AST-...）"
                  maxlength="64"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="资产名称" prop="assetName">
                <el-input
                  v-model="form.assetName"
                  :disabled="scrappedLocked"
                  placeholder="如：一号车间 CNC 机床"
                  maxlength="128"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="别名" prop="aliasName">
                <el-input v-model="form.aliasName" :disabled="scrappedLocked" placeholder="可选" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="资产大类" prop="assetCategory">
                <el-select v-model="form.assetCategory" :disabled="isEdit" style="width: 100%">
                  <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="资产分类" prop="categoryId">
                <el-tree-select
                  v-model="form.categoryId"
                  :data="categorySelectOptions"
                  :props="{ label: 'label', value: 'id', children: 'children', disabled: 'disabled' }"
                  node-key="id"
                  check-strictly
                  filterable
                  clearable
                  :disabled="categoryLocked || scrappedLocked"
                  placeholder="只能选择启用的末级分类"
                  style="width: 100%"
                  @change="handleCategoryChange"
                />
                <div v-if="categoryHint" class="category-hint">{{ categoryHint }}</div>
                <div v-else-if="categoryLocked" class="category-hint">
                  分类建档后不可直接修改，如需调整请走资产分类调整流程。
                </div>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="规格型号" prop="specModel">
                <el-input v-model="form.specModel" :disabled="scrappedLocked" placeholder="可选" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="序列号" prop="serialNo">
                <el-input v-model="form.serialNo" :disabled="scrappedLocked" placeholder="可选" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="铭牌编号" prop="nameplateNo">
                <el-input v-model="form.nameplateNo" :disabled="scrappedLocked" placeholder="铭牌/出厂序列号" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="制造厂商" prop="manufacturer">
                <el-input v-model="form.manufacturer" :disabled="scrappedLocked" placeholder="可选" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="代理厂商" prop="agent">
                <el-input v-model="form.agent" :disabled="scrappedLocked" placeholder="可选" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="品牌" prop="brand">
                <el-input v-model="form.brand" :disabled="scrappedLocked" placeholder="可选" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="计量单位" prop="unit">
                <el-input v-model="form.unit" :disabled="scrappedLocked" placeholder="默认：台" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="取得方式" prop="acquisitionType">
                <el-select v-model="form.acquisitionType" :disabled="scrappedLocked" style="width: 100%">
                  <el-option
                    v-for="item in erp_asset_source_type"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="税别" prop="taxType">
                <el-select v-model="form.taxType" clearable :disabled="scrappedLocked" style="width: 100%">
                  <el-option v-for="item in erp_asset_tax_type" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="购置日期" prop="purchaseDate">
                <el-date-picker
                  v-model="form.purchaseDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  :disabled="scrappedLocked"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="启用日期" prop="enableDate">
                <el-date-picker
                  v-model="form.enableDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  :disabled="scrappedLocked"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="原值" prop="originalValue">
                <el-input-number
                  v-model="form.originalValue"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  :disabled="financeLocked || scrappedLocked"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="残值率(%)" prop="residualRate">
                <el-input-number
                  v-model="form.residualRate"
                  :min="0"
                  :max="100"
                  :precision="2"
                  :controls="false"
                  :disabled="financeLocked || scrappedLocked"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="预计净残值">
                <el-input :model-value="residualPreview" disabled />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="使用寿命(月)" prop="usefulLifeMonths">
                <el-input-number
                  v-model="form.usefulLifeMonths"
                  :min="1"
                  :precision="0"
                  :controls="false"
                  :disabled="financeLocked || scrappedLocked"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="折旧方法" prop="depreciationMethod">
                <el-select v-model="form.depreciationMethod" :disabled="financeLocked || scrappedLocked" style="width: 100%">
                  <el-option
                    v-for="item in erp_asset_depreciation_method"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="起算规则" prop="depreciationStartRule">
                <el-select
                  v-model="form.depreciationStartRule"
                  :disabled="financeLocked || scrappedLocked"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in erp_asset_depreciation_start_rule"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="折旧开始日期" prop="depreciationStartDate">
                <el-date-picker
                  v-model="form.depreciationStartDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  :disabled="financeLocked || scrappedLocked || form.depreciationStartRule !== 'MANUAL'"
                  placeholder="人工指定起算规则时必填"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="使用部门" prop="deptId">
                <el-tree-select
                  v-model="form.deptId"
                  :data="deptOptions"
                  :props="{ label: 'label', value: 'id', children: 'children' }"
                  node-key="id"
                  default-expand-all
                  check-strictly
                  filterable
                  clearable
                  :disabled="isEdit"
                  placeholder="可选（编辑走变更单）"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="保管人" prop="custodianId">
                <el-select
                  v-model="form.custodianId"
                  filterable
                  clearable
                  :disabled="isEdit"
                  placeholder="指定后状态为在用"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in userOptions"
                    :key="item.userId"
                    :label="`${item.cnName || item.userName || '-'}（${item.userName || '-'}）`"
                    :value="item.userId"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="责任者" prop="responsiblePerson">
                <el-input v-model="form.responsiblePerson" :disabled="scrappedLocked" placeholder="可选" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="管理类别" prop="mgmtCategory">
                <el-input v-model="form.mgmtCategory" :disabled="scrappedLocked" placeholder="可选" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="存放地点" prop="siteId">
                <el-tree-select
                  v-model="form.siteId"
                  :data="siteOptions"
                  :props="{ label: 'siteName', value: 'id', children: 'children' }"
                  node-key="id"
                  check-strictly
                  filterable
                  clearable
                  :disabled="isEdit"
                  placeholder="可选（编辑走变更单）"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="24">
              <el-form-item label="备注" prop="remark">
                <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" maxlength="500" />
              </el-form-item>
            </el-col>
          </el-row>
        </el-tab-pane>

        <el-tab-pane v-if="!isEdit" label="分类扩展" name="extension">
          <el-alert
            type="warning"
            :closable="false"
            show-icon
            :title="assetCategoryLabel
              ? `当前大类为「${assetCategoryLabel}」，扩展信息全部可选填；切换大类后自动切换表单。`
              : '请先在基础信息中选择资产大类；扩展信息全部可选填。'"
            style="margin-bottom: 12px"
          />
          <EquipmentForm v-if="form.assetCategory === 'EQUIPMENT' && form.equipment" v-model="form.equipment" />
          <ComputerForm v-else-if="form.assetCategory === 'COMPUTER' && form.computer" v-model="form.computer" />
          <ServerForm v-else-if="form.assetCategory === 'SERVER' && form.server" v-model="form.server" />
          <CameraForm v-else-if="form.assetCategory === 'CAMERA' && form.camera" v-model="form.camera" />
          <el-empty v-else description="通用资产无需扩展信息" :image-size="80" />
        </el-tab-pane>

        <el-tab-pane v-if="!isEdit" label="采购关联" name="purchase">
          <PurchaseRelationForm v-if="form.purchaseRelation" v-model="form.purchaseRelation" />
        </el-tab-pane>

        <el-tab-pane v-if="!isEdit && form.assetCategory === 'EQUIPMENT'" label="可生产产品" name="products">
          <ProductEditor v-if="form.products" v-model="form.products" />
        </el-tab-pane>
      </el-tabs>
    </el-form>

    <template #footer>
      <div class="drawer-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.category-hint {
  width: 100%;
  margin-top: 2px;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
