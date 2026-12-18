import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'

export type GadRefKind =
  | 'employee'
  | 'department'
  | 'location'
  | 'user'
  | 'driver'
  | 'visitor'
  | 'person'
  | 'role'

type Row = Record<string, unknown>

function str(value: unknown): string {
  return value === undefined || value === null ? '' : String(value)
}

interface MapState {
  map: Map<string, string>
  loaded: boolean
  loading?: Promise<void>
}

const states = new Map<string, MapState>()

function stateOf(key: string): MapState {
  let state = states.get(key)
  if (!state) {
    state = { map: new Map<string, string>(), loaded: false }
    states.set(key, state)
  }
  return state
}

async function ensureMap(
  key: string,
  loader: (map: Map<string, string>) => Promise<void>
): Promise<Map<string, string> | null> {
  const state = stateOf(key)
  if (state.loaded) return state.map
  if (!state.loading) {
    const promise = (async () => {
      const map = new Map<string, string>()
      await loader(map)
      state.map = map
      state.loaded = true
    })()
    state.loading = promise
    promise
      .catch(() => undefined)
      .finally(() => {
        if (state.loading === promise) state.loading = undefined
      })
  }
  try {
    await state.loading
    return state.map
  } catch {
    return null
  }
}

async function fetchPaged(
  url: string,
  params: Record<string, unknown>,
  collect: (row: Row, map: Map<string, string>) => void,
  map: Map<string, string>
): Promise<void> {
  const pageSize = 500
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY
  while (true) {
    const response = await request({
      url,
      method: 'get',
      params: { ...params, pageNum, pageSize }
    })
    const page = normalizePage<Row>(unwrapResponse<unknown>(response))
    const before = map.size
    page.rows.forEach((row) => collect(row, map))
    if (page.total > 0 && Number.isFinite(page.total)) total = page.total
    if (page.rows.length < pageSize || pageNum * pageSize >= total) break
    if (map.size === before) {
      console.warn(`[ref-label] 分页拉取 ${url} 第 ${pageNum} 页未新增条目，停止继续翻页`)
      break
    }
    pageNum += 1
  }
}

function walkTree(
  rows: Row[],
  collect: (row: Row) => void
): void {
  rows.forEach((row) => {
    collect(row)
    if (Array.isArray(row.children)) walkTree(row.children as Row[], collect)
  })
}

function employeeLabel(row: Row): string {
  const id = str(row.id)
  const name = str(row.employeeName) || id
  const no = str(row.employeeNo)
  return no ? `${no} - ${name}` : name
}

function departmentLabel(row: Row): string {
  const id = str(row.id)
  const name = str(row.orgName) || id
  const code = str(row.orgCode)
  return code ? `${code} - ${name}` : name
}

function locationLabel(row: Row): string {
  const id = str(row.id)
  const name = str(row.siteName) || id
  const code = str(row.siteCode)
  return code ? `${code} - ${name}` : name
}

function userLabel(row: Row): string {
  const id = str(row.userId ?? row.id)
  return str(row.cnName) || str(row.nickName) || str(row.userName) || id
}

function driverLabel(row: Row): string {
  const id = str(row.id)
  const name = str(row.employeeName) || id
  const no = str(row.employeeNo)
  return no ? `${no} - ${name}` : name
}

function visitorLabel(row: Row): string {
  const id = str(row.id)
  const name = str(row.visitorName) || id
  const code = str(row.visitorCode)
  return code ? `${code} - ${name}` : name
}

function roleLabel(row: Row): string {
  const id = str(row.roleId ?? row.id)
  return str(row.roleName) || str(row.roleKey) || id
}

function put(map: Map<string, string>, id: unknown, label: string): void {
  const key = str(id)
  if (key !== '' && label !== '') map.set(key, label)
}

async function loadBaseMap(kind: 'employee' | 'department' | 'location' | 'user' | 'role'): Promise<Map<string, string> | null> {
  return ensureMap(kind, async (map) => {
    if (kind === 'employee') {
      await fetchPaged('/hrm/employee/list', {}, (row, target) => {
        put(target, row.id, employeeLabel(row))
      }, map)
      return
    }
    if (kind === 'department') {
      const response = await request({
        url: '/hrm/organization/tree',
        method: 'get'
      })
      walkTree(normalizeRows<Row>(unwrapResponse<unknown>(response)), (row) => {
        put(map, row.id, departmentLabel(row))
      })
      return
    }
    if (kind === 'location') {
      const response = await request({
        url: '/site/selectable',
        method: 'get',
        params: { onlyEnabled: false }
      })
      walkTree(normalizeRows<Row>(unwrapResponse<unknown>(response)), (row) => {
        put(map, row.id, locationLabel(row))
      })
      return
    }
    if (kind === 'role') {
      await fetchPaged('/system/role/list', {}, (row, target) => {
        put(target, row.roleId ?? row.id, roleLabel(row))
      }, map)
      return
    }
    await fetchPaged('/system/user/list', {}, (row, target) => {
      put(target, row.userId ?? row.id, userLabel(row))
    }, map)
  })
}

async function loadCompanyMap(
  kind: 'driver' | 'visitor',
  companyId: string
): Promise<Map<string, string> | null> {
  return ensureMap(`${kind}:${companyId}`, async (map) => {
    if (kind === 'driver') {
      await fetchPaged('/gad/vehicle/driver/list', { companyId }, (row, target) => {
        put(target, row.id, driverLabel(row))
      }, map)
      return
    }
    await fetchPaged('/gad/visitor/profile/list', { companyId }, (row, target) => {
      put(target, row.id, visitorLabel(row))
    }, map)
  })
}

export async function resolveGadRefLabel(
  kind: GadRefKind,
  value: unknown,
  companyId?: unknown
): Promise<string | null> {
  const id = str(value).trim()
  if (id === '') return null
  try {
    if (kind === 'person') {
      const employeeMap = await loadBaseMap('employee')
      const employeeHit = employeeMap?.get(id)
      if (employeeHit) return employeeHit
      const userMap = await loadBaseMap('user')
      const userHit = userMap?.get(id)
      if (userHit) return userHit
      const company = str(companyId)
      if (company !== '') {
        const driverMap = await loadCompanyMap('driver', company)
        const driverHit = driverMap?.get(id)
        if (driverHit) return driverHit
        const visitorMap = await loadCompanyMap('visitor', company)
        const visitorHit = visitorMap?.get(id)
        if (visitorHit) return visitorHit
      }
      return null
    }
    const map =
      kind === 'driver' || kind === 'visitor'
        ? (str(companyId) === '' ? null : await loadCompanyMap(kind, str(companyId)))
        : await loadBaseMap(kind)
    if (!map) return null
    const hit = map.get(id)
    if (!hit) return null
    return hit
  } catch {
    return null
  }
}
