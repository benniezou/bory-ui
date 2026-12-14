<script setup lang="ts" name="HrmOrgPosition">
/**
 * HRM 组织岗位编制
 *
 * - 组织下拉取自组织树（treeOrg，仅启用组织可选）；岗位下拉取自岗位列表
 * - 修改时 orgId/positionId/effectiveStart 由服务端冻结（编辑态只读），只提交
 *   approvedHeadcount/warningHeadcount/effectiveEnd/status 等可编辑字段
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type { HrmOrg, HrmOrgPosition, HrmOrgPositionQuery, HrmOrgPositionSaveDTO, HrmPosition } from '@/types/api/hrm'
import { addOrgPosition, delOrgPosition, listOrgPosition, updateOrgPosition } from '@/api/hrm/orgPosition'
import { treeOrg } from '@/api/hrm/organization'
import { listPosition } from '@/api/hrm/position'

const { proxy } = getCurrentInstance() as any

const list = ref<HrmOrgPosition[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<HrmOrgPositionQuery>({
  pageNum: 1,
  pageSize: 10,
  orgId: undefined,
  positionId: undefined,
  status: undefined
})

const orgTree = ref<HrmOrg[]>([])
const positionOptions = ref<HrmPosition[]>([])

function flattenOrg(nodes: HrmOrg[], out: HrmOrg[] = []): HrmOrg[] {
  for (const node of nodes) {
    out.push(node)
    if (node.children && node.children.length) {
      flattenOrg(node.children, out)
    }
  }
  return out
}

const orgOptions = computed(() => flattenOrg(orgTree.value))

function orgLabel(id?: string | null): string {
  if (!id) return '-'
  const hit = orgOptions.value.find((o: HrmOrg) => o.id === id)
  return hit ? hit.orgName : id
}

function positionLabel(id?: string | null): string {
  if (!id) return '-'
  const hit = positionOptions.value.find((p: HrmPosition) => p.id === id)
  return hit ? hit.positionName : id
}

function loadOrgTree() {
  treeOrg()
    .then((res) => {
      orgTree.value = res.data || []
    })
    .catch(() => {})
}

function loadPositions() {
  listPosition({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      positionOptions.value = res.rows || []
    })
    .catch(() => {})
}

function getList() {
  loading.value = true
  listOrgPosition(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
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

/* ==================== 新增 / 编辑 ==================== */

const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const submitting = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  id: undefined as string | undefined,
  orgId: null as string | null,
  positionId: null as string | null,
  approvedHeadcount: 0 as number | null,
  warningHeadcount: null as number | null,
  effectiveStart: '',
  effectiveEnd: null as string | null,
  status: 'ACTIVE'
})

const rules: FormRules = {
  orgId: [{ required: true, message: '组织不能为空', trigger: 'change' }],
  positionId: [{ required: true, message: '岗位不能为空', trigger: 'change' }],
  effectiveStart: [{ required: true, message: '生效日期不能为空', trigger: 'change' }],
  approvedHeadcount: [{ type: 'number', min: 0, message: '批准编制人数不能为负', trigger: 'change' }]
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增组织编制' : '编辑组织编制'))

/** 本地时区的 YYYY-MM-DD */
function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function resetForm() {
  form.id = undefined
  form.orgId = null
  form.positionId = null
  form.approvedHeadcount = 0
  form.warningHeadcount = null
  form.effectiveStart = today()
  form.effectiveEnd = null
  form.status = 'ACTIVE'
  proxy.resetForm('formRef')
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

function openEdit(row: HrmOrgPosition) {
  dialogMode.value = 'edit'
  resetForm()
  form.id = row.id
  form.orgId = row.orgId
  form.positionId = row.positionId
  form.approvedHeadcount = row.approvedHeadcount ?? 0
  form.warningHeadcount = row.warningHeadcount
  form.effectiveStart = row.effectiveStart
  form.effectiveEnd = row.effectiveEnd
  form.status = row.status
  dialogVisible.value = true
}

function submitForm() {
  formRef.value?.validate((valid: boolean) => {
    if (!valid) return
    submitting.value = true
    const payload: HrmOrgPositionSaveDTO = {
      id: form.id,
      orgId: form.orgId as string,
      positionId: form.positionId as string,
      approvedHeadcount: form.approvedHeadcount,
      warningHeadcount: form.warningHeadcount,
      effectiveStart: form.effectiveStart,
      effectiveEnd: form.effectiveEnd || null,
      status: form.status
    }
    const action = dialogMode.value === 'create' ? addOrgPosition(payload) : updateOrgPosition(payload)
    action
      .then(() => {
        proxy.$modal.msgSuccess(dialogMode.value === 'create' ? '组织编制已新增' : '组织编制已更新')
        dialogVisible.value = false
        getList()
      })
      .finally(() => {
        submitting.value = false
      })
  })
}

function handleDelete(row: HrmOrgPosition) {
  ElMessageBox.confirm(
    `确认删除「${orgLabel(row.orgId)} · ${positionLabel(row.positionId)}」的编制记录？删除后不可恢复。`,
    '删除组织编制',
    { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' }
  )
    .then(() => delOrgPosition(row.id))
    .then(() => {
      proxy.$modal.msgSuccess('组织编制已删除')
      getList()
    })
    .catch(() => {})
}

onMounted(() => {
  getList()
  loadOrgTree()
  loadPositions()
})
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="组织" prop="orgId">
          <el-tree-select
            v-model="query.orgId"
            :data="orgTree"
            :props="{ value: 'id', label: 'orgName', children: 'children' }"
            value-key="id"
            check-strictly
            clearable
            placeholder="选择组织"
            style="width: 180px"
          />
        </el-form-item>
        <el-form-item label="岗位" prop="positionId">
          <el-select v-model="query.positionId" placeholder="全部" clearable filterable style="width: 170px">
            <el-option v-for="p in positionOptions" :key="p.id" :label="`${p.positionName}（${p.positionCode}）`" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-row :gutter="10" class="mb8">
        <el-col :span="1.5">
          <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:org-position:add']" @click="openCreate">新增</el-button>
        </el-col>
      </el-row>

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column label="组织" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ orgLabel(row.orgId) }}</template>
        </el-table-column>
        <el-table-column label="岗位" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ positionLabel(row.positionId) }}</template>
        </el-table-column>
        <el-table-column prop="approvedHeadcount" label="批准编制" width="90" align="center" />
        <el-table-column prop="warningHeadcount" label="预警编制" width="90" align="center" />
        <el-table-column prop="effectiveStart" label="生效日期" width="110" align="center" />
        <el-table-column prop="effectiveEnd" label="失效日期" width="110" align="center">
          <template #default="{ row }">{{ row.effectiveEnd || '长期' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" icon="Edit" v-hasPermi="['hrm:org-position:edit']" @click="openEdit(row)">修改</el-button>
            <el-button link type="danger" icon="Delete" v-hasPermi="['hrm:org-position:remove']" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-show="total > 0"
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="hrm-pagination"
        @size-change="handleQuery"
        @current-change="getList"
      />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="组织" prop="orgId">
              <!-- 修改时服务端冻结 orgId/positionId/effectiveStart -->
              <el-tree-select
                v-model="form.orgId"
                :data="orgTree"
                :props="{ value: 'id', label: 'orgName', children: 'children' }"
                value-key="id"
                check-strictly
                placeholder="选择组织"
                style="width: 100%"
                :disabled="dialogMode === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="岗位" prop="positionId">
              <el-select v-model="form.positionId" placeholder="选择岗位" filterable style="width: 100%" :disabled="dialogMode === 'edit'">
                <el-option v-for="p in positionOptions" :key="p.id" :label="`${p.positionName}（${p.positionCode}）`" :value="p.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="批准编制" prop="approvedHeadcount">
              <el-input-number v-model="form.approvedHeadcount" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预警编制">
              <el-input-number v-model="form.warningHeadcount" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生效日期" prop="effectiveStart">
              <el-date-picker
                v-model="form.effectiveStart"
                type="date"
                placeholder="生效日期（含）"
                value-format="YYYY-MM-DD"
                style="width: 100%"
                :disabled="dialogMode === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="失效日期">
              <el-date-picker
                v-model="form.effectiveEnd"
                type="date"
                placeholder="留空表示长期有效"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="form.status" style="width: 100%">
                <el-option label="启用" value="ACTIVE" />
                <el-option label="停用" value="INACTIVE" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="submitting" @click="submitForm">确 定</el-button>
        <el-button @click="dialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
</style>
