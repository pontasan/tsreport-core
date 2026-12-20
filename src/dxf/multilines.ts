import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, requiredNumber, textAt } from './annotation-fields.js'
import { Fields, tag, point, positive, whole } from './fields.js'

export interface DxfShape {
  type: 'SHAPE'
  name: string
  position: DxfPoint
  size: number
  thickness?: number
  rotation?: number
  relativeScale?: number
  oblique?: number
  extrusion?: DxfPoint
}

export function dxfShape(r: DxfRecord): DxfShape {
  if (r.type !== 'SHAPE') throw new RangeError('Expected DXF SHAPE')
  const g = annotationBody(r, 'AcDbShape'), name = textAt(g, 2)
  if (!name) throw new SyntaxError('Missing DXF shape name')
  return {
    type: 'SHAPE', name, position: coordinates(g, 10), size: positive(requiredNumber(g, 40)),
    thickness: numberAt(g, 39), rotation: numberAt(g, 50), relativeScale: numberAt(g, 41),
    oblique: numberAt(g, 51), extrusion: optionalPoint(g, 210)
  }
}

export function emitShape(out: DxfGroup[], s: DxfShape): void {
  if (!s.name) throw new RangeError('Missing DXF shape name')
  put(out, 39, s.thickness)
  out.push(...point(10, s.position), tag(40, positive(s.size)), tag(2, s.name))
  put(out, 50, s.rotation)
  put(out, 41, s.relativeScale)
  put(out, 51, s.oblique)
}

export interface DxfMlineStyle {
  name: string
  flags?: number
  description?: string
  fillColor?: number
  startAngle?: number
  endAngle?: number
  elements: readonly { offset: number; color?: number; lineType?: string }[]
}
export interface DxfMlineVertex {
  position: DxfPoint
  direction: DxfPoint
  miter: DxfPoint
  elements: readonly { parameters: readonly number[]; fill?: readonly number[] }[]
}
export interface DxfMline {
  type: 'MLINE'
  style: string
  styleHandle?: string
  scale: number
  justification: number
  closed?: boolean
  suppressStart?: boolean
  suppressEnd?: boolean
  start: DxfPoint
  extrusion?: DxfPoint
  vertices: readonly DxfMlineVertex[]
  elementCount?: number
}

export function dxfMlineStyle(r: DxfRecord): DxfMlineStyle {
  if (r.type !== 'MLINESTYLE') throw new RangeError('Expected DXF MLINESTYLE')
  const f = new Fields(r, 'AcDbMlineStyle')
  const name = f.text(2), flags = f.number(70), description = f.text(3)
  const fillColor = f.is(62) ? f.number(62) : undefined
  const startAngle = f.is(51) ? f.number(51) : undefined, endAngle = f.is(52) ? f.number(52) : undefined
  const count = f.count(71), elements = []
  for (let i = 0; i < count; i++)elements.push({
    offset: f.number(49), color: f.is(62) ? f.number(62) : undefined,
    lineType: f.is(6) ? f.text(6) : undefined
  })
  f.end()
  return { name, flags, description, fillColor, startAngle, endAngle, elements }
}

export function dxfMlineStyleFields(s: DxfMlineStyle): DxfGroup[] {
  if (!s.name || s.name.length > 32 || (s.description?.length ?? 0) > 255) throw new RangeError('Invalid DXF multiline style')
  const out = [tag(100, 'AcDbMlineStyle'), tag(2, s.name), tag(70, s.flags ?? 0), tag(3, s.description ?? ''),
  tag(62, whole(s.fillColor ?? 256, 0, 256)), tag(51, s.startAngle ?? 90), tag(52, s.endAngle ?? 90), tag(71, whole(s.elements.length, 1, 32767))]
  for (const el of s.elements) out.push(tag(49, el.offset), tag(62, whole(el.color ?? 0, 0, 256)), tag(6, el.lineType ?? 'BYLAYER'))
  return out
}

function values(f: Fields, countCode: number, valueCode: number): number[] {
  const count = f.count(countCode), result = []
  for (let i = 0; i < count; i++)result.push(f.number(valueCode))
  return result
}

export function dxfMline(r: DxfRecord): DxfMline {
  if (r.type !== 'MLINE') throw new RangeError('Expected DXF MLINE')
  const f = new Fields(r, 'AcDbMline')
  const style = f.text(2), styleHandle = f.text(340), scale = f.number(40), justification = whole(f.number(70), 0, 2)
  const flags = whole(f.number(71), 0, 15), count = f.count(72), elementCount = whole(f.number(73), 1, 32767)
  if (!!(flags & 1) !== !!count) throw new SyntaxError('Invalid DXF multiline vertex flag')
  const start = f.point(10), extrusion = f.is(210) ? f.point(210) : undefined
  const vertices: DxfMlineVertex[] = []
  for (let i = 0; i < count; i++) {
    const position = f.point(11), direction = f.point(12), miter = f.point(13), elements = []
    for (let j = 0; j < elementCount; j++)elements.push({ parameters: values(f, 74, 41), fill: values(f, 75, 42) })
    vertices.push({ position, direction, miter, elements })
  }
  f.end()
  return {
    type: 'MLINE', style, styleHandle, scale, justification, closed: !!(flags & 2), suppressStart: !!(flags & 4),
    suppressEnd: !!(flags & 8), elementCount, start, extrusion, vertices
  }
}

export function dxfMlineFields(m: DxfMline): DxfGroup[] {
  if (!m.styleHandle || !m.style || m.style.length > 32) throw new RangeError('Missing DXF multiline style reference')
  const count = whole(m.elementCount ?? m.vertices[0]?.elements.length ?? 0, 1, 32767)
  const flags = (m.vertices.length ? 1 : 0) | (m.closed ? 2 : 0) | (m.suppressStart ? 4 : 0) | (m.suppressEnd ? 8 : 0)
  const out = [tag(100, 'AcDbMline'), tag(2, m.style), tag(340, m.styleHandle), tag(40, m.scale), tag(70, whole(m.justification, 0, 2)),
  tag(71, flags), tag(72, whole(m.vertices.length, 0, 32767)), tag(73, count), ...point(10, m.start)]
  if (m.extrusion) out.push(...point(210, m.extrusion))
  for (const v of m.vertices) {
    if (v.elements.length !== count) throw new RangeError('DXF multiline element count mismatch')
    out.push(...point(11, v.position), ...point(12, v.direction), ...point(13, v.miter))
    for (const el of v.elements) {
      out.push(tag(74, whole(el.parameters.length, 0, 32767)))
      for (const x of el.parameters) out.push(tag(41, x))
      out.push(tag(75, whole(el.fill?.length ?? 0, 0, 32767)))
      for (const x of el.fill ?? []) out.push(tag(42, x))
    }
  }
  return out
}
