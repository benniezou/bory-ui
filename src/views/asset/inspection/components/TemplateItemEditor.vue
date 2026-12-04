<script setup lang="ts" name="AssetTemplateItemEditor">
/**
 * 点检模板检查项编辑器
 *
 * - 行内增删与上下移，sortOrder 按当前顺序提交
 * - NUMERIC 项可配上下限（可空，越界由服务端强制异常）；BOOLEAN 项只填结论
 */
import type { AssetInspectionTemplateItem } from '@/types/api/asset/inspection'

const props = defineProps<{ modelValue: AssetInspectionTemplateItem[] }>()
const emit = defineEmits<{ 'update:modelValue': [AssetInspectionTemplateItem[]] }>()

const { erp_asset_value_type } = useDict('erp_asset_value_type')

const rows = computed(() => props.modelValue || [])

function update(list: AssetInspectionTemplateItem[]) {
  emit('update:modelValue', list)
}

function addRow() {
  update([...rows.value, { itemName: '', valueType: 'NUMERIC', sortOrder: rows.value.length + 1 }])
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

function onValueTypeChange(row: AssetInspectionTemplateItem) {
  if (row.valueType === 'BOOLEAN') {
    row.lowerLimit = undefined
    row.upperLimit = undefined
    row.unit = undefined
  }
}
</script>

<template>
  <div>
    <el-table :data="rows" border size="small">
      <el-table-column label="#" type="index" width="45" align="center" />
      <el-table-column label="检查项名称" min-width="170">
        <template #default="scope">
          <el-input v-model="scope.row.itemName" placeholder="如：主轴温度" maxlength="128" />
        </template>
      </el-table-column>
      <el-table-column label="点检方法" min-width="170">
        <template #default="scope">
          <el-input v-model="scope.row.checkMethod" placeholder="如：红外测温" maxlength="255" />
        </template>
      </el-table-column>
      <el-table-column label="值类型" width="120">
        <template #default="scope">
          <el-select v-model="scope.row.valueType" style="width: 100%" @change="onValueTypeChange(scope.row)">
            <el-option v-for="item in erp_asset_value_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="下限" width="110">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.lowerLimit"
            :precision="2"
            :controls="false"
            :disabled="scope.row.valueType !== 'NUMERIC'"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="上限" width="110">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.upperLimit"
            :precision="2"
            :controls="false"
            :disabled="scope.row.valueType !== 'NUMERIC'"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="单位" width="90">
        <template #default="scope">
          <el-input v-model="scope.row.unit" :disabled="scope.row.valueType !== 'NUMERIC'" maxlength="20" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" align="center">
        <template #default="scope">
          <el-button link type="primary" icon="Top" :disabled="scope.$index === 0" @click="moveRow(scope.$index, -1)" />
          <el-button
            link
            type="primary"
            icon="Bottom"
            :disabled="scope.$index === rows.length - 1"
            @click="moveRow(scope.$index, 1)"
          />
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>
    <el-button type="primary" plain icon="Plus" size="small" style="margin-top: 8px" @click="addRow">添加检查项</el-button>
  </div>
</template>
