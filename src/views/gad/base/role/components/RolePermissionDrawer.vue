<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { assignRolePermissions, getRole } from '@/api/gad/base/role'
import {
  ROLE_PERMISSION_CODE_PATTERN,
  type RolePermissionItemPayload
} from '@/types/gad/base/role'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 角色权限配置抽屉（整单全量替换）。
 *
 * - 打开时读取角色详情，把当前权限展开为可编辑行；
 * - 保存时以当前行覆盖角色全部权限，后端按权限编码去重，至少保留一项；
 * - 权限编码必须匹配 gad:<域>:<功能>:<动作> 格式。
 */
const props = defineProps<{
  modelValue: boolean
  roleId: string
  roleName?: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

interface PermissionDraftRow {
  uid: number
  domainCode: string
  functionCode: string
  actionCode: string
  permissionCode: string
  permissionName: string
}

const loading = ref(false)
const submitting = ref(false)
const roleNameText = ref('')
const rows = ref<PermissionDraftRow[]>([])
let uidSeed = 0
let loadSeq = 0

function nextUid(): number {
  uidSeed += 1
  return uidSeed
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function addRow(): void {
  rows.value.push({
    uid: nextUid(),
    domainCode: '',
    functionCode: '',
    actionCode: '',
    permissionCode: '',
    permissionName: ''
  })
}

function removeRow(uid: number): void {
  rows.value = rows.value.filter((item: PermissionDraftRow) => item.uid !== uid)
}

async function loadPermissions(): Promise<void> {
  if (!props.roleId) return
  const seq = loadSeq + 1
  loadSeq = seq
  loading.value = true
  try {
    const detail = await getRole(props.roleId)
    if (seq !== loadSeq) return
    roleNameText.value = detail.role?.roleName || props.roleName || ''
    rows.value = (detail.permissions ?? []).map((item) => ({
      uid: nextUid(),
      domainCode: item.domainCode ?? '',
      functionCode: item.functionCode ?? '',
      actionCode: item.actionCode ?? '',
      permissionCode: item.permissionCode ?? '',
      permissionName: item.permissionName ?? ''
    }))
  } catch (error) {
    if (seq !== loadSeq) return
    ElMessage.error(errorText(error, '角色权限加载失败'))
    emit('update:modelValue', false)
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.roleId] as const,
  ([visible]: [boolean, string]) => {
    if (!visible) {
      loadSeq += 1
      loading.value = false
      rows.value = []
      roleNameText.value = ''
      return
    }
    rows.value = []
    roleNameText.value = props.roleName ?? ''
    void loadPermissions()
  },
  { immediate: true }
)

function validateRows(): string | null {
  if (rows.value.length === 0) {
    return '请至少配置一项权限'
  }
  const seen = new Set<string>()
  for (let index = 0; index < rows.value.length; index += 1) {
    const row = rows.value[index]
    const prefix = `第 ${index + 1} 行权限项`
    const domainCode = row.domainCode.trim()
    const functionCode = row.functionCode.trim()
    const actionCode = row.actionCode.trim()
    const permissionCode = row.permissionCode.trim()
    const permissionName = row.permissionName.trim()
    if (domainCode === '') return `${prefix}：业务域编码不能为空`
    if (domainCode.length > 32) return `${prefix}：业务域编码不能超过 32 个字符`
    if (functionCode === '') return `${prefix}：功能编码不能为空`
    if (functionCode.length > 64) return `${prefix}：功能编码不能超过 64 个字符`
    if (actionCode === '') return `${prefix}：动作编码不能为空`
    if (actionCode.length > 32) return `${prefix}：动作编码不能超过 32 个字符`
    if (permissionCode === '') return `${prefix}：权限编码不能为空`
    if (permissionCode.length > 160) return `${prefix}：权限编码不能超过 160 个字符`
    if (!ROLE_PERMISSION_CODE_PATTERN.test(permissionCode)) {
      return `${prefix}：权限编码格式必须为 gad:<域>:<功能>:<动作>，如 gad:base:role:list`
    }
    if (permissionName.length > 128) return `${prefix}：权限名称不能超过 128 个字符`
    if (seen.has(permissionCode)) {
      return `${prefix}：权限编码 ${permissionCode} 重复，同一角色按权限编码去重`
    }
    seen.add(permissionCode)
  }
  return null
}

async function submit(): Promise<void> {
  if (submitting.value || loading.value) return
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法配置角色权限')
    return
  }
  const validationError = validateRows()
  if (validationError !== null) {
    ElMessage.warning(validationError)
    return
  }
  const items: RolePermissionItemPayload[] = rows.value.map((row: PermissionDraftRow) => {
    const permissionName = row.permissionName.trim()
    return {
      domainCode: row.domainCode.trim(),
      functionCode: row.functionCode.trim(),
      actionCode: row.actionCode.trim(),
      permissionCode: row.permissionCode.trim(),
      permissionName: permissionName === '' ? null : permissionName
    }
  })
  submitting.value = true
  try {
    const written = await assignRolePermissions(props.roleId, props.companyId, { items })
    ElMessage.success(`权限配置已保存，共写入 ${written} 项权限`)
    emit('saved')
    emit('update:modelValue', false)
  } catch (error) {
    ElMessage.error(errorText(error, '保存角色权限失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="角色权限配置"
    size="960px"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="perm">
      <p v-if="roleNameText" class="perm__target">
        目标角色：{{ roleNameText }}
      </p>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="perm__alert"
        title="权限配置为整单全量替换：保存后以当前列表覆盖该角色全部权限，按权限编码去重且至少保留一项；权限编码格式为 gad:<域>:<功能>:<动作>（仅小写字母、数字、连字符与冒号）。"
      />

      <div class="perm__toolbar">
        <span class="perm__count">当前共 {{ rows.length }} 项权限</span>
        <el-button type="primary" plain size="small" @click="addRow">新增权限项</el-button>
      </div>

      <el-table
        :data="rows"
        border
        stripe
        row-key="uid"
        empty-text="暂未配置权限，请点击「新增权限项」"
      >
        <el-table-column label="#" width="52" align="center">
          <template #default="{ $index }">
            {{ $index + 1 }}
          </template>
        </el-table-column>
        <el-table-column label="业务域编码" min-width="125">
          <template #default="{ row }">
            <el-input
              v-model="row.domainCode"
              size="small"
              maxlength="32"
              placeholder="如 GAD-01"
            />
          </template>
        </el-table-column>
        <el-table-column label="功能编码" min-width="125">
          <template #default="{ row }">
            <el-input
              v-model="row.functionCode"
              size="small"
              maxlength="64"
              placeholder="如 role"
            />
          </template>
        </el-table-column>
        <el-table-column label="动作编码" min-width="110">
          <template #default="{ row }">
            <el-input
              v-model="row.actionCode"
              size="small"
              maxlength="32"
              placeholder="如 list"
            />
          </template>
        </el-table-column>
        <el-table-column label="权限编码" min-width="215">
          <template #default="{ row }">
            <el-input
              v-model="row.permissionCode"
              size="small"
              maxlength="160"
              placeholder="gad:base:role:list"
            />
          </template>
        </el-table-column>
        <el-table-column label="权限名称" min-width="150">
          <template #default="{ row }">
            <el-input
              v-model="row.permissionName"
              size="small"
              maxlength="128"
              placeholder="选填"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="72" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="danger" size="small" @click="removeRow(row.uid)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <div class="perm__footer">
        <el-button @click="emit('update:modelValue', false)">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          保存权限配置
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.perm__target {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  word-break: break-all;
}

.perm__alert {
  margin-bottom: 12px;
}

.perm__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.perm__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.perm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
