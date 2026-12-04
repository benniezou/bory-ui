<script setup lang="ts" name="AssetCameraForm">
/**
 * 监控扩展表单（仅 CAMERA）
 *
 * - 随建档整单提交，编辑主档时不回传（后端显式拒绝）
 * - 摄像头类型与 IP 必填；RTSP 地址供视频平台接入使用
 */
import type { AssetCameraInfo } from '@/types/api/asset/info'

const props = defineProps<{ modelValue: AssetCameraInfo }>()

const { erp_asset_camera_type, erp_asset_online_status } = useDict(
  'erp_asset_camera_type',
  'erp_asset_online_status',
)

const model = computed(() => props.modelValue)
</script>

<template>
  <el-row :gutter="16">
    <el-col :span="8">
      <el-form-item label="摄像头类型" required>
        <el-select v-model="model.cameraType" placeholder="请选择类型" style="width: 100%">
          <el-option v-for="item in erp_asset_camera_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="IP 地址" required>
        <el-input v-model="model.ipAddress" placeholder="如：192.168.2.31" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="8">
      <el-form-item label="在线状态">
        <el-select v-model="model.onlineStatus" style="width: 100%">
          <el-option v-for="item in erp_asset_online_status" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
    </el-col>
    <el-col :span="12">
      <el-form-item label="RTSP 地址">
        <el-input v-model="model.rtspUrl" placeholder="rtsp://..." maxlength="255" />
      </el-form-item>
    </el-col>
    <el-col :span="6">
      <el-form-item label="NVR 通道">
        <el-input v-model="model.nvrChannel" placeholder="如：CH01" maxlength="64" />
      </el-form-item>
    </el-col>
    <el-col :span="6">
      <el-form-item label="覆盖区域">
        <el-input v-model="model.coverageArea" placeholder="如：一号门" maxlength="255" />
      </el-form-item>
    </el-col>
  </el-row>
</template>
