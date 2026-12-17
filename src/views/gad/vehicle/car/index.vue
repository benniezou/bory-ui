<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="mb8">
      <el-form-item label="关键词">
        <el-input
          v-model="query.keyword"
          placeholder="编码 / 名称 / 车牌 / VIN"
          clearable
          style="width: 240px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="分类">
        <el-tree-select
          v-model="query.categoryId"
          :data="categoryTree"
          :props="{ label: 'categoryName', value: 'id', children: 'children' }"
          check-strictly
          clearable
          placeholder="全部"
          style="width: 220px"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.vehicleStatus" clearable placeholder="全部" style="width: 130px">
          <el-option label="正常" value="NORMAL" />
          <el-option label="锁定" value="LOCKED" />
          <el-option label="报废" value="SCRAPPED" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd">新增车辆</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          title="状态只有 正常 / 锁定 / 报废 三种；「是否可派车」由后端按未完成单据现算，不在这里维护"
        />
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="list">
      <el-table-column prop="vehicleCode" label="车辆编码" width="140" />
      <el-table-column prop="vehicleName" label="车辆名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="车牌" width="130">
        <template #default="{ row }">
          <span v-if="row.plateNo">{{ row.plateNo }}</span>
          <el-tag v-else size="small" type="info">厂内无牌</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="vin" label="VIN" width="180" show-overflow-tooltip />
      <el-table-column label="能源" width="100">
        <template #default="{ row }">{{ fuelLabel(row.fuelType) }}</template>
      </el-table-column>
      <el-table-column label="里程(km)" width="120" align="right">
        <template #default="{ row }">{{ row.currentMileageKm ?? '0.00' }}</template>
      </el-table-column>
      <el-table-column label="工时(h)" width="110" align="right">
        <template #default="{ row }">{{ row.currentWorkHours ?? '0.00' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="statusType(row.vehicleStatus)" size="small">
            {{ statusLabel(row.vehicleStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="240" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" icon="Edit" @click="handleUpdate(row)">修改</el-button>
          <el-button
            v-if="row.vehicleStatus !== 'LOCKED' && row.vehicleStatus !== 'SCRAPPED'"
            link
            type="warning"
            @click="handleLock(row, true)"
          >
            锁定
          </el-button>
          <el-button
            v-if="row.vehicleStatus === 'LOCKED'"
            link
            type="success"
            @click="handleLock(row, false)"
          >
            解锁
          </el-button>
          <el-button
            v-if="row.vehicleStatus !== 'SCRAPPED'"
            link
            type="danger"
            @click="handleScrap(row)"
          >
            报废
          </el-button>
          <el-button
            v-if="row.vehicleStatus === 'SCRAPPED'"
            link
            type="danger"
            icon="Delete"
            @click="handleDelete(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="mt8"
      @size-change="getList"
      @current-change="getList"
    />

    <el-dialog v-model="open" :title="title" width="820px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-divider content-position="left">基本信息</el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="车辆分类" prop="categoryId">
              <el-tree-select
                v-model="form.categoryId"
                :data="categoryTree"
                :props="{ label: 'categoryName', value: 'id', children: 'children' }"
                check-strictly
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆编码" prop="vehicleCode">
              <el-input v-model="form.vehicleCode" placeholder="与固定资产编号独立" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车辆名称" prop="vehicleName">
              <el-input v-model="form.vehicleName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车牌号">
              <el-input v-model="form.plateNo" placeholder="厂内车 / 叉车留空即可" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="VIN">
              <el-input v-model="form.vin" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发动机号">
              <el-input v-model="form.engineNo" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="品牌">
              <el-input v-model="form.brandName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车型">
              <el-input v-model="form.modelName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="能源类型" prop="fuelType">
              <el-select v-model="form.fuelType" style="width: 100%">
                <el-option label="汽油" value="GASOLINE" />
                <el-option label="柴油" value="DIESEL" />
                <el-option label="混动" value="HYBRID" />
                <el-option label="纯电" value="PURE_EV" />
                <el-option label="油气" value="LPG_CNG" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="核定载客">
              <el-input-number v-model="form.seatCount" :min="1" :controls="false" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="核定载重kg">
              <el-input v-model="form.maxLoadKg" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="车身颜色">
              <el-input v-model="form.color" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">归属与卡片</el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="所属工厂">
              <GadRefInput v-model="form.factoryOrgId" kind="department" :company-id="props.companyId" clearable placeholder="请选择所属工厂" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="归属部门">
              <GadRefInput v-model="form.deptId" kind="department" :company-id="props.companyId" clearable placeholder="请选择归属部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="主驾">
              <GadRefInput v-model="form.primaryDriverId" kind="driver" :company-id="props.companyId" clearable placeholder="请选择主驾" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="固定资产ID">
              <el-input v-model="form.assetId" placeholder="ams_asset.id（B4 待确认）" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="ETC卡号">
              <el-input v-model="form.etcCardNo" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="油卡/电卡号">
              <el-input v-model="form.fuelCardNo" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="里程与工时由计量流水回写，此处不可编辑；提交时会被后端忽略"
        />

        <el-form-item label="备注" class="mt8">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="open = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup name="VehicleCar" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  addCar,
  delCar,
  listCar,
  lockCar,
  scrapCar,
  treeCategory,
  updateCar
} from '@/api/gad/vehicle/vehicle'
import type { FuelType, Vehicle, VehicleStatus } from '@/types/gad/vehicle/vehicle'

const props = defineProps<{ companyId: number }>()

const loading = ref(false)
const submitting = ref(false)
const open = ref(false)
const title = ref('')
const list = ref<Vehicle[]>([])
const total = ref(0)
const categoryTree = ref<any[]>([])
const formRef = ref<FormInstance>()

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  categoryId: undefined as number | undefined,
  vehicleStatus: ''
})

const form = reactive<Vehicle>(blankForm())

function blankForm(): Vehicle {
  return {
    companyId: props.companyId,
    categoryId: undefined as unknown as number,
    vehicleCode: '',
    vehicleName: '',
    plateNo: null,
    vin: null,
    engineNo: null,
    brandName: null,
    modelName: null,
    fuelType: 'GASOLINE',
    seatCount: 5,
    maxLoadKg: null,
    color: null,
    primaryDriverId: null,
    etcCardNo: null,
    fuelCardNo: null,
    factoryOrgId: null,
    deptId: null,
    assetId: null,
    remark: ''
  }
}

const rules: FormRules = {
  categoryId: [{ required: true, message: '请选择车辆分类', trigger: 'change' }],
  vehicleCode: [{ required: true, message: '车辆编码不能为空', trigger: 'blur' }],
  vehicleName: [{ required: true, message: '车辆名称不能为空', trigger: 'blur' }],
  fuelType: [{ required: true, message: '请选择能源类型', trigger: 'change' }]
}

const FUEL_LABEL: Record<FuelType, string> = {
  GASOLINE: '汽油',
  DIESEL: '柴油',
  HYBRID: '混动',
  PURE_EV: '纯电',
  LPG_CNG: '油气'
}
const STATUS_LABEL: Record<VehicleStatus, string> = {
  NORMAL: '正常',
  LOCKED: '锁定',
  SCRAPPED: '报废'
}
const fuelLabel = (v: FuelType) => FUEL_LABEL[v] ?? v
const statusLabel = (v: VehicleStatus) => STATUS_LABEL[v] ?? v
const statusType = (v: VehicleStatus) =>
  v === 'NORMAL' ? 'success' : v === 'LOCKED' ? 'warning' : 'info'

const toTree = (rows: any[]) => {
  const map = new Map<number, any>()
  rows.forEach((r) => map.set(r.id, { ...r, children: [] }))
  const roots: any[] = []
  map.forEach((node) => {
    const parent = map.get(node.parentId)
    if (node.parentId === 0 || !parent) roots.push(node)
    else parent.children.push(node)
  })
  return roots
}

async function getList() {
  loading.value = true
  try {
    const res: any = await listCar({
      companyId: props.companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      categoryId: query.categoryId,
      vehicleStatus: query.vehicleStatus || undefined
    })
    list.value = res.rows ?? []
    total.value = res.total ?? 0
  } finally {
    loading.value = false
  }
}

async function loadCategories() {
  const t: any = await treeCategory({ companyId: props.companyId, onlyActive: true })
  categoryTree.value = toTree(t.data ?? [])
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  query.keyword = ''
  query.categoryId = undefined
  query.vehicleStatus = ''
  query.pageNum = 1
  getList()
}

function handleAdd() {
  Object.assign(form, blankForm())
  title.value = '新增车辆'
  open.value = true
}

function handleUpdate(row: Vehicle) {
  Object.assign(form, blankForm(), row)
  title.value = '修改车辆'
  open.value = true
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid: boolean) => {
    if (!valid) return
    submitting.value = true
    try {
      if (form.id) await updateCar({ ...form })
      else await addCar({ ...form })
      ElMessage.success('保存成功')
      open.value = false
      getList()
    } finally {
      submitting.value = false
    }
  })
}

async function handleLock(row: Vehicle, lock: boolean) {
  const { value } = await ElMessageBox.prompt(
    lock ? '锁定后该车不可派车，请填写原因' : '请填写解锁原因',
    lock ? '锁定车辆' : '解锁车辆',
    { inputPattern: /\S+/, inputErrorMessage: '原因不能为空' }
  )
  await lockCar(row.id!, props.companyId, lock, value)
  ElMessage.success(lock ? '已锁定' : '已解锁')
  getList()
}

async function handleScrap(row: Vehicle) {
  const { value } = await ElMessageBox.prompt(
    '报废是不可逆操作，车辆将不能再参与任何派车。请填写报废原因',
    '报废车辆',
    { inputPattern: /\S+/, inputErrorMessage: '报废原因不能为空', type: 'warning' }
  )
  await scrapCar(row.id!, props.companyId, value)
  ElMessage.success('已报废')
  getList()
}

async function handleDelete(row: Vehicle) {
  await ElMessageBox.confirm('确认删除该车辆档案？', '确认删除', { type: 'warning' })
  await delCar(row.id!, props.companyId)
  ElMessage.success('删除成功')
  getList()
}

onMounted(() => {
  loadCategories()
  getList()
})
</script>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.mt8 {
  margin-top: 8px;
}
</style>
