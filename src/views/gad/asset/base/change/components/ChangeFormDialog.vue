<script setup lang="ts" name="AssetChangeFormDialog">
/**
 * 资产变更登记对话框
 *
 * - 选中资产后带出当前归属快照（服务端落库时以数据库当前值为准，前端仅回显）
 * - 四类变更按规则动态展示字段：
 *   ALLOCATE 必填保管人；TRANSFER 部门/地点至少变一个且禁换保管人；
 *   RETURN 清空保管人回闲置；STATUS_CHANGE 仅在闲置/在用之间互转
 */
import { ElMessage } from 'element-plus'
import type { AssetChangeForm } from '@/types/api/gad/asset/base/change'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import type { SiteNode } from '@/types/api/gad/site'
import type { User, TreeSelect } from '@/types'
import { addChange } from '@/api/gad/asset/base/change'
import { listAssetOptions } from '@/api/gad/asset/base/info'
import { querySelectableSites } from '@/api/gad/site'
import { deptTreeSelect, listUser } from '@/api/system/access/user'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_change_type, erp_asset_status } = useDict('erp_asset_change_type', 'erp_asset_status')

const visible = ref(false)
const submitting = ref(false)
const assetLoading = ref(false)
const assetOptions = ref<AssetInfo[]>([])
const siteOptions = ref<SiteNode[]>([])
const deptOptions = ref<TreeSelect[]>([])
const userOptions = ref<User[]>([])

const form = reactive<AssetChangeForm>({
  assetId: undefined,
  changeType: undefined,
  afterDeptId: undefined,
  afterCustodianId: undefined,
  afterSiteId: undefined,
  afterStatus: undefined,
  changeReason: '',
})

const selectedAsset = computed(() => assetOptions.value.find((item: AssetInfo) => item.id === form.assetId))

const STATUS_TIPS: Record<string, string> = {
  ALLOCATE: '领用后资产状态自动置为「在用」，必须指定保管人；部门与地点可选。',
  TRANSFER: '调拨至少需要变更部门或存放地点之一，且不允许更换保管人（换人请走领用）。',
  RETURN: '退库将清空保管人并把资产置为「闲置」，可指定退回后的存放地点。',
  STATUS_CHANGE: '仅在「闲置」「在用」之间互转：转在用需已有保管人，转闲置需先退库清空保管人。',
}

const tipText = computed(() => (form.changeType ? STATUS_TIPS[form.changeType] || '' : ''))

function resetForm() {
  Object.assign(form, {
    assetId: undefined,
    changeType: undefined,
    afterDeptId: undefined,
    afterCustodianId: undefined,
    afterSiteId: undefined,
    afterStatus: undefined,
    changeReason: '',
  })
}

function loadOptions() {
  searchAssets('')
  if (siteOptions.value.length === 0) {
    querySelectableSites({ onlyEnabled: true }).then((res) => {
      siteOptions.value = res.data || []
    })
  }
  if (deptOptions.value.length === 0) {
    deptTreeSelect().then((res) => {
      deptOptions.value = (res.data as unknown as TreeSelect[]) || []
    })
  }
  if (userOptions.value.length === 0) {
    listUser({ pageNum: 1, pageSize: 200, status: '0' }).then((res) => {
      userOptions.value = res.rows || []
    })
  }
}

/** 资产下拉服务端只回 50 条，必须走远程搜索，否则编号靠后的资产无法选中 */
function searchAssets(keyword: string) {
  assetLoading.value = true
  listAssetOptions(keyword?.trim() || undefined)
    .then((res) => {
      assetOptions.value = res.data || []
    })
    .finally(() => {
      assetLoading.value = false
    })
}

function open() {
  visible.value = true
  resetForm()
  loadOptions()
}

function onAssetChange() {
  // 切换资产后清空上一资产的 after 选择，避免误提交
  form.afterDeptId = undefined
  form.afterCustodianId = undefined
  form.afterSiteId = undefined
  form.afterStatus = undefined
}

function validate(): boolean {
  if (!form.assetId) {
    ElMessage.warning('请选择资产')
    return false
  }
  if (!form.changeType) {
    ElMessage.warning('请选择变更类型')
    return false
  }
  if (form.changeType === 'ALLOCATE' && !form.afterCustodianId) {
    ElMessage.warning('领用必须指定保管人')
    return false
  }
  if (form.changeType === 'TRANSFER' && !form.afterDeptId && !form.afterSiteId) {
    ElMessage.warning('调拨至少需要变更部门或存放地点之一')
    return false
  }
  if (form.changeType === 'STATUS_CHANGE' && !form.afterStatus) {
    ElMessage.warning('请选择目标状态')
    return false
  }
  return true
}

function submitForm() {
  if (!validate()) return
  submitting.value = true
  const payload: AssetChangeForm = {
    assetId: form.assetId,
    changeType: form.changeType,
    changeReason: form.changeReason?.trim() || undefined,
  }
  if (form.changeType === 'ALLOCATE' || form.changeType === 'TRANSFER') {
    payload.afterDeptId = form.afterDeptId || undefined
  }
  if (form.changeType === 'ALLOCATE') {
    payload.afterCustodianId = form.afterCustodianId || undefined
  }
  if (form.changeType !== 'STATUS_CHANGE') {
    payload.afterSiteId = form.afterSiteId || undefined
  }
  if (form.changeType === 'STATUS_CHANGE') {
    payload.afterStatus = form.afterStatus
  }
  addChange(payload)
    .then(() => {
      proxy?.$modal.msgSuccess('变更登记成功')
      visible.value = false
      emit('success')
    })
    .finally(() => {
      submitting.value = false
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="资产变更登记" width="640px" append-to-body>
    <el-form :model="form" label-width="100px">
      <el-form-item label="资产" required>
        <el-select
          v-model="form.assetId"
          filterable
          remote
          :remote-method="searchAssets"
          :loading="assetLoading"
          clearable
          placeholder="按编号/名称搜索资产"
          style="width: 100%"
          @change="onAssetChange"
        >
          <el-option
            v-for="item in assetOptions"
            :key="item.id"
            :label="`${item.assetCode} ${item.assetName}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>

      <template v-if="selectedAsset">
        <el-descriptions :column="2" size="small" border class="asset-snapshot">
          <el-descriptions-item label="当前状态">
            <dict-tag :options="erp_asset_status" :value="selectedAsset.assetStatus" />
          </el-descriptions-item>
          <el-descriptions-item label="大类">{{ selectedAsset.assetCategory || '-' }}</el-descriptions-item>
          <el-descriptions-item label="当前部门">{{ selectedAsset.deptName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="当前保管人">{{ selectedAsset.custodianName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="当前地点" :span="2">{{ selectedAsset.siteName || '-' }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="selectedAsset.assetStatus === 'REPAIRING' || selectedAsset.assetStatus === 'SCRAPPED'"
          type="warning"
          :closable="false"
          show-icon
          title="维修中或已报废的资产不允许登记变更，请先完结维修工单。"
          style="margin-bottom: 12px"
        />
      </template>

      <el-form-item label="变更类型" required>
        <el-select v-model="form.changeType" placeholder="请选择变更类型" style="width: 100%">
          <el-option v-for="item in erp_asset_change_type" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>

      <el-alert
        v-if="tipText"
        type="info"
        :closable="false"
        show-icon
        :title="tipText"
        style="margin: 0 0 12px 100px"
      />

      <el-form-item v-if="form.changeType === 'ALLOCATE' || form.changeType === 'TRANSFER'" label="变更后部门">
        <el-tree-select
          v-model="form.afterDeptId"
          :data="deptOptions"
          :props="{ label: 'label', value: 'id', children: 'children' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="留空表示不变"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item v-if="form.changeType === 'ALLOCATE'" label="变更后保管人" required>
        <el-select
          v-model="form.afterCustodianId"
          filterable
          clearable
          placeholder="领用必须指定保管人"
          style="width: 100%"
        >
          <el-option
            v-for="item in userOptions"
            :key="item.userId"
            :label="`${item.cnName || item.userName || '-'}（${item.userName || '-'}）`"
            :value="item.userId"
          />
        </el-select>
      </el-form-item>

      <el-form-item v-if="form.changeType !== 'STATUS_CHANGE'" label="变更后地点">
        <el-tree-select
          v-model="form.afterSiteId"
          :data="siteOptions"
          :props="{ label: 'siteName', value: 'id', children: 'children' }"
          node-key="id"
          check-strictly
          filterable
          clearable
          placeholder="留空表示不变"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item v-if="form.changeType === 'STATUS_CHANGE'" label="目标状态" required>
        <el-radio-group v-model="form.afterStatus">
          <el-radio value="IN_USE">在用</el-radio>
          <el-radio value="IDLE">闲置</el-radio>
        </el-radio-group>
      </el-form-item>

      <el-form-item label="变更原因">
        <el-input v-model="form.changeReason" type="textarea" :rows="2" maxlength="500" placeholder="可选" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitForm">提交</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.asset-snapshot {
  margin: 0 0 12px 100px;
}
</style>
