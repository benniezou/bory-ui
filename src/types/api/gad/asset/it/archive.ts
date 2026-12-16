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

/** 服务器主档（详情用，字段与 asset_server_info 对齐；数值列后端为整型） */
export interface ItServerMain {
  id?: string
  assetId?: string
  equipmentId?: string
  serverCode?: string
  serverName?: string
  serverType?: string
  hostServerId?: string
  manufacturer?: string
  serverModel?: string
  formFactor?: string
  rackUnits?: number
  chassisNo?: string
  cabinetNo?: string
  startU?: number
  endU?: number
  businessSystem?: string
  envType?: string
  criticalityLevel?: string
  saOwnerName?: string
  appOwnerName?: string
  backupOwnerName?: string
  cpuModel?: string
  cpuSockets?: number
  cpuTotalCores?: number
  cpuCores?: number
  memoryGb?: number
  memorySize?: string
  memoryDetail?: string
  diskConfig?: string
  storageRaidConfig?: string
  networkConfig?: string
  powerConfig?: string
  operatingSystem?: string
  osHypervisor?: string
  businessIp?: string
  managementIp?: string
  oobMgmtIp?: string
  oobMgmtUrl?: string
  hostname?: string
  rackLocation?: string
  serverPurpose?: string
  serviceStatus?: string
  runStatus?: string
  monitorAgentStatus?: string
  warrantyLevel?: string
  keySpareParts?: string
  onlineDate?: string
  warrantyEndDate?: string
}

/** 服务器磁盘 */
export interface ItServerDiskRow {
  id?: string
  diskName?: string
  diskType?: string
  capacityGb?: number
  raidLevel?: string
  mountPoint?: string
}

/** 服务器网卡/网络 */
export interface ItServerNetworkRow {
  id?: string
  nicName?: string
  ipAddress?: string
  subnetMask?: string
  gateway?: string
  macAddress?: string
  vlanId?: number
  purpose?: string
}

/** 服务器服务信息 */
export interface ItServerServiceRow {
  id?: string
  serviceName?: string
  serviceCode?: string
  port?: number
  environment?: string
  serviceStatus?: string
}

/** 服务器配置变更历史 */
export interface ItServerConfigHistoryRow {
  id?: string
  changeTime?: string
  changeReason?: string
  operatorId?: string
  updateByName?: string
  beforeConfig?: string
  afterConfig?: string
}

/** 服务器档案详情（详情抽屉一次性数据包） */
export interface ItServerDetail {
  asset?: {
    assetCode?: string
    assetName?: string
    specModel?: string
    serialNo?: string
    brand?: string
    deptName?: string
    custodianName?: string
    siteName?: string
    assetStatus?: string
  } | null
  server: ItServerMain
  disks: ItServerDiskRow[]
  networks: ItServerNetworkRow[]
  services: ItServerServiceRow[]
  configHistory: ItServerConfigHistoryRow[]
}

/** 档案列表查询参数 */
export interface ItArchiveQuery {
  pageNum?: number
  pageSize?: number
  /** 资产编号/名称/主机名/IP 等关键字 */
  keyword?: string
}
