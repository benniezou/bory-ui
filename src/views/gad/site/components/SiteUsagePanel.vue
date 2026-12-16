<template>
  <div>
    <div class="usage-toolbar">
      <span class="usage-tip">支持一地多用途配置；每个地点有且仅有一个“主要用途”。</span>
      <div>
        <el-button v-hasPermi="['site:info:edit']" @click="addUsage">添加用途</el-button>
        <el-button
          v-hasPermi="['site:info:edit']"
          type="primary"
          :loading="saving"
          @click="save"
        >
          保存用途配置
        </el-button>
      </div>
    </div>

    <el-table v-loading="loading" :data="list" border size="small">
      <el-table-column label="业务用途" min-width="180">
        <template #default="scope">
          <el-select v-model="scope.row.usageCode" placeholder="请选择用途" style="width: 100%">
            <el-option v-for="item in erp_site_usage" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="主要用途" width="110" align="center">
        <template #default="scope">
          <el-radio :model-value="primaryIndex" :value="scope.$index" @change="setPrimary(scope.$index)">主用途</el-radio>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="scope">
          <el-switch
            v-model="scope.row.status"
            active-value="ENABLED"
            inactive-value="DISABLED"
            :disabled="scope.row.isPrimary === 1"
          />
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.remark" placeholder="选填" maxlength="500" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="75" align="center">
        <template #default="scope">
          <el-button
            link
            type="danger"
            :disabled="scope.row.isPrimary === 1"
            @click="removeUsage(scope.$index)"
          >
            移除
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts" name="SiteUsagePanel">
/**
 * 地点用途配置面板（一地多用途 + 唯一主用途）
 *
 * - 主用途固定启用，移除按钮禁用
 * - 保存为整体重建：后端先逻辑删除旧配置再逐条插入，并同步 site.primary_usage
 * - 保存成功后追加 USAGE_CHANGE 审计日志，emit updated 让父页面刷新详情
 */
import { listSiteUsages, saveSiteUsages } from '@/api/gad/site'
import type { SiteUsageForm, SiteUsageCode } from '@/types/api/gad/site'

const props = defineProps<{ siteId: string }>()
const emit = defineEmits<{ (e: 'updated'): void }>()

const { proxy } = getCurrentInstance()

/** 用途与状态字典 */
const { erp_site_usage } = useDict('erp_site_usage')

const list = ref<SiteUsageForm[]>([])
const loading = ref(false)
const saving = ref(false)

const primaryIndex = computed(() => list.value.findIndex((item: SiteUsageForm) => item.isPrimary === 1))

function setPrimary(index: number) {
  list.value.forEach((item: SiteUsageForm, i: number) => {
    item.isPrimary = i === index ? 1 : 0
    if (i === index) item.status = 'ENABLED'
  })
}

function addUsage() {
  const used = new Set(list.value.map((item: SiteUsageForm) => item.usageCode))
  const firstFree = erp_site_usage.value.find((dict: { value: string; label: string }) => !used.has(dict.value as SiteUsageCode))
  list.value.push({
    siteId: props.siteId,
    usageCode: (firstFree?.value || 'GENERAL') as SiteUsageCode,
    isPrimary: list.value.length === 0 ? 1 : 0,
    status: 'ENABLED',
    remark: '',
  })
}

function removeUsage(index: number) {
  list.value.splice(index, 1)
}

function load() {
  if (!props.siteId) return
  loading.value = true
  listSiteUsages(props.siteId)
    .then((res) => {
      list.value = (res.data || []).map((usage) => ({
        id: usage.id,
        siteId: usage.siteId,
        usageCode: usage.usageCode || 'GENERAL',
        isPrimary: usage.isPrimary ?? 0,
        status: usage.status || 'ENABLED',
        remark: usage.remark || '',
      }))
    })
    .finally(() => {
      loading.value = false
    })
}

function save() {
  if (list.value.length === 0 || primaryIndex.value < 0) {
    proxy?.$modal.msgWarning('请至少配置一个主要用途')
    return
  }
  const codes = list.value.map((item: SiteUsageForm) => item.usageCode)
  if (new Set(codes).size !== codes.length) {
    proxy?.$modal.msgWarning('存在重复的业务用途，请合并后再保存')
    return
  }
  saving.value = true
  saveSiteUsages(props.siteId, list.value)
    .then(() => {
      proxy?.$modal.msgSuccess('地点用途已更新并记录审计日志')
      emit('updated')
      load()
    })
    .finally(() => {
      saving.value = false
    })
}

watch(() => props.siteId, load, { immediate: true })
</script>

<style scoped>
.usage-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.usage-tip {
  font-size: 12px;
  color: #6b7280;
}
</style>
