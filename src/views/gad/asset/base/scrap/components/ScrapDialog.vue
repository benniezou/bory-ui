<script setup lang="ts" name="AssetScrapDialog">
/**
 * 资产报废对话框
 *
 * - 已报废资产与存在未完结维修单的资产由服务端拒绝
 * - 报废后资产进入 SCRAPPED 终态，净值按办理时快照留档
 */
import { ElMessage } from 'element-plus'
import type { AssetInfo } from '@/types/api/gad/asset/base/info'
import { addScrap } from '@/api/gad/asset/base/scrap'
import { listAssetOptions } from '@/api/gad/asset/base/info'

const emit = defineEmits<{ success: [] }>()

const { proxy } = getCurrentInstance()
const { erp_asset_status } = useDict('erp_asset_status')

const visible = ref(false)
const submitting = ref(false)
const assetLoading = ref(false)
const assetOptions = ref<AssetInfo[]>([])
const formRef = ref()

const form = reactive({
  assetId: undefined as string | undefined,
  scrapDate: today(),
  scrapReason: '',
  salvageIncome: 0 as number | undefined,
})

const rules = {
  assetId: [{ required: true, message: '请选择资产', trigger: 'change' }],
  scrapReason: [{ required: true, message: '报废原因不能为空', trigger: 'blur' }],
}

const selectedAsset = computed(() => assetOptions.value.find((item: AssetInfo) => item.id === form.assetId))

function today(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function money(value?: number): string {
  return Number(value ?? 0).toFixed(2)
}

function open(assetId?: string) {
  visible.value = true
  Object.assign(form, { assetId, scrapDate: today(), scrapReason: '', salvageIncome: 0 })
  nextTick(() => formRef.value?.clearValidate())
  searchAssets('')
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

function submitForm() {
  formRef.value
    .validate()
    .catch(() => false)
    .then((valid: boolean) => {
      if (!valid) return
      if (!selectedAsset.value) {
        ElMessage.warning('请选择资产')
        return
      }
      submitting.value = true
      addScrap({
        assetId: form.assetId,
        scrapDate: form.scrapDate || undefined,
        scrapReason: form.scrapReason.trim(),
        salvageIncome: form.salvageIncome ?? 0,
      })
        .then(() => {
          proxy?.$modal.msgSuccess('报废成功，资产已进入报废终态')
          visible.value = false
          emit('success')
        })
        .finally(() => {
          submitting.value = false
        })
    })
}

defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" title="资产报废" width="600px" append-to-body>
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="报废为不可逆操作：资产进入 SCRAPPED 终态，此后不允许变更、点检、报修与计提折旧。"
      style="margin-bottom: 12px"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="资产" prop="assetId">
        <el-select
          v-model="form.assetId"
          filterable
          remote
          :remote-method="searchAssets"
          :loading="assetLoading"
          clearable
          placeholder="按编号/名称搜索资产"
          style="width: 100%"
        >
          <el-option
            v-for="item in assetOptions"
            :key="item.id"
            :label="`${item.assetCode} ${item.assetName}`"
            :value="item.id!"
          />
        </el-select>
      </el-form-item>

      <el-descriptions v-if="selectedAsset" :column="2" size="small" border class="snapshot">
        <el-descriptions-item label="当前状态">
          <dict-tag :options="erp_asset_status" :value="selectedAsset.assetStatus" />
        </el-descriptions-item>
        <el-descriptions-item label="原值">{{ money(selectedAsset.originalValue) }}</el-descriptions-item>
        <el-descriptions-item label="累计折旧">{{ money(selectedAsset.accumulatedDepreciation) }}</el-descriptions-item>
        <el-descriptions-item label="当前净值">{{ money(selectedAsset.netValue) }}</el-descriptions-item>
      </el-descriptions>

      <el-form-item label="报废日期">
        <el-date-picker v-model="form.scrapDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
      </el-form-item>
      <el-form-item label="报废原因" prop="scrapReason">
        <el-input v-model="form.scrapReason" type="textarea" :rows="3" maxlength="500" placeholder="请说明报废原因" />
      </el-form-item>
      <el-form-item label="残值收入">
        <el-input-number v-model="form.salvageIncome" :min="0" :precision="2" :controls="false" style="width: 100%" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="danger" :loading="submitting" @click="submitForm">确认报废</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.snapshot {
  margin: 0 0 12px 90px;
}
</style>
