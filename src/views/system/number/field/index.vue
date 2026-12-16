<template>
  <div class="app-container number-field">
    <el-form :inline="true" class="compact-form">
      <el-form-item label="业务类型">
        <el-select v-model="businessType" filterable allow-create default-first-option clearable
                   placeholder="选择业务类型查看可用字段" style="width: 280px" @change="loadFields">
          <el-option v-for="item in businessOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-form>

    <el-tabs v-model="activeTab">
      <el-tab-pane label="业务字段目录" name="fields">
        <el-alert type="info" :closable="false" show-icon class="mb8"
                  title="动态片段（公司/工厂/部门/分类/字段/映射）只能引用此目录中的字段；目录由后端维护，页面只读。" />
        <el-table :data="fields" border size="small">
          <el-table-column label="字段标识" prop="field" min-width="160">
            <template #default="scope"><span class="mono">{{ scope.row.field }}</span></template>
          </el-table-column>
          <el-table-column label="显示名称" prop="label" min-width="140" />
          <el-table-column label="说明" min-width="220" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.description || '-' }}</template>
          </el-table-column>
          <el-table-column label="可用于条件" width="100" align="center">
            <template #default="scope">
              <el-tag :type="scope.row.conditionField === false ? 'info' : 'success'" size="small">
                {{ scope.row.conditionField === false ? '否' : '是' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="可用于流水范围" width="130" align="center">
            <template #default="scope">
              <el-tag :type="scope.row.scopeField === false ? 'info' : 'success'" size="small">
                {{ scope.row.scopeField === false ? '否' : '是' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="片段类型" name="segments">
        <el-table :data="segmentTypes" border size="small">
          <el-table-column label="类型代码" prop="code" width="140">
            <template #default="scope"><span class="mono">{{ scope.row.code }}</span></template>
          </el-table-column>
          <el-table-column label="名称" prop="label" width="140" />
          <el-table-column label="说明" prop="description" min-width="260" show-overflow-tooltip />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="日期格式" name="dates">
        <el-table :data="dateFormats" border size="small">
          <el-table-column label="格式" prop="value" width="160">
            <template #default="scope"><span class="mono">{{ scope.row.value }}</span></template>
          </el-table-column>
          <el-table-column label="示例" prop="label" min-width="200" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="重置周期 / 流水范围" name="others">
        <el-row :gutter="12">
          <el-col :span="12">
            <div class="tab-title">重置周期</div>
            <el-table :data="resetTypes" border size="small">
              <el-table-column label="代码" prop="code" width="110">
                <template #default="scope"><span class="mono">{{ scope.row.code || scope.row.value }}</span></template>
              </el-table-column>
              <el-table-column label="说明" prop="label" min-width="160" />
            </el-table>
          </el-col>
          <el-col :span="12">
            <div class="tab-title">流水范围</div>
            <el-table :data="sequenceScopes" border size="small">
              <el-table-column label="代码" prop="code" width="110">
                <template #default="scope"><span class="mono">{{ scope.row.code || scope.row.value }}</span></template>
              </el-table-column>
              <el-table-column label="说明" prop="label" min-width="160" />
            </el-table>
          </el-col>
        </el-row>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts" name="NumberField">
import { getDateFormats, getResetTypes, getSegmentTypes, getSequenceScopes, listBusinessTypes, listFields } from '@/api/system/number/number'
import type { NumberFieldOption, NumberOption } from '@/types'

const activeTab = ref<string>('fields')
const businessType = ref<string>('')
const fields = ref<NumberFieldOption[]>([])
const businessOptions = ref<NumberOption[]>([])
const segmentTypes = ref<NumberOption[]>([])
const dateFormats = ref<NumberOption[]>([])
const resetTypes = ref<NumberOption[]>([])
const sequenceScopes = ref<NumberOption[]>([])

function loadFields() {
  listFields(businessType.value || undefined).then(response => {
    fields.value = response.data || []
  })
}

onMounted(() => {
  listBusinessTypes().then(response => {
    businessOptions.value = response.data || []
    if (businessOptions.value.length) {
      businessType.value = String(businessOptions.value[0].value)
      loadFields()
    }
  })
  getSegmentTypes().then(response => { segmentTypes.value = response.data || [] })
  getDateFormats().then(response => { dateFormats.value = response.data || [] })
  getResetTypes().then(response => { resetTypes.value = response.data || [] })
  getSequenceScopes().then(response => { sequenceScopes.value = response.data || [] })
  loadFields()
})
</script>

<style scoped>
.compact-form :deep(.el-form-item) { margin-bottom: 8px; }
.mono { font-family: var(--el-font-family-mono, monospace); }
.tab-title { font-weight: 600; font-size: 13px; margin-bottom: 8px; }
.mb8 { margin-bottom: 8px; }
</style>
