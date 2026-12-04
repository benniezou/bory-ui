<script setup lang="ts" name="AssetEquipmentForm">
/**
 * 设备扩展表单（仅 EQUIPMENT）
 *
 * - 随建档整单提交，编辑主档时不回传（后端显式拒绝）
 * - 设备类型必填；保养周期默认 30 天，运行状态默认正常
 */
import type { AssetEquipmentInfo } from '@/types/api/asset/info'

const props = defineProps<{ modelValue: AssetEquipmentInfo }>()

const { erp_asset_equipment_type, erp_asset_running_status } = useDict(
  'erp_asset_equipment_type',
  'erp_asset_running_status',
)

const model = computed(() => props.modelValue)
</script>

<template>
  <el-row :gutter="16">
    <el-col :span="8">
      <el-form-item label="设备类型" required>
        <el-select v-model="model.equipmentType" placeholder="请选择设备类型" style="width: 100%">
          <el-option v-for="item in erp_asset_equipment_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="所属车间">
        <el-input v-model="model.workshopName" placeholder="如：一号车间" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="产线编码">
        <el-input v-model="model.prodLineCode" placeholder="如：L01" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="额定功率">
        <el-input-number v-model="model.ratedPowerKw" :min="0" :precision="2" :controls="false" style="width: 100%" />
        <span class="unit-suffix">kW</span>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="电压规格">
        <el-input v-model="model.voltageSpec" placeholder="如：380V" maxlength="32" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="保养周期">
        <el-input-number v-model="model.maintenanceCycleDays" :min="1" :precision="0" style="width: 100%" />
        <span class="unit-suffix">天</span>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="上次保养">
        <el-date-picker v-model="model.lastMaintainDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="下次保养">
        <el-date-picker v-model="model.nextMaintainDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="运行状态">
        <el-select v-model="model.runningStatus" style="width: 100%">
          <el-option v-for="item in erp_asset_running_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-col>
  </el-row>
</template>

<style scoped>
.unit-suffix {
  margin-left: 6px;
  color: #909399;
  font-size: 12px;
}
</style>
