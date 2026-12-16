/* ==================== 员工扩展信息（hr_employee_extension，一员工至多一行） ==================== */

/** 员工扩展信息（GET 不存在时 data 为 null） */
export interface Extension {
  id: string
  companyId?: string
  employeeId: string
  educationLevel: string | null
  graduateSchool: string | null
  major: string | null
  address: string | null
  emergencyContact: string | null
  emergencyPhone: string | null
  /** 银行账号（V1 原样存储，列名沿用加密升级点） */
  bankAccountEncrypted: string | null
  bankName: string | null
  remark?: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 员工扩展信息保存入参（按 employeeId upsert） */
export interface ExtensionSaveDTO {
  employeeId: string
  educationLevel?: string | null
  graduateSchool?: string | null
  major?: string | null
  address?: string | null
  emergencyContact?: string | null
  emergencyPhone?: string | null
  bankAccountEncrypted?: string | null
  bankName?: string | null
  remark?: string | null
}
