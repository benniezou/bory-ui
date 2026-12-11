<script setup lang="ts" name="ProjectMember">
/**
 * 项目成员
 *
 * - 成员可跨部门（V1.0 规则），主成员由服务端保证唯一
 * - 新增/编辑成员；成员退出后保留历史记录（LEFT）
 */
import { useRoute, useRouter } from 'vue-router'
import type { PmProjectMember, PmProjectMemberSaveForm } from '@/types/api/pm/phase'
import { addMember, leaveMember, listProjectMembers, updateMember } from '@/api/pm/member'
import ProjectSelect from '../shared/ProjectSelect.vue'
import { useUserOptions } from '../shared/useUserOptions'
import { dictLabel, todayStr } from '../shared/utils'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const router = useRouter()
const { users, userName } = useUserOptions()
const { erp_pm_project_member_role, erp_pm_project_member_status } = useDict(
  'erp_pm_project_member_role',
  'erp_pm_project_member_status',
)

const projectId = ref<string>(typeof route.query.projectId === 'string' ? route.query.projectId : undefined)
const memberStatus = ref<string>(undefined)
const loading = ref(false)
const members = ref<PmProjectMember[]>([])

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = reactive<PmProjectMemberSaveForm>({
  roleCode: 'MEMBER',
  isPrimary: 0,
  joinDate: todayStr(),
  responsibility: '',
})
const rules = {
  userId: [{ required: true, message: '请选择成员', trigger: 'change' }],
  roleCode: [{ required: true, message: '请选择项目角色', trigger: 'change' }],
}

watch(projectId, (val: string | undefined) => {
  router.replace({ query: { ...route.query, projectId: val } })
  load()
})

watch(memberStatus, () => load())

function load() {
  if (!projectId.value) {
    members.value = []
    return
  }
  loading.value = true
  listProjectMembers(projectId.value, memberStatus.value)
    .then((res) => {
      members.value = res.data || []
    })
    .finally(() => {
      loading.value = false
    })
}

function openDialog(row?: PmProjectMember) {
  Object.assign(form, {
    id: row?.id,
    version: (row as any)?.version,
    projectId: projectId.value,
    userId: row?.userId,
    roleCode: row?.roleCode || 'MEMBER',
    isPrimary: row?.isPrimary ?? 0,
    joinDate: row?.joinDate || todayStr(),
    responsibility: row?.responsibility || '',
    remark: row?.remark,
  })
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
      const request = form.id ? updateMember(form) : addMember(form)
      request
        .then(() => {
          proxy?.$modal.msgSuccess(form.id ? '成员已更新' : '成员已加入')
          dialogVisible.value = false
          load()
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

function handleLeave(row: PmProjectMember) {
  proxy?.$modal
    .confirm(`确认成员 ${userName(row.userId)} 退出项目？退出后历史记录仍保留。`)
    .then(() => leaveMember(row.id!))
    .then(() => {
      proxy?.$modal.msgSuccess('成员已退出')
      load()
    })
    .catch(() => {})
}

load()
</script>

<template>
  <div class="app-container">
    <el-alert type="info" :closable="false" show-icon title="项目成员允许跨部门选择；同一项目最多一名主成员。" class="tip" />
    <div class="page-toolbar">
      <div class="toolbar-left">
        <ProjectSelect v-model="projectId" style="width: 300px" placeholder="选择项目" />
        <el-select v-model="memberStatus" placeholder="全部成员状态" clearable style="width: 140px">
          <el-option v-for="item in erp_pm_project_member_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </div>
      <el-button type="primary" plain :disabled="!projectId" @click="openDialog()">新增成员</el-button>
    </div>

    <el-empty v-if="!projectId" description="请选择项目查看成员" :image-size="80" />
    <template v-else>
      <el-table v-loading="loading" :data="members" size="small" border>
        <el-table-column label="成员" min-width="120">
          <template #default="{ row }">{{ userName(row.userId) }}</template>
        </el-table-column>
        <el-table-column label="项目角色" width="110" align="center">
          <template #default="{ row }">{{ dictLabel(erp_pm_project_member_role, row.roleCode) }}</template>
        </el-table-column>
        <el-table-column label="主成员" width="80" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.isPrimary === 1" size="small" type="warning" effect="plain">主成员</el-tag>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="职责" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.responsibility || '-' }}</template>
        </el-table-column>
        <el-table-column label="加入日期" prop="joinDate" width="110" align="center" />
        <el-table-column label="退出日期" prop="leaveDate" width="110" align="center">
          <template #default="{ row }">{{ row.leaveDate || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" :type="row.memberStatus === 'ACTIVE' ? 'success' : 'info'">
              {{ dictLabel(erp_pm_project_member_status, row.memberStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <template v-if="row.memberStatus !== 'LEFT'">
              <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
              <el-button link type="danger" @click="handleLeave(row)">退出</el-button>
            </template>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!loading && members.length === 0" description="暂无项目成员" :image-size="70" />
    </template>

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑成员' : '新增成员'" width="520px" append-to-body>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
        <el-form-item label="成员" prop="userId">
          <el-select v-model="form.userId" filterable :disabled="!!form.id" style="width: 100%">
            <el-option
              v-for="item in users"
              :key="item.userId!"
              :label="item.cnName || item.userName || '-'"
              :value="String(item.userId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="项目角色" prop="roleCode">
          <el-select v-model="form.roleCode" style="width: 100%">
            <el-option v-for="item in erp_pm_project_member_role" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="主成员">
          <el-switch v-model="form.isPrimary" :active-value="1" :inactive-value="0" />
          <span class="form-tip">同一项目最多一名主成员</span>
        </el-form-item>
        <el-form-item label="加入日期">
          <el-date-picker v-model="form.joinDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="职责">
          <el-input v-model="form.responsibility" type="textarea" :rows="3" maxlength="300" show-word-limit />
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
.tip {
  margin-bottom: 10px;
}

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

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.form-tip {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}

.muted {
  color: #c0c4cc;
}
</style>
