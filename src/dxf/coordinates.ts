import type { DxfDocument } from './groups.js'
import type { DxfPoint } from './entities.js'
import { coordinates } from './annotation-fields.js'
import { dxfRecords, dxfValue, type DxfRecord } from './document.js'
import { dxfBlocks, dxfSequences, type DxfSequence } from './sections.js'
import { whole } from './fields.js'

/** Affine transformation. Three rows [x, y, z, translation] in file order. */
export type DxfTransform = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
]

const identity: DxfTransform = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]

function unit(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z)
  if (!length || !Number.isFinite(length)) throw new RangeError('Invalid DXF direction')
  return [x / length, y / length, z / length]
}

/** Object coordinates to world coordinates, using the arbitrary axis rule. */
export function dxfOcsTransform(normal: DxfPoint): DxfTransform {
  const [x, y, z] = unit(normal[0], normal[1], normal[2] ?? 0)
  const [a, b, c] = Math.abs(x) < 1 / 64 && Math.abs(y) < 1 / 64 ? unit(z, 0, -x) : unit(-y, x, 0)
  const [u, v, w] = unit(y * c - z * b, z * a - x * c, x * b - y * a)
  return [a, u, x, 0, b, v, y, 0, c, w, z, 0]
}

export function dxfTransformPoint(m: DxfTransform, p: DxfPoint, vector = false): [number, number, number] {
  const [x, y, z = 0] = p
  return [
    m[0] * x + m[1] * y + m[2] * z + (vector ? 0 : m[3]),
    m[4] * x + m[5] * y + m[6] * z + (vector ? 0 : m[7]),
    m[8] * x + m[9] * y + m[10] * z + (vector ? 0 : m[11]),
  ]
}

export function dxfWorldToOcs(p: DxfPoint, normal: DxfPoint): [number, number, number] {
  const [a, b, c, , d, e, f, , g, h, i] = dxfOcsTransform(normal)
  return dxfTransformPoint([a, d, g, 0, b, e, h, 0, c, f, i, 0], p)
}

/** Apply inner first, followed by outer. */
export function composeDxfTransforms(outer: DxfTransform, inner: DxfTransform): DxfTransform {
  const [a, d, g] = dxfTransformPoint(outer, [inner[0], inner[4], inner[8]], true)
  const [b, e, h] = dxfTransformPoint(outer, [inner[1], inner[5], inner[9]], true)
  const [c, f, i] = dxfTransformPoint(outer, [inner[2], inner[6], inner[10]], true)
  const [x, y, z] = dxfTransformPoint(outer, [inner[3], inner[7], inner[11]])
  return [a, b, c, x, d, e, f, y, g, h, i, z]
}

export interface DxfInsert {
  type: 'INSERT'
  name: string
  position: DxfPoint
  scale?: DxfPoint
  rotation?: number
  rows?: number
  columns?: number
  rowSpacing?: number
  columnSpacing?: number
  extrusion?: DxfPoint
  attributesFollow?: boolean
}

function numeric(record: DxfRecord, code: number, initial: number): number {
  const n = dxfValue(record, code)
  if (n === undefined) return initial
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new SyntaxError('Invalid INSERT group ' + code)
  return n
}

export function dxfInsert(record: DxfRecord): DxfInsert {
  if (record.type !== 'INSERT') throw new RangeError('Expected DXF INSERT')
  const name = dxfValue(record, 2)
  if (typeof name !== 'string' || !name) throw new SyntaxError('Missing DXF block reference name')
  const result: DxfInsert = { type: 'INSERT', name, position: coordinates(record.groups, 10) }
  if ([41, 42, 43].some(code => dxfValue(record, code) !== undefined)) {
    result.scale = [numeric(record, 41, 1), numeric(record, 42, 1), numeric(record, 43, 1)]
    if (result.scale.some(v => v === 0)) throw new RangeError('Zero DXF insert scale')
  }
  if (dxfValue(record, 50) !== undefined) result.rotation = numeric(record, 50, 0)
  if (dxfValue(record, 70) !== undefined) result.columns = whole(numeric(record, 70, 1), 1, 32767)
  if (dxfValue(record, 71) !== undefined) result.rows = whole(numeric(record, 71, 1), 1, 32767)
  if (dxfValue(record, 44) !== undefined) result.columnSpacing = numeric(record, 44, 0)
  if (dxfValue(record, 45) !== undefined) result.rowSpacing = numeric(record, 45, 0)
  if (dxfValue(record, 210) !== undefined) result.extrusion = coordinates(record.groups, 210)
  if (dxfValue(record, 66) !== undefined) result.attributesFollow = whole(numeric(record, 66, 0), 0, 1) === 1
  return result
}

/** Row and column offsets rotate with the array, independently of block scale. */
export function dxfInsertTransform(insert: DxfInsert, base: DxfPoint = [0, 0, 0], row = 0, column = 0): DxfTransform {
  whole(row, 0, whole(insert.rows ?? 1, 1, 32767) - 1)
  whole(column, 0, whole(insert.columns ?? 1, 1, 32767) - 1)
  const [sx, sy, sz = 1] = insert.scale ?? [1, 1, 1]
  if (!sx || !sy || !sz) throw new RangeError('Zero DXF insert scale')
  const [px, py, pz = 0] = insert.position
  const angle = (insert.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
  const x = column * (insert.columnSpacing ?? 0) - sx * base[0]
  const y = row * (insert.rowSpacing ?? 0) - sy * base[1]
  const local: DxfTransform = [
    c * sx, -s * sy, 0, px + c * x - s * y,
    s * sx, c * sy, 0, py + s * x + c * y,
    0, 0, sz, pz - sz * (base[2] ?? 0),
  ]
  return insert.extrusion ? composeDxfTransforms(dxfOcsTransform(insert.extrusion), local) : local
}

export interface DxfPlacement {
  sequence: DxfSequence
  transform: DxfTransform
  layer: string
  paperSpace: boolean
  path: readonly { insert: DxfRecord; row: number; column: number }[]
  /** Attached attribute positions are already expressed in the parent's frame. */
  attached: boolean
}

interface Frame {
  name: string
  records: DxfSequence[]
  next: number
  transform: DxfTransform
  layer: string
  paperSpace: boolean
  path: DxfPlacement['path']
  cell: number
}

/** Enumerate leaf sequences without mutating the document or expanding a
 * potentially huge rectangular array into memory. */
export function* dxfPlacements(doc: DxfDocument): Generator<DxfPlacement> {
  const blocks = new Map<string, { base: DxfPoint; records: DxfSequence[] }>()
  for (const block of dxfBlocks(doc)) {
    const name = block.name.toUpperCase()
    if (blocks.has(name)) throw new SyntaxError('Duplicate DXF block ' + name)
    blocks.set(name, { base: coordinates(block.header.groups, 10), records: dxfSequences(block.records) })
  }
  const stack: Frame[] = [{
    name: '', records: dxfSequences(dxfRecords(doc)), next: 0, transform: identity, layer: '0', paperSpace: false, path: [], cell: 0,
  }]
  const active = new Set<string>()
  while (stack.length) {
    const frame = stack[stack.length - 1]!
    const sequence = frame.records[frame.next]
    if (!sequence) {
      active.delete(frame.name)
      stack.pop()
      continue
    }
    const record = sequence.header
    const localLayer = dxfValue(record, 8) ?? '0'
    if (typeof localLayer !== 'string') throw new SyntaxError('Invalid DXF layer name')
    const layer = localLayer === '0' ? frame.layer : localLayer
    const paperSpace = stack.length === 1 ? dxfValue(record, 67) === 1 : frame.paperSpace
    if (record.type !== 'INSERT') {
      frame.next++
      yield { sequence, transform: frame.transform, layer, paperSpace, path: frame.path, attached: false }
      continue
    }
    const insert = dxfInsert(record)
    const name = insert.name.toUpperCase(), block = blocks.get(name)
    if (!block) throw new RangeError('Undefined DXF block ' + name)
    if (active.has(name)) throw new RangeError('Circular DXF block reference ' + name)
    const columns = insert.columns ?? 1
    const row = Math.floor(frame.cell / columns), column = frame.cell % columns
    if (++frame.cell === columns * (insert.rows ?? 1)) {
      frame.cell = 0
      frame.next++
    }
    const path = [...frame.path, { insert: record, row, column }]
    if (sequence.children.length) {
      // ATTRIB points already include the insertion transformation. Only
      // the rotated displacement of this MINSERT cell remains to be applied.
      const shift = dxfInsertTransform({ ...insert, position: [0, 0, 0], scale: [1, 1, 1] }, [0, 0, 0], row, column)
      const translation: DxfTransform = [1, 0, 0, shift[3], 0, 1, 0, shift[7], 0, 0, 1, shift[11]]
      const transform = composeDxfTransforms(frame.transform, translation)
      for (const attribute of sequence.children) {
        const attrLayer = dxfValue(attribute, 8) ?? '0'
        if (typeof attrLayer !== 'string') throw new SyntaxError('Invalid DXF attribute layer')
        yield {
          sequence: { header: attribute, children: [] }, transform, layer: attrLayer === '0' ? layer : attrLayer,
          paperSpace, path, attached: true
        }
      }
    }
    active.add(name)
    stack.push({
      name, records: block.records, next: 0, cell: 0, layer, paperSpace,
      transform: composeDxfTransforms(frame.transform, dxfInsertTransform(insert, block.base, row, column)),
      path,
    })
  }
}
