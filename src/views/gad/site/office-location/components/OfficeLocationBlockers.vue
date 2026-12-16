<script setup lang="ts">
import type { OfficeLocationBlocker } from '@/types/gad/site/office-location'
import {
  canOpenOfficeLocationBlockerRelated,
  officeLocationBlockerRelatedText,
  officeLocationBlockerSummary
} from '../office-location-view'

/**
 * 暂停 / 关闭阻止事项（GAD-FE-04.4.6.4）。
 *
 * 后端在 HTTP 200 的动作结果里用 `success:false + blockers` 表示「未执行」，
 * 也可能在 409 异常体里返回同样的 blockers。页面统一渲染成清单，
 * 并把 code / businessType / businessNo / businessId 原样展示，方便用户去处理关联业务。
 *
 * 两个硬约束：
 * 1. 不提供「强制关闭」按钮，是否允许关闭由后端状态机和业务条件裁决；
 * 2. 不用中文提示文本判断业务状态，阻止代码一律来自后端错误码字典。
 *
 * 「查看关联单据」只在后端给了 relatedBusinessId 时出现，不给死链。
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    blockers: OfficeLocationBlocker[]
    message?: string
    title?: string
  }>(),
  {
    message: '',
    title: '存在阻止事项，未执行操作'
  }
)

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  'view-related': [blocker: OfficeLocationBlocker]
}>()

function relatedText(row: OfficeLocationBlocker): string {
  return officeLocationBlockerRelatedText(row)
}

function canViewRelated(row: OfficeLocationBlocker): boolean {
  return canOpenOfficeLocationBlockerRelated(row)
}

function onViewRelated(row: OfficeLocationBlocker): void {
  if (!canViewRelated(row)) return
  emit('view-related', row)
}
</script>

<template>
  <el-dialog
    :model-value="props.modelValue"
    :title="props.title"
    width="720px"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p v-if="props.message" class="blocker__message">{{ props.message }}</p>

    <p v-if="props.blockers.length > 0" class="blocker__summary">
      {{ officeLocationBlockerSummary(props.blockers) }}
    </p>

    <el-table :data="props.blockers" border size="small" empty-text="后端未返回阻止事项明细">
      <el-table-column label="阻止代码" width="150">
        <template #default="{ row }">
          {{ row.code || '—' }}
        </template>
      </el-table-column>
      <el-table-column label="业务类型" width="130">
        <template #default="{ row }">
          {{ row.relatedBusinessType || '—' }}
        </template>
      </el-table-column>
      <el-table-column label="关联单据" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">
          {{ relatedText(row) }}
        </template>
      </el-table-column>
      <el-table-column prop="message" label="阻止原因" min-width="220" show-overflow-tooltip />
      <el-table-column label="数量" width="72" align="right">
        <template #default="{ row }">
          {{ row.count ?? '—' }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="80" align="center">
        <template #default="{ row }">
          <el-button v-if="canViewRelated(row)" link type="primary" @click="onViewRelated(row)">
            查看
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <p class="blocker__hint">
      以上业务未处理完前，档案状态不会改变；请按业务类型和关联单据处理后重试。
    </p>

    <template #footer>
      <el-button type="primary" @click="emit('update:modelValue', false)">知道了</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.blocker__message {
  margin: 0 0 12px;
  color: var(--el-color-warning);
  line-height: 1.6;
}

.blocker__summary {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.blocker__hint {
  margin: 12px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>
