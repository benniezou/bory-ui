<script setup lang="ts" name="ProjectWorklog">
/**
 * 工时登记
 *
 * - 草稿可编辑/删除；确认后回写任务实际工时；冲销需填写原因
 * - 支持按项目/任务/人员/状态/日期区间筛选
 */
import { ElMessage, ElMessageBox } from 'element-plus'
import useUserStore from '@/store/modules/user'
import type { Project } from '@/types/api/plm/project'
import type { ProjectTask } from '@/types/api/plm/task'
import type { ProjectWorklog, ProjectWorklogQuery } from '@/types/api/plm/worklog'
import {
  addWorklog,
  confirmWorklog,
  delWorklog,
  listWorklog,
  updateWorklog,
  voidWorklog,
} from '@/api/plm/worklog'
import { listProjectTasks } from '@/api/plm/task'
import { listProject } from '@/api/plm/project'
import ProjectSelect from '../shared/ProjectSelect.vue'
import { useUserOptions } from '../shared/useUserOptions'
import { dictLabel, todayStr } from '../shared/utils'

const { proxy } = getCurrentInstance() as any
const userStore = useUserStore()
const { users, userName } = useUserOptions()
const { erp_pm_worklog_status, erp_pm_worklog_type, erp_pm_worklog_source } = useDict(
  'erp_pm_worklog_status',
  'erp_pm_worklog_type',
  'erp_pm_worklog_source',
)

const loading = ref(false)
const list = ref<ProjectWorklog[]>([])
const total = ref(0)
const query = reactive<ProjectWorklogQuery>({ pageNum: 1, pageSize: 10 })

const searchForm = reactive({
  projectId: undefined as string | undefined,
  taskId: undefined as string | undefined,
  userId: undefined as string | undefined,
  recordStatus: undefined as string | undefined,
  dateRange: [] as string[],
})

const projectNames = ref<Record<string, string>>({})
const projectTasks = ref<ProjectTask[]>([])

const dialogVisible = ref(false)
const dialogTitle = ref('新增工时')
const submitting = ref(false)
const formRef = ref()
const form = reactive<ProjectWorklog>({
  projectId: undefined,
  taskId: undefined,
  userId: String(userStore.id ?? ''),
  workDate: todayStr(),
  workHours: 8,
  workType: 'NORMAL',
  workContent: '',
})
const rules = {
  projectId: [{ required: true, message: '请选择项目', trigger: 'change' }],
  userId: [{ required: true, message: '请选择填报人', trigger: 'change' }],
  workDate: [{ required: true, message: '请选择工时日期', trigger: 'change' }],
  workHours: [{ required: true, message: '请填写工时', trigger: 'blur' }],
  workContent: [{ required: true, message: '请填写工作内容', trigger: 'blur' }],
}

function loadProjectNames() {
  listProject({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      const map: Record<string, string> = {}
      ;(res.rows || []).forEach((item: Project) => {
        if (item.id) map[item.id] = [item.projectNo, item.projectName].filter(Boolean).join(' - ')
      })
      projectNames.value = map
    })
    .catch(() => {})
}

function loadTasks(pid?: string) {
  if (!pid) {
    projectTasks.value = []
    return
  }
  listProjectTasks(pid)
    .then((res) => {
      projectTasks.value = res.data || []
    })
    .catch(() => {
      projectTasks.value = []
    })
}

watch(
  () => searchForm.projectId,
  (val: string | undefined) => {
    searchForm.taskId = undefined
    loadTasks(val)
  },
)

function load() {
  query.projectId = searchForm.projectId
  query.taskId = searchForm.taskId
  query.userId = searchForm.userId
  query.recordStatus = searchForm.recordStatus
  query.beginDate = searchForm.dateRange?.[0]
  query.endDate = searchForm.dateRange?.[1]
  loading.value = true
  listWorklog(query)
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
  load()
}

function resetQuery() {
  Object.assign(searchForm, {
    projectId: undefined,
    taskId: undefined,
    userId: undefined,
    recordStatus: undefined,
    dateRange: [],
  })
  handleQuery()
}

function openDialog(row?: ProjectWorklog) {
  dialogTitle.value = row ? '编辑工时' : '新增工时'
  Object.assign(form, {
    id: row?.id,
    version: row?.version,
    projectId: row?.projectId || searchForm.projectId,
    taskId: row?.taskId,
    userId: row?.userId || String(userStore.id ?? ''),
    workDate: row?.workDate || todayStr(),
    workHours: row?.workHours ?? 8,
    workType: row?.workType || 'NORMAL',
    workContent: row?.workContent || '',
  })
  loadTasks(form.projectId)
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function submit() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      submitting.value = true
      const request = form.id ? updateWorklog(form) : addWorklog(form)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(form.id ? '工时已更新' : '工时已登记')
          dialogVisible.value = false
          load()
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

function handleConfirm(row: ProjectWorklog) {
  proxy?.$modal
    .confirm(`确认工时 ${row.workDate} · ${row.workHours} 小时？确认后将回写任务实际工时。`)
    .then(() => confirmWorklog(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('工时已确认')
      load()
    })
    .catch(() => {})
}

function handleVoid(row: ProjectWorklog) {
  ElMessageBox.prompt('请输入冲销原因', '冲销工时', {
    inputType: 'textarea',
    inputValidator: (value: string) => (value && value.trim() ? true : '冲销原因不能为空'),
  })
    .then(({ value }: { value: string }) => voidWorklog(row.id!, value))
    .then(() => {
      ElMessage.success('工时已冲销')
      load()
    })
    .catch(() => {})
}

function handleDelete(row: ProjectWorklog) {
  proxy?.$modal
    .confirm('确认删除该工时草稿？')
    .then(() => delWorklog(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('工时已删除')
      load()
    })
    .catch(() => {})
}

function taskName(id?: string): string {
  if (!id) return '-'
  return projectTasks.value.find((item: ProjectTask) => item.id === id)?.taskName || '…'
}

function projectName(id?: string): string {
  return id ? projectNames.value[id] || id : '-'
}

loadProjectNames()
load()
</script>

<template>
  <div class="app-container">
    <div class="page-toolbar">
      <div class="toolbar-left">
        <ProjectSelect v-model="searchForm.projectId" style="width: 240px" placeholder="全部项目" />
        <el-select
          v-model="searchForm.taskId"
          placeholder="全部任务"
          filterable
          clearable
          :disabled="!searchForm.projectId"
          style="width: 180px"
        >
          <el-option
            v-for="item in projectTasks"
            :key="item.id!"
            :label="[item.taskNo, item.taskName].filter(Boolean).join(' - ')"
            :value="item.id!"
          />
        </el-select>
        <el-select v-model="searchForm.userId" placeholder="全部人员" filterable clearable style="width: 130px">
          <el-option
            v-for="item in users"
            :key="item.userId!"
            :label="item.cnName || item.userName || '-'"
            :value="String(item.userId)"
          />
        </el-select>
        <el-select v-model="searchForm.recordStatus" placeholder="全部状态" clearable style="width: 110px">
          <el-option v-for="item in erp_pm_worklog_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-date-picker
          v-model="searchForm.dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 240px"
        />
        <el-button type="primary" @click="handleQuery">查询</el-button>
        <el-button @click="resetQuery">重置</el-button>
      </div>
      <div class="toolbar-right">
        <el-button type="primary" plain @click="openDialog()">登记工时</el-button>
      </div>
    </div>

    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="日期" prop="workDate" width="105" align="center" />
      <el-table-column label="项目" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">{{ projectName(row.projectId) }}</template>
      </el-table-column>
      <el-table-column label="任务" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ taskName(row.taskId) }}</template>
      </el-table-column>
      <el-table-column label="人员" width="90" align="center">
        <template #default="{ row }">{{ userName(row.userId) }}</template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_worklog_type, row.workType) }}</template>
      </el-table-column>
      <el-table-column label="工时(h)" width="80" align="center">
        <template #default="{ row }">{{ Number(row.workHours || 0).toFixed(1) }}</template>
      </el-table-column>
      <el-table-column label="工作内容" min-width="200" show-overflow-tooltip prop="workContent" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="row.recordStatus === 'CONFIRMED' ? 'success' : row.recordStatus === 'VOID' ? 'info' : 'warning'">
            {{ dictLabel(erp_pm_worklog_status, row.recordStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="来源" width="90" align="center">
        <template #default="{ row }">{{ dictLabel(erp_pm_worklog_source, row.sourceType) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right" align="center">
        <template #default="{ row }">
          <template v-if="row.recordStatus === 'DRAFT'">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button link type="success" @click="handleConfirm(row)">确认</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
          <el-button v-else-if="row.recordStatus === 'CONFIRMED'" link type="danger" @click="handleVoid(row)">
            冲销
          </el-button>
          <span v-else class="muted">-</span>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && list.length === 0" description="暂无工时记录" :image-size="70" />
    <pagination
      v-show="total > 0"
      v-model:page="query.pageNum"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
        <el-form-item label="项目" prop="projectId">
          <ProjectSelect
            v-model="form.projectId"
            @update:model-value="(val?: string) => { form.taskId = undefined; loadTasks(val) }"
          />
        </el-form-item>
        <el-form-item label="任务">
          <el-select v-model="form.taskId" filterable clearable placeholder="可不关联任务" style="width: 100%">
            <el-option
              v-for="item in projectTasks"
              :key="item.id!"
              :label="[item.taskNo, item.taskName].filter(Boolean).join(' - ')"
              :value="item.id!"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="填报人" prop="userId">
          <el-select v-model="form.userId" filterable style="width: 100%">
            <el-option
              v-for="item in users"
              :key="item.userId!"
              :label="item.cnName || item.userName || '-'"
              :value="String(item.userId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="工时日期" prop="workDate">
          <el-date-picker v-model="form.workDate" type="date" value-format="YYYY-MM-DD" :disabled-date="(d: Date) => d.getTime() > Date.now()" style="width: 100%" />
        </el-form-item>
        <el-form-item label="工时" prop="workHours">
          <el-input-number v-model="form.workHours" :min="0.5" :max="24" :step="0.5" style="width: 100%" />
        </el-form-item>
        <el-form-item label="工时类型">
          <el-select v-model="form.workType" style="width: 100%">
            <el-option v-for="item in erp_pm_worklog_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="工作内容" prop="workContent">
          <el-input v-model="form.workContent" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.muted {
  color: #c0c4cc;
}
</style>
