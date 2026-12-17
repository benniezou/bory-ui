<script setup name="GadBaseCodeSequence" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { getCodeSequence, listCodeSequences } from '@/api/gad/base/code-sequence'
import {
  CODE_SEQUENCE_SCOPE_OPTIONS,
  sequenceScopeLabel,
  sequenceScopeTagType,
  type CodeSequenceVO
} from '@/types/gad/base/code-sequence'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'
import CodeSequenceForm from './components/CodeSequenceForm.vue'
import CodeSequenceDetail from './components/CodeSequenceDetail.vue'
import CodeSequenceNextDialog from './components/CodeSequenceNextDialog.vue'

/**
 * GAD-01 公共编码流水列表页（菜单组件 gad/base/code-sequence/index）。
 *
 * - 列表为全局视角（含 GLOBAL 与 COMPANY 流水），可按流水键模糊、范围、公司ID 筛选；
 * - 公司上下文仅用于新增公司级流水时预填公司ID，不强制要求；
 * - 新增按 (sequenceKey, sequenceScope) 唯一；编辑仅允许调整前缀与步长（乐观锁版本号）；
 * - 生成下一编码走事务行锁，只增不减，弹窗展示最新编码与流水值。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:base:code-sequence:list',
  query: 'gad:base:code-sequence:query',
  add: 'gad:base:code-sequence:add',
  edit: 'gad:base:code-sequence:edit',
  next: 'gad:base:code-sequence:next'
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

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CodeSequenceVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  sequenceKey: '',
  sequenceScope: '',
  companyId: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const companyId = query.companyId.trim()
  if (companyId !== '' && !/^\d+$/.test(companyId)) {
    ElMessage.warning('公司ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listCodeSequences({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sequenceKey: query.sequenceKey.trim() || undefined,
      sequenceScope: query.sequenceScope || undefined,
      companyId: companyId || undefined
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
  query.sequenceKey = ''
  query.sequenceScope = ''
  query.companyId = ''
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
    ElMessage.warning('当前用户没有新增编码流水权限')
    return
  }
  formMode.value = 'create'
  currentId.value = undefined
  formVisible.value = true
}

function openEdit(row: CodeSequenceVO): void {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑编码流水权限')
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
const detail = ref<CodeSequenceVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getCodeSequence(detailId.value)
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

async function openDetail(row: CodeSequenceVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看编码流水详情的权限')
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

// ---------------------------------------------------------------- 生成下一编码

const nextVisible = ref(false)
const nextPresetKey = ref('')
const nextPresetScope = ref('')

function openNext(row?: CodeSequenceVO): void {
  if (!hasPermission(PERM.next)) {
    ElMessage.warning('当前用户没有生成下一编码权限')
    return
  }
  nextPresetKey.value = row?.sequenceKey ?? ''
  nextPresetScope.value = row?.sequenceScope ?? ''
  nextVisible.value = true
}

function handleGenerated(): void {
  void getList()
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  nextVisible.value = false
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="seq-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="seq-page__alert"
      title="当前未解析到公司上下文：编码流水列表为全局视角，不受公司上下文限制；新增公司级流水时请手工填写公司ID，集团级流水无需公司。"
    />

    <el-card shadow="never" class="seq-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="流水类型编码">
          <el-input
            v-model="query.sequenceKey"
            clearable
            maxlength="80"
            placeholder="模糊匹配"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="流水范围">
          <el-select v-model="query.sequenceScope" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in CODE_SEQUENCE_SCOPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="公司ID">
          <el-input
            v-model="query.companyId"
            clearable
            maxlength="19"
            placeholder="选填，数字ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="seq-page__toolbar">
          <span class="seq-page__title">编码流水</span>
          <div class="seq-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.next)" @click="openNext()">
              生成下一编码
            </el-button>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增流水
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
        empty-text="暂无编码流水"
      >
        <el-table-column
          label="流水类型编码"
          prop="sequenceKey"
          min-width="180"
          show-overflow-tooltip
        />
        <el-table-column label="流水范围" width="105" align="center">
          <template #default="{ row }">
            <el-tag :type="sequenceScopeTagType(row.sequenceScope)" size="small">
              {{ sequenceScopeLabel(row.sequenceScope) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="公司ID" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.companyId || '—（集团级）' }}
          </template>
        </el-table-column>
        <el-table-column label="编码前缀" prop="codePrefix" min-width="110" show-overflow-tooltip />
        <el-table-column label="当前流水值" width="110" align="right">
          <template #default="{ row }">
            {{ row.currentValue ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="步长" width="75" align="center">
          <template #default="{ row }">
            {{ row.stepValue ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="版本号" width="80" align="center">
          <template #default="{ row }">
            v{{ row.versionNo ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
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
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.next)"
              link
              type="success"
              size="small"
              @click="openNext(row)"
            >
              生成编码
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="seq-page__pagination">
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

    <CodeSequenceForm
      v-model="formVisible"
      :mode="formMode"
      :sequence-id="currentId"
      :company-id="companyKey"
      @saved="handleSaved"
    />

    <CodeSequenceDetail
      :model-value="detailVisible"
      :detail="detail"
      :loading="detailLoading"
      @update:model-value="handleDetailVisibleChange"
    />

    <CodeSequenceNextDialog
      v-model="nextVisible"
      :preset-key="nextPresetKey"
      :preset-scope="nextPresetScope"
      @generated="handleGenerated"
    />
  </div>
</template>

<style scoped>
.seq-page__alert {
  margin-bottom: 12px;
}

.seq-page__filter {
  margin-bottom: 12px;
}

.seq-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.seq-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.seq-page__title {
  font-size: 15px;
  font-weight: 600;
}

.seq-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.seq-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
