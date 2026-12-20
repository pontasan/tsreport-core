import type { DxfPoint } from './entities.js'
import type { DxfGroup } from './groups.js'
import { tag, whole, positive } from './fields.js'
import { coordinates, optionalPoint, put, putPoint, numberAt, requiredNumber, textAt } from './annotation-fields.js'
import { legacy } from './strings.js'

export interface DxfMTextColumns {
  kind: number
  count: number
  width: number
  gutter: number
  reversed: boolean
  autoHeight: boolean
  heights?: readonly number[]
}
export interface DxfEmbeddedColumns extends DxfMTextColumns {
  flags: number
  direction: DxfPoint
  position: DxfPoint
  referenceWidth: number
  definedHeight: number
  totalWidth: number
  totalHeight: number
}
export interface DxfMTextBackground {
  flags: number
  index?: number
  colors?: readonly { code: number; value: number | string }[]
  scale?: number
  transparency?: number
}
export interface DxfMText {
  type: 'MTEXT'
  text: string
  chunks?: readonly string[]
  position: DxfPoint
  height: number
  width?: number
  definedHeight?: number
  attachment?: number
  flow?: number
  style?: string
  extrusion?: DxfPoint
  direction?: DxfPoint
  rotation?: number
  rotationLast?: boolean
  actualWidth?: number
  actualHeight?: number
  lineSpacing?: number
  spacingFactor?: number
  background?: DxfMTextBackground
  columns?: DxfMTextColumns
  embedded?: DxfEmbeddedColumns
}

export function mtext(text: string, version: string): DxfGroup[] {
  const parts: DxfGroup[] = []
  let part = '', length = 0
  const old = legacy(version)
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    const n = cp < 128 ? 1 : old ? 7 * ch.length : cp < 2048 ? 2 : cp < 65536 ? 3 : 4
    if (length + n > 250) {
      parts.push(tag(3, part))
      part = ''
      length = 0
    }
    part += ch
    length += n
  }
  parts.push(tag(1, part))
  return parts
}

export function textPoint(out: DxfGroup[], code: number, p: DxfPoint | undefined, create: boolean) {
  if (!p) return
  putPoint(out, code, p)
  if (create && p[2] === undefined) out.push(tag(code + 20, 0))
}

function flag(g: DxfGroup[], code: number) {
  return whole(requiredNumber(g, code), 0, 1) === 1
}
function values(g: DxfGroup[], code: number) {
  const list: number[] = []
  for (const v of g) if (v.code === code) {
    if (typeof v.value !== 'number' || !Number.isFinite(v.value)) throw new SyntaxError('Invalid DXF column height')
    list.push(v.value)
  }
  return list
}
function embedded(g: DxfGroup[]): DxfEmbeddedColumns {
  const heights = values(g, 46)
  const c = {
    flags: requiredNumber(g, 70), direction: coordinates(g, 10), position: coordinates(g, 11), referenceWidth: requiredNumber(g, 40),
    definedHeight: requiredNumber(g, 41), totalWidth: requiredNumber(g, 42), totalHeight: requiredNumber(g, 43),
    kind: requiredNumber(g, 71), count: requiredNumber(g, 72), width: requiredNumber(g, 44), gutter: requiredNumber(g, 45), autoHeight: flag(g, 73), reversed: flag(g, 74),
    heights: heights.length ? heights : undefined
  }
  validateColumns(c)
  return c
}
export function validateColumns(c: DxfMTextColumns) {
  whole(c.count, 0, 32767)
  whole(c.kind, 0, 2)
  if (c.heights && c.heights.length !== c.count) throw new RangeError('DXF column height count mismatch')
  if (c.heights?.some(h => h < 0 || !Number.isFinite(h))) throw new RangeError('Invalid DXF column height')
  if (c.kind === 2 && !c.autoHeight && c.count && !c.heights) throw new RangeError('Missing DXF manual column heights')
}
function directColumns(g: DxfGroup[]): DxfMTextColumns {
  const h = values(g, 50)
  if (h.length) {
    const count = h.shift()
    if (count !== h.length) throw new SyntaxError('DXF column count mismatch')
  }
  const c = {
    kind: requiredNumber(g, 75), count: requiredNumber(g, 76), reversed: flag(g, 78), autoHeight: flag(g, 79),
    width: requiredNumber(g, 48), gutter: requiredNumber(g, 49), heights: h.length ? h : undefined
  }
  validateColumns(c)
  return c
}

function background(g: DxfGroup[]): DxfMTextBackground | undefined {
  const flags = numberAt(g, 90)
  if (flags === undefined) return
  const colors: { code: number; value: number | string }[] = []
  for (const { code, value } of g) {
    if (code >= 420 && code <= 439) {
      if ((code <= 429 && typeof value === 'number') || (code >= 430 && typeof value === 'string')) colors.push({ code, value })
      else throw new SyntaxError('Invalid DXF background color')
    }
  }
  return { flags, index: numberAt(g, 63), scale: numberAt(g, 45), transparency: numberAt(g, 441), colors: colors.length ? colors : undefined }
}

export function readMText(body: DxfGroup[]): DxfMText {
  const at = body.findIndex(g => g.code === 101)
  if (at >= 0 && (body[at]!.value !== 'Embedded Object' || body.slice(at + 1).some(g => g.code === 101))) throw new SyntaxError('Invalid DXF embedded object')
  const fields = at < 0 ? body : body.slice(0, at)
  const col = fields.findIndex(g => g.code === 75)
  const g = col < 0 ? fields : fields.slice(0, col)
  const chunks: string[] = []
  let end = false
  for (const field of g) if (field.code === 1 || field.code === 3) {
    if (end || typeof field.value !== 'string') throw new SyntaxError('Invalid DXF text chunks')
    chunks.push(field.value)
    if (field.code === 1) end = true
  }
  if (!end) throw new SyntaxError('Missing DXF text')
  const rotation = numberAt(g, 50), direction = optionalPoint(g, 11)
  return {
    type: 'MTEXT', position: coordinates(g, 10), height: requiredNumber(g, 40), width: numberAt(g, 41), definedHeight: numberAt(g, 46),
    attachment: numberAt(g, 71), flow: numberAt(g, 72), text: chunks.join(''), chunks: chunks.length > 1 ? chunks : undefined, style: textAt(g, 7),
    extrusion: optionalPoint(g, 210), direction, rotation, rotationLast: rotation !== undefined && direction && g.findIndex(v => v.code === 50) > g.findIndex(v => v.code === 11) ? true : undefined,
    actualWidth: numberAt(g, 42), actualHeight: numberAt(g, 43), lineSpacing: numberAt(g, 73), spacingFactor: numberAt(g, 44), background: background(g),
    columns: col < 0 ? undefined : directColumns(fields.slice(col)), embedded: at < 0 ? undefined : embedded(body.slice(at + 1))
  }
}

export function emitMText(out: DxfGroup[], e: DxfMText, version: string, create: boolean) {
  if (create) {
    positive(e.height)
    if (version < 'AC1012') throw new RangeError('MTEXT requires AC1012')
    if (e.width !== undefined && e.width < 0) throw new RangeError('Negative DXF text width')
    if (e.attachment !== undefined) whole(e.attachment, 1, 9)
    if (e.lineSpacing !== undefined) whole(e.lineSpacing, 1, 2)
    if (e.spacingFactor !== undefined && (e.spacingFactor < 0.25 || e.spacingFactor > 4)) throw new RangeError('Invalid DXF text spacing factor')
    if (e.flow !== undefined && ![1, 3, 5].includes(e.flow)) throw new RangeError('Invalid DXF text flow')
    if (e.embedded) {
      const c = e.embedded
      if (e.position[0] !== c.position[0] || e.position[1] !== c.position[1] || (e.position[2] ?? 0) !== (c.position[2] ?? 0) ||
        e.width !== undefined && e.width !== c.referenceWidth || e.definedHeight !== undefined && e.definedHeight !== c.definedHeight) throw new RangeError('Inconsistent DXF embedded text references')
    }
    if (e.embedded && version < 'AC1032') throw new RangeError('Embedded columns require AC1032')
    if (e.direction) positive(Math.hypot(e.direction[0], e.direction[1], e.direction[2] ?? 0))
    if (e.columns && e.embedded) throw new RangeError('Conflicting DXF column definitions')
    if (e.background && version < 'AC1018') throw new RangeError('DXF text background requires AC1018')
  }
  textPoint(out, 10, e.position, create)
  out.push(tag(40, e.height))
  put(out, 41, e.width)
  put(out, 46, e.definedHeight)
  put(out, 71, e.attachment ?? (create ? 1 : undefined))
  put(out, 72, e.flow)
  if (!create && e.chunks?.length && e.chunks.join('') === e.text) {
    for (let i = 0; i < e.chunks.length; i++)out.push(tag(i === e.chunks.length - 1 ? 1 : 3, e.chunks[i]!))
  } else for (const field of mtext(e.text, version)) out.push(field)
  put(out, 7, e.style)
  textPoint(out, 210, e.extrusion, create)
  if (!e.rotationLast) put(out, 50, e.rotation)
  textPoint(out, 11, e.direction, create)
  put(out, 42, e.actualWidth)
  put(out, 43, e.actualHeight)
  if (e.rotationLast) put(out, 50, e.rotation)
  put(out, 73, e.lineSpacing)
  put(out, 44, e.spacingFactor)
  const b = e.background
  if (b) {
    out.push(tag(90, b.flags))
    put(out, 63, b.index)
    for (const v of b.colors ?? []) {
      whole(v.code, 420, 439)
      if (typeof v.value !== (v.code < 430 ? 'number' : 'string')) throw new RangeError('Invalid DXF background color')
      out.push(tag(v.code, v.value))
    }
    put(out, 45, b.scale)
    put(out, 441, b.transparency)
  }
  if (e.columns) {
    const c = e.columns
    validateColumns(c)
    out.push(tag(75, c.kind), tag(76, c.count), tag(78, +c.reversed), tag(79, +c.autoHeight), tag(48, c.width), tag(49, c.gutter))
    if (c.heights) {
      out.push(tag(50, c.heights.length))
      for (const h of c.heights) out.push(tag(50, h))
    }
  }
  const c = e.embedded
  if (c) {
    validateColumns(c)
    out.push(tag(101, 'Embedded Object'), tag(70, c.flags))
    textPoint(out, 10, c.direction, create)
    textPoint(out, 11, c.position, create)
    out.push(tag(40, c.referenceWidth), tag(41, c.definedHeight), tag(42, c.totalWidth), tag(43, c.totalHeight),
      tag(71, c.kind), tag(72, c.count), tag(44, c.width), tag(45, c.gutter), tag(73, +c.autoHeight), tag(74, +c.reversed))
    for (const h of c.heights ?? []) out.push(tag(46, h))
  }
}
