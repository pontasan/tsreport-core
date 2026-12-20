import { coordinationDefinition, coordinationDefinitionFields, type DxfCoordinationDefinition } from './coordination.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, requiredNumber, textAt } from './annotation-fields.js'
import { tag, pair, point, whole, positive } from './fields.js'
import { dxfInsertTransform, type DxfTransform } from './coordinates.js'

export type DxfPixelPair = readonly [number, number]

export interface DxfRaster {
  type: 'IMAGE' | 'WIPEOUT'
  version?: number
  position: DxfPoint
  /** WCS displacement per pixel along the lower and left edges. */
  u: DxfPoint
  v: DxfPoint
  size: DxfPixelPair
  definitionKey?: string | readonly string[]
  definitionHandle?: string
  reactorHandle?: string
  flags?: number
  clipping?: boolean
  brightness?: number
  contrast?: number
  fade?: number
  clipInside?: boolean
  boundaryType?: 1 | 2
  boundary?: readonly DxfPixelPair[]
  subclass?: 'AcDbRasterImage' | 'AcDbWipeout'
}

export interface DxfUnderlay {
  type: 'PDFUNDERLAY' | 'DWFUNDERLAY' | 'DGNUNDERLAY'
  definitionKey?: string | readonly string[]
  definitionHandle?: string
  position: DxfPoint
  scale?: DxfPoint
  rotation?: number
  extrusion?: DxfPoint
  flags?: number
  contrast?: number
  fade?: number
  boundary?: readonly DxfPixelPair[]
}

export interface DxfImageDefinition {
  type: 'IMAGEDEF'
  file: string
  version?: number
  size: DxfPixelPair
  pixelSize: DxfPixelPair
  loaded: boolean
  units: number
}

export interface DxfUnderlayDefinition {
  type: 'PDFDEFINITION' | 'DWFDEFINITION' | 'DGNDEFINITION'
  file: string
  name: string
}

export interface DxfImageReactor {
  version: number
  imageHandle: string
}

export interface DxfRasterVariables {
  version?: number
  frame: boolean
  highQuality: boolean
  units: number
}

export interface DxfWipeoutVariables {
  version?: number
  frame: boolean
  subclass?: 'AcDbWipeoutVariables' | 'AcDbRasterVariables'
}

export function externalHandle(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{1,16}$/i.test(value)) throw new SyntaxError('Invalid DXF attachment handle')
  return value
}

function xy(g: readonly DxfGroup[], code: number): DxfPixelPair {
  return [requiredNumber(g, code), requiredNumber(g, code + 10)]
}

function polygon(g: readonly DxfGroup[], code: number): DxfPixelPair[] {
  const result: DxfPixelPair[] = []
  for (let i = 0; i < g.length; i++) {
    const x = g[i]!
    if (x.code === code + 10) throw new SyntaxError('Unpaired DXF clip coordinate')
    if (x.code !== code) continue
    const y = g[++i]
    if (y?.code !== code + 10 || typeof x.value !== 'number' || typeof y.value !== 'number') throw new SyntaxError('Incomplete DXF clip vertex')
    result.push([x.value, y.value])
  }
  return result
}

function bit(g: readonly DxfGroup[], code: number): boolean {
  return whole(requiredNumber(g, code), 0, 1) === 1
}

function validateRaster(r: DxfRaster, kind: number, count: number): void {
  positive(r.size[0])
  positive(r.size[1])
  if (kind === 1 ? count !== 2 : kind !== 2 || count < 3) throw new RangeError('Invalid DXF raster boundary')
  whole(r.brightness ?? 50, 0, 100)
  whole(r.contrast ?? 50, 0, 100)
  whole(r.fade ?? 0, 0, 100)
  if (r.type === 'IMAGE' && r.subclass === 'AcDbWipeout') throw new RangeError('Invalid DXF image subclass')
}

export function dxfRaster(record: DxfRecord): DxfRaster {
  const type = record.type
  if (type !== 'IMAGE' && type !== 'WIPEOUT') throw new RangeError('Expected DXF IMAGE or WIPEOUT')
  const subclass = type === 'WIPEOUT' && record.groups.some(g => g.code === 100 && g.value === 'AcDbWipeout') ? 'AcDbWipeout' : 'AcDbRasterImage'
  const g = annotationBody(record, subclass)
  const boundary = polygon(g, 14), boundaryType = requiredNumber(g, 71)
  if (requiredNumber(g, 91) !== boundary.length) throw new SyntaxError('DXF raster vertex count mismatch')
  if (boundaryType !== 1 && boundaryType !== 2) throw new SyntaxError('Invalid DXF raster boundary type')
  const clipInside = g.find(v => v.code === 290)?.value
  if (clipInside !== undefined && typeof clipInside !== 'boolean') throw new SyntaxError('Invalid DXF clip mode')
  const r: DxfRaster = {
    type, subclass, version: requiredNumber(g, 90), position: coordinates(g, 10), u: coordinates(g, 11), v: coordinates(g, 12),
    size: xy(g, 13), definitionHandle: externalHandle(textAt(g, 340)), reactorHandle: externalHandle(textAt(g, 360)),
    flags: requiredNumber(g, 70), clipping: bit(g, 280), brightness: numberAt(g, 281), contrast: numberAt(g, 282), fade: numberAt(g, 283),
    boundaryType, boundary, clipInside
  }
  validateRaster(r, boundaryType, boundary.length)
  return r
}

export function dxfRasterFields(r: DxfRaster): DxfGroup[] {
  const mask = r.type === 'WIPEOUT'
  const boundary = r.boundary ?? [[-0.5, -0.5], [r.size[0] - 0.5, r.size[1] - 0.5]]
  const kind = r.boundaryType ?? (boundary.length === 2 ? 1 : 2)
  validateRaster(r, kind, boundary.length)
  const clip = r.clipping ?? !!r.boundary
  const out = [tag(100, r.subclass ?? (mask ? 'AcDbWipeout' : 'AcDbRasterImage')), tag(90, r.version ?? 0),
  ...point(10, r.position), ...point(11, r.u), ...point(12, r.v), ...pair(13, r.size),
  tag(340, externalHandle(r.definitionHandle ?? (mask ? '0' : undefined))), tag(70, r.flags ?? (clip ? 7 : 3)), tag(280, clip ? 1 : 0),
  tag(281, r.brightness ?? 50), tag(282, r.contrast ?? 50), tag(283, r.fade ?? 0),
  tag(360, externalHandle(r.reactorHandle ?? (mask ? '0' : undefined))), tag(71, kind), tag(91, boundary.length)]
  for (const vertex of boundary) out.push(...pair(14, vertex))
  put(out, 290, r.clipInside)
  return out
}

/** DXF clip coordinates locate pixel centers at integer positions. */
export function dxfRasterPoint(r: DxfRaster, p: DxfPixelPair): [number, number, number] {
  const x = p[0] + 0.5, y = p[1] + 0.5
  return [r.position[0] + x * r.u[0] + y * r.v[0], r.position[1] + x * r.u[1] + y * r.v[1],
  (r.position[2] ?? 0) + x * (r.u[2] ?? 0) + y * (r.v[2] ?? 0)]
}

function validateUnderlay(r: DxfUnderlay): void {
  if (r.boundary?.length === 1) throw new RangeError('Incomplete DXF underlay boundary')
  if (r.scale?.some(v => v === 0)) throw new RangeError('Zero DXF underlay scale')
  whole(r.contrast ?? 100, 20, 100)
  whole(r.fade ?? 0, 0, 80)
}

export function dxfUnderlay(record: DxfRecord): DxfUnderlay {
  const type = record.type
  if (type !== 'PDFUNDERLAY' && type !== 'DWFUNDERLAY' && type !== 'DGNUNDERLAY') throw new RangeError('Expected DXF underlay')
  const g = annotationBody(record, 'AcDbUnderlayReference')
  const r: DxfUnderlay = {
    type, definitionHandle: externalHandle(textAt(g, 340)), position: coordinates(g, 10),
    scale: [numberAt(g, 41) ?? 1, numberAt(g, 42) ?? 1, numberAt(g, 43) ?? 1], rotation: numberAt(g, 50), extrusion: optionalPoint(g, 210),
    flags: requiredNumber(g, 280), contrast: requiredNumber(g, 281), fade: requiredNumber(g, 282), boundary: polygon(g, 11)
  }
  validateUnderlay(r)
  return r
}

export function dxfUnderlayFields(r: DxfUnderlay): DxfGroup[] {
  validateUnderlay(r)
  const [x, y, z = 1] = r.scale ?? [1, 1, 1]
  const out = [tag(100, 'AcDbUnderlayReference'), tag(340, externalHandle(r.definitionHandle)), ...point(10, r.position),
  tag(41, x), tag(42, y), tag(43, z)]
  put(out, 50, r.rotation)
  if (r.extrusion) out.push(...point(210, r.extrusion))
  out.push(tag(280, r.flags ?? (r.boundary?.length ? 3 : 2)), tag(281, r.contrast ?? 100), tag(282, r.fade ?? 0))
  for (const vertex of r.boundary ?? []) out.push(...pair(11, vertex))
  return out
}

export function dxfUnderlayTransform(r: DxfUnderlay): DxfTransform {
  return dxfInsertTransform({ type: 'INSERT', name: r.type, position: r.position, scale: r.scale, rotation: r.rotation, extrusion: r.extrusion })
}

export function dxfExternalDefinition(record: DxfRecord): DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition {
  const type = record.type
  if (type === 'ACDBNAVISWORKSMODELDEF') return coordinationDefinition(record)
  if (type !== 'IMAGEDEF' && type !== 'PDFDEFINITION' && type !== 'DWFDEFINITION' && type !== 'DGNDEFINITION') throw new RangeError('Expected DXF external definition')
  const g = annotationBody(record, type === 'IMAGEDEF' ? 'AcDbRasterImageDef' : 'AcDbUnderlayDefinition')
  const file = textAt(g, 1)
  if (file === undefined) throw new SyntaxError('Missing DXF external file name')
  if (type === 'IMAGEDEF') {
    return { type, file, version: requiredNumber(g, 90), size: xy(g, 10), pixelSize: xy(g, 11), loaded: bit(g, 280), units: requiredNumber(g, 281) }
  }
  const name = textAt(g, 2)
  if (name === undefined) throw new SyntaxError('Missing DXF underlay name')
  return { type, file, name }
}

export function dxfExternalDefinitionFields(d: DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition): DxfGroup[] {
  if (d.type === 'ACDBNAVISWORKSMODELDEF') return coordinationDefinitionFields(d)
  if (d.type !== 'IMAGEDEF') return [tag(100, 'AcDbUnderlayDefinition'), tag(1, d.file), tag(2, d.name)]
  if (![0, 2, 5].includes(d.units)) throw new RangeError('Invalid DXF image units')
  return [tag(100, 'AcDbRasterImageDef'), tag(90, d.version ?? 0), tag(1, d.file), ...pair(10, d.size),
  ...pair(11, d.pixelSize), tag(280, d.loaded ? 1 : 0), tag(281, d.units)]
}

export function dxfImageReactor(record: DxfRecord): DxfImageReactor {
  if (record.type !== 'IMAGEDEF_REACTOR') throw new RangeError('Expected DXF IMAGEDEF_REACTOR')
  const g = annotationBody(record, 'AcDbRasterImageDefReactor')
  return { version: requiredNumber(g, 90), imageHandle: externalHandle(textAt(g, 330)) }
}

export function dxfImageReactorFields(r: DxfImageReactor): DxfGroup[] {
  return [tag(100, 'AcDbRasterImageDefReactor'), tag(90, r.version), tag(330, externalHandle(r.imageHandle))]
}

export function dxfRasterVariables(record: DxfRecord): DxfRasterVariables {
  if (record.type !== 'RASTERVARIABLES') throw new RangeError('Expected DXF RASTERVARIABLES')
  const g = annotationBody(record, 'AcDbRasterVariables')
  return { version: requiredNumber(g, 90), frame: bit(g, 70), highQuality: bit(g, 71), units: whole(requiredNumber(g, 72), 0, 8) }
}

export function dxfWipeoutVariables(record: DxfRecord): DxfWipeoutVariables {
  if (record.type !== 'WIPEOUTVARIABLES') throw new RangeError('Expected DXF WIPEOUTVARIABLES')
  const subclass = record.groups.some(v => v.code === 100 && v.value === 'AcDbWipeoutVariables') ? 'AcDbWipeoutVariables' : 'AcDbRasterVariables'
  const g = annotationBody(record, subclass)
  return { version: numberAt(g, 90), frame: bit(g, 70), subclass }
}

export function dxfRasterVariableFields(v: DxfRasterVariables | DxfWipeoutVariables): DxfGroup[] {
  if ('highQuality' in v) return [tag(100, 'AcDbRasterVariables'), tag(90, v.version ?? 0), tag(70, v.frame ? 1 : 0),
  tag(71, v.highQuality ? 1 : 0), tag(72, whole(v.units, 0, 8))]
  const g = [tag(100, v.subclass ?? 'AcDbWipeoutVariables')]
  put(g, 90, v.version)
  g.push(tag(70, v.frame ? 1 : 0))
  return g
}
