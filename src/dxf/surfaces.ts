import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { Fields, point, tag, whole } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { writeApplications } from './symbols.js'
import { modelerStorage, storageFields, type DxfModelerStorage } from './modeler.js'

/** Preserve the profile's declared length, including the encoding of existing non-byte-aligned data. */
export interface DxfSurfaceProfile {
  idCode: 90 | 91 | 92 | 93
  classId: number
  size: number
  chunks: readonly Uint8Array[]
}
export interface DxfSweepOptions {
  draftAngle: number
  draftStart: number
  draftEnd: number
  twist: number
  scale: number
  alignAngle: number
  sweepTransform?: readonly number[]
  pathTransform?: readonly number[]
  solid: boolean
  alignment: number
  option71?: number
  alignStart: boolean
  bank: boolean
  basePointSet: boolean
  sweepComputed: boolean
  pathComputed: boolean
  reference: DxfPoint
}
export interface DxfLoftOptions {
  profiles: readonly DxfSurfaceProfile[]
  normalType: number
  startAngle: number
  endAngle: number
  startMagnitude: number
  endMagnitude: number
  arcLength: boolean
  noTwist: boolean
  alignDirection: boolean
  simple: boolean
  closed: boolean
  solid: boolean
  ruled: boolean
  virtualGuide: boolean
}
export type DxfSurface = DxfModelerStorage & {
  uIsolines: number
  vIsolines: number
  xdata?: readonly DxfExtendedData[]
} & (
    | { type: 'SURFACE' | 'PLANESURFACE' }
    | { type: 'EXTRUDEDSURFACE'; profile: DxfSurfaceProfile; vector: DxfPoint; transform?: readonly number[]; sweep: DxfSweepOptions }
    | { type: 'SWEPTSURFACE'; profile: DxfSurfaceProfile; path: DxfSurfaceProfile; transform?: readonly number[]; pathMatrix?: readonly number[]; sweep: DxfSweepOptions }
    | { type: 'LOFTEDSURFACE'; transform?: readonly number[]; loft: DxfLoftOptions }
    | {
      type: 'REVOLVEDSURFACE'; profile: DxfSurfaceProfile; axisPoint: DxfPoint; axisVector: DxfPoint; angle: number; startAngle: number; transform?: readonly number[]
      draftAngle: number; draftStart: number; draftEnd: number; twist: number; solid: boolean; closeToAxis: boolean
    }
  )
function flag(f: Fields, code: number) {
  const value = f.take(code)
  if (typeof value !== 'boolean') throw new SyntaxError('Invalid DXF surface flag')
  return value
}
function matrix(f: Fields, code: number) {
  if (!f.is(code)) return
  const values: number[] = []
  for (let i = 0; i < 16; i++)values.push(f.number(code))
  return values
}
function writeMatrix(g: DxfGroup[], code: number, values: readonly number[] | undefined) {
  if (values === undefined) return
  if (values.length !== 16) throw new RangeError('Expected a DXF 4x4 surface matrix')
  for (const n of values) g.push(tag(code, n))
}
function validateProfile(p: DxfSurfaceProfile) {
  whole(p.idCode, 90, 93)
  whole(p.size, 0, 0x7fffffff)
  let length = 0
  for (const bytes of p.chunks) {
    if (!(bytes instanceof Uint8Array) || bytes.length > 127) throw new RangeError('Invalid DXF profile chunk')
    length += bytes.length
  }
  // Profiles occur with a bit length and an extra terminal byte on exact byte boundaries.
  if (length !== p.size && length !== Math.ceil(p.size / 8) && length !== Math.floor(p.size / 8) + 1)
    throw new RangeError('Incorrect DXF profile length')
}
export function profile(f: Fields, idCode: 90 | 91 | 92 | 93): DxfSurfaceProfile {
  const classId = f.number(idCode), size = f.number(90), chunks: Uint8Array[] = []
  while (f.is(310)) {
    const bytes = f.take(310)
    if (!(bytes instanceof Uint8Array)) throw new SyntaxError('Invalid DXF profile binary group')
    chunks.push(bytes)
  }
  const p = { idCode, classId, size, chunks }
  validateProfile(p)
  return p
}
export function writeProfile(g: DxfGroup[], p: DxfSurfaceProfile, codes: readonly number[]) {
  validateProfile(p)
  if (!codes.includes(p.idCode)) throw new RangeError('Invalid DXF profile ID code')
  g.push(tag(p.idCode, p.classId), tag(90, p.size))
  for (const bytes of p.chunks) g.push(tag(310, new Uint8Array(bytes)))
}
export function readSweep(f: Fields): DxfSweepOptions {
  return {
    draftAngle: f.number(42), draftStart: f.number(43), draftEnd: f.number(44), twist: f.number(45), scale: f.number(48), alignAngle: f.number(49),
    sweepTransform: matrix(f, 46), pathTransform: matrix(f, 47), solid: flag(f, 290), alignment: f.number(70),
    option71: f.is(71) ? f.number(71) : undefined, alignStart: flag(f, 292), bank: flag(f, 293), basePointSet: flag(f, 294), sweepComputed: flag(f, 295),
    pathComputed: flag(f, 296), reference: f.point(11)
  }
}
export function writeSweep(g: DxfGroup[], s: DxfSweepOptions) {
  g.push(tag(42, s.draftAngle), tag(43, s.draftStart), tag(44, s.draftEnd), tag(45, s.twist), tag(48, s.scale), tag(49, s.alignAngle))
  writeMatrix(g, 46, s.sweepTransform)
  writeMatrix(g, 47, s.pathTransform)
  g.push(tag(290, s.solid), tag(70, whole(s.alignment, 0, 3)))
  if (s.option71 !== undefined) g.push(tag(71, s.option71))
  g.push(tag(292, s.alignStart), tag(293, s.bank), tag(294, s.basePointSet), tag(295, s.sweepComputed), tag(296, s.pathComputed), ...point(11, s.reference))
}
function readLoft(f: Fields): DxfLoftOptions {
  const profiles: DxfSurfaceProfile[] = []
  while (f.is(90) || f.is(91) || f.is(92)) profiles.push(profile(f, f.is(90) ? 90 : f.is(91) ? 91 : 92))
  return {
    profiles, normalType: f.number(70), startAngle: f.number(41), endAngle: f.number(42), startMagnitude: f.number(43), endMagnitude: f.number(44),
    arcLength: flag(f, 290), noTwist: flag(f, 291), alignDirection: flag(f, 292), simple: flag(f, 293), closed: flag(f, 294), solid: flag(f, 295),
    ruled: flag(f, 296), virtualGuide: flag(f, 297)
  }
}
function writeLoft(g: DxfGroup[], l: DxfLoftOptions) {
  for (const p of l.profiles) writeProfile(g, p, [90, 91, 92])
  g.push(tag(70, l.normalType), tag(41, l.startAngle), tag(42, l.endAngle), tag(43, l.startMagnitude), tag(44, l.endMagnitude),
    tag(290, l.arcLength), tag(291, l.noTwist), tag(292, l.alignDirection), tag(293, l.simple), tag(294, l.closed), tag(295, l.solid), tag(296, l.ruled), tag(297, l.virtualGuide))
}

const subclasses: Record<DxfSurface['type'], string> = {
  SURFACE: '', PLANESURFACE: '', EXTRUDEDSURFACE: 'AcDbExtrudedSurface', LOFTEDSURFACE: 'AcDbLoftedSurface',
  REVOLVEDSURFACE: 'AcDbRevolvedSurface', SWEPTSURFACE: 'AcDbSweptSurface'
}
export function isSurface(type: string): type is DxfSurface['type'] {
  return Object.prototype.hasOwnProperty.call(subclasses, type)
}
export function dxfSurface(r: DxfRecord): DxfSurface {
  const type = r.type
  if (!isSurface(type)) throw new RangeError('Expected DXF surface')
  const common = new Fields(r, 'AcDbSurface'), xdata = dxfXData(r)
  const base = { ...modelerStorage(r), uIsolines: common.number(71), vIsolines: common.number(72), ...xdata.length ? { xdata } : {} }
  common.end()
  if (type === 'SURFACE' || type === 'PLANESURFACE') return { ...base, type }
  const f = new Fields(r, subclasses[type])
  let value: DxfSurface
  switch (type) {
    case 'EXTRUDEDSURFACE':
      value = { ...base, type, profile: profile(f, 90), vector: f.point(10), transform: matrix(f, 40), sweep: readSweep(f) }
      break
    case 'SWEPTSURFACE':
      value = { ...base, type, profile: profile(f, 90), path: profile(f, f.is(91) ? 91 : 90), transform: matrix(f, 40), pathMatrix: matrix(f, 41), sweep: readSweep(f) }
      break
    case 'LOFTEDSURFACE':
      value = { ...base, type, transform: matrix(f, 40), loft: readLoft(f) }
      break
    case 'REVOLVEDSURFACE':
      value = {
        ...base, type, profile: profile(f, 90), axisPoint: f.point(10), axisVector: f.point(11), angle: f.number(40), startAngle: f.number(41),
        transform: matrix(f, 42), draftAngle: f.number(43), draftStart: f.number(44), draftEnd: f.number(45), twist: f.number(46), solid: flag(f, 290), closeToAxis: flag(f, 291)
      }
      break
  }
  f.end()
  return value
}

export function dxfSurfaceFields(v: DxfSurface): DxfGroup[] {
  if (!isSurface(v.type)) throw new RangeError('Expected DXF surface')
  const g = storageFields(v)
  g.push(tag(100, 'AcDbSurface'), tag(71, whole(v.uIsolines, 0, 32767)), tag(72, whole(v.vIsolines, 0, 32767)))
  const name = subclasses[v.type]
  if (name) g.push(tag(100, name))
  switch (v.type) {
    case 'EXTRUDEDSURFACE':
      writeProfile(g, v.profile, [90])
      g.push(...point(10, v.vector))
      writeMatrix(g, 40, v.transform)
      writeSweep(g, v.sweep)
      break
    case 'SWEPTSURFACE':
      writeProfile(g, v.profile, [90])
      writeProfile(g, v.path, [90, 91])
      writeMatrix(g, 40, v.transform)
      writeMatrix(g, 41, v.pathMatrix)
      writeSweep(g, v.sweep)
      break
    case 'LOFTEDSURFACE':
      writeMatrix(g, 40, v.transform)
      writeLoft(g, v.loft)
      break
    case 'REVOLVEDSURFACE':
      writeProfile(g, v.profile, [90])
      g.push(...point(10, v.axisPoint), ...point(11, v.axisVector), tag(40, v.angle), tag(41, v.startAngle))
      writeMatrix(g, 42, v.transform)
      g.push(tag(43, v.draftAngle), tag(44, v.draftStart), tag(45, v.draftEnd), tag(46, v.twist), tag(290, v.solid), tag(291, v.closeToAxis))
      break
  }
  writeApplications(g, v.xdata)
  for (const field of g) check(field, dxfValueType(field.code)!, 'surface')
  return g
}

/** Matrices are stored row by row. An omitted transform denotes identity. */
export function dxfSurfacePoint(m: readonly number[] | undefined, p: DxfPoint): [number, number, number] {
  const [x, y, z = 0] = p
  if (m === undefined) return [x, y, z]
  if (m.length !== 16 || !m.every(Number.isFinite)) throw new RangeError('Invalid DXF surface transform')
  const row = (i: number) => m[i]! * x + m[i + 1]! * y + m[i + 2]! * z + m[i + 3]!
  const w = row(12)
  if (!w) throw new RangeError('DXF surface point at infinity')
  return [row(0) / w, row(4) / w, row(8) / w]
}
