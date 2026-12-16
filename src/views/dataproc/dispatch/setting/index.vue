<template>
  <div class="app-container">
    <el-row :gutter="16">
      <!-- ============ DI 参数配置 ============ -->
      <el-col :span="10">
        <el-card shadow="never" v-loading="configLoading">
          <template #header>
            <div class="card-header">
              <span>参数配置</span>
              <el-button type="primary" size="small" @click="submitConfig" :loading="configSaving" v-hasPermi="['dispatch:setting:edit']">保存</el-button>
            </div>
          </template>
          <el-form :model="configForm" label-width="130px">
            <el-form-item label="启用缓存">
              <el-switch v-model="configForm['di.cache.enabled']" active-value="true" inactive-value="false" />
            </el-form-item>
            <el-form-item label="缓存TTL(秒)">
              <el-input-number v-model="cacheTtl" :min="0" :max="86400" controls-position="right" style="width: 100%" />
            </el-form-item>
            <el-form-item label="同步并发线程数">
              <el-input-number v-model="syncThreads" :min="1" :max="64" controls-position="right" style="width: 100%" />
            </el-form-item>
            <el-alert v-if="hint" :title="hint" type="info" :closable="false" show-icon />
          </el-form>
        </el-card>
      </el-col>

      <!-- ============ DI 调度任务运行态 ============ -->
      <el-col :span="14">
        <el-card shadow="never">
          <template #header>
            <div class="card-header">
              <span>调度任务运行态</span>
              <el-button size="small" icon="Refresh" @click="loadJobs">刷新</el-button>
            </div>
          </template>
          <el-table :data="jobs" border stripe v-loading="jobsLoading">
            <el-table-column prop="jobName" label="任务名称" min-width="160" show-overflow-tooltip />
            <el-table-column prop="invokeTarget" label="调用目标" min-width="200" show-overflow-tooltip />
            <el-table-column prop="cronExpression" label="cron表达式" width="130" show-overflow-tooltip />
            <el-table-column prop="status" label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-switch v-model="row.status" active-value="0" inactive-value="1" @change="onStatusChange(row)" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="success" link size="small" @click="runOnce(row)" v-hasPermi="['dispatch:setting:execute']">
                  <el-icon><CaretRight /></el-icon> 执行一次
                </el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!jobsLoading && jobs.length === 0" description="暂无 DI 调度任务（保存带 cron 的调度后自动注册）" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts" name="DispatchSetting">

import { ElMessage, ElMessageBox } from 'element-plus'
import { CaretRight } from '@element-plus/icons-vue'
import type { ScheduleJob } from '@/types/api/quartz/job'
import { getDispatchConfig, updateDispatchConfig, listDispatchJobs, changeDispatchJobStatus, runDispatchJob } from '@/api/dataproc/dispatch/setting'

const configLoading = ref(false)
const configSaving = ref(false)
const configForm = reactive<Record<string, string>>({
  'di.cache.enabled': 'false',
  'di.cache.ttl': '300',
  'di.sync.threads': '4'
})
const hint = ref('')

// 数值型配置以 number 绑定，保存时转字符串
const cacheTtl = computed({
  get: () => Number(configForm['di.cache.ttl'] || 0),
  set: (v: number) => { configForm['di.cache.ttl'] = String(v) }
})
const syncThreads = computed({
  get: () => Number(configForm['di.sync.threads'] || 1),
  set: (v: number) => { configForm['di.sync.threads'] = String(v) }
})

const jobs = ref<ScheduleJob[]>([])
const jobsLoading = ref(false)

onMounted(() => {
  loadConfig()
  loadJobs()
})

async function loadConfig() {
  configLoading.value = true
  try {
    const res = await getDispatchConfig()
    const data = res.data || {}
    configForm['di.cache.enabled'] = data['di.cache.enabled'] || 'false'
    configForm['di.cache.ttl'] = data['di.cache.ttl'] || '300'
    configForm['di.sync.threads'] = data['di.sync.threads'] || '4'
    hint.value = data.hint || ''
  } finally {
    configLoading.value = false
  }
}

async function submitConfig() {
  configSaving.value = true
  try {
    const res = await updateDispatchConfig({ ...configForm })
    ElMessage.success(res.msg || '保存成功')
    loadConfig()
  } catch (e: any) {
    ElMessage.error('保存参数失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    configSaving.value = false
  }
}

async function loadJobs() {
  jobsLoading.value = true
  try {
    const res = await listDispatchJobs()
    jobs.value = res.data || []
  } finally {
    jobsLoading.value = false
  }
}

async function onStatusChange(row: ScheduleJob) {
  try {
    await changeDispatchJobStatus(row.jobId!, row.status!)
    ElMessage.success(row.status === '0' ? '已恢复' : '已暂停')
  } catch (e: any) {
    ElMessage.error('任务状态修改失败：' + (e?.msg || e?.message || '接口没有返回原因'))
    loadJobs()
  }
}

async function runOnce(row: ScheduleJob) {
  try {
    await ElMessageBox.confirm(`确认立即执行一次任务 "${row.jobName}"？`, '提示', { type: 'warning' })
  } catch { return }
  try {
    const res = await runDispatchJob(row.jobId!)
    ElMessage.success(res.msg || '已触发执行')
  } catch (e: any) {
    ElMessage.error('触发执行失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  }
}
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
</style>
