import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { dxfBinaryGroups, dxfXData, type DxfExtendedData } from './sections.js'
import { optionalPoint, numberAt, textAt, put, putPoint } from './annotation-fields.js'
import { objectId } from './namedobjects.js'
import { symbolBody, requiredText, writeApplications } from './symbols.js'
import { tag, whole } from './fields.js'

export interface DxfBlockProperties {
  units?: number
  explodable?: boolean
  uniformScale?: boolean
  preview?: Uint8Array
  xdata?: readonly DxfExtendedData[]
}
export interface DxfBlockRecord extends DxfBlockProperties {
  name: string
  layout?: string
  references?: readonly string[]
}
export interface DxfBoundaryStyle {
  layer?: string
  lineType?: string
  lineTypeScale?: number
  color?: number
  paper?: boolean
}
export interface DxfBlockBoundary extends DxfBoundaryStyle {
  type: 'BLOCK' | 'ENDBLK' | 'SEQEND'
  handle?: string
  owner?: string
  name?: string
  alternateName?: string
  flags?: number
  base?: DxfPoint
  path?: string
  description?: string
  xdata?: readonly DxfExtendedData[]
}

function flag(g: DxfGroup[], code: number) {
  const value = numberAt(g, code)
  return value === undefined ? undefined : whole(value, 0, 1) === 1
}

function blockReferences(r: DxfRecord) {
  let refs: string[] | undefined, active = false
  for (const g of r.groups) {
    if (g.code === 1001) break
    if (g.code === 102 && g.value === '{BLKREFS') {
      if (refs) throw new SyntaxError('Duplicate DXF block reference list')
      refs = []
      active = true
    } else if (active && g.code === 102 && g.value === '}') active = false
    else if (active && g.code !== 999) {
      if (g.code !== 331 || typeof g.value !== 'string') throw new SyntaxError('Expected DXF block reference')
      refs!.push(g.value)
    }
  }
  if (active) throw new SyntaxError('Unclosed DXF block reference list')
  return refs
}

export function dxfBlockRecord(r: DxfRecord): DxfBlockRecord {
  const g = symbolBody(r, 'BLOCK_RECORD')
  let size = 0
  const chunks: Uint8Array[] = []
  for (const v of g) if (v.code === 310) {
    if (!(v.value instanceof Uint8Array)) throw new SyntaxError('Invalid DXF block preview')
    chunks.push(v.value)
    size += v.value.length
  }
  let preview: Uint8Array | undefined
  if (chunks.length) {
    preview = new Uint8Array(size)
    let at = 0
    for (const bytes of chunks) {
      preview.set(bytes, at)
      at += bytes.length
    }
  }
  const xdata = dxfXData(r)
  return {
    name: requiredText(g, 2), layout: textAt(g, 340), units: numberAt(g, 70), explodable: flag(g, 280), uniformScale: flag(g, 281),
    preview, references: blockReferences(r), xdata: xdata.length ? xdata : undefined
  }
}

export function dxfBlockRecordFields(e: DxfBlockRecord): DxfGroup[] {
  if (!e.name) throw new RangeError('Missing DXF block record name')
  const out = [tag(2, e.name)]
  if (e.layout !== undefined) {
    objectId(e.layout)
    out.push(tag(340, e.layout))
  }
  if (e.preview) {
    if (!e.preview.length) out.push(tag(310, new Uint8Array()))
    for (const field of dxfBinaryGroups(e.preview)) out.push(field)
  }
  if (e.references) {
    out.push(tag(102, '{BLKREFS'))
    for (const id of e.references) {
      objectId(id)
      out.push(tag(331, id))
    }
    out.push(tag(102, '}'))
  }
  if (e.units !== undefined) out.push(tag(70, whole(e.units, 0, 24)))
  if (e.explodable !== undefined) out.push(tag(280, +e.explodable))
  if (e.uniformScale !== undefined) out.push(tag(281, +e.uniformScale))
  writeApplications(out, e.xdata)
  return out
}

/** Return the legacy unit information separately from the current group 70. */
export function dxfBlockUnitData(e: DxfBlockProperties): { version: number; units: number } | undefined {
  for (const x of e.xdata ?? []) {
    if (x.application.toUpperCase() !== 'ACAD') continue
    for (let i = 0; i < x.groups.length; i++) {
      const start = x.groups[i]!
      if (start.code !== 1000 || start.value !== 'DesignCenter Data') continue
      const [open, version, units, close] = x.groups.slice(i + 1, i + 5)
      if (open?.code !== 1002 || open.value !== '{' || version?.code !== 1070 || typeof version.value !== 'number' ||
        units?.code !== 1070 || typeof units.value !== 'number' || close?.code !== 1002 || close.value !== '}') throw new SyntaxError('Invalid DXF legacy block unit data')
      return { version: version.value, units: units.value }
    }
  }
}

export function newBlockFields(name: string, layout: string, b: DxfBlockProperties | undefined, version: string) {
  const e: DxfBlockRecord = { name, layout: version >= 'AC1015' ? layout : undefined, preview: b?.preview, xdata: b?.xdata }
  if (version >= 'AC1021') {
    e.units = b?.units ?? 0
    e.explodable = b?.explodable ?? true
    e.uniformScale = b?.uniformScale ?? false
  } else if (b) {
    if (b.explodable !== undefined || b.uniformScale !== undefined) throw new RangeError('DXF block scaling and explosion flags require AC1021')
    if (b.units !== undefined) {
      const old = dxfBlockUnitData(b)
      if (old && old.units !== b.units) throw new RangeError('Conflicting DXF block insertion units')
      if (!old) {
        const groups = [tag(1000, 'DesignCenter Data'), tag(1002, '{'), tag(1070, 1), tag(1070, whole(b.units, 0, 24)), tag(1002, '}')]
        const data = (b.xdata ?? []).map(x => ({ application: x.application, groups: x.groups.slice() }))
        const item = data.find(x => x.application.toUpperCase() === 'ACAD')
        if (item) item.groups.push(...groups)
        else data.push({ application: 'ACAD', groups })
        e.xdata = data
      }
    }
  }
  return dxfBlockRecordFields(e)
}

export function dxfBlockBoundary(r: DxfRecord): DxfBlockBoundary {
  const type = r.type
  if (type !== 'BLOCK' && type !== 'ENDBLK' && type !== 'SEQEND') throw new RangeError('Expected a DXF block or sequence boundary')
  const g = symbolBody(r, type), xdata = dxfXData(r)
  const out: DxfBlockBoundary = {
    type, handle: textAt(g, 5), owner: textAt(g, 330), layer: textAt(g, 8), lineType: textAt(g, 6), lineTypeScale: numberAt(g, 48),
    color: numberAt(g, 62), paper: flag(g, 67), xdata: xdata.length ? xdata : undefined
  }
  if (type === 'BLOCK') {
    out.name = textAt(g, 2)
    out.flags = numberAt(g, 70)
    out.base = optionalPoint(g, 10)
    out.alternateName = textAt(g, 3)
    out.path = textAt(g, 1)
    out.description = textAt(g, 4)
  }
  return out
}

export function dxfBlockBoundaryGroups(b: DxfBlockBoundary, version = 'AC1032'): DxfGroup[] {
  const modern = version >= 'AC1012'
  const out = [tag(0, b.type)]
  put(out, 5, b.handle)
  put(out, 330, b.owner)
  if (modern) out.push(tag(100, 'AcDbEntity'))
  if (b.paper !== undefined) out.push(tag(67, +b.paper))
  put(out, 8, b.layer)
  put(out, 6, b.lineType)
  if (b.color !== undefined) out.push(tag(62, whole(b.color, 0, 256)))
  put(out, 48, b.lineTypeScale)
  if (modern && b.type !== 'SEQEND') out.push(tag(100, b.type === 'BLOCK' ? 'AcDbBlockBegin' : 'AcDbBlockEnd'))
  if (b.type === 'BLOCK') {
    put(out, 2, b.name)
    put(out, 70, b.flags)
    putPoint(out, 10, b.base)
    put(out, 3, b.alternateName)
    put(out, 1, b.path)
    put(out, 4, b.description)
  } else if (b.name !== undefined || b.base !== undefined || b.path !== undefined || b.description !== undefined || b.flags !== undefined || b.alternateName !== undefined) {
    throw new RangeError('Unexpected DXF block header fields')
  }
  writeApplications(out, b.xdata)
  return out
}
