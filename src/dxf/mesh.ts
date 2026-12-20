import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import type { DxfGroup } from './groups.js'
import { Fields, point, tag, whole } from './fields.js'

export interface DxfMesh {
  type: 'MESH'
  meshVersion?: number
  blendCrease?: boolean
  subdivision?: number
  vertices: readonly DxfPoint[]
  faces: readonly (readonly number[])[]
  edges?: readonly (readonly [number, number])[]
  creases?: readonly number[]
  /** Per-subentity property records, including their 91 and 92 headers. */
  overrides?: readonly (readonly DxfGroup[])[]
}

function validate(mesh: DxfMesh): void {
  const n = mesh.vertices.length
  if (n < 3 || !mesh.faces.length) throw new RangeError('Empty DXF mesh')
  for (const face of mesh.faces) {
    if (face.length < 3) throw new RangeError('Invalid DXF face size')
    for (const vertex of face) whole(vertex, 0, n - 1)
  }
  for (const [a, b] of mesh.edges ?? []) {
    whole(a, 0, n - 1)
    whole(b, 0, n - 1)
    if (a === b) throw new RangeError('Invalid DXF edge')
  }
  if (mesh.creases?.length && mesh.creases.length !== mesh.edges?.length) {
    throw new RangeError('Invalid DXF crease count')
  }
  whole(mesh.subdivision ?? 0, 0, 2147483647)
  for (const fields of mesh.overrides ?? []) {
    if (fields[0]?.code !== 91 || fields[1]?.code !== 92 ||
      fields.some((g, i) => g.code === 0 || g.code === 100 || (i > 0 && g.code === 91))) {
      throw new RangeError('Invalid DXF mesh property override')
    }
  }
}

export function dxfMesh(record: DxfRecord): DxfMesh {
  if (record.type !== 'MESH') throw new RangeError('Expected DXF MESH')
  const f = new Fields(record, 'AcDbSubDMesh')
  const meshVersion = f.number(71), blendCrease = f.flag(72), subdivision = f.number(91)
  const vertices: DxfPoint[] = [], faces: number[][] = [], edges: [number, number][] = []
  const creases: number[] = [], overrides: DxfGroup[][] = []
  for (let n = f.count(92); n > 0; n--) vertices.push(f.point(10))
  // Group 93 counts the integers, including each face's length prefix.
  for (let remaining = f.count(93); remaining > 0;) {
    const size = f.count(90)
    if (size + 1 > remaining) throw new SyntaxError('DXF face exceeds list size')
    const face: number[] = []
    for (let j = 0; j < size; j++) face.push(f.number(90))
    faces.push(face)
    remaining -= size + 1
  }
  for (let n = f.count(94); n > 0; n--) edges.push([f.number(90), f.number(90)])
  for (let n = f.count(95); n > 0; n--) creases.push(f.number(140))
  if (f.is(90)) {
    for (let n = f.count(90); n > 0; n--) {
      const marker = f.number(91), count = f.count(92)
      overrides.push([tag(91, marker), tag(92, count), ...f.until(91)])
    }
  }
  f.end()
  const mesh: DxfMesh = { type: 'MESH', meshVersion, blendCrease, subdivision, vertices, faces, edges, creases, overrides }
  validate(mesh)
  return mesh
}

export function emitMesh(out: DxfGroup[], mesh: DxfMesh): void {
  validate(mesh)
  out.push(tag(100, 'AcDbSubDMesh'), tag(71, mesh.meshVersion ?? 2), tag(72, mesh.blendCrease ? 1 : 0),
    tag(91, mesh.subdivision ?? 0), tag(92, mesh.vertices.length))
  for (const v of mesh.vertices) out.push(...point(10, v))
  out.push(tag(93, mesh.faces.reduce((n, face) => n + face.length + 1, 0)))
  for (const face of mesh.faces) {
    out.push(tag(90, face.length))
    for (const id of face) out.push(tag(90, id))
  }
  out.push(tag(94, mesh.edges?.length ?? 0))
  for (const [a, b] of mesh.edges ?? []) out.push(tag(90, a), tag(90, b))
  out.push(tag(95, mesh.creases?.length ?? 0))
  for (const c of mesh.creases ?? []) out.push(tag(140, c))
  out.push(tag(90, mesh.overrides?.length ?? 0))
  for (const fields of mesh.overrides ?? []) for (const g of fields) out.push({ ...g })
}
