import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import { DORM_RESOURCES } from '@/types/gad/dorm/resources'

type Id = string | number
type Row = Record<string, unknown>

const RESOURCE_LABEL_FIELDS: Record<string, string[]> = {
  type: ['typeCode', 'typeName'],
  building: ['buildingCode', 'buildingName'],
  floor: ['floorCode', 'floorName'],
  room: ['roomCode', 'roomName'],
  bed: ['bedCode', 'bedName'],
  facility: ['facilityCode', 'facilityName'],
  application: ['applicationNo', 'applicantName'],
  allocation: ['allocationNo', 'employeeName'],
  handover: ['handoverNo', 'employeeName'],
  transfer: ['transferNo', 'employeeName'],
  checkout: ['checkoutNo', 'employeeName'],
  'inspection-plan': ['planNo', 'planName'],
  'inspection-item': ['itemCode', 'itemName'],
  inspection: ['inspectionNo', 'planName'],
  'inspection-result': ['itemNameSnapshot', 'itemName'],
  rectification: ['rectificationNo', 'findingDescription'],
  'fee-rule': ['ruleCode', 'ruleName'],
  bill: ['billNo', 'employeeName'],
  'expense-sync': ['syncKey', 'billNo'],
  maintenance: ['maintenanceNo', 'maintenanceType'],
  visitor: ['visitorRecordNo', 'visitorName'],
  'common-area-usage': ['usageNo', 'areaName'],
  exception: ['exceptionNo', 'exceptionType'],
  'statistics-snapshot': ['snapshotDate', 'buildingName']
}

export function labelOfResource(resourceKey: string, row: Row | null | undefined): string {
  if (!row) return ''
  const fields = RESOURCE_LABEL_FIELDS[resourceKey] ?? ['name', 'code', 'title']
  const parts: string[] = []
  fields.forEach((field) => {
    const value = row[field]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      parts.push(String(value))
    }
  })
  if (parts.length > 0) return parts.join(' - ')
  const fallback = row.label ?? row.name ?? row.code
  return fallback === undefined || fallback === null ? '' : String(fallback)
}

function str(value: unknown): string {
  return value === undefined || value === null ? '' : String(value)
}

export class DormRefResolver {
  private companyId = ''
  private employeeMap = new Map<string, string>()
  private employeeRaw = new Map<string, Row>()
  private orgMap = new Map<string, string>()
  private siteMap = new Map<string, string>()
  private resourceMaps = new Map<string, Map<string, string>>()
  private pending = new Map<string, Promise<void>>()
  private generation = 0

  reset(companyId: Id): void {
    this.companyId = str(companyId)
    this.generation += 1
    this.employeeMap.clear()
    this.employeeRaw.clear()
    this.orgMap.clear()
    this.siteMap.clear()
    this.resourceMaps.clear()
    this.pending.clear()
  }

  private async ensure(key: string, loader: () => Promise<void>): Promise<void> {
    if (this.pending.has(key)) return this.pending.get(key)
    const promise = loader()
      .catch(() => undefined)
      .then(() => undefined)
      .finally(() => this.pending.delete(key))
    this.pending.set(key, promise)
    return promise
  }

  async loadBase(): Promise<void> {
    if (this.companyId === '') return
    await Promise.all([
      this.ensure('employee', () => this.loadEmployees()),
      this.ensure('org', () => this.loadOrg()),
      this.ensure('site', () => this.loadSites())
    ])
  }

  private async loadEmployees(): Promise<void> {
    const gen = this.generation
    const pageSize = 500
    let pageNum = 1
    let total = Number.POSITIVE_INFINITY
    while (true) {
      const response = await request({
        url: '/hrm/employee/list',
        method: 'get',
        params: { pageNum, pageSize }
      })
      const page = unwrapResponse<unknown>(response)
      const rows = normalizeRows<Row>(page)
      const before = this.employeeMap.size
      rows.forEach((row) => {
        const id = str(row.id)
        if (id === '') return
        const no = str(row.employeeNo)
        const name = str(row.employeeName) || id
        this.employeeMap.set(id, no ? `${no} - ${name}` : name)
        this.employeeRaw.set(id, row)
      })
      if (page && typeof page === 'object') {
        const record = page as Record<string, unknown>
        const count = Number(record.total)
        if (Number.isFinite(count)) total = count
      }
      if (rows.length < pageSize || pageNum * pageSize >= total) break
      if (this.employeeMap.size === before) {
        console.warn(`[dorm-refs] 员工分页第 ${pageNum} 页未新增条目，停止继续翻页`)
        break
      }
      pageNum += 1
    }
    if (gen !== this.generation) {
      return
    }
  }

  private async loadOrg(): Promise<void> {
    const response = await request({
      url: '/hrm/organization/tree',
      method: 'get'
    })
    const walk = (rows: Row[]): void => {
      rows.forEach((row) => {
        const id = str(row.id)
        if (id !== '') {
          const code = str(row.orgCode)
          const name = str(row.orgName) || id
          this.orgMap.set(id, code ? `${code} - ${name}` : name)
        }
        if (Array.isArray(row.children)) walk(row.children as Row[])
      })
    }
    walk(normalizeRows<Row>(unwrapResponse<unknown>(response)))
  }

  private async loadSites(): Promise<void> {
    const response = await request({
      url: '/site/selectable',
      method: 'get',
      params: { onlyEnabled: false }
    })
    const walk = (rows: Row[]): void => {
      rows.forEach((row) => {
        const id = str(row.id)
        if (id !== '') {
          const code = str(row.siteCode)
          const name = str(row.siteName) || id
          this.siteMap.set(id, code ? `${code} - ${name}` : name)
        }
        if (Array.isArray(row.children)) walk(row.children as Row[])
      })
    }
    walk(normalizeRows<Row>(unwrapResponse<unknown>(response)))
  }

  private async loadResource(resourceKey: string): Promise<void> {
    const config = DORM_RESOURCES[resourceKey]
    if (!config || this.companyId === '') return
    const gen = this.generation
    const map = new Map<string, string>()
    const pageSize = 500
    let pageNum = 1
    let total = Number.POSITIVE_INFINITY
    while (true) {
      const response = await request({
        url: `${config.baseUrl}/list`,
        method: 'get',
        params: { companyId: this.companyId, pageNum, pageSize }
      })
      const page = unwrapResponse<unknown>(response)
      const rows = normalizeRows<Row>(page)
      const before = map.size
      rows.forEach((row) => {
        const id = str(row.id)
        if (id === '') return
        map.set(id, labelOfResource(resourceKey, row) || id)
      })
      if (page && typeof page === 'object') {
        const record = page as Record<string, unknown>
        const count = Number(record.total)
        if (Number.isFinite(count)) total = count
      }
      if (rows.length < pageSize || pageNum * pageSize >= total) break
      if (map.size === before) {
        console.warn(`[dorm-refs] ${resourceKey} 分页第 ${pageNum} 页未新增条目，停止继续翻页`)
        break
      }
      pageNum += 1
    }
    if (gen === this.generation) this.resourceMaps.set(resourceKey, map)
  }

  async loadResourceMap(resourceKey: string): Promise<Map<string, string>> {
    if (this.companyId === '') return new Map()
    const config = DORM_RESOURCES[resourceKey]
    if (!config) return new Map()
    if (!this.resourceMaps.has(resourceKey)) {
      await this.ensure(`resource:${resourceKey}`, () => this.loadResource(resourceKey))
    }
    return this.resourceMaps.get(resourceKey) ?? new Map()
  }

  async resolve(resourceKey: string | undefined, value: unknown): Promise<string> {
    const id = str(value).trim()
    if (resourceKey === undefined || id === '') return ''
    if (resourceKey === 'employee') {
      if (!this.pending.has('employee') && !this.employeeMap.has(id)) {
        await this.ensure('employee', () => this.loadEmployees())
      }
      if (!this.pending.has('employee')) await this.loadBase()
      const hit = this.employeeMap.get(id)
      if (hit) return hit
      try {
        const response = await request({
          url: `/hrm/employee/${encodeURIComponent(id)}`,
          method: 'get'
        })
        const detail = unwrapResponse<Row | null>(response)
        if (detail && str(detail.id) === id) {
          const no = str(detail.employeeNo)
          const name = str(detail.employeeName) || id
          const label = no ? `${no} - ${name}` : name
          this.employeeMap.set(id, label)
          this.employeeRaw.set(id, detail)
          return label
        }
      } catch {
        return ''
      }
      return ''
    }
    if (resourceKey === 'department') {
      if (this.orgMap.size === 0) await this.ensure('org', () => this.loadOrg())
      return this.orgMap.get(id) ?? ''
    }
    if (resourceKey === 'location') {
      if (this.siteMap.size === 0) await this.ensure('site', () => this.loadSites())
      return this.siteMap.get(id) ?? ''
    }
    const map = await this.loadResourceMap(resourceKey)
    const hit = map.get(id)
    if (hit) return hit
    const config = DORM_RESOURCES[resourceKey]
    if (!config || this.companyId === '') return ''
    try {
      const response = await request({
        url: `${config.baseUrl}/${encodeURIComponent(id)}`,
        method: 'get',
        params: { companyId: this.companyId }
      })
      const detail = unwrapResponse<Row | null>(response)
      if (detail && str(detail.id) === id) {
        const label = labelOfResource(resourceKey, detail)
        if (label !== '') {
          map.set(id, label)
          return label
        }
      }
    } catch {
      return ''
    }
    return ''
  }

  getEmployeeRow(id: Id): Row | undefined {
    return this.employeeRaw.get(str(id))
  }
}

export function createDormRefResolver(): DormRefResolver {
  return new DormRefResolver()
}
