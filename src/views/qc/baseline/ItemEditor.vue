<script setup lang="ts" name="QcItemEditor">
/**
 * 检验项目行内编辑器
 *
 * - 项目明细随基线整单保存：父组件持有 items，本组件只做行增删与字段编辑
 * - 值类型 NUMERIC 时录入标准值与上下限，BOOLEAN/TEXT 只录检验方法
 * - 项目编码在同一标准内必须唯一（提交时由父组件与后端双重校验）
 */
import type { QcItem } from '@/types/api/qc/baseline'

const props = defineProps<{ modelValue: QcItem[] }>()
const emit = defineEmits<{ 'update:modelValue': [rows: QcItem[]] }>()

const { proxy } = getCurrentInstance()
const { qc_item_category, qc_defect_level, qc_value_type } = useDict(
  'qc_item_category',
  'qc_defect_level',
  'qc_value_type',
)

const rows = computed({
  get: () => props.modelValue,
  set: (value: QcItem[]) => emit('update:modelValue', value),
})

function addRow() {
  rows.value.push({
    itemCode: '',
    itemName: '',
    itemCategory: 'DIMENSION',
    defectLevel: 'MAJOR',
    valueType: 'NUMERIC',
    isMandatory: '1',
    sortOrder: rows.value.length + 1,
  })
}

function removeRow(index: number) {
  proxy.$modal.confirm('是否确认移除该检验项目？').then(() => {
    rows.value.splice(index, 1)
    rows.value.forEach((row: QcItem, i: number) => {
      row.sortOrder = i + 1
    })
  }).catch(() => {})
}
</script>

<template>
  <div class="item-editor">
    <div class="section-header">
      <span>检验项目明细（{{ rows.length }} 项）</span>
      <el-button size="small" type="primary" plain icon="Plus" @click="addRow">新增项目</el-button>
    </div>
    <el-table :data="rows" border size="small" max-height="360">
      <el-table-column label="排序" width="70" align="center">
        <template #default="scope">
          <el-input-number v-model="scope.row.sortOrder" :min="1" :precision="0" size="small" controls-position="right" style="width: 58px" />
        </template>
      </el-table-column>
      <el-table-column label="项目编码" width="130">
        <template #default="scope">
          <el-input v-model="scope.row.itemCode" size="small" placeholder="必填" />
        </template>
      </el-table-column>
      <el-table-column label="项目名称" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.itemName" size="small" placeholder="必填" />
        </template>
      </el-table-column>
      <el-table-column label="项目分类" width="125">
        <template #default="scope">
          <el-select v-model="scope.row.itemCategory" size="small" style="width: 100%">
            <el-option v-for="item in qc_item_category" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="缺陷等级" width="105">
        <template #default="scope">
          <el-select v-model="scope.row.defectLevel" size="small" style="width: 100%">
            <el-option v-for="item in qc_defect_level" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="值类型" width="105">
        <template #default="scope">
          <el-select v-model="scope.row.valueType" size="small" style="width: 100%">
            <el-option v-for="item in qc_value_type" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="标准值" width="110">
        <template #default="scope">
          <el-input-number
            v-if="scope.row.valueType === 'NUMERIC'"
            v-model="scope.row.standardVal"
            :precision="6"
            :controls="false"
            size="small"
            style="width: 100%"
          />
          <span v-else class="text-muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="下限 LSL" width="110">
        <template #default="scope">
          <el-input-number
            v-if="scope.row.valueType === 'NUMERIC'"
            v-model="scope.row.lowerLimit"
            :precision="6"
            :controls="false"
            size="small"
            style="width: 100%"
          />
          <span v-else class="text-muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="上限 USL" width="110">
        <template #default="scope">
          <el-input-number
            v-if="scope.row.valueType === 'NUMERIC'"
            v-model="scope.row.upperLimit"
            :precision="6"
            :controls="false"
            size="small"
            style="width: 100%"
          />
          <span v-else class="text-muted">-</span>
        </template>
      </el-table-column>
      <el-table-column label="单位" width="90">
        <template #default="scope">
          <el-input v-model="scope.row.unit" size="small" placeholder="可选" />
        </template>
      </el-table-column>
      <el-table-column label="检具" width="120">
        <template #default="scope">
          <el-input v-model="scope.row.inspectionTool" size="small" placeholder="可选" />
        </template>
      </el-table-column>
      <el-table-column label="检验方法" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.inspectionMethod" size="small" placeholder="目视/量具/功能测试" />
        </template>
      </el-table-column>
      <el-table-column label="必检" width="70" align="center">
        <template #default="scope">
          <el-switch v-model="scope.row.isMandatory" active-value="1" inactive-value="0" size="small" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="70" align="center" fixed="right">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)">移除</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 10px;
  padding-left: 8px;
  border-left: 3px solid #409eff;
}
.text-muted {
  color: #909399;
}
</style>
