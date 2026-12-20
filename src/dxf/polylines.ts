import type { DxfPoint, DxfVertex } from './entities.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfSequence } from './sections.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, requiredNumber } from './annotation-fields.js'
import { tag, point, whole } from './fields.js'

export interface DxfLightweightPolyline {
  type: 'LWPOLYLINE'
  vertices: readonly DxfVertex[]
  closed?: boolean
  continuous?: boolean
  extraFlags?: number
  elevation?: number
  thickness?: number
  constantWidth?: number
  extrusion?: DxfPoint
}

const attributes = new Map<number, keyof DxfVertex>([[20, 'y'], [40, 'startWidth'], [41, 'endWidth'], [42, 'bulge'], [91, 'id']])

export function dxfLightweightPolyline(record: DxfRecord): DxfLightweightPolyline {
  if (record.type !== 'LWPOLYLINE') throw new RangeError('Expected DXF LWPOLYLINE')
  const g = annotationBody(record, 'AcDbPolyline'), flags = numberAt(g, 70) ?? 0
  const vertices: DxfVertex[] = []
  let v: DxfVertex | undefined
  for (const { code, value } of g) {
    const key = attributes.get(code)
    if (!key && code !== 10) continue
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new SyntaxError('Invalid DXF vertex field')
    if (!key) {
      v = { x: value, y: NaN }
      vertices.push(v)
    } else {
      if (!v || (key === 'y' ? Number.isFinite(v.y) : v[key] !== undefined)) throw new SyntaxError('Unexpected DXF vertex attribute ' + code)
      v[key] = value
    }
  }
  if (vertices.length !== requiredNumber(g, 90) || vertices.some(q => !Number.isFinite(q.y))) throw new SyntaxError('Invalid DXF vertex list')
  return {
    type: 'LWPOLYLINE', vertices, closed: !!(flags & 1), continuous: !!(flags & 128), extraFlags: flags & ~129,
    elevation: numberAt(g, 38), thickness: numberAt(g, 39), constantWidth: numberAt(g, 43), extrusion: optionalPoint(g, 210)
  }
}

export function emitLightweight(out: DxfGroup[], p: DxfLightweightPolyline): void {
  if (p.vertices.length < 2) throw new RangeError('Too few vertices')
  const extra = whole(p.extraFlags ?? 0, -32768, 32767)
  if (extra & 129) throw new RangeError('Overlapping DXF polyline flags')
  out.push(tag(100, 'AcDbPolyline'), tag(90, p.vertices.length), tag(70, extra | (p.closed ? 1 : 0) | (p.continuous ? 128 : 0)))
  put(out, 43, p.constantWidth)
  put(out, 38, p.elevation)
  put(out, 39, p.thickness)
  for (const v of p.vertices) {
    out.push(tag(10, v.x), tag(20, v.y))
    put(out, 91, v.id)
    put(out, 40, v.startWidth)
    put(out, 41, v.endWidth)
    put(out, 42, v.bulge)
  }
}

/** Fraction of arc length in the object's XY plane. Positive bulges turn counterclockwise. */
export function dxfBulgePoint(start: DxfPoint, end: DxfPoint, bulge: number, t: number): [number, number] {
  if (!Number.isFinite(bulge) || !(t >= 0 && t <= 1)) throw new RangeError('Invalid DXF bulge or fraction')
  const dx = end[0] - start[0], dy = end[1] - start[1]
  if (!bulge) return [start[0] + t * dx, start[1] + t * dy]
  if (!dx && !dy) throw new RangeError('Coincident DXF arc endpoints')
  if (t === 0) return [start[0], start[1]]
  if (t === 1) return [end[0], end[1]]
  // Express the partial chord in the full chord's basis. This avoids
  // subtracting a distant center for nearly straight segments.
  const half = 2 * Math.atan(bulge), angle = (t - 1) * half
  const scale = Math.sin(t * half) / (Math.abs(bulge) > 1 ? 2 / (bulge + 1 / bulge) : Math.sin(half))
  const x = scale * Math.cos(angle), y = scale * Math.sin(angle)
  return [start[0] + dx * x - dy * y, start[1] + dy * x + dx * y]
}

export interface DxfPolylineVertex {
  flags?: number
  startWidth?: number
  endWidth?: number
  bulge?: number
  tangent?: number
  id?: number
}
export interface DxfPolyline {
  type: 'POLYLINE'
  kind?: '2d' | '3d' | 'mesh' | 'polyface'
  vertices: readonly DxfPoint[]
  vertexData?: readonly DxfPolylineVertex[]
  /** Signed one-based vertex indices. Negative hides the following edge. */
  faces?: readonly (readonly number[])[]
  closed?: boolean
  closedN?: boolean
  continuous?: boolean
  curveFit?: boolean
  splineFit?: boolean
  /** Legacy dummy XY fields. They do not translate the vertices. */
  headerXY?: readonly [number, number]
  elevation?: number
  thickness?: number
  startWidth?: number
  endWidth?: number
  m?: number
  n?: number
  densityM?: number
  densityN?: number
  surface?: number
  extrusion?: DxfPoint
}
type Kind = NonNullable<DxfPolyline['kind']>
const kinds = {
  '2d': ['AcDb2dPolyline', 'AcDb2dVertex', 0, 0],
  '3d': ['AcDb3dPolyline', 'AcDb3dPolylineVertex', 8, 32],
  mesh: ['AcDbPolygonMesh', 'AcDbPolygonMeshVertex', 16, 64],
  polyface: ['AcDbPolyFaceMesh', 'AcDbPolyFaceMeshVertex', 64, 192]
} as const

function validatePolyline(p: DxfPolyline, kind: Kind): void {
  const count = p.vertices.length
  if (p.vertexData && p.vertexData.length !== count) throw new RangeError('DXF vertex metadata count mismatch')
  if (kind === 'mesh') {
    const m = whole(p.m!, 1, 32767), n = whole(p.n!, 1, 32767)
    let frame = 0
    for (const v of p.vertexData ?? []) if ((v.flags ?? 0) & 16) frame++
    if (m * n !== (frame || count)) throw new RangeError('DXF mesh size mismatch')
  } else if (p.m !== undefined || p.n !== undefined || p.closedN) throw new RangeError('Expected DXF polygon mesh')
  if (kind !== 'polyface') {
    if (p.faces) throw new RangeError('Expected DXF polyface mesh')
    if (count < 2) throw new RangeError('Too few vertices')
    return
  }
  whole(count, 1, 32767)
  whole(p.faces?.length ?? 0, 0, 32767)
  for (const face of p.faces ?? []) {
    whole(face.length, 1, 4)
    let terminated = false
    for (const index of face) {
      whole(index, -count, count)
      if (terminated && index) throw new RangeError('DXF face index after terminator')
      if (!index) terminated = true
    }
    if (!face[0]) throw new RangeError('Empty DXF face')
  }
}

export function dxfPolyline(sequence: DxfSequence): DxfPolyline {
  const { header, children, end } = sequence
  if (header.type !== 'POLYLINE' || end?.type !== 'SEQEND') throw new SyntaxError('Expected DXF POLYLINE sequence')
  const marker = header.groups.find(v => v.code === 100 && v.value !== 'AcDbEntity')
  const g = annotationBody(header, String(marker?.value)), flags = numberAt(g, 70) ?? 0
  const kind: Kind = flags & 64 ? 'polyface' : flags & 16 ? 'mesh' : flags & 8 ? '3d' : '2d'
  const [name, vertex, mask, vertexMask] = kinds[kind]
  if ((marker && marker.value !== name) || (flags & 88) !== mask) throw new SyntaxError('Conflicting DXF polyline type')
  const vertices: DxfPoint[] = [], vertexData: DxfPolylineVertex[] = [], faces: number[][] = []
  for (const r of children) {
    if (r.type !== 'VERTEX') throw new SyntaxError('Expected DXF VERTEX')
    const isFace = kind === 'polyface' && (r.groups.some(v => v.code === 100 && v.value === 'AcDbFaceRecord') ||
      (!marker && ((numberAt(r.groups, 70) ?? 0) & 192) === 128))
    const v = annotationBody(r, isFace ? 'AcDbFaceRecord' : vertex)
    const bits = numberAt(v, 70)
    if (bits !== undefined && (bits & 224) !== (isFace ? 128 : vertexMask)) throw new SyntaxError('Conflicting DXF vertex type')
    if (isFace) {
      const face: number[] = []
      for (let i = 71; i <= 74; i++) {
        const n = numberAt(v, i)
        if (n === undefined) continue
        if (face.length !== i - 71) throw new SyntaxError('Missing DXF face index')
        face.push(n)
      }
      faces.push(face)
    } else {
      vertices.push(coordinates(v, 10))
      vertexData.push({
        flags: bits, startWidth: numberAt(v, 40), endWidth: numberAt(v, 41), bulge: numberAt(v, 42),
        tangent: numberAt(v, 50), id: numberAt(v, 91)
      })
    }
  }
  const p: DxfPolyline = {
    type: 'POLYLINE', kind, vertices, vertexData, closed: !!(flags & 1), closedN: !!(flags & 32),
    continuous: !!(flags & 128), curveFit: !!(flags & 2), splineFit: !!(flags & 4),
    headerXY: [numberAt(g, 10) ?? 0, numberAt(g, 20) ?? 0], elevation: numberAt(g, 30), thickness: numberAt(g, 39),
    startWidth: numberAt(g, 40), endWidth: numberAt(g, 41), densityM: numberAt(g, 73), densityN: numberAt(g, 74),
    surface: numberAt(g, 75), extrusion: optionalPoint(g, 210)
  }
  if (kind === 'polyface') p.faces = faces
  if (kind === 'mesh') { p.m = requiredNumber(g, 71); p.n = requiredNumber(g, 72) }
  validatePolyline(p, kind)
  return p
}

export function emitPolyline(out: DxfGroup[], p: DxfPolyline, modern: boolean, beginVertex: () => void, extra: () => void): void {
  const kind = p.kind ?? (p.vertices.some(q => q[2] !== undefined) ? '3d' : '2d')
  validatePolyline(p, kind)
  const [name, vertex, mask, vertexMask] = kinds[kind]
  const flags = mask | (p.closed ? 1 : 0) | (p.curveFit ? 2 : 0) | (p.splineFit ? 4 : 0) | (p.closedN ? 32 : 0) | (p.continuous ? 128 : 0)
  if (modern) out.push(tag(100, name))
  out.push(tag(66, 1), ...point(10, [p.headerXY?.[0] ?? 0, p.headerXY?.[1] ?? 0, p.elevation]))
  put(out, 39, p.thickness)
  out.push(tag(70, flags))
  put(out, 40, p.startWidth)
  put(out, 41, p.endWidth)
  put(out, 71, kind === 'polyface' ? p.vertices.length : p.m)
  put(out, 72, kind === 'polyface' ? p.faces?.length ?? 0 : p.n)
  put(out, 73, p.densityM)
  put(out, 74, p.densityN)
  put(out, 75, p.surface)
  if (p.extrusion) out.push(...point(210, p.extrusion))
  extra()
  for (let i = 0; i < p.vertices.length; i++) {
    const data = p.vertexData?.[i]
    const bits = data?.flags ?? vertexMask
    if ((bits & 224) !== vertexMask) throw new RangeError('Conflicting DXF vertex flags')
    beginVertex()
    if (modern) out.push(tag(100, 'AcDbVertex'), tag(100, vertex))
    out.push(...point(10, p.vertices[i]!))
    put(out, 40, data?.startWidth)
    put(out, 41, data?.endWidth)
    put(out, 42, data?.bulge)
    out.push(tag(70, bits))
    put(out, 50, data?.tangent)
    put(out, 91, data?.id)
  }
  for (const face of p.faces ?? []) {
    beginVertex()
    if (modern) out.push(tag(100, 'AcDbFaceRecord'))
    out.push(...point(10, [0, 0]), tag(70, 128))
    for (let j = 0; j < face.length; j++)out.push(tag(71 + j, face[j]!))
  }
}
