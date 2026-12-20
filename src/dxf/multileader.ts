import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'
import { Fields, tag, point } from './fields.js'
import { put } from './annotation-fields.js'

function putPoint(out: DxfGroup[], code: number, p?: DxfPoint): void {
  if (p) out.push(...point(code, p))
}

export interface DxfMLeaderText {
  text?: string
  normal?: DxfPoint
  style?: string
  location?: DxfPoint
  direction?: DxfPoint
  rotation?: number
  width?: number
  height?: number
  spacingFactor?: number
  spacingStyle?: number
  color?: number
  attachment?: number
  flow?: number
  backgroundColor?: number
  backgroundScale?: number
  backgroundTransparency?: number
  backgroundColorOn?: boolean
  backgroundFill?: boolean
  columnType?: number
  autoHeight?: boolean
  columnWidth?: number
  gutterWidth?: number
  reversedFlow?: boolean
  columnHeights?: readonly number[]
  wordBreak?: boolean
}

function readMLeaderText(f: Fields, v: DxfMLeaderText): void {
  if (f.is(304)) v.text = f.text(304)
  if (f.is(11)) v.normal = f.point(11)
  if (f.is(340)) v.style = f.text(340)
  if (f.is(12)) v.location = f.point(12)
  if (f.is(13)) v.direction = f.point(13)
  if (f.is(42)) v.rotation = f.number(42)
  if (f.is(43)) v.width = f.number(43)
  if (f.is(44)) v.height = f.number(44)
  if (f.is(45)) v.spacingFactor = f.number(45)
  if (f.is(170)) v.spacingStyle = f.number(170)
  if (f.is(90)) v.color = f.number(90)
  if (f.is(171)) v.attachment = f.number(171)
  if (f.is(172)) v.flow = f.number(172)
  if (f.is(91)) v.backgroundColor = f.number(91)
  if (f.is(141)) v.backgroundScale = f.number(141)
  if (f.is(92)) v.backgroundTransparency = f.number(92)
  if (f.is(291)) v.backgroundColorOn = booleanField(f, 291)
  if (f.is(292)) v.backgroundFill = booleanField(f, 292)
  if (f.is(173)) v.columnType = f.number(173)
  if (f.is(293)) v.autoHeight = booleanField(f, 293)
  if (f.is(142)) v.columnWidth = f.number(142)
  if (f.is(143)) v.gutterWidth = f.number(143)
  if (f.is(294)) v.reversedFlow = booleanField(f, 294)
  if (f.is(144)) {
    const values: number[] = []
    while (f.is(144)) values.push(f.number(144))
    v.columnHeights = values
  }
  if (f.is(295)) v.wordBreak = booleanField(f, 295)
}

function emitMLeaderText(out: DxfGroup[], v: DxfMLeaderText): void {
  put(out, 304, v.text)
  putPoint(out, 11, v.normal)
  put(out, 340, v.style)
  putPoint(out, 12, v.location)
  putPoint(out, 13, v.direction)
  put(out, 42, v.rotation)
  put(out, 43, v.width)
  put(out, 44, v.height)
  put(out, 45, v.spacingFactor)
  put(out, 170, v.spacingStyle)
  put(out, 90, v.color)
  put(out, 171, v.attachment)
  put(out, 172, v.flow)
  put(out, 91, v.backgroundColor)
  put(out, 141, v.backgroundScale)
  put(out, 92, v.backgroundTransparency)
  put(out, 291, v.backgroundColorOn)
  put(out, 292, v.backgroundFill)
  put(out, 173, v.columnType)
  put(out, 293, v.autoHeight)
  put(out, 142, v.columnWidth)
  put(out, 143, v.gutterWidth)
  put(out, 294, v.reversedFlow)
  for (const n of v.columnHeights ?? []) out.push(tag(144, n))
  put(out, 295, v.wordBreak)
}

export interface DxfMLeaderBlock {
  handle?: string
  normal?: DxfPoint
  position?: DxfPoint
  scale?: DxfPoint
  rotation?: number
  color?: number
  matrix?: readonly number[]
}

function readMLeaderBlock(f: Fields, v: DxfMLeaderBlock): void {
  if (f.is(341)) v.handle = f.text(341)
  if (f.is(14)) v.normal = f.point(14)
  if (f.is(15)) v.position = f.point(15)
  if (f.is(16)) v.scale = f.point(16)
  if (f.is(46)) v.rotation = f.number(46)
  if (f.is(93)) v.color = f.number(93)
  if (f.is(47)) {
    const values: number[] = []
    while (f.is(47)) values.push(f.number(47))
    v.matrix = values
  }
}

function emitMLeaderBlock(out: DxfGroup[], v: DxfMLeaderBlock): void {
  put(out, 341, v.handle)
  putPoint(out, 14, v.normal)
  putPoint(out, 15, v.position)
  putPoint(out, 16, v.scale)
  put(out, 46, v.rotation)
  put(out, 93, v.color)
  for (const n of v.matrix ?? []) out.push(tag(47, n))
}

export interface DxfMLeaderContext {
  scale?: number
  base?: DxfPoint
  textHeight?: number
  arrowSize?: number
  landingGap?: number
  group174?: number
  group175?: number
  group176?: number
  group177?: number
  origin?: DxfPoint
  xAxis?: DxfPoint
  yAxis?: DxfPoint
  reversedNormal?: boolean
  bottomAttachment?: number
  topAttachment?: number
  text?: DxfMLeaderText
  block?: DxfMLeaderBlock
  leaders: readonly DxfMLeaderNode[]
}

function readContextSettings(f: Fields, v: DxfMLeaderContext): void {
  if (f.is(40)) v.scale = f.number(40)
  if (f.is(10)) v.base = f.point(10)
  if (f.is(41)) v.textHeight = f.number(41)
  if (f.is(140)) v.arrowSize = f.number(140)
  if (f.is(145)) v.landingGap = f.number(145)
  if (f.is(174)) v.group174 = f.number(174)
  if (f.is(175)) v.group175 = f.number(175)
  if (f.is(176)) v.group176 = f.number(176)
  if (f.is(177)) v.group177 = f.number(177)
}

function emitContextSettings(out: DxfGroup[], v: DxfMLeaderContext): void {
  put(out, 40, v.scale)
  putPoint(out, 10, v.base)
  put(out, 41, v.textHeight)
  put(out, 140, v.arrowSize)
  put(out, 145, v.landingGap)
  put(out, 174, v.group174)
  put(out, 175, v.group175)
  put(out, 176, v.group176)
  put(out, 177, v.group177)
}

function readContextPlane(f: Fields, v: DxfMLeaderContext): void {
  if (f.is(110)) v.origin = f.point(110)
  if (f.is(111)) v.xAxis = f.point(111)
  if (f.is(112)) v.yAxis = f.point(112)
  if (f.is(297)) v.reversedNormal = booleanField(f, 297)
}

function emitContextPlane(out: DxfGroup[], v: DxfMLeaderContext): void {
  putPoint(out, 110, v.origin)
  putPoint(out, 111, v.xAxis)
  putPoint(out, 112, v.yAxis)
  put(out, 297, v.reversedNormal)
}

function readContextAttachments(f: Fields, v: DxfMLeaderContext): void {
  if (f.is(272)) v.bottomAttachment = f.number(272)
  if (f.is(273)) v.topAttachment = f.number(273)
}

function emitContextAttachments(out: DxfGroup[], v: DxfMLeaderContext): void {
  put(out, 272, v.bottomAttachment)
  put(out, 273, v.topAttachment)
}

export interface DxfMLeaderStyle {
  style?: string
  overrides?: number
  lineType?: number
  lineColor?: number
  lineTypeHandle?: string
  lineWeight?: number
  landing?: boolean
  dogleg?: boolean
  doglegLength?: number
  arrowHandle?: string
  arrowSize?: number
  contentType?: number
  textStyle?: string
  leftAttachment?: number
  rightAttachment?: number
  textAngleType?: number
  textAlignment?: number
  textColor?: number
  frame?: boolean
  blockHandle?: string
  blockColor?: number
  blockScale?: DxfPoint
  blockRotation?: number
  blockConnection?: number
  annotationScale?: boolean
  negativeDirection?: boolean
  editorAlignment?: number
  attachmentPoint?: number
  scale?: number
  attachmentDirection?: number
  bottomAttachment?: number
  topAttachment?: number
  group295?: boolean
  arrows?: readonly { index: number; handle: string }[]
  attributes?: readonly { handle: string; index: number; width: number; text: string }[]
}

function readLeaderProperties(f: Fields, v: DxfMLeaderStyle): void {
  if (f.is(340)) v.style = f.text(340)
  if (f.is(90)) v.overrides = f.number(90)
  if (f.is(170)) v.lineType = f.number(170)
  if (f.is(91)) v.lineColor = f.number(91)
  if (f.is(341)) v.lineTypeHandle = f.text(341)
  if (f.is(171)) v.lineWeight = f.number(171)
  if (f.is(290)) v.landing = booleanField(f, 290)
  if (f.is(291)) v.dogleg = booleanField(f, 291)
  if (f.is(41)) v.doglegLength = f.number(41)
  if (f.is(342)) v.arrowHandle = f.text(342)
  if (f.is(42)) v.arrowSize = f.number(42)
  if (f.is(172)) v.contentType = f.number(172)
  if (f.is(343)) v.textStyle = f.text(343)
  if (f.is(173)) v.leftAttachment = f.number(173)
  if (f.is(95)) v.rightAttachment = f.number(95)
  if (f.is(174)) v.textAngleType = f.number(174)
  if (f.is(175)) v.textAlignment = f.number(175)
  if (f.is(92)) v.textColor = f.number(92)
  if (f.is(292)) v.frame = booleanField(f, 292)
  if (f.is(344)) v.blockHandle = f.text(344)
  if (f.is(93)) v.blockColor = f.number(93)
  if (f.is(10)) v.blockScale = f.point(10)
  if (f.is(43)) v.blockRotation = f.number(43)
  if (f.is(176)) v.blockConnection = f.number(176)
  if (f.is(293)) v.annotationScale = booleanField(f, 293)
}

function emitLeaderProperties(out: DxfGroup[], v: DxfMLeaderStyle): void {
  put(out, 340, v.style)
  put(out, 90, v.overrides)
  put(out, 170, v.lineType)
  put(out, 91, v.lineColor)
  put(out, 341, v.lineTypeHandle)
  put(out, 171, v.lineWeight)
  put(out, 290, v.landing)
  put(out, 291, v.dogleg)
  put(out, 41, v.doglegLength)
  put(out, 342, v.arrowHandle)
  put(out, 42, v.arrowSize)
  put(out, 172, v.contentType)
  put(out, 343, v.textStyle)
  put(out, 173, v.leftAttachment)
  put(out, 95, v.rightAttachment)
  put(out, 174, v.textAngleType)
  put(out, 175, v.textAlignment)
  put(out, 92, v.textColor)
  put(out, 292, v.frame)
  put(out, 344, v.blockHandle)
  put(out, 93, v.blockColor)
  putPoint(out, 10, v.blockScale)
  put(out, 43, v.blockRotation)
  put(out, 176, v.blockConnection)
  put(out, 293, v.annotationScale)
}

function readLeaderAttachments(f: Fields, v: DxfMLeaderStyle): void {
  if (f.is(294)) v.negativeDirection = booleanField(f, 294)
  if (f.is(178)) v.editorAlignment = f.number(178)
  if (f.is(179)) v.attachmentPoint = f.number(179)
  if (f.is(45)) v.scale = f.number(45)
  if (f.is(271)) v.attachmentDirection = f.number(271)
  if (f.is(272)) v.bottomAttachment = f.number(272)
  if (f.is(273)) v.topAttachment = f.number(273)
  if (f.is(295)) v.group295 = booleanField(f, 295)
}

function emitLeaderAttachments(out: DxfGroup[], v: DxfMLeaderStyle): void {
  put(out, 294, v.negativeDirection)
  put(out, 178, v.editorAlignment)
  put(out, 179, v.attachmentPoint)
  put(out, 45, v.scale)
  put(out, 271, v.attachmentDirection)
  put(out, 272, v.bottomAttachment)
  put(out, 273, v.topAttachment)
  put(out, 295, v.group295)
}

export interface DxfMLeaderLine {
  vertices: readonly DxfPoint[]
  breaks?: readonly { index: number; segments: readonly { start: DxfPoint; end: DxfPoint }[] }[]
  index: number
  color?: number
}

export interface DxfMLeaderNode {
  hasLastPoint: boolean
  hasDogleg: boolean
  lastPoint?: DxfPoint
  dogleg?: DxfPoint
  breaks?: readonly { start: DxfPoint; end: DxfPoint }[]
  index: number
  doglegLength: number
  lines: readonly DxfMLeaderLine[]
  attachmentDirection?: number
}

export interface DxfMultiLeader {
  type: 'MULTILEADER' | 'MLEADER'
  version?: number
  context: DxfMLeaderContext
  properties: DxfMLeaderStyle
}

function booleanField(f: Fields, code: number): boolean {
  const v = f.take(code)
  if (typeof v !== 'boolean') throw new SyntaxError('Invalid DXF multileader flag ' + code)
  return v
}

function marker(f: Fields, code: number, expected: string): void {
  if (f.text(code) !== expected) throw new SyntaxError('Invalid DXF multileader marker ' + code)
}

function segments(f: Fields, code: number): { start: DxfPoint; end: DxfPoint }[] {
  const items: { start: DxfPoint; end: DxfPoint }[] = []
  while (f.is(code)) items.push({ start: f.point(code), end: f.point(code + 1) })
  return items
}

function readLine(f: Fields): DxfMLeaderLine {
  marker(f, 304, 'LEADER_LINE{')
  const vertices: DxfPoint[] = []
  while (f.is(10)) vertices.push(f.point(10))
  const breaks: { index: number; segments: { start: DxfPoint; end: DxfPoint }[] }[] = []
  while (f.is(90)) breaks.push({ index: f.number(90), segments: segments(f, 11) })
  const line: DxfMLeaderLine = { vertices, index: f.number(91) }
  if (breaks.length) line.breaks = breaks
  if (f.is(92)) line.color = f.number(92)
  marker(f, 305, '}')
  return line
}

function readNode(f: Fields): DxfMLeaderNode {
  marker(f, 302, 'LEADER{')
  const hasLastPoint = booleanField(f, 290), hasDogleg = booleanField(f, 291)
  const lastPoint = f.is(10) ? f.point(10) : undefined
  const dogleg = f.is(11) ? f.point(11) : undefined
  const breaks = segments(f, 12)
  const index = f.number(90), doglegLength = f.number(40)
  const lines: DxfMLeaderLine[] = []
  while (f.is(304)) lines.push(readLine(f))
  const node: DxfMLeaderNode = { hasLastPoint, hasDogleg, index, doglegLength, lines }
  if (lastPoint) node.lastPoint = lastPoint
  if (dogleg) node.dogleg = dogleg
  if (breaks.length) node.breaks = breaks
  if (f.is(271)) node.attachmentDirection = f.number(271)
  marker(f, 303, '}')
  return node
}

export function dxfMultiLeader(record: DxfRecord): DxfMultiLeader {
  const type = record.type
  if (type !== 'MULTILEADER' && type !== 'MLEADER') throw new RangeError('Expected DXF MULTILEADER')
  const f = new Fields(record, 'AcDbMLeader')
  const leaders: DxfMLeaderNode[] = []
  const context: DxfMLeaderContext = { leaders }
  const properties: DxfMLeaderStyle = {}
  const result: DxfMultiLeader = { type, context, properties }
  if (f.is(270)) result.version = f.number(270)
  marker(f, 300, 'CONTEXT_DATA{')
  readContextSettings(f, context)
  if (booleanField(f, 290)) {
    context.text = {}
    readMLeaderText(f, context.text)
  }
  if (booleanField(f, 296)) {
    context.block = {}
    readMLeaderBlock(f, context.block)
    if (context.block.matrix && context.block.matrix.length !== 16) throw new SyntaxError('Invalid DXF block content matrix')
  }
  readContextPlane(f, context)
  while (f.is(302)) leaders.push(readNode(f))
  readContextAttachments(f, context)
  marker(f, 301, '}')
  readLeaderProperties(f, properties)
  const arrows: { index: number; handle: string }[] = []
  while (f.is(94)) arrows.push({ index: f.number(94), handle: f.text(345) })
  if (arrows.length) properties.arrows = arrows
  const attributes: { handle: string; index: number; width: number; text: string }[] = []
  while (f.is(330)) attributes.push({ handle: f.text(330), index: f.number(177), width: f.number(44), text: f.text(302) })
  if (attributes.length) properties.attributes = attributes
  readLeaderAttachments(f, properties)
  f.end()
  return result
}

export function dxfMultiLeaderFields(data: DxfMultiLeader): DxfGroup[] {
  const { context, properties } = data
  const out = [tag(100, 'AcDbMLeader')]
  put(out, 270, data.version)
  out.push(tag(300, 'CONTEXT_DATA{'))
  emitContextSettings(out, context)
  put(out, 290, !!context.text)
  if (context.text) emitMLeaderText(out, context.text)
  put(out, 296, !!context.block)
  if (context.block) {
    if (context.block.matrix && context.block.matrix.length !== 16) throw new RangeError('Invalid DXF block content matrix')
    emitMLeaderBlock(out, context.block)
  }
  emitContextPlane(out, context)
  for (const node of context.leaders) {
    out.push(tag(302, 'LEADER{'), tag(290, node.hasLastPoint), tag(291, node.hasDogleg))
    putPoint(out, 10, node.lastPoint)
    putPoint(out, 11, node.dogleg)
    for (const b of node.breaks ?? []) {
      putPoint(out, 12, b.start)
      putPoint(out, 13, b.end)
    }
    out.push(tag(90, node.index), tag(40, node.doglegLength))
    for (const line of node.lines) {
      out.push(tag(304, 'LEADER_LINE{'))
      for (const v of line.vertices) putPoint(out, 10, v)
      for (const b of line.breaks ?? []) {
        put(out, 90, b.index)
        for (const s of b.segments) {
          putPoint(out, 11, s.start)
          putPoint(out, 12, s.end)
        }
      }
      put(out, 91, line.index)
      put(out, 92, line.color)
      out.push(tag(305, '}'))
    }
    put(out, 271, node.attachmentDirection)
    out.push(tag(303, '}'))
  }
  emitContextAttachments(out, context)
  out.push(tag(301, '}'))
  emitLeaderProperties(out, properties)
  for (const a of properties.arrows ?? []) out.push(tag(94, a.index), tag(345, a.handle))
  for (const a of properties.attributes ?? []) out.push(tag(330, a.handle), tag(177, a.index), tag(44, a.width), tag(302, a.text))
  emitLeaderAttachments(out, properties)
  return out
}
