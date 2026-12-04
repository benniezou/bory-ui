<script setup lang="ts" name="AssetComputerForm">
/**
 * 电脑扩展表单（仅 COMPUTER）
 *
 * - 随建档整单提交，编辑主档时不回传（后端显式拒绝）
 * - 电脑类型必填，其余为资产标签上的可选信息
 */
import type { AssetComputerInfo } from '@/types/api/asset/info'

const props = defineProps<{ modelValue: AssetComputerInfo }>()

const { erp_asset_computer_type } = useDict('erp_asset_computer_type')

const model = computed(() => props.modelValue)
</script>

<template>
  <el-row :gutter="16">
    <el-col :span="8">
      <el-form-item label="电脑类型" required>
        <el-select v-model="model.computerType" placeholder="请选择电脑类型" style="width: 100%">
          <el-option v-for="item in erp_asset_computer_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="CPU 型号">
        <el-input v-model="model.cpuModel" placeholder="如：i7-13700" maxlength="128" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="内存">
        <el-input-number v-model="model.memoryGb" :min="0" :precision="0" :controls="false" style="width: 100%" />
        <span class="unit-suffix">GB</span>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="磁盘规格">
        <el-input v-model="model.diskSpec" placeholder="如：512G SSD" maxlength="128" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="操作系统">
        <el-input v-model="model.osVersion" placeholder="如：Windows 11" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="MAC 地址">
        <el-input v-model="model.macAddress" placeholder="如：00-1A-2B-3C-4D-5E" maxlength="32" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="IP 地址">
        <el-input v-model="model.ipAddress" placeholder="如：192.168.1.20" maxlength="64" />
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
