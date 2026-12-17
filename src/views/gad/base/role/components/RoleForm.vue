<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createRole, getRole, updateRole } from '@/api/gad/base/role'
import {
  ROLE_SOURCE_TYPE_OPTIONS,
  isSystemRole,
  roleStatusLabel,
  roleStatusTagType,
  sourceTypeLabel,
  type RoleSourceType,
  type RoleVO
} from '@/types/gad/base/role'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 行政角色新增 / 编辑抽屉。
 *
 * - 角色为全局定义，companyId 仅用于审计与幂等归属；
 * - 角色编码、来源类型、来源岗位ID 创建后不可修改；
 * - 系统预置角色（is_system=1）只能修改角色名称与说明；
 * - 编辑只提交 roleName / roleCategory（非系统角色）/ description。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  roleId?: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑行政角色' : '新增行政角色'))

interface RoleFormModel {
  roleCode: string
  roleName: string
  roleCategory: string
  description: string
  sourceType: RoleSourceType
  sourceId: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<RoleVO | null>(null)
let detailSeq = 0

const form = reactive<RoleFormModel>({
  roleCode: '',
  roleName: '',
  roleCategory: '',
  description: '',
  sourceType: 'GAD',
  sourceId: ''
})

const systemRole = computed(() => isEdit.value && isSystemRole(record.value?.isSystem))
const displayCompanyId = computed(() => props.companyId || '—')

function resetForm(): void {
  Object.assign(form, {
    roleCode: '',
    roleName: '',
    roleCategory: '',
    description: '',
    sourceType: 'GAD' as RoleSourceType,
    sourceId: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateSourceId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('来源岗位ID必须为数字'))
    return
  }
  callback()
}

const rules: FormRules = {
  roleCode: [
    { required: true, message: '请输入角色编码', trigger: 'blur' },
    { max: 64, message: '角色编码不能超过 64 个字符', trigger: 'blur' }
  ],
  roleName: [
    { required: true, message: '请输入角色名称', trigger: 'blur' },
    { max: 128, message: '角色名称不能超过 128 个字符', trigger: 'blur' }
  ],
  roleCategory: [{ max: 32, message: '角色分类不能超过 32 个字符', trigger: 'blur' }],
  description: [{ max: 500, message: '角色说明不能超过 500 个字符', trigger: 'blur' }],
  sourceId: [{ validator: validateSourceId, trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.roleId) {
    throw new Error('编辑模式缺少角色 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getRole(props.roleId)
    if (seq !== detailSeq) return
    const role = detail.role
    record.value = role
    Object.assign(form, {
      roleCode: role.roleCode ?? '',
      roleName: role.roleName ?? '',
      roleCategory: role.roleCategory ?? '',
      description: role.description ?? '',
      sourceType: (role.sourceType === 'HRM_POSITION' ? 'HRM_POSITION' : 'GAD') as RoleSourceType,
      sourceId: role.sourceId ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '角色详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.roleId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    } else if (!props.companyId) {
      ElMessage.warning('缺少公司上下文，无法新增角色')
    }
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法保存角色')
    return
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.roleId) throw new Error('缺少角色 ID')
      const roleName = form.roleName.trim()
      const description = form.description.trim()
      await updateRole(props.roleId, {
        companyId: props.companyId,
        roleName,
        roleCategory: systemRole.value ? undefined : form.roleCategory.trim() || null,
        description: description === '' ? null : description
      })
      ElMessage.success('角色已更新')
    } else {
      const roleCategory = form.roleCategory.trim()
      const description = form.description.trim()
      const sourceId = form.sourceId.trim()
      await createRole({
        companyId: props.companyId,
        roleCode: form.roleCode.trim(),
        roleName: form.roleName.trim(),
        roleCategory: roleCategory === '' ? null : roleCategory,
        description: description === '' ? null : description,
        sourceType: form.sourceType,
        sourceId: sourceId === '' ? null : sourceId
      })
      ElMessage.success('角色已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存角色失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="role-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="role-form__alert"
        title="角色为全局定义（不绑定公司），所属公司仅用于审计留痕与幂等归属；角色编码创建后不可修改；系统预置角色不可停用，仅允许修改角色名称与说明。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="所属公司">
          <el-input :model-value="displayCompanyId" disabled />
        </el-form-item>

        <el-form-item v-if="isEdit && record" label="当前状态">
          <el-tag :type="roleStatusTagType(record.status)" size="small">
            {{ roleStatusLabel(record.status) }}
          </el-tag>
          <el-tag v-if="isSystemRole(record.isSystem)" type="warning" size="small" class="role-form__tag">
            系统预置
          </el-tag>
          <p class="role-form__hint">启用/停用请使用列表中的启停操作，编辑不会改变角色状态。</p>
        </el-form-item>

        <el-form-item label="角色编码" prop="roleCode">
          <el-input
            v-model="form.roleCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="如 GAD_ADMIN"
          />
          <p v-if="isEdit" class="role-form__hint">角色编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="角色名称" prop="roleName">
          <el-input
            v-model="form.roleName"
            maxlength="128"
            show-word-limit
            placeholder="请输入角色名称"
          />
        </el-form-item>

        <el-form-item label="角色分类" prop="roleCategory">
          <el-input
            v-model="form.roleCategory"
            :disabled="systemRole"
            maxlength="32"
            placeholder="选填，如 行政 / 财务"
          />
          <p v-if="systemRole" class="role-form__hint">系统预置角色只能修改角色名称和说明。</p>
        </el-form-item>

        <el-form-item label="角色说明" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>

        <template v-if="!isEdit">
          <el-form-item label="角色来源">
            <el-select v-model="form.sourceType" style="width: 220px">
              <el-option
                v-for="item in ROLE_SOURCE_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="来源岗位ID" prop="sourceId">
            <el-input
              v-model="form.sourceId"
              maxlength="19"
              placeholder="选填；HRM_POSITION 来源时填写岗位ID"
            />
          </el-form-item>
        </template>
        <template v-else-if="record">
          <el-form-item label="角色来源">
            <el-input :model-value="sourceTypeLabel(record.sourceType)" disabled />
          </el-form-item>
          <el-form-item v-if="record.sourceId" label="来源岗位ID">
            <el-input :model-value="record.sourceId" disabled />
          </el-form-item>
        </template>
      </el-form>
    </div>

    <template #footer>
      <div class="role-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增角色' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.role-form {
  padding: 0 12px;
}

.role-form__alert {
  margin-bottom: 12px;
}

.role-form__tag {
  margin-left: 6px;
}

.role-form__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.role-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
