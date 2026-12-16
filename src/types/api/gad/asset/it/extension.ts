import type { BaseEntity } from '../../../common'

/** IT 电脑扩展（表 asset_it_computer，按 asset_id 与主档一对一） */
export interface AssetItComputer extends BaseEntity {
  id?: string
  assetId?: string
  /** 主机名（必填） */
  hostname?: string
  /** 域状态 */
  domainStatus?: string
  /** 电脑类型：DESKTOP/AIO/WORKSTATION/MINI_PC */
  computerType?: string
  /** 机箱形态 */
  chassisForm?: string
  /** CPU 型号（必填） */
  cpuModel?: string
  /** CPU 核数 */
  cpuCores?: number
  /** CPU 线程数 */
  cpuThreads?: number
  /** 内存(GB) */
  memoryGb?: number
  /** 内存明细 */
  memoryDetail?: string
  /** 系统盘类型 */
  sysDiskType?: string
  /** 系统盘(GB) */
  sysDiskGb?: number
  /** 数据盘(GB) */
  dataDiskGb?: number
  /** 显卡型号 */
  gpuModel?: string
  /** 关联显示器资产ID（逗号分隔） */
  monitorAssetIds?: string
  /** 有线 MAC */
  wiredMac?: string
  /** 无线 MAC */
  wirelessMac?: string
  /** IP 地址 */
  ipAddress?: string
  /** IP 分配方式 */
  ipAssignMode?: string
  /** 操作系统版本 */
  osVersion?: string
  /** 操作系统授权类型 */
  osLicenseType?: string
  /** EDR 状态 */
  edrStatus?: string
  /** USB 管控策略 */
  usbPolicy?: string
  /** 磁盘加密状态：ENABLED/DISABLED/PARTIAL/UNKNOWN */
  diskEncryptionStatus?: string
}

/** IT 服务器扩展（表 asset_it_server，按 asset_id 与主档一对一） */
export interface AssetItServer extends BaseEntity {
  id?: string
  assetId?: string
  /** 主机名/FQDN（必填） */
  hostname?: string
  /** 机箱规格 */
  formFactor?: string
  /** 占用 U 数（必填） */
  rackUnits?: number
  /** 机箱编号 */
  chassisNo?: string
  /** 所在机柜资产ID */
  cabinetAssetId?: string
  /** 机柜编号（必填） */
  cabinetNo?: string
  /** 起始 U 位（必填，末位 U 不得超过 48） */
  startU?: number
  /** 结束 U 位（服务端派生） */
  endU?: number
  /** 承载业务（必填） */
  businessSystem?: string
  /** 环境属性：PROD/STAGE/TEST/DEV/DR */
  envType?: string
  /** 关键级别 */
  criticalityLevel?: string
  /** 系统管理员ID */
  saOwnerId?: string
  /** 系统管理员（必填） */
  saOwnerName?: string
  /** 应用负责人ID */
  appOwnerId?: string
  /** 应用负责人 */
  appOwnerName?: string
  /** 备份负责人 */
  backupOwnerName?: string
  /** CPU 型号（必填） */
  cpuModel?: string
  /** CPU 颗数 */
  cpuSockets?: number
  /** CPU 总核数 */
  cpuTotalCores?: number
  /** 内存(GB) */
  memoryGb?: number
  /** 内存明细 */
  memoryDetail?: string
  /** 存储 RAID 配置（必填） */
  storageRaidConfig?: string
  /** 网络配置 */
  networkConfig?: string
  /** 电源配置 */
  powerConfig?: string
  /** 业务 IP */
  businessIp?: string
  /** 带外管理 IP */
  oobMgmtIp?: string
  /** 带外管理地址 */
  oobMgmtUrl?: string
  /** 操作系统/虚拟化平台 */
  osHypervisor?: string
  /** 监控 Agent 状态 */
  monitorAgentStatus?: string
  /** 维保级别 */
  warrantyLevel?: string
  /** 关键备件 */
  keySpareParts?: string
  /** 运行状态：RUNNING/MAINTENANCE/STOPPED/FAULT */
  runStatus?: string
}

/** IT 便携设备扩展（表 asset_it_portable，按 asset_id 与主档一对一） */
export interface AssetItPortable extends BaseEntity {
  id?: string
  assetId?: string
  /** 便携类型：LAPTOP/TABLET/INDUSTRIAL_PDA/SMARTPHONE（必填） */
  deviceType?: string
  /** IMEI1（手机/PDA） */
  imei1?: string
  /** IMEI2 */
  imei2?: string
  /** CPU 型号 */
  cpuModel?: string
  /** 内存(GB) */
  memoryGb?: number
  /** 存储(GB) */
  storageGb?: number
  /** 屏幕尺寸(英寸) */
  screenInch?: number
  /** Wi-Fi MAC */
  wifiMac?: string
  /** SIM 卡号 */
  simCardNo?: string
  /** 使用模式：LONG_TERM/TEMP_BORROW/PROJECT_DEDICATED（必填） */
  usageMode?: string
  /** 预计归还日（TEMP_BORROW 必填） */
  expectedReturnDate?: string
  /** MDM 状态：ENROLLED/UNENROLLED/EXEMPT（必填） */
  mdmStatus?: string
  /** 加密状态：ENABLED/DISABLED/UNKNOWN（必填） */
  encryptionStatus?: string
  /** 远程擦除验证：1 已验/0 未验 */
  remoteWipeTested?: number
  /** 配件信息 */
  accessoriesInfo?: string
}

/** IT 信息设备扩展（表 asset_it_info_device，按 asset_id 与主档一对一） */
export interface AssetItInfoDevice extends BaseEntity {
  id?: string
  assetId?: string
  /** 设备大类：NETWORK/SECURITY/PERIPHERAL/AV/STORAGE/OTHER（必填） */
  deviceCategory?: string
  /** 设备小类 */
  deviceSubCategory?: string
  /** 硬件版本 */
  hardwareVersion?: string
  /** 固件版本 */
  firmwareVersion?: string
  /** 管理 IP */
  mgmtIp?: string
  /** 业务 VLAN */
  vlanId?: string
  /** 子网掩码 */
  subnetMask?: string
  /** 主 MAC 地址 */
  macAddress?: string
  /** 上联端口信息 */
  uplinkPortInfo?: string
  /** 维保负责人ID */
  maintainerId?: string
  /** 维保负责人 */
  maintainerName?: string
  /** 维保级别 */
  warrantyLevel?: string
  /** 服务合同号 */
  serviceContractNo?: string
  /** 巡检周期：WEEKLY/MONTHLY/QUARTERLY/YEARLY */
  inspectionCycle?: string
  /** 最近巡检时间 */
  lastInspectionTime?: string
}

/** IT 资产流转记录（表 asset_transfer_log） */
export interface AssetTransferLog extends BaseEntity {
  id?: string
  /** 流转单号（编码中心 ASSET_TRANSFER 发号，服务端生成） */
  transferNo?: string
  assetId?: string
  /** 动作：RECEIVE/BORROW/RETURN/TRANSFER/STOCKTAKE_ADJ（维修/报废走 EAM 工单与报废单） */
  actionType?: string
  /** 流转前状态（服务端取库内值） */
  beforeStatus?: string
  /** 流转后状态（服务端推导） */
  afterStatus?: string
  fromDeptId?: string
  fromDeptName?: string
  toDeptId?: string
  toDeptName?: string
  fromUserId?: string
  fromUserName?: string
  toUserId?: string
  toUserName?: string
  fromPlaceId?: string
  fromLocation?: string
  toPlaceId?: string
  toLocation?: string
  /** 预计归还日（BORROW 必填） */
  expectedReturnDate?: string
  /** 实际归还日 */
  actualReturnDate?: string
  /** 配件快照 */
  accessorySnapshot?: string
  /** 经办人ID（服务端取登录人） */
  handlerId?: string
  /** 经办人（服务端取登录人） */
  handlerName?: string
  /** 审批人 */
  approverName?: string
  /** 发生时间 */
  actionTime?: string
  /** 原因/说明（STOCKTAKE_ADJ 必填） */
  reason?: string
}
