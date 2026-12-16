import type {
  Id,
  VendorCreateRequest,
  VendorFormModel
} from '@/types/gad/vendor/vendor'

/**
 * 服务商表单纯逻辑（GAD-FE-04.4.7.4）。
 *
 * 组件只做视图与请求编排，能单测的判定都放这里：
 * 必填校验、提交体构造、供应商切换清理、临时供应商 ID 解析。
 */

/** 必填：公司、供应商、名称、分类。分类在 DDL 是 NOT NULL，不能只在界面上标个星号 */
export function isVendorFormReady(form: VendorFormModel): boolean {
  if (!form.companyId) return false
  if (!form.supplierId) return false
  if (form.providerName.trim() === '') return false
  if (form.serviceCategory.trim() === '') return false
  return true
}

function optionalText(value?: string): string | undefined {
  const trimmed = (value ?? '').trim()
  return trimmed === '' ? undefined : trimmed
}

/**
 * 提交体只包含 GAD 自己维护的字段。
 * 供应商主档字段（编码 / 名称 / 税号 / 地址）不在这里出现，后端也不会信任前端传来的这些值。
 */
export function buildVendorPayload(
  form: VendorFormModel,
  options: { attachmentsEnabled: boolean }
): VendorCreateRequest {
  if (!form.companyId || !form.supplierId) {
    throw new Error('缺少所属公司或供应商，无法构造提交体')
  }

  return {
    companyId: form.companyId,
    supplierId: form.supplierId,
    providerName: form.providerName.trim(),
    serviceCategory: form.serviceCategory.trim(),
    serviceScope: optionalText(form.serviceScope),
    serviceArea: optionalText(form.serviceArea),
    contactName: optionalText(form.contactName),
    contactPhone: optionalText(form.contactPhone),
    contactEmail: optionalText(form.contactEmail),
    qualificationNote: optionalText(form.qualificationNote),
    remark: optionalText(form.remark),
    attachmentFileIds: options.attachmentsEnabled ? [...form.attachmentFileIds] : []
  }
}

/**
 * 供应商切换时清空联系人快照。
 *
 * 主表上的 contact_* 三列是「供应商侧联系人」的投影，换供应商还留着旧联系人
 * 就会串档；这里不做合并、不做保留，宁可让用户重填一次。
 */
export function clearSupplierLinkedContact(
  form: Pick<VendorFormModel, 'contactName' | 'contactPhone' | 'contactEmail'>
): void {
  form.contactName = undefined
  form.contactPhone = undefined
  form.contactEmail = undefined
}

/**
 * 供应商选择器未接入时的临时输入解析。
 *
 * 只接受纯数字（Snowflake ID），其它一律视为无效，返回 undefined，
 * 让调用方明确提示「供应商 ID 不合法」，而不是把脏值塞进请求体。
 */
export function parseSupplierIdInput(raw: string): Id | undefined {
  const trimmed = raw.trim()
  if (!/^\d{1,20}$/.test(trimmed)) return undefined
  return trimmed
}

/**
 * 编辑态版本号：DDL 没有乐观锁列时为 undefined。
 * 这里不做「缺版本就用 0 兜底」这种假并发保护。
 */
export function resolveVendorVersion(version?: number): number | undefined {
  if (typeof version !== 'number' || !Number.isFinite(version) || version < 0) return undefined
  return version
}
