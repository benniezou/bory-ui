<script setup lang="ts" name="ProjectTypeSetting">
/**
 * 项目类型维护（字典 erp_pm_project_type）
 * 项目类型决定项目档案的分类口径，V1.0 不做阶段模板与类型级审批流绑定。
 */
import DictSetting from '../components/DictSetting.vue'
</script>

<template>
  <DictSetting
    dict-type="erp_pm_project_type"
    title="项目类型"
    description="项目类型用于项目档案分类统计（如：通用项目 / 研发项目 / 客户定制 / 内部改善），不绑定阶段模板与审批流。"
  />
</template>
