<script setup name="GadAffairSeal" lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeSealStatus,
  createSeal,
  getSeal,
  listSeals,
  updateSeal
} from '@/api/gad/affair/seal'
import {
  SEAL_EDITABLE_STATUSES,
  SEAL_STATUS_OPTIONS,
  SEAL_TYPE_OPTIONS,
  sealNextStatuses,
  sealStatusLabel,
  sealStatusTagType,
  sealTypeLabel,
  type SealStatus,
  type SealUpsertPayload,
  type SealVO
} from '@/types/gad/affair/seal'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 印章档案页面（菜单组件 gad/affair/seal/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:seal:list',
  query: 'gad:affair:seal:query',
  add: 'gad:affair:seal:add',
  edit: 'gad:affair:seal:edit',
  status: 'gad:affair:seal:status'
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
const rows = ref<SealVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  sealType: '',
  sealStatus: '',
  custodianEmployeeId: '',
  keyword: ''
})

let listRequestSeq = 0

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
  const custodianEmployeeId = query.custodianEmployeeId.trim()
  if (custodianEmployeeId !== '' && !/^\d+$/.test(custodianEmployeeId)) {
    ElMessage.warning('保管人ID必须为数字')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listSeals({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sealType: query.sealType || undefined,
      sealStatus: query.sealStatus || undefined,
      custodianEmployeeId: custodianEmployeeId || undefined,
      keyword: query.keyword.trim() || undefined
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
  query.sealType = ''
  query.sealStatus = ''
  query.custodianEmployeeId = ''
  query.keyword = ''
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

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<SealVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: SealVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看印章详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getSeal(row.id, companyKey.value)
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

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
})

// ---------------------------------------------------------------- 新建 / 编辑

interface SealFormModel {
  sealCode: string
  sealName: string
  sealType: string
  sealNumber: string
  applicableScope: string
  custodianEmployeeId: string
  custodianName: string
  storageLocationId: string
  imageFileRelationId: string
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0

const form = reactive<SealFormModel>({
  sealCode: '',
  sealName: '',
  sealType: '',
  sealNumber: '',
  applicableScope: '',
  custodianEmployeeId: '',
  custodianName: '',
  storageLocationId: '',
  imageFileRelationId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    sealCode: '',
    sealName: '',
    sealType: '',
    sealNumber: '',
    applicableScope: '',
    custodianEmployeeId: '',
    custodianName: '',
    storageLocationId: '',
    imageFileRelationId: '',
    remark: ''
  })
  editingId.value = ''
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(required ? `请填写${label}` : ''))
        return
      }
      callback()
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

const rules: FormRules = {
  sealCode: [
    { required: true, message: '请输入印章编码', trigger: 'blur' },
    { max: 64, message: '印章编码不能超过 64 个字符', trigger: 'blur' }
  ],
  sealName: [
    { required: true, message: '请输入印章名称', trigger: 'blur' },
    { max: 128, message: '印章名称不能超过 128 个字符', trigger: 'blur' }
  ],
  sealType: [{ required: true, message: '请选择印章类型', trigger: 'change' }],
  sealNumber: [{ max: 128, message: '印章编号不能超过 128 个字符', trigger: 'blur' }],
  applicableScope: [{ max: 1000, message: '适用范围不能超过 1000 个字符', trigger: 'blur' }],
  custodianEmployeeId: [{ validator: numericIdValidator('保管人ID', true), trigger: 'blur' }],
  custodianName: [
    { required: true, message: '请输入保管人姓名', trigger: 'blur' },
    { max: 128, message: '保管人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  storageLocationId: [{ validator: numericIdValidator('存放位置ID', false), trigger: 'blur' }],
  imageFileRelationId: [{ validator: numericIdValidator('印模附件ID', false), trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增印章的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: SealVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑印章的权限')
    return
  }
  if (!SEAL_EDITABLE_STATUSES.includes(row.sealStatus ?? '')) {
    ElMessage.warning('仅草稿、启用、暂停状态的印章允许编辑')
    return
  }
  formMode.value = 'edit'
  resetForm()
  editingId.value = row.id
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  const seq = formLoadSeq + 1
  formLoadSeq = seq
  formLoading.value = true
  try {
    const data = await getSeal(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    Object.assign(form, {
      sealCode: data.sealCode ?? '',
      sealName: data.sealName ?? '',
      sealType: data.sealType ?? '',
      sealNumber: data.sealNumber ?? '',
      applicableScope: data.applicableScope ?? '',
      custodianEmployeeId: data.custodianEmployeeId ?? '',
      custodianName: data.custodianName ?? '',
      storageLocationId: data.storageLocationId ?? '',
      imageFileRelationId: data.imageFileRelationId ?? '',
      remark: data.remark ?? ''
    })
  } catch (error) {
    if (seq !== formLoadSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formLoadSeq) formLoading.value = false
  }
}

watch(formVisible, (visible: boolean) => {
  if (!visible) {
    formLoadSeq += 1
    formLoading.value = false
  }
})

async function submitForm(): Promise<void> {
  if (formSubmitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存印章档案')
    return
  }
  const payload: SealUpsertPayload = {
    companyId: companyKey.value,
    sealCode: form.sealCode.trim(),
    sealName: form.sealName.trim(),
    sealType: form.sealType,
    sealNumber: form.sealNumber.trim() || null,
    applicableScope: form.applicableScope.trim() || null,
    custodianEmployeeId: form.custodianEmployeeId.trim(),
    custodianName: form.custodianName.trim(),
    storageLocationId: form.storageLocationId.trim() || null,
    imageFileRelationId: form.imageFileRelationId.trim() || null,
    remark: form.remark.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少印章 ID')
      await updateSeal(editingId.value, payload)
      ElMessage.success('印章档案已更新')
    } else {
      await createSeal(payload)
      ElMessage.success('印章档案已创建')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<SealVO | null>(null)
const statusTarget = ref('')

const statusOptions = ref<SealStatus[]>([])

function openStatus(row: SealVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更印章状态的权限')
    return
  }
  const next = sealNextStatuses(row.sealStatus)
  if (next.length === 0) {
    ElMessage.warning('当前状态没有可变更的目标状态')
    return
  }
  statusRow.value = row
  statusOptions.value = next
  statusTarget.value = next[0]
  statusVisible.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (!row) return
  if (!statusOptions.value.includes(statusTarget.value as SealStatus)) {
    ElMessage.warning('请选择合法的目标状态')
    return
  }
  statusSubmitting.value = true
  try {
    await changeSealStatus(row.id, companyKey.value, { targetStatus: statusTarget.value })
    ElMessage.success(`印章状态已变更为「${sealStatusLabel(statusTarget.value)}」`)
    statusVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  detailRequestSeq += 1
  detailVisible.value = false
  detailLoading.value = false
  detail.value = null
  formLoadSeq += 1
  formVisible.value = false
  formLoading.value = false
  statusVisible.value = false
  statusRow.value = null
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value !== '') void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="seal-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="seal-page__alert"
      title="当前未解析到公司上下文，无法查询或维护印章档案。请先选择公司后再操作。"
    />

    <el-card shadow="never" class="seal-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="印章类型">
          <el-select v-model="query.sealType" clearable placeholder="全部" style="width: 150px">
            <el-option
              v-for="item in SEAL_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="印章状态">
          <el-select v-model="query.sealStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in SEAL_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="保管人ID">
          <el-input
            v-model="query.custodianEmployeeId"
            clearable
            maxlength="19"
            placeholder="员工ID"
            style="width: 140px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="印章编码 / 名称 / 编号"
            style="width: 200px"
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
        <div class="seal-page__toolbar">
          <span class="seal-page__title">印章档案</span>
          <div class="seal-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增印章
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无印章档案">
        <el-table-column label="印章编码" prop="sealCode" min-width="130" show-overflow-tooltip />
        <el-table-column label="印章名称" prop="sealName" min-width="150" show-overflow-tooltip />
        <el-table-column label="印章类型" width="120" align="center">
          <template #default="{ row }">
            {{ sealTypeLabel(row.sealType) }}
          </template>
        </el-table-column>
        <el-table-column label="印章编号" prop="sealNumber" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.sealNumber || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="保管人" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.custodianName || row.custodianEmployeeId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="sealStatusTagType(row.sealStatus)" size="small">
              {{ sealStatusLabel(row.sealStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="启用日期" width="120" align="center">
          <template #default="{ row }">
            {{ row.enabledDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="停用日期" width="120" align="center">
          <template #default="{ row }">
            {{ row.disabledDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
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
              v-if="hasPermission(PERM.edit) && SEAL_EDITABLE_STATUSES.includes(row.sealStatus ?? '')"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.status) && sealNextStatuses(row.sealStatus).length > 0"
              link
              type="warning"
              size="small"
              @click="openStatus(row)"
            >
              状态变更
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="seal-page__pagination">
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

    <el-drawer
      v-model="formVisible"
      :title="formMode === 'edit' ? '编辑印章档案' : '新增印章档案'"
      size="640px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="seal-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="seal-form__alert"
          title="新增印章默认处于草稿状态；仅草稿、启用、暂停状态的印章允许修改基本信息，状态流转请使用「状态变更」。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="印章编码" prop="sealCode">
            <el-input v-model="form.sealCode" maxlength="64" placeholder="公司内唯一，如 SEAL-001" />
          </el-form-item>
          <el-form-item label="印章名称" prop="sealName">
            <el-input v-model="form.sealName" maxlength="128" placeholder="请输入印章名称" />
          </el-form-item>
          <el-form-item label="印章类型" prop="sealType">
            <el-select v-model="form.sealType" placeholder="请选择印章类型" style="width: 220px">
              <el-option
                v-for="item in SEAL_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="印章编号" prop="sealNumber">
            <el-input v-model="form.sealNumber" maxlength="128" placeholder="选填，公安备案编号等" />
          </el-form-item>
          <el-form-item label="保管人ID" prop="custodianEmployeeId">
            <el-input
              v-model="form.custodianEmployeeId"
              maxlength="19"
              placeholder="数字员工ID"
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item label="保管人姓名" prop="custodianName">
            <el-input v-model="form.custodianName" maxlength="128" placeholder="请输入保管人姓名" />
          </el-form-item>
          <el-form-item label="存放位置ID" prop="storageLocationId">
            <el-input
              v-model="form.storageLocationId"
              maxlength="19"
              placeholder="选填，数字位置ID"
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item label="印模附件ID" prop="imageFileRelationId">
            <el-input
              v-model="form.imageFileRelationId"
              maxlength="19"
              placeholder="选填，文件关系ID"
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item label="适用范围" prop="applicableScope">
            <el-input
              v-model="form.applicableScope"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填，印章适用范围说明"
            />
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input
              v-model="form.remark"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="选填"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="seal-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增印章' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="印章档案详情" size="640px" append-to-body>
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small">
          <el-descriptions-item label="印章编码">
            {{ detail.sealCode || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="印章名称">
            {{ detail.sealName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="印章类型">
            {{ sealTypeLabel(detail.sealType) }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="sealStatusTagType(detail.sealStatus)" size="small">
              {{ sealStatusLabel(detail.sealStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="印章编号">
            {{ detail.sealNumber || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="保管人">
            {{ detail.custodianName || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="保管人ID">
            {{ detail.custodianEmployeeId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="存放位置ID">
            {{ detail.storageLocationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="启用日期">
            {{ detail.enabledDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="停用日期">
            {{ detail.disabledDate || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="印模附件ID">
            {{ detail.imageFileRelationId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="公司ID">
            {{ detail.companyId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="更新时间">
            {{ formatDateTime(detail.updatedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="适用范围" :span="2">
            {{ detail.applicableScope || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">
            {{ detail.remark || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="statusVisible"
      title="印章状态变更"
      width="460px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="seal-status__tip">
        目标印章：{{ statusRow?.sealName || '—' }}（{{ statusRow?.sealCode || '—' }}），当前状态：
        {{ sealStatusLabel(statusRow?.sealStatus) }}
      </p>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" placeholder="请选择目标状态" style="width: 220px">
            <el-option
              v-for="item in statusOptions"
              :key="item"
              :label="sealStatusLabel(item)"
              :value="item"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取 消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">
          确认变更
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.seal-page__alert {
  margin-bottom: 12px;
}

.seal-page__filter {
  margin-bottom: 12px;
}

.seal-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.seal-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.seal-page__title {
  font-size: 15px;
  font-weight: 600;
}

.seal-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.seal-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.seal-form {
  padding: 0 12px;
}

.seal-form__alert {
  margin-bottom: 12px;
}

.seal-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.seal-status__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
