import type { DxfGroup } from './groups.js'
import { Fields, tag, whole } from './fields.js'

export interface DxfContentFormat {
  overrides: number
  flags: number
  dataType: number
  unitType: number
  format: string
  rotation: number
  scale: number
  alignment: number
  color: number
  textStyle: string
  height: number
}
export interface DxfGridFormat {
  edges: number
  overrides: number
  lineStyle: number
  color: number
  weight: number
  lineType: string
  visibility: number
  spacing: number
}
export interface DxfTableFormat {
  overrides: number
  mergeFlags: number
  background: number
  layout: number
  content: DxfContentFormat
  /** Six measurements in file order. */
  margins?: readonly [number, number, number, number, number, number]
  grid: readonly DxfGridFormat[]
}

export function readContentFormat(f: Fields): DxfContentFormat {
  f.marker(300, 'CONTENTFORMAT')
  f.marker(1, 'CONTENTFORMAT_BEGIN')
  const fmt = {
    overrides: f.number(90), flags: f.number(91), dataType: f.number(92), unitType: f.number(93),
    format: f.text(300), rotation: f.number(40), scale: f.number(140), alignment: f.number(94),
    color: f.number(62), textStyle: f.text(340), height: f.number(144)
  }
  f.marker(309, 'CONTENTFORMAT_END')
  return fmt
}

export function writeContentFormat(out: DxfGroup[], c: DxfContentFormat) {
  out.push(tag(300, 'CONTENTFORMAT'), tag(1, 'CONTENTFORMAT_BEGIN'), tag(90, c.overrides), tag(91, c.flags),
    tag(92, c.dataType), tag(93, c.unitType), tag(300, c.format), tag(40, c.rotation), tag(140, c.scale),
    tag(94, c.alignment), tag(62, c.color), tag(340, c.textStyle), tag(144, c.height), tag(309, 'CONTENTFORMAT_END'))
}

const kinds = ['', 'CELL', 'ROW', 'COLUMN', ''] as const

export function readFormat(f: Fields, kind: 1 | 2 | 3 | 4): DxfTableFormat | undefined {
  const key = kinds[kind]
  if (key) f.marker(1, 'FORMATTEDTABLEDATA' + key + '_BEGIN')
  f.marker(300, key + 'TABLEFORMAT')
  f.marker(1, 'TABLEFORMAT_BEGIN')
  if (f.number(90) !== kind) throw new SyntaxError('Wrong DXF table format context')
  let fmt: DxfTableFormat | undefined
  if (f.flag(170)) {
    const overrides = f.number(91), mergeFlags = f.number(92), background = f.number(62), layout = f.number(93)
    const content = readContentFormat(f)
    let margins: DxfTableFormat['margins']
    if (f.flag(171)) {
      f.marker(301, 'MARGIN')
      f.marker(1, 'CELLMARGIN_BEGIN')
      margins = [f.number(40), f.number(40), f.number(40), f.number(40), f.number(40), f.number(40)]
      f.marker(309, 'CELLMARGIN_END')
    }
    const count = f.count(94), grid: DxfGridFormat[] = []
    for (let i = 0; i < count; i++) {
      const edges = f.number(95)
      f.marker(302, 'GRIDFORMAT')
      f.marker(1, 'GRIDFORMAT_BEGIN')
      grid.push({
        edges, overrides: f.number(90), lineStyle: f.number(91), color: f.number(62), weight: f.number(92),
        lineType: f.text(340), visibility: f.number(93), spacing: f.number(40)
      })
      f.marker(309, 'GRIDFORMAT_END')
    }
    fmt = { overrides, mergeFlags, background, layout, content, margins, grid }
  }
  f.marker(309, 'TABLEFORMAT_END')
  if (key) f.marker(309, 'FORMATTEDTABLEDATA' + key + '_END')
  return fmt
}

export function writeFormat(out: DxfGroup[], kind: 1 | 2 | 3 | 4, fmt?: DxfTableFormat) {
  const key = kinds[kind]
  if (key) out.push(tag(1, 'FORMATTEDTABLEDATA' + key + '_BEGIN'))
  out.push(tag(300, key + 'TABLEFORMAT'), tag(1, 'TABLEFORMAT_BEGIN'), tag(90, kind), tag(170, fmt ? 1 : 0))
  if (fmt) {
    out.push(tag(91, fmt.overrides), tag(92, fmt.mergeFlags), tag(62, fmt.background), tag(93, fmt.layout))
    writeContentFormat(out, fmt.content)
    out.push(tag(171, fmt.margins ? 1 : 0))
    if (fmt.margins) {
      if (fmt.margins.length !== 6) throw new RangeError('Expected six DXF cell margin values')
      out.push(tag(301, 'MARGIN'), tag(1, 'CELLMARGIN_BEGIN'))
      for (const value of fmt.margins) out.push(tag(40, value))
      out.push(tag(309, 'CELLMARGIN_END'))
    }
    out.push(tag(94, fmt.grid.length))
    for (const g of fmt.grid) {
      out.push(tag(95, whole(g.edges, 0, 63)), tag(302, 'GRIDFORMAT'), tag(1, 'GRIDFORMAT_BEGIN'),
        tag(90, g.overrides), tag(91, g.lineStyle), tag(62, g.color), tag(92, g.weight), tag(340, g.lineType), tag(93, g.visibility),
        tag(40, g.spacing), tag(309, 'GRIDFORMAT_END'))
    }
  }
  out.push(tag(309, 'TABLEFORMAT_END'))
  if (key) out.push(tag(309, 'FORMATTEDTABLEDATA' + key + '_END'))
}
