<script setup lang="ts" name="ItExtensionPanel">
/**
 * IT 资产扩展面板（资产详情抽屉内嵌）
 *
 * - 顶部只读展示主档摘要，扩展表单不重复录入通用台账字段
 * - 按资产大类映射默认子页：COMPUTER→电脑、SERVER→服务器、其余→信息设备；
 *   便携设备档案通过子页手工切换维护（资产大类字典无便携维度）
 * - 流转动作与后端收敛口径一致：领用/借用/归还/调拨/盘点调整；
 *   维修走 EAM 报修、报废走报废单，本面板不提供该两类动作
 */
import { ElMessage } from 'element-plus'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import type {
  AssetItComputer,
  AssetItInfoDevice,
  AssetItPortable,
  AssetItServer,
  AssetTransferLog,
} from '@/types/api/gad/asset/it/extension'
import type { User, TreeSelect } from '@/types'
import {
  executeAssetTransfer,
  getItComputer,
  getItInfoDevice,
  getItPortable,
  getItServer,
  listAssetTransferLogs,
  saveItComputer,
  saveItInfoDevice,
  saveItPortable,
  saveItServer,
} from '@/api/gad/asset/it/extension'
import { deptTreeSelect, listUser } from '@/api/system/access/user'

type ItTab = 'computer' | 'server' | 'portable' | 'info' | 'transfer'

const props = defineProps<{
  assetInfo: AssetInfo
  defaultTab?: ItTab
  /** 限定展示的扩展子页；缺省展示全部（资产台账详情抽屉），独立档案页只传本类型 */
  onlyTabs?: ItTab[]
}>()

const emit = defineEmits<{ updated: [] }>()

const { erp_asset_status } = useDict('erp_asset_status')

function showTab(tab: ItTab): boolean {
  return !props.onlyTabs?.length || props.onlyTabs.includes(tab)
}

function initialTab(): ItTab {
  const preferred = props.defaultTab || 'info'
  return showTab(preferred) ? preferred : props.onlyTabs![0]
}

const activeTab = ref<ItTab>(initialTab())
watch(
  () => props.defaultTab,
  (tab: ItTab | undefined) => {
    if (tab && showTab(tab)) activeTab.value = tab
  },
)

function dictLabel(options: any[], value?: string): string {
  if (!value) return '-'
  return options.find((item: any) => item.value === value)?.label || value
}

function formatTime(value?: string): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '-'
}

/* ---------- 扩展表单 ---------- */

function freshComputer(assetId?: string): AssetItComputer {
  return { assetId, computerType: 'DESKTOP', memoryGb: 16, sysDiskGb: 512, diskEncryptionStatus: 'UNKNOWN' }
}

function freshServer(assetId?: string): AssetItServer {
  return {
    assetId,
    formFactor: '2U_RACK',
    rackUnits: 2,
    startU: 1,
    envType: 'PROD',
    criticalityLevel: 'TIER2',
    cpuSockets: 2,
    cpuTotalCores: 32,
    memoryGb: 128,
    powerConfig: '1+1冗余',
    runStatus: 'RUNNING',
  }
}

function freshPortable(assetId?: string): AssetItPortable {
  return {
    assetId,
    deviceType: 'LAPTOP',
    usageMode: 'LONG_TERM',
    mdmStatus: 'UNENROLLED',
    encryptionStatus: 'UNKNOWN',
    remoteWipeTested: 0,
  }
}

function freshInfoDevice(assetId?: string): AssetItInfoDevice {
  return { assetId, deviceCategory: 'NETWORK' }
}

const computerForm = reactive<AssetItComputer>(freshComputer())
const serverForm = reactive<AssetItServer>(freshServer())
const portableForm = reactive<AssetItPortable>(freshPortable())
const infoForm = reactive<AssetItInfoDevice>(freshInfoDevice())

const loading = ref(false)
const savingTab = ref<'' | 'computer' | 'server' | 'portable' | 'info'>('')

function resetForm<T extends object>(form: T, defaults: T) {
  Object.keys(form).forEach((key) => delete (form as Record<string, unknown>)[key])
  Object.assign(form, defaults)
}

function resetForms(assetId?: string) {
  resetForm(computerForm, freshComputer(assetId))
  resetForm(serverForm, freshServer(assetId))
  resetForm(portableForm, freshPortable(assetId))
  resetForm(infoForm, freshInfoDevice(assetId))
}

async function reload() {
  const aid = props.assetInfo.id
  if (!aid) return
  loading.value = true
  try {
    const [cRes, sRes, pRes, iRes, tRes] = await Promise.allSettled([
      getItComputer(aid),
      getItServer(aid),
      getItPortable(aid),
      getItInfoDevice(aid),
      listAssetTransferLogs(aid),
    ])
    if ([cRes, sRes, pRes, iRes, tRes].some((item) => item.status === 'rejected')) {
      ElMessage.warning('部分扩展档案加载失败，请刷新后重试')
    }
    if (cRes.status === 'fulfilled' && cRes.value.data) Object.assign(computerForm, cRes.value.data)
    if (sRes.status === 'fulfilled' && sRes.value.data) Object.assign(serverForm, sRes.value.data)
    if (pRes.status === 'fulfilled' && pRes.value.data) Object.assign(portableForm, pRes.value.data)
    if (iRes.status === 'fulfilled' && iRes.value.data) Object.assign(infoForm, iRes.value.data)
    if (tRes.status === 'fulfilled') transferLogs.value = tRes.value.data || []
  } finally {
    loading.value = false
  }
}

watch(
  () => props.assetInfo.id,
  (aid: string | undefined) => {
    resetForms(aid)
    reload()
  },
)
onMounted(() => {
  resetForms(props.assetInfo.id)
  reload()
})

function warn(message: string): false {
  ElMessage.warning(message)
  return false
}

function validateComputer(): boolean {
  if (!computerForm.hostname?.trim()) return warn('主机名不能为空')
  if (!computerForm.computerType) return warn('请选择电脑类型')
  if (!computerForm.cpuModel?.trim()) return warn('CPU型号不能为空')
  if (!computerForm.diskEncryptionStatus) return warn('请选择磁盘加密状态')
  return true
}

function validateServer(): boolean {
  if (!serverForm.hostname?.trim()) return warn('服务器主机名不能为空')
  if (!serverForm.cabinetNo?.trim()) return warn('机柜编号不能为空')
  if (!serverForm.startU || !serverForm.rackUnits) return warn('起始U位与占用U数不能为空')
  if (serverForm.startU + serverForm.rackUnits - 1 > 48) return warn('U位区间超出机柜上限（末位U不得超过 48）')
  if (!serverForm.businessSystem?.trim()) return warn('承载业务不能为空')
  if (!serverForm.saOwnerName?.trim()) return warn('系统管理员不能为空')
  if (!serverForm.cpuModel?.trim()) return warn('CPU型号不能为空')
  if (!serverForm.storageRaidConfig?.trim()) return warn('存储RAID配置不能为空')
  return true
}

function validatePortable(): boolean {
  if (!portableForm.deviceType) return warn('请选择便携类型')
  if (!portableForm.usageMode) return warn('请选择使用模式')
  if (portableForm.usageMode === 'TEMP_BORROW' && !portableForm.expectedReturnDate) {
    return warn('短期借用模式下预计归还日期不能为空')
  }
  if (['SMARTPHONE', 'INDUSTRIAL_PDA'].includes(portableForm.deviceType || '') && !portableForm.imei1?.trim()) {
    return warn('手机/工业PDA必须填写IMEI1')
  }
  if (!portableForm.mdmStatus) return warn('请选择MDM状态')
  if (!portableForm.encryptionStatus) return warn('请选择加密状态')
  return true
}

function validateInfoDevice(): boolean {
  if (!infoForm.deviceCategory) return warn('请选择设备大类')
  return true
}

function onCoresChange(cores?: number) {
  if (cores && !computerForm.cpuThreads) computerForm.cpuThreads = cores * 2
}

function saveComputer() {
  if (!validateComputer()) return
  savingTab.value = 'computer'
  saveItComputer({ ...computerForm })
    .then(() => {
      ElMessage.success('电脑扩展档案已保存')
      return reload()
    })
    .catch(() => undefined)
    .finally(() => {
      if (savingTab.value === 'computer') savingTab.value = ''
    })
}

function saveServer() {
  if (!validateServer()) return
  savingTab.value = 'server'
  saveItServer({ ...serverForm })
    .then(() => {
      ElMessage.success('服务器扩展档案已保存')
      return reload()
    })
    .catch(() => undefined)
    .finally(() => {
      if (savingTab.value === 'server') savingTab.value = ''
    })
}

function savePortable() {
  if (!validatePortable()) return
  savingTab.value = 'portable'
  saveItPortable({ ...portableForm })
    .then(() => {
      ElMessage.success('便携设备扩展档案已保存')
      return reload()
    })
    .catch(() => undefined)
    .finally(() => {
      if (savingTab.value === 'portable') savingTab.value = ''
    })
}

function saveInfoDevice() {
  if (!validateInfoDevice()) return
  savingTab.value = 'info'
  saveItInfoDevice({ ...infoForm })
    .then(() => {
      ElMessage.success('信息设备扩展档案已保存')
      return reload()
    })
    .catch(() => undefined)
    .finally(() => {
      if (savingTab.value === 'info') savingTab.value = ''
    })
}

/* ---------- 流转登记 ---------- */

const TRANSFER_ACTIONS = [
  { label: '领用', value: 'RECEIVE' },
  { label: '借用', value: 'BORROW' },
  { label: '归还', value: 'RETURN' },
  { label: '调拨', value: 'TRANSFER' },
  { label: '盘点调整', value: 'STOCKTAKE_ADJ' },
]

const ACTION_LABELS: Record<string, string> = {
  RECEIVE: '领用',
  BORROW: '借用',
  RETURN: '归还',
  TRANSFER: '调拨',
  STOCKTAKE_ADJ: '盘点调整',
  REPAIR_IN: '送修',
  REPAIR_OUT: '维修出库',
  SCRAP: '报废',
}

const transferLogs = ref<AssetTransferLog[]>([])
const transferVisible = ref(false)
const transferSubmitting = ref(false)
const deptOptions = ref<TreeSelect[]>([])
const userOptions = ref<User[]>([])
const transferForm = reactive<AssetTransferLog>({})

// el-tree-select 的 value 字段名不在 Element Plus TreeOptionProps 类型中，沿用仓库既有写法
const deptTreeProps: any = { label: 'label', value: 'id', children: 'children' }

const transferNeedUser = computed(() => ['RECEIVE', 'BORROW'].includes(transferForm.actionType || ''))
const transferNeedDept = computed(() => ['RECEIVE', 'TRANSFER'].includes(transferForm.actionType || ''))
const transferNeedPlace = computed(() => transferForm.actionType !== 'STOCKTAKE_ADJ')
const transferNeedReturnDate = computed(() => transferForm.actionType === 'BORROW')
const transferNeedReason = computed(() => transferForm.actionType === 'STOCKTAKE_ADJ')

function isActionDisabled(action: string): boolean {
  const status = props.assetInfo.assetStatus
  if (status === 'SCRAPPED') return true
  if (status === 'REPAIRING' && action !== 'STOCKTAKE_ADJ') return true
  if (action === 'RETURN' && !props.assetInfo.custodianId) return true
  return false
}

function loadTransferOptions() {
  if (deptOptions.value.length === 0) {
    deptTreeSelect().then((res) => {
      deptOptions.value = (res.data as unknown as TreeSelect[]) || []
    })
  }
  if (userOptions.value.length === 0) {
    listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
      userOptions.value = (res.rows || []) as unknown as User[]
    })
  }
}

function openTransferDialog(actionType: string) {
  Object.assign(transferForm, {
    assetId: props.assetInfo.id,
    actionType,
    toUserId: undefined,
    toDeptId: undefined,
    toPlaceId: undefined,
    expectedReturnDate: undefined,
    actualReturnDate: undefined,
    reason: '',
  })
  transferVisible.value = true
  loadTransferOptions()
}

function validateTransfer(): boolean {
  const action = transferForm.actionType
  if (action === 'RECEIVE' && !transferForm.toUserId) return warn('领用必须指定使用人')
  if (action === 'BORROW') {
    if (!transferForm.toUserId) return warn('借用必须指定使用人')
    if (!transferForm.expectedReturnDate) return warn('借用必须填写预计归还日期')
  }
  if (action === 'TRANSFER') {
    const deptChanged = !!transferForm.toDeptId && transferForm.toDeptId !== props.assetInfo.deptId
    const placeChanged = !!transferForm.toPlaceId && transferForm.toPlaceId !== props.assetInfo.siteId
    if (!deptChanged && !placeChanged) return warn('调拨至少需要变更部门或存放地点')
  }
  if (action === 'STOCKTAKE_ADJ' && !transferForm.reason?.trim()) return warn('盘点调整必须填写调整原因')
  return true
}

function submitTransfer() {
  if (!validateTransfer()) return
  transferSubmitting.value = true
  executeAssetTransfer({ ...transferForm, reason: transferForm.reason?.trim() || undefined })
    .then(() => {
      ElMessage.success('资产流转已登记')
      transferVisible.value = false
      emit('updated')
      return reload()
    })
    .catch(() => undefined)
    .finally(() => {
      transferSubmitting.value = false
    })
}
</script>

<template>
  <div v-loading="loading" class="it-extension-panel">
    <!-- 主资产摘要（数据来自 asset_info，扩展表单不再重复录入通用台账字段） -->
    <el-descriptions :column="4" size="small" border class="asset-summary-bar">
      <el-descriptions-item label="资产编号">{{ assetInfo.assetCode || '-' }}</el-descriptions-item>
      <el-descriptions-item label="资产名称">{{ assetInfo.assetName || '-' }}</el-descriptions-item>
      <el-descriptions-item label="当前状态">
        <dict-tag :options="erp_asset_status" :value="assetInfo.assetStatus" />
      </el-descriptions-item>
      <el-descriptions-item label="品牌/型号">{{ assetInfo.brand || '-' }} / {{ assetInfo.specModel || '-' }}</el-descriptions-item>
      <el-descriptions-item label="序列号">{{ assetInfo.serialNo || '-' }}</el-descriptions-item>
      <el-descriptions-item label="责任部门/使用人">
        {{ assetInfo.deptName || '-' }} / {{ assetInfo.custodianName || '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="存放地点" :span="2">{{ assetInfo.siteName || '-' }}</el-descriptions-item>
    </el-descriptions>

    <el-tabs v-model="activeTab" class="compact-tabs">
      <!-- 1. 电脑扩展 -->
      <el-tab-pane v-if="showTab('computer')" label="电脑扩展" name="computer">
        <el-form :model="computerForm" label-width="110px" size="small" class="compact-form">
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="主机名" required>
                <el-input v-model="computerForm.hostname" placeholder="如 DEPT-PC-01" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="电脑类型" required>
                <el-select v-model="computerForm.computerType" class="w-full">
                  <el-option label="台式机" value="DESKTOP" />
                  <el-option label="一体机" value="AIO" />
                  <el-option label="工作站" value="WORKSTATION" />
                  <el-option label="迷你主机" value="MINI_PC" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="CPU型号" required>
                <el-input v-model="computerForm.cpuModel" placeholder="如 i5-12400" maxlength="100" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="内存(GB)" required>
                <el-input-number v-model="computerForm.memoryGb" :min="0" :max="4096" class="w-full" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="CPU核数">
                <el-input-number
                  v-model="computerForm.cpuCores"
                  :min="1"
                  :max="255"
                  class="w-full"
                  @change="onCoresChange"
                />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="CPU线程数">
                <el-input-number v-model="computerForm.cpuThreads" :min="1" :max="512" class="w-full" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="系统盘(GB)">
                <el-input-number v-model="computerForm.sysDiskGb" :min="0" :max="100000" class="w-full" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="磁盘加密" required>
                <el-select v-model="computerForm.diskEncryptionStatus" class="w-full">
                  <el-option label="已加密" value="ENABLED" />
                  <el-option label="未加密" value="DISABLED" />
                  <el-option label="部分加密" value="PARTIAL" />
                  <el-option label="未知" value="UNKNOWN" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="有线MAC">
                <el-input v-model="computerForm.wiredMac" maxlength="32" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="IP地址">
                <el-input v-model="computerForm.ipAddress" maxlength="45" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="操作系统">
                <el-input v-model="computerForm.osVersion" maxlength="100" />
              </el-form-item>
            </el-col>
            <el-col :span="8" class="text-right">
              <el-button
                type="primary"
                size="small"
                :loading="savingTab === 'computer'"
                v-hasPermi="['asset:info:edit', 'asset:it:edit']"
                @click="saveComputer"
              >
                保存电脑扩展
              </el-button>
            </el-col>
          </el-row>
        </el-form>
      </el-tab-pane>

      <!-- 2. 服务器扩展 -->
      <el-tab-pane v-if="showTab('server')" label="服务器扩展" name="server">
        <el-form :model="serverForm" label-width="110px" size="small" class="compact-form">
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="主机名/FQDN" required>
                <el-input v-model="serverForm.hostname" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="机柜编号" required>
                <el-input v-model="serverForm.cabinetNo" placeholder="同机柜 U 位不可重叠" maxlength="32" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="环境属性" required>
                <el-select v-model="serverForm.envType" class="w-full">
                  <el-option label="生产" value="PROD" />
                  <el-option label="预发" value="STAGE" />
                  <el-option label="测试" value="TEST" />
                  <el-option label="开发" value="DEV" />
                  <el-option label="灾备" value="DR" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="起始U位" required>
                <el-input-number v-model="serverForm.startU" :min="1" :max="48" class="w-full" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="占用U数" required>
                <el-input-number v-model="serverForm.rackUnits" :min="1" :max="48" class="w-full" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="运行状态" required>
                <el-select v-model="serverForm.runStatus" class="w-full">
                  <el-option label="运行中" value="RUNNING" />
                  <el-option label="维护中" value="MAINTENANCE" />
                  <el-option label="停机" value="STOPPED" />
                  <el-option label="故障" value="FAULT" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="承载业务" required>
                <el-input v-model="serverForm.businessSystem" maxlength="128" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="系统管理员" required>
                <el-input v-model="serverForm.saOwnerName" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="CPU型号" required>
                <el-input v-model="serverForm.cpuModel" placeholder="如 Xeon 6338" maxlength="128" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="业务IP">
                <el-input v-model="serverForm.businessIp" maxlength="45" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="带外管理IP">
                <el-input v-model="serverForm.oobMgmtIp" maxlength="45" />
              </el-form-item>
            </el-col>
            <el-col :span="8" class="text-right">
              <el-button
                type="primary"
                size="small"
                :loading="savingTab === 'server'"
                v-hasPermi="['asset:info:edit', 'asset:it:edit']"
                @click="saveServer"
              >
                保存服务器扩展
              </el-button>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="16">
              <el-form-item label="存储RAID配置" required>
                <el-input v-model="serverForm.storageRaidConfig" placeholder="如 2x480G SSD RAID1 + 4x4T SAS RAID5" maxlength="255" />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>
      </el-tab-pane>

      <!-- 3. 便携设备扩展 -->
      <el-tab-pane v-if="showTab('portable')" label="便携设备扩展" name="portable">
        <el-form :model="portableForm" label-width="110px" size="small" class="compact-form">
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="便携类型" required>
                <el-select v-model="portableForm.deviceType" class="w-full">
                  <el-option label="笔记本" value="LAPTOP" />
                  <el-option label="平板" value="TABLET" />
                  <el-option label="工业PDA" value="INDUSTRIAL_PDA" />
                  <el-option label="智能手机" value="SMARTPHONE" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="使用模式" required>
                <el-select v-model="portableForm.usageMode" class="w-full">
                  <el-option label="长期领用" value="LONG_TERM" />
                  <el-option label="短期借用" value="TEMP_BORROW" />
                  <el-option label="项目专用" value="PROJECT_DEDICATED" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="MDM状态" required>
                <el-select v-model="portableForm.mdmStatus" class="w-full">
                  <el-option label="已纳管" value="ENROLLED" />
                  <el-option label="未纳管" value="UNENROLLED" />
                  <el-option label="豁免" value="EXEMPT" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="加密状态" required>
                <el-select v-model="portableForm.encryptionStatus" class="w-full">
                  <el-option label="已加密" value="ENABLED" />
                  <el-option label="未加密" value="DISABLED" />
                  <el-option label="未知" value="UNKNOWN" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="远程擦除验证">
                <el-switch v-model="portableForm.remoteWipeTested" :active-value="1" :inactive-value="0" />
              </el-form-item>
            </el-col>
            <el-col v-if="['SMARTPHONE', 'INDUSTRIAL_PDA'].includes(portableForm.deviceType || '')" :span="8">
              <el-form-item label="IMEI1" required>
                <el-input v-model="portableForm.imei1" maxlength="32" />
              </el-form-item>
            </el-col>
            <el-col v-if="portableForm.usageMode === 'TEMP_BORROW'" :span="8">
              <el-form-item label="预计归还日" required>
                <el-date-picker
                  v-model="portableForm.expectedReturnDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  class="w-full"
                />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="24" class="text-right">
              <el-button
                type="primary"
                size="small"
                :loading="savingTab === 'portable'"
                v-hasPermi="['asset:info:edit', 'asset:it:edit']"
                @click="savePortable"
              >
                保存便携扩展
              </el-button>
            </el-col>
          </el-row>
        </el-form>
      </el-tab-pane>

      <!-- 4. 信息设备扩展 -->
      <el-tab-pane v-if="showTab('info')" label="信息设备扩展" name="info">
        <el-form :model="infoForm" label-width="110px" size="small" class="compact-form">
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="设备大类" required>
                <el-select v-model="infoForm.deviceCategory" class="w-full">
                  <el-option label="网络设备" value="NETWORK" />
                  <el-option label="安全设备" value="SECURITY" />
                  <el-option label="办公外设" value="PERIPHERAL" />
                  <el-option label="视听设备" value="AV" />
                  <el-option label="存储设备" value="STORAGE" />
                  <el-option label="其他" value="OTHER" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="设备小类">
                <el-input v-model="infoForm.deviceSubCategory" maxlength="32" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="管理IP">
                <el-input v-model="infoForm.mgmtIp" maxlength="45" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="业务VLAN">
                <el-input v-model="infoForm.vlanId" placeholder="如 10,20,100" maxlength="64" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="主MAC地址">
                <el-input v-model="infoForm.macAddress" maxlength="32" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="维保级别">
                <el-input v-model="infoForm.warrantyLevel" maxlength="64" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="巡检周期">
                <el-select v-model="infoForm.inspectionCycle" clearable class="w-full">
                  <el-option label="每周" value="WEEKLY" />
                  <el-option label="每月" value="MONTHLY" />
                  <el-option label="每季度" value="QUARTERLY" />
                  <el-option label="每年" value="YEARLY" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="16" class="text-right">
              <el-button
                type="primary"
                size="small"
                :loading="savingTab === 'info'"
                v-hasPermi="['asset:info:edit', 'asset:it:edit']"
                @click="saveInfoDevice"
              >
                保存信息扩展
              </el-button>
            </el-col>
          </el-row>
        </el-form>
      </el-tab-pane>

      <!-- 5. 流转轨迹 -->
      <el-tab-pane v-if="showTab('transfer')" label="流转轨迹" name="transfer">
        <el-alert
          v-if="assetInfo.assetStatus === 'SCRAPPED'"
          type="error"
          :closable="false"
          show-icon
          title="已报废资产不允许流转"
          class="transfer-alert"
        />
        <el-alert
          v-else-if="assetInfo.assetStatus === 'REPAIRING'"
          type="warning"
          :closable="false"
          show-icon
          title="维修中的资产仅允许盘点调整，维修出库请走 EAM 维修工单"
          class="transfer-alert"
        />
        <div class="action-bar">
          <el-button
            v-for="act in TRANSFER_ACTIONS"
            :key="act.value"
            size="small"
            :disabled="isActionDisabled(act.value)"
            v-hasPermi="['asset:info:edit', 'asset:it:edit']"
            @click="openTransferDialog(act.value)"
          >
            {{ act.label }}
          </el-button>
          <span class="action-tip">维修走 EAM 报修、报废走报废单，不在此登记</span>
        </div>
        <el-empty v-if="transferLogs.length === 0" description="暂无流转记录" :image-size="70" />
        <el-table v-else :data="transferLogs" size="small" border stripe max-height="300">
          <el-table-column prop="transferNo" label="流转单号" width="170" />
          <el-table-column label="动作" width="100">
            <template #default="{ row }">{{ ACTION_LABELS[row.actionType] || row.actionType || '-' }}</template>
          </el-table-column>
          <el-table-column label="状态变更" width="150">
            <template #default="{ row }">
              {{ dictLabel(erp_asset_status, row.beforeStatus) }} → {{ dictLabel(erp_asset_status, row.afterStatus) }}
            </template>
          </el-table-column>
          <el-table-column label="人员变动" width="170">
            <template #default="{ row }">{{ row.fromUserName || '-' }} → {{ row.toUserName || '-' }}</template>
          </el-table-column>
          <el-table-column label="位置变动" width="220">
            <template #default="{ row }">{{ row.fromLocation || '-' }} → {{ row.toLocation || '-' }}</template>
          </el-table-column>
          <el-table-column prop="reason" label="原因/说明" min-width="150" show-overflow-tooltip />
          <el-table-column label="发生时间" width="160">
            <template #default="{ row }">{{ formatTime(row.actionTime) }}</template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="transferVisible" title="资产流转登记" width="560px" append-to-body>
      <el-form :model="transferForm" label-width="100px" size="small">
        <el-form-item label="流转动作">
          <el-input :model-value="ACTION_LABELS[transferForm.actionType || ''] || transferForm.actionType" disabled />
        </el-form-item>
        <el-form-item v-if="transferNeedUser" label="目标使用人" required>
          <el-select v-model="transferForm.toUserId" filterable clearable placeholder="请选择使用人" class="w-full">
            <el-option
              v-for="item in userOptions"
              :key="item.userId"
              :label="`${item.cnName || item.userName || '-'}（${item.userName || '-'}）`"
              :value="item.userId!"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="transferNeedDept" label="目标部门">
          <el-tree-select
            v-model="transferForm.toDeptId"
            :data="deptOptions"
            :props="deptTreeProps"
            node-key="id"
            check-strictly
            filterable
            clearable
            placeholder="留空表示不变"
            class="w-full"
          />
        </el-form-item>
        <el-form-item v-if="transferNeedPlace" label="目标地点">
          <site-selector v-model="transferForm.toPlaceId" />
        </el-form-item>
        <el-form-item v-if="transferNeedReturnDate" label="预计归还日" required>
          <el-date-picker
            v-model="transferForm.expectedReturnDate"
            type="date"
            value-format="YYYY-MM-DD"
            class="w-full"
          />
        </el-form-item>
        <el-form-item :label="transferNeedReason ? '调整原因' : '原因/说明'" :required="transferNeedReason">
          <el-input v-model="transferForm.reason" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="transferVisible = false">取消</el-button>
        <el-button type="primary" size="small" :loading="transferSubmitting" @click="submitTransfer">确认提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style lang="scss" scoped>
.it-extension-panel {
  .asset-summary-bar {
    margin-bottom: 8px;
  }

  .compact-form {
    padding-top: 6px;
  }

  .action-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 8px;
  }

  .action-tip {
    color: #909399;
    font-size: 12px;
  }

  .transfer-alert {
    margin-bottom: 8px;
  }

  .w-full {
    width: 100%;
  }

  .text-right {
    text-align: right;
  }
}
</style>
