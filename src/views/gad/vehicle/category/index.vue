<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="mb8">
      <el-form-item label="关键词">
        <el-input
          v-model="query.keyword"
          placeholder="分类编码 / 名称"
          clearable
          style="width: 220px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 140px">
          <el-option label="启用" value="ACTIVE" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd()">新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button
          type="danger"
          plain
          icon="Delete"
          :disabled="selectedIds.length === 0"
          @click="handleDeleteBatch"
        >
          删除
        </el-button>
      </el-col>
      <el-col :span="1.5">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="用途与性质是两个维度：性质说明「是什么车」，用途决定走哪条业务流程（公务 / 物流 / 厂内 / 叉车）"
        />
      </el-col>
    </el-row>

    <el-table
      v-loading="loading"
      :data="list"
      row-key="id"
      :tree-props="{ children: 'children' }"
      default-expand-all
      @selection-change="onSelectionChange"
    >
      <el-table-column type="selection" width="45" />
      <el-table-column prop="categoryName" label="分类名称" min-width="200" />
      <el-table-column prop="categoryCode" label="分类编码" width="150" />
      <el-table-column label="性质" width="110">
        <template #default="{ row }">
          <el-tag size="small">{{ natureLabel(row.vehicleNature) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="用途" width="110">
        <template #default="{ row }">
          <el-tag size="small" type="warning">{{ usageLabel(row.vehicleUsage) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="计量口径" width="150">
        <template #default="{ row }">
          <el-tag v-if="row.trackMileage === 1" size="small" type="info">里程</el-tag>
          <el-tag v-if="row.trackWorkHours === 1" size="small" type="info">工时</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="保养间隔" width="180">
        <template #default="{ row }">
          <span v-if="row.defaultMaintenanceKm">{{ row.defaultMaintenanceKm }} km</span>
          <span v-if="row.defaultMaintenanceKm && row.defaultMaintenanceDays"> / </span>
          <span v-if="row.defaultMaintenanceDays">{{ row.defaultMaintenanceDays }} 天</span>
          <span v-if="!row.defaultMaintenanceKm && !row.defaultMaintenanceDays">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="sortOrder" label="排序" width="80" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
            {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" icon="Plus" @click="handleAdd(row)">子分类</el-button>
          <el-button link type="primary" icon="Edit" @click="handleUpdate(row)">修改</el-button>
          <el-button link type="danger" icon="Delete" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="open" :title="title" width="640px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="父分类">
          <el-tree-select
            v-model="form.parentId"
            :data="treeOptions"
            :props="{ label: 'categoryName', value: 'id', children: 'children' }"
            value-key="id"
            check-strictly
            clearable
            placeholder="留空表示顶级分类"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="分类编码" prop="categoryCode">
          <el-input v-model="form.categoryCode" placeholder="请输入分类编码" />
        </el-form-item>
        <el-form-item label="分类名称" prop="categoryName">
          <el-input v-model="form.categoryName" />
        </el-form-item>
        <el-form-item label="车辆性质" prop="vehicleNature">
          <el-radio-group v-model="form.vehicleNature">
            <el-radio-button value="PASSENGER">载客</el-radio-button>
            <el-radio-button value="CARGO">载货</el-radio-button>
            <el-radio-button value="SPECIAL">专项作业</el-radio-button>
            <el-radio-button value="EQUIPMENT">厂内设备</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="车辆用途" prop="vehicleUsage">
          <el-radio-group v-model="form.vehicleUsage">
            <el-radio-button value="OFFICIAL">公务</el-radio-button>
            <el-radio-button value="LOGISTICS">物流</el-radio-button>
            <el-radio-button value="PLANT">厂内</el-radio-button>
            <el-radio-button value="FORKLIFT">叉车</el-radio-button>
            <el-radio-button value="OTHER">其他</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="需要驾驶员">
          <el-switch v-model="form.requireDriver" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="计量口径">
          <el-checkbox v-model="form.trackMileage" :true-value="1" :false-value="0">
            按里程计量
          </el-checkbox>
          <el-checkbox v-model="form.trackWorkHours" :true-value="1" :false-value="0">
            按运行工时计量
          </el-checkbox>
          <div class="tip">两者至少开启一项，否则无法触发保养</div>
        </el-form-item>
        <el-form-item label="强制日常检查">
          <el-switch v-model="form.requireDailyCheck" :active-value="1" :inactive-value="0" />
        </el-form-item>
        <el-form-item label="保养间隔里程">
          <el-input v-model="form.defaultMaintenanceKm" placeholder="km，留空表示不按里程保养" />
        </el-form-item>
        <el-form-item label="保养间隔天数">
          <el-input-number v-model="form.defaultMaintenanceDays" :min="0" :controls="false" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sortOrder" :min="0" :controls="false" />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="form.status">
            <el-radio value="ACTIVE">启用</el-radio>
            <el-radio value="DISABLED">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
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

<script setup name="VehicleCategory" lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import {
  addCategory,
  delCategory,
  listCategory,
  treeCategory,
  updateCategory
} from '@/api/gad/vehicle/vehicle'
import type { VehicleCategory, VehicleNature, VehicleUsage } from '@/types/gad/vehicle/vehicle'

const props = defineProps<{ companyId: number }>()

const loading = ref(false)
const submitting = ref(false)
const open = ref(false)
const title = ref('')
const list = ref<any[]>([])
const treeOptions = ref<VehicleCategory[]>([])
const selectedIds = ref<number[]>([])
const formRef = ref<FormInstance>()

const query = reactive({ keyword: '', status: '' })

const form = reactive<VehicleCategory>(blankForm())

function blankForm(): VehicleCategory {
  return {
    companyId: props.companyId,
    parentId: 0,
    categoryCode: '',
    categoryName: '',
    vehicleNature: 'PASSENGER',
    vehicleUsage: 'OFFICIAL',
    requireDriver: 1,
    trackMileage: 1,
    trackWorkHours: 0,
    requireDailyCheck: 1,
    defaultMaintenanceKm: null,
    defaultMaintenanceDays: null,
    sortOrder: 0,
    status: 'ACTIVE',
    remark: ''
  }
}

const rules: FormRules = {
  categoryCode: [{ required: true, message: '分类编码不能为空', trigger: 'blur' }],
  categoryName: [{ required: true, message: '分类名称不能为空', trigger: 'blur' }],
  vehicleNature: [{ required: true, message: '请选择车辆性质', trigger: 'change' }],
  vehicleUsage: [{ required: true, message: '请选择车辆用途', trigger: 'change' }]
}

const NATURE_LABEL: Record<VehicleNature, string> = {
  PASSENGER: '载客',
  CARGO: '载货',
  SPECIAL: '专项作业',
  EQUIPMENT: '厂内设备'
}
const USAGE_LABEL: Record<VehicleUsage, string> = {
  OFFICIAL: '公务',
  LOGISTICS: '物流',
  PLANT: '厂内',
  FORKLIFT: '叉车',
  OTHER: '其他'
}
const natureLabel = (v: VehicleNature) => NATURE_LABEL[v] ?? v
const usageLabel = (v: VehicleUsage) => USAGE_LABEL[v] ?? v

/** 扁平列表拼成树。parentId = 0 是根，不要用 null 判断。 */
const toTree = (rows: any[]) => {
  const map = new Map<number, any>()
  rows.forEach((r) => map.set(r.id, { ...r, children: [] }))
  const roots: any[] = []
  map.forEach((node) => {
    const parent = map.get(node.parentId)
    if (node.parentId === 0 || !parent) {
      roots.push(node)
    } else {
      parent.children.push(node)
    }
  })
  return roots
}

async function getList() {
  loading.value = true
  try {
    const res: any = await listCategory({
      companyId: props.companyId,
      keyword: query.keyword || undefined,
      status: query.status || undefined
    })
    list.value = toTree(res.data ?? [])
    const t: any = await treeCategory({ companyId: props.companyId, onlyActive: true })
    treeOptions.value = toTree(t.data ?? [])
  } finally {
    loading.value = false
  }
}

function handleQuery() {
  getList()
}

function resetQuery() {
  query.keyword = ''
  query.status = ''
  getList()
}

function onSelectionChange(rows: any[]) {
  selectedIds.value = rows.map((r) => r.id)
}

function handleAdd(row?: any) {
  Object.assign(form, blankForm())
  if (row) {
    form.parentId = row.id
  }
  title.value = '新增车辆分类'
  open.value = true
}

function handleUpdate(row: any) {
  Object.assign(form, blankForm(), row)
  title.value = '修改车辆分类'
  open.value = true
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid: boolean) => {
    if (!valid) return
    if (form.trackMileage === 0 && form.trackWorkHours === 0) {
      ElMessage.warning('「按里程计量」与「按运行工时计量」至少开启一项')
      return
    }
    submitting.value = true
    try {
      if (form.id) {
        await updateCategory({ ...form })
      } else {
        await addCategory({ ...form })
      }
      ElMessage.success('保存成功')
      open.value = false
      getList()
    } finally {
      submitting.value = false
    }
  })
}

async function handleDelete(row: any) {
  await ElMessageBox.confirm(
    '删除后该分类不再出现在选择器中。分类下若有车辆或子分类，后端会拒绝。',
    '确认删除',
    { type: 'warning' }
  )
  await delCategory(row.id, props.companyId)
  ElMessage.success('删除成功')
  getList()
}

async function handleDeleteBatch() {
  await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 个分类？`, '确认删除', {
    type: 'warning'
  })
  for (const id of selectedIds.value) {
    await delCategory(id, props.companyId)
  }
  ElMessage.success('删除成功')
  getList()
}

onMounted(getList)
</script>

<style scoped>
.mb8 {
  margin-bottom: 8px;
}
.tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>
