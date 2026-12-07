/** IT 档案类型（电脑/服务器/便携设备） */
export type ItArchiveType = 'COMPUTER' | 'SERVER' | 'PORTABLE'

/** 引入候选资产 */
export interface ItImportCandidate {
  /** 资产ID */
  assetId: string
  /** 资产编号 */
  assetCode?: string
  /** 资产名称 */
  assetName?: string
  /** 分类名称 */
  categoryName?: string
  /** 规格型号 */
  specModel?: string
  /** 原值 */
  originalValue?: number
  /** 保管人 */
  custodianName?: string
  /** 使用部门 */
  deptName?: string
  /** 资产状态 */
  assetStatus?: string
}

/** 引入跳过明细 */
export interface ItArchiveImportSkipItem {
  assetId?: string
  assetCode?: string
  assetName?: string
  reason?: string
}

/** 引入结果（部分成功语义） */
export interface ItArchiveImportResult {
  successCount: number
  skipCount: number
  skipped: ItArchiveImportSkipItem[]
}

/** 电脑档案列表行（扩展字段 + 主档摘要） */
export interface ItArchiveComputer {
  id?: string
  assetId?: string
  /** 主机名 */
  hostname?: string
  /** 电脑类型（DESKTOP/AIO/WORKSTATION/MINI_PC） */
  computerType?: string
  /** CPU 型号 */
  cpuModel?: string
  cpuCores?: number
  cpuThreads?: number
  /** 内存(GB) */
  memoryGb?: number
  /** 系统盘(GB) */
  sysDiskGb?: number
  /** IP 地址 */
  ipAddress?: string
  /** 操作系统版本 */
  osVersion?: string
  /** 磁盘加密状态 */
  diskEncryptionStatus?: string
  wiredMac?: string
  wirelessMac?: string
  /* ---------- 主档摘要 ---------- */
  assetCode?: string
  assetName?: string
  assetStatus?: string
  brand?: string
  specModel?: string
  serialNo?: string
  deptName?: string
  custodianName?: string
  siteName?: string
}

/** 服务器档案列表行（扩展字段 + 主档摘要） */
export interface ItArchiveServer {
  id?: string
  assetId?: string
  /** 主机名/FQDN */
  hostname?: string
  /** 机柜编号 */
  cabinetNo?: string
  /** 起始U位 */
  startU?: number
  /** 结束U位 */
  endU?: number
  /** 占用U数 */
  rackUnits?: number
  /** 形态规格 */
  formFactor?: string
  /** 环境属性（PROD/STAGE/TEST/DEV/DR） */
  envType?: string
  /** 重要性等级（TIER1-4） */
  criticalityLevel?: string
  /** 承载业务 */
  businessSystem?: string
  /** 系统管理员 */
  saOwnerName?: string
  /** 业务IP */
  businessIp?: string
  /** 操作系统/虚拟化 */
  osHypervisor?: string
  /** 运行状态（RUNNING/MAINTENANCE/STOPPED/FAULT） */
  runStatus?: string
  /* ---------- 主档摘要 ---------- */
  assetCode?: string
  assetName?: string
  assetStatus?: string
  brand?: string
  specModel?: string
  serialNo?: string
  deptName?: string
  custodianName?: string
  siteName?: string
}

/** 便携设备档案列表行（扩展字段 + 主档摘要） */
export interface ItArchivePortable {
  id?: string
  assetId?: string
  /** 设备分类（LAPTOP/TABLET/INDUSTRIAL_PDA/SMARTPHONE/OTHER） */
  deviceType?: string
  imei1?: string
  imei2?: string
  cpuModel?: string
  memoryGb?: number
  storageGb?: number
  /** 屏幕尺寸（英寸） */
  screenInch?: number
  wifiMac?: string
  simCardNo?: string
  /** 使用模式（LONG_TERM/TEMP_BORROW/PROJECT_DEDICATED） */
  usageMode?: string
  /** 预计归还日（短期借用） */
  expectedReturnDate?: string
  /** MDM 纳管状态（ENROLLED/UNENROLLED/EXEMPT） */
  mdmStatus?: string
  /** 加密状态（ENABLED/DISABLED/UNKNOWN） */
  encryptionStatus?: string
  remoteWipeTested?: number
  accessoriesInfo?: string
  /* ---------- 主档摘要 ---------- */
  assetCode?: string
  assetName?: string
  assetStatus?: string
  brand?: string
  specModel?: string
  serialNo?: string
  deptName?: string
  custodianName?: string
  siteName?: string
}

/** 档案列表查询参数 */
export interface ItArchiveQuery {
  pageNum?: number
  pageSize?: number
  /** 资产编号/名称/主机名/IP 等关键字 */
  keyword?: string
}
