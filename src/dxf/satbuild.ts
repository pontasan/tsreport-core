import type { DxfPoint } from './entities.js'
import type { DxfPoint3 } from './primitivegeometry.js'
import { positive } from './fields.js'
import type { DxfSatDocument, DxfSatRecord, DxfSatToken } from './sat.js'

function xyz(p: DxfPoint): DxfPoint3 {
  const [x, y, z = 0] = p
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new RangeError('Invalid SAT coordinate')
  return [x, y, z]
}
function diff(a: DxfPoint3, b: DxfPoint3): DxfPoint3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function dot(a: DxfPoint3, b: DxfPoint3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function cross(a: DxfPoint3, b: DxfPoint3): DxfPoint3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
function unit(v: DxfPoint3): DxfPoint3 {
  const n = Math.hypot(...v)
  if (!Number.isFinite(n) || n === 0) throw new RangeError('Degenerate SAT direction')
  return [v[0] / n, v[1] / n, v[2] / n]
}
function normal(points: DxfPoint3[], ids: number[]): DxfPoint3 {
  const result: DxfPoint3 = [0, 0, 0], o = points[ids[0]!]!
  for (let j = 2; j < ids.length; j++) {
    const n = cross(diff(points[ids[j - 1]!]!, o), diff(points[ids[j]!]!, o))
    result[0] += n[0]
    result[1] += n[1]
    result[2] += n[2]
  }
  return unit(result)
}
function outlineNormal(p: DxfPoint3[], ids: number[], tol: number) {
  if (p.length < 3) throw new RangeError('Expected three or more SAT polygon vertices')
  const n = normal(p, ids), u = unit(diff(p[1]!, p[0]!)), v = cross(n, u)
  const xy = p.map(point => {
    const local = diff(point, p[0]!)
    if (Math.abs(dot(local, n)) > tol) throw new RangeError('Nonplanar SAT polygon')
    return [dot(local, u), dot(local, v)] as const
  })
  function side(a: number, b: number, k: number) {
    const [x, y] = xy[a]!, dx = xy[b]![0] - x, dy = xy[b]![1] - y
    const h = dx * (xy[k]![1] - y) - dy * (xy[k]![0] - x)
    return Math.abs(h) <= tol * Math.hypot(dx, dy) ? 0 : Math.sign(h)
  }
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length
    if (Math.hypot(...diff(p[i]!, p[j]!)) <= tol || !side(i, j, (j + 1) % p.length)) throw new RangeError('Degenerate SAT polygon corner')
    for (let k = i + 2; k < p.length; k++) {
      const l = (k + 1) % p.length
      if (l === i) continue
      const apart = ([0, 1] as const).some(d => Math.min(xy[i]![d], xy[j]![d]) > Math.max(xy[k]![d], xy[l]![d]) + tol ||
        Math.min(xy[k]![d], xy[l]![d]) > Math.max(xy[i]![d], xy[j]![d]) + tol)
      if (!apart && side(i, j, k) * side(i, j, l) <= 0 && side(k, l, i) * side(k, l, j) <= 0) throw new RangeError('Self-intersecting SAT polygon')
    }
  }
  return n
}

function ref(value = -1): DxfSatToken { return { kind: 'reference', value } }
function num(value: number): DxfSatToken { return { kind: 'number', value } }
function word(value: string): DxfSatToken { return { kind: 'word', value } }

/** Create an indexed planar sheet or a closed straight extrusion in SAT 4 format. */
export function createSatPrism(outline: readonly DxfPoint[], extrusion?: DxfPoint, units = 1): DxfSatDocument {
  const resolution = 1e-6, points = outline.map(xyz), count = points.length
  const base = points.map((_, i) => i)
  const n = outlineNormal(points, base, resolution)
  const faces: number[][] = []
  if (extrusion) {
    const d = xyz(extrusion), h = dot(n, d)
    if (Math.abs(h) <= resolution) throw new RangeError('Coplanar SAT extrusion')
    if (h < 0) base.reverse()
    for (let i = 0; i < count; i++) {
      const [x, y, z] = points[i]!
      points.push(xyz([x + d[0], y + d[1], z + d[2]]))
    }
    faces.push([...base].reverse(), base.map(i => i + count))
    for (let i = 0; i < count; i++) {
      const a = base[i]!, b = base[(i + 1) % count]!
      faces.push([a, b, b + count, a + count])
    }
  } else faces.push(base)
  const records: DxfSatRecord[] = []
  function add(type: string, ...tokens: DxfSatToken[]) {
    records.push({ type, tokens: [ref(), ...tokens] })
    return records.length - 1
  }
  add('body', ref(1), ref(), ref())
  add('lump', ref(), ref(2), ref(0))
  add('shell', ref(), ref(), ref(3), ref(), ref(1))
  const faceIds = faces.map(() => add('face'))
  const vertexIds = points.map(p => {
    const point = add('point', ...p.map(num))
    return add('vertex', ref(), ref(point))
  })
  const sides = new Map<string, { edge: number; coedge: number }>()
  for (const [fi, ids] of faces.entries()) {
    const face = faceIds[fi]!, origin = points[ids[0]!]!
    const z = normal(points, ids), x = unit(diff(points[ids[1]!]!, origin))
    const surface = add('plane-surface', ...origin.map(num), ...z.map(num), ...x.map(num), word('forward_v'), word('I'), word('I'), word('I'), word('I'))
    const loop = add('loop', ref(), ref(records.length + 1), ref(face))
    records[face]!.tokens.push(ref(faceIds[fi + 1]), ref(loop), ref(2), ref(), ref(surface), word('forward'), word(extrusion ? 'single' : 'double'))
    if (!extrusion) records[face]!.tokens.push(word('out'))
    const ring = ids.map(() => add('coedge'))
    for (const [j, a] of ids.entries()) {
      const b = ids[(j + 1) % ids.length]!, id = ring[j]!
      const pair = sides.get(b + '/' + a)
      let edge: number
      if (pair) {
        edge = pair.edge
        records[pair.coedge]!.tokens[3] = ref(id)
        sides.delete(b + '/' + a)
      } else {
        const curve = add('straight-curve', ...points[a]!.map(num), ...unit(diff(points[b]!, points[a]!)).map(num), word('I'), word('I'))
        edge = add('edge', ref(vertexIds[a]), ref(vertexIds[b]), ref(id), ref(curve), word('forward'))
        records[vertexIds[a]!]!.tokens[1] = ref(edge)
        records[vertexIds[b]!]!.tokens[1] = ref(edge)
        sides.set(a + '/' + b, { edge, coedge: id })
      }
      records[id]!.tokens.push(ref(ring[(j + 1) % ids.length]), ref(ring[(j + ids.length - 1) % ids.length]), ref(pair?.coedge),
        ref(edge), word(pair ? 'reversed' : 'forward'), ref(loop), ref())
    }
  }
  if (extrusion && sides.size) throw new RangeError('Unpaired SAT prism edges')
  return {
    header: {
      version: 400, recordCount: records.length, entityCount: 1, flags: 0,
      source: { producer: 'DXF', system: 'SAT', date: '', prefixed: false, units: positive(units), resolution, normalTolerance: 1e-10 }
    }, records, endMarker: true
  }
}
