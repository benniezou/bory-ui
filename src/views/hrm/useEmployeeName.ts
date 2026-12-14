/**
 * HRM 员工姓名解析（页面级缓存）
 *
 * 用工/任职/异动等接口只返回 employeeId，无关联姓名；这里用 getEmployee 按需补取，
 * 模块级缓存避免翻页/切页重复请求。解析失败（不存在/无权限）时回落展示原始 ID。
 */
import { reactive } from 'vue'
import { getEmployee } from '@/api/hrm/employee'
import type { HrmEmployeeVo } from '@/types/api/hrm'

const employeeCache = reactive<Record<string, HrmEmployeeVo>>({})
const inflight = new Set<string>()

export function useEmployeeName() {
  /** 批量补取（不阻塞渲染，取到后由响应式缓存触发刷新） */
  function ensureEmployeeNames(ids: Array<string | null | undefined>) {
    for (const id of ids) {
      if (!id || employeeCache[id] || inflight.has(id)) continue
      inflight.add(id)
      getEmployee(id)
        .then((res) => {
          if (res.data) {
            employeeCache[id] = res.data
          }
        })
        .catch(() => {
          /* 员工不存在或无权限时回落展示 ID */
        })
        .finally(() => {
          inflight.delete(id)
        })
    }
  }

  function employeeNameOf(id?: string | null): string {
    if (!id) return '-'
    return employeeCache[id]?.employeeName || id
  }

  function employeeLabelOf(id?: string | null): string {
    if (!id) return '-'
    const emp = employeeCache[id]
    return emp ? `${emp.employeeName}（${emp.employeeNo}）` : id
  }

  return { ensureEmployeeNames, employeeNameOf, employeeLabelOf }
}
