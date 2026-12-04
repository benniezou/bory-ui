<script setup lang="ts" name="AssetServerForm">
/**
 * 服务器扩展表单（仅 SERVER）
 *
 * - 随建档整单提交，编辑主档时不回传（后端显式拒绝）
 * - 主机名必填，管理/业务 IP 用于机房巡检定位
 */
import type { AssetServerInfo } from '@/types/api/asset/info'

const props = defineProps<{ modelValue: AssetServerInfo }>()

const model = computed(() => props.modelValue)
</script>

<template>
  <el-row :gutter="16">
    <el-col :span="8">
      <el-form-item label="主机名" required>
        <el-input v-model="model.hostname" placeholder="如：app-prod-01" maxlength="128" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="机柜编号">
        <el-input v-model="model.cabinetNo" placeholder="如：A-03" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="CPU 核数">
        <el-input-number v-model="model.cpuCores" :min="0" :precision="0" :controls="false" style="width: 100%" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="内存">
        <el-input-number v-model="model.memoryGb" :min="0" :precision="0" :controls="false" style="width: 100%" />
        <span class="unit-suffix">GB</span>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="管理 IP">
        <el-input v-model="model.manageIp" placeholder="如：10.0.0.11" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="业务 IP">
        <el-input v-model="model.businessIp" placeholder="如：192.168.10.11" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="操作系统">
        <el-input v-model="model.osVersion" placeholder="如：CentOS 7.9" maxlength="64" />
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
