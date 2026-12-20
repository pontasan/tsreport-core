import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import type { DxfGroup } from './groups.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, putPoint, textAt } from './annotation-fields.js'
import { tag, whole } from './fields.js'

export interface DxfLeader {
  type: 'LEADER'
  style?: string
  arrow?: boolean
  spline?: boolean
  annotationType?: number
  hookDirection?: number
  hook?: boolean
  textHeight?: number
  textWidth?: number
  vertices: readonly DxfPoint[]
  colorByBlock?: number
  annotation?: string
  extrusion?: DxfPoint
  horizontal?: DxfPoint
  blockOffset?: DxfPoint
  annotationOffset?: DxfPoint
}

export interface DxfTolerance {
  type: 'TOLERANCE'
  style?: string
  position: DxfPoint
  text: string
  extrusion?: DxfPoint
  xAxis?: DxfPoint
}

function flag(groups: DxfGroup[], code: number): boolean | undefined {
  const n = numberAt(groups, code)
  return n === undefined ? undefined : whole(n, 0, 1) === 1
}

export function dxfLeader(record: DxfRecord): DxfLeader {
  if (record.type !== 'LEADER') throw new RangeError('Expected DXF LEADER')
  const g = annotationBody(record, 'AcDbLeader')
  const vertices: DxfPoint[] = []
  for (let i = 0; i < g.length; i++) {
    if (g[i]!.code !== 10) continue
    vertices.push(coordinates(g.slice(i, i + 3), 10))
  }
  if (vertices.length < 2) throw new SyntaxError('Too few DXF leader vertices')
  // Group 76 is advisory. Coordinate triplets determine the actual count.
  return {
    type: 'LEADER', style: textAt(g, 3), arrow: flag(g, 71), spline: flag(g, 72), annotationType: numberAt(g, 73),
    hookDirection: numberAt(g, 74), hook: flag(g, 75), textHeight: numberAt(g, 40), textWidth: numberAt(g, 41),
    vertices, colorByBlock: numberAt(g, 77), annotation: textAt(g, 340), extrusion: optionalPoint(g, 210),
    horizontal: optionalPoint(g, 211), blockOffset: optionalPoint(g, 212), annotationOffset: optionalPoint(g, 213),
  }
}

export function dxfTolerance(record: DxfRecord): DxfTolerance {
  if (record.type !== 'TOLERANCE') throw new RangeError('Expected DXF TOLERANCE')
  const g = annotationBody(record, 'AcDbFcf')
  const text = textAt(g, 1)
  if (text === undefined) throw new SyntaxError('Missing DXF tolerance text')
  return {
    type: 'TOLERANCE', style: textAt(g, 3), position: coordinates(g, 10), text,
    extrusion: optionalPoint(g, 210), xAxis: optionalPoint(g, 11)
  }
}

export function dxfLeaderFields(data: DxfLeader | DxfTolerance): DxfGroup[] {
  const out = [tag(100, data.type === 'TOLERANCE' ? 'AcDbFcf' : 'AcDbLeader')]
  put(out, 3, data.style)
  if (data.type === 'TOLERANCE') {
    putPoint(out, 10, data.position)
    put(out, 1, data.text)
    putPoint(out, 210, data.extrusion)
    putPoint(out, 11, data.xAxis)
    return out
  }
  if (data.arrow !== undefined) put(out, 71, Number(data.arrow))
  if (data.spline !== undefined) put(out, 72, Number(data.spline))
  if (data.annotationType !== undefined) put(out, 73, whole(data.annotationType, 0, 3))
  if (data.hookDirection !== undefined) put(out, 74, whole(data.hookDirection, 0, 1))
  if (data.hook !== undefined) put(out, 75, Number(data.hook))
  put(out, 40, data.textHeight)
  put(out, 41, data.textWidth)
  put(out, 76, whole(data.vertices.length, 2, 32767))
  for (const vertex of data.vertices) putPoint(out, 10, vertex)
  put(out, 77, data.colorByBlock)
  put(out, 340, data.annotation)
  putPoint(out, 210, data.extrusion)
  putPoint(out, 211, data.horizontal)
  putPoint(out, 212, data.blockOffset)
  putPoint(out, 213, data.annotationOffset)
  return out
}
