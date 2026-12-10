/**
 * 打印中心可视化设计器 —— 数据模型 / 业务字段目录 / 样例数据
 *
 * designJson 随模板持久化在 print_template.design_json；
 * 画布坐标与尺寸单位为 mm，与生成的 htmlContent 一一对应。
 */

export type PrintElementType = 'text' | 'field' | 'html' | 'qr' | 'logo' | 'line' | 'table'

export interface PrintTableModel {
  rows: number
  cols: number
  /** 首行是否作为表头 */
  header: boolean
  cells: string[][]
  /** 明细循环：数据行按渲染参数 items 数组逐条展开，单元格用 {{item.字段}} 占位 */
  loop?: boolean
  /** 列宽权重(mm)，长度与 cols 一致且全为正数时生效；按比例分配到表宽，缺省均分 */
  colWidths?: number[]
  /** 单元格内边距(mm)，行密度：越小行越紧，缺省 1 */
  cellPaddingMm?: number
  /** 汇总行（仅明细循环）：仅追加在最后一页的数据行之后；单元格用 {{字段}}（主表字段，非 item.） */
  summaryRows?: string[][]
}

export interface PrintElementProps {
  /** text/html 的静态内容；html 类型按原始 HTML 输出（受控文件，批准后生效） */
  text?: string
  /** field 绑定的业务字段 key */
  field?: string
  /** 字段缺失时的占位文案 */
  fallback?: string
  /** 字号(pt) */
  fontSize?: number
  bold?: boolean
  align?: 'left' | 'center' | 'right'
  color?: string
  /** qr：参与二维码内容的字段，按选择顺序拼接 */
  qrFields?: string[]
  table?: PrintTableModel
}

export interface PrintDesignElement {
  id: string
  type: PrintElementType
  x: number
  y: number
  w: number
  h: number
  props: PrintElementProps
}

export interface PrintDesign {
  version: 1
  page: { widthMm: number; heightMm: number }
  elements: PrintDesignElement[]
}

export const ELEMENT_TYPE_LABELS: Record<PrintElementType, string> = {
  text: '文本',
  field: '业务字段',
  html: 'HTML 片段',
  qr: '二维码',
  logo: '公司LOGO',
  line: '分割线',
  table: '表格'
}

export interface PrintFieldOption {
  key: string
  label: string
}

/** 内置字段：所有业务类型通用；pageNo/pageCount 由渲染服务逐页代入，无需业务传参 */
const COMMON_FIELDS: PrintFieldOption[] = [
  { key: 'printDate', label: '打印日期' },
  { key: 'printUser', label: '打印人' },
  { key: 'pageNo', label: '页码' },
  { key: 'pageCount', label: '总页数' }
]

/** 各业务类型可绑定的打印字段（与业务侧渲染参数键保持一致） */
export const PRINT_FIELD_CATALOG: Record<string, PrintFieldOption[]> = {
  PURCHASE_ORDER: [
    { key: 'poNo', label: '采购单号' },
    { key: 'supplierName', label: '供应商名称' },
    { key: 'supplierCode', label: '供应商编码' },
    { key: 'orderDate', label: '下单日期' },
    { key: 'deliveryDate', label: '交货日期' },
    { key: 'buyerName', label: '采购员' },
    { key: 'contactName', label: '联系人' },
    { key: 'contactPhone', label: '联系电话' },
    { key: 'deliveryAddr', label: '收货地址' },
    { key: 'totalAmount', label: '订单金额' },
    { key: 'currency', label: '币种' },
    { key: 'remark', label: '备注' }
  ],
  PRODUCTION_WO: [
    { key: 'woNo', label: '工单号' },
    { key: 'productCode', label: '产品编码' },
    { key: 'productName', label: '产品名称' },
    { key: 'planQty', label: '计划数量' },
    { key: 'planStart', label: '计划开工' },
    { key: 'planEnd', label: '计划完工' },
    { key: 'workshop', label: '车间' },
    { key: 'workCenter', label: '工作中心' },
    { key: 'batchNo', label: '批次号' }
  ],
  SHIPMENT_NOTE: [
    { key: 'snNo', label: '出货单号' },
    { key: 'customerName', label: '客户名称' },
    { key: 'shipDate', label: '出货日期' },
    { key: 'orderNo', label: '关联订单' },
    { key: 'carrier', label: '承运商' },
    { key: 'trackingNo', label: '运单号' },
    { key: 'totalQty', label: '总数量' },
    { key: 'totalAmount', label: '出货金额' }
  ],
  RECEIPT: [
    { key: 'receiptNo', label: '收货单号' },
    { key: 'supplierName', label: '供应商' },
    { key: 'receiptDate', label: '收货日期' },
    { key: 'poNo', label: '关联采购单' },
    { key: 'totalQty', label: '收货数量' },
    { key: 'inspector', label: '检验员' }
  ],
  LABEL: [
    { key: 'partNo', label: '料号' },
    { key: 'partName', label: '品名' },
    { key: 'spec', label: '规格' },
    { key: 'qty', label: '数量' },
    { key: 'batchNo', label: '批次' },
    { key: 'supplierName', label: '供应商' },
    { key: 'dateCode', label: '生产日期' },
    { key: 'qrContent', label: '二维码内容' }
  ],
  OTHER: [{ key: 'remark', label: '备注' }]
}

/** 明细行可绑定字段（明细循环表的数据行用 {{item.key}}） */
export const PRINT_ITEM_FIELD_CATALOG: Record<string, PrintFieldOption[]> = {
  PURCHASE_ORDER: [
    { key: 'lineNo', label: '行号' },
    { key: 'materialCode', label: '物料编码' },
    { key: 'materialName', label: '物料名称' },
    { key: 'specModel', label: '规格型号' },
    { key: 'unitName', label: '单位' },
    { key: 'orderQty', label: '数量' },
    { key: 'unitPrice', label: '含税单价' },
    { key: 'taxRate', label: '税率%' },
    { key: 'totalAmount', label: '含税金额' },
    { key: 'deliveryDate', label: '交货日期' },
    { key: 'receivedQty', label: '已收货' }
  ]
}

export function fieldsOf(bizType?: string | null): PrintFieldOption[] {
  const own = (bizType && PRINT_FIELD_CATALOG[bizType]) || PRINT_FIELD_CATALOG.OTHER
  return [...own, ...COMMON_FIELDS]
}

export function itemFieldsOf(bizType?: string | null): PrintFieldOption[] {
  return (bizType && PRINT_ITEM_FIELD_CATALOG[bizType]) || []
}

export function labelOfItemField(key: string): string {
  for (const list of Object.values(PRINT_ITEM_FIELD_CATALOG)) {
    const hit = list.find((item) => item.key === key)
    if (hit) return hit.label
  }
  return key
}

export function labelOfField(key: string | undefined): string {
  if (!key) return ''
  for (const list of Object.values(PRINT_FIELD_CATALOG)) {
    const hit = list.find((item) => item.key === key)
    if (hit) return hit.label
  }
  const common = COMMON_FIELDS.find((item) => item.key === key)
  return common ? common.label : key
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** 预览用样例数据：不依赖业务接口，只求版式可信 */
export function sampleDataFor(bizType?: string | null): Record<string, string> {
  const base: Record<string, string> = { printDate: today(), printUser: 'admin', pageNo: '1', pageCount: '1' }
  const samples: Record<string, Record<string, string>> = {
    PURCHASE_ORDER: {
      poNo: 'PO-20261210-0001',
      supplierName: '昆山高晟精密组件有限公司',
      supplierCode: 'SUP-00125',
      orderDate: today(),
      deliveryDate: today(),
      buyerName: '王采购',
      contactName: '李经理',
      contactPhone: '138-0000-0000',
      deliveryAddr: '江苏省昆山市开发区示例路 88 号',
      totalAmount: '128,600.00',
      currency: 'CNY',
      remark: '样例备注'
    },
    PRODUCTION_WO: {
      woNo: 'WO-20261210-0001',
      productCode: 'P-10086',
      productName: '精密支架组件',
      planQty: '1,200',
      planStart: today(),
      planEnd: today(),
      workshop: '一车间',
      workCenter: 'CNC-03',
      batchNo: 'B20261210-01'
    },
    SHIPMENT_NOTE: {
      snNo: 'SN-20261210-0001',
      customerName: '示例客户有限公司',
      shipDate: today(),
      orderNo: 'SO-20261201-0008',
      carrier: '顺丰速运',
      trackingNo: 'SF1234567890',
      totalQty: '300',
      totalAmount: '36,800.00'
    },
    RECEIPT: {
      receiptNo: 'RC-20261210-0001',
      supplierName: '昆山高晟精密组件有限公司',
      receiptDate: today(),
      poNo: 'PO-20261210-0001',
      totalQty: '500',
      inspector: '赵检验'
    },
    LABEL: {
      partNo: 'P-10086',
      partName: '精密支架组件',
      spec: '120×80×6 mm',
      qty: '100',
      batchNo: 'B20261210-01',
      supplierName: '昆山高晟精密组件有限公司',
      dateCode: today(),
      qrContent: 'P-10086|B20261210-01'
    },
    OTHER: { remark: '样例备注' }
  }
  return { ...base, ...(bizType ? samples[bizType] || {} : {}) }
}

/** 明细循环表的预览样例行（结构与渲染参数 items 一致） */
export function sampleItemsFor(bizType?: string | null): Record<string, string>[] {
  if (bizType === 'PURCHASE_ORDER') {
    return [
      {
        lineNo: '10',
        materialCode: 'M-1001',
        materialName: '不锈钢板 SUS304',
        specModel: '2.0×1219×2438',
        unitName: '张',
        orderQty: '50',
        unitPrice: '186.00',
        taxRate: '13',
        totalAmount: '9,300.00',
        deliveryDate: today(),
        receivedQty: '0'
      },
      {
        lineNo: '20',
        materialCode: 'M-2003',
        materialName: '六角螺栓 M8×25',
        specModel: 'GB/T 5783',
        unitName: '个',
        orderQty: '2000',
        unitPrice: '0.45',
        taxRate: '13',
        totalAmount: '900.00',
        deliveryDate: today(),
        receivedQty: '0'
      },
      {
        lineNo: '30',
        materialCode: 'M-3008',
        materialName: '深沟球轴承 6204',
        specModel: '20×47×14',
        unitName: '套',
        orderQty: '40',
        unitPrice: '12.80',
        taxRate: '13',
        totalAmount: '512.00',
        deliveryDate: today(),
        receivedQty: '0'
      }
    ]
  }
  return []
}

const DEFAULT_SIZE: Record<PrintElementType, { w: number; h: number }> = {
  text: { w: 40, h: 8 },
  field: { w: 40, h: 8 },
  html: { w: 120, h: 30 },
  qr: { w: 25, h: 25 },
  logo: { w: 30, h: 15 },
  line: { w: 120, h: 0.5 },
  table: { w: 120, h: 40 }
}

let elementSeq = 0

export function nextElementId(): string {
  elementSeq += 1
  return `el_${Date.now().toString(36)}_${elementSeq}`
}

export function createElement(type: PrintElementType, x = 10, y = 10): PrintDesignElement {
  const size = DEFAULT_SIZE[type]
  const element: PrintDesignElement = {
    id: nextElementId(),
    type,
    x,
    y,
    w: size.w,
    h: size.h,
    props: { fontSize: 12, align: 'left', color: '#000000' }
  }
  if (type === 'text') element.props.text = '文本内容'
  if (type === 'html') element.props.text = '<div style="padding:2mm;">HTML 片段</div>'
  if (type === 'field') element.props.field = 'printDate'
  if (type === 'qr') element.props.qrFields = []
  if (type === 'table') {
    element.props.fontSize = 10
    element.props.table = {
      rows: 2,
      cols: 3,
      header: true,
      loop: false,
      cells: [
        ['列1', '列2', '列3'],
        ['', '', '']
      ]
    }
  }
  return element
}

export function emptyDesign(widthMm = 210, heightMm = 297): PrintDesign {
  return { version: 1, page: { widthMm, heightMm }, elements: [] }
}

/** 宽容解析 designJson；结构异常时退回空白设计 */
export function parseDesign(json: string | null | undefined, widthMm = 210, heightMm = 297): PrintDesign {
  const fallback = emptyDesign(widthMm, heightMm)
  if (!json) return fallback
  try {
    const raw = JSON.parse(json)
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.elements)) return fallback
    const design: PrintDesign = {
      version: 1,
      page: {
        widthMm: Number(raw.page?.widthMm) || widthMm,
        heightMm: Number(raw.page?.heightMm) || heightMm
      },
      elements: []
    }
    for (const item of raw.elements) {
      if (!item || typeof item !== 'object' || !item.type) continue
      design.elements.push({
        id: String(item.id || nextElementId()),
        type: item.type,
        x: Number(item.x) || 0,
        y: Number(item.y) || 0,
        w: Number(item.w) || DEFAULT_SIZE.text.w,
        h: Number(item.h) || DEFAULT_SIZE.text.h,
        props: {
          fontSize: 12,
          align: 'left',
          color: '#000000',
          ...(item.props || {})
        }
      })
    }
    return design
  } catch {
    return fallback
  }
}
