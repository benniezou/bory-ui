<script setup lang="ts" name="HrmEmployeeDetail">
/**
 * HRM 员工聚合详情
 *
 * 后端未提供员工详情聚合端点（不存在 getEmployeeDetail），本页以 getEmployee + 各域 list（employeeId 过滤）
 * 组装 6 个只读页签：扩展 / 任职 / 合同 / 技能 / 附件 / 班组。
 * - 任职页签纯只读（任职写入口径为人事异动单审批+执行）
 * - 页签内「新增」仅对具备 add api 的域开放（contract / skill / attachment / teamAssignment / extension）
 * - 严禁出现登录账号相关字段（HRM 人员无账号）
 */
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import type {
  HrmAssignment,
  HrmAttachment,
  HrmAttachmentSaveDTO,
  HrmContract,
  HrmContractSaveDTO,
  HrmEmployeeVo,
  HrmExtension,
  HrmExtensionSaveDTO,
  HrmSkill,
  HrmSkillSaveDTO,
  HrmTeamAssignment,
  HrmTeamAssignmentSaveDTO
} from '@/types/api/hrm'
import { getEmployee } from '@/api/hrm/employee'
import { getEmployeeExtension, saveEmployeeExtension } from '@/api/hrm/employeeExtension'
import { listAssignment } from '@/api/hrm/assignment'
import { addContract, listContract } from '@/api/hrm/contract'
import { addSkill, listSkill } from '@/api/hrm/skill'
import { addAttachment, listAttachment } from '@/api/hrm/attachment'
import { addTeamAssignment, listTeamAssignment } from '@/api/hrm/teamAssignment'
import { maskBankAccount } from '../utils'
import EmploymentSelect from '../components/EmploymentSelect.vue'

const { proxy } = getCurrentInstance() as any
const route = useRoute()
const router = useRouter()

const employeeId = computed(() => (route.query.id ? String(route.query.id) : ''))

/* ==================== 员工头信息 ==================== */

const employee = ref<HrmEmployeeVo | null>(null)
const loading = ref(false)

function loadEmployee() {
  if (!employeeId.value) return
  loading.value = true
  getEmployee(employeeId.value)
    .then((res) => {
      employee.value = res.data || null
    })
    .finally(() => {
      loading.value = false
    })
}

const PERSON_CATEGORIES: Record<string, string> = { EMPLOYEE: '正式员工', LABOR: '劳务人员' }
const GENDERS: Record<string, string> = { MALE: '男', FEMALE: '女', OTHER: '其他' }
const EMPLOYEE_STATUSES: Record<string, string> = { ACTIVE: '在职', INACTIVE: '停用' }

const personCategoryLabel = (v?: string | null) => (v ? PERSON_CATEGORIES[v] || v : '-')
const genderLabel = (v?: string | null) => (v ? GENDERS[v] || v : '-')
const employeeStatusLabel = (v?: string | null) => (v ? EMPLOYEE_STATUSES[v] || v : '-')

/* ==================== 公共选项 ==================== */

const ASSIGNMENT_TYPES = [
  { value: 'PRIMARY', label: '主岗' },
  { value: 'PART_TIME', label: '兼职' },
  { value: 'TEMPORARY', label: '临时' }
]
const ASSIGNMENT_STATUSES = [
  { value: 'ACTIVE', label: '生效中' },
  { value: 'CLOSED', label: '已结束' }
]
const CONTRACT_STATUSES = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SIGNED', label: '已签署' },
  { value: 'ACTIVE', label: '生效中' },
  { value: 'EXPIRED', label: '已到期' },
  { value: 'TERMINATED', label: '已终止' }
]
const SIGNING_PARTY_TYPES = [
  { value: 'PERSON', label: '个人' },
  { value: 'SUPPLIER', label: '供应商' }
]
const VERIFICATION_STATUSES = [
  { value: 'PENDING', label: '待核验' },
  { value: 'VERIFIED', label: '已核验' },
  { value: 'REJECTED', label: '已驳回' }
]
const SECURITY_LEVELS = [
  { value: 'PUBLIC', label: '公开' },
  { value: 'INTERNAL', label: '内部' },
  { value: 'PRIVATE', label: '私密' }
]

const labelOf = (options: Array<{ value: string; label: string }>, v?: string | null) =>
  (v ? options.find((o) => o.value === v)?.label || v : '-')

/* ==================== 页签懒加载 ==================== */

const activeTab = ref('extension')
const tabLoaded = reactive<Record<string, boolean>>({})

const assignments = ref<HrmAssignment[]>([])
const contracts = ref<HrmContract[]>([])
const skills = ref<HrmSkill[]>([])
const attachments = ref<HrmAttachment[]>([])
const teamAssignments = ref<HrmTeamAssignment[]>([])
const extensionRecord = ref<HrmExtension | null>(null)

const tabLoading = reactive<Record<string, boolean>>({})

function loadExtension() {
  if (!employeeId.value) return
  tabLoading.extension = true
  getEmployeeExtension(employeeId.value)
    .then((res) => {
      extensionRecord.value = res.data || null
      tabLoaded.extension = true
    })
    .finally(() => (tabLoading.extension = false))
}

function loadAssignments() {
  if (!employeeId.value) return
  tabLoading.assignment = true
  listAssignment({ pageNum: 1, pageSize: 100, employeeId: employeeId.value })
    .then((res) => {
      assignments.value = res.rows || []
      tabLoaded.assignment = true
    })
    .finally(() => (tabLoading.assignment = false))
}

function loadContracts() {
  if (!employeeId.value) return
  tabLoading.contract = true
  listContract({ pageNum: 1, pageSize: 100, employeeId: employeeId.value })
    .then((res) => {
      contracts.value = res.rows || []
      tabLoaded.contract = true
    })
    .finally(() => (tabLoading.contract = false))
}

function loadSkills() {
  if (!employeeId.value) return
  tabLoading.skill = true
  listSkill({ pageNum: 1, pageSize: 100, employeeId: employeeId.value })
    .then((res) => {
      skills.value = res.rows || []
      tabLoaded.skill = true
    })
    .finally(() => (tabLoading.skill = false))
}

function loadAttachments() {
  if (!employeeId.value) return
  tabLoading.attachment = true
  listAttachment({ pageNum: 1, pageSize: 100, employeeId: employeeId.value })
    .then((res) => {
      attachments.value = res.rows || []
      tabLoaded.attachment = true
    })
    .finally(() => (tabLoading.attachment = false))
}

function loadTeamAssignments() {
  if (!employeeId.value) return
  tabLoading.team = true
  listTeamAssignment({ pageNum: 1, pageSize: 100, employeeId: employeeId.value })
    .then((res) => {
      teamAssignments.value = res.rows || []
      tabLoaded.team = true
    })
    .finally(() => (tabLoading.team = false))
}

function loadTab(name: string) {
  if (tabLoaded[name]) return
  const loaders: Record<string, () => void> = {
    extension: loadExtension,
    assignment: loadAssignments,
    contract: loadContracts,
    skill: loadSkills,
    attachment: loadAttachments,
    team: loadTeamAssignments
  }
  loaders[name]?.()
}

watch(activeTab, (tab: string) => loadTab(tab))

/* ==================== 扩展信息编辑（upsert） ==================== */

const extDialogVisible = ref(false)
const extSubmitting = ref(false)
const extFormRef = ref<FormInstance>()
const originalBankAccount = ref<string | null>(null)

const extForm = reactive({
  educationLevel: '',
  graduateSchool: '',
  major: '',
  address: '',
  emergencyContact: '',
  emergencyPhone: '',
  bankAccountEncrypted: '',
  bankName: '',
  remark: ''
})

const extRules: FormRules = {
  graduateSchool: [{ max: 100, message: '毕业院校长度不能超过100个字符', trigger: 'blur' }],
  major: [{ max: 100, message: '专业长度不能超过100个字符', trigger: 'blur' }],
  address: [{ max: 255, message: '地址长度不能超过255个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

const bankHint = computed(() =>
  originalBankAccount.value
    ? '银行账号已存在，留空表示不修改；输入新值将整体覆盖。'
    : '当前未登记银行账号；V1 原样存储。'
)

function openExtEdit() {
  const data = extensionRecord.value
  extForm.educationLevel = data?.educationLevel || ''
  extForm.graduateSchool = data?.graduateSchool || ''
  extForm.major = data?.major || ''
  extForm.address = data?.address || ''
  extForm.emergencyContact = data?.emergencyContact || ''
  extForm.emergencyPhone = data?.emergencyPhone || ''
  extForm.bankAccountEncrypted = ''
  extForm.bankName = data?.bankName || ''
  extForm.remark = data?.remark || ''
  originalBankAccount.value = data?.bankAccountEncrypted || null
  extDialogVisible.value = true
}

function submitExtForm() {
  extFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    extSubmitting.value = true
    const bank = extForm.bankAccountEncrypted.trim() ? extForm.bankAccountEncrypted.trim() : originalBankAccount.value
    const payload: HrmExtensionSaveDTO = {
      employeeId: employeeId.value,
      educationLevel: extForm.educationLevel || null,
      graduateSchool: extForm.graduateSchool || null,
      major: extForm.major || null,
      address: extForm.address || null,
      emergencyContact: extForm.emergencyContact || null,
      emergencyPhone: extForm.emergencyPhone || null,
      bankAccountEncrypted: bank || null,
      bankName: extForm.bankName || null,
      remark: extForm.remark || null
    }
    saveEmployeeExtension(payload)
      .then(() => {
        proxy.$modal.msgSuccess('扩展信息已保存')
        extDialogVisible.value = false
        tabLoaded.extension = false
        loadExtension()
      })
      .finally(() => (extSubmitting.value = false))
  })
}

/* ==================== 合同新增 ==================== */

const contractDialogVisible = ref(false)
const contractSubmitting = ref(false)
const contractFormRef = ref<FormInstance>()

const contractForm = reactive({
  employmentId: null as string | null,
  contractType: '',
  signingPartyType: 'PERSON',
  signingPartyId: '',
  startDate: '',
  endDate: null as string | null,
  signedDate: null as string | null,
  contractStatus: 'DRAFT',
  renewalRemindDays: null as number | null
})

const contractRules: FormRules = {
  employmentId: [{ required: true, message: '用工关系不能为空', trigger: 'change' }],
  contractType: [
    { required: true, message: '合同类型不能为空', trigger: 'blur' },
    { max: 30, message: '合同类型长度不能超过30个字符', trigger: 'blur' }
  ],
  signingPartyType: [{ required: true, message: '签署方类型不能为空', trigger: 'change' }],
  startDate: [{ required: true, message: '开始日期不能为空', trigger: 'change' }]
}

function openContractCreate() {
  contractForm.employmentId = null
  contractForm.contractType = ''
  contractForm.signingPartyType = 'PERSON'
  contractForm.signingPartyId = ''
  contractForm.startDate = ''
  contractForm.endDate = null
  contractForm.signedDate = null
  contractForm.contractStatus = 'DRAFT'
  contractForm.renewalRemindDays = null
  proxy.resetForm('contractFormRef')
  contractDialogVisible.value = true
}

function submitContractForm() {
  contractFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    contractSubmitting.value = true
    const payload: HrmContractSaveDTO = {
      employeeId: employeeId.value,
      employmentId: contractForm.employmentId as string,
      contractType: contractForm.contractType.trim(),
      signingPartyType: contractForm.signingPartyType,
      signingPartyId: contractForm.signingPartyId || null,
      startDate: contractForm.startDate,
      endDate: contractForm.endDate || null,
      signedDate: contractForm.signedDate || null,
      contractStatus: contractForm.contractStatus,
      renewalRemindDays: contractForm.renewalRemindDays
    }
    addContract(payload)
      .then(() => {
        proxy.$modal.msgSuccess('劳动合同已新增')
        contractDialogVisible.value = false
        tabLoaded.contract = false
        loadContracts()
      })
      .finally(() => (contractSubmitting.value = false))
  })
}

/* ==================== 技能新增 ==================== */

const skillDialogVisible = ref(false)
const skillSubmitting = ref(false)
const skillFormRef = ref<FormInstance>()

const skillForm = reactive({
  skillCode: '',
  skillName: '',
  skillLevel: '',
  certificateNo: '',
  issueDate: null as string | null,
  expiryDate: null as string | null
})

const skillRules: FormRules = {
  skillCode: [
    { required: true, message: '技能编码不能为空', trigger: 'blur' },
    { max: 30, message: '技能编码长度不能超过30个字符', trigger: 'blur' }
  ],
  skillName: [
    { required: true, message: '技能名称不能为空', trigger: 'blur' },
    { max: 100, message: '技能名称长度不能超过100个字符', trigger: 'blur' }
  ],
  skillLevel: [{ max: 20, message: '技能等级长度不能超过20个字符', trigger: 'blur' }]
}

function openSkillCreate() {
  skillForm.skillCode = ''
  skillForm.skillName = ''
  skillForm.skillLevel = ''
  skillForm.certificateNo = ''
  skillForm.issueDate = null
  skillForm.expiryDate = null
  proxy.resetForm('skillFormRef')
  skillDialogVisible.value = true
}

function submitSkillForm() {
  skillFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    skillSubmitting.value = true
    const payload: HrmSkillSaveDTO = {
      employeeId: employeeId.value,
      skillCode: skillForm.skillCode.trim(),
      skillName: skillForm.skillName.trim(),
      skillLevel: skillForm.skillLevel || null,
      certificateNo: skillForm.certificateNo || null,
      issueDate: skillForm.issueDate || null,
      expiryDate: skillForm.expiryDate || null
    }
    addSkill(payload)
      .then(() => {
        proxy.$modal.msgSuccess('技能已新增（待核验）')
        skillDialogVisible.value = false
        tabLoaded.skill = false
        loadSkills()
      })
      .finally(() => (skillSubmitting.value = false))
  })
}

/* ==================== 附件登记 ==================== */

const attachDialogVisible = ref(false)
const attachSubmitting = ref(false)
const attachFormRef = ref<FormInstance>()

const attachForm = reactive({
  employmentId: null as string | null,
  attachmentType: '',
  fileName: '',
  filePath: '',
  fileSize: null as number | null,
  fileExtension: '',
  securityLevel: 'PRIVATE',
  remark: ''
})

const attachRules: FormRules = {
  attachmentType: [
    { required: true, message: '附件类型不能为空', trigger: 'blur' },
    { max: 30, message: '附件类型长度不能超过30个字符', trigger: 'blur' }
  ],
  fileName: [
    { required: true, message: '文件名不能为空', trigger: 'blur' },
    { max: 255, message: '文件名长度不能超过255个字符', trigger: 'blur' }
  ],
  filePath: [
    { required: true, message: '文件路径不能为空', trigger: 'blur' },
    { max: 1000, message: '文件路径长度不能超过1000个字符', trigger: 'blur' }
  ],
  fileExtension: [{ max: 20, message: '文件扩展名长度不能超过20个字符', trigger: 'blur' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

function openAttachCreate() {
  attachForm.employmentId = null
  attachForm.attachmentType = ''
  attachForm.fileName = ''
  attachForm.filePath = ''
  attachForm.fileSize = null
  attachForm.fileExtension = ''
  attachForm.securityLevel = 'PRIVATE'
  attachForm.remark = ''
  proxy.resetForm('attachFormRef')
  attachDialogVisible.value = true
}

function submitAttachForm() {
  attachFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    attachSubmitting.value = true
    const payload: HrmAttachmentSaveDTO = {
      employeeId: employeeId.value,
      employmentId: attachForm.employmentId || null,
      attachmentType: attachForm.attachmentType.trim(),
      fileName: attachForm.fileName.trim(),
      filePath: attachForm.filePath.trim(),
      fileSize: attachForm.fileSize,
      fileExtension: attachForm.fileExtension || null,
      securityLevel: attachForm.securityLevel,
      remark: attachForm.remark || null
    }
    addAttachment(payload)
      .then(() => {
        proxy.$modal.msgSuccess('附件元数据已登记')
        attachDialogVisible.value = false
        tabLoaded.attachment = false
        loadAttachments()
      })
      .finally(() => (attachSubmitting.value = false))
  })
}

/* ==================== 班组派工新增 ==================== */

const teamDialogVisible = ref(false)
const teamSubmitting = ref(false)
const teamFormRef = ref<FormInstance>()

const teamForm = reactive({
  employmentId: null as string | null,
  productionTeamId: '',
  assignmentType: 'PRIMARY',
  startDate: '',
  endDate: null as string | null,
  remark: ''
})

const teamRules: FormRules = {
  employmentId: [{ required: true, message: '用工关系不能为空', trigger: 'change' }],
  productionTeamId: [{ required: true, message: '班组不能为空', trigger: 'blur' }],
  startDate: [{ required: true, message: '开始日期不能为空', trigger: 'change' }],
  remark: [{ max: 500, message: '备注长度不能超过500个字符', trigger: 'blur' }]
}

function openTeamCreate() {
  teamForm.employmentId = null
  teamForm.productionTeamId = ''
  teamForm.assignmentType = 'PRIMARY'
  teamForm.startDate = ''
  teamForm.endDate = null
  teamForm.remark = ''
  proxy.resetForm('teamFormRef')
  teamDialogVisible.value = true
}

function submitTeamForm() {
  teamFormRef.value?.validate((valid: boolean) => {
    if (!valid) return
    if (teamForm.endDate && teamForm.startDate && teamForm.endDate <= teamForm.startDate) {
      proxy.$modal.msgWarning('结束日期必须晚于开始日期')
      return
    }
    teamSubmitting.value = true
    const payload: HrmTeamAssignmentSaveDTO = {
      employeeId: employeeId.value,
      employmentId: teamForm.employmentId as string,
      productionTeamId: teamForm.productionTeamId.trim(),
      assignmentType: teamForm.assignmentType,
      startDate: teamForm.startDate,
      endDate: teamForm.endDate || null,
      remark: teamForm.remark || null
    }
    addTeamAssignment(payload)
      .then(() => {
        proxy.$modal.msgSuccess('班组派工已新增')
        teamDialogVisible.value = false
        tabLoaded.team = false
        loadTeamAssignments()
      })
      .finally(() => (teamSubmitting.value = false))
  })
}

/* ==================== 返回 ==================== */

function goBack() {
  router.push('/hrm/employee')
}

onMounted(() => {
  loadEmployee()
  loadTab(activeTab.value)
})
</script>

<template>
  <div class="app-container">
    <el-card shadow="never" v-loading="loading">
      <template #header>
        <div class="detail-header">
          <span class="detail-title">
            员工详情
            <span v-if="employee" class="detail-sub">{{ employee.employeeName }}（{{ employee.employeeNo }}）</span>
          </span>
          <el-button icon="ArrowLeft" size="small" @click="goBack">返回列表</el-button>
        </div>
      </template>

      <el-descriptions v-if="employee" :column="3" border size="small">
        <el-descriptions-item label="工号">{{ employee.employeeNo }}</el-descriptions-item>
        <el-descriptions-item label="姓名">{{ employee.employeeName }}</el-descriptions-item>
        <el-descriptions-item label="人员分类">{{ personCategoryLabel(employee.personCategory) }}</el-descriptions-item>
        <el-descriptions-item label="性别">{{ genderLabel(employee.gender) }}</el-descriptions-item>
        <el-descriptions-item label="出生日期">{{ employee.birthday || '-' }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="employee.employeeStatus === 'ACTIVE' ? 'success' : 'info'" size="small">
            {{ employeeStatusLabel(employee.employeeStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="手机">{{ employee.mobile || '-' }}</el-descriptions-item>
        <el-descriptions-item label="邮箱">{{ employee.email || '-' }}</el-descriptions-item>
        <el-descriptions-item label="国籍">{{ employee.nationality || '-' }}</el-descriptions-item>
        <el-descriptions-item label="证件类型">{{ employee.idType || '-' }}</el-descriptions-item>
        <el-descriptions-item label="证件号（掩码）">{{ employee.idNoMasked || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ employee.createTime || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ employee.remark || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-empty v-else-if="!loading" description="未找到员工信息" />

      <el-tabs v-model="activeTab" class="detail-tabs">
        <el-tab-pane label="扩展" name="extension">
          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button
                type="primary"
                plain
                icon="Edit"
                v-hasPermi="['hrm:employee-extension:edit']"
                @click="openExtEdit"
              >
                {{ extensionRecord ? '编辑扩展信息' : '登记扩展信息' }}
              </el-button>
            </el-col>
          </el-row>
          <div v-loading="tabLoading.extension">
            <el-descriptions v-if="extensionRecord" :column="2" border size="small">
              <el-descriptions-item label="学历">{{ extensionRecord.educationLevel || '-' }}</el-descriptions-item>
              <el-descriptions-item label="毕业院校">{{ extensionRecord.graduateSchool || '-' }}</el-descriptions-item>
              <el-descriptions-item label="专业">{{ extensionRecord.major || '-' }}</el-descriptions-item>
              <el-descriptions-item label="住址">{{ extensionRecord.address || '-' }}</el-descriptions-item>
              <el-descriptions-item label="紧急联系人">{{ extensionRecord.emergencyContact || '-' }}</el-descriptions-item>
              <el-descriptions-item label="紧急联系电话">{{ extensionRecord.emergencyPhone || '-' }}</el-descriptions-item>
              <el-descriptions-item label="开户银行">{{ extensionRecord.bankName || '-' }}</el-descriptions-item>
              <el-descriptions-item label="银行账号">{{ maskBankAccount(extensionRecord.bankAccountEncrypted) }}</el-descriptions-item>
              <el-descriptions-item label="备注" :span="2">{{ extensionRecord.remark || '-' }}</el-descriptions-item>
            </el-descriptions>
            <el-empty v-else description="尚未登记扩展信息" :image-size="60" />
          </div>
        </el-tab-pane>

        <el-tab-pane label="任职" name="assignment">
          <el-alert
            type="info"
            :closable="false"
            show-icon
            class="mb8"
            title="任职为只读视图：写入由人事异动单（审批 + 执行）落库"
          />
          <el-table v-loading="tabLoading.assignment" :data="assignments" border size="small">
            <el-table-column prop="orgId" label="组织ID" width="130" show-overflow-tooltip />
            <el-table-column prop="positionId" label="岗位ID" width="130" show-overflow-tooltip>
              <template #default="{ row }">{{ row.positionId || '-' }}</template>
            </el-table-column>
            <el-table-column label="任职类型" width="90" align="center">
              <template #default="{ row }">{{ labelOf(ASSIGNMENT_TYPES, row.assignmentType) }}</template>
            </el-table-column>
            <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
            <el-table-column label="结束日期" width="110" align="center">
              <template #default="{ row }">{{ row.endDate || '长期' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="row.assignmentStatus === 'ACTIVE' ? 'success' : 'info'" size="small">
                  {{ labelOf(ASSIGNMENT_STATUSES, row.assignmentStatus) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="合同" name="contract">
          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-contract:add']" @click="openContractCreate">
                新增合同
              </el-button>
            </el-col>
          </el-row>
          <el-table v-loading="tabLoading.contract" :data="contracts" border size="small">
            <el-table-column prop="contractNo" label="合同号" width="160" show-overflow-tooltip />
            <el-table-column prop="contractType" label="合同类型" width="110" show-overflow-tooltip />
            <el-table-column label="签署方" width="90" align="center">
              <template #default="{ row }">{{ labelOf(SIGNING_PARTY_TYPES, row.signingPartyType) }}</template>
            </el-table-column>
            <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
            <el-table-column label="结束日期" width="110" align="center">
              <template #default="{ row }">{{ row.endDate || '长期' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small">{{ labelOf(CONTRACT_STATUSES, row.contractStatus) }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="技能" name="skill">
          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-skill:add']" @click="openSkillCreate">
                新增技能
              </el-button>
            </el-col>
          </el-row>
          <el-table v-loading="tabLoading.skill" :data="skills" border size="small">
            <el-table-column prop="skillCode" label="技能编码" width="120" show-overflow-tooltip />
            <el-table-column prop="skillName" label="技能名称" min-width="140" show-overflow-tooltip />
            <el-table-column prop="skillLevel" label="等级" width="80" align="center">
              <template #default="{ row }">{{ row.skillLevel || '-' }}</template>
            </el-table-column>
            <el-table-column prop="certificateNo" label="证书编号" width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ row.certificateNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="核验状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="row.verificationStatus === 'VERIFIED' ? 'success' : row.verificationStatus === 'REJECTED' ? 'danger' : 'warning'"
                >
                  {{ labelOf(VERIFICATION_STATUSES, row.verificationStatus) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="附件" name="attachment">
          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-attachment:add']" @click="openAttachCreate">
                登记附件
              </el-button>
            </el-col>
          </el-row>
          <el-alert
            type="info"
            :closable="false"
            show-icon
            class="mb8"
            title="附件仅登记元数据：文件本体请先通过系统通用上传接口上传，路径须位于系统上传目录前缀下"
          />
          <el-table v-loading="tabLoading.attachment" :data="attachments" border size="small">
            <el-table-column prop="attachmentType" label="附件类型" width="110" show-overflow-tooltip />
            <el-table-column prop="fileName" label="文件名" min-width="150" show-overflow-tooltip />
            <el-table-column label="密级" width="90" align="center">
              <template #default="{ row }">{{ labelOf(SECURITY_LEVELS, row.securityLevel) }}</template>
            </el-table-column>
            <el-table-column prop="uploadTime" label="上传时间" width="160" align="center">
              <template #default="{ row }">{{ row.uploadTime || '-' }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="班组" name="team">
          <el-row :gutter="10" class="mb8">
            <el-col :span="1.5">
              <el-button type="primary" plain icon="Plus" v-hasPermi="['hrm:employee-team-assignment:add']" @click="openTeamCreate">
                新增派工
              </el-button>
            </el-col>
          </el-row>
          <el-table v-loading="tabLoading.team" :data="teamAssignments" border size="small">
            <el-table-column prop="productionTeamId" label="班组ID" width="130" show-overflow-tooltip />
            <el-table-column label="派工类型" width="90" align="center">
              <template #default="{ row }">{{ labelOf(ASSIGNMENT_TYPES, row.assignmentType) }}</template>
            </el-table-column>
            <el-table-column prop="startDate" label="开始日期" width="110" align="center" />
            <el-table-column label="结束日期" width="110" align="center">
              <template #default="{ row }">{{ row.endDate || '长期' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="row.assignmentStatus === 'ACTIVE' ? 'success' : 'info'" size="small">
                  {{ labelOf(ASSIGNMENT_STATUSES, row.assignmentStatus) }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 扩展信息编辑 -->
    <el-dialog v-model="extDialogVisible" title="保存扩展信息" width="640px" append-to-body>
      <el-form ref="extFormRef" :model="extForm" :rules="extRules" label-width="110px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="学历">
              <el-input v-model="extForm.educationLevel" placeholder="学历" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="毕业院校" prop="graduateSchool">
              <el-input v-model="extForm.graduateSchool" placeholder="毕业院校" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="专业" prop="major">
              <el-input v-model="extForm.major" placeholder="专业" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="住址" prop="address">
              <el-input v-model="extForm.address" placeholder="住址" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="紧急联系人">
              <el-input v-model="extForm.emergencyContact" placeholder="紧急联系人" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="紧急联系电话">
              <el-input v-model="extForm.emergencyPhone" placeholder="紧急联系电话" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开户银行">
              <el-input v-model="extForm.bankName" placeholder="开户银行" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="银行账号">
              <el-input v-model="extForm.bankAccountEncrypted" type="password" show-password placeholder="留空表示不修改" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="extForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert :title="bankHint" type="warning" :closable="false" show-icon />
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="extSubmitting" @click="submitExtForm">确 定</el-button>
        <el-button @click="extDialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 合同新增 -->
    <el-dialog v-model="contractDialogVisible" title="新增劳动合同" width="640px" append-to-body>
      <el-form ref="contractFormRef" :model="contractForm" :rules="contractRules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="用工关系" prop="employmentId">
              <EmploymentSelect v-model="contractForm.employmentId" :employee-id="employeeId" active-only />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="合同类型" prop="contractType">
              <el-input v-model="contractForm.contractType" placeholder="如 FIXED_TERM / OPEN_ENDED" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署方类型" prop="signingPartyType">
              <el-select v-model="contractForm.signingPartyType" style="width: 100%">
                <el-option v-for="s in SIGNING_PARTY_TYPES" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署方ID">
              <el-input v-model="contractForm.signingPartyId" placeholder="签署方ID（可选）" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="开始日期" prop="startDate">
              <el-date-picker v-model="contractForm.startDate" type="date" value-format="YYYY-MM-DD" placeholder="开始日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="结束日期">
              <el-date-picker v-model="contractForm.endDate" type="date" value-format="YYYY-MM-DD" placeholder="留空表示长期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="签署日期">
              <el-date-picker v-model="contractForm.signedDate" type="date" value-format="YYYY-MM-DD" placeholder="签署日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="contractForm.contractStatus" style="width: 100%">
                <el-option v-for="s in CONTRACT_STATUSES" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="续签提醒天数">
              <el-input-number v-model="contractForm.renewalRemindDays" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="contractSubmitting" @click="submitContractForm">确 定</el-button>
        <el-button @click="contractDialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 技能新增 -->
    <el-dialog v-model="skillDialogVisible" title="新增员工技能" width="560px" append-to-body>
      <el-form ref="skillFormRef" :model="skillForm" :rules="skillRules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="技能编码" prop="skillCode">
              <el-input v-model="skillForm.skillCode" placeholder="技能编码" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="技能名称" prop="skillName">
              <el-input v-model="skillForm.skillName" placeholder="技能名称" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="技能等级" prop="skillLevel">
              <el-input v-model="skillForm.skillLevel" placeholder="如 L1/L2" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="证书编号">
              <el-input v-model="skillForm.certificateNo" placeholder="证书编号" maxlength="64" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发证日期">
              <el-date-picker v-model="skillForm.issueDate" type="date" value-format="YYYY-MM-DD" placeholder="发证日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="到期日期">
              <el-date-picker v-model="skillForm.expiryDate" type="date" value-format="YYYY-MM-DD" placeholder="到期日期" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hrm-form-tip">新增技能默认「待核验」，核验通过请在技能管理页执行「认证」。</div>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="skillSubmitting" @click="submitSkillForm">确 定</el-button>
        <el-button @click="skillDialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 附件登记 -->
    <el-dialog v-model="attachDialogVisible" title="登记附件元数据" width="640px" append-to-body>
      <el-form ref="attachFormRef" :model="attachForm" :rules="attachRules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="用工关系">
              <EmploymentSelect v-model="attachForm.employmentId" :employee-id="employeeId" employment-status="" placeholder="可选" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="附件类型" prop="attachmentType">
              <el-input v-model="attachForm.attachmentType" placeholder="如 ID_CARD / DIPLOMA" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件名" prop="fileName">
              <el-input v-model="attachForm.fileName" placeholder="文件名（含扩展名）" maxlength="255" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="密级">
              <el-select v-model="attachForm.securityLevel" style="width: 100%">
                <el-option v-for="s in SECURITY_LEVELS" :key="s.value" :label="s.label" :value="s.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="文件路径" prop="filePath">
              <el-input v-model="attachForm.filePath" placeholder="上传接口返回的文件路径" maxlength="1000" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文件大小">
              <el-input-number v-model="attachForm.fileSize" controls-position="right" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="扩展名" prop="fileExtension">
              <el-input v-model="attachForm.fileExtension" placeholder="如 pdf / jpg" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="attachForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="仅元数据登记：文件本体不在此上传，请先通过系统通用上传接口上传"
        />
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="attachSubmitting" @click="submitAttachForm">确 定</el-button>
        <el-button @click="attachDialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>

    <!-- 班组派工新增 -->
    <el-dialog v-model="teamDialogVisible" title="新增班组派工" width="560px" append-to-body>
      <el-form ref="teamFormRef" :model="teamForm" :rules="teamRules" label-width="100px">
        <el-form-item label="用工关系" prop="employmentId">
          <EmploymentSelect v-model="teamForm.employmentId" :employee-id="employeeId" :employment-status="'ACTIVE'" />
        </el-form-item>
        <el-form-item label="班组ID" prop="productionTeamId">
          <el-input v-model="teamForm.productionTeamId" placeholder="生产模块班组ID" maxlength="64" />
        </el-form-item>
        <el-form-item label="派工类型">
          <el-select v-model="teamForm.assignmentType" style="width: 100%">
            <el-option v-for="t in ASSIGNMENT_TYPES" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="开始日期" prop="startDate">
          <el-date-picker v-model="teamForm.startDate" type="date" value-format="YYYY-MM-DD" placeholder="开始日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="结束日期">
          <el-date-picker v-model="teamForm.endDate" type="date" value-format="YYYY-MM-DD" placeholder="留空表示长期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="teamForm.remark" type="textarea" :rows="2" placeholder="备注" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button type="primary" :loading="teamSubmitting" @click="submitTeamForm">确 定</el-button>
        <el-button @click="teamDialogVisible = false">取 消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.detail-title {
  font-weight: 600;
}
.detail-sub {
  margin-left: 8px;
  font-weight: 400;
  color: var(--erp-text-3, #909399);
  font-size: 13px;
}
.detail-tabs {
  margin-top: 14px;
}
.hrm-form-tip {
  font-size: 12px;
  color: var(--erp-text-3, #909399);
}
</style>
