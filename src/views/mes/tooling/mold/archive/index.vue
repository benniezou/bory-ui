<script setup lang="ts" name="ToolingArchive">
/**
 * 模具档案页
 *
 * - 查询：编码/名称模糊，类型/状态/所有权精确；分页走 TableDataInfo 约定
 * - 建档/编辑走弹窗（编号仅建档可填；所有权/位置编辑时只读，走专用操作）
 * - 状态机入口只放「提交验收」(DRAFT) 与「验收通过」(PENDING_ACCEPTANCE)，
 *   报废/位置/所有权/放行属于后续切片，按钮权限点已在菜单 3588-3605 预留
 * - 删除仅对草稿/已报废开放（服务端二次守卫使用中记录）
 */
import type { Mold, MoldQuery } from '@/types/api/mes/tooling/mold/mold'
import type { MoldTypeOption } from '@/types/api/mes/tooling/mold/config'
import { acceptMold, changeMoldEnabled, delMold, listMold, submitMold } from '@/api/mes/tooling/mold/mold'
import { listMoldTypeOptions } from '@/api/mes/tooling/mold/config'
import MoldFormDialog from './components/MoldFormDialog.vue'
import MoldDetailDrawer from './components/MoldDetailDrawer.vue'

const { proxy } = getCurrentInstance()
const { erp_mold_status, erp_mold_ownership, erp_mold_life_method } = useDict(
  'erp_mold_status',
  'erp_mold_ownership',
  'erp_mold_life_method',
)

const loading = ref(false)
const showSearch = ref(true)
const list = ref<Mold[]>([])
const total = ref(0)
const typeOptions = ref<MoldTypeOption[]>([])
const formDialogRef = ref()
const detailDrawerRef = ref()

const query = reactive<MoldQuery>({
  pageNum: 1,
  pageSize: 10,
  moldCode: undefined,
  moldName: undefined,
  typeCode: undefined,
  status: undefined,
  ownershipType: undefined,
})

function getList() {
  loading.value = true
  listMold(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
    })
    .finally(() => {
      loading.value = false
    })
}

function loadTypeOptions() {
  listMoldTypeOptions().then((res) => {
    typeOptions.value = res.data || []
  })
}

function handleQuery() {
  query.pageNum = 1
  getList()
}

function resetQuery() {
  proxy?.resetForm('queryRef')
  handleQuery()
}

function handleAdd() {
  formDialogRef.value.open()
}

function handleEdit(row: Mold) {
  formDialogRef.value.open(row.id)
}

function handleDetail(row: Mold) {
  detailDrawerRef.value.open(row.id)
}

function handleSubmit(row: Mold) {
  proxy?.$modal
    .confirm(`提交验收后模具「${row.moldCode}」进入待验收状态，是否继续？`)
    .then(() => submitMold(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('已提交验收')
      getList()
    })
    .catch(() => {})
}

function handleAccept(row: Mold) {
  proxy?.$modal
    .confirm(`验收通过后模具「${row.moldCode}」将变为可用状态，是否继续？`)
    .then(() => acceptMold(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('验收通过')
      getList()
    })
    .catch(() => {})
}

function handleEnabled(row: Mold) {
  const target = row.enabled === 1 ? 0 : 1
  const label = target === 1 ? '启用' : '停用'
  proxy?.$modal
    .confirm(`是否确认${label}模具「${row.moldCode} ${row.moldName}」？`)
    .then(() => changeMoldEnabled(row.id!, target))
    .then(() => {
      proxy?.$modal.msgSuccess(label + '成功')
      getList()
    })
    .catch(() => {})
}

function handleDelete(row: Mold) {
  proxy?.$modal
    .confirm(`是否确认删除模具「${row.moldCode} ${row.moldName}」？仅草稿/已报废且无使用中记录的模具可删除。`)
    .then(() => delMold(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('删除成功')
      getList()
    })
    .catch(() => {})
}

function canDelete(row: Mold): boolean {
  return row.status === 'DRAFT' || row.status === 'SCRAPPED'
}

function canDisable(row: Mold): boolean {
  return !(row.status === 'SCRAPPED' && row.enabled !== 1)
}

function typeName(typeCode?: string): string {
  return typeOptions.value.find((item: MoldTypeOption) => item.typeCode === typeCode)?.typeName || typeCode || '-'
}

function num(value?: number | string, digits = 2): string {
  if (value === null || value === undefined || value === '') return '-'
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: digits })
}

function lifeRate(row: Mold): number {
  const rate = Number(row.lifeRate ?? 0)
  return Math.min(Math.max(rate, 0), 100)
}

function lifeProgressColor(rate?: number): string {
  const value = Number(rate ?? 0)
  if (value >= 100) return '#f56c6c'
  if (value >= 85) return '#e6a23c'
  return '#67c23a'
}

function lifeRateFormat(percentage: number): string {
  return `${percentage.toFixed(1)}%`
}

getList()
loadTypeOptions()
</script>

<template>
  <div class="app-container">
    <el-form v-show="showSearch" ref="queryRef" :model="query" :inline="true" label-width="82px">
      <el-form-item label="模具编号" prop="moldCode">
        <el-input
          v-model="query.moldCode"
          placeholder="编号模糊查询"
          clearable
          style="width: 160px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="模具名称" prop="moldName">
        <el-input
          v-model="query.moldName"
          placeholder="名称模糊查询"
          clearable
          style="width: 160px"
          @keyup.enter="handleQuery"
        />
      </el-form-item>
      <el-form-item label="模具类型" prop="typeCode">
        <el-select v-model="query.typeCode" placeholder="全部类型" clearable style="width: 140px">
          <el-option
            v-for="item in typeOptions"
            :key="item.typeCode"
            :label="item.typeName"
            :value="item.typeCode"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 130px">
          <el-option v-for="item in erp_mold_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="所有权" prop="ownershipType">
        <el-select v-model="query.ownershipType" placeholder="全部所有权" clearable style="width: 130px">
          <el-option v-for="item in erp_mold_ownership" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" @click="handleAdd" v-hasPermi="['tooling:mold:add']">建档</el-button>
      </el-col>
      <right-toolbar v-model:showSearch="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="list" @row-dblclick="handleDetail">
      <el-table-column label="模具编号" prop="moldCode" width="160" />
      <el-table-column label="模具名称" prop="moldName" min-width="170" show-overflow-tooltip />
      <el-table-column label="类型" width="110" align="center">
        <template #default="scope">{{ typeName(scope.row.typeCode) }}</template>
      </el-table-column>
      <el-table-column label="所有权" width="90" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mold_ownership" :value="scope.row.ownershipType" />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template #default="scope">
          <dict-tag :options="erp_mold_status" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="寿命口径" width="110" align="center">
        <template #default="scope">
          <span>{{ num(scope.row.currentLife) }} / {{ num(scope.row.designLife) }} {{ scope.row.lifeUnit || '' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="寿命率" width="150" align="center">
        <template #default="scope">
          <el-progress
            :percentage="lifeRate(scope.row)"
            :color="lifeProgressColor(scope.row.lifeRate)"
            :stroke-width="8"
            :format="lifeRateFormat"
          />
        </template>
      </el-table-column>
      <el-table-column label="存放地点" prop="siteName" min-width="160" show-overflow-tooltip />
      <el-table-column label="启用" width="80" align="center">
        <template #default="scope">
          <el-tag size="small" :type="scope.row.enabled === 1 ? 'success' : 'info'">
            {{ scope.row.enabled === 1 ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" prop="gmtCreate" width="160" align="center" />
      <el-table-column label="操作" width="330" align="center" fixed="right" class-name="small-padding fixed-width">
        <template #default="scope">
          <el-button link type="primary" icon="View" @click="handleDetail(scope.row)" v-hasPermi="['tooling:mold:query']">
            详情
          </el-button>
          <el-button link type="primary" icon="Edit" @click="handleEdit(scope.row)" v-hasPermi="['tooling:mold:edit']">
            编辑
          </el-button>
          <el-button
            v-if="scope.row.status === 'DRAFT'"
            link
            type="warning"
            icon="Promotion"
            @click="handleSubmit(scope.row)"
            v-hasPermi="['tooling:mold:submit']"
          >
            提交验收
          </el-button>
          <el-button
            v-if="scope.row.status === 'PENDING_ACCEPTANCE'"
            link
            type="success"
            icon="CircleCheck"
            @click="handleAccept(scope.row)"
            v-hasPermi="['tooling:mold:accept']"
          >
            验收通过
          </el-button>
          <el-button
            link
            :type="scope.row.enabled === 1 ? 'warning' : 'primary'"
            :icon="scope.row.enabled === 1 ? 'VideoPause' : 'VideoPlay'"
            :disabled="!canDisable(scope.row)"
            @click="handleEnabled(scope.row)"
            v-hasPermi="['tooling:mold:enable']"
          >
            {{ scope.row.enabled === 1 ? '停用' : '启用' }}
          </el-button>
          <el-button
            link
            type="danger"
            icon="Delete"
            :disabled="!canDelete(scope.row)"
            @click="handleDelete(scope.row)"
            v-hasPermi="['tooling:mold:remove']"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      @pagination="getList"
    />

    <MoldFormDialog ref="formDialogRef" @success="getList" />
    <MoldDetailDrawer ref="detailDrawerRef" @success="getList" />
  </div>
</template>
