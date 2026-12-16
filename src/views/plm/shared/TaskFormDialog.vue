<script setup lang="ts" name="ProjectTaskFormDialog">
/**
 * 任务新增/编辑弹窗（任务中心与工作台任务页签共用）
 * 共同负责人/协作人随表单整体提交；同一任务最多一名主联系人
 */
import { ElMessage } from 'element-plus'
import type { ProjectPhase } from '@/types/api/plm/phase'
import type { ProjectTask, ProjectTaskForm, ProjectTaskMemberForm } from '@/types/api/plm/task'
import { addTask, getTask, updateTask } from '@/api/plm/task'
import { listProjectPhases } from '@/api/plm/phase'
import { useUserOptions } from './useUserOptions'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ (e: 'saved', taskId?: string): void }>()

const { proxy } = getCurrentInstance() as any
const { users } = useUserOptions()
const { erp_pm_task_type, erp_pm_task_member_role } = useDict('erp_pm_task_type', 'erp_pm_task_member_role')

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()
const editing = ref<ProjectTask>({})
const phases = ref<ProjectPhase[]>([])
const members = ref<ProjectTaskMemberForm[]>([])

const form = reactive<ProjectTaskForm>({})
const rules = {
  taskName: [{ required: true, message: '请输入任务名称', trigger: 'blur' }],
}

function open(task?: ProjectTask) {
  editing.value = task || {}
  members.value = []
  Object.assign(form, {
    id: task?.id,
    version: task?.version,
    projectId: props.projectId,
    phaseId: task?.phaseId,
    parentTaskId: task?.parentTaskId,
    taskName: task?.taskName || '',
    taskType: task?.taskType || 'NORMAL',
    description: task?.description || '',
    ownerUserId: task?.ownerUserId,
    plannedStartAt: task?.plannedStartAt,
    plannedEndAt: task?.plannedEndAt,
    estimatedHours: task?.estimatedHours,
    weight: task?.weight ?? 1,
    sortOrder: task?.sortOrder,
  })
  visible.value = true
  loadPhases()
  if (task?.id) {
    getTask(task.id).then((res) => {
      members.value = (res.data?.members || []).map((item) => ({
        userId: item.userId,
        roleCode: item.roleCode,
        isPrimary: item.isPrimary,
        responsibility: item.responsibility,
      }))
    })
  }
  nextTick(() => formRef.value?.clearValidate())
}

function loadPhases() {
  if (!props.projectId) return
  listProjectPhases(props.projectId).then((res) => {
    phases.value = res.data || []
  })
}

function addMember() {
  members.value.push({ roleCode: 'RESPONSIBLE', isPrimary: 0 })
}

function removeMember(index: number) {
  members.value.splice(index, 1)
}

/** 主联系人互斥：勾选当前行时清除其他行 */
function onPrimaryChange(index: number, checked: boolean) {
  if (!checked) return
  members.value.forEach((item: ProjectTaskMemberForm, idx: number) => {
    if (idx !== index) item.isPrimary = 0
  })
}

function submit() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      const filled = members.value.filter((item: ProjectTaskMemberForm) => item.userId)
      if (filled.length !== members.value.length) {
        ElMessage.warning('成员行存在未选择的用户，请补全或删除该行')
        return
      }
      submitting.value = true
      const payload: ProjectTaskForm = { ...form, projectId: props.projectId, members: filled }
      const request = payload.id ? updateTask(payload) : addTask(payload)
      request
        .then((res: any) => {
          proxy?.$modal.msgSuccess(payload.id ? '任务已更新' : '任务已创建')
          visible.value = false
          emit('saved', res?.data)
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="form.id ? '编辑任务' : '新增任务'"
    width="760px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="任务名称" prop="taskName">
            <el-input v-model="form.taskName" placeholder="请输入任务名称" maxlength="120" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="任务类型">
            <el-select v-model="form.taskType" clearable style="width: 100%">
              <el-option v-for="item in erp_pm_task_type" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="所属阶段">
            <el-select v-model="form.phaseId" clearable placeholder="不选则为项目级任务" style="width: 100%">
              <el-option v-for="item in phases" :key="item.id!" :label="item.phaseName || item.phaseCode" :value="item.id!" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="负责人">
            <el-select v-model="form.ownerUserId" filterable clearable placeholder="请选择任务负责人" style="width: 100%">
              <el-option
                v-for="item in users"
                :key="item.userId!"
                :label="item.cnName || item.userName || '-'"
                :value="String(item.userId)"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划开始">
            <el-date-picker
              v-model="form.plannedStartAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划结束">
            <el-date-picker
              v-model="form.plannedEndAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="预计工时">
            <el-input-number v-model="form.estimatedHours" :min="0" :precision="1" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="权重">
            <el-input-number v-model="form.weight" :min="0" :precision="2" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="排序号">
            <el-input-number v-model="form.sortOrder" :min="0" :controls="false" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="任务说明">
        <el-input v-model="form.description" type="textarea" :rows="2" maxlength="500" />
      </el-form-item>

      <div class="member-head">
        <span>共同负责人 / 协作人</span>
        <el-button link type="primary" @click="addMember">添加成员</el-button>
      </div>
      <el-table :data="members" size="small" border>
        <el-table-column label="用户" min-width="170">
          <template #default="{ row }">
            <el-select v-model="row.userId" filterable placeholder="选择用户" style="width: 100%">
              <el-option
                v-for="item in users"
                :key="item.userId!"
                :label="item.cnName || item.userName || '-'"
                :value="String(item.userId)"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="角色" width="150">
          <template #default="{ row }">
            <el-select v-model="row.roleCode" style="width: 100%">
              <el-option v-for="item in erp_pm_task_member_role" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="主联系人" width="90" align="center">
          <template #default="{ row, $index }">
            <el-checkbox
              :model-value="row.isPrimary === 1"
              @update:model-value="(val: any) => { row.isPrimary = val ? 1 : 0; onPrimaryChange($index, !!val) }"
            />
          </template>
        </el-table-column>
        <el-table-column label="职责说明" min-width="160">
          <template #default="{ row }">
            <el-input v-model="row.responsibility" maxlength="200" placeholder="负责内容" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template #default="{ $index }">
            <el-button link type="danger" @click="removeMember($index)">移除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="members.length === 0" description="未添加共同负责人（任务负责人之外）" :image-size="44" />
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.member-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 8px;
  font-weight: 600;
  color: #303133;
}
</style>
