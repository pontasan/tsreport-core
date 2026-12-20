import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint, DxfVertex } from './entities.js'
import { Fields, tag, point, pair, whole, positive } from './fields.js'

export type DxfXY = readonly [number, number]
export type DxfHatchEdge =
  | { kind: 'line'; start: DxfXY; end: DxfXY }
  | { kind: 'arc'; center: DxfXY; radius: number; startAngle: number; endAngle: number; ccw: boolean }
  | { kind: 'ellipse'; center: DxfXY; majorAxis: DxfXY; ratio: number; startAngle: number; endAngle: number; ccw: boolean }
  | {
    kind: 'spline'
    degree: number
    periodic?: boolean
    rational?: boolean
    knots: readonly number[]
    controls: readonly DxfXY[]
    weights?: readonly number[]
    fit?: readonly DxfXY[]
    startTangent?: DxfXY
    endTangent?: DxfXY
  }

export type DxfHatchPath = {
  flags?: number
  sources?: readonly string[]
} & (
    | { vertices: readonly Pick<DxfVertex, 'x' | 'y' | 'bulge'>[]; closed?: boolean }
    | { edges: readonly DxfHatchEdge[] }
  )

export interface DxfPatternLine {
  angle: number
  base: DxfXY
  offset: DxfXY
  dashes: readonly number[]
}

export interface DxfGradient {
  /** False preserves inactive gradient stops on a solid fill. */
  active?: boolean
  name: string
  angle: number
  shift: number
  singleColor: boolean
  tint: number
  stops: readonly { position: number; index?: number; rgb: number }[]
}

export type DxfHatch = {
  extrusion?: DxfPoint
  elevation?: number
  name?: string
  paths: readonly DxfHatchPath[]
  /** A solid may retain an inactive pattern definition. */
  solid?: boolean
  patternType?: number
  pattern?: { angle: number; scale: number; double?: boolean; lines: readonly DxfPatternLine[] }
  gradient?: DxfGradient
} & (
    | { type: 'HATCH'; associative?: boolean; style?: number; pixelSize?: number; seeds?: readonly DxfXY[] }
    | { type: 'MPOLYGON'; polygonVersion?: number; fillColor?: number; offset?: DxfXY; annotated?: boolean; degenerate?: number }
  )

function readEdge(f: Fields, last: boolean): DxfHatchEdge {
  const kind = f.number(72)
  if (kind === 1) return { kind: 'line', start: f.pair(10), end: f.pair(11) }
  if (kind === 2) return {
    kind: 'arc', center: f.pair(10), radius: positive(f.number(40)),
    startAngle: f.number(50), endAngle: f.number(51), ccw: f.flag(73),
  }
  if (kind === 3) return {
    kind: 'ellipse', center: f.pair(10), majorAxis: f.pair(11), ratio: positive(f.number(40)),
    startAngle: f.number(50), endAngle: f.number(51), ccw: f.flag(73),
  }
  if (kind !== 4) throw new SyntaxError('Invalid DXF hatch edge ' + kind)
  const degree = f.number(94), rational = f.flag(73), periodic = f.flag(74)
  const n = f.count(95), m = f.count(96)
  const knots: number[] = [], controls: DxfXY[] = [], weights: number[] = []
  for (let i = 0; i < n; i++) knots.push(f.number(40))
  let weighted = false
  for (let i = 0; i < m; i++) {
    controls.push(f.pair(10))
    if (f.is(42)) {
      weighted = true
      weights.push(f.number(42))
    } else weights.push(1)
  }
  const edge: DxfHatchEdge = { kind: 'spline', degree, rational, periodic, knots, controls }
  if (weighted) edge.weights = weights
  // On the last edge, 97 can also be the path's source count. Its payload
  // then starts with 330 or the next path/style, never a fit point or tangent.
  if (f.is(97) && (!last || [11, 12, 13, 97].some(code => f.is(code, 1)))) {
    const fit: DxfXY[] = []
    for (let i = f.count(97); i > 0; i--) fit.push(f.pair(11))
    edge.fit = fit
  }
  if (f.is(12)) edge.startTangent = f.pair(12)
  if (f.is(13)) edge.endTangent = f.pair(13)
  return edge
}

function readPath(f: Fields, polygon: boolean): DxfHatchPath {
  const flags = f.number(92)
  let path: DxfHatchPath
  if (flags & 2) {
    const reversed = f.is(73)
    const first = f.flag(reversed ? 73 : 72)
    const second = f.flag(reversed ? 72 : 73)
    const bulges = reversed ? second : first
    const vertices: DxfVertex[] = []
    for (let i = f.count(93); i > 0; i--) {
      const vertex: DxfVertex = { x: f.number(10), y: f.number(20) }
      if (bulges && f.is(42)) vertex.bulge = f.number(42)
      vertices.push(vertex)
    }
    path = { flags, vertices, closed: reversed ? first : second }
  } else {
    const edges: DxfHatchEdge[] = []
    for (let i = f.count(93); i > 0; i--) edges.push(readEdge(f, i === 1))
    path = { flags, edges }
  }
  if (!polygon || f.is(97)) {
    const sources: string[] = []
    for (let i = f.count(97); i > 0; i--) sources.push(f.text(330))
    path.sources = sources
  }
  return path
}

function readGradient(f: Fields): DxfGradient {
  const active = f.flag(450)
  whole(f.number(451), 0, 0)
  const angle = f.number(460), shift = f.number(461), singleColor = f.flag(452), tint = f.number(462)
  const n = f.count(453)
  if (n !== 2 && (active || n !== 0)) throw new SyntaxError('Invalid DXF gradient stop count')
  const stops: { position: number; index?: number; rgb: number }[] = []
  for (let i = 0; i < n; i++) {
    const position = f.number(463)
    const index = f.is(63) ? f.number(63) : undefined
    const rgb = f.number(421)
    stops.push(index === undefined ? { position, rgb } : { position, index, rgb })
  }
  return { name: f.text(470), angle, shift, singleColor, tint, stops, active }
}

export function dxfHatch(record: DxfRecord): DxfHatch {
  const polygon = record.type === 'MPOLYGON'
  if (!polygon && record.type !== 'HATCH') throw new RangeError('Expected DXF HATCH or MPOLYGON')
  const f = new Fields(record, polygon ? 'AcDbMPolygon' : 'AcDbHatch')
  const paths: DxfHatchPath[] = []
  const data: DxfHatch = polygon ? { type: 'MPOLYGON', paths, polygonVersion: f.number(70) } : { type: 'HATCH', paths }
  const [x, y, z] = f.point(10)
  if (x || y) throw new SyntaxError('Invalid DXF elevation point')
  data.elevation = z
  if (f.is(210)) data.extrusion = f.point(210)
  data.name = f.text(2)
  if (data.type === 'MPOLYGON' && f.is(63)) data.fillColor = f.number(63)
  const solid = f.flag(polygon ? 71 : 70)
  if (data.type === 'HATCH') data.associative = f.flag(71)
  for (let i = f.count(91); i > 0; i--) paths.push(readPath(f, polygon))
  if (data.type === 'HATCH') data.style = whole(f.number(75), 0, 2)
  data.patternType = whole(f.number(76), 0, 2)
  if (solid && f.is(52)) data.solid = true
  if (!solid || f.is(52)) {
    const angle = f.number(52), scale = positive(f.number(41))
    if (data.type === 'MPOLYGON' && f.is(73)) data.annotated = f.flag(73)
    const double = f.flag(77)
    const lines: DxfPatternLine[] = []
    for (let i = f.count(78); i > 0; i--) {
      const degrees = f.number(53)
      const base: DxfXY = [f.number(43), f.number(44)]
      const offset: DxfXY = [f.number(45), f.number(46)]
      const dashes: number[] = []
      for (let j = f.count(79); j > 0; j--) dashes.push(f.number(49))
      lines.push({ angle: degrees, base, offset, dashes })
    }
    data.pattern = { angle, scale, double, lines }
  }
  if (data.type === 'HATCH') {
    if (f.is(47)) data.pixelSize = f.number(47)
    const seeds: DxfXY[] = []
    for (let i = f.count(98); i > 0; i--) seeds.push(f.pair(10))
    data.seeds = seeds
  } else {
    if (f.is(63)) data.fillColor = f.number(63)
    data.offset = f.pair(11)
    data.degenerate = f.number(99)
  }
  if (f.is(450)) data.gradient = readGradient(f)
  f.end()
  return data
}

function emitEdge(out: DxfGroup[], edge: DxfHatchEdge): void {
  switch (edge.kind) {
    case 'line':
      out.push(tag(72, 1), ...pair(10, edge.start), ...pair(11, edge.end))
      return
    case 'arc':
    case 'ellipse':
      if (edge.kind === 'arc') {
        out.push(tag(72, 2), ...pair(10, edge.center), tag(40, positive(edge.radius)))
      } else {
        positive(Math.hypot(...edge.majorAxis))
        if (edge.ratio > 1) throw new RangeError('Invalid hatch ellipse ratio')
        out.push(tag(72, 3), ...pair(10, edge.center), ...pair(11, edge.majorAxis), tag(40, positive(edge.ratio)))
      }
      out.push(tag(50, edge.startAngle), tag(51, edge.endAngle), tag(73, edge.ccw ? 1 : 0))
      return
    case 'spline': {
      const { degree, controls, fit, weights, knots } = edge
      const rational = edge.rational ?? !!weights
      if (!Number.isInteger(degree) || degree < 1 ||
        (controls.length ? controls.length <= degree || knots.length !== controls.length + degree + 1 : !fit?.length) ||
        (weights && (!rational || weights.length !== controls.length))) {
        throw new RangeError('Invalid DXF hatch spline')
      }
      out.push(tag(72, 4), tag(94, degree), tag(73, rational ? 1 : 0), tag(74, edge.periodic ? 1 : 0),
        tag(95, knots.length), tag(96, controls.length))
      for (const k of knots) out.push(tag(40, k))
      for (const [i, p] of controls.entries()) {
        out.push(...pair(10, p))
        if (weights) out.push(tag(42, weights[i]!))
      }
      if (fit) {
        out.push(tag(97, fit.length))
        for (const v of fit) out.push(...pair(11, v))
      }
      if (edge.startTangent) out.push(...pair(12, edge.startTangent))
      if (edge.endTangent) out.push(...pair(13, edge.endTangent))
      return
    }
    default: throw new RangeError('Unknown DXF hatch edge')
  }
}

function emitPath(out: DxfGroup[], path: DxfHatchPath, polygon: boolean): void {
  if ('vertices' in path) {
    if (path.vertices.length < 2) throw new RangeError('Invalid DXF hatch boundary')
    const closed = tag(73, path.closed === false ? 0 : 1)
    const bulges = path.vertices.some(v => v.bulge !== undefined)
    const hasBulges = tag(72, bulges ? 1 : 0)
    out.push(tag(92, (path.flags ?? 0) | 2), polygon ? closed : hasBulges,
      polygon ? hasBulges : closed, tag(93, path.vertices.length))
    for (const vertex of path.vertices) {
      out.push(tag(10, vertex.x), tag(20, vertex.y))
      if (bulges) out.push(tag(42, vertex.bulge ?? 0))
    }
  } else {
    if (!path.edges.length || ((path.flags ?? 0) & 2)) throw new RangeError('Invalid DXF hatch edge path')
    out.push(tag(92, path.flags ?? 0), tag(93, path.edges.length))
    for (const edge of path.edges) emitEdge(out, edge)
  }
  if (!polygon || path.sources) {
    out.push(tag(97, path.sources?.length ?? 0))
    for (const id of path.sources ?? []) {
      if (!/^[0-9a-f]{1,16}$/i.test(id)) throw new RangeError('Invalid DXF hatch source handle')
      out.push(tag(330, id))
    }
  }
}

function emitGradient(out: DxfGroup[], g: DxfGradient): void {
  if ((g.stops.length !== 0 && g.stops.length !== 2) || !(g.shift >= 0 && g.shift <= 1) ||
    !(g.tint >= 0 && g.tint <= 1)) throw new RangeError('Invalid DXF gradient')
  const active = g.active ?? g.stops.length > 0
  if (active && g.stops.length !== 2) throw new RangeError('Active gradient requires two stops')
  out.push(tag(450, active ? 1 : 0), tag(451, 0), tag(460, g.angle), tag(461, g.shift),
    tag(452, g.singleColor ? 1 : 0), tag(462, g.tint), tag(453, g.stops.length))
  for (const stop of g.stops) {
    if (!(stop.position >= 0 && stop.position <= 1)) throw new RangeError('Invalid gradient position')
    out.push(tag(463, stop.position))
    if (stop.index !== undefined) out.push(tag(63, whole(stop.index, 0, 256)))
    out.push(tag(421, whole(stop.rgb, 0, 0xffffff)))
  }
  out.push(tag(470, g.name))
}

export function emitHatch(out: DxfGroup[], data: DxfHatch, version: string): void {
  if (!data.paths.length) throw new RangeError('Missing DXF hatch boundary')
  if (data.gradient && version < 'AC1018') throw new RangeError('DXF gradients require AC1018')
  const polygon = data.type === 'MPOLYGON'
  const pattern = data.pattern
  const solid = data.solid ?? !pattern
  if ((!solid && !pattern) || (pattern && !data.name) ||
    (!solid && (data.gradient?.active ?? data.gradient?.stops.length))) throw new RangeError('Invalid DXF hatch pattern')
  out.push(tag(100, polygon ? 'AcDbMPolygon' : 'AcDbHatch'))
  if (polygon) out.push(tag(70, data.polygonVersion ?? 1))
  out.push(...point(10, [0, 0, data.elevation ?? 0]), ...point(210, data.extrusion ?? [0, 0, 1]),
    tag(2, data.name ?? 'SOLID'), tag(polygon ? 71 : 70, solid ? 1 : 0))
  if (!polygon) out.push(tag(71, data.associative ? 1 : 0))
  out.push(tag(91, data.paths.length))
  for (const path of data.paths) emitPath(out, path, polygon)
  if (!polygon) out.push(tag(75, whole(data.style ?? 0, 0, 2)))
  out.push(tag(76, whole(data.patternType ?? 1, 0, 2)))
  if (pattern) {
    out.push(tag(52, pattern.angle), tag(41, positive(pattern.scale)))
    if (polygon && data.annotated !== undefined) out.push(tag(73, data.annotated ? 1 : 0))
    out.push(tag(77, pattern.double ? 1 : 0), tag(78, whole(pattern.lines.length, 0, 32767)))
    for (const line of pattern.lines) {
      out.push(tag(53, line.angle), tag(43, line.base[0]), tag(44, line.base[1]),
        tag(45, line.offset[0]), tag(46, line.offset[1]), tag(79, whole(line.dashes.length, 0, 32767)))
      for (const d of line.dashes) out.push(tag(49, d))
    }
  }
  if (polygon) {
    if (data.fillColor !== undefined) out.push(tag(63, data.fillColor))
    out.push(...pair(11, data.offset ?? [0, 0]), tag(99, data.degenerate ?? 0))
  } else {
    if (data.pixelSize !== undefined) out.push(tag(47, data.pixelSize))
    out.push(tag(98, data.seeds?.length ?? 0))
    for (const seed of data.seeds ?? []) out.push(...pair(10, seed))
  }
  if (data.gradient) emitGradient(out, data.gradient)
}
