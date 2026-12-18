<template>
  <div>
    <el-alert
      v-if="readonly"
      type="warning"
      :closable="false"
      show-icon
      title="系统顶级领域根用途固定为 SYSTEM，不可配置多用途。"
      style="margin-bottom: 10px"
    />
    <div v-else class="usage-toolbar">
      <span class="usage-tip">
        支持一地多用途配置；每个地点有且仅有一个“主要用途”，且用途必须在所属领域允许范围内。
      </span>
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
          <el-select
            v-model="scope.row.usageCode"
            placeholder="请选择用途"
            :disabled="readonly"
            style="width: 100%"
          >
            <el-option v-for="item in usageOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="主要用途" width="110" align="center">
        <template #default="scope">
          <el-radio
            :model-value="primaryIndex"
            :value="scope.$index"
            :disabled="readonly"
            @change="setPrimary(scope.$index)"
          >
            主用途
          </el-radio>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="scope">
          <el-switch
            v-model="scope.row.status"
            active-value="ENABLED"
            inactive-value="DISABLED"
            :disabled="readonly || scope.row.isPrimary === 1"
          />
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.remark" placeholder="选填" maxlength="500" :disabled="readonly" />
        </template>
      </el-table-column>
      <el-table-column v-if="!readonly" label="操作" width="75" align="center">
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
 * 地点用途配置面板（一地多用途 + 唯一主用途，地点 V2）
 *
 * - 用途候选项按所属领域允许集合过滤（/site/meta.domainUsages）
 * - 主用途固定启用，移除按钮禁用；系统顶级领域根只读
 * - 保存为整体重建：后端先逻辑删除旧配置再逐条插入，并同步 site.primary_usage
 */
import { ElMessage } from 'element-plus'
import { listSiteUsages, saveSiteUsages } from '@/api/gad/site'
import type {
  SiteDomainCode,
  SiteMeta,
  SiteUsageCode,
  SiteUsageForm,
} from '@/types/api/gad/site'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = withDefaults(
  defineProps<{
    siteId: string
    domainCode?: SiteDomainCode
    readonly?: boolean
    meta?: SiteMeta
  }>(),
  { readonly: false }
)
const emit = defineEmits<{ (e: 'updated'): void }>()

/** 用途字典（meta 未加载时兜底） */
const { erp_site_usage } = useDict('erp_site_usage')

const list = ref<SiteUsageForm[]>([])
const loading = ref(false)
const saving = ref(false)

const primaryIndex = computed(() => list.value.findIndex((item: SiteUsageForm) => item.isPrimary === 1))

const usageOptions = computed<Array<{ value: string; label: string }>>(() => {
  if (props.meta) {
    const allowed = props.domainCode ? props.meta.domainUsages[props.domainCode] : undefined
    return props.meta.usages
      .filter((item: { code: string; label: string }) => !allowed || allowed.includes(item.code as SiteUsageCode))
      .map((item: { code: string; label: string }) => ({ value: item.code, label: item.label }))
  }
  if (props.domainCode) {
    return erp_site_usage.value
      .filter((item: { value: string }) => item.value !== 'SYSTEM')
      .map((item: { value: string; label: string }) => ({ value: item.value, label: item.label }))
  }
  return erp_site_usage.value
    .filter((item: { value: string }) => item.value !== 'SYSTEM')
    .map((item: { value: string; label: string }) => ({ value: item.value, label: item.label }))
})

const allowedCodeSet = computed(() => new Set(usageOptions.value.map((item: { value: string; label: string }) => item.value)))

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId ? `${normalized.message}（追踪号 ${normalized.traceId}）` : normalized.message
}

function setPrimary(index: number) {
  list.value.forEach((item: SiteUsageForm, i: number) => {
    item.isPrimary = i === index ? 1 : 0
    if (i === index) item.status = 'ENABLED'
  })
}

function addUsage() {
  const used = new Set(list.value.map((item: SiteUsageForm) => item.usageCode))
  const firstFree = usageOptions.value.find((item: { value: string; label: string }) => !used.has(item.value as SiteUsageCode))
  if (!firstFree) {
    ElMessage.warning('所属领域允许的用途已全部配置，无可添加项')
    return
  }
  list.value.push({
    siteId: props.siteId,
    usageCode: firstFree.value as SiteUsageCode,
    isPrimary: list.value.length === 0 ? 1 : 0,
    status: 'ENABLED',
    remark: '',
  })
}

function removeUsage(index: number) {
  list.value.splice(index, 1)
}

function load() {
  if (!props.siteId) {
    list.value = []
    return
  }
  loading.value = true
  listSiteUsages(props.siteId)
    .then((res) => {
      list.value = (res.data || []).map((usage) => ({
        id: usage.id,
        siteId: usage.siteId,
        usageCode: (usage.usageCode || '') as SiteUsageCode,
        isPrimary: usage.isPrimary ?? 0,
        status: usage.status || 'ENABLED',
        remark: usage.remark || '',
      }))
    })
    .catch((error) => {
      list.value = []
      ElMessage.error(`用途配置加载失败：${errorMessage(error)}`)
    })
    .finally(() => {
      loading.value = false
    })
}

function save() {
  if (props.readonly) return
  if (list.value.length === 0 || primaryIndex.value < 0) {
    ElMessage.warning('请至少配置一个主要用途')
    return
  }
  const codes = list.value.map((item: SiteUsageForm) => item.usageCode)
  if (codes.some((code: string | undefined) => !code || !allowedCodeSet.value.has(code))) {
    ElMessage.warning('存在不属于当前领域允许范围的用途，请调整后再保存')
    return
  }
  if (new Set(codes).size !== codes.length) {
    ElMessage.warning('存在重复的业务用途，请合并后再保存')
    return
  }
  saving.value = true
  saveSiteUsages(props.siteId, list.value)
    .then(() => {
      ElMessage.success('地点用途已更新并记录审计日志')
      emit('updated')
      load()
    })
    .catch((error) => {
      ElMessage.error(errorMessage(error))
    })
    .finally(() => {
      saving.value = false
    })
}

watch(() => [props.siteId, props.domainCode], load, { immediate: true })
</script>

<style scoped>
.usage-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.usage-tip {
  font-size: 12px;
  color: #6b7280;
}
</style>
