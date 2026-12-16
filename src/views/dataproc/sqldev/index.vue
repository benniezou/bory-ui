<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="SQL视图" name="view">
        <SqlViewPanel v-if="activeTab === 'view'" />
      </el-tab-pane>
      <el-tab-pane label="SQL模板 / 执行器" name="template">
        <SqlTemplatePanel v-if="activeTab === 'template'" />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts" name="DispatchSqlDev">
/**
 * 数据开发 - SQL视图 + SQL模板/在线执行器
 * 四要素定位(view_name + source_code + database_name + 表来自标准树)；
 * 参数化 SQL #{param}；在线试跑(仅 SELECT)。
 */
import SqlViewPanel from './SqlViewPanel.vue'
import SqlTemplatePanel from './SqlTemplatePanel.vue'

const activeTab = ref('view')
</script>
