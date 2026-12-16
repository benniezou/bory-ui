<script setup name="PurchaseDashboard" lang="ts">
/**
 * GAD-02 行政零星采购·采购看板（菜单 4700，component `gad/purchase/dashboard/index`，
 * 页面权限 `gad:supply:dashboard:view`）。
 *
 * 硬性口径（设计文档 + 后端合同）：
 * - 待办计数 `null` 或 `deniedCodes` 命中 → 卡片显示「无权查看」，绝不渲染成 0；
 * - 每张卡片显示 `dataTime`（数据时点），并提供手动刷新；
 * - 金额是字符串小数，**不做 Number() 相加**；跨币种永不相加，按币种分块展示；
 *   采购额口径为「采购净额（含冲销负数），不减退库」；
 * - 金额卡片必须显示发票/付款覆盖率（`invoiceRows/ledgerRows`、`paymentRows/ledgerRows`），
 *   分母为 0/null 或分子为 null 时显示「—」，不显示 0%；
 * - 跳转目标路由只在运行时从已入库的 `sidebarRouters` 反查确认（sys_menu path
 *   `purchase-item / purchase-requisition / purchase-task / purchase-execution /
 *   purchase-acceptance / purchase-stock / purchase-ledger / purchase-month-close /
 *   purchase-exception`）；查不到的路由卡片不可点击，不硬编跳转；
 * - 单据数据查询权限由后端注解裁决，前端不判断角色；
 * - companyId 沿用 GAD 页面现有做法（routed 组件的 `companyId` prop，如服务商档案页）；
 *   请求竞态用自增序号守卫，错误统一走 `normalizeError`。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

import {
  getSupplyDashboardTodos,
  listSupplyDashboardAmounts
} from '@/api/gad/purchase/dashboard'
import type {
  SupplyDashboardAmount,
  SupplyDashboardTodo,
  TodoCountKey
} from '@/types/gad/purchase/dashboard'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import usePermissionStore from '@/store/modules/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

const props = defineProps<{ companyId?: string | number }>()
const router = useRouter()
const permissionStore = usePermissionStore()

const { companyId: companyKey } = useGadCompany(() => props.companyId)

interface TodoCard {
  key: TodoCountKey
  label: string
  /** 对应 `deniedCodes` 编码（taskQuery/exceptionQuery 各管两卡） */
  deniedCode: string
  /** sys_menu 的 path 段（不含 /gad 前缀），运行时反查完整路由 */
  routePath: string
  /** 「我的」维度卡片：跳转后仍进同一列表页，口径写在提示里 */
  tip?: string
}

const TODO_CARDS: TodoCard[] = [
  { key: 'pendingConfirmItemCount', label: '物品待确认', deniedCode: 'itemConfirm', routePath: 'purchase-item' },
  { key: 'pendingReviewRequestCount', label: '请购待审核', deniedCode: 'requisitionReview', routePath: 'purchase-requisition' },
  { key: 'unassignedTaskCount', label: '任务待分派', deniedCode: 'taskAssign', routePath: 'purchase-task' },
  { key: 'inProgressTaskCount', label: '任务进行中', deniedCode: 'taskQuery', routePath: 'purchase-task' },
  { key: 'myInProgressTaskCount', label: '我的进行中任务', deniedCode: 'taskQuery', routePath: 'purchase-task', tip: '跳转后请在列表按负责人筛选本人' },
  { key: 'pendingConfirmExecutionCount', label: '执行待确认', deniedCode: 'executionConfirm', routePath: 'purchase-execution' },
  { key: 'pendingAcceptanceCount', label: '验收待审核', deniedCode: 'acceptanceReview', routePath: 'purchase-acceptance' },
  { key: 'pendingInboundCount', label: '待入库', deniedCode: 'stockInbound', routePath: 'purchase-stock' },
  { key: 'pendingInboundReviewCount', label: '入库待确认', deniedCode: 'stockConfirm', routePath: 'purchase-stock' },
  { key: 'openExceptionCount', label: '未关闭异常', deniedCode: 'exceptionQuery', routePath: 'purchase-exception' },
  { key: 'myOpenExceptionCount', label: '我的未关闭异常', deniedCode: 'exceptionQuery', routePath: 'purchase-exception', tip: '跳转后请在列表按处理人筛选本人' },
  { key: 'openReconciliationDiffCount', label: '台账未处理差异', deniedCode: 'ledgerReconcile', routePath: 'purchase-ledger' },
  { key: 'escalatedReconciliationDiffCount', label: '台账升级差异', deniedCode: 'ledgerReconcile', routePath: 'purchase-ledger', tip: '差异滚动超 3 期升级' },
  { key: 'openMonthCloseCount', label: '月结未关闭', deniedCode: 'closeList', routePath: 'purchase-month-close' }
]

// ------------------------------------------------------------ 待办

const todoLoading = ref(false)
const todo = ref<SupplyDashboardTodo | null>(null)
let todoSeq = 0

const dataTimeText = computed(() => formatDateTime(todo.value?.dataTime))

/** 无权：deniedCodes 命中，或后端把该计数置 null（两者同判，宁严勿松） */
function isDeniedCard(card: TodoCard): boolean {
  const denied = todo.value?.deniedCodes
  return (
    todo.value == null ||
    (Array.isArray(denied) && denied.includes(card.deniedCode))
  )
}

function countText(card: TodoCard): string {
  const value = todo.value?.[card.key]
  if (value == null || isDeniedCard(card)) return '无权查看'
  return String(value)
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

async function loadTodos(): Promise<void> {
  if (companyKey.value === '') return
  const seq = todoSeq + 1
  todoSeq = seq
  todoLoading.value = true
  try {
    const result = await getSupplyDashboardTodos(companyKey.value)
    if (seq !== todoSeq) return
    todo.value = result
  } catch (error) {
    if (seq !== todoSeq) return
    todo.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === todoSeq) todoLoading.value = false
  }
}

// ------------------------------------------------------------ 金额（按币种分块）

const periodKey = ref('')
const amountLoading = ref(false)
const amounts = ref<SupplyDashboardAmount[]>([])
let amountSeq = 0

/** 金额字符串原样展示；null/空 → 「—」（付款缺失不能显示成 0） */
function amountText(value: string | null): string {
  return value == null || value.trim() === '' ? '—' : value
}

/** 覆盖率：行数为整数，允许安全除法展示；分母 0/null 或分子 null → 「—」 */
function coverageText(numerator: number | null, denominator: number | null): string {
  if (numerator == null || denominator == null || denominator <= 0) return '—'
  return `${((numerator / denominator) * 100).toFixed(1)}%`
}

async function loadAmounts(): Promise<void> {
  if (companyKey.value === '') return
  const seq = amountSeq + 1
  amountSeq = seq
  amountLoading.value = true
  try {
    const result = await listSupplyDashboardAmounts({
      companyId: companyKey.value,
      periodKey: periodKey.value
    })
    if (seq !== amountSeq) return
    amounts.value = result
  } catch (error) {
    if (seq !== amountSeq) return
    amounts.value = []
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === amountSeq) amountLoading.value = false
  }
}

// ------------------------------------------------------------ 路由跳转（运行时反查，不硬编）

function joinRoutePath(prefix: string, path: string): string {
  if (path.startsWith('/')) return path
  if (prefix === '') return `/${path}`
  return `${prefix.replace(/\/+$/, '')}/${path}`
}

/** 在已挂载的动态路由树里按 sys_menu path 段反查完整路由；查不到返回 undefined */
function findMenuRoute(
  target: string,
  nodes: any[] | undefined,
  prefix = ''
): string | undefined {
  for (const node of nodes ?? []) {
    const nodePath = String(node.path ?? '')
    const full = joinRoutePath(prefix, nodePath)
    if (nodePath.replace(/^\//, '') === target) return full
    const hit = findMenuRoute(target, node.children, full)
    if (hit) return hit
  }
  return undefined
}

const routePaths = computed<Record<string, string | undefined>>(() => {
  const map: Record<string, string | undefined> = {}
  for (const card of TODO_CARDS) {
    if (map[card.routePath] !== undefined) continue
    map[card.routePath] = findMenuRoute(
      card.routePath,
      permissionStore.sidebarRouters as any[]
    )
  }
  return map
})

function isClickable(card: TodoCard): boolean {
  return !isDeniedCard(card) && routePaths.value[card.routePath] !== undefined
}

function goList(card: TodoCard): void {
  if (isDeniedCard(card)) {
    ElMessage.warning('当前用户无权查看该单据的待办数据')
    return
  }
  const target = routePaths.value[card.routePath]
  if (target === undefined) {
    // 路由未入库/未授权到菜单树：不硬编跳转，卡片保持不可点
    ElMessage.warning('对应列表页路由尚未挂载，请稍后从菜单进入')
    return
  }
  router.push({ path: target, query: { companyId: companyKey.value } })
}

// ------------------------------------------------------------ 生命周期

function refreshAll(): void {
  void loadTodos()
  void loadAmounts()
}

watch(companyKey, (value: string) => {
  if (value === '') {
    todo.value = null
    amounts.value = []
    return
  }
  refreshAll()
})

watch(periodKey, () => {
  void loadAmounts()
})

onMounted(() => {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，采购看板必须按公司隔离查询')
    return
  }
  refreshAll()
})
</script>

<template>
  <div class="app-container">
    <el-alert
      v-if="companyKey === ''"
      title="缺少公司上下文"
      description="采购看板按公司隔离查询，请从带公司上下文的公司入口进入本页。"
      type="warning"
      :closable="false"
      show-icon
    />

    <!-- 待办 -->
    <div class="section-head">
      <h3 class="section-title">采购待办</h3>
      <div class="section-meta">
        <span>数据时点：{{ dataTimeText }}</span>
        <el-button
          size="small"
          icon="Refresh"
          :loading="todoLoading"
          @click="loadTodos"
        >
          刷新待办
        </el-button>
      </div>
    </div>
    <el-row v-loading="todoLoading" :gutter="12">
      <el-col
        v-for="card in TODO_CARDS"
        :key="card.key"
        :xs="12"
        :sm="8"
        :md="6"
        :lg="4"
        class="todo-col"
      >
        <div
          class="todo-card"
          :class="{ 'is-clickable': isClickable(card), 'is-denied': isDeniedCard(card) }"
          :title="card.tip ?? ''"
          @click="isClickable(card) && goList(card)"
        >
          <div class="todo-label">{{ card.label }}</div>
          <div class="todo-count">{{ countText(card) }}</div>
          <div class="todo-time">数据时点 {{ dataTimeText }}</div>
        </div>
      </el-col>
    </el-row>

    <!-- 金额（按币种分块，跨币种永不相加） -->
    <div class="section-head">
      <h3 class="section-title">四类金额（按币种）</h3>
      <div class="section-meta">
        <el-date-picker
          v-model="periodKey"
          type="month"
          value-format="YYYYMM"
          format="YYYY年MM月"
          placeholder="全部期间"
          clearable
          size="small"
          style="width: 150px"
        />
        <el-button
          size="small"
          icon="Refresh"
          :loading="amountLoading"
          @click="loadAmounts"
        >
          刷新金额
        </el-button>
      </div>
    </div>
    <div v-loading="amountLoading" class="amount-wrap">
      <el-empty
        v-if="companyKey !== '' && !amountLoading && amounts.length === 0"
        description="所选期间暂无金额数据"
      />
      <el-row :gutter="12">
        <el-col
          v-for="row in amounts"
          :key="row.currencyCode"
          :xs="24"
          :sm="12"
          :md="8"
          class="amount-col"
        >
          <div class="amount-card">
            <div class="amount-head">
              <span class="amount-currency">{{ row.currencyCode }}</span>
              <span class="amount-note">口径：采购净额（含冲销负数），不减退库；跨币种不相加</span>
            </div>
            <ul class="amount-list">
              <li><span>采购金额</span><b>{{ amountText(row.procurementAmount) }}</b></li>
              <li><span>验收金额</span><b>{{ amountText(row.acceptanceAmount) }}</b></li>
              <li><span>发票金额</span><b>{{ amountText(row.invoiceAmount) }}</b></li>
              <li><span>付款金额</span><b>{{ amountText(row.paymentAmount) }}</b></li>
            </ul>
            <div class="amount-coverage">
              <span>发票覆盖率 {{ coverageText(row.invoiceRows, row.ledgerRows) }}</span>
              <span>付款覆盖率 {{ coverageText(row.paymentRows, row.ledgerRows) }}</span>
            </div>
          </div>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0 12px;
}
.section-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.section-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.todo-col {
  margin-bottom: 12px;
}
.todo-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 10px 12px;
  background: var(--el-bg-color);
  height: 100%;
}
.todo-card.is-clickable {
  cursor: pointer;
}
.todo-card.is-clickable:hover {
  border-color: var(--el-color-primary);
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}
.todo-card.is-denied .todo-count {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.todo-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.todo-count {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.5;
}
.todo-time {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}
.amount-wrap {
  min-height: 80px;
}
.amount-col {
  margin-bottom: 12px;
}
.amount-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 12px;
  background: var(--el-bg-color);
}
.amount-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.amount-currency {
  font-size: 15px;
  font-weight: 600;
}
.amount-note {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  text-align: right;
}
.amount-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.amount-list li {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  line-height: 2;
}
.amount-list li span {
  color: var(--el-text-color-secondary);
}
.amount-coverage {
  display: flex;
  gap: 16px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
