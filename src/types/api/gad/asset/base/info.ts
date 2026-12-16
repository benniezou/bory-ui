import type { BaseEntity, PageDomain } from '../../../common'

/** 资产主档（表 asset_info） */
export interface AssetInfo extends BaseEntity {
  id?: string
  /** 公司ID（V1 固定 1） */
  companyId?: string
  /** 资产编号（建档为空时由编码中心发号） */
  assetCode?: string
  /** 资产名称 */
  assetName?: string
  /** 别名 */
  aliasName?: string
  /** 资产大类：字典 erp_asset_category（决定扩展表，不是分类字典） */
  assetCategory?: string
  /** 资产分类ID（表 asset_category，必须为末级分类） */
  categoryId?: string
  /** 建档时分类编码快照 */
  categoryCode?: string
  /** 建档时分类名称快照 */
  categoryName?: string
  /** 规格型号 */
  specModel?: string
  /** 序列号 */
  serialNo?: string
  /** 铭牌编号/出厂序列号 */
  nameplateNo?: string
  /** 品牌 */
  brand?: string
  /** 制造厂商 */
  manufacturer?: string
  /** 代理厂商 */
  agent?: string
  /** 计量单位 */
  unit?: string
  /** 购置日期 */
  purchaseDate?: string
  /** 启用日期 */
  enableDate?: string
  /** 取得方式：字典 erp_asset_source_type（内购 DOMESTIC/外购 OVERSEAS/投入 CONTRIBUTED） */
  acquisitionType?: string
  /** 税别：字典 erp_asset_tax_type（内购/进口免税/进口应税） */
  taxType?: string
  /** 原值 */
  originalValue?: number
  /** 预计净残值率(%) */
  residualRate?: number
  /** 预计净残值（服务端计算） */
  residualValue?: number
  /** 累计折旧 */
  accumulatedDepreciation?: number
  /** 净值 */
  netValue?: number
  /** 使用寿命(月) */
  usefulLifeMonths?: number
  /** 折旧方法：字典 erp_asset_depreciation_method */
  depreciationMethod?: string
  /** 折旧起算规则：字典 erp_asset_depreciation_start_rule */
  depreciationStartRule?: string
  /** 折旧开始日期（MANUAL 起算时必填） */
  depreciationStartDate?: string
  /** 折旧到期日（服务端派生：折旧开始日期 + 使用寿命，不落库） */
  depreciationExpireDate?: string
  /** 是否到期（服务端派生：今天不早于折旧到期日） */
  depreciationExpired?: boolean
  /** 使用部门ID */
  deptId?: string
  /** 使用部门快照 */
  deptName?: string
  /** 保管人ID */
  custodianId?: string
  /** 保管人姓名快照 */
  custodianName?: string
  /** 责任者 */
  responsiblePerson?: string
  /** 存放地点ID（site.id） */
  siteId?: string
  /** 存放地点全路径快照 */
  siteName?: string
  /** 状态：字典 erp_asset_status */
  assetStatus?: string
  /** 管理类别 */
  mgmtCategory?: string
  /** 设备引入状态（0-未引入 1-已引入设备档案） */
  introduceStatus?: number
  /** 更新人姓名快照 */
  updateByName?: string
  delFlag?: string
}

/** 设备扩展（表 asset_equipment_info，仅 EQUIPMENT） */
export interface AssetEquipmentInfo {
  id?: string
  assetId?: string
  /** 设备类型：字典 erp_asset_equipment_type */
  equipmentType?: string
  /** 所属车间 */
  workshopName?: string
  /** 产线编码 */
  prodLineCode?: string
  /** 额定功率(kW) */
  ratedPowerKw?: number
  /** 电压规格 */
  voltageSpec?: string
  /** 保养周期(天) */
  maintenanceCycleDays?: number
  /** 上次保养日期 */
  lastMaintainDate?: string
  /** 下次保养日期 */
  nextMaintainDate?: string
  /** 运行状态：字典 erp_asset_running_status */
  runningStatus?: string
}

/** 电脑扩展（表 asset_computer_info，仅 COMPUTER） */
export interface AssetComputerInfo {
  id?: string
  assetId?: string
  /** 电脑类型：字典 erp_asset_computer_type */
  computerType?: string
  /** CPU 型号 */
  cpuModel?: string
  /** 内存(GB) */
  memoryGb?: number
  /** 磁盘规格 */
  diskSpec?: string
  /** 操作系统版本 */
  osVersion?: string
  /** MAC 地址 */
  macAddress?: string
  /** IP 地址 */
  ipAddress?: string
}

/** 服务器扩展（表 asset_server_info，仅 SERVER） */
export interface AssetServerInfo {
  id?: string
  assetId?: string
  /** 主机名 */
  hostname?: string
  /** 机柜编号 */
  cabinetNo?: string
  /** CPU 核数 */
  cpuCores?: number
  /** 内存(GB) */
  memoryGb?: number
  /** 管理 IP */
  manageIp?: string
  /** 业务 IP */
  businessIp?: string
  /** 操作系统版本 */
  osVersion?: string
}

/** 监控扩展（表 asset_camera_info，仅 CAMERA） */
export interface AssetCameraInfo {
  id?: string
  assetId?: string
  /** 摄像头类型：字典 erp_asset_camera_type */
  cameraType?: string
  /** IP 地址 */
  ipAddress?: string
  /** RTSP 地址 */
  rtspUrl?: string
  /** NVR 通道 */
  nvrChannel?: string
  /** 覆盖区域 */
  coverageArea?: string
  /** 在线状态：字典 erp_asset_online_status */
  onlineStatus?: string
}

/** 采购关联（表 asset_purchase_relation，资产唯一） */
export interface AssetPurchaseRelation {
  id?: string
  assetId?: string
  /** 采购订单ID */
  purchaseOrderId?: string
  /** 采购订单号快照 */
  purchaseOrderNo?: string
  /** 采购收货单ID */
  receiptId?: string
  /** 采购收货单号快照 */
  receiptNo?: string
  /** 供应商ID */
  supplierId?: string
  /** 供应商名称快照 */
  supplierName?: string
  /** 质保到期日 */
  warrantyExpireDate?: string
}

/** 设备可生产产品（表 asset_equipment_product_relation，仅 EQUIPMENT） */
export interface AssetEquipmentProductRelation {
  id?: string
  assetId?: string
  /** 可生产物料ID */
  materialId?: string
  /** 物料编码快照（服务端回填） */
  materialCode?: string
  /** 物料名称快照（服务端回填） */
  materialName?: string
  /** 工序名称 */
  processName?: string
  /** 标准产能(件/小时) */
  standardCapacityPerHour?: number
}

/** 资产详情（主档 + 分类扩展 + 采购关联 + 可生产产品） */
export interface AssetDetail {
  asset: AssetInfo
  equipment?: AssetEquipmentInfo
  computer?: AssetComputerInfo
  server?: AssetServerInfo
  camera?: AssetCameraInfo
  purchaseRelation?: AssetPurchaseRelation
  products?: AssetEquipmentProductRelation[]
}

/** 资产建档/编辑入参（编辑仅基础信息，扩展仅建档时提交） */
export interface AssetInfoForm extends Partial<AssetInfo> {
  equipment?: AssetEquipmentInfo
  computer?: AssetComputerInfo
  server?: AssetServerInfo
  camera?: AssetCameraInfo
  purchaseRelation?: AssetPurchaseRelation
  products?: AssetEquipmentProductRelation[]
}

/** 资产台账查询参数 */
export interface AssetInfoQuery extends PageDomain {
  assetCode?: string
  assetName?: string
  assetCategory?: string
  /** 资产分类ID（选中非末级分类时后端自动包含其全部下级） */
  categoryId?: string
  assetStatus?: string
  /** 取得方式（精确）：字典 erp_asset_source_type */
  acquisitionType?: string
  deptId?: string
  custodianId?: string
  siteId?: string
  keyword?: string
}

/** 资产统计卡片 */
export interface AssetStats {
  totalCount: number
  inUseCount: number
  repairingCount: number
  netValueTotal: number
}

/** 资产时间线节点 */
export interface AssetTimeline {
  /** 业务类型：CHANGE/INSPECTION/REPAIR/DEPRECIATION/SCRAP */
  bizType?: string
  /** 业务单号 */
  bizNo?: string
  /** 标题 */
  title?: string
  /** 内容摘要 */
  content?: string
  /** 发生时间 */
  occurTime?: string
}
