<script setup lang="ts" name="EamInspectionTemplateItemEditor">
/**
 * 点检模板检查项编辑器（引用检查项库）
 *
 * - 行内选择项目库条目，展示名称/检查方式/库默认值；模板级可覆盖标准值/上下限/必填
 * - 行内增删与上下移，sortOrder 按当前顺序提交
 */
import type { InspectionItem, InspectionTemplateItem } from '@/types/api/gad/eam/inspection/inspection'
import { listItem } from '@/api/gad/eam/inspection/inspection'

const props = defineProps<{ modelValue: InspectionTemplateItem[] }>()
const emit = defineEmits<{ 'update:modelValue': [InspectionTemplateItem[]] }>()

const { proxy } = getCurrentInstance() as any

const rows = computed(() => props.modelValue || [])
const itemOptions = ref<InspectionItem[]>([])
const itemLoading = ref(false)

function loadItemOptions() {
  itemLoading.value = true
  listItem({ pageNum: 1, pageSize: 500, status: '1' })
    .then((res) => {
      itemOptions.value = res.rows || []
    })
    .catch(() => {
      proxy?.$modal.msgWarning('检查项库加载失败，请确认已授予点检项目查询权限')
    })
    .finally(() => {
      itemLoading.value = false
    })
}

loadItemOptions()

const itemMap = computed(() => {
  const map = new Map<string, InspectionItem>()
  itemOptions.value.forEach((item: InspectionItem) => {
    if (item.id) map.set(item.id, item)
  })
  return map
})

function update(list: InspectionTemplateItem[]) {
  emit('update:modelValue', list)
}

function addRow() {
  update([...rows.value, { itemId: undefined, sortOrder: rows.value.length + 1, requiredFlag: 1 }])
}

function removeRow(index: number) {
  const list = [...rows.value]
  list.splice(index, 1)
  update(list)
}

function moveRow(index: number, offset: number) {
  const target = index + offset
  if (target < 0 || target >= rows.value.length) return
  const list = [...rows.value]
  const [row] = list.splice(index, 1)
  list.splice(target, 0, row)
  update(list)
}

function onItemChange(row: InspectionTemplateItem) {
  // 切换项目库条目后清空模板级覆盖，回落到新项目的库默认值
  row.standardValue = undefined
  row.minValue = undefined
  row.maxValue = undefined
  const lib = row.itemId ? itemMap.value.get(row.itemId) : undefined
  row.requiredFlag = lib?.requiredFlag ?? 1
}

const libOf = (row: InspectionTemplateItem) => (row.itemId ? itemMap.value.get(row.itemId) : undefined)
const itemCodeOf = (row: InspectionTemplateItem) => row.itemCode || libOf(row)?.itemCode || ''
const itemNameOf = (row: InspectionTemplateItem) => row.itemName || libOf(row)?.itemName || ''
const checkMethodOf = (row: InspectionTemplateItem) => row.checkMethod || libOf(row)?.checkMethod || ''
const unitOf = (row: InspectionTemplateItem) => row.unit || libOf(row)?.unit || ''
const libStandardOf = (row: InspectionTemplateItem) => row.itemStandardValue ?? libOf(row)?.standardValue ?? ''
const libMinOf = (row: InspectionTemplateItem) => row.itemMinValue ?? libOf(row)?.minValue
const libMaxOf = (row: InspectionTemplateItem) => row.itemMaxValue ?? libOf(row)?.maxValue

function rangeText(row: InspectionTemplateItem): string {
  const min = libMinOf(row)
  const max = libMaxOf(row)
  if (min == null && max == null) return '-'
  return `${min ?? '-'} ~ ${max ?? '-'} ${unitOf(row)}`.trim()
}
</script>

<template>
  <div>
    <el-table v-loading="itemLoading" :data="rows" border size="small">
      <el-table-column label="#" type="index" width="45" align="center" />
      <el-table-column label="检查项（项目库）" min-width="220">
        <template #default="scope">
          <el-select
            v-model="scope.row.itemId"
            filterable
            clearable
            placeholder="选择检查项库条目"
            style="width: 100%"
            @change="onItemChange(scope.row)"
          >
            <el-option
              v-for="item in itemOptions"
              :key="item.id!"
              :label="`${item.itemCode} ${item.itemName}`"
              :value="item.id!"
            />
          </el-select>
          <div v-if="scope.row.itemId" class="row-meta">
            {{ checkMethodOf(scope.row) || '检查方式未配置' }} · 库范围 {{ rangeText(scope.row) }}
          </div>
        </template>
      </el-table-column>
      <el-table-column label="标准值(覆盖)" width="150">
        <template #default="scope">
          <el-input v-model="scope.row.standardValue" :placeholder="libStandardOf(scope.row) || '继承库标准值'" maxlength="255" />
        </template>
      </el-table-column>
      <el-table-column label="下限(覆盖)" width="120">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.minValue"
            :precision="2"
            :controls="false"
            :placeholder="libMinOf(scope.row) != null ? String(libMinOf(scope.row)) : '继承'"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="上限(覆盖)" width="120">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.maxValue"
            :precision="2"
            :controls="false"
            :placeholder="libMaxOf(scope.row) != null ? String(libMaxOf(scope.row)) : '继承'"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="必检" width="70" align="center">
        <template #default="scope">
          <el-switch v-model="scope.row.requiredFlag" :active-value="1" :inactive-value="0" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" align="center">
        <template #default="scope">
          <el-button link type="primary" icon="Top" :disabled="scope.$index === 0" @click="moveRow(scope.$index, -1)" />
          <el-button link type="primary" icon="Bottom" :disabled="scope.$index === rows.length - 1" @click="moveRow(scope.$index, 1)" />
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>
    <el-button type="primary" plain icon="Plus" size="small" style="margin-top: 8px" @click="addRow">添加检查项</el-button>
  </div>
</template>

<style scoped>
.row-meta {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}
</style>
