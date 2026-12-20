import { annotationBody, coordinates, numberAt, textAt, put } from './annotation-fields.js'
import { dxfHeader, dxfRecords, dxfSections, dxfValue, replaceDxfRecord, setDxfHeader, type DxfRecord } from './document.js'
import { dxfDictionary, dxfSequences } from './sections.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import type { DxfXY } from './hatch.js'
import type { DxfPoint, DxfEntity } from './entities.js'
import { tag, point, pair, whole, positive } from './fields.js'

export interface DxfPlotSettings {
  name?: string
  device?: string
  media?: string
  view?: string
  /** Left, bottom, right and top in millimeters. */
  margins?: readonly [number, number, number, number]
  paperSize?: DxfXY
  offset?: DxfXY
  window?: readonly [DxfXY, DxfXY]
  /** Paper units and drawing units. */
  scale?: DxfXY
  flags?: number
  units?: number
  rotation?: number
  area?: number
  styleSheet?: string
  standardScale?: number
  shadeMode?: number
  shadeResolution?: number
  shadeDpi?: number
  scaleFactor?: number
  scaleBeforeShade?: boolean
  imageOrigin?: DxfXY
  shadeHandle?: string
}
export interface DxfLayout {
  name: string
  plot?: DxfPlotSettings
  flags?: number
  tabOrder?: number
  limits?: readonly [DxfXY, DxfXY]
  base?: DxfPoint
  extents?: readonly [DxfPoint, DxfPoint]
  elevation?: number
  ucsOrigin?: DxfPoint
  ucsX?: DxfPoint
  ucsY?: DxfPoint
  orthographic?: number
  blockHandle?: string
  viewportHandle?: string
  ucsHandle?: string
  baseUcsHandle?: string
  shadeHandle?: string
}
export interface DxfLayoutSpec extends DxfLayout {
  /** Zero-based VPORT index for model space, VIEWPORT index for paper. */
  activeViewportIndex?: number
  plotOverride?: DxfPlotSettings
}
export interface DxfPaperLayout extends DxfLayoutSpec {
  active?: boolean
  entities?: readonly DxfEntity[]
}
export interface DxfLayoutOptions {
  modelLayout?: DxfLayoutSpec
  paperLayouts?: readonly DxfPaperLayout[]
  pageSetups?: readonly DxfPlotSettings[]
}

function two(g: readonly DxfGroup[], code: number): DxfXY | undefined {
  const x = numberAt(g, code), y = numberAt(g, code + 1)
  if (x === undefined && y === undefined) return
  if (x === undefined || y === undefined) throw new SyntaxError('Incomplete DXF plot pair ' + code)
  return [x, y]
}
function writeTwo(out: DxfGroup[], code: number, p?: DxfXY) {
  if (p) out.push(tag(code, p[0]), tag(code + 1, p[1]))
}
function bounds(a?: DxfXY, b?: DxfXY): readonly [DxfXY, DxfXY] | undefined {
  if (!a && !b) return
  if (!a || !b) throw new SyntaxError('Incomplete DXF plot rectangle')
  return [a, b]
}
function checkPlot(p: DxfPlotSettings): void {
  if (p.units !== undefined) whole(p.units, 0, 2)
  if (p.rotation !== undefined) whole(p.rotation, 0, 3)
  if (p.area !== undefined) whole(p.area, 0, 5)
  if (p.standardScale !== undefined) whole(p.standardScale, 0, 32)
  if (p.shadeMode !== undefined) whole(p.shadeMode, 0, 5)
  if (p.shadeResolution !== undefined) whole(p.shadeResolution, 0, 5)
  if (p.shadeResolution === 5) whole(p.shadeDpi!, 100, 32767)
  if (p.scale) { positive(p.scale[0]); positive(p.scale[1]) }
}
export function dxfPlotSettings(record: DxfRecord): DxfPlotSettings {
  if (record.type !== 'PLOTSETTINGS' && record.type !== 'LAYOUT') throw new RangeError('Expected DXF plot settings')
  const g = annotationBody(record, 'AcDbPlotSettings')
  const m = bounds(two(g, 40), two(g, 42))
  const shade = g.findIndex(v => v.code === 76 || v.code === 77 || v.code === 78)
  const factor = g.findIndex(v => v.code === 147)
  const result: DxfPlotSettings = {
    name: textAt(g, 1), device: textAt(g, 2), media: textAt(g, 4), view: textAt(g, 6), margins: m ? [...m[0], ...m[1]] : undefined,
    paperSize: two(g, 44), offset: two(g, 46), window: bounds(two(g, 48), two(g, 140)), scale: two(g, 142), flags: numberAt(g, 70),
    units: numberAt(g, 72), rotation: numberAt(g, 73), area: numberAt(g, 74), styleSheet: textAt(g, 7), standardScale: numberAt(g, 75),
    shadeMode: numberAt(g, 76), shadeResolution: numberAt(g, 77), shadeDpi: numberAt(g, 78), scaleFactor: numberAt(g, 147),
    scaleBeforeShade: shade >= 0 && factor >= 0 && factor < shade, imageOrigin: two(g, 148), shadeHandle: textAt(g, 333)
  }
  checkPlot(result)
  return result
}
export function dxfPlotSettingsFields(p: DxfPlotSettings): DxfGroup[] {
  checkPlot(p)
  const out = [tag(100, 'AcDbPlotSettings')]
  put(out, 1, p.name)
  put(out, 2, p.device)
  put(out, 4, p.media)
  put(out, 6, p.view)
  if (p.margins) for (let i = 0; i < 4; i++)put(out, 40 + i, p.margins[i])
  writeTwo(out, 44, p.paperSize)
  writeTwo(out, 46, p.offset)
  writeTwo(out, 48, p.window?.[0])
  writeTwo(out, 140, p.window?.[1])
  writeTwo(out, 142, p.scale)
  put(out, 70, p.flags)
  put(out, 72, p.units)
  put(out, 73, p.rotation)
  put(out, 74, p.area)
  put(out, 7, p.styleSheet)
  put(out, 75, p.standardScale)
  if (p.scaleBeforeShade) put(out, 147, p.scaleFactor)
  put(out, 76, p.shadeMode)
  put(out, 77, p.shadeResolution)
  put(out, 78, p.shadeDpi)
  if (!p.scaleBeforeShade) put(out, 147, p.scaleFactor)
  writeTwo(out, 148, p.imageOrigin)
  put(out, 333, p.shadeHandle)
  return out
}

const standard = [0, 1 / 1536, 1 / 768, 1 / 384, 1 / 192, 1 / 128, 1 / 96, 1 / 64, 1 / 48, 1 / 32, 1 / 24, 1 / 16, 1 / 12, 1 / 4, 1 / 2, 1,
  1, 1 / 2, 1 / 4, 1 / 8, 1 / 10, 1 / 16, 1 / 20, 1 / 30, 1 / 40, 1 / 50, 1 / 100, 2, 4, 8, 10, 100, 1000]

/** Paper units per drawing unit. Fit-to-page requires a stored factor or explicit bounds. */
export function dxfPlotScale(p: DxfPlotSettings, extent?: DxfXY, pixelDpi?: number): number {
  checkPlot(p)
  if (!((p.flags ?? 0) & 16)) {
    if (!p.scale) throw new RangeError('Missing DXF custom plot scale')
    return p.scale[0] / p.scale[1]
  }
  if (p.standardScale === undefined) throw new RangeError('Missing DXF standard plot scale')
  if (p.standardScale !== 0) return standard[p.standardScale]!
  if (extent) {
    const [w, h] = dxfPrintableSize(p, pixelDpi)
    return Math.min(w / positive(extent[0]), h / positive(extent[1]))
  }
  if (p.scaleFactor === undefined) throw new RangeError('Missing DXF fit factor')
  return positive(p.scaleFactor)
}

/** Printable width and height in the rotated paper coordinate system. */
export function dxfPrintableSize(p: DxfPlotSettings, pixelDpi?: number): [number, number] {
  checkPlot(p)
  if (!p.paperSize || p.units === undefined) throw new RangeError('Missing DXF paper dimensions or units')
  const [left, bottom, right, top] = p.margins ?? [0, 0, 0, 0]
  const ratio = p.units === 0 ? 1 / 25.4 : p.units === 1 ? 1 : positive(pixelDpi!) / 25.4
  const width = positive(p.paperSize[0] - left - right) * ratio
  const height = positive(p.paperSize[1] - bottom - top) * ratio
  return (p.rotation ?? 0) & 1 ? [height, width] : [width, height]
}

function xy(g: DxfGroup[], code: number): DxfXY {
  const p = coordinates(g, code)
  return [p[0], p[1]]
}

export function dxfLayout(r: DxfRecord): DxfLayout {
  if (r.type !== 'LAYOUT') throw new RangeError('Expected DXF LAYOUT')
  const g = annotationBody(r, 'AcDbLayout'), name = textAt(g, 1)
  if (!name) throw new SyntaxError('Missing DXF layout name')
  return {
    name, plot: dxfPlotSettings(r), flags: numberAt(g, 70), tabOrder: numberAt(g, 71),
    limits: [xy(g, 10), xy(g, 11)], base: coordinates(g, 12), extents: [coordinates(g, 14), coordinates(g, 15)],
    elevation: numberAt(g, 146), ucsOrigin: coordinates(g, 13), ucsX: coordinates(g, 16), ucsY: coordinates(g, 17),
    orthographic: numberAt(g, 76), blockHandle: textAt(g, 330), viewportHandle: textAt(g, 331),
    ucsHandle: textAt(g, 345), baseUcsHandle: textAt(g, 346), shadeHandle: textAt(g, 333)
  }
}
export function dxfLayoutFields(v: DxfLayout): DxfGroup[] {
  if (!v.name.trim()) throw new RangeError('Missing DXF layout name')
  const out = dxfPlotSettingsFields(v.plot ?? {})
  out.push(tag(100, 'AcDbLayout'), tag(1, v.name), tag(70, v.flags ?? 1), tag(71, whole(v.tabOrder ?? 0, 0, 32767)),
    ...pair(10, v.limits?.[0] ?? [0, 0]), ...pair(11, v.limits?.[1] ?? [420, 297]), ...point(12, v.base ?? [0, 0]),
    ...point(14, v.extents?.[0] ?? [1e20, 1e20, 1e20]), ...point(15, v.extents?.[1] ?? [-1e20, -1e20, -1e20]),
    tag(146, v.elevation ?? 0), ...point(13, v.ucsOrigin ?? [0, 0]), ...point(16, v.ucsX ?? [1, 0]), ...point(17, v.ucsY ?? [0, 1]),
    tag(76, whole(v.orthographic ?? 0, 0, 6)))
  put(out, 330, v.blockHandle)
  put(out, 331, v.viewportHandle)
  put(out, 345, v.ucsHandle)
  put(out, 346, v.baseUcsHandle)
  put(out, 333, v.shadeHandle)
  return out
}

export interface DxfLayoutEntry {
  record: DxfRecord
  layout: DxfLayout
  block?: DxfRecord
  activeViewport?: DxfRecord
  plotOverride?: DxfRecord
  entities: DxfRecord[]
  issues: string[]
}

function key(v: unknown): string | undefined {
  return typeof v === 'string' && /^[a-f0-9]{1,16}$/i.test(v) ? v.toUpperCase().replace(/^0+(?=.)/, '') : undefined
}

function index(records: DxfRecord[], types: string[]): Map<string, DxfRecord> {
  const byId = new Map<string, DxfRecord>()
  for (const r of records) {
    if (!types.includes(r.type)) continue
    const handle = key(dxfValue(r, 5))
    if (handle && handle !== '0') {
      if (byId.has(handle)) throw new SyntaxError('Duplicate DXF layout reference ' + handle)
      byId.set(handle, r)
    }
  }
  return byId
}

function objectId(record: DxfRecord, extension = false): string | undefined {
  let inExtension = false, depth = 0
  for (const g of record.groups) {
    if (g.code === 100 || g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) {
        if (depth === 0) inExtension = g.value === '{ACAD_XDICTIONARY'
        depth++
      } else if (g.value.endsWith('}')) depth--
    }
    if (extension ? depth === 1 && inExtension && g.code === 360 : depth === 0 && g.code === 330) return key(g.value)
  }
}

function childDictionary(objects: DxfRecord[], byId: Map<string, DxfRecord>, name: string): DxfRecord | undefined {
  const root = objects[0]
  if (root?.type !== 'DICTIONARY') return
  const handle = key(dxfDictionary(root).get(name))
  if (!handle) return
  const d = byId.get(handle)
  if (d?.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF dictionary ' + name)
  return d
}

export function dxfPageSetups(doc: DxfDocument): Map<string, DxfRecord> {
  const objects = dxfRecords(doc, 'OBJECTS')
  const byId = index(objects, ['DICTIONARY', 'PLOTSETTINGS'])
  const dict = childDictionary(objects, byId, 'ACAD_PLOTSETTINGS')
  const entries = new Map<string, DxfRecord>()
  if (dict) for (const [name, handle] of dxfDictionary(dict)) {
    const r = byId.get(key(handle)!)
    if (r?.type !== 'PLOTSETTINGS' || objectId(r) !== key(dxfValue(dict, 5))) throw new SyntaxError('Invalid DXF page setup ' + name)
    entries.set(name, r)
  }
  return entries
}

/** Read all sheets, including broken forward links, without guessing a new owner. */
export function dxfLayouts(doc: DxfDocument): DxfLayoutEntry[] {
  const objects = dxfRecords(doc, 'OBJECTS')
  const rows = objects.filter(r => r.type === 'LAYOUT')
  if (!rows.length) return []
  const byId = index(objects, ['DICTIONARY', 'PLOTSETTINGS', 'LAYOUT'])
  const dictionary = childDictionary(objects, byId, 'ACAD_LAYOUT')
  const names = dictionary ? dxfDictionary(dictionary) : new Map<string, string>()
  const tables = dxfRecords(doc, 'TABLES'), blocks = dxfRecords(doc, 'BLOCKS')
  const blockIds = index(tables, ['BLOCK_RECORD'])
  const vports = index(tables, ['VPORT'])
  const byBlock = new Map<string, DxfRecord[]>()
  const model: DxfRecord[] = [], paper: DxfRecord[] = []
  const main = dxfRecords(doc)
  const activeBlock = tables.find(r => r.type === 'BLOCK_RECORD' && String(dxfValue(r, 2)).toUpperCase() === '*PAPER_SPACE')
  const activeId = activeBlock ? key(dxfValue(activeBlock, 5)) : undefined
  const viewports = index([...main, ...blocks], ['VIEWPORT'])
  for (const s of dxfSequences(main)) {
    const paperFlag = dxfValue(s.header, 67)
    const onPaper = paperFlag === 1 || (paperFlag === undefined && activeId !== undefined && objectId(s.header) === activeId)
    const space = onPaper ? paper : model
    space.push(s.header)
    for (const child of s.children) space.push(child)
    if (s.end) space.push(s.end)
  }
  let current: DxfRecord[] | undefined
  for (const r of blocks) {
    if (r.type === 'BLOCK') {
      const name = dxfValue(r, 2)
      if (typeof name === 'string' && /^\*PAPER_SPACE\d+$/i.test(name)) {
        current = []
        byBlock.set(name.toUpperCase(), current)
      } else current = undefined
    } else if (r.type === 'ENDBLK') current = undefined
    else if (current) current.push(r)
  }
  const result: DxfLayoutEntry[] = []
  for (const record of rows) {
    const layout = dxfLayout(record), handle = key(dxfValue(record, 5))
    const issues: string[] = []
    if (!dictionary || !handle || key(names.get(layout.name)) !== handle || objectId(record) !== key(dxfValue(dictionary, 5))) issues.push('layout dictionary mismatch')
    const block = layout.blockHandle ? blockIds.get(key(layout.blockHandle)!) : undefined
    const name = block ? String(dxfValue(block, 2)).toUpperCase() : ''
    let entities: DxfRecord[] = []
    if (!layout.blockHandle) issues.push('absent block reference')
    else if (!block) issues.push('unresolved block reference')
    else {
      if (key(dxfValue(block, 340)) !== handle) issues.push('block backlink mismatch')
      if (name === '*MODEL_SPACE') entities = model
      else if (name === '*PAPER_SPACE') entities = paper
      else if (byBlock.has(name)) entities = byBlock.get(name)!
      else issues.push('missing paper block')
    }
    let activeViewport: DxfRecord | undefined
    if (layout.viewportHandle && key(layout.viewportHandle) !== '0') {
      const id = key(layout.viewportHandle)!
      activeViewport = name === '*MODEL_SPACE' ? vports.get(id) : viewports.get(id)
      if (!activeViewport) issues.push('unresolved viewport')
      else if (name !== '*MODEL_SPACE' && (!entities.includes(activeViewport) || objectId(activeViewport) !== key(layout.blockHandle))) issues.push('viewport owner mismatch')
    }
    let plotOverride: DxfRecord | undefined
    const ext = objectId(record, true)
    if (ext) {
      const dict = byId.get(ext)
      if (dict?.type === 'DICTIONARY') {
        const ref = key(dxfDictionary(dict).get('AcPublish_PlotSettingsOverride'))
        if (ref) {
          plotOverride = byId.get(ref)
          if (plotOverride?.type !== 'PLOTSETTINGS' || objectId(plotOverride) !== ext) issues.push('invalid plot override')
        }
      }
    }
    result.push({ record, layout, block, activeViewport, plotOverride, entities, issues })
  }
  return result
}

function replaceSubclass(doc: DxfDocument, r: DxfRecord, marker: string, fields: DxfGroup[], known: ReadonlySet<number>): void {
  const start = r.groups.findIndex(g => g.code === 100 && g.value === marker)
  if (start < 0) throw new SyntaxError('Missing DXF subclass ' + marker)
  let end = start + 1
  const rest: DxfGroup[] = []
  let depth = 0
  for (; end < r.groups.length; end++) {
    const g = r.groups[end]!
    if (!depth && (g.code === 100 || g.code === 1001)) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
    }
    if (depth || !known.has(g.code)) rest.push(g)
  }
  replaceDxfRecord(doc, r, r.groups.slice(0, start).concat(fields, rest, r.groups.slice(end)))
}

const plotCodes = new Set([1, 2, 4, 6, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 140, 141, 142, 143, 70, 72, 73, 74, 7, 75, 76, 77, 78, 147, 148, 149, 333])
export function setDxfPlotSettings(doc: DxfDocument, r: DxfRecord, p: DxfPlotSettings): void {
  const before = dxfPlotSettings(r)
  if (r.type === 'PLOTSETTINGS' && before.name !== p.name) throw new RangeError('Cannot rename a DXF page setup through its settings')
  if (r.type === 'LAYOUT' && (((before.flags ?? 0) ^ (p.flags ?? 0)) & 1024) !== 0) throw new RangeError('Cannot change DXF layout space through plot flags')
  replaceSubclass(doc, r, 'AcDbPlotSettings', dxfPlotSettingsFields(p), plotCodes)
}

const layoutCodes = new Set([1, 70, 71, 10, 20, 11, 21, 12, 22, 32, 14, 24, 34, 15, 25, 35, 146, 13, 23, 33, 16, 26, 36, 17, 27, 37, 76, 330, 331, 345, 346, 333])
/** Edit only the layout subclass. The plot settings have their own setter. */
export function setDxfLayout(doc: DxfDocument, r: DxfRecord, layout: Omit<DxfLayout, 'plot'>): void {
  const current = dxfLayout(r)
  if (layout.name !== current.name || layout.blockHandle !== current.blockHandle) throw new RangeError('DXF layout name and block must be retained')
  if (layout.viewportHandle !== current.viewportHandle && layout.viewportHandle && key(layout.viewportHandle) !== '0') {
    const entry = dxfLayouts(doc).find(e => e.record.start === r.start)
    if (!entry?.block) throw new RangeError('Missing DXF layout block')
    const model = blockName(entry) === '*MODEL_SPACE'
    const candidates = model ? dxfRecords(doc, 'TABLES') : entry.entities
    const id = key(layout.viewportHandle)
    if (!id || !candidates.some(v => v.type === (model ? 'VPORT' : 'VIEWPORT') && key(dxfValue(v, 5)) === id)) {
      throw new RangeError('DXF viewport belongs to another layout')
    }
  }
  const fields = dxfLayoutFields({ ...layout, plot: undefined })
  replaceSubclass(doc, r, 'AcDbLayout', fields.slice(1), layoutCodes)
}


export interface LayoutSpace {
  name: string
  owner: string
  layout: string
  spec: DxfLayoutSpec
  items: readonly DxfEntity[]
  viewports: string[]
  order: number
  override?: string
}

function named(name: string): string {
  if (!name.trim() || /[\x00-\x1f<>/\\":;?*|=]/.test(name)) throw new RangeError('Invalid DXF layout or page setup name')
  return name.toUpperCase()
}

function beginObject(out: DxfGroup[], type: string, id: string, owner: string, extension?: string): void {
  out.push(tag(0, type), tag(5, id))
  if (extension) out.push(tag(102, '{ACAD_XDICTIONARY'), tag(360, extension), tag(102, '}'))
  out.push(tag(102, '{ACAD_REACTORS'), tag(330, owner), tag(102, '}'), tag(330, owner))
}

export class LayoutWriter {
  readonly spaces: LayoutSpace[] = []
  private readonly setups = new Map<string, { id: string; settings: DxfPlotSettings }>()
  private readonly setupDict?: string
  constructor(options: DxfLayoutOptions & { paperSpace?: readonly DxfEntity[] }, enabled: boolean, private readonly allocate: () => string) {
    if (!enabled && (options.modelLayout || options.paperLayouts || options.pageSetups?.length)) throw new RangeError('DXF layouts require AC1015')
    if (options.paperLayouts && options.paperSpace) throw new RangeError('Specify paperLayouts or paperSpace')
    const papers = options.paperLayouts ?? [{ name: 'Layout1', entities: options.paperSpace }]
    if (!papers.length || papers.filter(p => p.active).length > 1) throw new RangeError('Invalid DXF paper layout selection')
    const active = papers.find(p => p.active) ?? papers[0]!
    const model = options.modelLayout ?? { name: 'Model' }
    const seen = new Set<string>()
    const specs: { spec: DxfLayoutSpec; order: number; items: readonly DxfEntity[] }[] = [{ spec: model, order: 0, items: [] }]
    for (const [j, p] of papers.entries()) {
      const item = { spec: p, order: j + 1, items: p.entities ?? [] }
      if (p === active) specs.splice(1, 0, item)
      else specs.push(item)
    }
    for (const [i, { spec, order, items }] of specs.entries()) {
      const k = named(spec.name)
      if (seen.has(k)) throw new RangeError('Duplicate DXF layout ' + spec.name)
      seen.add(k)
      const name = i === 0 ? '*Model_Space' : i === 1 ? '*Paper_Space' : '*Paper_Space' + (i - 2)
      this.spaces.push({
        name, owner: '', layout: enabled ? allocate() : '0', spec, items, order, viewports: [],
        override: spec.plotOverride ? allocate() : undefined
      })
    }
    if (options.pageSetups?.length) this.setupDict = allocate()
    for (const settings of options.pageSetups ?? []) {
      if (!settings.name) throw new RangeError('Missing DXF page setup name')
      const k = named(settings.name)
      if (this.setups.has(k)) throw new RangeError('Duplicate DXF page setup')
      this.setups.set(k, { id: allocate(), settings })
    }
  }
  root(out: DxfGroup[]): void {
    if (this.setupDict) out.push(tag(3, 'ACAD_PLOTSETTINGS'), tag(350, this.setupDict))
  }
  objects(out: DxfGroup[], root: string, dict: string, modelViews: string[]): void {
    out.push(tag(3, 'ACAD_LAYOUT'), tag(350, dict))
    beginObject(out, 'DICTIONARY', dict, root)
    out.push(tag(100, 'AcDbDictionary'), tag(281, 1))
    for (const s of this.spaces) out.push(tag(3, s.spec.name), tag(350, s.layout))
    for (const [i, s] of this.spaces.entries()) {
      const { spec } = s
      const targets = i ? s.viewports : modelViews
      let viewportHandle: string | undefined
      if (spec.activeViewportIndex !== undefined) viewportHandle = targets[whole(spec.activeViewportIndex, 0, targets.length - 1)]
      const plot = { name: '', units: 1, scale: [1, 1] as DxfXY, ...spec.plot, flags: ((spec.plot?.flags ?? 0) & ~1024) | (i ? 0 : 1024) }
      beginObject(out, 'LAYOUT', s.layout, dict, s.override)
      const fields = dxfLayoutFields({ ...spec, plot, tabOrder: spec.tabOrder ?? s.order, blockHandle: s.owner, viewportHandle })
      out.push(...fields)
      if (s.override && spec.plotOverride) {
        const id = this.allocate()
        out.push(tag(0, 'DICTIONARY'), tag(5, s.override), tag(330, s.layout), tag(100, 'AcDbDictionary'), tag(280, 1), tag(281, 1),
          tag(3, 'AcPublish_PlotSettingsOverride'), tag(360, id))
        beginObject(out, 'PLOTSETTINGS', id, s.override)
        out.push(...dxfPlotSettingsFields(spec.plotOverride))
      }
    }
    if (this.setupDict) {
      beginObject(out, 'DICTIONARY', this.setupDict, root)
      out.push(tag(100, 'AcDbDictionary'), tag(281, 1))
      for (const { id, settings } of this.setups.values()) out.push(tag(3, settings.name!), tag(350, id))
      for (const { id, settings } of this.setups.values()) {
        beginObject(out, 'PLOTSETTINGS', id, this.setupDict)
        out.push(...dxfPlotSettingsFields(settings))
      }
    }
  }
}

export function layoutDestination(doc: DxfDocument, name: string): { block: string; end?: number; paper: boolean } {
  const matches = dxfLayouts(doc).filter(e => e.layout.name.toUpperCase() === name.toUpperCase())
  if (matches.length !== 1 || !matches[0]!.block) throw new RangeError('Unresolved DXF layout ' + name)
  const entry = matches[0]!
  const block = String(dxfValue(entry.block!, 2)).toUpperCase()
  if (block === '*PAPER_SPACE' || block === '*MODEL_SPACE') return { block, paper: block === '*PAPER_SPACE' }
  if (!/^\*PAPER_SPACE\d+$/.test(block)) throw new RangeError('Invalid DXF paper block')
  let inside = false
  for (const r of dxfRecords(doc, 'BLOCKS')) {
    if (r.type === 'BLOCK') inside = String(dxfValue(r, 2)).toUpperCase() === block
    if (r.type === 'ENDBLK' && inside) return { block, paper: true, end: r.start }
  }
  throw new SyntaxError('Missing DXF paper block')
}

function blockName(e: DxfLayoutEntry): string {
  return e.block ? String(dxfValue(e.block, 2)).toUpperCase() : ''
}

function selected(entries: DxfLayoutEntry[], name: string): DxfLayoutEntry {
  const matches = entries.filter(e => e.layout.name.toUpperCase() === name.toUpperCase())
  if (matches.length !== 1 || !matches[0]!.block || matches[0]!.issues.length) throw new RangeError('Invalid DXF layout destination ' + name)
  return matches[0]!
}

/** Resolve the Model tab or the active paper tab. */
export function dxfActiveLayout(doc: DxfDocument): DxfLayoutEntry | undefined {
  const model = (dxfHeader(doc, '$TILEMODE')[0]?.value ?? 1) !== 0
  return dxfLayouts(doc).find(e => blockName(e) === (model ? '*MODEL_SPACE' : '*PAPER_SPACE'))
}

/** Update the dictionary and any explicit layout tags without changing ownership. */
export function renameDxfLayout(doc: DxfDocument, name: string, newName: string): void {
  const entries = dxfLayouts(doc), entry = selected(entries, name), next = named(newName)
  if (blockName(entry) === '*MODEL_SPACE') throw new RangeError('Cannot rename DXF model space')
  if (entries.some(e => e !== entry && e.layout.name.toUpperCase() === next)) throw new RangeError('Duplicate DXF layout')
  const objects = dxfRecords(doc, 'OBJECTS')
  const dict = childDictionary(objects, index(objects, ['DICTIONARY']), 'ACAD_LAYOUT')!
  const before = entry.layout.name
  const label = annotationBody(dict, 'AcDbDictionary').find(g => g.code === 3 && g.value === before)
  const layout = annotationBody(entry.record, 'AcDbLayout').find(g => g.code === 1)
  if (!label || !layout) throw new SyntaxError('Missing DXF layout dictionary entry')
  const changed = [label, layout]
  for (const r of entry.entities) {
    for (const g of r.groups) {
      if (g.code === 1001) break
      if (g.code === 410 && typeof g.value === 'string' && g.value.toUpperCase() === before.toUpperCase()) changed.push(g)
    }
  }
  const tab = dxfHeader(doc, '$CTAB')[0]
  if (tab?.value === before) changed.push(tab)
  for (const g of changed) g.value = newName
}

function blockSpan(rows: DxfRecord[], entry: DxfLayoutEntry) {
  const name = blockName(entry)
  const i = rows.findIndex(r => r.type === 'BLOCK' && String(dxfValue(r, 2)).toUpperCase() === name)
  if (i < 0) throw new SyntaxError('Missing DXF paper block ' + name)
  const header = rows[i]!
  if (objectId(header) !== key(entry.layout.blockHandle)) throw new SyntaxError('Invalid DXF paper block owner')
  for (let j = i + 1; j < rows.length; j++) {
    const r = rows[j]!
    if (r.type === 'BLOCK') break
    if (r.type === 'ENDBLK') return { header, end: r }
  }
  throw new SyntaxError('Unclosed DXF paper block ' + name)
}

function addPaperFlag(out: DxfGroup[], r: DxfRecord): void {
  let written = dxfValue(r, 67) !== undefined
  for (const g of r.groups) {
    if (!written && g.code === 8) { out.push(tag(67, 1)); written = true }
    out.push(g.code === 67 && g.value !== 1 ? tag(67, 1) : g)
  }
  if (!written) throw new SyntaxError('Missing layer in DXF paper entity')
}

/** Swap paper block names and move the corresponding entity streams. */
export function setDxfActiveLayout(doc: DxfDocument, name: string): void {
  const entries = dxfLayouts(doc), target = selected(entries, name)
  const model = blockName(target) === '*MODEL_SPACE'
  if (!model && blockName(target) !== '*PAPER_SPACE') {
    const active = entries.filter(e => blockName(e) === '*PAPER_SPACE')
    if (active.length !== 1 || active[0]!.issues.length) throw new RangeError('Invalid DXF active paper space')
    const prior = active[0]!
    const blockRows = dxfRecords(doc, 'BLOCKS')
    const old = blockSpan(blockRows, prior), next = blockSpan(blockRows, target)
    if (old.header.end !== old.end.start) throw new SyntaxError('Active DXF paper block contains entities')
    const main = dxfSections(doc).find(s => s.name === 'ENTITIES')
    if (!main) throw new SyntaxError('Missing DXF ENTITIES')
    const oldName = String(dxfValue(old.header, 2)), nextName = String(dxfValue(next.header, 2))
    const moved: DxfGroup[] = []
    const remove = new Set<number>()
    for (const r of prior.entities) {
      for (let j = r.start; j < r.end; j++)remove.add(j)
      for (const g of r.groups) moved.push(g)
    }
    const pending: DxfGroup[] = []
    for (const r of target.entities) addPaperFlag(pending, r)
    const groups: DxfGroup[] = []
    for (let i = 0; i < doc.groups.length; i++) {
      if (i === old.end.start) for (const g of moved) groups.push(g)
      if (i === main.end) for (const g of pending) groups.push(g)
      if (remove.has(i) || (i >= next.header.end && i < next.end.start)) continue
      groups.push(doc.groups[i]!)
    }
    for (const [entry, header, title] of [[prior, old.header, nextName], [target, next.header, oldName]] as const) {
      for (const r of [entry.block!, header]) {
        for (const g of r.groups) {
          if (g.code === 1001) break
          if (g.code === 2 || (g.code === 3 && r === header)) g.value = title
        }
      }
    }
    doc.groups = groups
  }
  setDxfHeader(doc, '$TILEMODE', [tag(70, model ? 1 : 0)])
  if (dxfHeader(doc, '$CTAB').length) setDxfHeader(doc, '$CTAB', [tag(1, target.layout.name)])
}
