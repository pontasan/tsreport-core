import type { DxfPoint } from './entities.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { annotationBody, coordinates, numberAt, optionalPoint, put, putPoint, requiredNumber, textAt } from './annotation-fields.js'
import { positive, tag, whole } from './fields.js'
import { decodeDxfSpecialChars } from './mtextformat.js'

export interface Dxf3dLine {
  type: '3DLINE'
  start: DxfPoint
  end: DxfPoint
  thickness?: number
  extrusion?: DxfPoint
}

export interface DxfRText {
  type: 'RTEXT'
  position: DxfPoint
  extrusion?: DxfPoint
  rotation?: number
  height: number
  style?: string
  /** Bit 0: 0 = file reference, 1 = DIESEL expression; Bit 1: enable inline MTEXT sequences. */
  flags: number
  contents: string
}

export interface DxfArcAlignedText {
  type: 'ARCALIGNEDTEXT'
  text: string
  fontName?: string
  bigFontName?: string
  style?: string
  center: DxfPoint
  radius: number
  widthFactor?: number
  height: number
  charSpacing?: number
  offsetFromArc?: number
  rightOffset?: number
  leftOffset?: number
  startAngle: number
  endAngle: number
  reversedCharOrder?: number
  /** 1 = outward from center, 2 = inward toward center. */
  direction?: number
  /** 1 = fit along arc, 2 = left, 3 = right, 4 = center. */
  alignment?: number
  /** 1 = convex side, 2 = concave side. */
  side?: number
  bold?: number
  italic?: number
  underline?: number
  charSet?: number
  pitchAndFamily?: number
  shxFontFlag?: number
  textColor?: number
  extrusion?: DxfPoint
  wizardFlag?: number
  arcHandle?: string
}

export interface DxfArcAlignedGlyph {
  char: string
  position: [number, number, number]
  /** Rotation angle in degrees in the arc's OCS plane. */
  rotation: number
  height: number
  widthFactor: number
}

export function dxf3dLine(record: DxfRecord): Dxf3dLine {
  if (record.type !== '3DLINE') throw new RangeError('Expected DXF 3DLINE')
  const marker = record.groups.some(v => v.code === 100 && v.value === 'AcDb3dLine') ? 'AcDb3dLine' : 'AcDbLine'
  const g = record.groups.some(v => v.code === 100 && (v.value === 'AcDbLine' || v.value === 'AcDb3dLine'))
    ? annotationBody(record, marker)
    : record.groups.filter(v => v.code < 1000 && v.code !== 100 && v.code !== 999)
  return {
    type: '3DLINE',
    start: coordinates(g, 10),
    end: coordinates(g, 11),
    thickness: numberAt(g, 39),
    extrusion: optionalPoint(g, 210),
  }
}

export function dxf3dLineFields(line: Dxf3dLine, version = 'AC1032'): DxfGroup[] {
  const out: DxfGroup[] = []
  if (version >= 'AC1012') out.push(tag(100, 'AcDbLine'))
  put(out, 39, line.thickness)
  putPoint(out, 10, line.start)
  if (line.start[2] === undefined) out.push(tag(30, 0))
  putPoint(out, 11, line.end)
  if (line.end[2] === undefined) out.push(tag(31, 0))
  if (line.extrusion) {
    putPoint(out, 210, line.extrusion)
    if (line.extrusion[2] === undefined) out.push(tag(230, 0))
  }
  return out
}

export function dxfRText(record: DxfRecord): DxfRText {
  if (record.type !== 'RTEXT') throw new RangeError('Expected DXF RTEXT')
  const g = annotationBody(record, 'RText')
  const contents = textAt(g, 1)
  if (contents === undefined) throw new SyntaxError('Missing DXF RTEXT contents')
  return {
    type: 'RTEXT',
    position: coordinates(g, 10),
    extrusion: optionalPoint(g, 210),
    rotation: numberAt(g, 50),
    height: positive(requiredNumber(g, 40)),
    style: textAt(g, 7),
    flags: whole(requiredNumber(g, 70), 0, 32767),
    contents,
  }
}

export function dxfRTextFields(rtext: DxfRText): DxfGroup[] {
  const out: DxfGroup[] = [tag(100, 'RText')]
  putPoint(out, 10, rtext.position)
  if (rtext.position[2] === undefined) out.push(tag(30, 0))
  if (rtext.extrusion) {
    putPoint(out, 210, rtext.extrusion)
    if (rtext.extrusion[2] === undefined) out.push(tag(230, 0))
  }
  put(out, 50, rtext.rotation)
  out.push(tag(40, positive(rtext.height)))
  put(out, 7, rtext.style ?? 'Standard')
  out.push(tag(70, whole(rtext.flags, 0, 32767)), tag(1, rtext.contents))
  return out
}

export function dxfArcAlignedText(record: DxfRecord): DxfArcAlignedText {
  if (record.type !== 'ARCALIGNEDTEXT') throw new RangeError('Expected DXF ARCALIGNEDTEXT')
  const g = annotationBody(record, 'AcDbArcAlignedText')
  const text = textAt(g, 1)
  if (text === undefined) throw new SyntaxError('Missing DXF ARCALIGNEDTEXT string')
  return {
    type: 'ARCALIGNEDTEXT',
    text,
    fontName: textAt(g, 2),
    bigFontName: textAt(g, 3),
    style: textAt(g, 7),
    center: coordinates(g, 10),
    radius: positive(requiredNumber(g, 40)),
    widthFactor: numberAt(g, 41),
    height: positive(requiredNumber(g, 42)),
    charSpacing: numberAt(g, 43),
    offsetFromArc: numberAt(g, 44),
    rightOffset: numberAt(g, 45),
    leftOffset: numberAt(g, 46),
    startAngle: requiredNumber(g, 50),
    endAngle: requiredNumber(g, 51),
    reversedCharOrder: numberAt(g, 70),
    direction: numberAt(g, 71),
    alignment: numberAt(g, 72),
    side: numberAt(g, 73),
    bold: numberAt(g, 74),
    italic: numberAt(g, 75),
    underline: numberAt(g, 76),
    charSet: numberAt(g, 77),
    pitchAndFamily: numberAt(g, 78),
    shxFontFlag: numberAt(g, 79),
    textColor: numberAt(g, 90),
    extrusion: optionalPoint(g, 210),
    wizardFlag: numberAt(g, 280),
    arcHandle: textAt(g, 330),
  }
}

export function dxfArcAlignedTextFields(a: DxfArcAlignedText): DxfGroup[] {
  const out: DxfGroup[] = [
    tag(100, 'AcDbArcAlignedText'),
    tag(1, a.text),
    tag(2, a.fontName ?? 'Arial'),
    tag(3, a.bigFontName ?? ''),
    tag(7, a.style ?? 'Standard'),
  ]
  putPoint(out, 10, a.center)
  if (a.center[2] === undefined) out.push(tag(30, 0))
  out.push(
    tag(40, positive(a.radius)),
    tag(41, positive(a.widthFactor ?? 1)),
    tag(42, positive(a.height)),
    tag(43, a.charSpacing ?? 0),
    tag(44, a.offsetFromArc ?? 0),
    tag(45, a.rightOffset ?? 0),
    tag(46, a.leftOffset ?? 0),
    tag(50, a.startAngle),
    tag(51, a.endAngle),
    tag(70, whole(a.reversedCharOrder ?? 0, 0, 1)),
    tag(71, whole(a.direction ?? 1, 1, 2)),
    tag(72, whole(a.alignment ?? 4, 1, 4)),
    tag(73, whole(a.side ?? 1, 1, 2)),
    tag(74, whole(a.bold ?? 0, 0, 1)),
    tag(75, whole(a.italic ?? 0, 0, 1)),
    tag(76, whole(a.underline ?? 0, 0, 1)),
    tag(77, whole(a.charSet ?? 0, 0, 32767)),
    tag(78, whole(a.pitchAndFamily ?? 34, 0, 32767)),
    tag(79, whole(a.shxFontFlag ?? 0, 0, 1)),
    tag(90, a.textColor ?? 0),
  )
  const ext = a.extrusion ?? [0, 0, 1]
  putPoint(out, 210, ext)
  if (ext[2] === undefined) out.push(tag(230, 1))
  out.push(tag(280, whole(a.wizardFlag ?? 0, 0, 1)))
  if (a.arcHandle !== undefined) out.push(tag(330, a.arcHandle))
  return out
}

/** Place each character of an ARCALIGNEDTEXT along its circular arc in OCS coordinates. */
export function dxfArcAlignedGlyphs(a: DxfArcAlignedText): DxfArcAlignedGlyph[] {
  const clean = decodeDxfSpecialChars(a.text)
  const chars = Array.from(clean)
  if (chars.length === 0) return []
  if (a.reversedCharOrder === 1) chars.reverse()

  const r = a.radius + (a.side === 2 ? -(a.offsetFromArc ?? 0) : (a.offsetFromArc ?? 0))
  const effRadius = Math.max(1e-6, r)
  let startRad = (a.startAngle * Math.PI) / 180
  let endRad = (a.endAngle * Math.PI) / 180
  if (endRad <= startRad) endRad += 2 * Math.PI
  const leftAngle = (a.leftOffset ?? 0) / effRadius
  const rightAngle = (a.rightOffset ?? 0) / effRadius
  const minTheta = startRad + leftAngle
  const maxTheta = Math.max(minTheta, endRad - rightAngle)
  const arcSpan = maxTheta - minTheta

  const wf = a.widthFactor ?? 1
  const charAdvance = a.height * 0.65 * wf + (a.charSpacing ?? 0)
  const stepAngle = charAdvance / effRadius
  const inward = a.direction === 2

  // Clockwise reading from maxTheta toward minTheta when outward (top of arc left-to-right),
  // counter-clockwise from minTheta toward maxTheta when inward.
  const totalSpan = Math.max(0, (chars.length - 1) * stepAngle)
  const align = a.alignment ?? 4
  const glyphs: DxfArcAlignedGlyph[] = []
  const cx = a.center[0], cy = a.center[1], cz = a.center[2] ?? 0

  for (let i = 0; i < chars.length; i++) {
    let theta: number
    if (align === 1 && chars.length > 1) {
      // Fit across full available arc
      const f = i / (chars.length - 1)
      theta = inward ? minTheta + f * arcSpan : maxTheta - f * arcSpan
    } else if (align === 2) {
      // Left
      theta = inward ? minTheta + i * stepAngle : maxTheta - i * stepAngle
    } else if (align === 3) {
      // Right
      theta = inward ? maxTheta - (chars.length - 1 - i) * stepAngle : minTheta + (chars.length - 1 - i) * stepAngle
    } else {
      // Center
      const mid = (minTheta + maxTheta) / 2
      const offset = (i - (chars.length - 1) / 2) * stepAngle
      theta = inward ? mid + offset : mid - offset
    }
    const px = cx + effRadius * Math.cos(theta)
    const py = cy + effRadius * Math.sin(theta)
    const rotDeg = ((theta * 180) / Math.PI) + (inward ? 90 : -90)
    glyphs.push({
      char: chars[i]!,
      position: [px, py, cz],
      rotation: rotDeg,
      height: a.height,
      widthFactor: wf,
    })
  }
  return glyphs
}
