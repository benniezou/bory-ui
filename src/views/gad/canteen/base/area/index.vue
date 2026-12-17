<script setup name="GadCanteenArea" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  changeAreaStatus,
  createArea,
  getArea,
  listAreas,
  updateArea
} from '@/api/gad/canteen/area'
import { listCanteens } from '@/api/gad/canteen/canteen'
import {
  AREA_STATUS_OPTIONS,
  AREA_TYPE_OPTIONS,
  areaStatusLabel,
  areaStatusTagType,
  areaTypeLabel,
  type AreaVO
} from '@/types/gad/canteen/area'
import type { CanteenVO } from '@/types/gad/canteen/canteen'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-07.2 餐厅区域（菜单组件 gad/canteen/base/area/index）。
 *
 * - 覆盖列表/详情/新增/修改/状态变更全部端点；
 * - 区域归属餐厅与区域编码不可变；座位容量不得超过餐厅最大就餐容量；
 * - 已关闭餐厅不允许维护区域；区域状态 ACTIVE↔INACTIVE。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:canteen:area:list',
  query: 'gad:canteen:area:query',
  add: 'gad:canteen:area:add',
  edit: 'gad:canteen:area:edit',
  status: 'gad:canteen:area:status'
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

// ---------------------------------------------------------------- 选项

const canteenOptions = ref<CanteenVO[]>([])
const canteenLoading = ref(false)

async function loadCanteenOptions(): Promise<void> {
  if (companyKey.value === '') return
  canteenLoading.value = true
  try {
    const result = await listCanteens({
      companyId: companyKey.value,
      pageNum: 1,
      pageSize: 200
    })
    canteenOptions.value = result.rows
  } catch {
    canteenOptions.value = []
  } finally {
    canteenLoading.value = false
  }
}

const canteenSelectOptions = computed(() =>
  canteenOptions.value.filter((item: CanteenVO) => item.status !== 'CLOSED')
)

function canteenLabel(id?: string | null): string {
  if (!id) return '—'
  const matched = canteenOptions.value.find((item: CanteenVO) => item.id === id)
  return matched ? `${matched.canteenName}（${matched.canteenCode}）` : id
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<AreaVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  canteenId: '',
  areaType: '',
  status: '',
  keyword: ''
})

let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '' || !hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const seq = ++listRequestSeq
  loading.value = true
  try {
    const result = await listAreas({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId || undefined,
      areaType: query.areaType || undefined,
      status: query.status || undefined,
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
  query.canteenId = ''
  query.areaType = ''
  query.status = ''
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

interface AreaFormModel {
  canteenId: string
  areaCode: string
  areaName: string
  areaType: string
  locationId: string
  seatingCapacity: number | undefined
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

const form = reactive<AreaFormModel>({
  canteenId: '',
  areaCode: '',
  areaName: '',
  areaType: 'DINING',
  locationId: '',
  seatingCapacity: undefined,
  status: 'ACTIVE',
  remark: '',
  changeReason: ''
})

const isEdit = computed(() => formMode.value === 'edit')
const formTitle = computed(() => (isEdit.value ? '编辑餐厅区域' : '新增餐厅区域'))

const rules: FormRules = {
  canteenId: [{ required: true, message: '请选择所属餐厅', trigger: 'change' }],
  areaCode: [
    { required: true, message: '请输入区域编码', trigger: 'blur' },
    { max: 64, message: '区域编码不能超过 64 个字符', trigger: 'blur' }
  ],
  areaName: [
    { required: true, message: '请输入区域名称', trigger: 'blur' },
    { max: 128, message: '区域名称不能超过 128 个字符', trigger: 'blur' }
  ],
  areaType: [{ required: true, message: '请选择区域类型', trigger: 'change' }],
  remark: [{ max: 500, message: '备注不能超过 500 个字符', trigger: 'blur' }],
  changeReason: [{ max: 1000, message: '变更原因不能超过 1000 个字符', trigger: 'blur' }]
}

function resetForm(): void {
  Object.assign(form, {
    canteenId: '',
    areaCode: '',
    areaName: '',
    areaType: 'DINING',
    locationId: '',
    seatingCapacity: undefined,
    status: 'ACTIVE',
    remark: '',
    changeReason: ''
  })
  originalStatus.value = ''
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增区域权限')
    return
  }
  formMode.value = 'create'
  currentId.value = ''
  resetForm()
  form.canteenId = query.canteenId
  formVisible.value = true
  formRequestSeq += 1
  formLoading.value = false
  await loadCanteenOptions()
  await Promise.resolve()
  formRef.value?.clearValidate()
}

async function openEdit(row: AreaVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑区域权限')
    return
  }
  const canteen = canteenOptions.value.find((item: CanteenVO) => item.id === row.canteenId)
  if (canteen && canteen.status === 'CLOSED') {
    ElMessage.warning('已关闭餐厅不允许维护区域')
    return
  }
  formMode.value = 'edit'
  currentId.value = row.id
  resetForm()
  formVisible.value = true
  const seq = ++formRequestSeq
  formLoading.value = true
  try {
    const detail = await getArea(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      canteenId: detail.canteenId ?? '',
      areaCode: detail.areaCode ?? '',
      areaName: detail.areaName ?? '',
      areaType: detail.areaType ?? 'DINING',
      locationId: detail.locationId ?? '',
      seatingCapacity: detail.seatingCapacity === null || detail.seatingCapacity === undefined ? undefined : Number(detail.seatingCapacity),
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
  const canteenId = form.canteenId.trim()
  const areaCode = form.areaCode.trim()
  const areaName = form.areaName.trim()
  const locationId = form.locationId.trim()
  if (canteenId === '') {
    ElMessage.warning('请选择所属餐厅')
    return
  }
  if (areaCode === '' || areaName === '') {
    ElMessage.warning('区域编码与区域名称不能为空')
    return
  }
  if (locationId !== '' && !/^\d+$/.test(locationId)) {
    ElMessage.warning('区域地点ID必须为数字')
    return
  }
  if (form.seatingCapacity !== undefined && form.seatingCapacity !== null) {
    if (!Number.isInteger(form.seatingCapacity) || form.seatingCapacity < 0) {
      ElMessage.warning('座位容量必须为非负整数')
      return
    }
    const canteen = canteenOptions.value.find((item: CanteenVO) => item.id === canteenId)
    if (canteen && canteen.capacity !== null && canteen.capacity !== undefined && form.seatingCapacity > canteen.capacity) {
      ElMessage.warning('座位容量不能超过餐厅最大就餐容量')
      return
    }
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      canteenId,
      areaCode,
      areaName,
      areaType: form.areaType,
      locationId: locationId || null,
      seatingCapacity: form.seatingCapacity ?? null,
      status: isEdit.value ? originalStatus.value : form.status,
      remark: form.remark,
      changeReason: form.changeReason
    }
    if (isEdit.value) {
      await updateArea(currentId.value, payload)
      ElMessage.success('区域已更新')
    } else {
      await createArea(payload)
      ElMessage.success('区域已创建')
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
const detail = ref<AreaVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: AreaVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看区域详情的权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  const seq = ++detailRequestSeq
  detailLoading.value = true
  try {
    const result = await getArea(row.id, companyKey.value)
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

function handleDetailClosed(): void {
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
}

// ---------------------------------------------------------------- 状态变更

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusRow = ref<AreaVO | null>(null)
const statusTarget = ref('')
const statusReason = ref('')

function openStatus(row: AreaVO): void {
  if (!hasPermission(PERM.status)) {
    ElMessage.warning('当前用户没有变更区域状态的权限')
    return
  }
  statusRow.value = row
  statusTarget.value = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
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
    await changeAreaStatus(row.id, companyKey.value, statusTarget.value, statusReason.value.trim() || undefined)
    ElMessage.success(`区域状态已变更为${areaStatusLabel(statusTarget.value)}`)
    statusVisible.value = false
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    statusSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换 / 初始化

async function initialize(): Promise<void> {
  await loadCanteenOptions()
  await getList()
}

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
  canteenOptions.value = []
  query.pageNum = 1
  query.canteenId = ''
  query.areaType = ''
  query.status = ''
  query.keyword = ''
  if (value !== '') {
    void initialize()
  }
})

onMounted(() => {
  if (companyKey.value !== '') {
    void initialize()
  }
})
</script>

<template>
  <div class="area-page app-container">

    <template>
      <el-card shadow="never" class="area-page__filter">
        <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
          <el-form-item label="所属餐厅">
            <el-select v-model="query.canteenId" clearable filterable placeholder="全部" style="width: 190px">
              <el-option v-for="item in canteenOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="区域类型">
            <el-select v-model="query.areaType" clearable placeholder="全部" style="width: 130px">
              <el-option v-for="item in AREA_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.status" clearable placeholder="全部" style="width: 120px">
              <el-option v-for="item in AREA_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input v-model="query.keyword" clearable maxlength="128" placeholder="编码/名称" style="width: 180px" @keyup.enter="handleQuery" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
            <el-button @click="resetQuery">重置</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <div class="area-page__toolbar">
            <span class="area-page__title">餐厅区域</span>
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">新增区域</el-button>
          </div>
        </template>

        <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无区域数据">
          <el-table-column label="所属餐厅" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ canteenLabel(row.canteenId) }}</template>
          </el-table-column>
          <el-table-column label="区域编码" prop="areaCode" min-width="130" show-overflow-tooltip />
          <el-table-column label="区域名称" prop="areaName" min-width="140" show-overflow-tooltip />
          <el-table-column label="区域类型" width="100" align="center">
            <template #default="{ row }">{{ areaTypeLabel(row.areaType) }}</template>
          </el-table-column>
          <el-table-column label="地点" width="120" show-overflow-tooltip>
            <template #default="{ row }"><GadRefLabel kind="location" :value="row.locationId" :company-id="companyKey" /></template>
          </el-table-column>
          <el-table-column label="座位容量" width="95" align="right">
            <template #default="{ row }">{{ row.seatingCapacity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="85" align="center">
            <template #default="{ row }">
              <el-tag :type="areaStatusTagType(row.status)" size="small">{{ areaStatusLabel(row.status) }}</el-tag>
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
          class="area-page__pagination"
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

    <el-drawer v-model="formVisible" :title="formTitle" size="620px" append-to-body :close-on-click-modal="false" @closed="handleFormClosed">
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="area-page__form-alert"
          title="区域归属餐厅与区域编码创建后不可修改；座位容量不得超过餐厅最大就餐容量；已关闭餐厅不允许维护区域。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="所属餐厅" prop="canteenId">
            <el-select v-model="form.canteenId" :disabled="isEdit" filterable :loading="canteenLoading" placeholder="请选择餐厅" style="width: 100%">
              <el-option v-for="item in isEdit ? canteenOptions : canteenSelectOptions" :key="item.id" :label="`${item.canteenName}（${item.canteenCode}）`" :value="item.id" />
            </el-select>
            <p v-if="isEdit" class="area-page__hint">区域所属餐厅不允许修改。</p>
          </el-form-item>
          <el-form-item label="区域编码" prop="areaCode">
            <el-input v-model="form.areaCode" :disabled="isEdit" maxlength="64" placeholder="如 A-01" />
          </el-form-item>
          <el-form-item label="区域名称" prop="areaName">
            <el-input v-model="form.areaName" maxlength="128" placeholder="请输入区域名称" />
          </el-form-item>
          <el-form-item label="区域类型" prop="areaType">
            <el-select v-model="form.areaType" style="width: 220px">
              <el-option v-for="item in AREA_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="地点">
            <GadRefInput v-model="form.locationId" kind="location" :company-id="companyKey" clearable placeholder="请选择地点" />
          </el-form-item>
          <el-form-item label="座位容量">
            <el-input-number v-model="form.seatingCapacity" :min="0" :precision="0" controls-position="right" style="width: 200px" />
            <p class="area-page__hint">非负整数；选填，缺省按 0 处理。</p>
          </el-form-item>
          <el-form-item v-if="!isEdit" label="初始状态">
            <el-select v-model="form.status" style="width: 220px">
              <el-option v-for="item in AREA_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-else label="当前状态">
            <el-tag :type="areaStatusTagType(originalStatus)" size="small">{{ areaStatusLabel(originalStatus) }}</el-tag>
            <p class="area-page__hint">状态请通过「状态变更」维护。</p>
          </el-form-item>
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="选填" />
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

    <el-drawer v-model="detailVisible" title="区域详情" size="600px" append-to-body @closed="handleDetailClosed">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail !== null" :column="2" border size="small">
          <el-descriptions-item label="所属餐厅" :span="2">{{ canteenLabel(detail.canteenId) }}</el-descriptions-item>
          <el-descriptions-item label="区域编码">{{ detail.areaCode }}</el-descriptions-item>
          <el-descriptions-item label="区域名称">{{ detail.areaName }}</el-descriptions-item>
          <el-descriptions-item label="区域类型">{{ areaTypeLabel(detail.areaType) }}</el-descriptions-item>
          <el-descriptions-item label="地点"><GadRefLabel kind="location" :value="detail.locationId" :company-id="companyKey" /></el-descriptions-item>
          <el-descriptions-item label="座位容量">{{ detail.seatingCapacity ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="areaStatusTagType(detail.status)" size="small">{{ areaStatusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else description="暂无详情数据" />
      </div>
    </el-drawer>

    <el-dialog v-model="statusVisible" title="区域状态变更" width="460px" append-to-body :close-on-click-modal="false" @closed="handleStatusClosed">
      <el-form label-width="100px">
        <el-form-item label="区域">
          <span>{{ statusRow?.areaName || statusRow?.areaCode || '—' }}</span>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="areaStatusTagType(statusRow?.status)" size="small">{{ areaStatusLabel(statusRow?.status) }}</el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-select v-model="statusTarget" style="width: 100%">
            <el-option v-for="item in AREA_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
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
.area-page__alert {
  margin-bottom: 12px;
}

.area-page__filter {
  margin-bottom: 12px;
}

.area-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.area-page__title {
  font-size: 15px;
  font-weight: 600;
}

.area-page__pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.area-page__hint {
  margin: 4px 0 0;
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.area-page__form-alert {
  margin-bottom: 16px;
}
</style>
