import type {
  OfficeSiteBlocker,
  OfficeSiteDetail,
  OfficeSiteHistoryItem,
  OfficeSiteItem,
  OfficeSiteActionResult,
  OfficeSitePageResult,
  OfficeSitePurposeOption,
  OfficeSiteSaveRequest
} from '@/types/gad/site/office-site'
import type {
  OfficeLocationAction,
  OfficeLocationActionResult,
  OfficeLocationBlocker,
  OfficeLocationDetail,
  OfficeLocationHistoryItem,
  OfficeLocationHistoryPage,
  OfficeLocationListItem,
  OfficeLocationOption,
  OfficeLocationPage,
  OfficeLocationQuery,
  OfficeLocationSaveRequest,
  OfficeLocationStatus
} from '@/types/gad/site/office-location'
import type { BusinessBlocker } from '@/types/gad/common/api'

/**
 * 04.4.6 视图模型 ↔ 实际后端 `com.bory.gad.officesite` 的纯映射。
 *
 * 单独抽出来是为了：
 * - 页面不直接依赖后端 `officeLocationCode/contactEmployeeId/addressDetail` 这些列名；
 * - 映射规则可单测，不需要挂载 Vue 组件或起后端；
 * - 真实接口路径变化时只改 API 适配层，不改页面。
 */

const STATUSES: OfficeLocationStatus[] = ['DRAFT', 'ACTIVE', 'SUSPENDED', 'CLOSED']

const STATUS_LABELS: Record<OfficeLocationStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '启用',
  SUSPENDED: '暂停',
  CLOSED: '关闭'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toStatus(value: string | null | undefined): OfficeLocationStatus {
  return STATUSES.includes(value as OfficeLocationStatus)
    ? (value as OfficeLocationStatus)
    : 'DRAFT'
}

export function officeLocationStatusLabel(status: OfficeLocationStatus): string {
  return STATUS_LABELS[status]
}

/**
 * 后端当前返回 `string[]`；文档建议 `{ code, enabled }[]`。
 * 两种都接受，统一成对象，页面按 `enabled` 判断，不按状态推断。
 */
export function mapOfficeLocationActions(value: unknown): OfficeLocationAction[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): OfficeLocationAction[] => {
    if (typeof item === 'string') {
      return item.trim() === '' ? [] : [{ code: item, enabled: true }]
    }
    if (!isRecord(item)) return []
    if (typeof item.code !== 'string' || item.code.trim() === '') return []

    return [
      {
        code: item.code,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
        disabledReason:
          typeof item.disabledReason === 'string' && item.disabledReason.trim() !== ''
            ? item.disabledReason
            : undefined
      }
    ]
  })
}

export function hasOfficeLocationAction(
  actions: OfficeLocationAction[],
  action: string
): boolean {
  return actions.some((item) => item.code === action && item.enabled)
}

export function mapOfficeLocationListItem(row: OfficeSiteItem): OfficeLocationListItem {
  return {
    id: String(row.id),
    officeLocationNo: row.officeLocationCode,
    companyId: String(row.companyId),
    companyName: row.companyName ?? undefined,
    locationId: String(row.locationId),
    locationName: row.locationName ?? undefined,
    purposeCode: row.purposeCode,
    purposeName: row.purposeName ?? undefined,
    officeLocationName: row.officeLocationName,
    responsibleEmployeeId: row.contactEmployeeId
      ? String(row.contactEmployeeId)
      : undefined,
    status: toStatus(row.status),
    availableActions: mapOfficeLocationActions(row.availableActions),
    createdAt: row.createdAt ?? undefined,
    updatedAt: row.updatedAt ?? undefined,
    siteType: row.siteType ?? undefined,
    contactPhone: row.contactPhone ?? undefined,
    effectiveDate: row.effectiveDate ?? undefined,
    description: row.description ?? undefined,
    remark: row.remark ?? undefined
  }
}

export function mapOfficeLocationDetail(row: OfficeSiteDetail): OfficeLocationDetail {
  return {
    ...mapOfficeLocationListItem(row),
    version: typeof row.version === 'number' ? row.version : undefined,
    addressDescription: row.addressDetail ?? undefined,
    attachments: [],
    attachmentServiceAvailable: false,
    createdByName: row.createdByName ?? undefined,
    updatedByName: row.updatedByName ?? undefined,
    suspendedAt: row.suspendedAt ?? undefined,
    suspendedReason: row.suspendedReason ?? undefined,
    closedAt: row.closedAt ?? undefined,
    closedReason: row.closedReason ?? undefined,
    statusReason: row.statusReason ?? undefined
  }
}

export function mapOfficeLocationPage(
  page: OfficeSitePageResult<OfficeSiteItem>
): OfficeLocationPage {
  return {
    rows: page.rows.map(mapOfficeLocationListItem),
    total: page.total
  }
}

export function mapOfficeLocationBlocker(
  blocker: OfficeSiteBlocker
): OfficeLocationBlocker {
  return {
    code: blocker.code,
    message: blocker.description,
    relatedBusinessType: blocker.businessType,
    relatedBusinessId: blocker.businessId,
    relatedBusinessNo: blocker.businessNo,
    count: blocker.count
  }
}

export function mapOfficeLocationActionResult(
  result: OfficeSiteActionResult
): OfficeLocationActionResult {
  return {
    success: result.success,
    message: result.message,
    blockers: (result.blockers ?? []).map(mapOfficeLocationBlocker),
    currentStatus:
      result.currentStatus === undefined ? undefined : toStatus(result.currentStatus)
  }
}

/**
 * 异常归一化层 → 页面阻止事项。
 *
 * 保留 `businessType/businessNo/businessId`，不能再用 `relatedNames[0]` 猜业务类型。
 */
export function mapOfficeLocationErrorBlockers(
  blockers: BusinessBlocker[]
): OfficeLocationBlocker[] {
  return blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.message,
    relatedBusinessType: blocker.businessType,
    relatedBusinessId: blocker.businessId,
    relatedBusinessNo: blocker.businessNo,
    count: blocker.count
  }))
}

export function mapOfficeLocationHistoryItem(
  row: OfficeSiteHistoryItem
): OfficeLocationHistoryItem {
  const before =
    row.beforeStatus === undefined || row.beforeStatus === null
      ? undefined
      : toStatus(row.beforeStatus)
  const after =
    row.afterStatus === undefined || row.afterStatus === null
      ? undefined
      : toStatus(row.afterStatus)

  return {
    id: String(row.id),
    actionType: row.historyType,
    actionLabel: row.operationName || row.historyType,
    operatorId: String(row.operatorId),
    operatorName: row.operatorName ?? undefined,
    operatedAt: row.operatedAt,
    reason: row.reason ?? undefined,
    beforeStatus: before,
    afterStatus: after,
    remark: row.changeSummary ?? undefined
  }
}

export function mapOfficeLocationHistoryPage(
  page: OfficeSitePageResult<OfficeSiteHistoryItem>
): OfficeLocationHistoryPage {
  return {
    rows: page.rows.map(mapOfficeLocationHistoryItem),
    total: page.total
  }
}

export function mapOfficeLocationPurposeOption(
  option: OfficeSitePurposeOption
): OfficeLocationOption {
  const value = option.code ?? option.id
  return {
    value: String(value),
    label: option.label,
    code: option.code,
    disabled: option.disabled
  }
}

export function mapOfficeLocationQueryToBackend(query: OfficeLocationQuery): {
  companyId: string
  pageNum: number
  pageSize: number
  keyword?: string
  purposeCode?: string
  status?: string
  locationId?: string
} {
  const keyword =
    query.keyword?.trim() ||
    query.officeLocationNo?.trim() ||
    query.officeLocationName?.trim() ||
    undefined

  return {
    companyId: String(query.companyId ?? ''),
    pageNum: query.pageNum,
    pageSize: query.pageSize,
    keyword,
    purposeCode: query.purposeCode || undefined,
    status: query.status || undefined,
    locationId: query.locationId || undefined
  }
}

export class OfficeLocationAttachmentUnsupportedError extends Error {
  constructor(message = '后端尚未提供办公场所附件关系接口，不能保存附件 ID') {
    super(message)
    this.name = 'OfficeLocationAttachmentUnsupportedError'
  }
}

/**
 * 视图请求 → 实际后端请求。
 *
 * 关键取舍：`attachmentFileIds` 非空时直接失败。
 * 后端 `OfficeSiteCreateRequest/UpdateRequest` 没有附件字段，DDL 也没有办公场所附件列；
 * 如果静默去掉字段，用户会以为附件保存了，实际没有。
 */
export function toBackendSaveRequest(
  request: OfficeLocationSaveRequest
): OfficeSiteSaveRequest {
  if (request.attachmentFileIds !== undefined && request.attachmentFileIds.length > 0) {
    throw new OfficeLocationAttachmentUnsupportedError()
  }

  const base: OfficeSiteSaveRequest = {
    companyId: request.companyId,
    locationId: request.locationId,
    officeLocationName: request.officeLocationName,
    purposeCode: request.purposeCode,
    contactEmployeeId: request.responsibleEmployeeId ?? null,
    contactPhone: request.contactPhone ?? null,
    description: request.description ?? null,
    siteType: request.siteType ?? null,
    addressDetail: request.addressDescription ?? null,
    effectiveDate: request.effectiveDate ?? null,
    remark: request.remark ?? null
  }

  return base
}
