<template>
  <div class="app-container number-rule">
    <!-- 查询区 -->
    <el-form :model="queryParams" ref="queryRef" :inline="true" class="compact-form">
      <el-form-item label="规则标识" prop="ruleCode">
        <el-input v-model="queryParams.ruleCode" placeholder="如 PURCHASE_ORDER" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="规则名称" prop="ruleName">
        <el-input v-model="queryParams.ruleName" placeholder="规则名称" clearable style="width: 160px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="业务类型" prop="businessType">
        <el-input v-model="queryParams.businessType" placeholder="如 PURCHASE_ORDER" clearable style="width: 180px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 操作栏 -->
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="Plus" v-hasPermi="['system:number:add']" @click="handleCreate">新增规则</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="info" plain icon="View" @click="router.push({ path: '/system/number-log' })">生成日志</el-button>
      </el-col>
    </el-row>

    <!-- 规则表格 -->
    <el-table v-loading="loading" :data="ruleList" border size="small">
      <el-table-column label="规则标识" prop="ruleCode" min-width="160" show-overflow-tooltip />
      <el-table-column label="规则名称" prop="ruleName" min-width="150" show-overflow-tooltip />
      <el-table-column label="业务类型" prop="businessType" min-width="150" show-overflow-tooltip />
      <el-table-column label="当前版本" prop="version" width="90" align="center">
        <template #default="scope">V{{ scope.row.version }}</template>
      </el-table-column>
      <el-table-column label="流水周期" prop="resetType" width="100" align="center">
        <template #default="scope">{{ labelOf(resetOptions, scope.row.resetType) }}</template>
      </el-table-column>
      <el-table-column label="流水范围" prop="sequenceScope" width="110" align="center">
        <template #default="scope">{{ labelOf(scopeOptions, scope.row.sequenceScope) }}</template>
      </el-table-column>
      <el-table-column label="状态" prop="status" width="90" align="center">
        <template #default="scope">
          <el-tag :type="statusTagType(scope.row.status)" size="small">{{ labelOf(statusOptions, scope.row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="更新时间" prop="gmtModified" width="160" align="center" />
      <el-table-column label="操作" width="300" align="center" fixed="right">
        <template #default="scope">
          <!-- 已发布/停用版本默认冻结，仅管理员可直接修订（与后端 isAdminOperator 同口径） -->
          <el-button link type="primary" icon="Edit" v-if="scope.row.status === RULE_STATUS.DRAFT || isAdmin"
                     v-hasPermi="['system:number:edit']" @click="handleEdit(scope.row)">
            {{ scope.row.status === RULE_STATUS.DRAFT ? '编辑' : '修订' }}
          </el-button>
          <el-button link type="primary" icon="DocumentCopy" v-hasPermi="['system:number:add']"
                     @click="handleCopy(scope.row)">复制</el-button>
          <el-button link type="primary" icon="Clock" @click="handleVersions(scope.row)">版本</el-button>
          <el-button link type="primary" icon="View" @click="handlePreview(scope.row)">预览</el-button>
          <el-button link type="success" icon="Upload" v-if="scope.row.status === RULE_STATUS.DRAFT"
                     v-hasPermi="['system:number:publish']" @click="handlePublish(scope.row)">发布</el-button>
          <el-button link type="warning" icon="CircleClose" v-if="scope.row.status === RULE_STATUS.ENABLED"
                     v-hasPermi="['system:number:publish']" @click="handleDisable(scope.row)">停用</el-button>
          <el-button link type="danger" icon="Delete" v-if="scope.row.status === RULE_STATUS.DRAFT"
                     v-hasPermi="['system:number:remove']" @click="handleDelete(scope.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" v-model:page="queryParams.pageNum"
                v-model:limit="queryParams.pageSize" @pagination="getList" />

    <!-- 版本抽屉 -->
    <el-drawer v-model="versionDrawer.visible" :title="`版本历史 - ${versionDrawer.ruleCode}`" size="560px">
      <el-table :data="versionDrawer.rows" border size="small">
        <el-table-column label="版本" prop="version" width="80" align="center">
          <template #default="scope">V{{ scope.row.version }}</template>
        </el-table-column>
        <el-table-column label="状态" prop="status" width="90" align="center">
          <template #default="scope">
            <el-tag :type="statusTagType(scope.row.status)" size="small">{{ labelOf(statusOptions, scope.row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="流水周期" width="90" align="center">
          <template #default="scope">{{ labelOf(resetOptions, scope.row.resetType) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" prop="gmtModified" align="center" />
        <el-table-column label="备注" prop="remark" show-overflow-tooltip />
      </el-table>
    </el-drawer>

    <!-- 快速预览对话框 -->
    <el-dialog v-model="previewDialog.visible" title="编码预览（不消耗流水号）" width="520px">
      <el-form label-width="90px" size="default">
        <el-form-item label="规则标识">
          <el-input :model-value="previewDialog.ruleCode" disabled />
        </el-form-item>
        <el-form-item label="流水值">
          <span class="preview-code">{{ previewDialog.code || '加载中…' }}</span>
        </el-form-item>
        <el-form-item label="说明">
          <span class="tip-text">预览结果为模拟值，含 [field] 占位符表示上下文缺该字段；正式编号以业务提交时分配为准。</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="previewDialog.visible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="NumberRule">
import { copyRule, delRule, disableRule, getRuleStatuses, getResetTypes, getSequenceScopes,
         listRule, listVersions, previewNumber, publishRule } from '@/api/system/number'
import type { AjaxResult, NumberOption, NumberRuleQueryParams, SysNumberRule } from '@/types'
import { RULE_STATUS } from '@/types'
import useUserStore from '@/store/modules/user'

const router = useRouter()
const { proxy } = getCurrentInstance()
const userStore = useUserStore()

/** 与后端 isAdminOperator 同口径：超级管理员 userId=1 或 admin 角色可直接修订已发布/停用版本 */
const isAdmin = computed(() => String(userStore.id) === '1' || userStore.roles.includes('admin'))

const loading = ref<boolean>(false)
const ruleList = ref<SysNumberRule[]>([])
const total = ref<number>(0)
const statusOptions = ref<NumberOption[]>([])
const resetOptions = ref<NumberOption[]>([])
const scopeOptions = ref<NumberOption[]>([])

const queryParams = reactive<NumberRuleQueryParams>({
  pageNum: 1,
  pageSize: 20,
  ruleCode: undefined,
  ruleName: undefined,
  businessType: undefined,
  status: undefined
})

const versionDrawer = reactive<{ visible: boolean; ruleCode: string; rows: SysNumberRule[] }>({
  visible: false,
  ruleCode: '',
  rows: []
})
const previewDialog = reactive<{ visible: boolean; ruleCode: string; code: string }>({
  visible: false,
  ruleCode: '',
  code: ''
})

function getList() {
  loading.value = true
  listRule(queryParams).then(response => {
    ruleList.value = response.rows
    total.value = response.total
  }).finally(() => { loading.value = false })
}

function handleQuery() {
  queryParams.pageNum = 1
  getList()
}

function resetQuery() {
  queryParams.ruleCode = undefined
  queryParams.ruleName = undefined
  queryParams.businessType = undefined
  queryParams.status = undefined
  handleQuery()
}

function handleCreate() {
  router.push({ path: '/system/number-rule-designer' })
}

function handleEdit(row: SysNumberRule) {
  router.push({ path: '/system/number-rule-designer', query: { id: row.id } })
}

function handleCopy(row: SysNumberRule) {
  proxy.$modal.confirm(`确认复制规则「${row.ruleCode}」为新版本草稿？`).then(() => copyRule(row.id!))
    .then((response: AjaxResult<string>) => {
      proxy.$modal.msgSuccess('已复制为新版本草稿')
      getList()
      if (response.data) {
        router.push({ path: '/system/number-rule-designer', query: { id: String(response.data) } })
      }
    }).catch(() => {})
}

function handleVersions(row: SysNumberRule) {
  listVersions(row.ruleCode!).then(response => {
    versionDrawer.ruleCode = row.ruleCode!
    versionDrawer.rows = response.data || []
    versionDrawer.visible = true
  })
}

function handlePreview(row: SysNumberRule) {
  previewDialog.ruleCode = row.ruleCode!
  previewDialog.code = ''
  previewDialog.visible = true
  previewNumber({ ruleCode: row.ruleCode, context: {} })
    .then(response => { previewDialog.code = response.msg })
    .catch(() => { previewDialog.code = '预览失败，请检查规则配置' })
}

function handlePublish(row: SysNumberRule) {
  proxy.$modal.confirm(
    `发布后「${row.ruleCode} V${row.version}」将立即生效，同规则旧版本自动停用；发布后仅管理员可直接修订。是否继续？`
  ).then(() => publishRule(row.id!)).then(() => {
    proxy.$modal.msgSuccess('发布成功')
    getList()
  }).catch(() => {})
}

function handleDisable(row: SysNumberRule) {
  proxy.$modal.confirm(`确认停用规则「${row.ruleCode} V${row.version}」？停用后该规则不再参与取号。`)
    .then(() => disableRule(row.id!)).then(() => {
      proxy.$modal.msgSuccess('已停用')
      getList()
    }).catch(() => {})
}

function handleDelete(row: SysNumberRule) {
  proxy.$modal.confirm(`确认删除规则草稿「${row.ruleCode} V${row.version}」？`).then(() => delRule(row.id!))
    .then(() => {
      proxy.$modal.msgSuccess('删除成功')
      getList()
    }).catch(() => {})
}

/** 目录枚举在 api 层已归一化为 {value,label}；未识别的值原样显示，不静默变空 */
function labelOf(options: NumberOption[], value?: string | number): string {
  const hit = options.find(item => String(item.value) === String(value))
  return hit ? hit.label : String(value ?? '-')
}

function statusTagType(status?: number) {
  if (status === RULE_STATUS.ENABLED) return 'success'
  if (status === RULE_STATUS.DISABLED) return 'info'
  return 'warning'
}

onMounted(() => {
  getResetTypes().then(response => { resetOptions.value = response.data || [] })
  getSequenceScopes().then(response => { scopeOptions.value = response.data || [] })
  getRuleStatuses().then(response => { statusOptions.value = response.data || [] })
  getList()
})
</script>

<style scoped>
.number-rule :deep(.el-table) { --el-table-header-bg-color: var(--el-fill-color-light); }
.number-rule :deep(.el-button--small) { padding: 4px 8px; }
.compact-form :deep(.el-form-item) { margin-bottom: 8px; }
.preview-code { font-family: var(--el-font-family-mono, monospace); font-size: 20px; font-weight: 600; letter-spacing: 1px; }
.tip-text { color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; }
</style>
