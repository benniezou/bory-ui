<template>
  <div class="app-container">
    <el-row :gutter="10">
      <el-col :span="24" class="card-box">
        <el-card>
          <template #header><Monitor style="width: 1em; height: 1em; vertical-align: middle;" /> <span style="vertical-align: middle;">基本信息</span></template>
          <div class="el-table el-table--enable-row-hover el-table--medium">
            <table cellspacing="0" style="width: 100%">
              <tbody>
                <tr>
                  <td class="el-table__cell is-leaf"><div class="cell">Redis版本</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.redis_version }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">运行模式</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.redis_mode == "standalone" ? "单机" : "集群" }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">端口</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.tcp_port }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">客户端数</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.connected_clients }}</div></td>
                </tr>
                <tr>
                  <td class="el-table__cell is-leaf"><div class="cell">运行时间(天)</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.uptime_in_days }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">使用内存</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.used_memory_human }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">使用CPU</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ parseFloat(cache.info.used_cpu_user_children).toFixed(2) }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">内存配置</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.maxmemory_human }}</div></td>
                </tr>
                <tr>
                  <td class="el-table__cell is-leaf"><div class="cell">AOF是否开启</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.aof_enabled == "0" ? "否" : "是" }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">RDB是否成功</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.rdb_last_bgsave_status }}</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">Key数量</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.dbSize">{{ cache.dbSize }} </div></td>
                  <td class="el-table__cell is-leaf"><div class="cell">网络入口/出口</div></td>
                  <td class="el-table__cell is-leaf"><div class="cell" v-if="cache.info">{{ cache.info.instantaneous_input_kbps }}kps/{{cache.info.instantaneous_output_kbps}}kps</div></td>
                </tr>
              </tbody>
            </table>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12" class="card-box">
        <el-card>
          <template #header><PieChart style="width: 1em; height: 1em; vertical-align: middle;" /> <span style="vertical-align: middle;">命令统计</span></template>
          <div class="el-table el-table--enable-row-hover el-table--medium">
            <div ref="commandstats" style="height: 420px" />
          </div>
        </el-card>
      </el-col>

      <el-col :span="12" class="card-box">
        <el-card>
          <template #header><Odometer style="width: 1em; height: 1em; vertical-align: middle;" /> <span style="vertical-align: middle;">内存信息</span></template>
          <div class="el-table el-table--enable-row-hover el-table--medium">
            <div ref="usedmemory" style="height: 420px" />
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts" name="Cache">
import { getCache } from '@/api/system/ops/cache'
import * as echarts from 'echarts'
import type { ECharts } from 'echarts'
import { readChartPalette } from '@/utils/echartsTheme'
import useSettingsStore from '@/store/modules/settings'

const cache = ref<any>([])
const commandstats = ref<HTMLElement | null>(null)
const usedmemory = ref<HTMLElement | null>(null)
const { proxy } = getCurrentInstance()

const settingsStore = useSettingsStore()

let commandstatsInstance: ECharts | null = null
let usedmemoryInstance: ECharts | null = null

// ECharts 画布无法被 CSS 改色，颜色全部取自设计令牌，主题切换后重建
function renderCharts(): void {
  if (!commandstats.value || !usedmemory.value || !cache.value?.info) return
  const palette = readChartPalette()

  commandstatsInstance?.dispose()
  commandstatsInstance = echarts.init(commandstats.value)
  commandstatsInstance.setOption({
    color: palette.series,
    textStyle: { color: palette.text, fontFamily: palette.fontFamily },
    tooltip: {
      trigger: 'item',
      formatter: '{a} <br/>{b} : {c} ({d}%)',
      ...palette.tooltip
    },
    series: [
      {
        name: '命令',
        type: 'pie',
        roseType: 'radius',
        radius: [15, 95],
        center: ['50%', '38%'],
        data: cache.value.commandStats,
        itemStyle: { borderColor: palette.surface, borderWidth: 1 },
        label: { color: palette.text },
        labelLine: { lineStyle: { color: palette.borderStrong } },
        emphasis: { label: { color: palette.heading } },
        animationEasing: 'cubicInOut',
        animationDuration: 1000
      }
    ]
  })

  usedmemoryInstance?.dispose()
  usedmemoryInstance = echarts.init(usedmemory.value)
  usedmemoryInstance.setOption({
    color: palette.series,
    textStyle: { color: palette.text, fontFamily: palette.fontFamily },
    tooltip: {
      formatter: '{b} <br/>{a} : ' + cache.value.info.used_memory_human,
      ...palette.tooltip
    },
    series: [
      {
        name: '峰值',
        type: 'gauge',
        min: 0,
        max: 1000,
        axisLine: {
          lineStyle: {
            width: 12,
            color: [
              [0.3, palette.borderStrong],
              [0.7, palette.accent],
              [1, palette.danger]
            ]
          }
        },
        splitLine: { length: 10, lineStyle: { color: palette.borderStrong, width: 1 } },
        axisTick: { splitNumber: 5, lineStyle: { color: palette.borderStrong } },
        axisLabel: { color: palette.muted, fontSize: 11 },
        pointer: { itemStyle: { color: palette.accent } },
        title: { color: palette.text, fontSize: 13 },
        detail: { color: palette.heading, fontSize: 20, formatter: cache.value.info.used_memory_human },
        data: [
          {
            value: parseFloat(cache.value.info.used_memory_human),
            name: '内存消耗'
          }
        ]
      }
    ]
  })
}

function getList(): void {
  proxy.$modal.loading("正在加载缓存监控数据，请稍候！")
  getCache().then(response => {
    proxy.$modal.closeLoading()
    cache.value = response.data!
    renderCharts()
  })
}

function handleResize(): void {
  commandstatsInstance?.resize()
  usedmemoryInstance?.resize()
}

// 主题切换：等 html.dark 落盘后再按新令牌重建
watch(
  () => settingsStore.isDark,
  () => nextTick(() => {
    if (cache.value?.info) renderCharts()
  })
)

onMounted(() => {
  getList()
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  commandstatsInstance?.dispose()
  usedmemoryInstance?.dispose()
  commandstatsInstance = null
  usedmemoryInstance = null
})
</script>
