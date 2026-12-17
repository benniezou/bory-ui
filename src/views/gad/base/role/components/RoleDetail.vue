<script setup lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, ref, watch } from 'vue'

import {
  isSystemRole,
  roleStatusLabel,
  roleStatusTagType,
  scopeLevelLabel,
  scopeModeLabel,
  sourceTypeLabel,
  type RoleDetailVO,
  type RoleVO
} from '@/types/gad/base/role'
import { formatDateTime } from '@/utils/gad/common/display'

/**
 * 行政角色详情抽屉：基本信息 + 权限配置 + 数据范围。
 *
 * 权限/数据范围直接来自详情接口完整列表；范围配置是 JSON 列，按 JSON 美化展示。
 */
const props = defineProps<{
  modelValue: boolean
  detail: RoleDetailVO | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  edit: [role: RoleVO]
}>()

const role = computed<RoleVO | null>(() => props.detail?.role ?? null)
const permissions = computed(() => props.detail?.permissions ?? [])
const dataScopes = computed(() => props.detail?.dataScopes ?? [])
const activeTab = ref('basic')

watch(
  () => props.modelValue,
  (value: boolean) => {
    if (value) activeTab.value = 'basic'
  }
)

function prettyScopeConfig(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function openEdit(): void {
  if (!role.value) return
  emit('edit', role.value)
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="行政角色详情"
    size="920px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading" class="role-detail">
      <template v-if="detail && role">
        <div class="role-detail__head">
          <h3 class="role-detail__name">{{ role.roleName }}</h3>
          <el-tag :type="roleStatusTagType(role.status)" size="small">
            {{ roleStatusLabel(role.status) }}
          </el-tag>
          <el-tag v-if="isSystemRole(role.isSystem)" type="warning" size="small">
            系统预置
          </el-tag>
        </div>
        <p class="role-detail__sub">{{ role.roleCode }}</p>

        <el-tabs v-model="activeTab">
          <el-tab-pane label="基本信息" name="basic">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="角色ID">
                {{ role.id || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="角色编码">
                {{ role.roleCode || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="角色名称">
                {{ role.roleName || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="角色分类">
                {{ role.roleCategory || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="角色来源">
                {{ sourceTypeLabel(role.sourceType) }}
              </el-descriptions-item>
              <el-descriptions-item label="来源岗位ID">
                {{ role.sourceId || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="是否系统预置">
                {{ isSystemRole(role.isSystem) ? '是' : '否' }}
              </el-descriptions-item>
              <el-descriptions-item label="状态">
                {{ roleStatusLabel(role.status) }}
              </el-descriptions-item>
              <el-descriptions-item label="角色说明" :span="2">
                {{ role.description || '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="创建人">
                <GadRefLabel kind="person" :value="role.createdBy" />
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">
                {{ formatDateTime(role.createdAt) }}
              </el-descriptions-item>
              <el-descriptions-item label="更新人">
                <GadRefLabel kind="person" :value="role.updatedBy" />
              </el-descriptions-item>
              <el-descriptions-item label="更新时间">
                {{ formatDateTime(role.updatedAt) }}
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane :label="`权限配置（${permissions.length}）`" name="permissions">
            <el-table
              :data="permissions"
              border
              stripe
              row-key="id"
              empty-text="暂未配置权限"
            >
              <el-table-column
                label="权限编码"
                prop="permissionCode"
                min-width="200"
                show-overflow-tooltip
              />
              <el-table-column
                label="权限名称"
                prop="permissionName"
                min-width="150"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  {{ row.permissionName || '—' }}
                </template>
              </el-table-column>
              <el-table-column
                label="业务域"
                prop="domainCode"
                min-width="110"
                show-overflow-tooltip
              />
              <el-table-column
                label="功能"
                prop="functionCode"
                min-width="120"
                show-overflow-tooltip
              />
              <el-table-column
                label="动作"
                prop="actionCode"
                min-width="110"
                show-overflow-tooltip
              />
              <el-table-column label="授权时间" width="165">
                <template #default="{ row }">
                  {{ formatDateTime(row.createdAt) }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane :label="`数据范围（${dataScopes.length}）`" name="scopes">
            <el-table
              :data="dataScopes"
              border
              stripe
              row-key="id"
              empty-text="暂未配置数据范围"
            >
              <el-table-column type="expand">
                <template #default="{ row }">
                  <div class="role-detail__scope-expand">
                    <h4>范围配置</h4>
                    <pre>{{ prettyScopeConfig(row.scopeConfig) }}</pre>
                  </div>
                </template>
              </el-table-column>
              <el-table-column
                label="业务域"
                prop="domainCode"
                min-width="120"
                show-overflow-tooltip
              />
              <el-table-column label="范围级别" min-width="120">
                <template #default="{ row }">
                  {{ scopeLevelLabel(row.scopeLevel) }}
                </template>
              </el-table-column>
              <el-table-column label="范围模式" min-width="140">
                <template #default="{ row }">
                  {{ scopeModeLabel(row.scopeMode) }}
                </template>
              </el-table-column>
              <el-table-column label="启用状态" width="90" align="center">
                <template #default="{ row }">
                  {{ row.isEnabled === 1 ? '启用' : '停用' }}
                </template>
              </el-table-column>
              <el-table-column label="更新时间" width="165">
                <template #default="{ row }">
                  {{ formatDateTime(row.updatedAt) }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>

      <el-empty v-else-if="!loading" :image-size="72" description="角色不存在" />
    </div>

    <template #footer>
      <div class="role-detail__footer">
        <el-button @click="emit('update:modelValue', false)">关 闭</el-button>
        <el-button
          v-hasPermi="['gad:base:role:edit']"
          type="primary"
          :disabled="!role"
          @click="openEdit"
        >
          编 辑
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.role-detail {
  min-height: 200px;
}

.role-detail__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.role-detail__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.role-detail__sub {
  margin: 4px 0 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.role-detail__scope-expand {
  padding: 8px 16px;
}

.role-detail__scope-expand h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.role-detail__scope-expand pre {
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

.role-detail__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
