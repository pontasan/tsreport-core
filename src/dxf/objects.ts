import { replaceDxfRecord, type DxfRecord } from './document.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import type { DxfXY } from './hatch.js'
import { Fields, point, pair, tag, whole } from './fields.js'

export interface DxfLayerIndex {
  type: 'LAYER_INDEX'
  timestamp: number
  /** Preserve files that place group 40 after AcDbLayerIndex. */
  timestampInLayer?: boolean
  entries: readonly { layer: string; buffer: string; count: number }[]
}

export interface DxfLayerFilter {
  type: 'LAYER_FILTER'
  layers: readonly string[]
}

function checkName(name: string) {
  if (!name.trim() || /[\x00\r\n]/.test(name)) throw new RangeError('Invalid DXF layer name')
}

export type DxfObjectData =
  | DxfLayerIndex
  | DxfLayerFilter
  | { type: 'IDBUFFER'; references: readonly string[] }
  | { type: 'SPATIAL_INDEX'; timestamp: number }
  | {
    type: 'SPATIAL_FILTER'
    boundary: readonly DxfXY[]
    normal: DxfPoint
    origin: DxfPoint
    enabled: boolean
    front?: number
    back?: number
    inverseInsert: readonly number[]
    toClip: readonly number[]
  }
  | {
    type: 'RENDERENVIRONMENT'
    version: number
    fog: boolean
    backgroundFog: boolean
    color: readonly [number, number, number]
    density: DxfXY
    distance: DxfXY
    useImage: boolean
    image: string
  }
  | {
    type: 'RENDERGLOBAL'
    version: number
    procedure: number
    destination: number
    save: boolean
    filename: string
    width: number
    height: number
    presetsFirst: boolean
    highInfo: boolean
  }

function matrix(f: Fields): number[] {
  const values: number[] = []
  for (let i = 0; i < 12; i++) values.push(f.number(40))
  return values
}

function boolean(f: Fields): boolean {
  const value = f.take(290)
  if (typeof value !== 'boolean') throw new SyntaxError('Invalid DXF render flag')
  return value
}

function validate(data: DxfObjectData): void {
  switch (data.type) {
    case 'SPATIAL_FILTER':
      whole(data.boundary.length, 2, 32767)
      if (data.inverseInsert.length !== 12 || data.toClip.length !== 12) {
        throw new RangeError('Expected two DXF matrices with 12 values each')
      }
      if (!Math.hypot(data.normal[0], data.normal[1], data.normal[2] ?? 0)) throw new RangeError('Invalid clip plane normal')
      break
    case 'IDBUFFER':
      for (const id of data.references) {
        if (!/^[A-F0-9]{1,16}$/i.test(id)) throw new RangeError('Invalid DXF reference')
      }
      break
    case 'RENDERENVIRONMENT':
      for (const value of data.color) whole(value, 0, 255)
      for (const value of [...data.density, ...data.distance]) {
        if (!(value >= 0 && value <= 100)) throw new RangeError('Expected a DXF percentage')
      }
      break
    case 'RENDERGLOBAL':
      whole(data.procedure, 0, 2)
      whole(data.destination, 0, 1)
      whole(data.width, 1, 0x7fffffff)
      whole(data.height, 1, 0x7fffffff)
      break
    case 'LAYER_FILTER':
      for (const name of data.layers) checkName(name)
      break
    case 'LAYER_INDEX':
      for (const row of data.entries) {
        checkName(row.layer)
        if (!/^[A-F0-9]{1,16}$/i.test(row.buffer)) throw new RangeError('Invalid DXF layer buffer handle')
        whole(row.count, 0, 0x7fffffff)
      }
      if (!Number.isFinite(data.timestamp)) throw new RangeError('Invalid DXF layer index timestamp')
      break
    case 'SPATIAL_INDEX': break
    default: throw new RangeError('Unsupported DXF object data')
  }
}

export function dxfObjectData(record: DxfRecord): DxfObjectData {
  let data: DxfObjectData
  const type = record.type
  switch (type) {
    case 'IDBUFFER': {
      const f = new Fields(record, 'AcDbIdBuffer')
      const references: string[] = []
      while (f.is(330)) references.push(f.text(330))
      f.end()
      data = { type, references }
      break
    }
    case 'LAYER_FILTER': {
      new Fields(record, 'AcDbFilter').end()
      const f = new Fields(record, 'AcDbLayerFilter')
      const layers: string[] = []
      while (f.is(8)) layers.push(f.text(8))
      f.end()
      data = { type, layers }
      break
    }
    case 'LAYER_INDEX': {
      const parent = new Fields(record, 'AcDbIndex'), f = new Fields(record, 'AcDbLayerIndex')
      const timestampInLayer = !parent.is(40)
      const timestamp = (timestampInLayer ? f : parent).number(40)
      parent.end()
      const entries = []
      while (f.is(8)) entries.push({ layer: f.text(8), buffer: f.text(360), count: f.number(90) })
      f.end()
      data = { type, timestamp, entries }
      if (timestampInLayer) data.timestampInLayer = true
      break
    }
    case 'SPATIAL_INDEX': {
      const f = new Fields(record, 'AcDbIndex')
      data = { type, timestamp: f.number(40) }
      f.end()
      new Fields(record, 'AcDbSpatialIndex').end()
      break
    }
    case 'SPATIAL_FILTER': {
      const f = new Fields(record, 'AcDbSpatialFilter')
      const boundary: DxfXY[] = []
      for (let n = f.count(70); n > 0; n--) boundary.push(f.pair(10))
      const normal = f.point(210), origin = f.point(11), enabled = f.flag(71)
      const front = f.flag(72) ? f.number(40) : undefined
      const back = f.flag(73) ? f.number(41) : undefined
      data = { type, boundary, normal, origin, enabled, inverseInsert: matrix(f), toClip: matrix(f) }
      if (front !== undefined) data.front = front
      if (back !== undefined) data.back = back
      f.end()
      break
    }
    case 'RENDERENVIRONMENT': {
      const f = new Fields(record, 'AcDbRenderEnvironment')
      data = {
        type, version: f.number(90), fog: boolean(f), backgroundFog: boolean(f),
        color: [f.number(280), f.number(280), f.number(280)],
        density: [f.number(40), f.number(40)], distance: [f.number(40), f.number(40)],
        useImage: boolean(f), image: f.text(1),
      }
      f.end()
      break
    }
    case 'RENDERGLOBAL': {
      const f = new Fields(record, 'AcDbRenderGlobal')
      data = {
        type, version: f.number(90), procedure: f.number(90), destination: f.number(90),
        save: boolean(f), filename: f.text(1), width: f.number(90), height: f.number(90),
        presetsFirst: boolean(f), highInfo: boolean(f),
      }
      f.end()
      break
    }
    default: throw new RangeError('Unsupported DXF object ' + type)
  }
  validate(data)
  return data
}

/** Emit subclass groups only. The caller supplies ownership and handle fields. */
export function dxfObjectFields(data: DxfObjectData): DxfGroup[] {
  validate(data)
  switch (data.type) {
    case 'IDBUFFER':
      return [tag(100, 'AcDbIdBuffer'), ...data.references.map(id => tag(330, id))]
    case 'LAYER_FILTER':
      return [tag(100, 'AcDbFilter'), tag(100, 'AcDbLayerFilter'), ...data.layers.map(name => tag(8, name))]
    case 'LAYER_INDEX': {
      const groups = [tag(100, 'AcDbIndex')]
      if (!data.timestampInLayer) groups.push(tag(40, data.timestamp))
      groups.push(tag(100, 'AcDbLayerIndex'))
      if (data.timestampInLayer) groups.push(tag(40, data.timestamp))
      for (const row of data.entries) groups.push(tag(8, row.layer), tag(360, row.buffer), tag(90, row.count))
      return groups
    }
    case 'SPATIAL_INDEX':
      return [tag(100, 'AcDbIndex'), tag(40, data.timestamp), tag(100, 'AcDbSpatialIndex')]
    case 'SPATIAL_FILTER': {
      const groups = [tag(100, 'AcDbFilter'), tag(100, 'AcDbSpatialFilter'), tag(70, data.boundary.length)]
      for (const v of data.boundary) groups.push(...pair(10, v))
      groups.push(...point(210, data.normal), ...point(11, data.origin), tag(71, data.enabled ? 1 : 0),
        tag(72, data.front === undefined ? 0 : 1))
      if (data.front !== undefined) groups.push(tag(40, data.front))
      groups.push(tag(73, data.back === undefined ? 0 : 1))
      if (data.back !== undefined) groups.push(tag(41, data.back))
      for (const n of data.inverseInsert) groups.push(tag(40, n))
      for (const n of data.toClip) groups.push(tag(40, n))
      return groups
    }
    case 'RENDERENVIRONMENT':
      return [tag(100, 'AcDbRenderEnvironment'), tag(90, data.version), tag(290, data.fog), tag(290, data.backgroundFog),
      ...data.color.map(c => tag(280, c)), ...data.density.map(n => tag(40, n)), ...data.distance.map(n => tag(40, n)),
      tag(290, data.useImage), tag(1, data.image)]
    case 'RENDERGLOBAL':
      return [tag(100, 'AcDbRenderGlobal'), tag(90, data.version), tag(90, data.procedure), tag(90, data.destination),
      tag(290, data.save), tag(1, data.filename), tag(90, data.width), tag(90, data.height),
      tag(290, data.presetsFirst), tag(290, data.highInfo)]
  }
}

/** Replace a structured object body without changing its common groups or XDATA. */
export function setDxfObjectData(doc: DxfDocument, record: DxfRecord, data: DxfObjectData): void {
  if (record.type !== data.type) throw new RangeError('Mismatched DXF object type')
  replaceDxfRecord(doc, record, updatedObjectFields(record, dxfObjectFields(dxfObjectData(record)), dxfObjectFields(data)))
}

export function updatedObjectFields(record: DxfRecord, before: DxfGroup[], after: DxfGroup[]): DxfGroup[] {
  const start = record.groups.findIndex(g => g.code === 100 && g.value === before[0]!.value)
  if (start < 0) throw new SyntaxError('Missing DXF object subclass')
  const groups = record.groups.slice(0, start)
  let at = start, field = 0
  // Partial edits must never consume an unknown application field.
  for (const g of before) {
    while (record.groups[at]?.code === 999) groups.push(record.groups[at++]!)
    const actual = record.groups[at], value = g.value
    const same = actual?.value === value || (actual?.value instanceof Uint8Array && value instanceof Uint8Array &&
      actual.value.length === value.length && actual.value.every((byte, i) => byte === value[i]))
    if (actual?.code !== g.code || !same) {
      throw new SyntaxError('Unexpected DXF object field')
    }
    if (field < after.length) groups.push(after[field++]!)
    at++
  }
  return groups.concat(after.slice(field), record.groups.slice(at))
}
