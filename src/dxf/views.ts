import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, type DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import type { DxfXY } from './hatch.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { dxfOcsTransform, dxfTransformPoint, composeDxfTransforms, type DxfTransform } from './coordinates.js'
import { tag, point, pair, whole, positive } from './fields.js'
import { annotationBody, coordinates, numberAt, requiredNumber, textAt, optionalPoint, put } from './annotation-fields.js'

export interface DxfViewAxes {
  origin?: DxfPoint
  xAxis?: DxfPoint
  yAxis?: DxfPoint
  ucsHandle?: string
  baseHandle?: string
  orthographic?: number
  elevation?: number
}
export interface DxfViewLighting {
  background?: string
  shadePlotHandle?: string
  visualStyle?: string
  defaultLighting?: boolean
  lightingType?: number
  brightness?: number
  contrast?: number
  ambientIndex?: number
  ambientColor?: number
  ambientName?: string
  sun?: string
}
export interface DxfViewCamera {
  viewCenter?: DxfXY
  direction?: DxfPoint
  target?: DxfPoint
  lens?: number
  frontClip?: number
  backClip?: number
  viewHeight?: number
  twist?: number
  renderMode?: number
  axes?: DxfViewAxes
}
export interface DxfViewWindow extends DxfViewCamera {
  snapBase?: DxfXY
  snapSpacing?: DxfXY
  gridSpacing?: DxfXY
  snapAngle?: number
  circleZoom?: number
  frozenLayers?: readonly string[]
  plotStyle?: string
  perViewportUcs?: number
  ucsIcon?: number
  shadePlot?: number
  majorGrid?: number
  lighting?: DxfViewLighting
}
export interface DxfMView {
  target: DxfPoint
  direction: DxfPoint
  twistRadians: number
  viewHeight: number
  viewCenter: DxfXY
  lens: number
  frontClip: number
  backClip: number
  mode: number
  circleZoom: number
  fastZoom: number
  ucsIcon: number
  snap: number
  grid: number
  snapStyle: number
  isoPair: number
  snapRadians: number
  snapBase: DxfXY
  snapSpacing: DxfXY
  gridSpacing: DxfXY
  hidePlot: number
  frozenLayerNames: readonly string[]
}
export interface DxfViewport extends DxfViewWindow {
  type: 'VIEWPORT'
  center: DxfPoint
  width: number
  height: number
  status: number
  id: number
  flags?: number
  clipHandle?: string
  earlyStatus?: number
  overrides?: readonly { code: 335 | 343 | 344 | 91; value: string | number }[]
  legacy?: DxfMView
}
export interface DxfViewportTable extends DxfViewWindow {
  type: 'VPORT'
  name: string
  flags?: number
  lowerLeft: DxfXY
  upperRight: DxfXY
  viewHeight: number
  heightCode?: 40 | 45
  aspect?: number
  mode?: number
  fastZoom?: number
  snap?: number
  grid?: number
  snapStyle?: number
  isoPair?: number
  gridFlags?: number
  hardFrozenLayers?: readonly number[]
  xdata?: readonly DxfExtendedData[]
}
export interface DxfNamedView extends DxfViewCamera {
  type: 'VIEW'
  name: string
  flags?: number
  viewCenter: DxfXY
  viewHeight: number
  viewWidth: number
  mode?: number
  hasUcs?: number
  plottable?: number
  background?: string
  liveSection?: string
  visualStyle?: string
  sun?: string
  xdata?: readonly DxfExtendedData[]
}
export interface DxfUcs {
  type: 'UCS'
  name: string
  flags?: number
  origin: DxfPoint
  xAxis: DxfPoint
  yAxis: DxfPoint
  orthographic?: number
  elevation?: number
  baseHandle?: string
  origins?: readonly { type: number; origin: DxfPoint }[]
  xdata?: readonly DxfExtendedData[]
}
export type DxfViewTableEntry = DxfViewportTable | DxfNamedView | DxfUcs

function xy(g: DxfGroup[], code: number): DxfXY {
  return [requiredNumber(g, code), requiredNumber(g, code + 10)]
}
function optionalXY(g: DxfGroup[], code: number): DxfXY | undefined {
  return numberAt(g, code) === undefined && numberAt(g, code + 10) === undefined ? undefined : xy(g, code)
}
function xyz(out: DxfGroup[], code: number, p?: DxfPoint): void {
  if (p) out.push(...point(code, p))
}
function axes(g: DxfGroup[]): DxfViewAxes | undefined {
  if (!g.some(v => [110, 111, 112, 345, 346, 79, 146].includes(v.code))) return
  return {
    origin: optionalPoint(g, 110), xAxis: optionalPoint(g, 111), yAxis: optionalPoint(g, 112),
    ucsHandle: textAt(g, 345), baseHandle: textAt(g, 346), orthographic: numberAt(g, 79), elevation: numberAt(g, 146)
  }
}
function writeAxes(out: DxfGroup[], a?: DxfViewAxes): void {
  if (!a) return
  xyz(out, 110, a.origin)
  xyz(out, 111, a.xAxis)
  xyz(out, 112, a.yAxis)
  put(out, 345, a.ucsHandle)
  put(out, 346, a.baseHandle)
  put(out, 79, a.orthographic)
  put(out, 146, a.elevation)
}

function viewWindow(g: DxfGroup[]): DxfViewWindow {
  const lighting = g.find(v => v.code === 292)?.value
  if (lighting !== undefined && typeof lighting !== 'boolean') throw new SyntaxError('Invalid DXF viewport lighting flag')
  const frozen: string[] = []
  for (const v of g) if (v.code === 331) {
    if (typeof v.value !== 'string') throw new SyntaxError('Invalid frozen layer handle')
    frozen.push(v.value)
  }
  return {
    viewCenter: optionalXY(g, 12), snapBase: optionalXY(g, 13), snapSpacing: optionalXY(g, 14), gridSpacing: optionalXY(g, 15),
    direction: optionalPoint(g, 16), target: optionalPoint(g, 17), lens: numberAt(g, 42), frontClip: numberAt(g, 43), backClip: numberAt(g, 44),
    viewHeight: numberAt(g, 45), snapAngle: numberAt(g, 50), twist: numberAt(g, 51), circleZoom: numberAt(g, 72), frozenLayers: frozen,
    plotStyle: textAt(g, 1), renderMode: numberAt(g, 281), ucsIcon: numberAt(g, 74), axes: axes(g), shadePlot: numberAt(g, 170), majorGrid: numberAt(g, 61),
    lighting: {
      background: textAt(g, 332), shadePlotHandle: textAt(g, 333), visualStyle: textAt(g, 348), defaultLighting: lighting,
      lightingType: numberAt(g, 282), brightness: numberAt(g, 141), contrast: numberAt(g, 142), ambientIndex: numberAt(g, 63),
      ambientColor: numberAt(g, 421), ambientName: textAt(g, 431), sun: textAt(g, 361)
    }
  }
}
function writeWindow(out: DxfGroup[], v: DxfViewport | DxfViewportTable): void {
  if (v.viewCenter) out.push(...pair(12, v.viewCenter))
  if (v.snapBase) out.push(...pair(13, v.snapBase))
  if (v.snapSpacing) out.push(...pair(14, v.snapSpacing))
  if (v.gridSpacing) out.push(...pair(15, v.gridSpacing))
  xyz(out, 16, v.direction)
  xyz(out, 17, v.target)
  if (v.type === 'VPORT') {
    if (v.heightCode !== 45) put(out, 40, positive(v.viewHeight))
    put(out, 41, v.aspect)
  }
  put(out, 42, v.lens)
  put(out, 43, v.frontClip)
  put(out, 44, v.backClip)
  if ((v.type === 'VIEWPORT' || v.heightCode === 45) && v.viewHeight !== undefined) put(out, 45, positive(v.viewHeight))
  put(out, 50, v.snapAngle)
  put(out, 51, v.twist)
  if (v.type === 'VPORT') put(out, 71, v.mode)
  put(out, 72, v.circleZoom)
  if (v.type === 'VPORT') {
    put(out, 73, v.fastZoom)
    put(out, 74, v.ucsIcon)
    put(out, 75, v.snap)
    put(out, 76, v.grid)
    put(out, 77, v.snapStyle)
    put(out, 78, v.isoPair)
  }
  for (const layer of v.frozenLayers ?? []) out.push(tag(331, layer))
  if (v.type === 'VIEWPORT') {
    put(out, 90, v.flags)
    put(out, 340, v.clipHandle)
  } else for (const layer of v.hardFrozenLayers ?? []) out.push(tag(441, layer))
  put(out, 1, v.plotStyle)
  put(out, 281, v.renderMode)
  put(out, v.type === 'VIEWPORT' ? 71 : 65, v.perViewportUcs)
  if (v.type === 'VIEWPORT') put(out, 74, v.ucsIcon)
  writeAxes(out, v.axes)
  put(out, 170, v.shadePlot)
  const light = v.lighting
  if (v.type === 'VPORT') {
    put(out, 332, light?.background)
    put(out, 333, light?.shadePlotHandle)
    put(out, 348, light?.visualStyle)
    put(out, 60, v.gridFlags)
  }
  put(out, 61, v.majorGrid)
  if (v.type === 'VIEWPORT') {
    put(out, 332, light?.background)
    put(out, 333, light?.shadePlotHandle)
    put(out, 348, light?.visualStyle)
  }
  put(out, 292, light?.defaultLighting)
  put(out, 282, light?.lightingType)
  put(out, 141, light?.brightness)
  put(out, 142, light?.contrast)
  put(out, 63, light?.ambientIndex)
  put(out, 421, light?.ambientColor)
  put(out, 431, light?.ambientName)
  put(out, 361, light?.sun)
}

// R11 through R14 store an ordered descriptor inside ACAD extended data.
function mview(record: DxfRecord): DxfMView | undefined {
  for (const x of dxfXData(record)) {
    if (x.application !== 'ACAD') continue
    const g = x.groups
    let i = g.findIndex(v => v.code === 1000 && v.value === 'MVIEW')
    if (i < 0) continue
    i++
    function brace(value: string) {
      const v = g[i++]
      if (v?.code !== 1002 || v.value !== value) throw new SyntaxError('Invalid DXF MVIEW braces')
    }
    function number(code: number) {
      const v = g[i++]
      if (v?.code !== code || typeof v.value !== 'number') throw new SyntaxError('Invalid DXF MVIEW field ' + code)
      return v.value
    }
    function integer() { return number(1070) }
    function real() { return number(1040) }
    function position(): DxfPoint { return [number(1010), number(1020), number(1030)] }
    brace('{')
    if (integer() !== 16) throw new RangeError('Unsupported DXF MVIEW version')
    const frozenLayerNames: string[] = []
    const result: DxfMView = {
      target: position(), direction: position(), twistRadians: real(), viewHeight: real(), viewCenter: [real(), real()],
      lens: real(), frontClip: real(), backClip: real(), mode: integer(), circleZoom: integer(), fastZoom: integer(), ucsIcon: integer(),
      snap: integer(), grid: integer(), snapStyle: integer(), isoPair: integer(), snapRadians: real(), snapBase: [real(), real()],
      snapSpacing: [real(), real()], gridSpacing: [real(), real()], hidePlot: integer(), frozenLayerNames
    }
    brace('{')
    while (g[i]?.code === 1003) {
      const name = g[i++]!.value
      if (typeof name !== 'string') throw new SyntaxError('Invalid frozen layer name')
      frozenLayerNames.push(name)
    }
    brace('}')
    brace('}')
    return result
  }
}
function emitMview(out: DxfGroup[], m: DxfMView): void {
  out.push(tag(1001, 'ACAD'), tag(1000, 'MVIEW'), tag(1002, '{'), tag(1070, 16), ...point(1010, m.target), ...point(1010, m.direction))
  for (const n of [m.twistRadians, positive(m.viewHeight), ...m.viewCenter, m.lens, m.frontClip, m.backClip]) out.push(tag(1040, n))
  for (const n of [m.mode, m.circleZoom, m.fastZoom, m.ucsIcon, m.snap, m.grid, m.snapStyle, m.isoPair]) out.push(tag(1070, n))
  for (const n of [m.snapRadians, ...m.snapBase, ...m.snapSpacing, ...m.gridSpacing]) out.push(tag(1040, n))
  out.push(tag(1070, m.hidePlot), tag(1002, '{'))
  for (const layer of m.frozenLayerNames) out.push(tag(1003, layer))
  out.push(tag(1002, '}'), tag(1002, '}'))
}

export function dxfViewport(r: DxfRecord): DxfViewport {
  if (r.type !== 'VIEWPORT') throw new RangeError('Expected DXF VIEWPORT')
  const g = annotationBody(r, 'AcDbViewport')
  const status = g.filter(v => v.code === 68)
  if (status.length > 2 || !status.length) throw new SyntaxError('Invalid DXF viewport status count')
  const overrides: { code: 335 | 343 | 344 | 91; value: number | string }[] = []
  for (const { code, value } of g) {
    if (code !== 335 && code !== 343 && code !== 344 && code !== 91) continue
    if (typeof value !== 'number' && typeof value !== 'string') throw new SyntaxError('Invalid DXF viewport override')
    overrides.push({ code, value })
  }
  return {
    type: 'VIEWPORT', ...viewWindow(g), center: coordinates(g, 10), width: positive(requiredNumber(g, 40)),
    height: positive(requiredNumber(g, 41)), status: requiredNumber(status.slice(-1), 68), id: requiredNumber(g, 69),
    earlyStatus: status.length === 2 ? requiredNumber(status, 68) : undefined, flags: numberAt(g, 90), clipHandle: textAt(g, 340),
    perViewportUcs: numberAt(g, 71), overrides, legacy: mview(r)
  }
}

export function dxfViewportFields(v: DxfViewport, version = 'AC1032'): DxfGroup[] {
  if (version < 'AC1009') throw new RangeError('DXF VIEWPORT requires AC1009')
  const out: DxfGroup[] = []
  if (version >= 'AC1012') out.push(tag(100, 'AcDbViewport'))
  put(out, 68, v.earlyStatus)
  out.push(...point(10, v.center), tag(40, positive(v.width)), tag(41, positive(v.height)), tag(68, whole(v.status, -1, 32767)), tag(69, whole(v.id, 0, 32767)))
  const prefix = out.length
  writeWindow(out, v)
  for (const field of v.overrides ?? []) out.push(tag(field.code, field.value))
  if (version < 'AC1015' && out.length !== prefix) throw new RangeError('Use DXF MVIEW data before AC1015')
  if (v.legacy) {
    if (out.length !== prefix) throw new RangeError('Mixed DXF viewport representations')
    emitMview(out, v.legacy)
  }
  return out
}

function tableName(g: DxfGroup[]): string {
  const name = textAt(g, 2)
  if (!name) throw new SyntaxError('Missing DXF view table name')
  return name
}
// Some early table records carry only the common table marker.
function tableBody(r: DxfRecord, subclass: string): DxfGroup[] {
  const markers = r.groups.filter(g => g.code === 100)
  const common = markers.length === 1 && markers[0]!.value === 'AcDbSymbolTableRecord'
  return annotationBody(r, common ? 'AcDbSymbolTableRecord' : subclass)
}
export function dxfViewportTable(r: DxfRecord): DxfViewportTable {
  if (r.type !== 'VPORT') throw new RangeError('Expected DXF VPORT')
  const g = tableBody(r, 'AcDbViewportTableRecord')
  const heightCode = numberAt(g, 40) === undefined ? 45 : 40
  if (heightCode === 40 && numberAt(g, 45) !== undefined) throw new SyntaxError('Duplicate DXF VPORT heights')
  const hardFrozenLayers: number[] = []
  for (const v of g) if (v.code === 441) {
    if (typeof v.value !== 'number') throw new SyntaxError('Invalid DXF frozen layer pointer')
    hardFrozenLayers.push(v.value)
  }
  return {
    type: 'VPORT', name: tableName(g), flags: numberAt(g, 70), ...viewWindow(g),
    lowerLeft: xy(g, 10), upperRight: xy(g, 11), heightCode, viewHeight: positive(requiredNumber(g, heightCode)),
    aspect: numberAt(g, 41), mode: numberAt(g, 71), fastZoom: numberAt(g, 73), snap: numberAt(g, 75),
    grid: numberAt(g, 76), snapStyle: numberAt(g, 77), isoPair: numberAt(g, 78), perViewportUcs: numberAt(g, 65),
    gridFlags: numberAt(g, 60), hardFrozenLayers, xdata: dxfXData(r)
  }
}
export function dxfNamedView(r: DxfRecord): DxfNamedView {
  if (r.type !== 'VIEW') throw new RangeError('Expected DXF VIEW')
  const g = tableBody(r, 'AcDbViewTableRecord')
  return {
    type: 'VIEW', name: tableName(g), flags: numberAt(g, 70), viewHeight: positive(requiredNumber(g, 40)),
    viewCenter: xy(g, 10), viewWidth: positive(requiredNumber(g, 41)), direction: optionalPoint(g, 11), target: optionalPoint(g, 12),
    lens: numberAt(g, 42), frontClip: numberAt(g, 43), backClip: numberAt(g, 44), twist: numberAt(g, 50),
    mode: numberAt(g, 71), renderMode: numberAt(g, 281), hasUcs: numberAt(g, 72), axes: axes(g), plottable: numberAt(g, 73),
    background: textAt(g, 332), liveSection: textAt(g, 334), visualStyle: textAt(g, 348), sun: textAt(g, 361), xdata: dxfXData(r)
  }
}
export function dxfUcs(r: DxfRecord): DxfUcs {
  if (r.type !== 'UCS') throw new RangeError('Expected DXF UCS')
  const g = tableBody(r, 'AcDbUCSTableRecord')
  const origins: { type: number; origin: DxfPoint }[] = []
  for (let i = 0; i < g.length; i++) {
    if (g[i]!.code === 71) {
      const type = whole(requiredNumber([g[i]!], 71), 1, 6)
      if (g[i + 1]?.code !== 13 || g[i + 2]?.code !== 23 || g[i + 3]?.code !== 33) throw new SyntaxError('Incomplete DXF orthographic origin')
      origins.push({ type, origin: coordinates(g.slice(i + 1, i + 4), 13) })
      i += 3
    } else if ([13, 23, 33].includes(g[i]!.code)) throw new SyntaxError('Orphan DXF orthographic origin')
  }
  return {
    type: 'UCS', name: tableName(g), flags: numberAt(g, 70), origin: coordinates(g, 10), xAxis: coordinates(g, 11),
    yAxis: coordinates(g, 12), orthographic: numberAt(g, 79), elevation: numberAt(g, 146), baseHandle: textAt(g, 346), origins, xdata: dxfXData(r)
  }
}

/** Table body following the symbol table subclass marker. */
export function dxfViewTableFields(v: DxfViewTableEntry): DxfGroup[] {
  if (!v.name.trim()) throw new RangeError('Missing DXF view table name')
  const out = [tag(2, v.name), tag(70, v.flags ?? 0)]
  if (v.type === 'VPORT') {
    if (v.aspect !== undefined) positive(v.aspect)
    out.push(...pair(10, v.lowerLeft), ...pair(11, v.upperRight))
    writeWindow(out, v)
  } else if (v.type === 'VIEW') {
    if (v.axes && v.hasUcs === 0) throw new RangeError('Conflicting DXF view UCS flag')
    out.push(tag(40, positive(v.viewHeight)), ...pair(10, v.viewCenter), tag(41, positive(v.viewWidth)))
    xyz(out, 11, v.direction)
    xyz(out, 12, v.target)
    put(out, 42, v.lens)
    put(out, 43, v.frontClip)
    put(out, 44, v.backClip)
    put(out, 50, v.twist)
    put(out, 71, v.mode)
    put(out, 281, v.renderMode)
    put(out, 72, v.hasUcs ?? (v.axes ? 1 : undefined))
    writeAxes(out, v.axes)
    put(out, 73, v.plottable)
    put(out, 332, v.background)
    put(out, 334, v.liveSection)
    put(out, 348, v.visualStyle)
    put(out, 361, v.sun)
  } else {
    out.push(...point(10, v.origin), ...point(11, v.xAxis), ...point(12, v.yAxis))
    put(out, 79, v.orthographic)
    put(out, 146, v.elevation)
    put(out, 346, v.baseHandle)
    for (const item of v.origins ?? []) out.push(tag(71, whole(item.type, 1, 6)), ...point(13, item.origin))
  }
  for (const x of v.xdata ?? []) {
    out.push(tag(1001, x.application))
    for (const g of x.groups) {
      if (g.code < 1000 || g.code > 1071) throw new RangeError('Invalid DXF view extended group')
      out.push({ ...g })
    }
  }
  return out
}

export function dxfViewportScale(v: DxfViewport): number {
  const h = v.legacy?.viewHeight ?? v.viewHeight
  if (h === undefined) throw new RangeError('Missing DXF viewport model height')
  return positive(v.height) / positive(h)
}

/** Orthographic world to paper XY. The third coordinate is signed model depth from the view target. */
export function dxfViewportTransform(v: DxfViewport): DxfTransform {
  const view = v.legacy ?? v
  if ((v.legacy?.mode ?? v.flags ?? 0) & 1) throw new RangeError('Perspective viewport requires projective mapping')
  const scale = dxfViewportScale(v)
  const [cx, cy] = view.viewCenter ?? [0, 0]
  const angle = v.legacy?.twistRadians ?? (v.twist ?? 0) * Math.PI / 180
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale
  const plane: DxfTransform = [c, -s, 0, v.center[0] - scale * cx, s, c, 0, v.center[1] - scale * cy, 0, 0, 1, 0]
  const [a, b, d, , e, f, g, , h, i, j] = dxfOcsTransform(view.direction ?? [0, 0, 1])
  const inverse: DxfTransform = [a, e, h, 0, b, f, i, 0, d, g, j, 0]
  const [x, y, z] = dxfTransformPoint(inverse, view.target ?? [0, 0, 0])
  return composeDxfTransforms(plane, [a, e, h, -x, b, f, i, -y, d, g, j, -z])
}

export interface DxfViewportLinks {
  frozenLayers: DxfRecord[]
  clip?: DxfRecord
  missing: string[]
}
/** Resolve frozen layers by handle or legacy name, and the nonrectangular boundary. */
export function dxfViewportLinks(doc: DxfDocument, v: DxfViewport): DxfViewportLinks {
  const frozenLayers: DxfRecord[] = [], missing: string[] = []
  const byId = new Map<string, DxfRecord>(), byName = new Map<string, DxfRecord>()
  for (const r of dxfRecords(doc, 'TABLES')) {
    if (r.type !== 'LAYER') continue
    const name = dxfValue(r, 2), key = dxfValue(r, 5)
    if (typeof name === 'string') byName.set(name.toUpperCase(), r)
    if (typeof key === 'string') byId.set(normalize(key), r)
  }
  for (const name of v.legacy?.frozenLayerNames ?? []) {
    const layer = byName.get(name.toUpperCase())
    if (layer) frozenLayers.push(layer)
    else missing.push(name)
  }
  for (const key of v.frozenLayers ?? []) {
    const layer = byId.get(normalize(key))
    if (layer) frozenLayers.push(layer)
    else missing.push(key)
  }
  let clip: DxfRecord | undefined
  if (v.clipHandle) {
    const key = normalize(v.clipHandle)
    for (const section of ['ENTITIES', 'BLOCKS']) {
      for (const r of dxfRecords(doc, section)) {
        const value = dxfValue(r, 5)
        if (typeof value === 'string' && normalize(value) === key) {
          if (clip) throw new SyntaxError('Duplicate DXF viewport clip handle')
          clip = r
        }
      }
    }
    if (!clip) missing.push(v.clipHandle)
  }
  return { frozenLayers, clip, missing }
}
function normalize(s: string): string {
  return s.toUpperCase().replace(/^0+(?=.)/, '')
}

export interface DxfViewportPlacement {
  record: DxfRecord
  viewport: DxfViewport
  block?: string
  layout?: string
  paperSpace: boolean
}

/** Collect active and inactive paper-space viewports, including named sheet blocks. */
export function dxfViewports(doc: DxfDocument): DxfViewportPlacement[] {
  const owners = new Map<string, string>(), layouts = new Map<string, string>()
  for (const r of dxfRecords(doc, 'TABLES')) {
    if (r.type !== 'BLOCK_RECORD') continue
    const key = dxfValue(r, 5), name = dxfValue(r, 2)
    if (typeof key === 'string' && typeof name === 'string') owners.set(normalize(key), name)
  }
  for (const r of dxfRecords(doc, 'OBJECTS')) {
    if (r.type !== 'LAYOUT') continue
    const g = annotationBody(r, 'AcDbLayout')
    const key = textAt(g, 330), name = textAt(g, 1)
    if (key && name) layouts.set(normalize(key), name)
  }
  const result: DxfViewportPlacement[] = []
  for (const section of ['BLOCKS', 'ENTITIES']) {
    let current: string | undefined
    for (const r of dxfRecords(doc, section)) {
      if (r.type === 'BLOCK') current = textAt(r.groups, 2)
      if (r.type === 'ENDBLK') current = undefined
      if (r.type !== 'VIEWPORT') continue
      let owner: string | undefined, depth = 0
      for (const g of r.groups) {
        if (g.code === 100) break
        if (g.code === 102 && typeof g.value === 'string') {
          if (g.value.startsWith('{')) depth++
          else if (g.value.endsWith('}')) depth--
        }
        if (!depth && g.code === 330 && typeof g.value === 'string') owner = normalize(g.value)
      }
      const block = (owner ? owners.get(owner) : undefined) ?? current
      const layout = (owner ? layouts.get(owner) : undefined) ?? textAt(r.groups, 410)
      const paperSpace = dxfValue(r, 67) === 1 || !!(block && /^\*PAPER_SPACE\d*$/i.test(block))
      result.push({ record: r, viewport: dxfViewport(r), block, layout, paperSpace })
    }
  }
  return result
}
