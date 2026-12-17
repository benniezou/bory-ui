<template>
  <el-dialog v-model="visible" :title="title" width="1020px" destroy-on-close top="4vh" append-to-body>
    <el-steps :active="active" finish-status="success" align-center class="mb16">
      <el-step title="基本信息" />
      <el-step title="选择来源与目标" />
      <el-step title="字段映射与函数" />
      <el-step title="同步策略" />
      <el-step title="预览" />
    </el-steps>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <!-- 步骤1 基本信息 -->
      <div v-show="active === 0">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="调度名称" prop="name">
              <el-input v-model="form.name" placeholder="请输入调度名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="所属分组">
              <el-tree-select
                v-model="form.groupId"
                :data="groupTree"
                :props="{ label: 'name', children: 'children', value: 'id' }"
                node-key="id"
                check-strictly
                clearable
                placeholder="选择分组"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="状态">
              <el-radio-group v-model="form.status">
                <el-radio value="0">正常</el-radio>
                <el-radio value="1">暂停</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="操作类型" prop="operationType">
              <el-select v-model="form.operationType" style="width: 100%">
                <el-option label="INSERT" value="INSERT" />
                <el-option label="UPDATE" value="UPDATE" />
                <el-option label="UPSERT" value="UPSERT" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="调度单号">
              <el-input v-model="form.dispatchNo" placeholder="保存时自动生成" disabled />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="申请人">
              <el-input v-model="form.applicant" placeholder="保存时自动填充" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="调度周期">
              <el-select v-model="cronPreset" placeholder="选择调度周期" style="width: 100%" @change="onCronPresetChange">
                <el-option v-for="p in cronPresets" :key="p.value" :label="p.label" :value="p.value">
                  <span>{{ p.label }}</span>
                  <span v-if="p.value && p.value !== 'CUSTOM'" class="cron-code">{{ p.value }}</span>
                </el-option>
              </el-select>
              <el-input v-if="cronPreset === 'CUSTOM'" v-model="form.cronExpression" placeholder="填写 Quartz cron 表达式，如 0 0 2 * * ?" style="margin-top: 6px" />
              <div v-else-if="form.cronExpression" class="hint">对应 cron 表达式：{{ form.cronExpression }}</div>
              <div v-else class="hint">未选周期则为手动执行，可在卡片上随时点「执行」</div>
            </el-form-item>
          </el-col>
        </el-row>
        <div v-if="form.operationType !== 'INSERT'" class="hint" style="margin-top:-8px;margin-bottom:8px">
          判重键只认「字段映射与函数」里勾选<b>主键</b>的那一行：该行源字段＝匹配取值列，目标字段＝判重列（保存时自动写入，无需再填一次）。
          <div class="match-preview">当前匹配方式：<b>{{ matchKeyPreview }}</b></div>
        </div>
      </div>

      <!-- 步骤2 选择来源与目标 -->
      <div v-show="active === 1">
        <el-divider content-position="left">数据来源</el-divider>
        <el-form-item label="来源类型">
          <el-radio-group v-model="form.sourceType" @change="onSourceTypeChange">
            <el-radio-button value="SOURCE">数据源</el-radio-button>
            <el-radio-button value="SQLDEV">数据开发</el-radio-button>
            <el-radio-button value="STANDARD">数据标准</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <!-- SOURCE -->
        <el-row v-if="form.sourceType === 'SOURCE'" :gutter="16">
          <el-col :span="8">
            <el-form-item label="数据源" prop="sourceName">
              <el-select v-model="form.sourceName" filterable placeholder="选择数据源" style="width: 100%" @change="onSourceCodeChange">
                <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数据库">
              <el-select v-model="form.sourceDatabase" filterable placeholder="选择数据库" style="width: 100%" @change="onSourceDbChange">
                <el-option v-for="db in sourceDatabases" :key="db" :label="db" :value="db" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="源表" prop="sourceTable">
              <el-select v-model="form.sourceTable" filterable placeholder="选择表" style="width: 100%" @change="onSourceTableChange">
                <el-option v-for="t in sourceTables" :key="t" :label="t" :value="t" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <!-- STANDARD -->
        <el-row v-else-if="form.sourceType === 'STANDARD'" :gutter="16">
          <el-col :span="24">
            <el-form-item label="标准表">
              <el-select v-model="stdTableKey" filterable placeholder="从数据标准登记表中选择" style="width: 100%" @change="onStdTableChange">
                <el-option v-for="opt in stdTableOptions" :key="opt.key" :label="opt.label" :value="opt.key" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <!-- SQLDEV -->
        <el-row v-else :gutter="16">
          <el-col :span="24">
            <el-form-item label="SQL视图">
              <el-select v-model="form.sourceViewId" filterable placeholder="选择数据开发保存的视图" style="width: 100%" @change="onViewChange">
                <el-option v-for="v in sqlViews" :key="v.id" :label="v.name" :value="String(v.id)" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="hint">已加载源字段 {{ sourceColumns.length }} 个</div>

        <el-divider content-position="left">取数条件</el-divider>
        <el-form-item label="筛选方式">
          <el-radio-group v-model="filterMode" size="small" @change="onFilterModeChange">
            <el-radio-button value="NONE">不筛选（整表搬）</el-radio-button>
            <el-radio-button value="SIMPLE">简单条件</el-radio-button>
            <el-radio-button value="SQL">直接写条件</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <div v-if="filterMode === 'SIMPLE'" class="filter-box">
          <div v-for="(c, i) in filterRows" :key="c._key" class="filter-row">
            <el-select v-if="Number(i) > 0" v-model="c.connector" style="width: 84px" size="small">
              <el-option v-for="j in ['AND', 'OR']" :key="j" :label="j === 'AND' ? '并且' : '或者'" :value="j" />
            </el-select>
            <span v-else class="filter-lead">WHERE</span>
            <el-select v-model="c.col" filterable placeholder="源字段" style="width: 200px">
              <el-option v-for="col in sourceColumns" :key="col" :label="col" :value="col" />
            </el-select>
            <el-select v-model="c.op" placeholder="条件" style="width: 130px">
              <el-option v-for="o in FILTER_OPS" :key="o" :label="o" :value="o" />
            </el-select>
            <el-input
              v-model="c.val"
              :disabled="isNoValueOp(c.op)"
              :placeholder="c.op === 'IN' || c.op === 'NOT IN' ? '多个值用英文逗号分隔' : '值'"
              style="flex: 1"
            />
            <el-button text type="danger" @click="removeFilterRow(i)"><el-icon><Delete /></el-icon></el-button>
          </div>
          <el-button size="small" @click="addFilterRow"><el-icon><Plus /></el-icon> 添加条件</el-button>
          <div class="hint">字段取自当前源表/视图的列；值里的字符串会自动加引号，数字保持原样。</div>
        </div>

        <el-form-item v-if="filterMode === 'SQL'" label="条件表达式">
          <el-input v-model="form.filterExpr" type="textarea" :rows="2"
            placeholder="例：dp <> '' AND weight_kg > 0" />
          <div class="hint">
            写在「源查询结果的列」上，不用写 WHERE；只允许一个过滤表达式，不允许分号、注释和任何增删改语句。
            数据源/数据标准的整表与数据开发的 SQL 视图都按同一规则生效。
          </div>
        </el-form-item>

        <div v-if="form.filterExpr" class="hint filter-preview">
          实际取数条件：<b>{{ form.filterExpr }}</b>
          <span class="hint-inline">不满足条件的源数据不会被读取，也不会进目标表</span>
        </div>

        <el-divider content-position="left">目标数据</el-divider>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="目标数据源" prop="targetSourceName">
              <el-select v-model="form.targetSourceName" filterable placeholder="选择目标数据源" style="width: 100%" @change="onTargetCodeChange">
                <el-option v-for="ds in dataSources" :key="ds.name" :label="ds.label" :value="ds.name" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数据库">
              <el-select v-model="form.targetDatabase" filterable placeholder="选择数据库" style="width: 100%" @change="onTargetDbChange">
                <el-option v-for="db in targetDatabases" :key="db" :label="db" :value="db" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="目标表" prop="targetTable">
              <el-select v-model="form.targetTable" filterable placeholder="选择表" style="width: 100%" @change="onTargetTableChange">
                <el-option v-for="t in targetTables" :key="t" :label="t" :value="t" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </div>

      <!-- 步骤3 字段映射与函数 -->
      <div v-show="active === 2">
        <div class="toolbar">
          <el-button size="small" type="primary" @click="autoMatch"><el-icon><MagicStick /></el-icon> 同名自动匹配</el-button>
          <el-button size="small" @click="addRule"><el-icon><Plus /></el-icon> 添加映射行</el-button>
        </div>
        <el-table :data="fieldRules" border size="small" max-height="360">
          <el-table-column label="#" width="48" align="center">
            <template #default="{ $index }">{{ $index + 1 }}</template>
          </el-table-column>
          <el-table-column label="源字段" min-width="150">
            <template #default="{ row }">
              <el-select v-model="row.sourceField" filterable clearable placeholder="源字段" size="small" style="width: 100%">
                <el-option v-for="c in sourceColumns" :key="c" :label="c" :value="c" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column width="36" align="center">
            <template #default><span class="arrow">→</span></template>
          </el-table-column>
          <el-table-column label="目标字段" min-width="150">
            <template #default="{ row }">
              <el-select v-model="row.targetField" filterable clearable placeholder="目标字段" size="small" style="width: 100%">
                <el-option v-for="c in targetColumns" :key="c" :label="c" :value="c" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="处理" width="120">
            <template #default="{ row }">
              <el-select v-model="row.operationType" size="small" style="width: 100%">
                <el-option label="直接映射" value="NONE" />
                <el-option label="函数处理" value="FUNCTION" />
                <el-option label="内置转换" value="TRANSFORM" />
                <el-option label="值映射" value="MAPPING" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="函数/规则" min-width="180">
            <template #default="{ row }">
              <el-select v-if="row.operationType === 'FUNCTION'" v-model="row.functionId" filterable placeholder="选择转换函数" size="small" style="width: 100%">
                <el-option v-for="f in functions" :key="f.id" :label="f.name + (f.category ? ' [' + f.category + ']' : '')" :value="f.id" />
                <template #empty>
                  <div class="fn-empty">函数库为空或加载失败，请先在右上角「函数库」新增并启用函数</div>
                </template>
              </el-select>
              <el-select v-else-if="row.operationType === 'TRANSFORM'" v-model="row.transformRule" placeholder="规则" size="small" style="width: 100%">
                <el-option label="转大写" value="UPPERCASE" />
                <el-option label="转小写" value="LOWERCASE" />
                <el-option label="去空格" value="TRIM" />
                <el-option label="删除空格" value="REMOVE_SPACE" />
                <el-option label="MD5加密" value="MD5" />
              </el-select>
              <el-input v-else-if="row.operationType === 'MAPPING'" v-model="row.mappingText" placeholder='{"Y":"1","N":"0"}' size="small" />
              <span v-else class="dash">-</span>
            </template>
          </el-table-column>
          <el-table-column label="主键" width="60" align="center">
            <template #header><span title="勾选的源字段作为 UPDATE/UPSERT 的匹配键">主键<sup style="color:#909399">ⓘ</sup></span></template>
            <template #default="{ row }"><el-checkbox v-model="row.isPrimaryKey" /></template>
          </el-table-column>
          <el-table-column label="操作" width="60" align="center">
            <template #default="{ $index }">
              <el-button type="danger" link size="small" @click="removeRule($index)"><el-icon><Delete /></el-icon></el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 步骤4 同步策略 -->
      <div v-show="active === 3">
        <el-alert type="info" :closable="false" show-icon style="margin-bottom: 12px">
          <template #title>
            增量同步只搬「增量标记列」比上次同步位置更新的数据，历史行不再重复读取；整表 5 万行首跑后，第二次没有新数据时通常不到 0.1 秒完成。
          </template>
        </el-alert>
        <el-form-item label="同步模式">
          <el-radio-group v-model="form.syncMode" @change="onSyncModeChange">
            <el-radio-button value="FULL">全量(每次整表重搬)</el-radio-button>
            <el-radio-button value="INCR">增量(只搬新数据)</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <template v-if="form.syncMode === 'INCR'">
          <!-- 增量判断方式二选一：按日期(时间列) 或 按递增编号(自增/序列列) -->
          <el-form-item label="增量方式">
            <el-radio-group v-model="form.wmDataType" @change="onWmModeChange">
              <el-radio-button value="TIME">按日期</el-radio-button>
              <el-radio-button value="NUMBER">按递增编号</el-radio-button>
            </el-radio-group>
            <div class="hint">按日期：选 update_time / modify_date 这类时间列；按递增编号：选自增 id / 序列号这类只增不减的数值列</div>
          </el-form-item>
          <el-form-item label="增量标记列">
            <el-select v-model="form.wmColumn" filterable :placeholder="wmColumnPlaceholder" style="width: 100%" @change="onWmColumnChange">
              <el-option v-for="c in wmFilteredOptions" :key="c.column" :label="c.column" :value="c.column">
                <span>{{ c.column }}</span>
                <span class="wm-opt-type">{{ c.wmKind === 'TIME' ? '时间' : c.wmKind === 'NUMBER' ? '数值' : (c.dataType || '') }}</span>
                <el-tag v-if="c.recommended" size="small" type="success" effect="plain" style="margin-left: 8px">推荐</el-tag>
              </el-option>
            </el-select>
            <div class="hint">就是「靠哪一列判断数据是新的」。选中列后方式会按列的真实类型自动对齐；该列只比大小，源端删除的行不会跟着删。</div>
          </el-form-item>
          <el-form-item label="起始位置">
            <el-input v-model="form.wmInit" :placeholder="wmInitPlaceholder" />
            <div class="hint">只有第一次增量(还没有同步记录)时生效；留空=从最早的数据开始</div>
          </el-form-item>
          <el-form-item v-if="form.wmDataType === 'TIME'" label="安全余量(秒)">
            <el-input-number v-model="form.wmSafeLagSec" :min="0" :max="86400" :step="60" controls-position="right" />
            <div class="hint">每次把边界附近的数据多读一点再覆盖，防止同一秒内并行写入被漏掉；对速度影响很小，建议 60~300</div>
          </el-form-item>
          <div v-if="form.id" class="wm-current">
            <span>上次同步：<b>{{ currentWm || '(还没有同步记录，下次执行会整表搬一次并记下位置)' }}</b><span v-if="lastSyncTime"> · {{ lastSyncTime }}</span></span>
            <el-button link type="danger" size="small" @click="handleResetWm">清空记录，重新同步</el-button>
          </div>
        </template>

        <el-divider content-position="left">执行参数</el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="单批行数">
              <el-input-number v-model="form.batchSize" :min="100" :max="50000" :step="500" controls-position="right" style="width: 100%" />
              <div class="hint">每攒够一批提交一次(默认 2000)；源端为流式游标读取，不再有 10000 行上限</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单次上限">
              <el-input-number v-model="form.maxRowsPerRun" :min="0" :step="10000" controls-position="right" style="width: 100%" />
              <div class="hint" :class="{ 'hint-warn': capWarn }">{{ capHint }}</div>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="目标表补列">
          <el-switch v-model="form.autoAddColumn" active-value="1" inactive-value="0" inline-prompt active-text="自动补" inactive-text="严格模式" />
          <div class="hint">
            严格模式(推荐)：目标表缺少映射列时直接报错，避免默默 ALTER 出一堆空列；自动补列：沿用旧行为，缺列即 ALTER ADD COLUMN。
          </div>
        </el-form-item>
      </div>

      <!-- 步骤5 预览 -->
      <div v-show="active === 4">
        <div class="toolbar">
          <el-button size="small" type="primary" @click="doPreview" :loading="previewLoading"><el-icon><View /></el-icon> 取样例并预览</el-button>
          <span class="hint-inline">预览使用真实源数据首行，经字段映射与函数处理后的结果</span>
        </div>
        <el-table v-if="previewRows.length" :data="previewRows" border stripe max-height="360">
          <el-table-column v-for="col in previewCols" :key="col" :prop="col" :label="col" min-width="120" show-overflow-tooltip />
        </el-table>
        <el-empty v-else description="点击『取样例并预览』查看转换结果" />
      </div>
    </el-form>

    <template #footer>
      <el-button v-if="active > 0" @click="active--">上一步</el-button>
      <el-button v-if="active < 4" type="primary" @click="nextStep">下一步</el-button>
      <el-button v-if="active === 4" type="success" :loading="submitLoading" @click="submit">保 存</el-button>
      <el-button @click="visible = false">取 消</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="DispatchWizard">
import { computed, ref, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Delete, View, MagicStick } from '@element-plus/icons-vue'
import { listDataSources, listDatabases, listTables, listTableColumns, executeSql, listSqlView } from '@/api/dataproc/sqldev/sqldev'
import { listAllSource } from '@/api/dataproc/dispatch/source'
import { getStandardItemTree, listStandardColumnByTableId } from '@/api/dataproc/dispatch/standard'
import { addDispatch, updateDispatch, getDispatch, listDispatchGroupTree, listEnabledFunction, previewDispatch, listWmColumns, resetDispatchWm } from '@/api/dataproc/dispatch/info'
import { CRON_PRESETS, isLikelyValidCron } from './cronPresets'

const emit = defineEmits(['saved'])

const visible = ref(false)
const title = ref('新建数据调度')
const active = ref(0)
const submitLoading = ref(false)
const previewLoading = ref(false)
const formRef = ref<any>(null)

const dataSources = ref<any[]>([])
const allSources = ref<any[]>([])      // dispatch_source(id + code)
const sqlViews = ref<any[]>([])
const groupTree = ref<any[]>([])
const functions = ref<any[]>([])
const stdTableOptions = ref<any[]>([]) // 数据标准登记表下拉
const stdTableKey = ref<string | number | null>(null)

const sourceDatabases = ref<string[]>([])
const sourceTables = ref<string[]>([])
const sourceColumns = ref<string[]>([])
const targetDatabases = ref<string[]>([])
const targetTables = ref<string[]>([])
const targetColumns = ref<string[]>([])

const fieldRules = ref<any[]>([])
const rulesLoadError = ref('')
const previewRows = ref<any[]>([])
const previewCols = ref<string[]>([])

const form = reactive({
  // 雪花 ID 超过 2^53，后端统一以字符串传输，前端也保持 string，避免精度丢失
  id: null as string | null,
  dispatchNo: '',
  applicant: '',
  name: '',
  groupId: null as string | null,
  sourceType: 'SOURCE',
  // 视图 id 后端是字符串（Long + ToStringSerializer），这里必须用 string，
  // 否则编辑回显时 数字 !== 字符串，el-select 匹配不到选项会直接显示 id
  sourceViewId: null as string | null,
  sourceId: null as string | null,
  sourceTableId: null as string | null,
  sourceName: '',
  sourceDatabase: '',
  sourceTable: '',
  targetSourceName: '',
  targetDatabase: '',
  targetTable: '',
  fieldRules: '',
  operationType: 'INSERT',
  updateKey: '',
  sourceOutKey: '',
  filterExpr: '',
  cronExpression: '',
  status: '1',
  // 同步策略(增量：增量标记列 + 同步位置)
  syncMode: 'FULL',
  wmColumn: '',
  wmDataType: 'AUTO',
  wmInit: '',
  wmSafeLagSec: 0,
  batchSize: 2000,
  maxRowsPerRun: 0,
  autoAddColumn: '0'
})

/** 已保存配置的同步位置(仅展示与重置，不参与提交，避免编辑时把陈旧值写回) */
const currentWm = ref('')
/** 上次成功同步时间(只展示；水位由后端推进) */
const lastSyncTime = ref('')
/** 可选的增量标记列(含类型/推荐标记) */
const wmOptions = ref<any[]>([])

/** 当前方式下可选的标记列：按日期只给时间列，按递增只给数值列；类型未知的列保留，避免视图源选不到 */
const wmFilteredOptions = computed(() => {
  const kind = form.wmDataType
  return wmOptions.value.filter((c: any) => !c.wmKind || c.wmKind === 'UNKNOWN' || c.wmKind === kind)
})
const wmColumnPlaceholder = computed(() => form.wmDataType === 'NUMBER'
  ? '选择源端自增 id / 序列号这类递增数值列'
  : '选择源端 update_time / modify_date 这类时间列')
const wmInitPlaceholder = computed(() => form.wmDataType === 'NUMBER'
  ? '如 10000（只同步编号大于它的数据），留空=从最早开始'
  : '如 2026-01-01 00:00:00，留空=从最早的数据开始')

/**
 * 单次上限的两种口径：增量记同步位置、下次接着搬；全量封顶时按第一列截断且不记位置，
 * 重跑只会重搬同一批。旧文案把两者说成一句「不会漏数据」，全量那边恰好是反的。
 */
const capWarn = computed(() => Number(form.maxRowsPerRun) > 0 && form.syncMode !== 'INCR')
const capHint = computed(() => {
  const cap = Number(form.maxRowsPerRun)
  if (!cap) return '0=不限'
  return form.syncMode === 'INCR'
    ? `每次最多读 ${cap} 行；增量会记同步位置，下次从上次停的地方接着搬，不会漏数据`
    : `每次最多读 ${cap} 行；全量取数达到上限时按第一列截断、不记同步位置，重跑仍是这批前 ${cap} 行。要搬完请设为 0(不限)，或改用增量`
})

/** 取数条件：不筛选 / 构建器 / 直写 三态，最终都归一到 form.filterExpr 一个 WHERE 片段 */
const filterMode = ref<'NONE' | 'SIMPLE' | 'SQL'>('NONE')
interface FilterRow { _key: string; connector: string; col: string; op: string; val: string }
const filterRows = ref<FilterRow[]>([])
let filterRowKeySeq = 0

function nextFilterRowKey(): string {
  filterRowKeySeq += 1
  return `filter-${filterRowKeySeq}`
}
const FILTER_OPS = ['=', '<>', '>', '>=', '<', '<=', 'LIKE', 'NOT LIKE', 'IN', 'NOT IN', 'IS NULL', 'IS NOT NULL']

function isNoValueOp(op: string) {
  return op === 'IS NULL' || op === 'IS NOT NULL'
}

function addFilterRow() {
  filterRows.value.push({ _key: nextFilterRowKey(), connector: 'AND', col: '', op: '=', val: '' })
}

function removeFilterRow(i: number) {
  filterRows.value.splice(i, 1)
  if (!filterRows.value.length) form.filterExpr = ''
}

/** 字符串加引号、数字与 TRUE/FALSE 保持原样；单引号按 SQL 规则翻倍转义 */
function quoteFilterVal(v: string) {
  const s = (v ?? '').trim()
  if (/^-?\d+(\.\d+)?$/.test(s) || /^(true|false|null)$/i.test(s)) return s
  return "'" + s.replace(/'/g, "''") + "'"
}

/** 构建器 -> 表达式；没填字段/值的行直接忽略 */
function buildFilterExpr() {
  const parts: string[] = []
  filterRows.value.forEach((c: FilterRow, i: number) => {
    if (!c.col || !c.op) return
    if (isNoValueOp(c.op)) {
      parts.push((i ? c.connector + ' ' : '') + c.col + ' ' + c.op)
    } else if (c.op === 'IN' || c.op === 'NOT IN') {
      const list = String(c.val || '').split(',').map(x => quoteFilterVal(x)).filter(x => x !== "''")
      if (!list.length) return
      parts.push((i ? c.connector + ' ' : '') + c.col + ' ' + c.op + ' (' + list.join(', ') + ')')
    } else {
      if (String(c.val ?? '').trim() === '' && !/^(true|false)$/i.test(c.val ?? '')) return
      parts.push((i ? c.connector + ' ' : '') + c.col + ' ' + c.op + ' ' + quoteFilterVal(c.val))
    }
  })
  return parts.join(' ')
}

/** 表达式 -> 构建器行；只认"字段 运算符 值"的常见形状，认不出来就退回直写模式 */
function parseFilterExpr(expr: string) {
  const tokens = expr.trim().split(/\s+(AND|OR)\s+/i)
  if (tokens.length % 2 === 0) return null
  const rows: FilterRow[] = []
  for (let i = 0; i < tokens.length; i += 2) {
    const term = tokens[i].trim()
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*(>=|<=|<>|!=|=|>|<|NOT\s+IN|IN|NOT\s+LIKE|LIKE|IS\s+NOT\s+NULL|IS\s+NULL)\s*(.*)$/i.exec(term)
    if (!m) return null
    const conn = i === 0 ? 'AND' : (tokens[i - 1] || 'AND').toUpperCase()
    let op = m[2].toUpperCase().replace(/\s+/g, ' ')
    if (op === '!=') op = '<>'
    let val = (m[3] || '').trim()
    if (op === 'IN' || op === 'NOT IN') {
      val = val.replace(/^\(|\)$/g, '').split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).join(',')
    } else if (op !== 'IS NULL' && op !== 'IS NOT NULL') {
      val = val.replace(/^['"]|['"]$/g, '')
    } else {
      val = ''
    }
    rows.push({ _key: nextFilterRowKey(), connector: conn, col: m[1], op, val })
  }
  return rows.length ? rows : null
}

function onFilterModeChange(v: any) {
  const mode = String(v)
  if (mode === 'NONE') { form.filterExpr = ''; filterRows.value = [] }
  else if (mode === 'SIMPLE') { if (!filterRows.value.length) addFilterRow(); form.filterExpr = buildFilterExpr() }
}

/** 回填：能解析成条件行就用构建器，否则进直写，保证已保存的配置不丢 */
function initFilterMode() {
  const expr = (form.filterExpr || '').trim()
  if (!expr) { filterMode.value = 'NONE'; filterRows.value = []; return }
  const rows = parseFilterExpr(expr)
  if (rows) { filterMode.value = 'SIMPLE'; filterRows.value = rows }
  else filterMode.value = 'SQL'
}

watch(filterRows, () => { if (filterMode.value === 'SIMPLE') form.filterExpr = buildFilterExpr() }, { deep: true })

const rules = {
  name: [{ required: true, message: '调度名称不能为空', trigger: 'blur' }],
  operationType: [{ required: true, message: '请选择操作类型', trigger: 'change' }]
}

/** 常用调度周期预设(与卡片展示/校验共享同一来源) */
const cronPresets = CRON_PRESETS
const cronPreset = ref('')

/** 选择预设周期：非自定义时把对应 cron 写入表单 */
function onCronPresetChange(v: string) {
  if (v !== 'CUSTOM') form.cronExpression = v
}

/** 依据已存 cron 反选预设(编辑回填时调用) */
function syncCronPreset() {
  const c = form.cronExpression
  if (!c) { cronPreset.value = ''; return }
  const hit = cronPresets.find(p => p.value === c)
  cronPreset.value = hit ? hit.value : 'CUSTOM'
}

function colName(c: any): string {
  return c.column_name || c.columnName || c.name || c.code || ''
}

async function open(rowId?: string | number | null, presetGroupId?: string | number | null) {
  resetAll()
  if (presetGroupId) form.groupId = String(presetGroupId)
  title.value = rowId ? '编辑数据调度' : '新建数据调度'
  visible.value = true

  // 基础字典并行加载(用 allSettled，避免某一接口失败连带函数库/分组为空)
  const [dsRes, srcRes, fnRes, grpRes] = await Promise.allSettled([
    listDataSources(), listAllSource(), listEnabledFunction(), listDispatchGroupTree()
  ])
  dataSources.value = dsRes.status === 'fulfilled' ? (dsRes.value.data || []) : []
  allSources.value = srcRes.status === 'fulfilled' ? (srcRes.value.data || []) : []
  functions.value = fnRes.status === 'fulfilled' ? (fnRes.value.data || []) : []
  groupTree.value = grpRes.status === 'fulfilled' ? (grpRes.value.data || []) : []
  if (fnRes.status === 'rejected') ElMessage.warning('函数库加载失败，请检查权限或稍后重试')

  if (rowId) {
    const res = await getDispatch(rowId)
    await loadFromRow(res.data)
  } else {
    // 预加载视图与标准表(供步骤2)
    preloadSourceHelpers()
  }
}

async function preloadSourceHelpers() {
  const [viewRes, stdRes] = await Promise.all([listSqlView({}), getStandardItemTree({})])
  sqlViews.value = viewRes.rows || viewRes.data || []
  buildStdOptions(stdRes.data || [])
}

function buildStdOptions(items: any[]) {
  const opts: any[] = []
  for (const it of items) {
    for (const t of (it.tables || [])) {
      opts.push({ key: t.id, label: `${it.name} / ${t.code}`, table: t })
    }
  }
  stdTableOptions.value = opts
}

async function loadFromRow(data: any) {
  form.id = data.id != null ? String(data.id) : null
  form.dispatchNo = data.dispatchNo || ''
  form.applicant = data.applicant || ''
  form.name = data.name
  form.groupId = data.groupId != null ? String(data.groupId) : null
  form.sourceType = normalizeType(data.sourceType)
  // 回显统一转字符串，与下拉选项的 value 类型保持一致
  form.sourceViewId = data.sourceViewId != null ? String(data.sourceViewId) : null
  form.sourceId = data.sourceId != null ? String(data.sourceId) : null
  form.sourceTableId = data.sourceTableId != null ? String(data.sourceTableId) : null
  form.sourceName = data.sourceName || ''
  form.sourceDatabase = data.sourceDatabase || ''
  form.sourceTable = data.sourceTable || ''
  form.targetSourceName = data.targetSourceName || ''
  form.targetDatabase = data.targetDatabase || ''
  form.targetTable = data.targetTable || ''
  form.operationType = data.operationType || 'INSERT'
  form.updateKey = data.updateKey || ''
  form.sourceOutKey = data.sourceOutKey || ''
  form.filterExpr = data.filterExpr || ''
  initFilterMode()
  form.cronExpression = data.cronExpression || ''
  form.status = data.status || '1'
  form.syncMode = (data.syncMode || 'FULL').toUpperCase()
  form.wmColumn = data.wmColumn || ''
  form.wmDataType = data.wmDataType || 'AUTO'
  form.wmInit = data.wmInit || ''
  form.wmSafeLagSec = data.wmSafeLagSec ?? 0
  form.batchSize = data.batchSize ?? 2000
  form.maxRowsPerRun = data.maxRowsPerRun ?? 0
  form.autoAddColumn = data.autoAddColumn || '0'
  currentWm.value = data.wmCurrent || ''
  lastSyncTime.value = data.lastSyncTime || ''
  buildLocalWmOptions()
  // 旧配置可能存的是 AUTO：按选中列推断出「按日期 / 按递增编号」，让二选一有确定值
  if (form.wmDataType === 'AUTO') form.wmDataType = guessModeFromColumn(form.wmColumn) || 'TIME'
  syncCronPreset()
  rulesLoadError.value = ''
  try {
    fieldRules.value = data.fieldRules ? JSON.parse(data.fieldRules) : []
  } catch {
    // 静默解析成空表最坏的走法：屏幕上看不见原有规则，一保存就把 field_rules 覆盖成 []
    fieldRules.value = []
    rulesLoadError.value = '这条调度的「字段映射」正文不是合法 JSON，页面按空规则显示。直接保存会覆盖掉原有规则，请先重新配好映射再保存。'
    ElMessage.error(rulesLoadError.value)
  }
  fieldRules.value.forEach((r: any) => {
    if (r.mappingConfig) r.mappingText = JSON.stringify(r.mappingConfig)
  })

  // 恢复级联与列：必须先等视图列表就绪，否则 restoreViewColumns 找不到视图而静默返回空字段
  await preloadSourceHelpers()
  if (form.sourceType === 'SQLDEV' && form.sourceViewId) {
    await restoreViewColumns()
  } else if (form.sourceType === 'STANDARD' && form.sourceTableId) {
    // 登记表 id 同样是字符串（ToStringSerializer），统一类型避免回显显示 id
    stdTableKey.value = String(form.sourceTableId)
    await loadStdColumns(form.sourceTableId)
  } else if (form.sourceType === 'SOURCE' && form.sourceName) {
    await restoreSourceCascade()
  }
  if (form.targetSourceName) await restoreTargetCascade()
}

function normalizeType(raw: string): string {
  if (!raw) return 'SOURCE'
  const u = raw.toUpperCase()
  if (u === 'TABLE') return 'STANDARD'
  if (u === 'VIEW') return 'SQLDEV'
  return u
}

// ===== 来源类型切换 =====
function onSourceTypeChange() {
  sourceColumns.value = []
  stdTableKey.value = null
}

// SOURCE 级联
async function onSourceCodeChange() {
  form.sourceDatabase = ''
  form.sourceTable = ''
  sourceDatabases.value = []
  sourceTables.value = []
  sourceColumns.value = []
  form.sourceId = resolveSourceIdByCode(form.sourceName)
  if (form.sourceName) {
    const res = await listDatabases(form.sourceName)
    sourceDatabases.value = res.data || []
  }
}
async function onSourceDbChange() {
  form.sourceTable = ''
  sourceTables.value = []
  sourceColumns.value = []
  if (form.sourceName && form.sourceDatabase) {
    const res = await listTables(form.sourceName, form.sourceDatabase)
    sourceTables.value = res.data || []
  }
}
async function onSourceTableChange() {
  sourceColumns.value = []
  if (form.sourceName && form.sourceDatabase && form.sourceTable) {
    const res = await listTableColumns(form.sourceName, form.sourceDatabase, form.sourceTable)
    sourceColumns.value = (res.data || []).map(colName).filter(Boolean)
    autoPopulateSourceOutKey()
  }
}

// STANDARD 选择登记表
async function onStdTableChange(key: any) {
  const opt = stdTableOptions.value.find((o: any) => o.key === key)
  if (!opt) return
  const t = opt.table
  form.sourceTableId = t.id
  form.sourceId = t.sourceId
  form.sourceTable = t.code
  form.sourceDatabase = t.sourceDatabase || ''
  // 关键：登记表带的是数据源显示名，运行时需 code，这里用 sourceId 映射回 code
  form.sourceName = resolveCodeBySourceId(t.sourceId)
  loadStdColumns(t.id)
}
async function loadStdColumns(tableId: string | number) {
  const res = await listStandardColumnByTableId(tableId)
  sourceColumns.value = (res.data || []).map(colName).filter(Boolean)
  autoPopulateSourceOutKey()
}

// SQLDEV 视图
async function onViewChange(id: string) {
  sourceColumns.value = []
  const v = sqlViews.value.find((x: any) => String(x.id) === String(id))
  if (v) {
    form.sourceName = v.sourceName || ''
    form.sourceDatabase = v.databaseName || ''
  }
  restoreViewColumns()
}
async function restoreViewColumns() {
  // 运行视图取结果集列名作为源字段；分页交给后端按数据源方言生成，不能再拼 MySQL 的 LIMIT
  const v = sqlViews.value.find((x: any) => String(x.id) === String(form.sourceViewId))
  if (!v) return
  try {
    const res = await executeSql({ sourceName: v.sourceName, databaseName: v.databaseName, sql: v.sqlContent, pageNum: 1, pageSize: 1 })
    const data = res.data || {}
    const columns = Array.isArray(data.columns) && data.columns.length
      ? data.columns
      : (Array.isArray(data.rows) && data.rows.length ? Object.keys(data.rows[0]) : [])
    sourceColumns.value = columns.filter(Boolean)
    autoPopulateSourceOutKey()
  } catch (e: any) {
    // 源字段下拉空着又不说原因，用户只会以为「这个视图没列」，接着把映射配歪
    sourceColumns.value = []
    ElMessage.warning(`取视图「${v.name}」的源字段失败：${e?.msg || e?.message || '接口没有返回原因'}，字段映射里的源字段列表是空的`)
  }
}

// 目标级联
async function onTargetCodeChange() {
  form.targetDatabase = ''
  form.targetTable = ''
  targetDatabases.value = []
  targetTables.value = []
  targetColumns.value = []
  if (form.targetSourceName) {
    const res = await listDatabases(form.targetSourceName)
    targetDatabases.value = res.data || []
  }
}
async function onTargetDbChange() {
  form.targetTable = ''
  targetTables.value = []
  targetColumns.value = []
  if (form.targetSourceName && form.targetDatabase) {
    const res = await listTables(form.targetSourceName, form.targetDatabase)
    targetTables.value = res.data || []
  }
}
async function onTargetTableChange() {
  targetColumns.value = []
  if (form.targetSourceName && form.targetDatabase && form.targetTable) {
    const res = await listTableColumns(form.targetSourceName, form.targetDatabase, form.targetTable)
    targetColumns.value = (res.data || []).map(colName).filter(Boolean)
  }
}

async function restoreSourceCascade() {
  const dbRes = await listDatabases(form.sourceName)
  sourceDatabases.value = dbRes.data || []
  if (form.sourceDatabase) {
    const tbRes = await listTables(form.sourceName, form.sourceDatabase)
    sourceTables.value = tbRes.data || []
    if (form.sourceTable) {
      const colRes = await listTableColumns(form.sourceName, form.sourceDatabase, form.sourceTable)
      sourceColumns.value = (colRes.data || []).map(colName).filter(Boolean)
      autoPopulateSourceOutKey()
    }
  }
}
async function restoreTargetCascade() {
  const dbRes = await listDatabases(form.targetSourceName)
  targetDatabases.value = dbRes.data || []
  if (form.targetDatabase) {
    const tbRes = await listTables(form.targetSourceName, form.targetDatabase)
    targetTables.value = tbRes.data || []
    if (form.targetTable) {
      const colRes = await listTableColumns(form.targetSourceName, form.targetDatabase, form.targetTable)
      targetColumns.value = (colRes.data || []).map(colName).filter(Boolean)
    }
  }
}

function resolveCodeBySourceId(sourceId: number | null): string {
  if (!sourceId) return ''
  const s = allSources.value.find((x: any) => x.id === sourceId)
  return s ? s.code : ''
}
function resolveSourceIdByCode(code: string): number | null {
  if (!code) return null
  const s = allSources.value.find((x: any) => x.code === code)
  return s ? s.id : null
}

/** 自动填充 sourceOutKey：若字段映射有主键标记且 sourceOutKey 为空，自动填入 */
function autoPopulateSourceOutKey() {
  if (form.sourceOutKey || !sourceColumns.value.length) return
  const pkRule = fieldRules.value.find((r: any) => r.isPrimaryKey && r.sourceField && sourceColumns.value.includes(r.sourceField))
  if (pkRule) {
    form.sourceOutKey = pkRule.sourceField
  }
}

/** 与后端 applyKeyFromPrimaryRule 同一条推导：显式值优先，否则取第一个勾选主键的规则 */
const effectiveMatchKey = computed(() => {
  const pk = fieldRules.value.find((r: any) => r.isPrimaryKey && r.sourceField && r.targetField)
  return {
    src: form.sourceOutKey || pk?.sourceField || '',
    dst: form.updateKey || pk?.targetField || ''
  }
})

const matchKeyPreview = computed(() => {
  const { src, dst } = effectiveMatchKey.value
  if (!src && !dst) return '未勾选主键：将退回目标表 outkey 列匹配（该列不存在时会自动建列，建议勾选主键）'
  return `源 ${src || '?'} → 目标 ${dst || '?'} 判重`
})

// ===== 字段映射 =====
function addRule() {
  fieldRules.value.push({ sourceField: '', targetField: '', operationType: 'NONE', transformRule: '', functionId: null, mappingText: '', isPrimaryKey: false })
}
function removeRule(i: number) { fieldRules.value.splice(i, 1) }
function autoMatch() {
  const set = new Set(fieldRules.value.map((r: any) => r.sourceField))
  for (const c of sourceColumns.value) {
    if (set.has(c)) continue
    const match = targetColumns.value.find((tc: string) => tc.toLowerCase() === c.toLowerCase())
    if (match) {
      fieldRules.value.push({ sourceField: c, targetField: match, operationType: 'NONE', transformRule: '', functionId: null, mappingText: '', isPrimaryKey: false })
      set.add(c)
    }
  }
  if (!fieldRules.value.length) ElMessage.info('未发现同名字段，请手动添加')
}

function buildRulesPayload() {
  return fieldRules.value
    .filter((r: any) => r.targetField)
    .map((r: any) => {
      const rule: any = {
        sourceField: r.sourceField || '',
        targetField: r.targetField,
        operationType: r.operationType || 'NONE',
        isPrimaryKey: !!r.isPrimaryKey
      }
      if (r.operationType === 'TRANSFORM') rule.transformRule = r.transformRule
      if (r.operationType === 'FUNCTION') rule.functionId = r.functionId
      if (r.operationType === 'MAPPING') {
        try { rule.mappingConfig = r.mappingText ? JSON.parse(r.mappingText) : {} } catch { rule.mappingConfig = {} }
      }
      return rule
    })
}

// ===== 预览 =====
async function doPreview() {
  previewLoading.value = true
  previewRows.value = []
  previewCols.value = []
  try {
    const sample = await fetchSampleRow()
    const res = await previewDispatch({ rules: buildRulesPayload(), sourceData: sample })
    const data = res.data?.previewData || []
    if (data.length) {
      previewRows.value = data
      previewCols.value = Object.keys(data[0])
    } else {
      ElMessage.info('无预览数据')
    }
  } catch (e: any) {
    ElMessage.error('转换预览失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    previewLoading.value = false
  }
}

// 取一行真实源数据作为样例
async function fetchSampleRow(): Promise<any> {
  try {
    let cfg: any = null
    if (form.sourceType === 'SQLDEV') {
      const v = sqlViews.value.find((x: any) => String(x.id) === String(form.sourceViewId))
      if (v) cfg = { sourceName: v.sourceName, databaseName: v.databaseName, sql: v.sqlContent }
    } else if (form.sourceType === 'SOURCE' || form.sourceType === 'STANDARD') {
      if (form.sourceName && form.sourceTable) cfg = { sourceName: form.sourceName, databaseName: form.sourceDatabase, sql: `SELECT * FROM ${form.sourceTable}` }
    }
    if (cfg) {
      const res = await executeSql({ ...cfg, pageNum: 1, pageSize: 1 })
      const rows = res.data?.rows || []
      if (rows.length) return rows[0]
    }
  } catch (e: any) {
    // 静默退回合成样例是最容易被误读的一种「失败」：用户会以为屏幕上就是库里的值
    ElMessage.warning('没取到真实源数据（' + (e?.msg || e?.message || '源查询失败') + '），下面用字段名合成的样例只看格式、不看值')
  }
  // 合成样例：源字段 -> 字段名本身，便于观察函数效果
  const synth: any = {}
  fieldRules.value.forEach((r: any) => { if (r.sourceField) synth[r.sourceField] = r.sourceField })
  return synth
}

// ===== 步骤流转 =====
async function nextStep() {
  if (active.value === 0) {
    if (!formRef.value) return
    await formRef.value.validate()
  }
  if (active.value === 1) {
    if (form.sourceType === 'SOURCE' && !form.sourceTable) { ElMessage.warning('请选择源表'); return }
    if (form.sourceType === 'STANDARD' && !form.sourceTableId) { ElMessage.warning('请选择数据标准登记表'); return }
    if (form.sourceType === 'SQLDEV' && !form.sourceViewId) { ElMessage.warning('请选择SQL视图'); return }
    if (!form.targetTable) { ElMessage.warning('请选择目标表'); return }
    if (!fieldRules.value.length && sourceColumns.value.length) {
      autoMatch()
      if (!fieldRules.value.length) addRule()
    }
  }
  if (active.value === 2) {
    // 进入"同步策略"：已保存的配置从后端取带类型的候选列，新建的只能用已加载的源字段名
    await loadWmOptions()
    if (form.syncMode === 'INCR' && !form.wmColumn) onWmColumnChange(form.wmColumn)
  }
  if (active.value === 3 && form.syncMode === 'INCR') {
    if (!form.wmColumn) { ElMessage.warning('增量同步需要选择增量标记列'); return }
    if (form.wmInit && form.wmDataType === 'NUMBER' && isNaN(Number(form.wmInit))) {
      ElMessage.warning('按递增编号增量时，起始位置请填数字'); return
    }
    if (form.wmInit && form.wmDataType === 'TIME'
        && isNaN(new Date(String(form.wmInit).replace(/-/g, '/')).getTime())) {
      ElMessage.warning('按日期增量时，起始位置请填时间，如 2026-01-01 00:00:00'); return
    }
  }
  active.value++
}

/** 增量标记列候选：已保存走后端(带真实类型/推荐)，新建走本地源字段名 */
async function loadWmOptions() {
  if (form.id) {
    try {
      const res: any = await listWmColumns(form.id!)
      wmOptions.value = res.data || []
      // 后端带回真实类型后，把旧配置的 AUTO 落成确定的「按日期 / 按递增编号」
      if (form.wmDataType === 'AUTO') form.wmDataType = guessModeFromColumn(form.wmColumn) || 'TIME'
      if (wmOptions.value.length && !form.wmColumn) {
        const rec = wmOptions.value.find((c: any) => c.recommended)
        if (rec) ElMessage.info(`检测到可用作增量标记的列：${rec.column}（${rec.wmKind === 'TIME' ? '时间' : '数值'}），可直接选择`)
      }
      return
    } catch { /* 回退本地列名 */ }
  }
  buildLocalWmOptions()
}

function buildLocalWmOptions() {
  wmOptions.value = (sourceColumns.value || []).map((c: string) => ({
    column: c,
    dataType: '',
    wmKind: guessWmKind(c),
    recommended: /update|modify|sync|time|date|stamp|_id$|^id$|seq|_no/.test(String(c).toLowerCase())
  }))
}

function guessWmKind(name: string) {
  const n = String(name).toLowerCase()
  if (/time|date|stamp/.test(n)) return 'TIME'
  if (/^id$|_id$|seq|no$/.test(n)) return 'NUMBER'
  return ''
}

function onSyncModeChange(v: string) {
  if (v === 'INCR' && !form.wmColumn && wmOptions.value.length) {
    const rec = wmOptions.value.find((c: any) => c.recommended)
    if (rec) { form.wmColumn = rec.column; onWmColumnChange(rec.column) }
  }
}

/** 选列后把「增量方式」对齐到列的真实类型：日期列=按日期，递增列=按递增编号 */
function onWmColumnChange(col: string) {
  const hit = wmOptions.value.find((c: any) => c.column === col)
  if (!hit || (hit.wmKind !== 'TIME' && hit.wmKind !== 'NUMBER')) return
  if (form.wmDataType === hit.wmKind) return
  form.wmDataType = hit.wmKind
  if (hit.wmKind !== 'TIME') form.wmSafeLagSec = 0
  ElMessage.closeAll()
  ElMessage.info(`${col} 已按「${hit.wmKind === 'TIME' ? '按日期' : '按递增编号'}」方式增量`)
}

/** 切换增量方式：清掉与方式不匹配的已选列；递增编号没有"秒"的概念，安全余量归零 */
function onWmModeChange(kind: string) {
  if (kind !== 'TIME') form.wmSafeLagSec = 0
  const hit = wmOptions.value.find((c: any) => c.column === form.wmColumn)
  if (hit && hit.wmKind && hit.wmKind !== 'UNKNOWN' && hit.wmKind !== kind) {
    form.wmColumn = ''
  }
}

/** 旧配置的 AUTO 无法直接对应二选一：按列的真实类型/列名推断，推断不出就按日期 */
function guessModeFromColumn(col: string): 'TIME' | 'NUMBER' | '' {
  const hit = wmOptions.value.find((c: any) => c.column === col)
  if (hit && (hit.wmKind === 'TIME' || hit.wmKind === 'NUMBER')) return hit.wmKind
  return guessWmKind(col) as 'TIME' | 'NUMBER' | ''
}

async function handleResetWm() {
  try {
    await ElMessageBox.confirm('清空同步记录后，下一次增量执行会重新整表搬一遍并记下最新位置。确认清空？', '提示', { type: 'warning' })
  } catch { return }
  try {
    await resetDispatchWm(form.id!, '')
    currentWm.value = ''
    ElMessage.success('同步记录已清空')
  } catch (e: any) {
    ElMessage.error('清空同步记录失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  }
}

async function submit() {
  // 提交前加固：自定义 cron 轻校验 + 处理列完整性校验，避免静默存入无效配置
  if (rulesLoadError.value) {
    ElMessage.error(rulesLoadError.value)
    active.value = 2
    return
  }
  if (cronPreset.value === 'CUSTOM' && !isLikelyValidCron(form.cronExpression)) {
    ElMessage.warning('自定义 cron 表达式格式疑似无效（应为 6~7 段，如 0 0 2 * * ?）')
    active.value = 0
    return
  }
  const badFn = fieldRules.value.find((r: any) => r.targetField && r.operationType === 'FUNCTION' && !r.functionId)
  if (badFn) { ElMessage.warning(`目标字段「${badFn.targetField}」选了“函数处理”但未选择转换函数`); active.value = 2; return }
  const badT = fieldRules.value.find((r: any) => r.targetField && r.operationType === 'TRANSFORM' && !r.transformRule)
  if (badT) { ElMessage.warning(`目标字段「${badT.targetField}」选了“内置转换”但未选择规则`); active.value = 2; return }
  if (form.syncMode === 'INCR' && !form.wmColumn) { ElMessage.warning('增量同步需要选择增量标记列'); active.value = 3; return }
  submitLoading.value = true
  try {
    form.fieldRules = JSON.stringify(buildRulesPayload())
    // 判重键与「主键勾选」对齐（后端同规则兜底）：回填后列表卡片与编辑回显都看得到实际匹配方式
    if (form.operationType !== 'INSERT') {
      const mk = effectiveMatchKey.value
      form.sourceOutKey = mk.src
      form.updateKey = mk.dst
    }
    if (form.id) { await updateDispatch({ ...form }); ElMessage.success('修改成功') }
    else { await addDispatch({ ...form }); ElMessage.success('新增成功') }
    visible.value = false
    emit('saved')
  } catch (e: any) {
    ElMessage.error('保存调度失败：' + (e?.msg || e?.message || '接口没有返回原因'))
  } finally {
    submitLoading.value = false
  }
}

function resetAll() {
  active.value = 0
  form.id = null
  form.dispatchNo = ''
  form.applicant = ''
  form.name = ''
  form.groupId = null
  form.sourceType = 'SOURCE'
  form.sourceViewId = null
  form.sourceId = null
  form.sourceTableId = null
  form.sourceName = ''
  form.sourceDatabase = ''
  form.sourceTable = ''
  form.targetSourceName = ''
  form.targetDatabase = ''
  form.targetTable = ''
  form.fieldRules = ''
  form.operationType = 'INSERT'
  form.updateKey = ''
  form.sourceOutKey = ''
  form.filterExpr = ''
  filterMode.value = 'NONE'
  filterRows.value = []
  form.cronExpression = ''
  form.syncMode = 'FULL'
  form.wmColumn = ''
  form.wmDataType = 'TIME'
  form.wmInit = ''
  form.wmSafeLagSec = 0
  form.batchSize = 2000
  form.maxRowsPerRun = 0
  form.autoAddColumn = '0'
  currentWm.value = ''
  lastSyncTime.value = ''
  wmOptions.value = []
  form.status = '1'
  cronPreset.value = ''
  stdTableKey.value = null
  sourceDatabases.value = []
  sourceTables.value = []
  sourceColumns.value = []
  targetDatabases.value = []
  targetTables.value = []
  targetColumns.value = []
  fieldRules.value = []
  rulesLoadError.value = ''
  previewRows.value = []
  previewCols.value = []
}

defineExpose({ open })
</script>

<style scoped>
.mb16 { margin-bottom: 16px; }
.toolbar { margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
.hint { color: #909399; font-size: 12px; margin-top: 4px; }
.hint-warn { color: #e6a23c; }
.hint-inline { color: #909399; font-size: 12px; margin-left: 8px; }
.arrow { color: #c0c4cc; font-size: 16px; }
.dash { color: #c0c4cc; }
.cron-code { float: right; color: #909399; font-size: 12px; margin-left: 16px; }
.fn-empty { padding: 8px 12px; color: #909399; font-size: 12px; line-height: 1.5; }
.wm-opt-type { float: right; color: #909399; font-size: 12px; margin-left: 16px; }
.filter-box { padding: 10px 12px; background: #f7f9fc; border: 1px solid #e7ebf2; border-radius: 6px; margin-bottom: 8px; }
.filter-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.filter-lead { width: 56px; color: #909399; font-size: 12px; font-family: var(--el-font-family-mono, monospace); }
.filter-preview { margin: 4px 0 8px; }
.filter-preview b { color: #303133; }
.match-preview { margin-top: 4px; color: #303133; }
.wm-current {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 18px;
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  color: #606266;
  font-size: 13px;
}
.wm-current b { color: #303133; }
</style>
