<script setup name="GadCanteenCanteen" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeCanteenStatus,
  createCanteen,
  getCanteen,
  listCanteens,
  updateCanteen
} from '@/api/gad/canteen/canteen'
import {
  CANTEEN_CREATE_STATUS_OPTIONS,
  CANTEEN_SERVICE_MODE_OPTIONS,
  CANTEEN_STATUS_OPTIONS,
  canteenServiceModeLabel,
  canteenStatusLabel,
  canteenStatusTagType,
  type CanteenStatus,
  type CanteenVO
} from '@/types/gad/canteen/canteen'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.1 员工餐厅档案（菜单组件 gad/canteen/base/canteen/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 草稿餐厅可变更地点与服务方式，非草稿锁定；CLOSED 终态不可修改；
 * - 状态按 DRAFT→ACTIVE/CLOSED、ACTIVE↔SUSPENDED、ACTIVE/SUSPENDED→CLOSED 矩阵流转。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:canteen:list',
  query: 'gad:canteen:canteen:query',
  add: 'gad:canteen:canteen:add',
  edit: 'gad:canteen:canteen:edit',
  status: 'gad:canteen:canteen:status'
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

const NEXT_STATUS_MAP: Record<string, string[]> = {
  DRAFT: ['ACTIVE', 'CLOSED'],
  ACTIVE: ['SUSPENDED', 'CLOSED'],
  SUSPENDED: ['ACTIVE', 'CLOSED'],
  CLOSED: []
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<CanteenVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  status: '',
  serviceMode: '',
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
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listCanteens({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status || undefined,
      serviceMode: query.serviceMode || undefined,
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
  query.status = ''
  query.serviceMode = ''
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

// ---------------------------------------------------------------- 新增 / 编辑

interface CanteenFormModel {
  canteenCode: string
  canteenName: string
  locationId: string
  addressSnapshot: string
  contactPerson: string
  contactMobile: string
  capacity: number | undefined
  serviceMode: string
  openingDate: string
  closingDate: string
  status: string
  remark: string
  changeReason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const currentId = ref('')
const originalStatus = ref('')
const formRef = ref<FormInstance>()
let formRequestSeq = 0

const form = reactive<CanteenFormModel>({
  canteenCode: '',
  canteenName: '',
  locationId: '',
  addressSnapshot: '',
  contactPerson: '',
  contactMobile: '',
  capacity: undefined,
  serviceMode: 'DINE_IN',
  openingDate: '',
  closingDate: '',
  status: 'ACTIVE',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑餐厅' : '新增餐厅'))
const lockLocation = computed(() => isEdit.value && originalStatus.value !== 'DRAFT')

const rules: FormRules = {
  canteenCode: [
    { required: true, message: '请输入餐厅编码', trigger: 'blur' },
    { max: 64, message: '餐厅编码不能超过 64 个字符', trigger: 'blur' }
  ],
  canteenName: [
    { required: true, message: '请输入餐厅名称', trigger: 'blur' },
    { max: 128, message: '餐厅名称不能超过 128 个字符', trigger: 'blur' }
  ],
  locationId: [
    { required: true, message: '请输入位置ID', trigger: 'blur' },
    { pattern: /^\d+$/, message: '位置ID必须为数字', trigger: 'blur' }
  ],
  serviceMode: [{ required: true, message: '请选择服务方式', trigger: 'change' }],
  addressSnapshot: [{ max: 500, message: '地址快照不能超过 500 个字符', trigger: 'blur' }],
  contactPerson: [{ max: 128, message: '联系人不能超过 128 个字符', trigger: 'blur' }],
  contactMobile: [{ max: 64, message: '联系电话不能超过 64 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    canteenCode: '',
    canteenName: '',
    locationId: '',
    addressSnapshot: '',
    contactPerson: '',
    contactMobile: '',
    capacity: undefined,
    serviceMode: 'DINE_IN',
    openingDate: '',
    closingDate: '',
    status: 'ACTIVE',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增餐厅权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: CanteenVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑餐厅权限')
    return
  }
  if (row.status === 'CLOSED') {
    ElMessage.warning('已关闭餐厅不允许修改')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getCanteen(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      canteenCode: detail.canteenCode ?? '',
      canteenName: detail.canteenName ?? '',
      locationId: detail.locationId ?? '',
      addressSnapshot: detail.addressSnapshot ?? '',
      contactPerson: detail.contactPerson ?? '',
      contactMobile: detail.contactMobile ?? '',
      capacity: detail.capacity === null || detail.capacity === undefined ? undefined : Number(detail.capacity),
      serviceMode: detail.serviceMode ?? 'DINE_IN',
      openingDate: detail.openingDate ?? '',
      closingDate: detail.closingDate ?? '',
      status: detail.status ?? '',
      remark: detail.remark ?? '',
      changeReason: ''
    })
    originalStatus.value = detail.status ?? ''
    await Promise.resolve()
    formRef.value?.clearValidate()
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormClosed(): void {
  formRequestSeq += 1
  formLoading.value = false
  formSubmitting.value = false
}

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
  const canteenCode = form.canteenCode.trim()
  const canteenName = form.canteenName.trim()
  const locationId = form.locationId.trim()
  if (canteenCode === '') {
    ElMessage.warning('请输入餐厅编码')
    return
  }
  if (canteenName === '') {
    ElMessage.warning('请输入餐厅名称')
    return
  }
  if (!/^\d+$/.test(locationId)) {
    ElMessage.warning('位置ID必须为数字')
    return
  }
  if (form.capacity !== undefined && form.capacity !== null) {
    if (!Number.isInteger(form.capacity) || form.capacity <= 0) {
      ElMessage.warning('最大就餐容量必须为大于 0 的整数')
      return
    }
  }
  if (form.openingDate !== '' && form.closingDate !== '' && form.closingDate < form.openingDate) {
    ElMessage.warning('关闭日期不能早于启用日期')
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenCode,
      canteenName,
      locationId,
      addressSnapshot: form.addressSnapshot,
      contactPerson: form.contactPerson,
      contactMobile: form.contactMobile,
      capacity: form.capacity ?? null,
      serviceMode: form.serviceMode,
      openingDate: form.openingDate || null,
      closingDate: form.closingDate || null,
      status: isEdit.value ? originalStatus.value : form.status,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateCanteen(currentId.value, payload)
      ElMessage.success('餐厅已更新')
    } else {
      await createCanteen(payload)
      ElMessage.success('餐厅已创建')
    }
    formVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<CanteenVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '') return
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getCanteen(detailId.value, companyKey.value)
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

async function openDetail(row: CanteenVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看餐厅详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<CanteenVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

const statusTargetOptions = computed(() => {
  const current = statusRow.value?.status ?? ''
  const targets = NEXT_STATUS_MAP[current] ?? []
  return CANTEEN_STATUS_OPTIONS.filter((item: { value: CanteenStatus; label: string }) => targets.includes(item.value))
})

function openStatus(row: CanteenVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更餐厅状态的权限')
    return
  }
  const targets = NEXT_STATUS_MAP[row.status] ?? []
  if (targets.length === 0) {
    ElMessage.warning('已关闭餐厅为终态，不允许再变更状态')
    return
  }
  statusRow.value = row
  statusTarget.value = targets[0]
  statusReason.value = ''
  statusVisible.value = true
}

function handleStatusClosed(): void {
  statusSubmitting.value = false
  statusRow.value = null
  statusTarget.value = ''
  statusReason.value = ''
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value) return
  const row = statusRow.value
  if (row === null) return
  if (statusTarget.value === '') {
    ElMessage.warning('请选择目标状态')
    return
  }
  if (statusReason.value.trim().length > 1000) {
    ElMessage.warning('变更原因不能超过 1000 个字符')
    return
  }
  statusSubmitting.value = true
  try {
    await changeCanteenStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`餐厅状态已变更为${canteenStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  listRequestSeq += 1
  loading.value = false
  formVisible.value = false
  detailVisible.value = false
  statusVisible.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  formRequestSeq += 1
  formLoading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  query.status = ''
  query.serviceMode = ''
  query.keyword = ''
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void getList()
  }
})
</script>

<template>
  <div class="canteen-page app-container">

    <template>
      <el-card shadow="never" class="canteen-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 140px">
              <el-option v-for="item in CANTEEN_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="服务方式">
            <el-select v-model="query.serviceMode" clearable placeholder="全部" style="width: 150px">
              <el-option v-for="item in CANTEEN_SERVICE_MODE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称/地址" style="width: 200px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="canteen-page__toolbar">
            <span class="canteen-page__title">员工餐厅档案</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增餐厅</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无餐厅数据">
          <el-table-column label="餐厅编码" prop="canteenCode" min-width="140" show-overflow-tooltip />
          <el-table-column label="餐厅名称" prop="canteenName" min-width="150" show-overflow-tooltip />
          <el-table-column label="位置" prop="locationId" width="140" show-overflow-tooltip><template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template></el-table-column>
          <el-table-column label="地址快照" prop="addressSnapshot" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.addressSnapshot || '—' }}</template>
          </el-table-column>
          <el-table-column label="联系人" prop="contactPerson" width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ row.contactPerson || '—' }}</template>
          </el-table-column>
          <el-table-column label="联系电话" prop="contactMobile" width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ row.contactMobile || '—' }}</template>
          </el-table-column>
          <el-table-column label="最大容量" width="95" align="right">
            <template #default="{ row }">{{ row.capacity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="服务方式" width="120" align="center">
            <template #default="{ row }">{{ canteenServiceModeLabel(row.serviceMode) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="95" align="center">
            <template #default="{ row }">
              <el-tag :type="canteenStatusTagType(row.status)" size="small">{{ canteenStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="165">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <el-button v-if="hasPermission(PERM.query)" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button v-if="hasPermission(PERM.edit)" link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button v-if="hasPermission(PERM.status)" link type="primary" size="small" @click="openStatus(row)">状态变更</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="canteen-page__pagination"
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </el-card>
    </template>

    <el-drawer v-model="formVisible" :title="formTitle" size="640px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="canteen-page__form-alert"
          title="餐厅编码创建后不可修改；草稿状态可调整位置与服务方式，非草稿状态锁定；已关闭餐厅不可修改。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item label="餐厅编码" prop="canteenCode">
            <el-input v-model="form.canteenCode" :disabled="isEdit" maxlength="64" placeholder="如 CT-001" />
          </el-form-item>
          <el-form-item label="餐厅名称" prop="canteenName">
            <el-input v-model="form.canteenName" maxlength="128" placeholder="请输入餐厅名称" />
          </el-form-item>
          <el-form-item label="位置" prop="locationId">
            <GadRefInput v-model="form.locationId" kind="location" :company-id="companyKey" clearable placeholder="请选择位置" :disabled="lockLocation" />
            <p v-if="lockLocation" class="canteen-page__hint">非草稿餐厅不允许变更地点与服务方式。</p>
          </el-form-item>
          <el-form-item label="地址快照" prop="addressSnapshot">
            <el-input v-model="form.addressSnapshot" maxlength="500" placeholder="选填，地址描述" />
          </el-form-item>
          <el-form-item label="联系人" prop="contactPerson">
            <el-input v-model="form.contactPerson" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="联系电话" prop="contactMobile">
            <el-input v-model="form.contactMobile" maxlength="64" placeholder="选填" />
          </el-form-item>
          <el-form-item label="最大就餐容量">
            <el-input-number v-model="form.capacity" :min="1" :precision="0" controls-position="right" style="width: 200px" />
            <p class="canteen-page__hint">选填，若填写必须为大于 0 的整数。</p>
          </el-form-item>
          <el-form-item label="服务方式" prop="serviceMode">
            <el-select v-model="form.serviceMode" :disabled="lockLocation" style="width: 220px">
              <el-option v-for="item in CANTEEN_SERVICE_MODE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="启用日期">
            <el-date-picker v-model="form.openingDate" type="date" value-format="YYYY-MM-DD" format="YYYY-MM-DD" placeholder="选填" style="width: 220px" />
          </el-form-item>
          <el-form-item label="关闭日期">
            <el-date-picker v-model="form.closingDate" type="date" value-format="YYYY-MM-DD" format="YYYY-MM-DD" placeholder="选填" style="width: 220px" />
            <p class="canteen-page__hint">关闭日期不得早于启用日期。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in CANTEEN_CREATE_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <p class="canteen-page__hint">新建仅支持草稿或启用，缺省启用。</p>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="canteenStatusTagType(originalStatus)" size="small">{{ canteenStatusLabel(originalStatus) }}</el-tag>
            <p class="canteen-page__hint">状态请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
          <el-form-item label="变更原因" prop="changeReason">
            <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="选填" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">保存</el-button>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="餐厅详情" size="620px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="餐厅编码">{{ detail.canteenCode }}</el-descriptions-item>
          <el-descriptions-item label="餐厅名称">{{ detail.canteenName }}</el-descriptions-item>
          <el-descriptions-item label="位置"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="地址快照" :span="2">{{ detail.addressSnapshot || '—' }}</el-descriptions-item>
          <el-descriptions-item label="联系人">{{ detail.contactPerson || '—' }}</el-descriptions-item>
          <el-descriptions-item label="联系电话">{{ detail.contactMobile || '—' }}</el-descriptions-item>
          <el-descriptions-item label="最大就餐容量">{{ detail.capacity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="服务方式">{{ canteenServiceModeLabel(detail.serviceMode) }}</el-descriptions-item>
          <el-descriptions-item label="启用日期">{{ detail.openingDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="关闭日期">{{ detail.closingDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="canteenStatusTagType(detail.status)" size="small">{{ canteenStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="创建人"><GadRefLabel kind="person" :value="detail.createdBy" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="餐厅状态变更" width="480px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="餐厅">
          <span>{{ statusRow?.canteenName || statusRow?.canteenCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="canteenStatusTagType(statusRow?.status)" size="small">{{ canteenStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in statusTargetOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="statusReason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="选填，默认“状态变更”" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确认变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.canteen-page__alert {
  margin-bottom: 12px;
}

.canteen-page__filter {
  margin-bottom: 12px;
}

.canteen-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.canteen-page__title {
  font-size: 15px;
  font-weight: 600;
}

.canteen-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.canteen-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.canteen-page__form-alert {
  margin-bottom: 16px;
}
</style>
