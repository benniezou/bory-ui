<script setup lang="ts" name="ProjectTaskCategory">
/**
 * 任务分类维护（字典 erp_pm_task_type）
 */
import DictSetting from '../components/DictSetting.vue'
</script>

<template>
  <DictSetting
    dict-type="erp_pm_task_type"
    title="任务分类"
    description="任务分类用于任务管理中的类型区分（如：设计 / 采购 / 加工 / 装配 / 调试 / 验收），供任务新增与看板筛选使用。"
  />
</template>
