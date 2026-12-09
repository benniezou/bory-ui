<script setup lang="ts" name="ProjectSerialSetting">
/**
 * 项目编码规则
 *
 * 项目编号复用编码中心的 PROJECT 规则（PRJ-yyyyMM-00001），
 * 任务/预算/成本等单据使用 PM_ 前缀规则；规则的增改与发号在“编码规则管理”中完成。
 */
import { useRouter } from 'vue-router'
import type { SysNumberRule } from '@/types'
import { listRule } from '@/api/system/number'

const router = useRouter()
const loading = ref(false)
const list = ref<SysNumberRule[]>([])
const keyword = ref('')

const statusLabels: Record<number, string> = { 0: '草稿', 1: '启用', 2: '停用' }

function load() {
  loading.value = true
  listRule({ pageNum: 1, pageSize: 500 })
    .then((res) => {
      const rows = (res.rows || []) as unknown as SysNumberRule[]
      list.value = rows.filter((rule) => {
        const code = rule.ruleCode || ''
        const isPm = code === 'PROJECT' || code.startsWith('PM')
        if (!isPm) return false
        if (!keyword.value) return true
        const text = `${rule.ruleCode} ${rule.ruleName} ${rule.businessType}`.toLowerCase()
        return text.includes(keyword.value.toLowerCase())
      })
    })
    .finally(() => {
      loading.value = false
    })
}

function openDesigner() {
  router.push({ path: '/system/number-rule' })
}

load()
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="项目编号复用编码中心的 PROJECT 规则（PRJ-yyyyMM-00001）；新增/修改规则、查看发号日志请进入编码规则管理。"
      class="tip"
    />
    <div class="page-toolbar">
      <el-input v-model="keyword" placeholder="规则编码 / 名称 / 业务类型" clearable style="width: 240px" @keyup.enter="load" />
      <el-button type="primary" @click="load">查询</el-button>
      <el-button type="primary" plain @click="openDesigner">编码规则管理</el-button>
    </div>

    <el-table v-loading="loading" :data="list" size="small" border>
      <el-table-column label="规则编码" prop="ruleCode" width="170" show-overflow-tooltip />
      <el-table-column label="规则名称" prop="ruleName" min-width="160" show-overflow-tooltip />
      <el-table-column label="业务类型" prop="businessType" width="150" show-overflow-tooltip />
      <el-table-column label="版本" prop="version" width="70" align="center" />
      <el-table-column label="重置周期" width="90" align="center">
        <template #default="{ row }">
          {{ { NEVER: '不重置', DAILY: '按日', MONTHLY: '按月', YEARLY: '按年' }[row.resetType as string] || row.resetType }}
        </template>
      </el-table-column>
      <el-table-column label="流水范围" width="90" align="center">
        <template #default="{ row }">
          {{ { GLOBAL: '全局', COMPANY: '按公司', SITE: '工厂', CATEGORY: '按分类', CUSTOM: '自定义' }[row.sequenceScope as string] || row.sequenceScope }}
        </template>
      </el-table-column>
      <el-table-column label="流水长度" prop="sequenceLength" width="90" align="center" />
      <el-table-column label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="row.status === 1 ? 'success' : row.status === 2 ? 'info' : 'warning'">
            {{ statusLabels[row.status as number] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="更新时间" prop="gmtModified" width="160" align="center" />
    </el-table>
    <el-empty v-if="!loading && list.length === 0" description="暂无项目相关编码规则" :image-size="70" />
  </div>
</template>

<style scoped>
.tip {
  margin-bottom: 10px;
}

.page-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--el-border-color);
  margin-bottom: 10px;
}
</style>
