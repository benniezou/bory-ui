<script setup lang="ts" name="AssetFormDrawer">
/**
 * 资产建档 / 主档编辑抽屉
 *
 * - 建档：基础信息 + 分类扩展（按大类动态渲染）+ 采购关联 + 可生产产品（仅设备）整单提交
 * - 编辑：后端只允许维护基础信息（扩展/产品/采购关联显式拒绝），部门/保管人/地点走变更单
 * - 编号留空由编码中心发号；编辑时编号与大类不可变
 * - 财务锁（已计提折旧）下原值/残值率/寿命/折旧方法只读
 * - 已报废资产仅备注可改（与后端 updateAsset 守卫一致）
 */
import type { AssetDetail, AssetInfoForm } from '@/types/api/asset/info'
import type { SiteNode } from '@/types/api/site'
import type { SysUser, TreeSelect } from '@/types'
import { addAsset, getAsset, updateAsset } from '@/api/asset/info'
import { querySelectableSites } from '@/api/site'
import { deptTreeSelect, listUser } from '@/api/system/user'
import EquipmentForm from './EquipmentForm.vue'
import ComputerForm from './ComputerForm.vue'
import ServerForm from './ServerForm.vue'
import CameraForm from './CameraForm.vue'
import PurchaseRelationForm from './PurchaseRelationForm.vue'
import ProductEditor from './ProductEditor.vue'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_category, erp_asset_depreciation_method } = useDict(
  'erp_asset_category',
  'erp_asset_depreciation_method',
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
const userOptions = ref<SysUser[]>([])

const form = reactive<AssetInfoForm>({})

const rules = {
  assetName: [{ required: true, message: '资产名称不能为空', trigger: 'blur' }],
  assetCategory: [{ required: true, message: '资产大类不能为空', trigger: 'change' }],
  originalValue: [{ required: true, message: '原值不能为空', trigger: 'blur' }],
  residualRate: [{ required: true, message: '残值率不能为空', trigger: 'blur' }],
  usefulLifeMonths: [{ required: true, message: '使用寿命不能为空', trigger: 'blur' }],
}

/** 预计净残值预览（与服务端口径一致：原值 × 残值率 / 100，两位小数） */
const residualPreview = computed(() => {
  const original = Number(form.originalValue ?? 0)
  const rate = Number(form.residualRate ?? 0)
  return ((original * rate) / 100).toFixed(2)
})

function resetForm() {
  Object.assign(form, {
    id: undefined,
    assetCode: '',
    assetName: '',
    assetCategory: 'EQUIPMENT',
    specModel: '',
    serialNo: '',
    brand: '',
    unit: '台',
    purchaseDate: undefined,
    enableDate: undefined,
    originalValue: undefined,
    residualRate: 5,
    usefulLifeMonths: 60,
    depreciationMethod: 'STRAIGHT_LINE',
    deptId: undefined,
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
        assetCategory: asset.assetCategory,
        specModel: asset.specModel,
        serialNo: asset.serialNo,
        brand: asset.brand,
        unit: asset.unit,
        purchaseDate: asset.purchaseDate,
        enableDate: asset.enableDate,
        originalValue: asset.originalValue,
        residualRate: asset.residualRate,
        usefulLifeMonths: asset.usefulLifeMonths,
        depreciationMethod: asset.depreciationMethod,
        deptId: asset.deptId,
        custodianId: asset.custodianId,
        siteId: asset.siteId,
        remark: asset.remark,
      })
      financeLocked.value = Number(asset.accumulatedDepreciation ?? 0) > 0
      scrappedLocked.value = asset.assetStatus === 'SCRAPPED'
    })
    .finally(() => {
      loading.value = false
    })
}

/** 分类扩展必填项校验（子表单无独立 el-form，提交前手工校验） */
function validateExtension(): boolean {
  const category = form.assetCategory
  if (category === 'EQUIPMENT' && !form.equipment?.equipmentType) {
    proxy?.$modal.msgError('请选择设备类型')
    return false
  }
  if (category === 'COMPUTER' && !form.computer?.computerType) {
    proxy?.$modal.msgError('请选择电脑类型')
    return false
  }
  if (category === 'SERVER' && !form.server?.hostname?.trim()) {
    proxy?.$modal.msgError('服务器主机名不能为空')
    return false
  }
  if (category === 'CAMERA' && !form.camera?.cameraType) {
    proxy?.$modal.msgError('请选择摄像头类型')
    return false
  }
  if (category === 'CAMERA' && !form.camera?.ipAddress?.trim()) {
    proxy?.$modal.msgError('摄像头 IP 地址不能为空')
    return false
  }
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
    assetCategory: category,
    specModel: form.specModel,
    serialNo: form.serialNo,
    brand: form.brand,
    unit: form.unit,
    purchaseDate: form.purchaseDate,
    enableDate: form.enableDate,
    originalValue: form.originalValue,
    residualRate: form.residualRate,
    usefulLifeMonths: form.usefulLifeMonths,
    depreciationMethod: form.depreciationMethod,
    deptId: form.deptId || undefined,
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
    assetCategory: form.assetCategory,
    specModel: form.specModel,
    serialNo: form.serialNo,
    brand: form.brand,
    unit: form.unit,
    purchaseDate: form.purchaseDate,
    enableDate: form.enableDate,
    originalValue: form.originalValue,
    residualRate: form.residualRate,
    usefulLifeMonths: form.usefulLifeMonths,
    depreciationMethod: form.depreciationMethod,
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
              <el-form-item label="资产大类" prop="assetCategory">
                <el-select v-model="form.assetCategory" :disabled="isEdit" style="width: 100%">
                  <el-option v-for="item in erp_asset_category" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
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
              <el-form-item label="使用部门" prop="deptId">
                <el-tree-select
                  v-model="form.deptId"
                  :data="deptOptions"
                  :props="{ label: 'label', value: 'id', children: 'children' }"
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
            :title="`当前大类为「${form.assetCategory}」，仅可维护对应扩展信息；切换大类后自动切换表单。`"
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
.drawer-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
