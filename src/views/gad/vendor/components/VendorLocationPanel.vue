<script setup lang="ts">
import { computed } from 'vue'

import LocationSelect from '@/components/gad/common/selector/LocationSelect.vue'
import type { Id } from '@/types/gad/vendor/vendor'

/**
 * 服务区域面板（GAD-FE-04.4.7.4）。
 *
 * 两种情况，必须区分清楚，不能混着用：
 *
 * 1. `locationsEnabled = true`：`gad_service_provider_location` 关联表已落地，
 *    用地点主档 site 层级多选（`LocationSelect` 已支持 multiple，见组件 props）；
 * 2. `locationsEnabled = false`（当前默认）：DDL 只有 `service_area` 文本列，
 *    面板退化为「服务区域说明」输入框，并说明为什么不能多选。
 *
 * 之所以不直接把地点 ID 塞进 `service_area`，是因为那会把一个文本列变成
 * 无处校验的 ID 串：既不能按地点检索，也没法保证地点属于当前公司。
 */
const props = withDefaults(
  defineProps<{
    /** 地点 ID 列表：仅在 locationsEnabled 时有意义 */
    modelValue: Id[]
    /** DDL `service_area` 文本 */
    serviceArea?: string
    companyId?: Id
    disabled?: boolean
    /** 关联表是否已落地（待 D-6 裁决） */
    locationsEnabled?: boolean
  }>(),
  {
    serviceArea: '',
    disabled: false,
    locationsEnabled: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: Id[]]
  'update:serviceArea': [value: string]
}>()

const locationIds = computed({
  get: () => props.modelValue,
  set: (value: Id[]) => emit('update:modelValue', value)
})

const areaText = computed({
  get: () => props.serviceArea ?? '',
  set: (value: string) => emit('update:serviceArea', value)
})
</script>

<template>
  <el-form-item label="服务区域">
    <div class="location-panel">
      <LocationSelect
        v-if="props.locationsEnabled"
        v-model="locationIds"
        :company-id="props.companyId"
        multiple
        :disabled="props.disabled || !props.companyId"
        placeholder="请选择服务区域（可多选）"
      />

      <el-input
        v-else
        v-model="areaText"
        type="textarea"
        :rows="2"
        maxlength="500"
        show-word-limit
        :disabled="props.disabled"
        placeholder="如：苏州工业园区、昆山厂区（可填写范围说明）"
      />

      <p class="location-panel__hint">
        {{
          props.locationsEnabled
            ? '地点来自地点主档（site），GAD 只保存地点 ID，不复制地点名称。'
            : '服务区域当前存为说明文本（DDL service_area）；升级为地点主档多选需先新增地点关联表。'
        }}
      </p>
    </div>
  </el-form-item>
</template>

<style scoped>
.location-panel {
  width: 100%;
}

.location-panel__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
