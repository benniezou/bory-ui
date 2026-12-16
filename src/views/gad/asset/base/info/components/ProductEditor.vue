<script setup lang="ts" name="AssetProductEditor">
/**
 * 可生产产品行内编辑器（仅 EQUIPMENT）
 *
 * - 物料编码/名称快照由服务端按 materialId 回填，前端只选物料
 * - 同一资产下物料不可重复（后端按 uk 提前拒绝，前端先行提示）
 */
import type { AssetEquipmentProductRelation } from '@/types/api/gad/asset/base/info'
import type { MaterialOption } from '@/types/api/plm/material/info'
import { listMaterialOptions } from '@/api/plm/material/info'

const props = defineProps<{ modelValue: AssetEquipmentProductRelation[] }>()
const emit = defineEmits<{ 'update:modelValue': [rows: AssetEquipmentProductRelation[]] }>()

const materialOptions = ref<MaterialOption[]>([])

const rows = computed({
  get: () => props.modelValue,
  set: (value: AssetEquipmentProductRelation[]) => emit('update:modelValue', value),
})

function loadMaterials() {
  if (materialOptions.value.length > 0) return
  listMaterialOptions({ pageNum: 1, pageSize: 500, status: '0' }).then((res) => {
    materialOptions.value = res.data || []
  })
}

function addRow() {
  rows.value.push({})
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

loadMaterials()
</script>

<template>
  <div class="product-editor">
    <div class="section-header">
      <span>可生产产品（{{ rows.length }} 项）</span>
      <el-button size="small" type="primary" plain icon="Plus" @click="addRow">新增产品</el-button>
    </div>
    <el-table :data="rows" border size="small" max-height="300">
      <el-table-column label="物料" min-width="260">
        <template #default="scope">
          <el-select
            v-model="scope.row.materialId"
            filterable
            clearable
            placeholder="选择可生产物料"
            style="width: 100%"
            size="small"
          >
            <el-option
              v-for="item in materialOptions"
              :key="item.id"
              :label="`${item.materialCode} ${item.materialName}`"
              :value="item.id!"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="工序名称" width="180">
        <template #default="scope">
          <el-input v-model="scope.row.processName" size="small" placeholder="可选" maxlength="64" />
        </template>
      </el-table-column>
      <el-table-column label="标准产能(件/小时)" width="170">
        <template #default="scope">
          <el-input-number
            v-model="scope.row.standardCapacityPerHour"
            :min="0"
            :precision="2"
            :controls="false"
            size="small"
            style="width: 100%"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="80" align="center">
        <template #default="scope">
          <el-button link type="danger" icon="Delete" @click="removeRow(scope.$index)">移除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <div class="tip">物料编码与名称由服务端回填；同一物料只能登记一次。</div>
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
.tip {
  margin-top: 8px;
  color: #909399;
  font-size: 12px;
}
</style>
