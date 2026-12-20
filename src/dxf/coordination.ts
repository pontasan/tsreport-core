import type { DxfRecord } from './document.js'
import type { DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import type { DxfPoint3, DxfPrimitiveBounds } from './primitivegeometry.js'
import type { DxfTransform } from './coordinates.js'
import { Fields, tag, point, whole, positive } from './fields.js'
import { objectId } from './namedobjects.js'

export interface DxfCoordinationDefinition {
  type: 'ACDBNAVISWORKSMODELDEF'
  group70?: number
  file: string
  loadOnOpen: boolean
  min: DxfPoint
  max: DxfPoint
  showHost: boolean
}

export interface DxfCoordinationModel {
  type: 'COORDINATION MODEL'
  group70?: number
  definitionKey?: string | readonly string[]
  definitionHandle?: string
  /** Row-major 4 by 4 matrix. The following unit factor is a separate group. */
  transform: readonly number[]
  unitFactor: number
}

export function coordinationName(name: string): string {
  switch (name.toUpperCase()) {
    case 'COORDINATION MODEL': return 'Coordination Model'
    case 'ACDBNAVISWORKSMODELDEF': return 'AcDbNavisworksModelDef'
    default: return name
  }
}

function group70(f: Fields) {
  return f.is(70) ? { group70: whole(f.number(70), -32768, 32767) } : {}
}

function header(marker: string, value?: number) {
  const out = [tag(100, marker)]
  if (value !== undefined) out.push(tag(70, whole(value, -32768, 32767)))
  return out
}

function state(f: Fields) {
  const value = f.take(290)
  if (typeof value !== 'boolean') throw new SyntaxError('Invalid DXF coordination model flag')
  return value
}

export function coordinationDefinition(r: DxfRecord): DxfCoordinationDefinition {
  const f = new Fields(r, 'AcDbNavisworksModelDef')
  const result: DxfCoordinationDefinition = { type: 'ACDBNAVISWORKSMODELDEF', ...group70(f), file: f.text(1), loadOnOpen: state(f), min: f.point(10), max: f.point(11), showHost: state(f) }
  f.end()
  return result
}

export function coordinationDefinitionFields(d: DxfCoordinationDefinition): DxfGroup[] {
  if (typeof d.loadOnOpen !== 'boolean' || typeof d.showHost !== 'boolean') throw new RangeError('Invalid DXF coordination model flag')
  const out = header('AcDbNavisworksModelDef', d.group70)
  const extents = [...point(10, d.min), ...point(11, d.max)]
  if (!extents.every(g => Number.isFinite(g.value))) throw new RangeError('Invalid DXF model extents')
  out.push(tag(1, d.file), tag(290, d.loadOnOpen), ...extents, tag(290, d.showHost))
  return out
}

function matrix(model: DxfCoordinationModel) {
  const m = model.transform
  if (m.length !== 16 || !m.every(Number.isFinite)) throw new RangeError('DXF coordination model requires 16 finite entries')
  return m
}

export function dxfCoordinationModel(r: DxfRecord): DxfCoordinationModel {
  if (r.type !== 'COORDINATION MODEL') throw new RangeError('Expected DXF coordination model')
  const f = new Fields(r, 'AcDbNavisworksModel')
  const flags = group70(f), definitionHandle = f.text(340)
  objectId(definitionHandle)
  const transform = Array.from({ length: 16 }, () => f.number(40))
  const unitFactor = positive(f.number(40))
  f.end()
  return { type: r.type, ...flags, definitionHandle, transform, unitFactor }
}

export function dxfCoordinationModelFields(model: DxfCoordinationModel): DxfGroup[] {
  if (model.type !== 'COORDINATION MODEL' || !model.definitionHandle) throw new RangeError('Missing DXF coordination model definition')
  objectId(model.definitionHandle)
  const out = header('AcDbNavisworksModel', model.group70)
  out.push(tag(340, model.definitionHandle))
  for (const n of matrix(model)) out.push(tag(40, n))
  out.push(tag(40, positive(model.unitFactor)))
  return out
}

function project(model: DxfCoordinationModel, p: DxfPoint, units: 'matrix' | 'source') {
  if (units !== 'source' && units !== 'matrix') throw new RangeError('Unknown DXF coordination model units')
  const m = matrix(model), factor = units === 'source' ? positive(model.unitFactor) : 1
  const x = p[0] * factor, y = p[1] * factor, z = (p[2] ?? 0) * factor
  const row = (k: number) => m[k]! * x + m[k + 1]! * y + m[k + 2]! * z + m[k + 3]!
  const w = row(12)
  if (!w || !Number.isFinite(w)) throw new RangeError('Undefined DXF model projection')
  const result: DxfPoint3 = [row(0) / w, row(4) / w, row(8) / w]
  if (!result.every(Number.isFinite)) throw new RangeError('Invalid DXF model coordinates')
  return { result, w }
}

/** Choose source for unconverted model coordinates, matrix for coordinates already in insertion units. */
export function dxfCoordinationPoint(model: DxfCoordinationModel, p: DxfPoint, units: 'matrix' | 'source'): DxfPoint3 {
  return project(model, p, units).result
}

/** Transform all corners of an explicitly supplied input box. */
export function dxfCoordinationBounds(model: DxfCoordinationModel, box: { min: DxfPoint; max: DxfPoint }, units: 'matrix' | 'source'): DxfPrimitiveBounds {
  const min: DxfPoint3 = [Infinity, Infinity, Infinity], max: DxfPoint3 = [-Infinity, -Infinity, -Infinity]
  const sides = [box.min, box.max] as const
  let sign = 0
  for (const axis of [0, 1, 2] as const) if ((box.min[axis] ?? 0) > (box.max[axis] ?? 0)) throw new RangeError('Reversed DXF model extents')
  for (const x of sides) for (const y of sides) for (const z of sides) {
    const { result, w } = project(model, [x[0], y[1], z[2] ?? 0], units)
    if (sign && Math.sign(w) !== sign) throw new RangeError('Unbounded DXF model projection')
    sign = Math.sign(w)
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], result[axis])
      max[axis] = Math.max(max[axis], result[axis])
    }
  }
  return { min, max }
}

/** Apply a drawing-space affine transform after the stored homogeneous placement. */
export function dxfTransformCoordinationModel(model: DxfCoordinationModel, after: DxfTransform): DxfCoordinationModel {
  const m = matrix(model), transform = m.slice()
  for (let row = 0; row < 12; row += 4) for (let j = 0; j < 4; j++) {
    const v = after[row]! * m[j]! + after[row + 1]! * m[j + 4]! + after[row + 2]! * m[j + 8]! + after[row + 3]! * m[j + 12]!
    if (!Number.isFinite(v)) throw new RangeError('Invalid DXF model transform')
    transform[row + j] = v
  }
  return { ...model, transform }
}
