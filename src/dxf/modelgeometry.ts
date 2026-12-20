import type { DxfPoint3 } from './primitivegeometry.js'
import type { DxfTransform } from './coordinates.js'
import type { DxfSatDocument, DxfSatRecord, DxfSatToken } from './sat.js'
import { dxfSatTopology, type DxfSatTopology } from './sattopology.js'
import type { DxfSabDocument } from './sab.js'
import { dxfSabTopology, sabFields } from './sabgeometry.js'
import { positive, whole } from './fields.js'
import type { DxfSpline } from './splines.js'

/** Null denotes an unbounded end. */
export type DxfModelInterval = readonly [number | null, number | null]
export type DxfModelCurve = { range: DxfModelInterval } & (
  | { kind: 'line'; origin: DxfPoint3; direction: DxfPoint3 }
  | { kind: 'ellipse'; center: DxfPoint3; normal: DxfPoint3; major: DxfPoint3; ratio: number }
)
export interface DxfModelNet {
  degreeU: number
  degreeV: number
  knotsU: readonly number[]
  knotsV: readonly number[]
  points: readonly DxfPoint3[]
  weights?: readonly number[]
  tolerance: number
}
export type DxfModelSurface = { u: DxfModelInterval; v: DxfModelInterval; reverseV: boolean } & (
  | { kind: 'plane'; origin: DxfPoint3; normal: DxfPoint3; x: DxfPoint3 }
  | { kind: 'cone'; center: DxfPoint3; axis: DxfPoint3; major: DxfPoint3; ratio: number; section: DxfModelInterval; sine: number; cosine: number; scale: number }
  | { kind: 'sphere'; center: DxfPoint3; radius: number; x: DxfPoint3; pole: DxfPoint3 }
  | { kind: 'torus'; center: DxfPoint3; axis: DxfPoint3; major: number; minor: number; x: DxfPoint3 }
  | { kind: 'spline'; net: DxfModelNet; subtype: number }
)
export interface DxfModelTrim {
  curve: DxfSpline
  reversed: boolean
  surface: number
  tolerance: number
  offset: [number, number]
}
export interface DxfModelGeometry {
  topology: DxfSatTopology
  curves: Map<number, DxfModelCurve>
  surfaces: Map<number, DxfModelSurface>
  trims: Map<number, DxfModelTrim>
  /** Local coordinates to drawing coordinates, indexed by body record. */
  placements: Map<number, DxfTransform>
  resolution?: number
}

class Reader {
  i: number
  constructor(readonly fields: readonly DxfSatToken[]) {
    if (fields[0]?.kind !== 'reference') throw new SyntaxError('Missing modeler attribute pointer')
    this.i = fields[1]?.kind === 'number' && fields[2]?.kind === 'reference' ? 3 : 1
  }
  take() {
    const t = this.fields[this.i++]
    if (!t) throw new SyntaxError('Incomplete DXF model geometry')
    return t
  }
  number() {
    const t = this.take()
    if (t.kind !== 'number' || !Number.isFinite(t.value)) throw new SyntaxError('Invalid numeric model field')
    return t.value
  }
  markerZero() { if (this.number() !== 0) throw new SyntaxError('Unsupported model extension') }
  count() { return whole(this.number(), 0, this.fields.length) }
  xyz(): DxfPoint3 { return [this.number(), this.number(), this.number()] }
  flag(no: string, yes: string) {
    const t = this.take()
    if (t.kind === 'number' && (t.value === 0 || t.value === 1)) return t.value === 1
    if (t.kind === 'word' && (t.value === no || t.value === yes)) return t.value === yes
    throw new SyntaxError('Expected model flag ' + no + ' or ' + yes)
  }
  marker(name: string) {
    const t = this.take()
    if (t.kind !== 'word' || t.value !== name) throw new SyntaxError('Expected model field ' + name)
  }
  brace(kind: 'open' | 'close') {
    if (this.take().kind !== kind) throw new SyntaxError('Invalid model subtype boundary')
  }
  interval(): DxfModelInterval {
    return [this.flag('I', 'F') ? this.number() : null, this.flag('I', 'F') ? this.number() : null]
  }
  range() { return { u: this.interval(), v: this.interval() } }
  end() { if (this.i !== this.fields.length) throw new SyntaxError('Unexpected model geometry extension') }
}

function curve(r: DxfSatRecord): DxfModelCurve {
  const f = new Reader(r.tokens)
  const v: DxfModelCurve = r.type === 'straight-curve' ?
    { kind: 'line', origin: f.xyz(), direction: f.xyz(), range: f.interval() } :
    { kind: 'ellipse', center: f.xyz(), normal: f.xyz(), major: f.xyz(), ratio: positive(f.number()), range: f.interval() }
  f.end()
  return v
}
function knots(f: Reader, n: number, degree: number) {
  if (n < 2 || degree < 1) throw new SyntaxError('Missing spline span')
  const k: number[] = []
  for (let i = 0; i < n; i++) {
    const value = f.number(), count = f.count()
    if (!count || count > degree + 1 || i && value <= k[k.length - 1]!) throw new SyntaxError('Invalid model knot runs')
    const copies = count + Number(i === 0 || i === n - 1)
    if (k.length + copies > f.fields.length || copies > degree + 1) throw new SyntaxError('Invalid model multiplicity')
    for (let j = 0; j < copies; j++)k.push(value)
  }
  if (k.length < 2 * (degree + 1)) throw new SyntaxError('Insufficient model knots')
  return k
}
function net(f: Reader): DxfModelNet {
  f.marker('full')
  const rational = f.flag('nubs', 'nurbs')
  const degreeU = f.count(), degreeV = f.count()
  f.marker('open')
  f.marker('open')
  f.marker('none')
  f.marker('none')
  const n = f.count(), m = f.count()
  const knotsU = knots(f, n, degreeU), knotsV = knots(f, m, degreeV)
  const count = (knotsU.length - degreeU - 1) * (knotsV.length - degreeV - 1)
  if (count > f.fields.length) throw new SyntaxError('Missing spline controls')
  const points: DxfPoint3[] = [], weights: number[] | undefined = rational ? [] : undefined
  for (let j = 0; j < count; j++) {
    points.push(f.xyz())
    if (weights) weights.push(positive(f.number()))
  }
  const tolerance = f.number()
  for (let j = 0; j < 6; j++)f.markerZero()
  f.range()
  return { degreeU, degreeV, knotsU, knotsV, points, weights, tolerance }
}
function surface(r: DxfSatRecord, subtype: number): DxfModelSurface {
  const f = new Reader(r.tokens)
  let value: DxfModelSurface
  switch (r.type) {
    case 'plane-surface':
      value = { kind: 'plane', origin: f.xyz(), normal: f.xyz(), x: f.xyz(), reverseV: f.flag('forward_v', 'reverse_v'), ...f.range() }
      break
    case 'cone-surface':
      value = {
        kind: 'cone', center: f.xyz(), axis: f.xyz(), major: f.xyz(), ratio: positive(f.number()), section: f.interval(),
        sine: f.number(), cosine: f.number(), scale: f.number(), reverseV: f.flag('forward', 'reversed'), ...f.range()
      }
      break
    case 'sphere-surface':
      value = { kind: 'sphere', center: f.xyz(), radius: f.number(), x: f.xyz(), pole: f.xyz(), reverseV: f.flag('forward_v', 'reverse_v'), ...f.range() }
      break
    case 'torus-surface':
      value = { kind: 'torus', center: f.xyz(), axis: f.xyz(), major: f.number(), minor: f.number(), x: f.xyz(), reverseV: f.flag('forward_v', 'reverse_v'), ...f.range() }
      break
    case 'spline-surface': {
      const reverseV = f.flag('forward', 'reversed')
      f.brace('open')
      f.marker('exactsur')
      const data = net(f)
      f.brace('close')
      value = { kind: 'spline', net: data, subtype, reverseV, ...f.range() }
      break
    }
    default: throw new RangeError('Unsupported modeler surface ' + r.type)
  }
  f.end()
  return value
}
function trim(r: DxfSatRecord, subtypes: Map<number, number>): DxfModelTrim {
  const f = new Reader(r.tokens)
  f.markerZero()
  const reversed = f.flag('forward', 'reversed')
  f.brace('open')
  f.marker('exppc')
  const rational = f.flag('nubs', 'nurbs'), degree = f.count()
  f.marker('open')
  const k = knots(f, f.count(), degree)
  const points: DxfPoint3[] = [], weights: number[] | undefined = rational ? [] : undefined
  for (let j = 0; j < k.length - degree - 1; j++) {
    points.push([f.number(), f.number(), 0])
    if (weights) weights.push(positive(f.number()))
  }
  const tolerance = f.number()
  f.marker('spline')
  f.marker('forward')
  f.brace('open')
  f.marker('ref')
  const id = subtypes.get(whole(f.number(), 0, 0x7fffffff))
  if (id === undefined) throw new SyntaxError('Missing spline subtype reference')
  f.brace('close')
  f.range()
  f.brace('close')
  const offset: [number, number] = [f.number(), f.number()]
  f.end()
  return { curve: { type: 'SPLINE', controlPoints: points, degree, knots: k, weights }, tolerance, surface: id, reversed, offset }
}

function placement(t: DxfSatTopology['transforms'][number]): DxfTransform {
  const b = t.basis, s = t.scale, [x, y, z] = t.translation
  return [s * b[0]!, s * b[3]!, s * b[6]!, x, s * b[1]!, s * b[4]!, s * b[7]!, y, s * b[2]!, s * b[5]!, s * b[8]!, z]
}

export function dxfModelGeometry(doc: DxfSatDocument | DxfSabDocument): DxfModelGeometry {
  const isBinary = 'signature' in doc
  const topology = isBinary ? dxfSabTopology(doc) : dxfSatTopology(doc)
  const curves = new Map<number, DxfModelCurve>(), surfaces = new Map<number, DxfModelSurface>(), trims = new Map<number, DxfModelTrim>()
  const subtypes = new Map<number, number>(), pending = new Map<number, DxfSatRecord>()
  let ordinal = 0
  for (const [id, source] of doc.records.entries()) {
    const type = 'type' in source ? source.type : source.name.join('-')
    const start = ordinal
    for (const [i, t] of source.tokens.entries()) {
      const open = 'tag' in t ? t.tag === 15 : t.kind === 'open'
      const after = source.tokens[i + 1]
      if (open && !(after && 'value' in after && after.value === 'ref')) ordinal++
    }
    if (!type.endsWith('-curve') && !type.endsWith('-surface') && type !== 'pcurve') continue
    const r = 'type' in source ? source : sabFields(source)
    if (type === 'straight-curve' || type === 'ellipse-curve') curves.set(id, curve(r))
    else if (type === 'pcurve') pending.set(id, r)
    else if (type.endsWith('-surface')) {
      const s = surface(r, start)
      if (s.kind === 'spline') subtypes.set(start, id)
      surfaces.set(id, s)
    } else throw new RangeError('Unsupported modeler curve ' + type)
  }
  for (const [id, r] of pending) trims.set(id, trim(r, subtypes))
  const placements = new Map<number, DxfTransform>()
  const transforms = new Map(topology.transforms.map(t => [t.id, placement(t)]))
  for (const b of topology.bodies) placements.set(b.id, b.transform < 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : transforms.get(b.transform)!)
  return { topology, curves, surfaces, trims, placements, resolution: isBinary ? doc.resolution : doc.header.source?.resolution }
}
