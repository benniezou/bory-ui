<script setup lang="ts" name="Assignment">
/**
 * HRM 组织任职（只读）
 *
 * 任职写入口径由人事异动单（approve + execute）落库，后端仅提供 list/query 只读查询面，
 * 因此本页无新增/编辑/删除动作（Ruling AI：不虚构写端点）。
 */
import type { FormInstance } from 'element-plus'
import type { Assignment, AssignmentQuery } from '@/types/api/hrm'
import { listAssignment } from '@/api/hrm/person/assignment'
import EmployeeSelect from '../../common/components/EmployeeSelect.vue'
import { useEmployeeName } from '../../common/useEmployeeName'

const { ensureEmployeeNames, employeeNameOf } = useEmployeeName()

const ASSIGNMENT_TYPES = [
  { value: 'PRIMARY', label: '主职' },
  { value: 'PART_TIME', label: '兼职' },
  { value: 'TEMPORARY', label: '临时' }
]

const assignmentTypeLabel = (v?: string) => ASSIGNMENT_TYPES.find((t) => t.value === v)?.label || v || '-'

const list = ref<Assignment[]>([])
const loading = ref(false)
const total = ref(0)
const queryRef = ref<FormInstance>()
const query = reactive<AssignmentQuery>({
  pageNum: 1,
  pageSize: 10,
  employeeId: undefined,
  orgId: undefined,
  assignmentType: undefined,
  assignmentStatus: undefined
})

function getList() {
  loading.value = true
  listAssignment(query)
    .then((res) => {
      list.value = res.rows || []
      total.value = res.total || 0
      ensureEmployeeNames(list.value.map((row: Assignment) => row.employeeId))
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
  queryRef.value?.resetFields()
  handleQuery()
}

onMounted(getList)
</script>

<template>
  <div class="app-container">
    <el-card shadow="never">
      <el-form ref="queryRef" :model="query" :inline="true">
        <el-form-item label="员工" prop="employeeId">
          <div style="width: 220px">
            <EmployeeSelect v-model="query.employeeId" placeholder="搜索员工" />
          </div>
        </el-form-item>
        <el-form-item label="组织ID" prop="orgId">
          <el-input v-model="query.orgId" placeholder="组织ID" clearable style="width: 150px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="任职类型" prop="assignmentType">
          <el-select v-model="query.assignmentType" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="t in ASSIGNMENT_TYPES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="assignmentStatus">
          <el-select v-model="query.assignmentStatus" placeholder="全部" clearable style="width: 120px">
            <el-option label="有效" value="ACTIVE" />
            <el-option label="已关闭" value="CLOSED" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mb8"
        title="任职记录只读：新增/调整任职请通过「人事异动」单据审批并执行后落库"
      />

      <el-table v-loading="loading" :data="list" border size="small">
        <el-table-column label="员工" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ employeeNameOf(row.employeeId) }}</template>
        </el-table-column>
        <el-table-column prop="orgId" label="组织ID" min-width="140" show-overflow-tooltip />
        <el-table-column prop="positionId" label="岗位ID" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.positionId || '-' }}</template>
        </el-table-column>
        <el-table-column label="任职类型" width="100" align="center">
          <template #default="{ row }">{{ assignmentTypeLabel(row.assignmentType) }}</template>
        </el-table-column>
        <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
        <el-table-column prop="endDate" label="结束日期" width="110" align="center">
          <template #default="{ row }">{{ row.endDate || '长期' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.assignmentStatus === 'ACTIVE' ? 'success' : 'info'">
              {{ row.assignmentStatus === 'ACTIVE' ? '有效' : '已关闭' }}
            </el-tag>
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
  </div>
</template>

<style scoped>
.hrm-pagination {
  margin-top: 14px;
  justify-content: flex-end;
}
</style>
