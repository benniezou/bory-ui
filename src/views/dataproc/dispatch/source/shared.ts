/**
 * 数据管理(数据源) - 共享常量与工具函数
 *
 * 提供数据源管理页面共用的下拉选项、标签映射与工具函数。
 * 使用方式：
 *   import { sourceCategoryOptions, dbTypeOptions, formatConnection } from './shared'
 */
import type { DispatchSource } from '@/types/api/dataproc/dispatch/source'

// ==================== 数据源分类选项 ====================

/** 数据源分类下拉选项（ERP/MES/OA/WMS/API/DB/其他） */
export const sourceCategoryOptions = [
  { value: 'ERP', label: 'ERP' },
  { value: 'MES', label: 'MES' },
  { value: 'OA', label: 'OA' },
  { value: 'WMS', label: 'WMS' },
  { value: 'API', label: 'API' },
  { value: 'DB', label: 'DB' },
  { value: 'OTHER', label: '其他' },
]

// ==================== 数据库类型选项 ====================

/** 数据库类型下拉选项（MySQL/SQLServer/Oracle/PostgreSQL/达梦/API） */
export const dbTypeOptions = [
  { value: 'MYSQL', label: 'MySQL' },
  { value: 'SQLSERVER', label: 'SQL Server' },
  { value: 'ORACLE', label: 'Oracle' },
  { value: 'POSTGRESQL', label: 'PostgreSQL' },
  { value: 'DAMENG', label: '达梦' },
  { value: 'API', label: 'API' },
]

/** 数据库类型默认端口映射（新建数据源时自动填充端口） */
export const dbTypeDefaultPort: Record<string, number> = {
  MYSQL: 3306,
  SQLSERVER: 1433,
  ORACLE: 1521,
  POSTGRESQL: 5432,
  DAMENG: 5236,
}

// ==================== 状态选项 ====================

/** 数据源启用状态下拉选项 */
export const statusOptions = [
  { value: '1', label: '启用' },
  { value: '0', label: '停用' },
]

/** 状态 Tag 颜色映射：1=成功(绿)，0=危险(红) */
export const statusTagType = (status: string): string => status === '1' ? 'success' : 'danger'

/** 状态文本映射 */
export const statusLabel = (status: string): string => status === '1' ? '启用' : '停用'

// ==================== 工具函数 ====================

/**
 * 格式化数据源连接信息（用于列表展示）
 * 优先显示 JDBC 连接串；为空则拼接 host:port
 */
export function formatConnection(row: DispatchSource): string {
  if (row.jdbcUrl) return row.jdbcUrl
  const parts: string[] = []
  if (row.host) parts.push(row.host)
  if (row.port) parts.push(String(row.port))
  return parts.join(':') || '-'
}

/**
 * 根据数据库类型生成默认 JDBC 连接串模板
 */
export function buildDefaultJdbcUrl(dbType: string, host: string, port: number): string {
  switch (dbType) {
    case 'MYSQL':
      return `jdbc:mysql://${host}:${port}?useUnicode=true&characterEncoding=utf8&useSSL=false&serverTimezone=Asia/Shanghai`
    case 'SQLSERVER':
      return `jdbc:sqlserver://${host}:${port};encrypt=false`
    case 'ORACLE':
      return `jdbc:oracle:thin:@${host}:${port}`
    case 'POSTGRESQL':
      return `jdbc:postgresql://${host}:${port}`
    case 'DAMENG':
      return `jdbc:dm://${host}:${port}`
    default:
      return ''
  }
}
