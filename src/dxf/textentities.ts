import type { DxfPoint, DxfAttribute } from './entities.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { tag, positive, whole } from './fields.js'
import { coordinates, optionalPoint, put, numberAt, requiredNumber, textAt } from './annotation-fields.js'
import { readMText, emitMText, textPoint, type DxfMText } from './mtext.js'

export interface DxfTextAlignment {
  generation?: number
  horizontal?: number
  alignment?: DxfPoint
}
export interface DxfTextProperties extends DxfTextAlignment {
  text: string
  position: DxfPoint
  height: number
  rotation?: number
  widthFactor?: number
  oblique?: number
  style?: string
  thickness?: number
  vertical?: number
  extrusion?: DxfPoint
}
export interface DxfAttributeExtension {
  cloning: number
  multiline: number
  locked: boolean
  secondary: readonly string[]
  alignment: DxfPoint
  scale: number
  tag: string
}
export type DxfTextEntity = ({ type: 'TEXT' } & DxfTextProperties) | DxfMText |
  ({ type: 'ATTDEF'; prompt: string } & DxfAttribute) | ({ type: 'ATTRIB' } & DxfAttribute)

const single = new Set([1, 7, 10, 20, 30, 11, 21, 31, 39, 40, 41, 50, 51, 71, 72, 73, 210, 220, 230])
const attribute = new Set([...single, 2, 3, 70, 74, 280])
const multi = new Set([1, 3, 7, 10, 20, 30, 11, 21, 31, 40, 41, 42, 43, 44, 45, 46, 48, 49, 50, 63, 70, 71, 72, 73, 74, 75, 76, 78, 79, 90, 210, 220, 230, 441])
const extended = new Set([280, 70, 340, 10, 20, 30, 40, 2])

// Ignore common color, application groups and XDATA even when their codes
// also represent text properties inside a subclass.
export function textBody(r: DxfRecord, positions?: number[]) {
  if (!['TEXT', 'MTEXT', 'ATTRIB', 'ATTDEF'].includes(r.type)) throw new RangeError('Expected a DXF text record')
  let depth = 0, active = !r.groups.some(g => g.code === 100 && g.value !== 'AcDbEntity'), marked = false, fields = r.type === 'MTEXT' ? multi : r.type === 'TEXT' ? single : attribute
  const groups: DxfGroup[] = []
  for (let i = 1; i < r.groups.length; i++) {
    const g = r.groups[i]!, c = g.code
    if (c === 1001) break
    if (c === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      if (depth < 0) throw new SyntaxError('Invalid DXF application group')
      continue
    }
    if (depth || c === 999) continue
    if (c === 100) {
      if (g.value === 'AcDbEntity' && !marked) continue
      if (!marked && g.value !== (r.type === 'MTEXT' ? 'AcDbMText' : 'AcDbText')) throw new SyntaxError('Missing DXF text subclass')
      if (marked) {
        if (g.value === 'AcDbXrecord' && fields === attribute) fields = extended
        else if (g.value !== (r.type === 'TEXT' ? 'AcDbText' : r.type === 'ATTDEF' ? 'AcDbAttributeDefinition' : 'AcDbAttribute') || r.type === 'MTEXT') throw new SyntaxError('Invalid DXF text subclass')
      }
      active = marked = true
    } else if (c === 101 && active && r.type !== 'TEXT') fields = multi
    else if (!active || !fields.has(c) && !(fields === multi && c >= 420 && c <= 439)) continue
    groups.push(g)
    positions?.push(i)
  }
  if (depth) throw new SyntaxError('Unclosed DXF application group')
  return { groups, marked }
}

function str(g: DxfGroup[], c: number) {
  const s = textAt(g, c)
  if (s === undefined) throw new SyntaxError('Missing DXF string ' + c)
  return s
}
function alignment(g: DxfGroup[]): DxfTextAlignment {
  return { generation: numberAt(g, 71), horizontal: numberAt(g, 72), alignment: optionalPoint(g, 11) }
}
function extension(g: DxfGroup[]): DxfAttributeExtension {
  const numbers = g.filter(v => v.code === 70)
  const secondary = g.filter(v => v.code === 340).map(v => str([v], 340))
  if (numbers.length !== 3 || numbers[2]!.value !== secondary.length) throw new SyntaxError('DXF secondary attribute count mismatch')
  return {
    cloning: requiredNumber(g, 280), multiline: requiredNumber(numbers, 70), locked: whole(requiredNumber(numbers.slice(1), 70), 0, 1) === 1,
    secondary, alignment: coordinates(g, 10), scale: requiredNumber(g, 40), tag: str(g, 2)
  }
}

export function dxfTextEntity(r: DxfRecord): DxfTextEntity {
  const { groups } = textBody(r)
  if (r.type === 'MTEXT') return readMText(groups)
  const object = groups.findIndex(g => g.code === 101)
  if (object >= 0 && groups[object]!.value !== 'Embedded Object') throw new SyntaxError('Invalid DXF attribute object')
  const all = object < 0 ? groups : groups.slice(0, object)
  const ext = all.findIndex(g => g.code === 100 && g.value === 'AcDbXrecord')
  const main = ext < 0 ? all : all.slice(0, ext)
  const tagIndex = main.findIndex(g => g.code === 2)
  const lockIndex = main.findIndex((g, i) => g.code === 280 && i > tagIndex)
  const g = lockIndex < 0 ? main : main.slice(0, lockIndex)
  const props: DxfTextProperties = {
    position: coordinates(g, 10), height: requiredNumber(g, 40), text: str(g, 1),
    thickness: numberAt(g, 39), rotation: numberAt(g, 50), widthFactor: numberAt(g, 41), oblique: numberAt(g, 51), style: textAt(g, 7),
    ...alignment(g), extrusion: optionalPoint(g, 210), vertical: numberAt(g, r.type === 'TEXT' ? 73 : 74)
  }
  if (r.type === 'TEXT') return { type: 'TEXT', ...props }
  const tail = lockIndex < 0 ? [] : main.slice(lockIndex + 1)
  if (tail.some(g => ![71, 72, 11, 21, 31].includes(g.code))) throw new SyntaxError('Unexpected DXF attribute fields after lock flag')
  const a: DxfAttribute = {
    ...props, tag: str(g, 2), flags: requiredNumber(g, 70), fieldLength: numberAt(g, 73), attributeVersion: numberAt(g, 280),
    locked: lockIndex < 0 ? undefined : whole(requiredNumber(main.slice(lockIndex), 280), 0, 1) === 1,
    secondaryAlignment: tail.length ? alignment(tail) : undefined,
    extension: ext < 0 ? undefined : extension(all.slice(ext + 1)),
    multiline: object < 0 ? undefined : readMText(groups.slice(object + 1))
  }
  return r.type === 'ATTDEF' ? { type: 'ATTDEF', ...a, prompt: str(g, 3) } : { type: 'ATTRIB', ...a }
}

function writeAlignment(out: DxfGroup[], e: DxfTextAlignment, create: boolean) {
  put(out, 71, e.generation)
  put(out, 72, e.horizontal)
  textPoint(out, 11, e.alignment, create)
}
function writeSingle(out: DxfGroup[], e: Exclude<DxfTextEntity, DxfMText>, version: string, create: boolean) {
  if (create) {
    positive(e.height)
    if (e.widthFactor !== undefined) positive(e.widthFactor)
    whole(e.horizontal ?? 0, 0, 5)
    whole(e.vertical ?? 0, 0, 3)
    whole(e.generation ?? 0, 0, 7)
    if ((e.horizontal || e.vertical) && !e.alignment) throw new RangeError('Missing DXF text alignment point')
    if ((e.horizontal ?? 0) > 2 && e.vertical) throw new RangeError('Invalid DXF text justification')
  }
  const modern = version >= 'AC1012'
  if (modern) out.push(tag(100, 'AcDbText'))
  put(out, 39, e.thickness)
  textPoint(out, 10, e.position, create)
  out.push(tag(40, e.height), tag(1, e.text))
  put(out, 50, e.rotation)
  put(out, 41, e.widthFactor)
  put(out, 51, e.oblique)
  put(out, 7, e.style)
  writeAlignment(out, e, create)
  textPoint(out, 210, e.extrusion, create)
  if (e.type === 'TEXT') {
    if (modern) out.push(tag(100, 'AcDbText'))
    put(out, 73, e.vertical)
    return
  }
  if (create) {
    if (!e.tag || /[\s!]/.test(e.tag)) throw new RangeError('Invalid DXF attribute tag')
    whole(e.flags ?? 0, 0, 15)
    if (e.locked !== undefined && version < 'AC1021') throw new RangeError('Locked attributes require AC1021')
    if (e.attributeVersion !== undefined && (version < 'AC1024' || e.attributeVersion !== 0)) throw new RangeError('Invalid DXF attribute version')
    if (e.fieldLength !== undefined) whole(e.fieldLength, 0, 32767)
    if (e.multiline && version < 'AC1032') throw new RangeError('Embedded attribute text requires AC1032')
    if (e.secondaryAlignment && e.locked === undefined) throw new RangeError('Missing DXF attribute position flag')
  }
  if (modern) out.push(tag(100, e.type === 'ATTDEF' ? 'AcDbAttributeDefinition' : 'AcDbAttribute'))
  put(out, 280, e.attributeVersion ?? (create && version >= 'AC1024' ? 0 : undefined))
  if (e.type === 'ATTDEF') out.push(tag(3, e.prompt))
  out.push(tag(2, e.tag), tag(70, e.flags ?? 0))
  put(out, 73, e.fieldLength)
  put(out, 74, e.vertical)
  if (e.locked !== undefined) out.push(tag(280, +e.locked))
  if (e.secondaryAlignment) writeAlignment(out, e.secondaryAlignment, create)
  const x = e.extension
  if (x) {
    if (!modern) throw new RangeError('Attribute extension requires subclass markers')
    out.push(tag(100, 'AcDbXrecord'), tag(280, x.cloning), tag(70, x.multiline), tag(70, +x.locked), tag(70, x.secondary.length))
    for (const id of x.secondary) out.push(tag(340, id))
    textPoint(out, 10, x.alignment, create)
    out.push(tag(40, x.scale), tag(2, x.tag))
  }
  if (e.multiline) {
    out.push(tag(101, 'Embedded Object'))
    emitMText(out, e.multiline, version, create)
  }
}

export function textFields(e: DxfTextEntity, version: string, create: boolean) {
  const out: DxfGroup[] = []
  if (create && e.extrusion) positive(Math.hypot(e.extrusion[0], e.extrusion[1], e.extrusion[2] ?? 0))
  if (e.type === 'MTEXT') {
    if (version >= 'AC1012') out.push(tag(100, 'AcDbMText'))
    emitMText(out, e, version, create)
  } else writeSingle(out, e, version, create)
  for (const g of out) if (typeof g.value === 'number' && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF text value')
  return out
}

/** Text-specific fields, excluding the common entity prefix and XDATA. */
export function dxfTextEntityFields(e: DxfTextEntity, version = 'AC1032'): DxfGroup[] {
  return textFields(e, version, false)
}
