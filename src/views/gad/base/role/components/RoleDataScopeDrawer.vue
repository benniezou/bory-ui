<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getRole, setRoleDataScope } from '@/api/gad/base/role'
import {
  ROLE_SCOPE_LEVEL_OPTIONS,
  ROLE_SCOPE_MODE_OPTIONS,
  scopeLevelLabel,
  scopeModeLabel,
  type RoleDataScopeVO,
  type RoleScopeLevel,
  type RoleScopeMode
} from '@/types/gad/base/role'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 角色数据范围配置抽屉。
 *
 * - 按 (roleId, domainCode) upsert：已有业务域再次保存会覆盖更新；
 * - 范围配置写 MySQL JSON 列，前端在非空时校验必须为合法 JSON 文本；
 * - 范围级别 L0 集团 / L1 公司 / L2 工厂 / L3 部门 / L4 本人；模式 ALL / ASSIGNED / SELF。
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

const SCOPE_LEVELS: RoleScopeLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4']
const SCOPE_MODES: RoleScopeMode[] = ['ALL', 'ASSIGNED', 'SELF']

const loading = ref(false)
const submitting = ref(false)
const roleNameText = ref('')
const scopes = ref<RoleDataScopeVO[]>([])
const editingDomain = ref<string | null>(null)
let loadSeq = 0

const form = reactive({
  domainCode: '',
  scopeLevel: 'L1' as RoleScopeLevel,
  scopeMode: 'ASSIGNED' as RoleScopeMode,
  scopeConfig: ''
})

const domainExists = computed(() => {
  if (editingDomain.value !== null) return false
  const domain = form.domainCode.trim()
  if (domain === '') return false
  return scopes.value.some((item: RoleDataScopeVO) => item.domainCode === domain)
})

const selectedLevelDescription = computed(() => {
  return ROLE_SCOPE_LEVEL_OPTIONS.find((item) => item.value === form.scopeLevel)?.description ?? ''
})

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function prettyScopeConfig(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function resetScopeForm(): void {
  editingDomain.value = null
  form.domainCode = ''
  form.scopeLevel = 'L1'
  form.scopeMode = 'ASSIGNED'
  form.scopeConfig = ''
}

function editScope(scope: RoleDataScopeVO): void {
  const level = SCOPE_LEVELS.find((item) => item === scope.scopeLevel) ?? 'L1'
  const mode = SCOPE_MODES.find((item) => item === scope.scopeMode) ?? 'ASSIGNED'
  editingDomain.value = scope.domainCode
  form.domainCode = scope.domainCode
  form.scopeLevel = level
  form.scopeMode = mode
  form.scopeConfig = scope.scopeConfig ?? ''
}

async function loadDetail(resetFormAfter: boolean): Promise<void> {
  if (!props.roleId) return
  const seq = loadSeq + 1
  loadSeq = seq
  loading.value = true
  try {
    const detail = await getRole(props.roleId)
    if (seq !== loadSeq) return
    roleNameText.value = detail.role?.roleName || props.roleName || ''
    scopes.value = detail.dataScopes ?? []
    if (resetFormAfter) {
      resetScopeForm()
    }
  } catch (error) {
    if (seq !== loadSeq) return
    ElMessage.error(errorText(error, '角色数据范围加载失败'))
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
      scopes.value = []
      roleNameText.value = ''
      resetScopeForm()
      return
    }
    scopes.value = []
    roleNameText.value = props.roleName ?? ''
    resetScopeForm()
    void loadDetail(false)
  },
  { immediate: true }
)

function validateForm(): string | null {
  const domainCode = form.domainCode.trim()
  if (domainCode === '') return '请输入业务域编码'
  if (domainCode.length > 32) return '业务域编码不能超过 32 个字符'
  if (!SCOPE_LEVELS.includes(form.scopeLevel)) return '数据范围级别仅支持 L0/L1/L2/L3/L4'
  if (!SCOPE_MODES.includes(form.scopeMode)) return '数据范围模式仅支持 ALL/ASSIGNED/SELF'
  const scopeConfig = form.scopeConfig.trim()
  if (scopeConfig.length > 65535) return '范围配置不能超过 65535 个字符'
  if (scopeConfig !== '') {
    try {
      JSON.parse(scopeConfig)
    } catch {
      return '范围配置必须是合法 JSON 文本，如 {"deptIds":[101,102]}'
    }
  }
  return null
}

async function submit(): Promise<void> {
  if (submitting.value || loading.value) return
  if (!props.companyId) {
    ElMessage.warning('缺少公司上下文，无法配置数据范围')
    return
  }
  const validationError = validateForm()
  if (validationError !== null) {
    ElMessage.warning(validationError)
    return
  }
  const domainCode = form.domainCode.trim()
  const scopeConfig = form.scopeConfig.trim()
  submitting.value = true
  try {
    await setRoleDataScope(props.roleId, props.companyId, {
      domainCode,
      scopeLevel: form.scopeLevel,
      scopeMode: form.scopeMode,
      scopeConfig: scopeConfig === '' ? null : scopeConfig
    })
    ElMessage.success(`业务域 ${domainCode} 的数据范围已保存`)
    emit('saved')
    editingDomain.value = domainCode
    await loadDetail(false)
  } catch (error) {
    ElMessage.error(errorText(error, '保存角色数据范围失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="角色数据范围配置"
    size="900px"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="scope">
      <p v-if="roleNameText" class="scope__target">
        目标角色：{{ roleNameText }}
      </p>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="scope__alert"
        title="数据范围按 (角色, 业务域) upsert：同一业务域重复保存会覆盖原配置；范围配置为 JSON 文本，写入 MySQL JSON 列。"
      />

      <h4 class="scope__section-title">已配置数据范围（{{ scopes.length }}）</h4>
      <el-table
        :data="scopes"
        border
        stripe
        row-key="id"
        empty-text="暂无数据范围配置"
        class="scope__table"
      >
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="scope__expand">
              <h4>范围配置</h4>
              <pre>{{ prettyScopeConfig(row.scopeConfig) }}</pre>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="业务域" prop="domainCode" min-width="120" show-overflow-tooltip />
        <el-table-column label="范围级别" min-width="120">
          <template #default="{ row }">
            {{ scopeLevelLabel(row.scopeLevel) }}
          </template>
        </el-table-column>
        <el-table-column label="范围模式" min-width="150">
          <template #default="{ row }">
            {{ scopeModeLabel(row.scopeMode) }}
          </template>
        </el-table-column>
        <el-table-column label="启用" width="80" align="center">
          <template #default="{ row }">
            {{ row.isEnabled === 1 ? '启用' : '停用' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="editScope(row)">
              编辑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="scope__form-head">
        <h4 class="scope__section-title">
          {{ editingDomain === null ? '新增 / 更新数据范围' : `编辑业务域 ${editingDomain} 的数据范围` }}
        </h4>
        <el-button
          v-if="editingDomain !== null"
          link
          type="primary"
          size="small"
          @click="resetScopeForm"
        >
          改为新增其他业务域
        </el-button>
      </div>

      <el-form label-width="110px" class="scope__form" @submit.prevent="submit">
        <el-form-item label="业务域编码" required>
          <el-input
            v-model="form.domainCode"
            :disabled="editingDomain !== null"
            maxlength="32"
            placeholder="如 GAD-01"
            style="width: 260px"
          />
          <p class="scope__hint">与角色组合唯一；创建后作为 upsert 键不可修改。</p>
          <el-alert
            v-if="domainExists"
            type="warning"
            :closable="false"
            show-icon
            class="scope__inline-alert"
            title="该业务域已有范围配置，保存将覆盖更新（upsert）。"
          />
        </el-form-item>

        <el-form-item label="范围级别" required>
          <el-select v-model="form.scopeLevel" style="width: 260px">
            <el-option
              v-for="item in ROLE_SCOPE_LEVEL_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <p class="scope__hint">{{ selectedLevelDescription }}</p>
        </el-form-item>

        <el-form-item label="范围模式">
          <el-select v-model="form.scopeMode" style="width: 260px">
            <el-option
              v-for="item in ROLE_SCOPE_MODE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <p class="scope__hint">范围模式下控制范围内数据是全部可见、按授权对象标识可见或仅本人可见。</p>
        </el-form-item>

        <el-form-item label="范围配置">
          <el-input
            v-model="form.scopeConfig"
            type="textarea"
            :rows="4"
            maxlength="65535"
            placeholder='选填，JSON 文本，如 {"deptIds":[101,102]}'
          />
          <p class="scope__hint">选填；非空时必须为合法 JSON 文本，写入 MySQL JSON 列。</p>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="scope__footer">
        <el-button @click="emit('update:modelValue', false)">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          保存数据范围
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.scope__target {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  word-break: break-all;
}

.scope__alert {
  margin-bottom: 12px;
}

.scope__section-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.scope__table {
  margin-bottom: 16px;
}

.scope__expand {
  padding: 8px 16px;
}

.scope__expand h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.scope__expand pre {
  margin: 0;
  padding: 8px;
  max-height: 240px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}

.scope__form-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.scope__form {
  padding-top: 4px;
}

.scope__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.scope__inline-alert {
  margin-top: 6px;
}

.scope__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
