import type { DxfPoint } from './entities.js'
import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { Fields, point, tag, whole } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { objectId } from './namedobjects.js'
import { writeApplications } from './symbols.js'

export interface DxfSectionColor {
  code: 62 | 63
  index: number
  detail?: string
  rgb?: number
  name?: string
}
export interface DxfSectionPlane {
  state: number
  flags: number
  name: string
  vertical: DxfPoint
  top: number
  bottom: number
  transparency: number
  indicator: DxfSectionColor
  vertices: readonly DxfPoint[]
  back: readonly DxfPoint[]
  settings: string
  xdata?: readonly DxfExtendedData[]
}
export interface DxfSectionGeometry {
  sectionType: number
  kind: number
  flags: number
  color: DxfSectionColor
  layer: string
  lineType: string
  lineTypeScale: number
  plotStyle: string
  lineWeight: number
  faceTransparency: number
  edgeTransparency: number
  hatchType: number
  hatchName: string
  angle: number
  scale: number
  spacing: number
  endMarker: 'SectionGeometrySettings' | 'SectionGeometrySettingsEnd'
}
export interface DxfSectionGeneration {
  sectionType: number
  options: number
  sources: readonly string[]
  destination: string
  file: string
  geometry: readonly DxfSectionGeometry[]
}
export interface DxfSectionSettings {
  current: number
  generations: readonly DxfSectionGeneration[]
  xdata?: readonly DxfExtendedData[]
}
export interface DxfSectionManager {
  fullUpdate: boolean
  members: readonly string[]
  xdata?: readonly DxfExtendedData[]
}
export interface DxfSectionLine {
  type: 'SECTIONLINE'
  viewVersion: number
  style: string
  scale: number
  view: string
  viewCode: number
  symbolVersion: number
  flags: number
  vertices: readonly { point: DxfPoint; bulge: number; label: string; offset: DxfPoint; flag: number }[]
  xdata?: readonly DxfExtendedData[]
}

function extra(r: DxfRecord) {
  const xdata = dxfXData(r)
  return xdata.length ? { xdata } : {}
}
function finish(g: DxfGroup[], value: { xdata?: readonly DxfExtendedData[] }) {
  writeApplications(g, value.xdata)
  for (const item of g) check(item, dxfValueType(item.code)!, 'section data')
  return g
}
function readColor(f: Fields): DxfSectionColor {
  const code = f.is(62) ? 62 : 63
  const color: DxfSectionColor = { code, index: f.number(code) }
  if (f.is(411)) color.detail = f.text(411)
  const offset = code - 62
  if (f.is(420 + offset)) color.rgb = f.number(420 + offset)
  if (f.is(430 + offset)) color.name = f.text(430 + offset)
  return color
}
function colorFields(g: DxfGroup[], c: DxfSectionColor) {
  const offset = whole(c.code, 62, 63) - 62
  g.push(tag(c.code, whole(c.index, 0, 257)))
  if (c.detail !== undefined) g.push(tag(411, c.detail))
  if (c.rgb !== undefined) g.push(tag(420 + offset, whole(c.rgb, 0, 0xffffff)))
  if (c.name !== undefined) g.push(tag(430 + offset, c.name))
}
function refs(ids: readonly string[]) {
  const seen = new Set<string>()
  for (const id of ids) {
    const key = objectId(id)
    if (key === '0' || seen.has(key)) throw new RangeError('Null or duplicate DXF section pointer')
    seen.add(key)
  }
}
function points(f: Fields, count: number, code: number) {
  const result: DxfPoint[] = []
  for (let i = 0; i < count; i++)result.push(f.point(code))
  return result
}
export function dxfSectionPlane(r: DxfRecord): DxfSectionPlane {
  if (r.type !== 'SECTIONOBJECT') throw new RangeError('Expected DXF SECTIONOBJECT')
  const f = new Fields(r, 'AcDbSection')
  const state = f.number(90), flags = f.number(91), name = f.text(1), vertical = f.point(10)
  const top = f.number(40), bottom = f.number(41), transparency = f.number(70), indicator = readColor(f)
  const vertices = points(f, f.count(92), 11), back = points(f, f.count(93), 12), settings = f.text(360)
  f.end()
  objectId(settings)
  return { state, flags, name, vertical, top, bottom, transparency, indicator, vertices, back, settings, ...extra(r) }
}
export function dxfSectionPlaneFields(v: DxfSectionPlane): DxfGroup[] {
  if (!v.name.trim() || v.vertices.length < 2 || !Math.hypot(v.vertical[0], v.vertical[1], v.vertical[2] ?? 0)) throw new RangeError('Invalid DXF section plane')
  objectId(v.settings)
  const out = [tag(100, 'AcDbSection'), tag(90, v.state), tag(91, v.flags), tag(1, v.name), ...point(10, v.vertical),
  tag(40, v.top), tag(41, v.bottom), tag(70, whole(v.transparency, 0, 100))]
  colorFields(out, v.indicator)
  out.push(tag(92, v.vertices.length))
  for (const p of v.vertices) out.push(...point(11, p))
  out.push(tag(93, v.back.length))
  for (const p of v.back) out.push(...point(12, p))
  out.push(tag(360, v.settings))
  return finish(out, v)
}
export function dxfSectionManager(r: DxfRecord): DxfSectionManager {
  if (r.type !== 'SECTION_MANAGER' && r.type !== 'SECTIONMANAGER') throw new RangeError('Expected DXF section manager')
  const f = new Fields(r, 'AcDbSectionManager'), fullUpdate = f.flag(70), count = f.count(90), members: string[] = []
  for (let i = 0; i < count; i++)members.push(f.text(330))
  f.end()
  refs(members)
  return { fullUpdate, members, ...extra(r) }
}
export function dxfSectionManagerFields(v: DxfSectionManager): DxfGroup[] {
  refs(v.members)
  const out = [tag(100, 'AcDbSectionManager'), tag(70, whole(Number(v.fullUpdate), 0, 1)), tag(90, v.members.length)]
  for (const id of v.members) out.push(tag(330, id))
  return finish(out, v)
}

function readGeometry(f: Fields): DxfSectionGeometry {
  f.marker(2, 'SectionGeometrySettings')
  const sectionType = f.number(90), kind = f.number(91), flags = f.number(92), color = readColor(f)
  const layer = f.text(8), lineType = f.text(6), lineTypeScale = f.number(40), plotStyle = f.text(1), lineWeight = f.number(370)
  const faceTransparency = f.number(70), edgeTransparency = f.number(71), hatchType = f.number(72), hatchName = f.text(2)
  const angle = f.number(41), scale = f.number(42), spacing = f.number(43), endMarker = f.text(3)
  if (endMarker !== 'SectionGeometrySettings' && endMarker !== 'SectionGeometrySettingsEnd') throw new SyntaxError('Invalid DXF section geometry terminator')
  return { sectionType, kind, flags, color, layer, lineType, lineTypeScale, plotStyle, lineWeight, faceTransparency, edgeTransparency, hatchType, hatchName, angle, scale, spacing, endMarker }
}
export function dxfSectionSettings(r: DxfRecord): DxfSectionSettings {
  if (r.type !== 'SECTION_SETTINGS' && r.type !== 'SECTIONSETTINGS') throw new RangeError('Expected DXF section settings')
  const f = new Fields(r, 'AcDbSectionSettings'), current = f.number(90), count = f.count(91), generations: DxfSectionGeneration[] = []
  for (let i = 0; i < count; i++) {
    f.marker(1, 'SectionTypeSettings')
    const sectionType = f.number(90), options = f.number(91), n = f.count(92), sources: string[] = []
    for (let j = 0; j < n; j++)sources.push(f.text(330))
    const destination = f.text(331), file = f.text(1), m = f.count(93), geometry: DxfSectionGeometry[] = []
    for (let j = 0; j < m; j++)geometry.push(readGeometry(f))
    f.marker(3, 'SectionTypeSettingsEnd')
    refs(sources)
    objectId(destination)
    generations.push({ sectionType, options, sources, destination, file, geometry })
  }
  f.end()
  return { current, generations, ...extra(r) }
}
export function dxfSectionSettingsFields(v: DxfSectionSettings): DxfGroup[] {
  const out = [tag(100, 'AcDbSectionSettings'), tag(90, v.current), tag(91, v.generations.length)]
  for (const s of v.generations) {
    refs(s.sources)
    objectId(s.destination)
    out.push(tag(1, 'SectionTypeSettings'), tag(90, s.sectionType), tag(91, s.options), tag(92, s.sources.length))
    for (const id of s.sources) out.push(tag(330, id))
    out.push(tag(331, s.destination), tag(1, s.file), tag(93, s.geometry.length))
    for (const g of s.geometry) {
      if (g.endMarker !== 'SectionGeometrySettings' && g.endMarker !== 'SectionGeometrySettingsEnd') throw new RangeError('Invalid DXF section geometry terminator')
      out.push(tag(2, 'SectionGeometrySettings'), tag(90, g.sectionType), tag(91, g.kind), tag(92, g.flags))
      colorFields(out, g.color)
      out.push(tag(8, g.layer), tag(6, g.lineType), tag(40, g.lineTypeScale), tag(1, g.plotStyle), tag(370, g.lineWeight),
        tag(70, g.faceTransparency), tag(71, g.edgeTransparency), tag(72, g.hatchType), tag(2, g.hatchName),
        tag(41, g.angle), tag(42, g.scale), tag(43, g.spacing), tag(3, g.endMarker))
    }
    out.push(tag(3, 'SectionTypeSettingsEnd'))
  }
  return finish(out, v)
}

export function dxfSectionLine(r: DxfRecord): DxfSectionLine {
  if (r.type !== 'SECTIONLINE') throw new RangeError('Expected DXF SECTIONLINE')
  const viewFields = new Fields(r, 'AcDbViewSymbol')
  const viewVersion = viewFields.number(70), style = viewFields.text(340), scale = viewFields.number(40), view = viewFields.text(330), viewCode = viewFields.number(70)
  viewFields.end()
  objectId(style)
  objectId(view)
  const f = new Fields(r, 'AcDbSectionSymbol')
  const symbolVersion = f.number(70), points = f.count(90), flags = f.number(90), count = f.count(90)
  if (points !== count) throw new SyntaxError('Inconsistent DXF section line counts')
  const vertices: DxfSectionLine['vertices'][number][] = []
  for (let i = 0; i < count; i++)vertices.push({ point: f.point(10), bulge: f.number(40), label: f.text(1), offset: f.point(11), flag: f.number(280) })
  f.end()
  return { type: 'SECTIONLINE', viewVersion, style, scale, view, viewCode, symbolVersion, flags, vertices, ...extra(r) }
}
export function dxfSectionLineFields(v: DxfSectionLine): DxfGroup[] {
  if (v.vertices.length < 2) throw new RangeError('Expected at least two DXF section line vertices')
  objectId(v.style)
  objectId(v.view)
  const out = [tag(100, 'AcDbViewSymbol'), tag(70, v.viewVersion), tag(340, v.style), tag(40, v.scale), tag(330, v.view), tag(70, v.viewCode),
  tag(100, 'AcDbSectionSymbol'), tag(70, v.symbolVersion), tag(90, v.vertices.length), tag(90, v.flags), tag(90, v.vertices.length)]
  for (const p of v.vertices) out.push(...point(10, p.point), tag(40, p.bulge), tag(1, p.label), ...point(11, p.offset), tag(280, whole(p.flag, 0, 255)))
  return finish(out, v)
}
