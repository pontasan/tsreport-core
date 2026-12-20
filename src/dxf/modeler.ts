import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfBinaryGroups } from './sections.js'
import { Fields, tag, whole } from './fields.js'

export interface DxfDataPayload {
  record: DxfRecord
  handle: string
  name: string
  bytes: Uint8Array
}

function payload(record: DxfRecord): DxfDataPayload {
  if (record.type !== 'ACDSRECORD') throw new RangeError('Expected DXF ACDSRECORD')
  const name = dxfValue(record, 2, 1)
  const handle = dxfValue(record, 320)
  const size = dxfValue(record, 94)
  if (dxfValue(record, 2) !== 'AcDbDs::ID' || dxfValue(record, 280, 1) !== 15 ||
    dxfValue(record, 2, 2) !== undefined || typeof name !== 'string' ||
    typeof handle !== 'string' || !/^[a-f0-9]{1,16}$/i.test(handle) || typeof size !== 'number') {
    throw new SyntaxError('Invalid DXF data record header')
  }
  const chunks: Uint8Array[] = []
  let length = 0
  for (const g of record.groups) {
    if (g.code !== 310) continue
    if (!(g.value instanceof Uint8Array)) throw new SyntaxError('Invalid DXF data chunk')
    length += g.value.length
    chunks.push(g.value)
  }
  if (length !== size) throw new SyntaxError('DXF data record length mismatch')
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return { record, name, handle, bytes }
}

/** Select byte-array attributes, leaving other data schemas in the group stream. */
export function dxfDataPayloads(doc: DxfDocument): DxfDataPayload[] {
  return dxfRecords(doc, 'ACDSDATA').filter(r => r.type === 'ACDSRECORD' &&
    dxfValue(r, 2) === 'AcDbDs::ID' && dxfValue(r, 280, 1) === 15).map(payload)
}

export function setDxfDataPayload(doc: DxfDocument, record: DxfRecord, bytes: Uint8Array): void {
  replaceDxfRecord(doc, record, dataPayloadGroups(record, bytes))
}

export function dataPayloadGroups(record: DxfRecord, bytes: Uint8Array): DxfGroup[] {
  payload(record)
  const groups: DxfGroup[] = []
  let inserted = false
  for (const g of record.groups) {
    if (g.code === 94) {
      if (inserted) throw new RangeError('Ambiguous DXF data record')
      groups.push(tag(94, bytes.length))
      for (const chunk of dxfBinaryGroups(bytes)) groups.push(chunk)
      inserted = true
    } else if (g.code !== 310) groups.push(g)
  }
  return groups
}

export type DxfModelerStorage =
  | { storage: 'inline'; modelerVersion: number; lines: readonly string[] }
  | { storage: 'linked'; hasUid: boolean; uid: string }

export type DxfModeler = {
  type: 'BODY' | '3DSOLID' | 'REGION'
  history?: string
} & DxfModelerStorage

export function modelerStorage(record: DxfRecord): DxfModelerStorage {
  const f = new Fields(record, 'AcDbModelerGeometry')
  let data: DxfModelerStorage
  if (f.is(70)) {
    const modelerVersion = f.number(70)
    const lines: string[] = []
    while (f.is(1)) {
      let s = f.text(1)
      while (f.is(3)) s += f.text(3)
      lines.push(s)
    }
    data = { storage: 'inline', modelerVersion, lines }
  } else {
    const hasUid = f.take(290)
    if (typeof hasUid !== 'boolean') throw new SyntaxError('Invalid DXF modeler flag')
    data = { storage: 'linked', hasUid, uid: f.text(2) }
  }
  f.end()
  return data
}

export function dxfModeler(record: DxfRecord): DxfModeler {
  const type = record.type
  if (type !== 'BODY' && type !== '3DSOLID' && type !== 'REGION') throw new RangeError('Expected DXF modeler geometry')
  const data: DxfModeler = { type, ...modelerStorage(record) }
  if (type === '3DSOLID' && record.groups.some(g => g.code === 100 && g.value === 'AcDb3dSolid')) {
    const history = new Fields(record, 'AcDb3dSolid')
    data.history = history.text(350)
    history.end()
  }
  return data
}

export function storageFields(data: DxfModelerStorage): DxfGroup[] {
  const groups = [tag(100, 'AcDbModelerGeometry')]
  if (data.storage === 'inline') {
    groups.push(tag(70, whole(data.modelerVersion, 0, 32767)))
    for (const line of data.lines) {
      if (/[^\x20-\x7e]/.test(line)) throw new RangeError('Expected encoded printable modeler text')
      groups.push(tag(1, line.slice(0, 255)))
      for (let i = 255; i < line.length; i += 255) groups.push(tag(3, line.slice(i, i + 255)))
    }
  } else {
    groups.push(tag(290, data.hasUid), tag(2, data.uid))
  }
  return groups
}

export function dxfModelerFields(data: DxfModeler): DxfGroup[] {
  const groups = storageFields(data)
  if (data.history !== undefined) {
    if (data.type !== '3DSOLID') throw new RangeError('DXF history requires 3DSOLID')
    groups.push(tag(100, 'AcDb3dSolid'), tag(350, data.history))
  }
  return groups
}

/** Match linked payloads by the entity handle. A UID alone is insufficient. */
export function dxfModelerPayload(doc: DxfDocument, record: DxfRecord): DxfDataPayload | undefined {
  const data = record.type.endsWith('SURFACE') ? modelerStorage(record) : dxfModeler(record)
  if (data.storage !== 'linked') throw new RangeError('Expected linked modeler data')
  const id = dxfValue(record, 5)
  if (typeof id !== 'string' || !/^[a-f0-9]{1,16}$/i.test(id)) throw new SyntaxError('Invalid modeler handle')
  const matches = dxfDataPayloads(doc).filter(item => item.name === 'ASM_Data' &&
    BigInt('0x' + item.handle) === BigInt('0x' + id))
  if (matches.length > 1) throw new SyntaxError('Ambiguous DXF modeler payload')
  return matches[0]
}
