<script setup lang="ts">
import type { VendorContactInfo } from '@/types/gad/vendor/vendor'
import {
  vendorContactActiveTagType,
  vendorContactActiveText
} from '../vendor-page'

/**
 * 主要联系人（GAD-FE-04.4.7.5）。
 *
 * 主表只有 contact_name / contact_phone / contact_email 三列；
 * 职位、手机/固话拆分、启用状态要等后端补列。因此：
 * - `active === undefined` 显示「—」，**不能**默认成「已停用」；
 * - 空字段显示「—」，不拼「未填写」之类的假占位。
 */
const props = defineProps<{
  data?: VendorContactInfo
}>()
</script>

<template>
  <el-card shadow="never" class="contact-info">
    <template #header>
      <strong>主要联系人</strong>
    </template>

    <el-descriptions :column="2" border size="small">
      <el-descriptions-item label="联系人">
        {{ props.data?.contactName || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="职位">
        {{ props.data?.position || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="手机">
        {{ props.data?.mobile || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="电话">
        {{ props.data?.telephone || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="邮箱">
        {{ props.data?.email || '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="联系人状态">
        <el-tag :type="vendorContactActiveTagType(props.data?.active)" size="small">
          {{ vendorContactActiveText(props.data?.active) }}
        </el-tag>
      </el-descriptions-item>
    </el-descriptions>

    <p class="contact-info__hint">
      联系人信息为档案内快照（主表 contact_* 三列）；停用状态与职位等字段待后端补列后展示。
    </p>
  </el-card>
</template>

<style scoped>
.contact-info {
  margin-bottom: 12px;
}

.contact-info__hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
