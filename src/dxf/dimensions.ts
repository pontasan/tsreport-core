import type { DxfPoint } from './entities.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, type DxfRecord } from './document.js'
import { dxfWorldToOcs } from './coordinates.js'
import { tag, whole } from './fields.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, putPoint, requiredNumber, textAt } from './annotation-fields.js'
import { dxfXData } from './sections.js'

export type DxfDimension = {
  /** WCS definition point. The subtype determines its geometric role. */
  definition: DxfPoint
  /** Text midpoint in OCS. */
  textPosition: DxfPoint
  block?: string
  style?: string
  text?: string
  extrusion?: DxfPoint
  /** High bits of group 70. Null preserves an omitted default type. */
  flags?: number | null
  dimensionVersion?: number
  attachment?: number
  lineSpacing?: number
  spacingFactor?: number
  storedMeasurement?: number
  textRotation?: number
  horizontalDirection?: number
  group73?: number
  group74?: number
  group75?: number
} & (
    | { type: 'DIMENSION'; kind: 'linear' | 'aligned'; first: DxfPoint; second: DxfPoint; insertion?: DxfPoint; rotation?: number; oblique?: number }
    | { type: 'DIMENSION'; kind: 'angular'; first: DxfPoint; second: DxfPoint; other: DxfPoint; arcPoint: DxfPoint }
    | { type: 'DIMENSION'; kind: 'angular3'; first: DxfPoint; second: DxfPoint; center: DxfPoint; arcPoint?: DxfPoint }
    | { type: 'DIMENSION'; kind: 'radius' | 'diameter'; chord: DxfPoint; leaderLength?: number }
    | { type: 'DIMENSION'; kind: 'ordinate'; feature: DxfPoint; leaderEnd: DxfPoint; axis: 'x' | 'y' }
    | { type: 'LARGE_RADIAL_DIMENSION'; kind: 'jogged'; overrideCenter: DxfPoint; jog: DxfPoint; chord: DxfPoint; jogAngle: number }
    | {
      type: 'ARC_DIMENSION'; kind: 'arc'; first: DxfPoint; second: DxfPoint; center: DxfPoint; partial: number
      startParameter: number; endParameter: number; hasLeader: number; leaderStart?: DxfPoint; leaderEnd?: DxfPoint; arcType?: number
    }
  )

const kinds = ['linear', 'aligned', 'angular', 'diameter', 'radius', 'angular3', 'ordinate'] as const
const subclasses = {
  linear: 'AcDbAlignedDimension', aligned: 'AcDbAlignedDimension', angular: 'AcDb2LineAngularDimension',
  diameter: 'AcDbDiametricDimension', radius: 'AcDbRadialDimension', angular3: 'AcDb3PointAngularDimension',
  ordinate: 'AcDbOrdinateDimension', arc: 'AcDbArcDimension', jogged: 'AcDbRadialDimensionLarge',
}

export function dxfDimension(record: DxfRecord): DxfDimension {
  const type = record.type
  if (type !== 'DIMENSION' && type !== 'LARGE_RADIAL_DIMENSION' && type !== 'ARC_DIMENSION') throw new RangeError('Expected DXF dimension')
  const g = annotationBody(record, 'AcDbDimension')
  const raw = numberAt(g, 70)
  const bits = whole(raw ?? 0, 0, 255)
  const kind = type === 'ARC_DIMENSION' ? 'arc' : type === 'LARGE_RADIAL_DIMENSION' ? 'jogged' : kinds[bits & 15]
  if (!kind) throw new SyntaxError('Unsupported DXF dimension type ' + bits)
  const sub = annotationBody(record, subclasses[kind])
  const base = {
    definition: coordinates(g, 10), textPosition: coordinates(g, 11),
    block: textAt(g, 2), style: textAt(g, 3), text: textAt(g, 1), extrusion: optionalPoint(g, 210),
    flags: raw === undefined ? null : bits & (kind === 'ordinate' ? 0xb0 : 0xf0),
    dimensionVersion: numberAt(g, 280), attachment: numberAt(g, 71), lineSpacing: numberAt(g, 72),
    spacingFactor: numberAt(g, 41), storedMeasurement: numberAt(g, 42), textRotation: numberAt(g, 53),
    horizontalDirection: numberAt(g, 51), group73: numberAt(g, 73), group74: numberAt(g, 74), group75: numberAt(g, 75),
  }
  switch (kind) {
    case 'linear': case 'aligned':
      return {
        ...base, type: 'DIMENSION', kind, first: coordinates(sub, 13), second: coordinates(sub, 14),
        insertion: optionalPoint(sub, 12), rotation: numberAt(sub, 50), oblique: numberAt(sub, 52)
      }
    case 'angular':
      return {
        ...base, type: 'DIMENSION', kind, first: coordinates(sub, 13), second: coordinates(sub, 14),
        other: coordinates(sub, 15), arcPoint: coordinates(sub, 16)
      }
    case 'angular3':
      return {
        ...base, type: 'DIMENSION', kind, first: coordinates(sub, 13), second: coordinates(sub, 14),
        center: coordinates(sub, 15), arcPoint: optionalPoint(sub, 16)
      }
    case 'radius': case 'diameter':
      return { ...base, type: 'DIMENSION', kind, chord: coordinates(sub, 15), leaderLength: numberAt(sub, 40) }
    case 'ordinate':
      return {
        ...base, type: 'DIMENSION', kind, feature: coordinates(sub, 13), leaderEnd: coordinates(sub, 14),
        axis: (bits & 64) ? 'x' : 'y'
      }
    case 'jogged':
      return {
        ...base, type: 'LARGE_RADIAL_DIMENSION', kind, overrideCenter: coordinates(sub, 13),
        jog: coordinates(sub, 14), chord: coordinates(sub, 15), jogAngle: requiredNumber(sub, 40)
      }
    case 'arc':
      return {
        ...base, type: 'ARC_DIMENSION', kind, first: coordinates(sub, 13), second: coordinates(sub, 14),
        center: coordinates(sub, 15), arcType: bits & 15, partial: requiredNumber(sub, 70), startParameter: requiredNumber(sub, 40),
        endParameter: requiredNumber(sub, 41), hasLeader: requiredNumber(sub, 71), leaderStart: optionalPoint(sub, 16), leaderEnd: optionalPoint(sub, 17)
      }
  }
}

/** Emit dimension data excluding shared entity fields and style overrides. */
export function dxfDimensionFields(d: DxfDimension, version = 'AC1032'): DxfGroup[] {
  const modern = /^AC\d{4}$/.test(version) && version >= 'AC1012'
  if (d.type !== 'DIMENSION' && version < 'AC1015') throw new RangeError('Extended dimensions require AC1015')
  const out: DxfGroup[] = []
  if (modern) out.push(tag(100, 'AcDbDimension'))
  put(out, 280, d.dimensionVersion)
  put(out, 2, d.block)
  putPoint(out, 10, d.definition)
  putPoint(out, 11, d.textPosition)
  const subtype = d.kind === 'jogged' ? 9 : d.kind === 'arc' ? whole(d.arcType ?? 5, 0, 15) : kinds.indexOf(d.kind)
  const flags = whole(d.flags ?? (modern ? 32 : 0), 0, 255)
  if (subtype < 0 || flags & 15 || (d.kind === 'ordinate' && (flags & 64))) throw new RangeError('Invalid DXF dimension flags')
  if (d.flags === null) {
    if (d.kind !== 'linear') throw new RangeError('Only linear dimensions can omit group 70')
  } else put(out, 70, subtype | flags | (d.kind === 'ordinate' && d.axis === 'x' ? 64 : 0))
  put(out, 1, d.text)
  put(out, 71, d.attachment)
  put(out, 72, d.lineSpacing)
  put(out, 41, d.spacingFactor)
  put(out, 42, d.storedMeasurement)
  put(out, 73, d.group73)
  put(out, 74, d.group74)
  put(out, 75, d.group75)
  put(out, 53, d.textRotation)
  put(out, 51, d.horizontalDirection)
  putPoint(out, 210, d.extrusion)
  put(out, 3, d.style)
  if (modern) out.push(tag(100, subclasses[d.kind]))
  switch (d.kind) {
    case 'aligned': case 'linear':
      putPoint(out, 12, d.insertion)
      putPoint(out, 13, d.first)
      putPoint(out, 14, d.second)
      put(out, 50, d.rotation)
      put(out, 52, d.oblique)
      if (modern && d.kind === 'linear') out.push(tag(100, 'AcDbRotatedDimension'))
      break
    case 'angular': case 'angular3':
      putPoint(out, 13, d.first)
      putPoint(out, 14, d.second)
      putPoint(out, 15, d.kind === 'angular' ? d.other : d.center)
      putPoint(out, 16, d.arcPoint)
      break
    case 'diameter': case 'radius':
      putPoint(out, 15, d.chord)
      put(out, 40, d.leaderLength)
      break
    case 'ordinate':
      putPoint(out, 13, d.feature)
      putPoint(out, 14, d.leaderEnd)
      break
    case 'jogged':
      putPoint(out, 13, d.overrideCenter)
      putPoint(out, 14, d.jog)
      putPoint(out, 15, d.chord)
      put(out, 40, d.jogAngle)
      break
    case 'arc':
      putPoint(out, 13, d.first)
      putPoint(out, 14, d.second)
      putPoint(out, 15, d.center)
      put(out, 70, d.partial)
      put(out, 40, d.startParameter)
      put(out, 41, d.endParameter)
      put(out, 71, d.hasLeader)
      putPoint(out, 16, d.leaderStart)
      putPoint(out, 17, d.leaderEnd)
      break
  }
  return out
}

export interface DxfDimensionOverride {
  variable: number
  field: DxfGroup
}

/** Read only the ACAD DSTYLE sublist. Other applications and lists are independent. */
export function dxfDimensionOverrides(record: DxfRecord): DxfDimensionOverride[] {
  const result: DxfDimensionOverride[] = []
  for (const { application, groups } of dxfXData(record)) {
    if (application.toUpperCase() !== 'ACAD') continue
    for (let i = 0; i < groups.length; i++) {
      const marker = groups[i]!
      if (marker.code !== 1000 || marker.value !== 'DSTYLE') continue
      const open = groups[++i]
      if (open?.code !== 1002 || open.value !== '{') throw new SyntaxError('Missing DXF dimension override list')
      for (i++; i < groups.length; i++) {
        const key = groups[i]!
        if (key.code === 1002 && key.value === '}') break
        const field = groups[++i]
        if (key.code !== 1070 || typeof key.value !== 'number' || !field || field.code === 1002) throw new SyntaxError('Invalid DXF dimension override')
        result.push({ variable: key.value, field })
      }
    }
  }
  return result
}

export function dxfDimensionOverrideGroups(items: readonly DxfDimensionOverride[]): DxfGroup[] {
  const out = [tag(1001, 'ACAD'), tag(1000, 'DSTYLE'), tag(1002, '{')]
  for (const item of items) {
    const code = item.field.code
    if (code < 1000 || code > 1071 || code === 1002 || code === 1001) throw new RangeError('Invalid DXF override value code')
    out.push(tag(1070, whole(item.variable, 0, 32767)), { ...item.field })
  }
  out.push(tag(1002, '}'))
  return out
}

/** Resolve DIMLFAC, including negative paper-only factors. */
export function dxfDimensionScale(doc: DxfDocument, record: DxfRecord): number {
  const override = dxfDimensionOverrides(record).find(item => item.variable === 144)
  let factor = override?.field.value
  if (factor === undefined) {
    const name = String(dxfValue(record, 3) ?? 'STANDARD').toUpperCase()
    const style = dxfRecords(doc, 'TABLES').find(r => r.type === 'DIMSTYLE' && String(dxfValue(r, 2)).toUpperCase() === name)
    if (style) factor = dxfValue(style, 144)
  }
  if (factor === undefined) return 1
  if (typeof factor !== 'number' || !Number.isFinite(factor)) throw new SyntaxError('Invalid DIMLFAC')
  return factor < 0 ? dxfValue(record, 67) === 1 ? -factor : 1 : factor
}

type XY = DxfPoint
function delta(a: XY, b: XY): XY { return [a[0] - b[0], a[1] - b[1]] }
function cross(a: XY, b: XY): number { return a[0] * b[1] - a[1] * b[0] }
function angleBetween(a: XY, b: XY): number {
  if (!(a[0] || a[1]) || !(b[0] || b[1])) throw new RangeError('Degenerate DXF angular dimension')
  return Math.atan2(Math.abs(cross(a, b)), a[0] * b[0] + a[1] * b[1])
}
function angleCCW(a: XY, b: XY): number {
  const angle = angleBetween(a, b)
  return cross(a, b) < 0 ? 2 * Math.PI - angle : angle
}
function plane(p: DxfPoint, normal?: DxfPoint): XY {
  return normal ? dxfWorldToOcs(p, normal) : p
}

/** Compute from geometry, ignoring group 42 and text overrides. Angular
 * results are in radians. The scale applies only to linear measurements. */
export function dxfDimensionMeasurement(d: DxfDimension, scale = 1): number {
  const normal = d.extrusion
  const origin = plane(d.definition, normal)
  switch (d.kind) {
    case 'linear': case 'aligned': {
      const [x, y] = delta(plane(d.second, normal), plane(d.first, normal))
      if (d.kind === 'aligned') return Math.hypot(x, y) * scale
      const angle = (d.rotation ?? 0) * Math.PI / 180
      return Math.abs(x * Math.cos(angle) + y * Math.sin(angle)) * scale
    }
    case 'ordinate': {
      const [x, y] = delta(plane(d.feature, normal), origin)
      const angle = -(d.horizontalDirection ?? 0) * Math.PI / 180
      return (d.axis === 'x' ? x * Math.cos(angle) + y * Math.sin(angle) : y * Math.cos(angle) - x * Math.sin(angle)) * scale
    }
    case 'diameter': case 'radius': case 'jogged': {
      const [x, y] = delta(plane(d.chord, normal), origin)
      return Math.hypot(x, y) * scale
    }
    case 'angular': {
      const a = plane(d.first, normal), b = plane(d.other, normal)
      const u = delta(plane(d.second, normal), a), v = delta(origin, b)
      const angle = angleBetween(u, v)
      const sideA = cross(u, delta(d.arcPoint, a)), sideB = cross(v, delta(d.arcPoint, b))
      return sideA * sideB > 0 ? Math.PI - angle : angle
    }
    case 'angular3': case 'arc': {
      const center = plane(d.center, normal)
      const u = delta(plane(d.first, normal), center), v = delta(plane(d.second, normal), center)
      const sweep = angleCCW(u, v)
      if (d.kind === 'arc') {
        const span = d.endParameter - d.startParameter
        const radians = d.partial ? (span < 0 ? span + 2 * Math.PI : span) : sweep
        return Math.hypot(u[0], u[1]) * radians * scale
      }
      return angleCCW(u, delta(origin, center)) <= sweep ? sweep : 2 * Math.PI - sweep
    }
  }
}
