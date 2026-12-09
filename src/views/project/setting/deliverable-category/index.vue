<script setup lang="ts" name="ProjectDeliverableCategory">
/**
 * 交付物分类维护（字典 erp_pm_deliverable_type）
 */
import DictSetting from '../components/DictSetting.vue'
</script>

<template>
  <DictSetting
    dict-type="erp_pm_deliverable_type"
    title="交付物分类"
    description="交付物分类用于项目交付物登记与结项检查（如：图纸 / 程序 / 作业指导书 / 检验报告 / 样件）。"
  />
</template>
