<script setup name="GadAffairMail" lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import {
  addMailHandover,
  cancelMail,
  createMail,
  deliverMail,
  getMail,
  listMailHandovers,
  listMails,
  notifyMail,
  pickupMail,
  receiveMail,
  returnMail,
  updateMail
} from '@/api/gad/affair/mail'
import {
  MAIL_CATEGORY_OPTIONS,
  MAIL_HANDOVER_TYPE_OPTIONS,
  MAIL_STATUS_OPTIONS,
  MAIL_TYPE_OPTIONS,
  mailCategoryLabel,
  mailHandoverTypeLabel,
  mailStatusLabel,
  mailStatusTagType,
  mailTypeLabel,
  type MailDetailVO,
  type MailHandoverPayload,
  type MailHandoverVO,
  type MailRegisterVO,
  type MailUpsertPayload
} from '@/types/gad/affair/mail'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/** GAD-09 行政事务 - 邮件快递页面（菜单组件 gad/affair/mail/index）。 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:affair:mail:list',
  query: 'gad:affair:mail:query',
  add: 'gad:affair:mail:add',
  edit: 'gad:affair:mail:edit',
  action: 'gad:affair:mail:action',
  handover: 'gad:affair:mail:handover'
} as const

const MAIL_RETURNABLE_STATUSES: string[] = ['REGISTERED', 'RECEIVED', 'NOTIFIED', 'PICKED_UP']
const MAIL_CANCELLABLE_STATUSES: string[] = ['REGISTERED', 'RECEIVED', 'NOTIFIED']

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<MailRegisterVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  mailType: '',
  mailStatus: '',
  mailCategory: '',
  recipientEmployeeId: '',
  keyword: '',
  dateFrom: '',
  dateTo: ''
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
  const recipientEmployeeId = query.recipientEmployeeId.trim()
  if (recipientEmployeeId !== '' && !/^\d+$/.test(recipientEmployeeId)) {
    ElMessage.warning('收件人ID必须为数字')
    return
  }
  if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
    ElMessage.warning('开始时间不能晚于结束时间')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMails({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      mailType: query.mailType || undefined,
      mailStatus: query.mailStatus || undefined,
      mailCategory: query.mailCategory || undefined,
      recipientEmployeeId: recipientEmployeeId || undefined,
      keyword: query.keyword.trim() || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined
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
  query.mailType = ''
  query.mailStatus = ''
  query.mailCategory = ''
  query.recipientEmployeeId = ''
  query.keyword = ''
  query.dateFrom = ''
  query.dateTo = ''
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
const detail = ref<MailDetailVO | null>(null)
const detailHandovers = ref<MailHandoverVO[]>([])
let detailRequestSeq = 0

async function loadDetailHandovers(id: string, seq: number): Promise<void> {
  const handovers = await listMailHandovers(id, companyKey.value)
  if (seq !== detailRequestSeq) return
  detailHandovers.value = handovers
}

async function openDetail(row: MailRegisterVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看邮件快递详情的权限')
    return
  }
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detail.value = null
  detailHandovers.value = []
  detailVisible.value = true
  detailLoading.value = true
  try {
    const result = await getMail(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
    detailHandovers.value = result.handovers ?? []
    if (detailHandovers.value.length === 0) {
      await loadDetailHandovers(row.id, seq)
    }
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function reloadDetailHandovers(mailId: string): Promise<void> {
  if (!detailVisible.value || detail.value?.id !== mailId) return
  const seq = detailRequestSeq
  try {
    await loadDetailHandovers(mailId, seq)
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  }
}

watch(detailVisible, (visible: boolean) => {
  if (!visible) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailHandovers.value = []
  }
})

// ---------------------------------------------------------------- 登记 / 编辑

interface MailFormModel {
  mailType: string
  mailCategory: string
  trackingNo: string
  courierCompany: string
  senderName: string
  senderCompany: string
  senderContact: string
  recipientEmployeeId: string
  recipientName: string
  recipientDepartmentId: string
  recipientMobile: string
  receivedLocationId: string
  receivedAt: string
  sentAt: string
  mailDescription: string
  mailQuantity: number | undefined
  remark: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const formLoading = ref(false)
const formSubmitting = ref(false)
const editingId = ref('')
const formRef = ref<FormInstance>()
let formLoadSeq = 0

const form = reactive<MailFormModel>({
  mailType: 'INCOMING',
  mailCategory: 'PARCEL',
  trackingNo: '',
  courierCompany: '',
  senderName: '',
  senderCompany: '',
  senderContact: '',
  recipientEmployeeId: '',
  recipientName: '',
  recipientDepartmentId: '',
  recipientMobile: '',
  receivedLocationId: '',
  receivedAt: '',
  sentAt: '',
  mailDescription: '',
  mailQuantity: 1,
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    mailType: 'INCOMING',
    mailCategory: 'PARCEL',
    trackingNo: '',
    courierCompany: '',
    senderName: '',
    senderCompany: '',
    senderContact: '',
    recipientEmployeeId: '',
    recipientName: '',
    recipientDepartmentId: '',
    recipientMobile: '',
    receivedLocationId: '',
    receivedAt: '',
    sentAt: '',
    mailDescription: '',
    mailQuantity: 1,
    remark: ''
  })
  editingId.value = ''
}

function numericIdValidator(label: string, required: boolean) {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) {
        callback(new Error(`请填写${label}`))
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
  mailType: [{ required: true, message: '请选择邮件类型', trigger: 'change' }],
  trackingNo: [{ max: 128, message: '快递单号不能超过 128 个字符', trigger: 'blur' }],
  courierCompany: [{ max: 128, message: '快递公司不能超过 128 个字符', trigger: 'blur' }],
  senderName: [{ max: 128, message: '寄件人不能超过 128 个字符', trigger: 'blur' }],
  senderCompany: [{ max: 128, message: '寄件单位不能超过 128 个字符', trigger: 'blur' }],
  senderContact: [{ max: 64, message: '寄件联系方式不能超过 64 个字符', trigger: 'blur' }],
  recipientEmployeeId: [{ validator: numericIdValidator('收件人ID', false), trigger: 'blur' }],
  recipientName: [
    { required: true, message: '请输入收件人姓名', trigger: 'blur' },
    { max: 128, message: '收件人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  recipientDepartmentId: [{ validator: numericIdValidator('收件部门ID', false), trigger: 'blur' }],
  recipientMobile: [{ max: 64, message: '收件人手机号不能超过 64 个字符', trigger: 'blur' }],
  receivedLocationId: [{ validator: numericIdValidator('收件地点ID', false), trigger: 'blur' }],
  mailDescription: [{ max: 1000, message: '邮件说明不能超过 1000 个字符', trigger: 'blur' }],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openCreate(): Promise<void> {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有登记邮件快递的权限')
    return
  }
  formLoadSeq += 1
  formMode.value = 'create'
  resetForm()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

async function openEdit(row: MailRegisterVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑邮件快递的权限')
    return
  }
  if (row.mailStatus !== 'REGISTERED') {
    ElMessage.warning('仅已登记状态的邮件快递允许编辑')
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
    const data = await getMail(row.id, companyKey.value)
    if (seq !== formLoadSeq) return
    Object.assign(form, {
      mailType: data.mailType ?? 'INCOMING',
      mailCategory: data.mailCategory ?? 'PARCEL',
      trackingNo: data.trackingNo ?? '',
      courierCompany: data.courierCompany ?? '',
      senderName: data.senderName ?? '',
      senderCompany: data.senderCompany ?? '',
      senderContact: data.senderContact ?? '',
      recipientEmployeeId: data.recipientEmployeeId ?? '',
      recipientName: data.recipientName ?? '',
      recipientDepartmentId: data.recipientDepartmentId ?? '',
      recipientMobile: data.recipientMobile ?? '',
      receivedLocationId: data.receivedLocationId ?? '',
      receivedAt: data.receivedAt ?? '',
      sentAt: data.sentAt ?? '',
      mailDescription: data.mailDescription ?? '',
      mailQuantity: data.mailQuantity ?? 1,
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
    ElMessage.warning('缺少公司信息，无法保存邮件快递')
    return
  }
  if (form.mailQuantity !== undefined && form.mailQuantity !== null && form.mailQuantity < 1) {
    ElMessage.warning('邮件数量必须大于等于 1')
    return
  }
  const payload: MailUpsertPayload = {
    companyId: companyKey.value,
    mailType: form.mailType,
    mailCategory: form.mailCategory || null,
    trackingNo: form.trackingNo.trim() || null,
    courierCompany: form.courierCompany.trim() || null,
    senderName: form.senderName.trim() || null,
    senderCompany: form.senderCompany.trim() || null,
    senderContact: form.senderContact.trim() || null,
    recipientEmployeeId: form.recipientEmployeeId.trim() || null,
    recipientName: form.recipientName.trim(),
    recipientDepartmentId: form.recipientDepartmentId.trim() || null,
    recipientMobile: form.recipientMobile.trim() || null,
    receivedLocationId: form.receivedLocationId.trim() || null,
    receivedAt: form.receivedAt || null,
    sentAt: form.sentAt || null,
    mailDescription: form.mailDescription.trim() || null,
    mailQuantity: form.mailQuantity ?? null,
    remark: form.remark.trim() || null
  }
  formSubmitting.value = true
  try {
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少邮件快递 ID')
      await updateMail(editingId.value, payload)
      ElMessage.success('邮件快递已更新')
    } else {
      await createMail(payload)
      ElMessage.success('邮件快递已登记')
    }
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 状态动作

async function runSimpleAction(
  row: MailRegisterVO,
  title: string,
  message: string,
  action: (id: string, companyId: string) => Promise<void>,
  successText: string
): Promise<void> {
  if (!hasPermission(PERM.action)) {
    ElMessage.warning('当前用户没有执行邮件快递流转操作的权限')
    return
  }
  const ok = await confirmAction(message, title)
  if (!ok) return
  try {
    await action(row.id, companyKey.value)
    ElMessage.success(successText)
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function handleReceive(row: MailRegisterVO): void {
  void runSimpleAction(
    row,
    '签收邮件',
    `确认签收邮件「${row.mailNo || row.id}」？签收后状态变更为已签收。`,
    receiveMail,
    '邮件已签收'
  )
}

function handleNotify(row: MailRegisterVO): void {
  void runSimpleAction(
    row,
    '通知收件人',
    `确认向收件人「${row.recipientName || '—'}」发送取件通知？通知后状态变更为已通知。`,
    notifyMail,
    '已通知收件人'
  )
}

function handlePickup(row: MailRegisterVO): void {
  void runSimpleAction(
    row,
    '确认取件',
    `确认收件人已取件「${row.mailNo || row.id}」？取件后状态变更为已取件。`,
    pickupMail,
    '已确认取件'
  )
}

function handleDeliver(row: MailRegisterVO): void {
  void runSimpleAction(
    row,
    '确认送达',
    `确认邮件「${row.mailNo || row.id}」已送达收件人？送达后状态变更为已送达。`,
    deliverMail,
    '已确认送达'
  )
}

const reasonVisible = ref(false)
const reasonSubmitting = ref(false)
const reasonMode = ref<'return' | 'cancel'>('return')
const reasonRow = ref<MailRegisterVO | null>(null)
const reasonText = ref('')

function openReasonAction(row: MailRegisterVO, mode: 'return' | 'cancel'): void {
  if (!hasPermission(PERM.action)) {
    ElMessage.warning('当前用户没有执行邮件快递流转操作的权限')
    return
  }
  reasonMode.value = mode
  reasonRow.value = row
  reasonText.value = ''
  reasonVisible.value = true
}

async function submitReasonAction(): Promise<void> {
  if (reasonSubmitting.value) return
  const row = reasonRow.value
  if (!row) return
  const reason = reasonText.value.trim()
  if (reason.length > 1000) {
    ElMessage.warning('原因不能超过 1000 个字符')
    return
  }
  reasonSubmitting.value = true
  try {
    if (reasonMode.value === 'return') {
      await returnMail(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('邮件已退回')
    } else {
      await cancelMail(row.id, companyKey.value, { reason: reason || null })
      ElMessage.success('邮件已取消')
    }
    reasonVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reasonSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 交接登记

interface HandoverFormModel {
  handoverType: string
  fromPersonId: string
  fromPersonName: string
  toPersonId: string
  toPersonName: string
  handoverAt: string
  handoverLocationId: string
  signatureFileRelationId: string
  handoverRemark: string
}

const handoverVisible = ref(false)
const handoverSubmitting = ref(false)
const handoverRow = ref<MailRegisterVO | null>(null)
const handoverFormRef = ref<FormInstance>()

const handoverForm = reactive<HandoverFormModel>({
  handoverType: 'RECEIVE',
  fromPersonId: '',
  fromPersonName: '',
  toPersonId: '',
  toPersonName: '',
  handoverAt: '',
  handoverLocationId: '',
  signatureFileRelationId: '',
  handoverRemark: ''
})

const handoverRules: FormRules = {
  handoverType: [{ required: true, message: '请选择交接类型', trigger: 'change' }],
  fromPersonId: [{ validator: numericIdValidator('交出人ID', false), trigger: 'blur' }],
  toPersonId: [{ validator: numericIdValidator('接收人ID', false), trigger: 'blur' }],
  toPersonName: [
    { required: true, message: '请输入接收人姓名', trigger: 'blur' },
    { max: 128, message: '接收人姓名不能超过 128 个字符', trigger: 'blur' }
  ],
  handoverLocationId: [{ validator: numericIdValidator('交接地点ID', false), trigger: 'blur' }],
  signatureFileRelationId: [{ validator: numericIdValidator('签收附件ID', false), trigger: 'blur' }],
  handoverRemark: [{ max: 1000, message: '交接备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function openHandover(row: MailRegisterVO): Promise<void> {
  if (!hasPermission(PERM.handover)) {
    ElMessage.warning('当前用户没有登记邮件交接的权限')
    return
  }
  if (row.mailStatus === 'CANCELLED') {
    ElMessage.warning('已取消的邮件不能登记交接')
    return
  }
  handoverRow.value = row
  Object.assign(handoverForm, {
    handoverType: 'RECEIVE',
    fromPersonId: '',
    fromPersonName: '',
    toPersonId: '',
    toPersonName: '',
    handoverAt: '',
    handoverLocationId: '',
    signatureFileRelationId: '',
    handoverRemark: ''
  })
  handoverVisible.value = true
  await nextTick()
  handoverFormRef.value?.clearValidate()
}

async function submitHandover(): Promise<void> {
  if (handoverSubmitting.value) return
  const row = handoverRow.value
  if (!row) return
  const instance = handoverFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司信息，无法登记交接')
    return
  }
  const payload: MailHandoverPayload = {
    handoverType: handoverForm.handoverType,
    fromPersonId: handoverForm.fromPersonId.trim() || null,
    fromPersonName: handoverForm.fromPersonName.trim() || null,
    toPersonId: handoverForm.toPersonId.trim() || null,
    toPersonName: handoverForm.toPersonName.trim(),
    handoverAt: handoverForm.handoverAt || null,
    handoverLocationId: handoverForm.handoverLocationId.trim() || null,
    signatureFileRelationId: handoverForm.signatureFileRelationId.trim() || null,
    handoverRemark: handoverForm.handoverRemark.trim() || null
  }
  handoverSubmitting.value = true
  try {
    await addMailHandover(row.id, companyKey.value, payload)
    ElMessage.success('交接记录已登记')
    handoverVisible.value = false
    void getList()
    await reloadDetailHandovers(row.id)
    if (detailVisible.value && detail.value?.id === row.id) {
      try {
        const refreshed = await getMail(row.id, companyKey.value)
        if (detail.value?.id === row.id) detail.value = refreshed
      } catch {
        // 详情刷新失败不阻断交接成功提示
      }
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    handoverSubmitting.value = false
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
  detailHandovers.value = []
  formLoadSeq += 1
  formVisible.value = false
  formLoading.value = false
  reasonVisible.value = false
  reasonRow.value = null
  handoverVisible.value = false
  handoverRow.value = null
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
  <div class="mail-page app-container">

    <el-card shadow="never" class="mail-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="邮件类型">
          <el-select v-model="query.mailType" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in MAIL_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="邮件状态">
          <el-select v-model="query.mailStatus" clearable placeholder="全部" style="width: 120px">
            <el-option
              v-for="item in MAIL_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="邮件类别">
          <el-select v-model="query.mailCategory" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in MAIL_CATEGORY_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="收件人">
          <GadRefInput v-model="query.recipientEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择收件人" style="width: 130px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="64"
            placeholder="邮件编号 / 单号 / 收件人"
            style="width: 190px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="登记时间">
          <el-date-picker
            v-model="query.dateFrom"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="开始时间"
            style="width: 175px"
          />
          <span class="mail-page__range-sep">至</span>
          <el-date-picker
            v-model="query.dateTo"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="结束时间"
            style="width: 175px"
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
        <div class="mail-page__toolbar">
          <span class="mail-page__title">邮件快递</span>
          <div class="mail-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              登记邮件
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无邮件记录">
        <el-table-column label="邮件编号" prop="mailNo" min-width="145" show-overflow-tooltip />
        <el-table-column label="邮件类型" width="95" align="center">
          <template #default="{ row }">
            {{ mailTypeLabel(row.mailType) }}
          </template>
        </el-table-column>
        <el-table-column label="邮件类别" width="85" align="center">
          <template #default="{ row }">
            {{ mailCategoryLabel(row.mailCategory) }}
          </template>
        </el-table-column>
        <el-table-column label="快递单号" prop="trackingNo" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.trackingNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="收件人" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.recipientName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="mailStatusTagType(row.mailStatus)" size="small">
              {{ mailStatusLabel(row.mailStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="签收时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.receivedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="登记时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="380" fixed="right">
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
              v-if="hasPermission(PERM.edit) && row.mailStatus === 'REGISTERED'"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && row.mailStatus === 'REGISTERED'"
              link
              type="success"
              size="small"
              @click="handleReceive(row)"
            >
              签收
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && row.mailStatus === 'RECEIVED'"
              link
              type="warning"
              size="small"
              @click="handleNotify(row)"
            >
              通知
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && row.mailStatus === 'NOTIFIED'"
              link
              type="success"
              size="small"
              @click="handlePickup(row)"
            >
              取件
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && (row.mailStatus === 'NOTIFIED' || row.mailStatus === 'PICKED_UP')"
              link
              type="success"
              size="small"
              @click="handleDeliver(row)"
            >
              送达
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && MAIL_RETURNABLE_STATUSES.includes(row.mailStatus ?? '')"
              link
              type="warning"
              size="small"
              @click="openReasonAction(row, 'return')"
            >
              退回
            </el-button>
            <el-button
              v-if="hasPermission(PERM.action) && MAIL_CANCELLABLE_STATUSES.includes(row.mailStatus ?? '')"
              link
              type="danger"
              size="small"
              @click="openReasonAction(row, 'cancel')"
            >
              取消
            </el-button>
            <el-button
              v-if="hasPermission(PERM.handover) && row.mailStatus !== 'CANCELLED'"
              link
              type="primary"
              size="small"
              @click="openHandover(row)"
            >
              交接
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="mail-page__pagination">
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
      :title="formMode === 'edit' ? '编辑邮件快递' : '登记邮件快递'"
      size="680px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="mail-form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="mail-form__alert"
          title="登记后状态为「已登记」，仅已登记状态允许修改；邮件类别默认包裹，数量默认 1。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
          <el-form-item label="邮件类型" prop="mailType">
            <el-radio-group v-model="form.mailType">
              <el-radio v-for="item in MAIL_TYPE_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="邮件类别">
            <el-select v-model="form.mailCategory" style="width: 180px">
              <el-option
                v-for="item in MAIL_CATEGORY_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="快递单号" prop="trackingNo">
            <el-input v-model="form.trackingNo" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="快递公司" prop="courierCompany">
            <el-input v-model="form.courierCompany" maxlength="128" placeholder="选填" />
          </el-form-item>
          <el-form-item label="寄件人" prop="senderName">
            <el-input v-model="form.senderName" maxlength="128" placeholder="选填" style="width: 260px" />
          </el-form-item>
          <el-form-item label="寄件单位" prop="senderCompany">
            <el-input v-model="form.senderCompany" maxlength="128" placeholder="选填" style="width: 320px" />
          </el-form-item>
          <el-form-item label="寄件联系方式" prop="senderContact">
            <el-input v-model="form.senderContact" maxlength="64" placeholder="选填" style="width: 260px" />
          </el-form-item>
          <el-form-item label="收件人姓名" prop="recipientName">
            <el-input v-model="form.recipientName" maxlength="128" placeholder="请输入收件人姓名" />
          </el-form-item>
          <el-form-item label="收件人" prop="recipientEmployeeId">
            <GadRefInput v-model="form.recipientEmployeeId" kind="employee" :company-id="companyKey" clearable placeholder="请选择收件人" style="width: 260px" />
          </el-form-item>
          <el-form-item label="收件部门" prop="recipientDepartmentId">
            <GadRefInput v-model="form.recipientDepartmentId" kind="department" :company-id="companyKey" clearable placeholder="请选择收件部门" style="width: 260px" />
          </el-form-item>
          <el-form-item label="收件人手机号" prop="recipientMobile">
            <el-input v-model="form.recipientMobile" maxlength="64" placeholder="选填" style="width: 260px" />
          </el-form-item>
          <el-form-item label="收件地点" prop="receivedLocationId">
            <GadRefInput v-model="form.receivedLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择收件地点" style="width: 260px" />
          </el-form-item>
          <el-form-item label="收件时间">
            <el-date-picker
              v-model="form.receivedAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="寄件时间">
            <el-date-picker
              v-model="form.sentAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="邮件数量">
            <el-input-number
              v-model="form.mailQuantity"
              :min="1"
              :step="1"
              :precision="0"
              controls-position="right"
              style="width: 150px"
            />
          </el-form-item>
          <el-form-item label="邮件说明" prop="mailDescription">
            <el-input
              v-model="form.mailDescription"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="选填，邮件内容说明"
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
        <div class="mail-form__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '登记邮件' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-drawer v-model="detailVisible" title="邮件快递详情" size="760px" append-to-body>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="mail-detail__header">
            <h4 class="mail-detail__title">基本信息</h4>
            <el-button
              v-if="hasPermission(PERM.handover) && detail.mailStatus !== 'CANCELLED'"
              type="primary"
              size="small"
              @click="openHandover(detail)"
            >
              新增交接记录
            </el-button>
          </div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="邮件编号">
              {{ detail.mailNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="mailStatusTagType(detail.mailStatus)" size="small">
                {{ mailStatusLabel(detail.mailStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="邮件类型">
              {{ mailTypeLabel(detail.mailType) }}
            </el-descriptions-item>
            <el-descriptions-item label="邮件类别">
              {{ mailCategoryLabel(detail.mailCategory) }}
            </el-descriptions-item>
            <el-descriptions-item label="快递单号">
              {{ detail.trackingNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="快递公司">
              {{ detail.courierCompany || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="寄件人">
              {{ detail.senderName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="寄件单位">
              {{ detail.senderCompany || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="寄件联系方式">
              {{ detail.senderContact || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="邮件数量">
              {{ detail.mailQuantity ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收件人">
              {{ detail.recipientName || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收件人">
              <GadRefLabel kind="employee" :value="detail.recipientEmployeeId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="收件部门">
              <GadRefLabel kind="department" :value="detail.recipientDepartmentId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="收件人手机号">
              {{ detail.recipientMobile || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="收件地点">
              <GadRefLabel kind="location" :value="detail.receivedLocationId" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="收件时间">
              {{ formatDateTime(detail.receivedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="寄件时间">
              {{ formatDateTime(detail.sentAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="通知时间">
              {{ formatDateTime(detail.notifiedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="取件时间">
              {{ formatDateTime(detail.pickedUpAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="登记人">
              <GadRefLabel kind="person" :value="detail.registeredBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="登记时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="邮件说明" :span="2">
              {{ detail.mailDescription || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              {{ detail.remark || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <div class="mail-detail__section">
            <h4 class="mail-detail__title">交接记录</h4>
            <el-table :data="detailHandovers" border size="small" empty-text="暂无交接记录">
              <el-table-column label="交接类型" width="90" align="center">
                <template #default="{ row }">
                  {{ mailHandoverTypeLabel(row.handoverType) }}
                </template>
              </el-table-column>
              <el-table-column label="交出人" min-width="110" show-overflow-tooltip>
                <template #default="{ row }">
                  <template v-if="row.fromPersonName">{{ row.fromPersonName }}</template><GadRefLabel v-else kind="person" :value="row.fromPersonId" :company-id="companyKey" />
                </template>
              </el-table-column>
              <el-table-column label="接收人" min-width="110" show-overflow-tooltip>
                <template #default="{ row }">
                  <template v-if="row.toPersonName">{{ row.toPersonName }}</template><GadRefLabel v-else kind="person" :value="row.toPersonId" :company-id="companyKey" />
                </template>
              </el-table-column>
              <el-table-column label="交接时间" width="160">
                <template #default="{ row }">
                  {{ formatDateTime(row.handoverAt) }}
                </template>
              </el-table-column>
              <el-table-column label="交接地点" width="100" align="center">
                <template #default="{ row }">
                  <GadRefLabel kind="location" :value="row.handoverLocationId" :company-id="companyKey" />
                </template>
              </el-table-column>
              <el-table-column label="备注" prop="handoverRemark" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.handoverRemark || '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="reasonVisible"
      :title="reasonMode === 'return' ? '退回邮件快递' : '取消邮件快递'"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="mail-dialog__tip">
        邮件编号：{{ reasonRow?.mailNo || '—' }}（状态：{{ mailStatusLabel(reasonRow?.mailStatus) }}）
      </p>
      <el-form label-width="80px" @submit.prevent>
        <el-form-item label="原因">
          <el-input
            v-model="reasonText"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            :placeholder="reasonMode === 'return' ? '选填，退回原因' : '选填，取消原因'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reasonVisible = false">取 消</el-button>
        <el-button
          :type="reasonMode === 'return' ? 'warning' : 'danger'"
          :loading="reasonSubmitting"
          @click="submitReasonAction"
        >
          {{ reasonMode === 'return' ? '确认退回' : '确认取消' }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="handoverVisible"
      title="邮件交接登记"
      width="600px"
      append-to-body
      :close-on-click-modal="false"
    >
      <p class="mail-dialog__tip">
        邮件编号：{{ handoverRow?.mailNo || '—' }}（收件人：{{ handoverRow?.recipientName || '—' }}）
      </p>
      <el-form ref="handoverFormRef" :model="handoverForm" :rules="handoverRules" label-width="105px">
        <el-form-item label="交接类型" prop="handoverType">
          <el-select v-model="handoverForm.handoverType" style="width: 200px">
            <el-option
              v-for="item in MAIL_HANDOVER_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="交出人" prop="fromPersonId">
          <GadRefInput v-model="handoverForm.fromPersonId" kind="user" :company-id="companyKey" clearable placeholder="请选择交出人" style="width: 240px" />
        </el-form-item>
        <el-form-item label="交出人姓名">
          <el-input v-model="handoverForm.fromPersonName" maxlength="128" placeholder="选填，默认当前操作人" style="width: 240px" />
        </el-form-item>
        <el-form-item label="接收人" prop="toPersonId">
          <GadRefInput v-model="handoverForm.toPersonId" kind="user" :company-id="companyKey" clearable placeholder="请选择接收人" style="width: 240px" />
        </el-form-item>
        <el-form-item label="接收人姓名" prop="toPersonName">
          <el-input v-model="handoverForm.toPersonName" maxlength="128" placeholder="请输入接收人姓名" style="width: 240px" />
        </el-form-item>
        <el-form-item label="交接时间">
          <el-date-picker
            v-model="handoverForm.handoverAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="留空默认当前时间"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="交接地点" prop="handoverLocationId">
          <GadRefInput v-model="handoverForm.handoverLocationId" kind="location" domain-code="OFFICE" :company-id="companyKey" clearable placeholder="请选择交接地点" style="width: 240px" />
        </el-form-item>
        <el-form-item label="签收附件ID" prop="signatureFileRelationId">
          <el-input
            v-model="handoverForm.signatureFileRelationId"
            maxlength="19"
            placeholder="选填，文件关系ID"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="交接备注" prop="handoverRemark">
          <el-input
            v-model="handoverForm.handoverRemark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handoverVisible = false">取 消</el-button>
        <el-button type="primary" :loading="handoverSubmitting" @click="submitHandover">
          保存交接记录
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mail-page__alert {
  margin-bottom: 12px;
}

.mail-page__filter {
  margin-bottom: 12px;
}

.mail-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.mail-page__range-sep {
  margin: 0 6px;
  color: var(--el-text-color-secondary);
}

.mail-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.mail-page__title {
  font-size: 15px;
  font-weight: 600;
}

.mail-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.mail-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.mail-form {
  padding: 0 12px;
}

.mail-form__alert {
  margin-bottom: 12px;
}

.mail-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.mail-detail__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.mail-detail__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.mail-detail__section {
  margin-top: 16px;
}

.mail-detail__section .mail-detail__title {
  margin-bottom: 8px;
}

.mail-dialog__tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
