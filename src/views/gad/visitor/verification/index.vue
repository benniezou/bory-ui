<script setup name="GadVisitorVerification" lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'

import { listVerifications, matchVisitor, verifyVisitor } from '@/api/gad/visitor/verification'
import type {
  Id,
  VisitorCategory,
  VisitorDocType,
  VisitorVerificationGuest,
  VisitorVerificationMatchResult,
  VisitorVerificationVO,
  VisitorVerificationVerifyPayload,
  VisitorVerificationVerifyResult,
  VisitorVerifyChannel
} from '@/types/gad/visitor/verification'
import {
  VISITOR_CATEGORY_LABELS,
  VISITOR_DOC_TYPE_LABELS,
  VISITOR_VERIFY_CHANNEL_LABELS,
  docTypeLabel,
  profileStatusLabel,
  sourceTypeLabel,
  visitorCategoryLabel
} from '@/types/gad/visitor/verification'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-05.1.5 访客身份核验页（menuDir = verification）。
 *
 * 口径（与后端 `/gad/visitor/verification` 合同一致）：
 * - 候选列表为已确认来访单，带 guests 概要（手机号已脱敏）；
 * - 「匹配档案」按证件类型+证件号匹配，matched=false 提示将新建档案；
 *   matched=true 且 restricted=true 时明确提示限制名单禁止入厂，并禁用确认核验；
 * - 「确认核验建档」允许未匹配直接提交，结果 created=true 新建档 / false 复用档案，
 *   成功后展示访客编号与脱敏证件号/手机号并刷新候选列表；
 * - 匹配结果随证件类型/证件号变更即时失效，避免用旧匹配结果确认核验。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:visitor:verification:list',
  query: 'gad:visitor:verification:query',
  match: 'gad:visitor:verification:match',
  verify: 'gad:visitor:verification:verify'
} as const

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

/** 随行人员概要：姓名逗号连接，空则 — */
function guestsSummary(guests?: VisitorVerificationGuest[]): string {
  if (!guests || guests.length === 0) return '—'
  const names = guests
    .map((guest: VisitorVerificationGuest) => (guest.guestName ?? '').trim())
    .filter((name: string) => name !== '')
  return names.length > 0 ? names.join('，') : '—'
}

function guestOptionLabel(guest: VisitorVerificationGuest): string {
  const seq = guest.guestSequence ?? '—'
  return `${guest.guestName ?? '—'}（序号 ${seq}）`
}

function canOpenVerify(): boolean {
  return checkPermi([PERM.verify]) || checkPermi([PERM.match])
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<VisitorVerificationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  dateRange: null as [string, string] | null
})

/** 竞态守卫：翻页 / 切条件时旧请求回包一律丢弃 */
let listRequestSeq = 0

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法查询核验候选')
    return
  }
  if (!checkPermi([PERM.list])) {
    ElMessage.warning('当前用户没有访客核验查询权限')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listVerifications({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      dateFrom: query.dateRange?.[0],
      dateTo: query.dateRange?.[1]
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
  query.keyword = ''
  query.dateRange = null
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 核验对话框

interface VerifyFormState {
  docType: VisitorDocType
  docNo: string
  visitorName: string
  unitName: string
  visitorCategory: VisitorCategory
  mobile: string
  verifyChannel: VisitorVerifyChannel
  appointmentGuestId: Id
  remark: string
}

const verifyVisible = ref(false)
const verifyTarget = ref<VisitorVerificationVO | null>(null)
const matchResult = ref<VisitorVerificationMatchResult | null>(null)
const matching = ref(false)
const verifying = ref(false)
const verifyFormRef = ref<FormInstance>()

const verifyForm = reactive<VerifyFormState>({
  docType: 'ID_CARD',
  docNo: '',
  visitorName: '',
  unitName: '',
  visitorCategory: 'OTHER',
  mobile: '',
  verifyChannel: 'MANUAL',
  appointmentGuestId: '',
  remark: ''
})

const verifyRules = reactive<FormRules>({
  docNo: [{ required: true, message: '请输入证件号', trigger: 'blur' }],
  visitorName: [{ required: true, message: '请输入访客姓名', trigger: 'blur' }]
})

/** 证件信息变更后旧匹配结果失效，避免误用 */
watch(
  () => [verifyForm.docType, verifyForm.docNo],
  () => {
    if (matchResult.value !== null) {
      matchResult.value = null
    }
  }
)

function openVerify(row: VisitorVerificationVO): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法进行身份核验')
    return
  }
  if (!canOpenVerify()) {
    ElMessage.warning('当前用户没有身份核验权限')
    return
  }
  verifyTarget.value = row
  matchResult.value = null
  Object.assign(verifyForm, {
    docType: 'ID_CARD' as VisitorDocType,
    docNo: '',
    visitorName: row.visitorName ?? '',
    unitName: row.visitorOrgName ?? '',
    visitorCategory: 'OTHER' as VisitorCategory,
    mobile: '',
    verifyChannel: 'MANUAL' as VisitorVerifyChannel,
    appointmentGuestId: '',
    remark: ''
  })
  verifyVisible.value = true
}

async function handleMatch(): Promise<void> {
  if (matching.value || verifying.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法匹配档案')
    return
  }
  if (!checkPermi([PERM.match])) {
    ElMessage.warning('当前用户没有档案匹配权限')
    return
  }
  const docNo = verifyForm.docNo.trim()
  if (docNo === '') {
    ElMessage.warning('请先输入证件号再匹配档案')
    return
  }
  matching.value = true
  try {
    const result = await matchVisitor({
      companyId: companyKey.value,
      docType: verifyForm.docType,
      docNo
    })
    matchResult.value = result
  } catch (error) {
    matchResult.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    matching.value = false
  }
}

async function handleVerifySubmit(): Promise<void> {
  if (verifying.value || matching.value) return
  const target = verifyTarget.value
  if (!target) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法确认核验')
    return
  }
  if (!checkPermi([PERM.verify])) {
    ElMessage.warning('当前用户没有确认核验权限')
    return
  }
  const formEl = verifyFormRef.value
  if (formEl) {
    const valid = await formEl.validate().catch(() => false)
    if (!valid) return
  }
  if (verifyForm.docNo.trim() === '') {
    ElMessage.warning('请输入证件号')
    return
  }
  if (verifyForm.visitorName.trim() === '') {
    ElMessage.warning('请输入访客姓名')
    return
  }
  if (matchResult.value?.restricted === true) {
    ElMessage.error('该访客在限制名单中，禁止入厂')
    return
  }
  verifying.value = true
  try {
    const payload: VisitorVerificationVerifyPayload = {
      companyId: companyKey.value,
      appointmentId: target.id,
      appointmentGuestId: verifyForm.appointmentGuestId || undefined,
      docType: verifyForm.docType,
      docNo: verifyForm.docNo.trim(),
      visitorName: verifyForm.visitorName.trim(),
      unitName: verifyForm.unitName.trim() || undefined,
      visitorCategory: verifyForm.visitorCategory,
      mobile: verifyForm.mobile.trim() || undefined,
      verifyChannel: verifyForm.verifyChannel,
      remark: verifyForm.remark.trim() || undefined
    }
    const result: VisitorVerificationVerifyResult = await verifyVisitor(payload)
    verifyVisible.value = false
    ElMessage.success('身份核验已完成')
    const summary = `${result.created ? '新建访客档案' : '复用既有访客档案'}；访客编号：${result.visitorCode || '—'}；证件号（脱敏）：${result.maskedDocNo || '—'}；手机号（脱敏）：${result.maskedMobile || '—'}`
    await ElMessageBox.alert(summary, result.created ? '核验建档成功（新建档）' : '核验建档成功（复用档案）', {
      confirmButtonText: '知道了',
      type: result.created ? 'success' : 'info'
    }).catch(() => undefined)
    await getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    verifying.value = false
  }
}

// ---------------------------------------------------------------- 生命周期

watch(companyKey, (value: string, previous: string) => {
  if (value !== previous) {
    query.pageNum = 1
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="app-container visitor-verification">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="vv__alert"
      title="身份核验面向已确认来访单：可先匹配档案再确认核验建档，未匹配也可直接核验。"
      description="同一证件号命中既有档案时复用档案，未命中时新建访客档案；命中限制名单的访客禁止入厂。"
    />
    <el-alert
      v-if="companyKey === ''"
      type="error"
      :closable="false"
      show-icon
      class="vv__alert"
      title="缺少公司上下文（companyId），本页查询与写入均不可用"
    />

    <el-card shadow="never" class="vv__search">
      <el-form :inline="true" :model="query" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            placeholder="来访单号 / 访客 / 单位"
            style="width: 200px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="到访日期">
          <el-date-picker
            v-model="query.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">查询</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="vv__table">
      <div class="vv__toolbar">
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>
      <el-table v-loading="loading" :data="rows" row-key="id" border>
        <el-table-column prop="appointmentNo" label="来访单号" min-width="150" show-overflow-tooltip />
        <el-table-column label="来源" width="90" align="center">
          <template #default="scope">
            <el-tag size="small" type="info">{{ sourceTypeLabel(scope.row.sourceType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="visitSubject" label="来访事由" min-width="160" show-overflow-tooltip />
        <el-table-column prop="visitorName" label="访客姓名" width="110" show-overflow-tooltip />
        <el-table-column prop="visitorOrgName" label="访客单位" min-width="150" show-overflow-tooltip />
        <el-table-column label="人数" width="70" align="center">
          <template #default="scope">{{ scope.row.visitorCount ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="预计到达" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.expectedArrivalAt) }}</template>
        </el-table-column>
        <el-table-column label="预计离开" width="160">
          <template #default="scope">{{ formatDateTime(scope.row.expectedLeaveAt) }}</template>
        </el-table-column>
        <el-table-column label="随行人员" min-width="160" show-overflow-tooltip>
          <template #default="scope">{{ guestsSummary(scope.row.guests) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right" align="center">
          <template #default="scope">
            <el-button
              v-if="canOpenVerify()"
              link
              type="primary"
              @click="openVerify(scope.row)"
            >
              身份核验
            </el-button>
            <span v-else class="vv__muted">—</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" description="暂无待核验的已确认来访单" />
        </template>
      </el-table>
      <el-pagination
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="vv__pagination"
        @size-change="(size: number) => { query.pageSize = size; query.pageNum = 1; getList() }"
        @current-change="(page: number) => { query.pageNum = page; getList() }"
      />
    </el-card>

    <!-- 身份核验对话框 -->
    <el-dialog v-model="verifyVisible" title="身份核验" width="880px" destroy-on-close>
      <template v-if="verifyTarget">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="来访单号">{{ verifyTarget.appointmentNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源">{{ sourceTypeLabel(verifyTarget.sourceType) }}</el-descriptions-item>
          <el-descriptions-item label="来访事由" :span="2">{{ verifyTarget.visitSubject || '—' }}</el-descriptions-item>
          <el-descriptions-item label="访客姓名">{{ verifyTarget.visitorName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="访客单位">{{ verifyTarget.visitorOrgName || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来访人数">{{ verifyTarget.visitorCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="接待人 / 部门">
            {{ verifyTarget.hostEmployeeId || '—' }} / {{ verifyTarget.hostDeptId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="预计到达">{{ formatDateTime(verifyTarget.expectedArrivalAt) }}</el-descriptions-item>
          <el-descriptions-item label="预计离开">{{ formatDateTime(verifyTarget.expectedLeaveAt) }}</el-descriptions-item>
        </el-descriptions>

        <div class="vv__section-title">预约人员</div>
        <el-table :data="verifyTarget.guests || []" border size="small">
          <el-table-column label="序号" width="70" align="center">
            <template #default="scope">{{ scope.row.guestSequence ?? '—' }}</template>
          </el-table-column>
          <el-table-column prop="guestName" label="姓名" min-width="100" show-overflow-tooltip />
          <el-table-column prop="mobileMasked" label="手机号（脱敏）" width="140" />
          <el-table-column prop="organizationName" label="单位" min-width="140" show-overflow-tooltip />
          <el-table-column label="证件类型" width="110">
            <template #default="scope">{{ docTypeLabel(scope.row.identityType) }}</template>
          </el-table-column>
          <el-table-column label="主要联系人" width="100" align="center">
            <template #default="scope">
              <el-tag v-if="scope.row.isPrimaryContact" type="success" size="small">是</el-tag>
              <el-tag v-else type="info" size="small">否</el-tag>
            </template>
          </el-table-column>
          <template #empty>
            <span class="vv__muted">该来访单未登记预约人员</span>
          </template>
        </el-table>

        <div class="vv__section-title">核验信息</div>
        <el-form ref="verifyFormRef" :model="verifyForm" :rules="verifyRules" label-width="100px">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="证件类型" prop="docType">
                <el-select v-model="verifyForm.docType" style="width: 100%">
                  <el-option
                    v-for="(label, value) in VISITOR_DOC_TYPE_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="证件号" prop="docNo">
                <el-input v-model="verifyForm.docNo" clearable maxlength="64" placeholder="请输入证件号码" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="访客姓名" prop="visitorName">
                <el-input v-model="verifyForm.visitorName" clearable maxlength="64" placeholder="与证件一致" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="单位">
                <el-input v-model="verifyForm.unitName" clearable maxlength="128" placeholder="访客所属单位（选填）" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="访客分类" prop="visitorCategory">
                <el-select v-model="verifyForm.visitorCategory" style="width: 100%">
                  <el-option
                    v-for="(label, value) in VISITOR_CATEGORY_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="手机号">
                <el-input v-model="verifyForm.mobile" clearable maxlength="32" placeholder="访客手机号（选填）" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="核验渠道" prop="verifyChannel">
                <el-select v-model="verifyForm.verifyChannel" style="width: 100%">
                  <el-option
                    v-for="(label, value) in VISITOR_VERIFY_CHANNEL_LABELS"
                    :key="value"
                    :label="label"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="关联人员">
                <el-select
                  v-model="verifyForm.appointmentGuestId"
                  clearable
                  filterable
                  placeholder="选择预约人员（可空）"
                  style="width: 100%"
                >
                  <el-option
                    v-for="guest in verifyTarget.guests || []"
                    :key="guest.id"
                    :label="guestOptionLabel(guest)"
                    :value="guest.id"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-form-item label="备注">
            <el-input v-model="verifyForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
          </el-form-item>
        </el-form>

        <template v-if="matchResult">
          <div class="vv__section-title">匹配结果</div>
          <el-alert
            v-if="!matchResult.matched"
            type="warning"
            :closable="false"
            show-icon
            title="未命中访客档案，确认核验将新建访客档案"
          />
          <template v-else>
            <el-alert
              v-if="matchResult.restricted"
              type="error"
              :closable="false"
              show-icon
              class="vv__restricted"
              title="该访客在限制名单中，禁止入厂"
            />
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="访客姓名">{{ matchResult.visitorName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="访客编号">{{ matchResult.visitorCode || '—' }}</el-descriptions-item>
              <el-descriptions-item label="单位">{{ matchResult.unitName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="访客分类">{{ visitorCategoryLabel(matchResult.visitorCategory) }}</el-descriptions-item>
              <el-descriptions-item label="档案状态">{{ profileStatusLabel(matchResult.visitorStatus) }}</el-descriptions-item>
              <el-descriptions-item label="证件号（脱敏）">{{ matchResult.maskedDocNo || '—' }}</el-descriptions-item>
              <el-descriptions-item label="手机号（脱敏）" :span="2">{{ matchResult.maskedMobile || '—' }}</el-descriptions-item>
            </el-descriptions>
          </template>
        </template>
      </template>
      <template #footer>
        <el-button @click="verifyVisible = false">取消</el-button>
        <el-button
          v-if="checkPermi([PERM.match])"
          :loading="matching"
          :disabled="verifying"
          @click="handleMatch"
        >
          匹配档案
        </el-button>
        <el-button
          v-if="checkPermi([PERM.verify])"
          type="primary"
          :loading="verifying"
          :disabled="matching || matchResult?.restricted === true"
          @click="handleVerifySubmit"
        >
          确认核验建档
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.visitor-verification {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vv__search :deep(.el-form-item) {
  margin-bottom: 0;
}

.vv__toolbar {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 10px;
}

.vv__pagination {
  margin-top: 10px;
  justify-content: flex-end;
}

.vv__section-title {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vv__restricted {
  margin-bottom: 8px;
}

.vv__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
