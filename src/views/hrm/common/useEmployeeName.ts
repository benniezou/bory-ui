/**
 * HRM 员工姓名解析（模块级批量缓存）
 *
 * 用工/任职/异动等接口只返回 employeeId，无关联姓名；这里用 getEmployee 按需补取。
 * - 缓存去重：Map<id, name>，同一 employeeId 整个会话只请求一次（含 in-flight 去重）
 * - 批量获取：一屏内缺失的 id 先去重，再作为一个批次并发 Promise.allSettled 拉取
 *   （employee list api 无 ids 批量参数，后端仅支持 employeeName/employeeNo 过滤）
 * - 失败负缓存：403（缺 hrm:employee:query 权限）/员工不存在等失败结果降级展示 ID，
 *   并记入 unavailable，不再重复请求失败 id
 */
import { ref } from 'vue'
import { getEmployee } from '@/api/hrm/person/employee'

/** 员工姓名缓存（reactive Map，取到后自动触发列表刷新） */
const nameCache = ref(new Map<string, string>())
/** 请求中的 id，避免同一 id 并发重复请求 */
const inflight = new Set<string>()
/** 失败负缓存（403/不存在/网络失败）：降级展示 ID 且不再重复请求 */
const unavailable = new Set<string>()

export function useEmployeeName() {
  /** 批量补取（不阻塞渲染，取到后由响应式缓存触发刷新） */
  function ensureEmployeeNames(ids: Array<string | null | undefined>) {
    const missing = Array.from(new Set(ids.filter((id): id is string => !!id))).filter(
      (id) => !nameCache.value.has(id) && !inflight.has(id) && !unavailable.has(id)
    )
    if (missing.length === 0) return
    missing.forEach((id) => inflight.add(id))
    // 去重后的缺失 id 一次批次并发拉取；成功写缓存，失败降级为 ID 并记入负缓存
    Promise.allSettled(
      missing.map((id) =>
        getEmployee(id).then((res) => {
          if (res.data?.employeeName) {
            nameCache.value.set(id, res.data.employeeName)
          } else {
            unavailable.add(id)
          }
        })
      )
    ).then((results) => {
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          unavailable.add(missing[index])
        }
        inflight.delete(missing[index])
      })
    })
  }

  function employeeNameOf(id?: string | null): string {
    if (!id) return '-'
    return nameCache.value.get(id) || id
  }

  function employeeLabelOf(id?: string | null): string {
    if (!id) return '-'
    return nameCache.value.get(id) || id
  }

  return { ensureEmployeeNames, employeeNameOf, employeeLabelOf }
}
