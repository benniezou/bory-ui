<script setup lang="ts">
import RoleManagementPanel from './RoleManagementPanel.vue'

/**
 * GAD 行政角色旧路由兼容入口。
 *
 * 统一入口已合并至系统管理「角色管理」页（system/access/role/index）的「行政角色」页签，
 * 此页面保留用于旧地址、隐藏菜单或书签直达。
 */
defineProps<{ companyId?: string | number }>()
</script>

<template>
  <div class="app-container">
    <RoleManagementPanel :company-id="companyId" />
  </div>
</template>
