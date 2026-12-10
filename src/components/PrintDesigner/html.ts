/**
 * 设计快照 → 受控 XHTML 片段
 *
 * 输出契约（渲染服务需与本生成器保持一致）：
 * - 绝对定位，单位 mm；渲染引擎定位在 openhtmltopdf 的 CSS 2.1 子集内
 * - 业务字段统一输出 {{fieldKey}} 占位，由渲染服务代入业务数据
 * - 二维码输出 <div class="print-qr" data-content="{{f1}}{{f2}}"></div>，由渲染服务替换为二维码图片
 * - 公司LOGO输出 <div class="print-logo"></div>，由渲染服务替换为配置的 LOGO 图片
 * - 明细循环表输出 <div class="print-table-loop" data-loop="items">（内部表格数据行含 {{item.key}}），
 *   由渲染服务按渲染参数 items 数组逐条展开
 */
import type { PrintDesign, PrintDesignElement, PrintTableModel } from './types'
import { labelOfField, labelOfItemField } from './types'

// 片段会被拼进 style="..." 属性并按 XHTML 解析，字体名的引号必须用实体，避免截断属性
const FONT_STACK = `&quot;SimSun&quot;,&quot;Songti SC&quot;,serif`

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function abs(e: PrintDesignElement): string {
  return `position:absolute;left:${e.x}mm;top:${e.y}mm;width:${e.w}mm;height:${e.h}mm;`
}

function textStyle(e: PrintDesignElement): string {
  const p = e.props
  return (
    `font-size:${p.fontSize ?? 12}pt;` +
    (p.bold ? 'font-weight:bold;' : '') +
    `text-align:${p.align ?? 'left'};` +
    `color:${p.color || '#000'};` +
    // 设计画布与 PDF 一致保留手动换行（openhtmltopdf 实测支持 pre-wrap）
    'white-space:pre-wrap;' +
    'overflow:hidden;'
  )
}

function renderTable(table: PrintTableModel, fontSize: number): string {
  // 列宽写在首行单元格上：fixed 布局以首行为准，行切片/探针按整行搬运样式不会丢
  // （openhtmltopdf 不支持 colgroup；mm 宽度会与 padding/border 叠加，百分比才是精确比例）
  const weights = table.colWidths && table.colWidths.length === table.cols && table.colWidths.every((w) => w > 0)
    ? table.colWidths
    : null
  const weightSum = weights ? weights.reduce((a, b) => a + b, 0) : 0
  const pad = Math.min(Math.max(table.cellPaddingMm ?? 1, 0.2), 4)
  const rows: string[] = []
  for (let r = 0; r < table.rows; r++) {
    const cells: string[] = []
    for (let c = 0; c < table.cols; c++) {
      const tag = table.header && r === 0 ? 'th' : 'td'
      const value = esc(table.cells[r]?.[c] ?? '')
      const width = weights && r === 0 ? `width:${((weights[c] * 100) / weightSum).toFixed(4)}%;` : ''
      cells.push(`<${tag} style="border:0.2mm solid #000;padding:${pad}mm;vertical-align:middle;${width}">${value}</${tag}>`)
    }
    rows.push(`<tr>${cells.join('')}</tr>`)
  }
  // 汇总行仅循环表支持：渲染服务识别该 class，只在最后一页数据行之后追加（合计紧跟末行）
  if (table.loop && table.summaryRows?.length) {
    for (const srow of table.summaryRows) {
      const cells: string[] = []
      for (let c = 0; c < table.cols; c++) {
        const value = esc(srow[c] ?? '')
        cells.push(`<td style="border:0.2mm solid #000;padding:${pad}mm;vertical-align:middle;">${value}</td>`)
      }
      rows.push(`<tr class="print-summary-row">${cells.join('')}</tr>`)
    }
  }
  // 静态表撑满盒高；明细循环表行数不定，按内容自然行高，超出部分由外层 overflow:hidden 裁剪
  const fill = table.loop ? '' : 'height:100%;'
  return (
    `<table style="width:100%;${fill}border-collapse:collapse;table-layout:fixed;font-size:${fontSize}pt;">` +
    rows.join('') +
    '</table>'
  )
}

export function renderElement(e: PrintDesignElement): string {
  switch (e.type) {
    case 'text':
      return `<div style="${abs(e)}${textStyle(e)}">${esc(e.props.text ?? '')}</div>`
    case 'field': {
      // 缺值时渲染服务用 `|` 后的文案代替（{{key|fallback}}），花括号会破坏 token 解析需剔除
      const key = e.props.field || 'printDate'
      const fallback = (e.props.fallback ?? '').replace(/[{}]/g, '').trim()
      const token = fallback ? `{{${key}|${esc(fallback)}}}` : `{{${key}}}`
      return `<div style="${abs(e)}${textStyle(e)}">${token}</div>`
    }
    case 'html':
      return `<div style="${abs(e)}overflow:hidden;">${e.props.text ?? ''}</div>`
    case 'qr': {
      const content = (e.props.qrFields || []).map((key) => `{{${key}}}`).join('')
      return `<div class="print-qr" data-content="${esc(content)}" style="${abs(e)}"></div>`
    }
    case 'logo':
      return `<div class="print-logo" style="${abs(e)}"></div>`
    case 'line':
      return `<div style="position:absolute;left:${e.x}mm;top:${e.y}mm;width:${e.w}mm;border-top:${Math.max(e.h, 0.2)}mm solid #000;"></div>`
    case 'table': {
      const table = e.props.table ?? { rows: 1, cols: 1, header: false, cells: [['']] }
      const inner = renderTable(table, e.props.fontSize ?? 10)
      if (table.loop) {
        return `<div class="print-table-loop" data-loop="items" style="${abs(e)}overflow:hidden;">${inner}</div>`
      }
      return `<div style="${abs(e)}overflow:hidden;">${inner}</div>`
    }
    default:
      return ''
  }
}

export function buildTemplateFragment(design: PrintDesign): string {
  const { widthMm, heightMm } = design.page
  const body = design.elements.map(renderElement).join('')
  return (
    `<div style="position:relative;width:${widthMm}mm;height:${heightMm}mm;overflow:hidden;` +
    `font-family:${FONT_STACK};color:#000;">${body}</div>`
  )
}

/**
 * 预览用循环表展开：数据行按样例行逐条克隆，{{item.key}} 代入；
 * 无样例数据时保留一行并以【字段名】示意
 */
function expandLoopTablesForPreview(fragment: string, items: Record<string, string>[]): string {
  return fragment.replace(
    /<div class="print-table-loop" data-loop="\w+" style="[^"]*">([\s\S]*?)<\/div>/g,
    (whole, tableHtml: string) => {
      const table = tableHtml.match(/^<table([^>]*)>([\s\S]*)<\/table>$/)
      if (!table) return whole
      const rows = table[2].match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []
      const summary = rows.filter((row) => row.includes('print-summary-row'))
      const header = rows.filter((row) => !row.includes('print-summary-row') && row.includes('<th'))
      const body = rows.filter((row) => !row.includes('print-summary-row') && !row.includes('<th'))
      const source = items.length ? items : [{}]
      const expanded = source
        .map((item) =>
          body
            .map((row) =>
              row.replace(/\{\{item\.(\w+)\}\}/g, (_, key: string) => {
                return item[key] ?? `【${labelOfItemField(key)}】`
              })
            )
            .join('')
        )
        .join('')
      const rebuilt = `<table${table[1]}>${header.join('')}${expanded}${summary.join('')}</table>`
      return whole.replace(tableHtml, () => rebuilt)
    }
  )
}

/** 预览用完整文档：代入样例数据，二维码/LOGO 以虚线占位框示意（真实图像由渲染服务生成） */
export function buildPreviewHtml(
  design: PrintDesign,
  sample: Record<string, string>,
  sampleItems: Record<string, string>[] = []
): string {
  const fragment = expandLoopTablesForPreview(buildTemplateFragment(design), sampleItems)
  const filled = fragment.replace(/\{\{(\w+)(?:\|([^}]*))?\}\}/g, (_, key: string, fallback?: string) => {
    const value = sample[key]
    if (value !== undefined && value !== '') return value
    return fallback ? fallback : `【${labelOfField(key)}】`
  })
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:#f0f1f3;}
.print-page-wrap{display:flex;justify-content:center;padding:16px;}
.print-qr{border:0.2mm dashed #aaa;display:flex;align-items:center;justify-content:center;}
.print-qr::after{content:"二维码";font-size:8pt;color:#aaa;}
.print-logo{border:0.2mm dashed #aaa;display:flex;align-items:center;justify-content:center;}
.print-logo::after{content:"LOGO";font-size:8pt;color:#aaa;}
table th{font-weight:bold;background:#fafafa;}
</style></head><body><div class="print-page-wrap">${filled}</div></body></html>`
}
