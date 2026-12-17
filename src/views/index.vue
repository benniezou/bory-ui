<script setup lang="ts" name="Index">
/**
 * 系统首页（业务工作台）
 *
 * - 面向「今天要做什么」：待办入库单 + 系统公告 + 快捷入口
 * - KPI 与待办复用库存工作台接口，无 inventory:dashboard:view 权限时整块隐藏
 * - 所有请求失败静默降级，首页不因无权限/接口异常弹错误
 * - 配色全部走 tokens.scss，暗色模式与字号档位自动跟随
 */
import type { DashboardSummary, DashboardTodo } from '@/types/api/erp/inv/stock/dashboard'
import type { Notice } from '@/types/api/system/setting/notice'
import { getDashboardSummary, getDashboardTodo } from '@/api/erp/inv/stock/dashboard'
import { listNoticeTop, markNoticeRead } from '@/api/system/setting/notice'
import { checkPermi } from '@/utils/permission'
import useUserStore from '@/store/modules/user'
import NoticeDetailView from '@/layout/components/HeaderNotice/DetailView.vue'
import {
  Box,
  CircleCheck,
  Connection,
  DocumentAdd,
  Download,
  Plus,
  Search,
  ShoppingCart,
  Tickets,
  Upload
} from '@element-plus/icons-vue'

const router = useRouter()
const userStore = useUserStore()
const noticeViewRef = ref<InstanceType<typeof NoticeDetailView> | null>(null)

/** 权限判断（登录后 getInfo 先行完成，此处可安全读取） */
const hasInv = checkPermi(['inventory:dashboard:view'])
const canReceipt = checkPermi(['inventory:receipt:list'])
const canStock = checkPermi(['inventory:stock:list'])
const canNotice = checkPermi(['system:notice:list'])

const displayName = computed(() => userStore.cnName || userStore.name || '用户')

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '凌晨好'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const today = computed(() => {
  const date = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day} 星期${week}`
})

const loading = ref(false)
const summary = ref<DashboardSummary>({})
const todos = ref<DashboardTodo[]>([])
const notices = ref<Notice[]>([])
const unreadCount = ref(0)
const noticeLoading = ref(false)

const qtyFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3
})

/** 数量统一三位小数 + 千分位 */
function fmtQty(value?: number | string): string {
  if (value === null || value === undefined || value === '') return '0.000'
  return qtyFormatter.format(Number(value))
}

/** KPI 卡片：口径与后端 DashboardSummaryVO 一致 */
const kpiCards = computed(() => [
  { label: '物料 SKU', value: summary.value.materialSkuCount ?? 0, hint: '有库存的物料数' },
  { label: '在库总量', value: fmtQty(summary.value.totalOnHandQty), hint: '全部品质状态合计' },
  { label: '可用总量', value: fmtQty(summary.value.availableQty), hint: '在库 - 预留 - 冻结' },
  { label: '待检数量', value: fmtQty(summary.value.iqcPendingQty), hint: 'IQC_PENDING' },
  { label: '冻结数量', value: fmtQty(summary.value.holdQty), hint: '隔离 / 待报废' },
  { label: '临期预警', value: summary.value.warningCount ?? 0, hint: '15 天内到期批次' }
])

const heroHint = computed(() => {
  if (!hasInv) return '欢迎回来，祝您工作顺利'
  const count = summary.value.pendingReceiptCount ?? 0
  return count > 0 ? `今天有 ${count} 张入库单待过账` : '今天没有待处理的入库单'
})

/** 快捷入口：路径均来自 sys_menu，按权限过滤 */
const quickEntries = [
  { title: '库存查询', path: '/inv/stock', icon: Search, permi: 'inventory:stock:list' },
  { title: '入库操作', path: '/inv/receipt', icon: Download, permi: 'inventory:receipt:list' },
  { title: '出库操作', path: '/inv/issue', icon: Upload, permi: 'inventory:issue:list' },
  { title: '采购申请', path: '/purchase/requisition', icon: DocumentAdd, permi: 'purchase:requisition:list' },
  { title: '采购订单', path: '/purchase/order', icon: ShoppingCart, permi: 'purchase:order:list' },
  { title: '生产工单', path: '/production/order', icon: Tickets, permi: 'production:order:list' },
  { title: '物料档案', path: '/project/info', icon: Box, permi: 'material:info:list' },
  { title: '数据连接', path: '/system/dispatch/source', icon: Connection, permi: 'dispatch:source:list' }
].filter((entry) => checkPermi([entry.permi]))

function loadInventory(): void {
  if (!hasInv) return
  loading.value = true
  getDashboardSummary()
    .then((res) => {
      summary.value = res.data || {}
    })
    .catch(() => {})
    .finally(() => {
      loading.value = false
    })
  getDashboardTodo()
    .then((res) => {
      todos.value = res.data || []
    })
    .catch(() => {})
}

function loadNotices(): void {
  noticeLoading.value = true
  listNoticeTop()
    .then((res) => {
      notices.value = (res.data || []).slice(0, 5)
      unreadCount.value = res.unreadCount ?? notices.value.filter((item: Notice) => !item.isRead).length
    })
    .catch(() => {})
    .finally(() => {
      noticeLoading.value = false
    })
}

function go(path: string): void {
  router.push(path)
}

/** 点击公告：先标记已读，再打开详情抽屉（复用顶栏公告组件） */
function openNotice(item: Notice): void {
  const id = item.noticeId
  if (id === null || id === undefined) return
  if (!item.isRead) {
    markNoticeRead(id).catch(() => {})
    item.isRead = true
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  }
  noticeViewRef.value?.open(id)
}

onMounted(() => {
  loadInventory()
  loadNotices()
})
</script>

<template>
  <div class="app-container home">
    <!-- 欢迎条 -->
    <section class="hero">
      <div class="hero-main">
        <div class="hero-greeting">{{ greeting }}，{{ displayName }}</div>
        <div class="hero-sub">
          <span>{{ today }}</span>
          <span class="hero-sep">·</span>
          <span>{{ heroHint }}</span>
        </div>
      </div>
      <div class="hero-actions">
        <el-button v-if="canReceipt" type="primary" size="small" @click="go('/inv/receipt')">
          <el-icon><Plus /></el-icon>
          新建入库
        </el-button>
        <el-button v-if="canStock" size="small" @click="go('/inv/stock')">
          <el-icon><Search /></el-icon>
          库存查询
        </el-button>
        <el-button v-if="canNotice" size="small" text @click="go('/system/notice')">全部公告</el-button>
      </div>
    </section>

    <!-- 库存 KPI -->
    <div v-if="hasInv" v-loading="loading" class="kpi-grid">
      <div v-for="card in kpiCards" :key="card.label" class="kpi-card">
        <div class="kpi-label">{{ card.label }}</div>
        <div class="kpi-value">{{ card.value }}</div>
        <div class="kpi-hint">{{ card.hint }}</div>
      </div>
    </div>

    <!-- 主区：待办 + 公告 / 快捷入口 -->
    <el-row :gutter="12" class="main-row">
      <el-col v-if="hasInv" :xs="24" :lg="16">
        <el-card v-loading="loading" shadow="never" class="panel todo-panel">
          <template #header>
            <div class="panel-head">
              <span class="panel-title">待办事项<em>未过账入库单</em></span>
              <el-tag size="small" type="warning" effect="plain">共 {{ summary.pendingReceiptCount ?? 0 }} 张</el-tag>
            </div>
          </template>
          <div v-if="!loading && todos.length === 0" class="todo-empty">
            <div class="todo-empty-icon">
              <el-icon><CircleCheck /></el-icon>
            </div>
            <p class="todo-empty-title">今日待办已清空</p>
            <p class="todo-empty-sub">暂无未过账的入库单，库存数据已是最新</p>
            <el-button v-if="canStock" link type="primary" @click="go('/inv/stock')">
              查看库存明细
            </el-button>
          </div>
          <el-table v-else :data="todos" size="small" height="404">
            <el-table-column prop="title" label="待办内容" min-width="240" show-overflow-tooltip />
            <el-table-column prop="docNo" label="单据编号" width="160" show-overflow-tooltip />
            <el-table-column prop="bizDate" label="业务日期" width="110" align="center" />
            <el-table-column label="操作" width="90" align="center">
              <template #default>
                <el-button link type="primary" @click="go('/inv/receipt')">去处理</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>

      <el-col :xs="24" :lg="hasInv ? 8 : 24">
        <el-card shadow="never" class="panel notice-panel">
          <template #header>
            <div class="panel-head">
              <span class="panel-title">系统公告</span>
              <span v-if="unreadCount > 0" class="unread-badge">{{ unreadCount }} 条未读</span>
            </div>
          </template>
          <div v-if="notices.length === 0" class="empty-hint empty-notice">
            {{ noticeLoading ? '加载中…' : '暂无公告' }}
          </div>
          <ul v-else class="notice-list">
            <li
              v-for="item in notices"
              :key="item.noticeId"
              class="notice-item"
              :class="{ 'is-unread': !item.isRead }"
              @click="openNotice(item)"
            >
              <span class="notice-dot"></span>
              <el-tag
                size="small"
                effect="plain"
                :type="item.noticeType === '1' ? 'warning' : 'success'"
                class="notice-tag"
              >
                {{ item.noticeType === '1' ? '通知' : '公告' }}
              </el-tag>
              <span class="notice-title" :title="item.noticeTitle">{{ item.noticeTitle }}</span>
              <span class="notice-date">{{ (item.gmtCreate || '').slice(5, 10) }}</span>
            </li>
          </ul>
        </el-card>

        <el-card v-if="quickEntries.length > 0" shadow="never" class="panel quick-panel">
          <template #header>
            <div class="panel-head">
              <span class="panel-title">快捷入口</span>
            </div>
          </template>
          <div class="quick-grid">
            <div v-for="entry in quickEntries" :key="entry.path" class="quick-item" @click="go(entry.path)">
              <el-icon class="quick-icon"><component :is="entry.icon" /></el-icon>
              <span class="quick-text">{{ entry.title }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <notice-detail-view ref="noticeViewRef" />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

/* ---------- 欢迎条 ---------- */
.hero {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  padding: 10px 14px 10px 16px;
  background: t.$surface;
  border: 1px solid t.$border;
  border-radius: t.$radius-card;

  &::before {
    content: '';
    position: absolute;
    top: 8px;
    bottom: 8px;
    left: 0;
    width: 3px;
    background: t.$accent-600;
    border-radius: 0 t.$radius-sm t.$radius-sm 0;
  }
}

.hero-greeting {
  display: flex;
  align-items: center;
  gap: 8px;
  color: t.$heading;
  font-size: calc(var(--erp-font-base, 13px) + 3px);
  font-weight: 600;
  line-height: 1.3;
}

.hero-sub {
  margin-top: 3px;
  color: t.$text-2;
  font-size: t.$font-sm;
}

.hero-sep {
  margin: 0 6px;
  color: t.$text-4;
}

.hero-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

/* ---------- KPI ---------- */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

@media (max-width: 1440px) {
  .kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.kpi-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 92px;
  padding: 12px;
  background: t.$surface;
  border: 1px solid t.$border;
  border-radius: t.$radius-card;
  text-align: center;
  transition: border-color 0.2s;
}

.kpi-card:hover {
  border-color: t.$border-strong;
}

.kpi-label {
  color: t.$text-2;
  font-size: t.$font-sm;
}

.kpi-value {
  max-width: 100%;
  overflow: hidden;
  color: t.$heading;
  font-size: calc(var(--erp-font-base, 13px) + 7px);
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}

.kpi-hint {
  color: t.$text-3;
  font-size: t.$font-xs;
}

/* ---------- 面板通用 ---------- */
.main-row {
  // 左右两列等高：左卡片随右列内容拉伸，空态在剩余空间内垂直居中
  margin-bottom: 12px;

  .el-col {
    display: flex;
    flex-direction: column;
  }
}

@media (max-width: 1199px) {
  .main-row .el-col + .el-col {
    margin-top: 12px;
  }
}

.panel {
  width: 100%;

  & + .panel {
    margin-top: 12px;
  }

  :deep(.el-card__header) {
    display: flex;
    align-items: center;
    height: 40px;
    padding: 0 14px !important;
    box-sizing: border-box;
  }

  :deep(.el-card__body) {
    padding: 0 !important;
  }
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.panel-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: t.$text-1;
  font-size: t.$font-base;
  font-weight: 600;

  em {
    color: t.$text-3;
    font-size: t.$font-xs;
    font-style: normal;
    font-weight: normal;
  }
}

.empty-hint {
  padding: 28px 0;
  color: t.$text-4;
  font-size: t.$font-sm;
  text-align: center;
}

.todo-panel {
  flex: 1;
  display: flex;
  flex-direction: column;

  :deep(.el-card__body) {
    display: flex;
    flex-direction: column;
    flex: 1;
  }
}

/* 待办清空态：图标 + 说明 + 下一步入口，占满剩余空间避免大片留白 */
.todo-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  padding: 24px;
  text-align: center;
}

.todo-empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-bottom: 10px;
  background: t.$success-bg;
  border: 1px solid t.$success-border;
  border-radius: 50%;
  color: t.$success;
  font-size: 22px;
}

.todo-empty-title {
  margin: 0;
  color: t.$text-1;
  font-size: t.$font-base;
  font-weight: 600;
}

.todo-empty-sub {
  margin: 4px 0 8px;
  color: t.$text-3;
  font-size: t.$font-sm;
}

.empty-notice {
  padding: 40px 0;
}

/* ---------- 公告 ---------- */
.notice-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.notice-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px;
  border-bottom: 1px solid t.$border-light;
  cursor: pointer;
  transition: background 0.15s;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: t.$surface-2;
  }
}

.notice-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  background: transparent;
  border-radius: 50%;
}

.notice-item.is-unread .notice-dot {
  background: t.$accent-600;
}

.notice-tag {
  flex-shrink: 0;
}

.notice-item .notice-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: t.$text-1;
  font-size: t.$font-sm;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.notice-item:not(.is-unread) .notice-title {
  color: t.$text-3;
}

.notice-date {
  flex-shrink: 0;
  color: t.$text-4;
  font-size: t.$font-xs;
  font-variant-numeric: tabular-nums;
}

.unread-badge {
  color: t.$accent;
  font-size: t.$font-xs;
}

/* ---------- 快捷入口 ---------- */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 14px 12px;
}

.quick-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 10px;
  background: t.$surface;
  border: 1px solid t.$border;
  border-radius: t.$radius;
  color: t.$text-1;
  font-size: t.$font-sm;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;

  &:hover {
    background: t.$surface-2;
    border-color: t.$accent-600;
  }
}

.quick-icon {
  color: t.$accent-600;
  font-size: 15px;
}

.quick-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
