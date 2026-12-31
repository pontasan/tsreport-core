import { createRootLayoutEngine, type FontMap, type CreateReportOptions } from './engine.js'
import { computeLineHeight } from './text-layout.js'
import { preflight } from './preflight.js'
import type { ReportTemplate, ElementDef } from '../types/template.js'
import type { RenderNode } from '../types/render.js'

// Local projections retain their font map. Worker messages supply fonts in the receiving process.
export const measurementFonts = Symbol('measurementFonts')

export interface ReportFit {
  report: string
  maximum: number
  minimum?: number
  /** Maximum reductions from the original typography in points. */
  letter?: number
  line?: number
  size?: number
}

export interface CellMetrics {
  height: number
  letter: number
  line: number
  size: number
  leading: Record<string, number>
}
export type FitSource = { template: ReportTemplate; options?: CreateReportOptions }
export type FitCells = Record<string, Record<string, CellMetrics | string>>

export function fitTemplate(source: ReportTemplate, width: number, metrics: CellMetrics): ReportTemplate {
  const { page } = source
  const left = page.margins?.left ?? 0
  const right = page.margins?.right ?? 0
  const ratio = (width-left-right)/(page.width!-left-right)
  if (!(ratio>0 && Number.isFinite(ratio))) throw new Error('No horizontal space for report content')
  const styles = source.styles?.map(s => {
    if (!metrics.size || s.fontSize === undefined) return s
    if (!(s.fontSize > metrics.size)) throw new Error('Type reduction exceeds the font size')
    return {...s, fontSize:s.fontSize-metrics.size}
  })
  let textIndex = 0
  function adapt(element: ElementDef):ElementDef {
    const e = {...element, x:element.x*ratio, width:element.width*ratio}
    if (e.type === 'frame') e.elements = e.elements?.map(adapt)
    if (e.type === 'textField' || e.type === 'staticText') {
      if (e.shrinkToFit || e.fitWidth) throw new Error('Choose a single text fitting policy')
      if (e.type === 'textField') e.stretchWithOverflow = true
      if (metrics.letter) e.letterSpacing = (e.letterSpacing ?? 0)-metrics.letter
      if (metrics.line) {
        const leading = metrics.leading[textIndex++]! - metrics.line
        if (!(leading > 0)) throw new Error('Line reduction exceeds the line height')
        e.lineSpacing = {type:'fixed',value:leading}
      }
    }
    return e
  }
  const details=source.bands.details!.map(b=>({...b,elements:b.elements?.map(adapt)}))
  // A fixed subreport collects bands directly and applies only the left margin.
  const top=page.margins?.top??0
  const bottom=page.margins?.bottom??0
  if (top) details.unshift({height:top,elements:[]})
  if (bottom) details.push({height:bottom,elements:[]})
  return { ...source, styles, page:{...page,margins:{left,right,top:0,bottom:0},size:undefined,orientation:undefined,width,height:metrics.height},
    bands:{...source.bands,details} }
}

export function prepareReportFit(source: FitSource, config: ReportFit, fonts: FontMap) {
  const {maximum,minimum=0,letter=0,line=0,size=0} = config
  const template = source.template
  if (![maximum,minimum,letter,line,size].every(Number.isFinite) || maximum<=0 || minimum>maximum ||
      Math.min(minimum,letter,line,size)<0 || letter+line+size>100) throw new Error('Invalid report fit limits: '+config.report)
  if (!template.bands.details?.length || template.layoutMode==='flow') throw new Error('Fit a detail report, not a flowing document: '+config.report)
  const margins=template.page.margins
  const textElements:Extract<ElementDef,{type:'textField'|'staticText'}>[]=[]
  const styles = new Map(template.styles?.map(s=>[s.name,s]))
  function check(elements:ElementDef[]) {
    for (const el of elements) {
      if (el.type==='frame') check(el.elements ?? [])
      if (el.type!=='textField' && el.type!=='staticText') continue
      const style=styles.get(el.style!)
      const font=style?.fontFamily && fonts.get(style.fontFamily)
      if (!font || !style?.fontSize) throw new Error('Missing measurement font: '+style?.fontFamily)
      if (size>=style.fontSize) throw new Error('Type reduction exceeds the font size')
      if (line && computeLineHeight(font,style.fontSize-size,el.lineSpacing)<=line)
        throw new Error('Line reduction reaches zero at the minimum font size: '+config.report)
      textElements.push(el)
    }
  }
  for (const band of template.bands.details) check(band.elements ?? [])
  return function measureCell(fields: Record<string,unknown>, width: number):CellMetrics|string {
    if (width<=(margins?.left??0)+(margins?.right??0))
      return 'No horizontal space for report '+config.report+' at width '+width+' pt'
    const leading:Record<string,number> = Object.create(null)
    const metrics:CellMetrics={height:maximum,letter:0,line:0,size:0,leading}
    let height=0
    let reason=''
    function measure():boolean {
      if (metrics.line) for (const [i,element] of textElements.entries()) {
        const style=styles.get(element.style!)!
        leading[i]=computeLineHeight(fonts.get(style.fontFamily!)!,style.fontSize!-metrics.size,element.lineSpacing)
      }
      const engine=createRootLayoutEngine(fitTemplate(template,width,metrics),{rows:[fields]},fonts,source.options)
      const bands=engine.runCollect()
      height=0
      const children:RenderNode[]=[]
      for (const band of bands) {
        if (band.pageBreak) throw new Error('Page break in a measured cell: '+config.report)
        children.push({type:'group',x:template.page.margins?.left??0,y:height,width,height:band.height,children:band.children})
        height+=band.height
      }
      height=Math.max(minimum,height)
      if (!(height>0)) throw new Error('Empty measured detail: '+config.report)
      if (height>maximum) {reason='height '+height+' > '+maximum; return false}
      const issues=preflight({pages:[{width,height,children}]},{fontMap:fonts})
      const overflow=issues.find(i=>i.code==='text-overflow'||i.code==='outside-page'||i.code==='clipped')
      if (overflow) {reason=overflow.code+' at '+overflow.path;return false}
      metrics.height=height
      return true
    }
    if (measure()) return metrics
    for (const key of ['letter','line','size'] as const) {
      const limit=config[key]??0
      // A bounded set of explicit candidates, always including the requested endpoint.
      const steps=Math.min(10,Math.ceil(limit*10))
      for (let n=1; n<=steps; n++) {
        metrics[key]=n===steps ? limit : limit*n/steps
        if (measure()) return metrics
      }
    }
    return 'Report overflow: '+config.report+', width '+width+' pt, '+reason
  }
}
