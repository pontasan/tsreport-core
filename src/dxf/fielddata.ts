import { objectId as fieldId } from './namedobjects.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { replaceDxfRecord } from './document.js'
import { dxfBinaryGroups } from './sections.js'
import { Fields, tag, whole, point } from './fields.js'

export type DxfFieldValue = {
  dataType: number
  extended?: { flags: number; unitType: number; format: string; display: string }
} & (
    | { code: undefined }
    | { code: 91 | 140; value: number }
    | { code: 1 | 330; value: string }
    | { code: 10 | 11; value: readonly [number, number] | readonly [number, number, number] }
    | { code: 92; value: Uint8Array }
  )

export interface DxfField {
  evaluator: string
  expression: string
  children: readonly string[]
  objects: readonly string[]
  format?: string
  evaluationOptions: number
  filingOptions: number
  state: number
  status: number
  errorCode: number
  errorMessage: string
  data: readonly { key: string; value: DxfFieldValue }[]
  cache?: DxfFieldValue
  formatted?: string
}

export interface DxfFieldList {
  declaredCount: number
  handles: readonly string[]
}

function handle(id: string) {
  if (fieldId(id) === '0') throw new SyntaxError('Null DXF field reference')
  return id
}

function readString(f: Fields, part: number, main: number) {
  const pieces: string[] = []
  while (f.is(part)) pieces.push(f.text(part))
  pieces.push(f.text(main))
  while (f.is(part)) pieces.push(f.text(part))
  return pieces.join('')
}

function writeString(out: DxfGroup[], s: string, part: number, main: number) {
  let start = 0
  while (s.length - start > 250) {
    let end = start + 250
    const c = s.charCodeAt(end - 1)
    if (c >= 0xd800 && c <= 0xdbff) end--
    out.push(tag(part, s.slice(start, end)))
    start = end
  }
  out.push(tag(main, s.slice(start)))
}

function readBytes(f: Fields) {
  const size = whole(f.number(92), 0, 0x7fffffff)
  const parts: Uint8Array[] = []
  let length = 0
  while (f.is(310)) {
    const b = f.take(310)
    if (!(b instanceof Uint8Array)) throw new SyntaxError('Invalid DXF field buffer')
    length += b.length
    parts.push(b)
  }
  if (size !== length) throw new SyntaxError('DXF field buffer size mismatch')
  const bytes = new Uint8Array(size)
  let at = 0
  for (const b of parts) { bytes.set(b, at); at += b.length }
  return bytes
}

export function readValue(f: Fields): DxfFieldValue {
  const flags = f.is(93) ? f.number(93) : undefined
  const dataType = f.number(90)
  let v: DxfFieldValue
  if (f.is(91)) v = { dataType, code: 91, value: f.number(91) }
  else if (f.is(140)) v = { dataType, code: 140, value: f.number(140) }
  else if (f.is(330)) v = { dataType, code: 330, value: f.text(330) }
  else if (f.is(92)) v = { dataType, code: 92, value: readBytes(f) }
  else if (f.is(2) || f.is(1)) v = { dataType, code: 1, value: readString(f, 2, 1) }
  else if (f.is(10) || f.is(11)) {
    const code = f.is(10) ? 10 : 11
    const xy = f.pair(code)
    v = { dataType, code, value: f.is(code + 20) ? [...xy, f.number(code + 20)] : xy }
  } else v = { dataType, code: undefined }
  if (flags !== undefined) {
    v.extended = { flags, unitType: f.number(94), format: f.text(300), display: readString(f, 303, 302) }
    if (f.text(304) !== 'ACVALUE_END') throw new SyntaxError('Unclosed DXF field value')
  }
  return v
}

export function writeValue(out: DxfGroup[], v: DxfFieldValue) {
  const e = v.extended
  if (e) out.push(tag(93, e.flags))
  out.push(tag(90, v.dataType))
  switch (v.code) {
    case undefined: break
    case 91: out.push(tag(91, whole(v.value, -2147483648, 2147483647))); break
    case 140: out.push(tag(140, v.value)); break
    case 330: fieldId(v.value); out.push(tag(330, v.value)); break
    case 92:
      out.push(tag(92, v.value.length))
      for (const g of dxfBinaryGroups(v.value)) out.push(g)
      break
    case 10: case 11:
      if (v.value.length === 2) out.push(tag(v.code, v.value[0]), tag(v.code + 10, v.value[1]))
      else out.push(...point(v.code, v.value))
      break
    case 1: writeString(out, v.value, 2, 1); break
  }
  if (e) {
    out.push(tag(94, e.unitType), tag(300, e.format))
    writeString(out, e.display, 303, 302)
    out.push(tag(304, 'ACVALUE_END'))
  }
}

export function dxfField(r: DxfRecord): DxfField {
  if (r.type !== 'FIELD' && r.type !== 'ACAD_FIELD') throw new RangeError('Expected DXF FIELD')
  const f = new Fields(r, 'AcDbField')
  const evaluator = f.text(1), expression = readString(f, 3, 2)
  const children: string[] = [], objects: string[] = []
  const n = f.count(90)
  for (let j = 0; j < n; j++)children.push(handle(f.text(360)))
  const m = f.count(97)
  for (let j = 0; j < m; j++)objects.push(handle(f.text(331)))
  const result: DxfField = {
    evaluator, expression, children, objects,
    format: f.is(4) ? f.text(4) : undefined, evaluationOptions: f.number(91), filingOptions: f.number(92),
    state: f.number(94), status: f.number(95), errorCode: f.number(96), errorMessage: f.text(300), data: []
  }
  const count = f.count(93), data = []
  for (let j = 0; j < count; j++)data.push({ key: f.text(6), value: readValue(f) })
  result.data = data
  if (f.is(7)) {
    if (f.text(7) !== 'ACFD_FIELD_VALUE') throw new SyntaxError('Invalid DXF field cache key')
    result.cache = readValue(f)
  }
  if (f.is(301) || f.is(9)) {
    result.formatted = readString(f, 9, 301)
    if (f.number(98) !== result.formatted.length) throw new SyntaxError('DXF field text length mismatch')
  }
  f.end()
  return result
}

export function dxfFieldFields(field: DxfField): DxfGroup[] {
  const out = [tag(100, 'AcDbField'), tag(1, field.evaluator)]
  writeString(out, field.expression, 3, 2)
  out.push(tag(90, field.children.length))
  for (const id of field.children) out.push(tag(360, handle(id)))
  out.push(tag(97, field.objects.length))
  for (const id of field.objects) out.push(tag(331, handle(id)))
  if (field.format !== undefined) out.push(tag(4, field.format))
  out.push(tag(91, field.evaluationOptions), tag(92, field.filingOptions), tag(94, field.state), tag(95, field.status),
    tag(96, field.errorCode), tag(300, field.errorMessage), tag(93, field.data.length))
  for (const item of field.data) {
    out.push(tag(6, item.key))
    writeValue(out, item.value)
  }
  if (field.cache) {
    out.push(tag(7, 'ACFD_FIELD_VALUE'))
    writeValue(out, field.cache)
  }
  if (field.formatted !== undefined) {
    if (field.format !== undefined) writeString(out, field.formatted, 9, 301)
    else out.push(tag(301, field.formatted))
    out.push(tag(98, field.formatted.length))
  }
  return out
}

export function setDxfField(doc: DxfDocument, r: DxfRecord, field: DxfField): void {
  const existing = dxfField(r)
  if (existing.children.length !== field.children.length || existing.children.some((id, i) => fieldId(id) !== fieldId(field.children[i]!))) throw new RangeError('Cannot change DXF field ownership in place')
  replaceDxfRecord(doc, r, updatedField(r, field))
}

export function updatedField(r: DxfRecord, field: DxfField) {
  const start = r.groups.findIndex(g => g.code === 100 && g.value === 'AcDbField')
  let end = start + 1
  while (end < r.groups.length && r.groups[end]!.code !== 100 && r.groups[end]!.code !== 1001) end++
  const comments = r.groups.slice(start, end).filter(g => g.code === 999)
  return r.groups.slice(0, start).concat(dxfFieldFields(field), comments, r.groups.slice(end))
}

export function dxfFieldList(r: DxfRecord): DxfFieldList {
  if (r.type !== 'FIELDLIST') throw new RangeError('Expected DXF FIELDLIST')
  const f = new Fields(r, 'AcDbIdSet')
  const declaredCount = whole(f.number(90), 0, 0x7fffffff)
  const handles: string[] = []
  while (f.is(330)) handles.push(handle(f.text(330)))
  f.end()
  new Fields(r, 'AcDbFieldList').end()
  return { declaredCount, handles }
}

export function dxfFieldListFields(list: DxfFieldList): DxfGroup[] {
  const out = [tag(100, 'AcDbIdSet'), tag(90, whole(list.declaredCount, 0, 0x7fffffff))]
  for (const id of list.handles) out.push(tag(330, handle(id)))
  out.push(tag(100, 'AcDbFieldList'))
  return out
}
