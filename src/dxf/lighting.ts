import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { Fields, tag, point, whole } from './fields.js'
import { annotationBody, coordinates, requiredNumber, numberAt, textAt, put } from './annotation-fields.js'
import { requiredText, writeApplications } from './symbols.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { objectId } from './namedobjects.js'

export interface DxfLight {
  type: 'LIGHT'
  version: number
  name: string
  kind: 1 | 2 | 3
  enabled: boolean
  legacyColor?: number
  colorIndex?: number
  lightColor?: number
  colorName?: string
  plotGlyph: boolean
  intensity: number
  position: DxfPoint
  target: DxfPoint
  attenuation: 0 | 1 | 2
  useLimits: boolean
  startLimit: number
  endLimit: number
  hotspot: number
  falloff: number
  shadows: boolean
  shadowType: 0 | 1 | 2
  mapSize: number
  softness: number
  xdata?: readonly DxfExtendedData[]
}
export interface DxfSun {
  version: number
  enabled: boolean
  colorIndex: number
  lightColor?: number
  colorName?: string
  intensity: number
  shadows: boolean
  julianDay: number
  /** Group 92 in the source time unit. */
  time: number
  daylightSaving: boolean
  shadowType: 0 | 1 | 2
  mapSize: number
  softness: number
  xdata?: readonly DxfExtendedData[]
}

function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new SyntaxError('Expected DXF lighting flag')
  return value
}
function state(g: DxfGroup[], code: number) {
  return flag(g.find(v => v.code === code)?.value)
}
function energy(n: number) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Invalid DXF light intensity')
  return n
}
function shadow(g: DxfGroup[], kind: number, size: number) {
  return {
    shadows: state(g, kind === 70 ? 291 : 293), shadowType: whole(requiredNumber(g, kind), 0, 2) as 0 | 1 | 2,
    mapSize: requiredNumber(g, size), softness: requiredNumber(g, 280)
  }
}
function colors(g: DxfGroup[]) {
  return { lightColor: numberAt(g, 421), colorName: textAt(g, 431) }
}
function emitColors(g: DxfGroup[], v: DxfLight | DxfSun) {
  put(g, 63, v.colorIndex)
  if (v.lightColor !== undefined) g.push(tag(421, whole(v.lightColor, 0, 0xffffff)))
  put(g, 431, v.colorName)
}
function emitShadow(g: DxfGroup[], v: DxfLight | DxfSun, kind: number, size: number) {
  g.push(tag(kind, whole(v.shadowType, 0, 2)), tag(size, whole(v.mapSize, 0, size === 71 ? 32767 : 2147483647)), tag(280, whole(v.softness, 0, 255)))
  writeApplications(g, v.xdata)
  return g
}

export function dxfLight(r: DxfRecord): DxfLight {
  if (r.type !== 'LIGHT') throw new RangeError('Expected DXF LIGHT')
  const g = annotationBody(r, 'AcDbLight')
  const versions = g.filter(v => v.code === 90)
  if (versions.length > 2) throw new SyntaxError('Unexpected DXF light version fields')
  return {
    type: 'LIGHT', version: requiredNumber(g, 90), name: requiredText(g, 1), kind: whole(requiredNumber(g, 70), 1, 3) as 1 | 2 | 3,
    enabled: state(g, 290), legacyColor: numberAt(versions.slice(1), 90), colorIndex: numberAt(g, 63), ...colors(g),
    plotGlyph: state(g, 291), intensity: energy(requiredNumber(g, 40)), position: coordinates(g, 10), target: coordinates(g, 11),
    attenuation: whole(requiredNumber(g, 72), 0, 2) as 0 | 1 | 2, useLimits: state(g, 292), startLimit: requiredNumber(g, 41), endLimit: requiredNumber(g, 42),
    hotspot: requiredNumber(g, 50), falloff: requiredNumber(g, 51), ...shadow(g, 73, 91), xdata: dxfXData(r)
  }
}

export function dxfLightFields(v: DxfLight): DxfGroup[] {
  const g = [tag(100, 'AcDbLight'), tag(90, v.version), tag(1, v.name), tag(70, whole(v.kind, 1, 3)), tag(290, v.enabled)]
  put(g, 90, v.legacyColor)
  emitColors(g, v)
  g.push(tag(291, v.plotGlyph), tag(40, energy(v.intensity)), ...point(10, v.position), ...point(11, v.target),
    tag(72, whole(v.attenuation, 0, 2)), tag(292, v.useLimits), tag(41, v.startLimit), tag(42, v.endLimit),
    tag(50, v.hotspot), tag(51, v.falloff), tag(293, v.shadows))
  return emitShadow(g, v, 73, 91)
}

export function dxfSun(r: DxfRecord): DxfSun {
  if (r.type !== 'SUN') throw new RangeError('Expected DXF SUN')
  const g = annotationBody(r, 'AcDbSun')
  return {
    version: requiredNumber(g, 90), enabled: state(g, 290), colorIndex: requiredNumber(g, 63), ...colors(g),
    intensity: energy(requiredNumber(g, 40)), ...shadow(g, 70, 71), julianDay: requiredNumber(g, 91),
    time: requiredNumber(g, 92), daylightSaving: state(g, 292), xdata: dxfXData(r)
  }
}

export function dxfSunFields(v: DxfSun): DxfGroup[] {
  const g = [tag(100, 'AcDbSun'), tag(90, v.version), tag(290, v.enabled)]
  emitColors(g, v)
  g.push(tag(40, energy(v.intensity)), tag(291, v.shadows), tag(91, v.julianDay), tag(92, v.time), tag(292, v.daylightSaving))
  return emitShadow(g, v, 70, 71)
}

export function dxfSunSeconds(v: DxfSun, unit: 'seconds' | 'milliseconds'): number {
  if (unit === 'seconds') return whole(v.time, 0, 86399)
  if (unit === 'milliseconds') return whole(v.time, 0, 86399999) / 1000
  throw new RangeError('Expected a DXF sun time unit')
}

export interface DxfLightList {
  version: number
  lights: readonly { handle: string; name: string }[]
  xdata?: readonly DxfExtendedData[]
}

export function dxfLightList(r: DxfRecord): DxfLightList {
  if (r.type !== 'LIGHTLIST') throw new RangeError('Expected DXF LIGHTLIST')
  const f = new Fields(r, 'AcDbLightList')
  const version = f.number(90), count = f.count(90), lights = []
  for (let i = 0; i < count; i++) {
    const handle = f.text(5)
    objectId(handle)
    lights.push({ handle, name: f.text(1) })
  }
  f.end()
  return { version, lights, xdata: dxfXData(r) }
}

export function dxfLightListFields(v: DxfLightList): DxfGroup[] {
  const g = [tag(100, 'AcDbLightList'), tag(90, v.version), tag(90, v.lights.length)]
  for (const l of v.lights) {
    objectId(l.handle)
    g.push(tag(5, l.handle), tag(1, l.name))
  }
  writeApplications(g, v.xdata)
  return g
}

export function dxfResolveLightList(v: DxfLightList, index: ReadonlyMap<string, DxfRecord>): { handle: string; name: string; status: 'missing' | 'wrongType' | 'nameMismatch' | 'ok'; record?: DxfRecord }[] {
  return v.lights.map(entry => {
    const record = index.get(objectId(entry.handle))
    if (!record) return { ...entry, status: 'missing' }
    if (record.type !== 'LIGHT') return { ...entry, status: 'wrongType', record }
    return { ...entry, status: dxfLight(record).name === entry.name ? 'ok' : 'nameMismatch', record }
  })
}

export interface DxfSunStudy {
  version: number
  name: string
  description: string
  outputType: number
  sheetSet?: { name: string; useSubset: boolean; subset: string }
  selectDates: boolean
  dates: readonly { julianDay: number; seconds: number }[]
  selectRange: boolean
  range?: { start: number; end: number; interval: number }
  hours: readonly boolean[]
  pageSetup: string
  view: string
  visualStyle: string
  shadePlot: number
  viewportsPerPage: number
  rows: number
  columns: number
  spacing: number
  lockViewports: boolean
  labelViewports: boolean
  textStyle: string
  xdata?: readonly DxfExtendedData[]
}
function pointer(id: string) {
  objectId(id)
  return id
}
function studyRange(v: DxfSunStudy) {
  if (v.selectRange && !v.range) throw new RangeError('Missing DXF sun study range')
  if (v.range) {
    whole(v.range.start, 0, 86400)
    whole(v.range.end, 0, 86400)
    whole(v.range.interval, v.selectRange ? 1 : 0, 2147483647)
  }
}
export function dxfSunStudy(r: DxfRecord): DxfSunStudy {
  if (r.type !== 'SUNSTUDY') throw new RangeError('Expected DXF SUNSTUDY')
  const f = new Fields(r, 'AcDbSunStudy')
  const version = f.number(90), name = f.text(1), description = f.text(2), outputType = f.number(70)
  const sheetSet = f.is(3) ? { name: f.text(3), useSubset: flag(f.take(290)), subset: f.text(4) } : undefined
  const selectDates = flag(f.take(291)), count = f.count(91), dates = []
  for (let i = 0; i < count; i++)dates.push({ julianDay: f.number(90), seconds: whole(f.number(90), 0, 86399) })
  const selectRange = flag(f.take(292))
  const range = f.is(93) ? { start: f.number(93), end: f.number(94), interval: f.number(95) } : undefined
  const length = f.count(73), hours = []
  for (let i = 0; i < length; i++)hours.push(flag(f.take(290)))
  const v = {
    version, name, description, outputType, sheetSet, selectDates, dates, selectRange, range, hours,
    pageSetup: pointer(f.text(340)), view: pointer(f.text(341)), visualStyle: pointer(f.text(342)),
    shadePlot: f.number(74), viewportsPerPage: f.number(75), rows: f.number(76), columns: f.number(77), spacing: f.number(40),
    lockViewports: flag(f.take(293)), labelViewports: flag(f.take(294)), textStyle: pointer(f.text(343)), xdata: dxfXData(r)
  }
  f.end()
  studyRange(v)
  return v
}
export function dxfSunStudyFields(v: DxfSunStudy): DxfGroup[] {
  studyRange(v)
  const g = [tag(100, 'AcDbSunStudy'), tag(90, v.version), tag(1, v.name), tag(2, v.description), tag(70, v.outputType)]
  if (v.sheetSet) g.push(tag(3, v.sheetSet.name), tag(290, v.sheetSet.useSubset), tag(4, v.sheetSet.subset))
  g.push(tag(291, v.selectDates), tag(91, v.dates.length))
  for (const d of v.dates) g.push(tag(90, d.julianDay), tag(90, whole(d.seconds, 0, 86399)))
  g.push(tag(292, v.selectRange))
  if (v.range) g.push(tag(93, v.range.start), tag(94, v.range.end), tag(95, v.range.interval))
  g.push(tag(73, whole(v.hours.length, 0, 32767)))
  for (const hour of v.hours) g.push(tag(290, flag(hour)))
  g.push(tag(340, pointer(v.pageSetup)), tag(341, pointer(v.view)), tag(342, pointer(v.visualStyle)),
    tag(74, v.shadePlot), tag(75, v.viewportsPerPage), tag(76, v.rows), tag(77, v.columns), tag(40, v.spacing),
    tag(293, v.lockViewports), tag(294, v.labelViewports), tag(343, pointer(v.textStyle)))
  writeApplications(g, v.xdata)
  return g
}
