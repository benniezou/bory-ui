<script setup name="GadBaseServiceConfig" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  disableServiceConfig,
  enableServiceConfig,
  getServiceConfig,
  listServiceConfigs,
  resolveServiceConfigValue
} from '@/api/gad/base/service-config'
import {
  configEnabledLabel,
  configEnabledTagType,
  configValueTypeLabel,
  formatConfigValue,
  isConfigEnabled,
  type ServiceConfigVO
} from '@/types/gad/base/service-config'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import ServiceConfigForm from './components/ServiceConfigForm.vue'
import ServiceConfigDetail from './components/ServiceConfigDetail.vue'
import ServiceConfigHistory from './components/ServiceConfigHistory.vue'

/**
 * GAD-01.09 行政服务配置列表页（菜单组件 gad/base/service-config/index）。
 *
 * - 按公司隔离，支持分组精确、配置键模糊、启用状态筛选；
 * - 新增/修改/启停写接口带新鲜 Idempotency-Key；修改生成变更版本，启停不改值；
 * - 提供启用配置取值查询入口，未启用或不存在时原样展示后端错误；
 * - 配置值为 JSON 文本，列表仅展示紧凑预览，详情/历史按 JSON 格式化展示。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:config:list',
  query: 'gad:base:config:query',
  add: 'gad:base:config:add',
  edit: 'gad:base:config:edit',
  enable: 'gad:base:config:enable',
  history: 'gad:base:config:history',
  value: 'gad:base:config:value'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

function valuePreview(value?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return JSON.stringify(JSON.parse(value))
  } catch {
    return value
  }
}

async function confirmBox(message: string, title: string, confirmText: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: confirmText,
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const actionBusy = ref(false)
const rows = ref<ServiceConfigVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  configGroup: '',
  configKey: '',
  isEnabled: '' as '' | 0 | 1
})

/** 竞态守卫：翻页 / 切条件 / 切公司时旧请求回包一律丢弃 */
let listRequestSeq = 0

function normalizeEnabledFilter(value: unknown): number | undefined {
  if (value === '' || value === null || value === undefined) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listServiceConfigs({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      configGroup: query.configGroup.trim() || undefined,
      configKey: query.configKey.trim() || undefined,
      isEnabled: normalizeEnabledFilter(query.isEnabled)
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  query.configGroup = ''
  query.configKey = ''
  query.isEnabled = ''
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新建 / 编辑

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const currentId = ref<string | undefined>(undefined)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增服务配置权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增服务配置')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: ServiceConfigVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有修改服务配置权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法修改服务配置')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  formVisible.value = true
}

function handleSaved(): void {
  void getList()
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ServiceConfigVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getServiceConfig(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: ServiceConfigVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看服务配置详情的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看服务配置详情')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

function handleDetailEdit(row: ServiceConfigVO): void {
  handleDetailVisibleChange(false)
  openEdit(row)
}

// ---------------------------------------------------------------- 变更历史

const historyVisible = ref(false)
const historyConfigId = ref('')
const historyTitle = ref('')

function openHistory(row: ServiceConfigVO): void {
  if (!hasPermission(PERM.history)) {
    ElMessage.warning('当前用户没有查看配置变更历史的权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查看配置变更历史')
    return
  }
  historyConfigId.value = row.id
  historyTitle.value = `${row.configName}（${row.configGroup} / ${row.configKey}）`
  historyVisible.value = true
}

// ---------------------------------------------------------------- 启用 / 停用

async function toggleEnabled(row: ServiceConfigVO, target: 0 | 1): Promise<void> {
  if (actionBusy.value) return
  if (!hasPermission(PERM.enable)) {
    ElMessage.warning('当前用户没有启用/停用配置权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  const current = isConfigEnabled(row.isEnabled) ? 1 : 0
  const actionLabel = target === 1 ? '启用' : '停用'
  if (current === target) {
    ElMessage.warning(`配置已处于${actionLabel}状态`)
    return
  }
  const confirmed = await confirmBox(
    `确认${actionLabel}配置「${row.configName}」(${row.configGroup} / ${row.configKey})？`,
    `${actionLabel}确认`,
    actionLabel
  )
  if (!confirmed) return
  actionBusy.value = true
  try {
    if (target === 1) {
      await enableServiceConfig(row.id, companyKey.value)
    } else {
      await disableServiceConfig(row.id, companyKey.value)
    }
    ElMessage.success(`配置已${actionLabel}`)
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionBusy.value = false
  }
}

// ---------------------------------------------------------------- 取值查询

const valueVisible = ref(false)
const valueGroup = ref('')
const valueKey = ref('')
const valueLoading = ref(false)
const valueQueried = ref(false)
const valueResult = ref<string | null>(null)
const valueError = ref('')
let valueRequestSeq = 0

function openValueLookup(): void {
  if (!hasPermission(PERM.value)) {
    ElMessage.warning('当前用户没有配置取值查询权限')
    return
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法解析配置值')
    return
  }
  valueGroup.value = ''
  valueKey.value = ''
  valueResult.value = null
  valueError.value = ''
  valueQueried.value = false
  valueVisible.value = true
}

async function queryConfigValue(): Promise<void> {
  if (valueLoading.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文')
    return
  }
  const group = valueGroup.value.trim()
  const key = valueKey.value.trim()
  if (group === '' || key === '') {
    ElMessage.warning('请输入配置分组和配置键')
    return
  }
  const seq = valueRequestSeq + 1
  valueRequestSeq = seq
  valueLoading.value = true
  valueQueried.value = false
  valueResult.value = null
  valueError.value = ''
  try {
    const result = await resolveServiceConfigValue(companyKey.value, group, key)
    if (seq !== valueRequestSeq) return
    valueResult.value = result
    valueQueried.value = true
  } catch (error) {
    if (seq !== valueRequestSeq) return
    valueResult.value = null
    valueError.value = errorMessage(error)
    valueQueried.value = true
  } finally {
    if (seq === valueRequestSeq) valueLoading.value = false
  }
}

function handleValueVisibleChange(visible: boolean): void {
  valueVisible.value = visible
  if (!visible) {
    valueRequestSeq += 1
    valueLoading.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  query.pageNum = 1
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  historyVisible.value = false
  valueVisible.value = false
  valueRequestSeq += 1
  valueLoading.value = false
  listRequestSeq += 1
  loading.value = false
  if (value === '') {
    rows.value = []
    total.value = 0
    return
  }
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container config-page">
    <el-alert
      v-if="companyKey === ''"
      type="warning"
      :closable="false"
      show-icon
      class="config-page__alert"
      title="缺少公司上下文：请从公司范围进入页面，或通过路由参数指定 companyId。"
    />

    <el-card shadow="never" class="config-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="配置分组">
          <el-input
            v-model="query.configGroup"
            clearable
            maxlength="64"
            placeholder="精确匹配，如 CONTRACT"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="配置键">
          <el-input
            v-model="query.configKey"
            clearable
            maxlength="128"
            placeholder="模糊匹配"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-select
            v-model="query.isEnabled"
            clearable
            placeholder="全部"
            style="width: 130px"
          >
            <el-option :value="1" label="启用" />
            <el-option :value="0" label="停用" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="config-page__toolbar">
          <span class="config-page__title">服务配置</span>
          <div class="config-page__toolbar-actions">
            <el-button
              v-if="hasPermission(PERM.value)"
              @click="openValueLookup"
            >
              取值查询
            </el-button>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              @click="openCreate"
            >
              新增配置
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无服务配置"
      >
        <el-table-column
          label="配置分组"
          prop="configGroup"
          min-width="130"
          show-overflow-tooltip
        />
        <el-table-column
          label="配置键"
          prop="configKey"
          min-width="170"
          show-overflow-tooltip
        />
        <el-table-column
          label="配置名称"
          prop="configName"
          min-width="170"
          show-overflow-tooltip
        />
        <el-table-column label="配置值" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ valuePreview(row.configValue) }}
          </template>
        </el-table-column>
        <el-table-column label="值类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ configValueTypeLabel(row.valueType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="configEnabledTagType(row.isEnabled)" size="small">
              {{ configEnabledLabel(row.isEnabled) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生效时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.effectiveAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.edit)"
              link
              type="primary"
              size="small"
              :disabled="actionBusy"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.history)"
              link
              type="primary"
              size="small"
              @click="openHistory(row)"
            >
              变更历史
            </el-button>
            <el-button
              v-if="hasPermission(PERM.enable)"
              link
              :type="isConfigEnabled(row.isEnabled) ? 'warning' : 'success'"
              size="small"
              :disabled="actionBusy"
              @click="toggleEnabled(row, isConfigEnabled(row.isEnabled) ? 0 : 1)"
            >
              {{ isConfigEnabled(row.isEnabled) ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="config-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <ServiceConfigForm
      v-model="formVisible"
      :mode="formMode"
      :config-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <ServiceConfigDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
      @edit="handleDetailEdit"
    />

    <ServiceConfigHistory
      :model-value="historyVisible"
      :config-id="historyConfigId"
      :company-id="companyKey"
      :config-title="historyTitle"
      @update:model-value="historyVisible = $event"
    />

    <el-dialog
      :model-value="valueVisible"
      title="服务配置取值查询"
      width="680px"
      append-to-body
      @update:model-value="handleValueVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="config-page__value-alert"
        title="仅返回当前公司下已启用配置（配置分组 + 配置键）的当前值；停用或不存在时会返回错误。"
      />
      <el-form :inline="true" @submit.prevent="queryConfigValue">
        <el-form-item label="配置分组">
          <el-input
            v-model="valueGroup"
            clearable
            maxlength="64"
            placeholder="如 CONTRACT"
            style="width: 190px"
            @keyup.enter="queryConfigValue"
          />
        </el-form-item>
        <el-form-item label="配置键">
          <el-input
            v-model="valueKey"
            clearable
            maxlength="128"
            placeholder="如 DEFAULT_CURRENCY"
            style="width: 210px"
            @keyup.enter="queryConfigValue"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="valueLoading" @click="queryConfigValue">
            查询
          </el-button>
        </el-form-item>
      </el-form>

      <div v-if="valueQueried" class="config-page__value-result">
        <el-alert
          v-if="valueError !== ''"
          type="error"
          :closable="false"
          show-icon
          :title="valueError"
        />
        <template v-else>
          <h4>解析结果</h4>
          <pre>{{ formatConfigValue(valueResult) }}</pre>
        </template>
      </div>

      <template #footer>
        <el-button @click="handleValueVisibleChange(false)">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.config-page__alert {
  margin-bottom: 12px;
}

.config-page__filter {
  margin-bottom: 12px;
}

.config-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.config-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.config-page__title {
  font-size: 15px;
  font-weight: 600;
}

.config-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.config-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.config-page__value-alert {
  margin-bottom: 12px;
}

.config-page__value-result h4 {
  margin: 4px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.config-page__value-result pre {
  margin: 0;
  padding: 10px;
  max-height: 320px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
