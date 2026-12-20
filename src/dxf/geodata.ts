import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import { Fields, tag, point, pair, whole } from './fields.js'
import { objectId, recordId, extensionId, objectOwner } from './namedobjects.js'
import { dxfDictionaryIndex, dxfDictionaryEntry, planNamedBody, validRecord } from './directories.js'
import { updatedObjectFields } from './objects.js'
import type { DxfPoint } from './entities.js'
import type { DxfXY } from './hatch.js'

export interface DxfGeoScale {
  method: 1 | 2 | 3 | 4
  userScale: number
  seaLevelCorrection: boolean
  seaLevelElevation: number
  projectionRadius: number
}

export interface DxfLegacyGrid extends DxfGeoScale {
  marker: 'CIVIC3D' | 'CIVIL3D'
  enabled: boolean
  local: DxfXY
  grid: DxfXY
  localNumber: number
  gridNumber: number
  useRotationPoints: boolean
  localRotation: DxfXY
  gridRotation: DxfXY
  angle: number
  azimuth: number
}

export interface DxfGeoMesh {
  points: readonly { source: DxfXY; target: DxfXY }[]
  faces: readonly (readonly [number, number, number])[]
}

export type DxfGeoData = DxfGeoMesh & {
  type: 'GEODATA'
  host: string
  design: DxfPoint
  up: DxfPoint
  definition: string
  geoRss: string
  observationFrom: string
  observationTo: string
  observationCoverage: string
  /** Nonstandard group interleaving. Omit to emit standard order after changing counts. */
  order?: readonly number[]
} & (
    {
      version: 1
      flags: number
      latitude: number
      longitude: number
      elevation: number
      second: DxfPoint
      northAngle: number
      drawingScale: readonly [number, number, number]
      mapUnits: number
      description: string
      datum: string
      units: number
      grid?: DxfLegacyGrid
    } | DxfGeoScale & {
      version: 2 | 3
      coordinateType: 0 | 1 | 2 | 3
      reference: DxfPoint
      north: DxfXY
      horizontalScale: number
      horizontalUnits: number
      verticalScale: number
      verticalUnits: number
      /** Preserve irregular group 303 and 301 boundaries when the text is unchanged. */
      definitionParts?: readonly string[]
    })

function strings(s: string) {
  const result: string[] = []
  let at = 0
  while (s.length - at > 250) {
    let end = at + 250
    if (/[\uD800-\uDBFF]/.test(s[end - 1]!)) end--
    result.push(s.slice(at, end))
    at = end
  }
  result.push(s.slice(at))
  return result
}

function putScale(out: DxfGroup[], v: DxfGeoScale) {
  out.push(tag(95, whole(v.method, 1, 4)), tag(141, v.userScale), tag(294, v.seaLevelCorrection), tag(142, v.seaLevelElevation), tag(143, v.projectionRadius))
}

function putMesh(out: DxfGroup[], v: DxfGeoData) {
  const code = v.version === 1 ? 12 : 13
  out.push(tag(v.version === 1 ? 92 : 93, whole(v.points.length, 0, 0x7fffffff)))
  function faces() {
    out.push(tag(96, whole(v.faces.length, 0, 0x7fffffff)))
    for (const [a, b, c] of v.faces) {
      const max = v.points.length - 1
      if (a === b || a === c || b === c) throw new RangeError('Repeated DXF geographic face vertex')
      out.push(tag(97, whole(a, 0, max)), tag(98, whole(b, 0, max)), tag(99, whole(c, 0, max)))
    }
  }
  if (v.version === 1) faces()
  for (const p of v.points) out.push(...pair(code, p.source), ...pair(code + 1, p.target))
  if (v.version !== 1) faces()
}

function emit(v: DxfGeoData) {
  if (v.type !== 'GEODATA' || objectId(v.host) === '0') throw new RangeError('Expected DXF geographic host')
  const out = [tag(100, 'AcDbGeoData'), tag(90, whole(v.version, 1, 3)), tag(330, v.host)]
  if (v.version === 1) {
    out.push(tag(70, whole(v.flags, -32768, 32767)), tag(40, v.latitude), tag(41, v.longitude), tag(42, v.elevation),
      ...point(10, v.design), ...point(11, v.second), ...point(210, v.up), tag(52, v.northAngle),
      tag(43, v.drawingScale[0]), tag(44, v.drawingScale[1]), tag(45, v.drawingScale[2]), tag(46, v.mapUnits),
      tag(301, v.definition), tag(302, v.geoRss), tag(303, v.description), tag(304, v.datum))
  } else {
    out.push(tag(70, whole(v.coordinateType, 0, 3)), ...point(10, v.design), ...point(11, v.reference),
      tag(40, v.horizontalScale), tag(91, whole(v.horizontalUnits, 0, 0x7fffffff)), tag(41, v.verticalScale), tag(92, whole(v.verticalUnits, 0, 0x7fffffff)),
      ...point(210, v.up), ...pair(12, v.north))
    putScale(out, v)
    const parts = v.definitionParts?.length && v.definitionParts.join('') === v.definition ? v.definitionParts : strings(v.definition)
    for (const [i, part] of parts.entries()) out.push(tag(i + 1 === parts.length ? 301 : 303, part))
    out.push(tag(302, v.geoRss))
  }
  out.push(tag(305, v.observationFrom), tag(306, v.observationTo), tag(307, v.observationCoverage))
  if (v.version === 1) out.push(tag(91, whole(v.units, 0, 0x7fffffff)))
  putMesh(out, v)
  if (v.version === 1 && v.grid) {
    const g = v.grid
    if (g.marker !== 'CIVIC3D' && g.marker !== 'CIVIL3D') throw new RangeError('Invalid DXF grid marker')
    out.push(tag(3, g.marker + '_DATA_BEGIN'), tag(292, g.enabled), ...pair(14, g.local), ...pair(15, g.grid),
      tag(93, whole(g.localNumber, -0x80000000, 0x7fffffff)), tag(94, whole(g.gridNumber, -0x80000000, 0x7fffffff)),
      tag(293, g.useRotationPoints), ...pair(16, g.localRotation), ...pair(17, g.gridRotation), tag(54, g.angle), tag(140, g.azimuth))
    putScale(out, g)
    out.push(tag(4, g.marker + '_DATA_END'))
  }
  for (const field of out) if (field.value === undefined || typeof field.value === 'number' && !Number.isFinite(field.value)) throw new RangeError('Invalid DXF geographic field ' + field.code)
  return out
}

function rearrange(groups: DxfGroup[], order: readonly number[]) {
  if (order.length !== groups.length - 1) throw new RangeError('Stale DXF geographic order')
  const buckets = new Map<number, DxfGroup[]>()
  for (let i = groups.length - 1; i > 0; i--) {
    const g = groups[i]!
    const list = buckets.get(g.code)
    if (list) list.push(g)
    else buckets.set(g.code, [g])
  }
  return [groups[0]!, ...order.map(code => {
    const item = buckets.get(code)?.pop()
    if (!item) throw new RangeError('Invalid DXF geographic order')
    return item
  })]
}

export function dxfGeoDataFields(v: DxfGeoData): DxfGroup[] {
  const out = emit(v)
  return v.order ? rearrange(out, v.order) : out
}

/** Group 330 before the subclass owns the record. Inside the subclass it identifies the host. */
export function dxfGeoData(r: DxfRecord): DxfGeoData {
  if (r.type !== 'GEODATA') throw new RangeError('Expected DXF GEODATA')
  const f = new Fields(r, 'AcDbGeoData')
  const fields = f.until(-1)
  f.end()
  const values = new Map<number, DxfGroup[]>()
  for (let i = fields.length - 1; i >= 0; i--) {
    const g = fields[i]!
    const list = values.get(g.code)
    if (list) list.push(g)
    else values.set(g.code, [g])
  }
  function take(code: number) {
    const g = values.get(code)?.pop()
    if (!g) throw new SyntaxError('Missing DXF geographic field ' + code)
    return g.value
  }
  function num(code: number) {
    const v = take(code)
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new SyntaxError('Invalid DXF geographic number ' + code)
    return v
  }
  function text(code: number) {
    const v = take(code)
    if (typeof v !== 'string') throw new SyntaxError('Invalid DXF geographic text ' + code)
    return v
  }
  function flag(code: number) {
    const v = take(code)
    if (typeof v !== 'boolean') throw new SyntaxError('Invalid DXF geographic flag ' + code)
    return v
  }
  function xyz(code: number): DxfPoint { return [num(code), num(code + 10), num(code + 20)] }
  function xy(code: number): DxfXY { return [num(code), num(code + 10)] }
  function scale(): DxfGeoScale {
    return { method: whole(num(95), 1, 4) as DxfGeoScale['method'], userScale: num(141), seaLevelCorrection: flag(294), seaLevelElevation: num(142), projectionRadius: num(143) }
  }
  const version = whole(num(90), 1, 3) as 1 | 2 | 3
  const points: { source: DxfXY; target: DxfXY }[] = [], faces: [number, number, number][] = []
  const code = version === 1 ? 12 : 13
  for (let j = whole(num(version === 1 ? 92 : 93), 0, Math.floor(fields.length / 4)); j > 0; j--)points.push({ source: xy(code), target: xy(code + 1) })
  for (let j = whole(num(96), 0, Math.floor(fields.length / 3)); j > 0; j--)faces.push([num(97), num(98), num(99)])
  const common = {
    type: 'GEODATA', host: text(330), design: xyz(10), up: xyz(210), geoRss: text(302),
    observationFrom: text(305), observationTo: text(306), observationCoverage: text(307), points, faces
  } as const
  let data: DxfGeoData
  if (version === 1) {
    data = {
      ...common, version, flags: num(70), latitude: num(40), longitude: num(41), elevation: num(42), second: xyz(11),
      northAngle: num(52), drawingScale: [num(43), num(44), num(45)], mapUnits: num(46), definition: text(301), description: text(303), datum: text(304), units: num(91)
    }
    if (values.has(3)) {
      const begin = text(3)
      if (begin !== 'CIVIC3D_DATA_BEGIN' && begin !== 'CIVIL3D_DATA_BEGIN') throw new SyntaxError('Invalid DXF grid start')
      const marker = begin === 'CIVIC3D_DATA_BEGIN' ? 'CIVIC3D' : 'CIVIL3D'
      if (text(4) !== marker + '_DATA_END') throw new SyntaxError('Invalid DXF grid end')
      data.grid = {
        marker, enabled: flag(292), local: xy(14), grid: xy(15), localNumber: num(93), gridNumber: num(94),
        useRotationPoints: flag(293), localRotation: xy(16), gridRotation: xy(17), angle: num(54), azimuth: num(140), ...scale()
      }
    }
  } else {
    const parts: string[] = []
    while (values.get(303)?.length) parts.push(text(303))
    parts.push(text(301))
    const definition = parts.join('')
    data = {
      ...common, version, coordinateType: whole(num(70), 0, 3) as 0 | 1 | 2 | 3, reference: xyz(11), north: xy(12),
      horizontalScale: num(40), horizontalUnits: num(91), verticalScale: num(41), verticalUnits: num(92), ...scale(), definition
    }
    const normal = strings(definition)
    if (normal.length !== parts.length || normal.some((s, i) => s !== parts[i])) data.definitionParts = parts
  }
  for (const [key, list] of values) if (list.length) throw new SyntaxError('Unexpected DXF geographic field ' + key)
  const normal = emit(data)
  if (fields.some((g, j) => g.code !== normal[j + 1]!.code)) data.order = fields.map(g => g.code)
  return data
}

const geoKey = 'ACAD_GEOGRAPHICDATA'
export function dxfGeoDataRecord(doc: DxfDocument, block: DxfRecord): DxfRecord | undefined {
  validRecord(doc, block)
  if (block.type !== 'BLOCK_RECORD') throw new RangeError('Expected DXF block table record')
  const ext = extensionId(block)
  if (!ext) return
  const index = dxfDictionaryIndex(doc)
  const directory = index.records.get(ext)
  if (!directory || objectOwner(directory) !== recordId(block)) throw new SyntaxError('Invalid DXF geographic extension dictionary')
  const result = dxfDictionaryEntry(index, [geoKey], ext)
  if (!result) return
  if (result.type !== 'GEODATA' || objectOwner(result) !== ext || objectId(dxfGeoData(result).host) !== recordId(block)) throw new SyntaxError('Invalid DXF geographic host')
  return result
}

function versionCheck(doc: DxfDocument, data: DxfGeoData) {
  const min = data.version === 1 ? 'AC1021' : data.version === 2 ? 'AC1024' : 'AC1027'
  if (dxfVersion(doc) < min) throw new RangeError('DXF geographic data requires ' + min)
}

export function appendDxfGeoData(doc: DxfDocument, block: DxfRecord, data: DxfGeoData): string {
  if (block.type !== 'BLOCK_RECORD' || recordId(block) !== objectId(data.host)) throw new RangeError('Mismatched DXF geographic host')
  versionCheck(doc, data)
  const { id, edit } = planNamedBody(doc, 'GEODATA', [geoKey], dxfGeoDataFields(data), block)
  edit.commit('GEODATA', false)
  return id
}

export function setDxfGeoData(doc: DxfDocument, r: DxfRecord, data: DxfGeoData): void {
  const previous = dxfGeoData(r)
  if (objectId(previous.host) !== objectId(data.host)) throw new RangeError('Cannot reassign DXF geographic host')
  versionCheck(doc, data)
  const groups = updatedObjectFields(r, dxfGeoDataFields(previous), dxfGeoDataFields(data))
  replaceDxfRecord(doc, r, groups)
}
