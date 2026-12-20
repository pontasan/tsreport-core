import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, type DxfRecord } from './document.js'
import { annotationBody, numberAt, requiredNumber, textAt, put } from './annotation-fields.js'
import { dxfDictionary, dxfHandles, dxfXData, type DxfExtendedData } from './sections.js'
import { objectId } from './namedobjects.js'
import { tag, whole } from './fields.js'
import { writeApplications, requiredText } from './symbols.js'
import type { DxfMultiLeader } from './multileader.js'

export interface DxfLeaderStyleDefinition {
  version?: number
  contentType: number
  drawOrder: number
  leaderOrder: number
  maxPoints: number
  firstAngle: number
  secondAngle: number
  lineType: number
  lineColor: number
  lineTypeHandle?: string
  lineWeight: number
  landing: boolean
  landingGap: number
  dogleg: boolean
  doglegLength: number
  description: string
  arrowHandle?: string
  arrowSize: number
  defaultText: string
  textStyle: string
  leftAttachment: number
  rightAttachment: number
  textAngleType: number
  textAlignment: number
  textColor: number
  textHeight: number
  frame: boolean
  alignLeft: boolean
  alignmentSpace: number
  blockHandle?: string
  blockColor: number
  blockScale: readonly [number, number, number]
  enableBlockScale?: boolean
  blockRotation: number
  enableBlockRotation: boolean
  blockConnection: number
  scale: number
  overwrite: boolean
  annotative: boolean
  breakGap: number
  attachmentDirection?: number
  bottomAttachment?: number
  topAttachment?: number
  group298?: boolean
  /** Preserve the second occurrence in nonstandard files without assigning it a new meaning. */
  repeated272?: number
  rightAfterAlignment?: boolean
  rotationFlagFirst?: boolean
  xdata?: readonly DxfExtendedData[]
}

function flag(g: DxfGroup[], code: number) {
  const v = g.find(f => f.code === code)?.value
  if (typeof v !== 'boolean') throw new SyntaxError('Expected DXF leader style flag ' + code)
  return v
}
function flagIf(g: DxfGroup[], code: number) {
  return g.some(v => v.code === code) ? flag(g, code) : undefined
}

export function dxfLeaderStyleDefinition(r: DxfRecord): DxfLeaderStyleDefinition {
  if (r.type !== 'MLEADERSTYLE') throw new RangeError('Expected DXF MLEADERSTYLE')
  const g = annotationBody(r, 'AcDbMLeaderStyle')
  const attachment = g.filter(v => v.code === 272)
  if (attachment.length > 2) throw new SyntaxError('Unexpected DXF leader attachments')
  const xdata = dxfXData(r)
  return {
    version: numberAt(g, 179), contentType: requiredNumber(g, 170), drawOrder: requiredNumber(g, 171), leaderOrder: requiredNumber(g, 172),
    maxPoints: requiredNumber(g, 90), firstAngle: requiredNumber(g, 40), secondAngle: requiredNumber(g, 41),
    lineType: requiredNumber(g, 173), lineColor: requiredNumber(g, 91), lineTypeHandle: textAt(g, 340), lineWeight: requiredNumber(g, 92),
    landing: flag(g, 290), landingGap: requiredNumber(g, 42), dogleg: flag(g, 291), doglegLength: requiredNumber(g, 43),
    description: requiredText(g, 3), arrowHandle: textAt(g, 341), arrowSize: requiredNumber(g, 44), defaultText: requiredText(g, 300),
    textStyle: requiredText(g, 342), leftAttachment: requiredNumber(g, 174), rightAttachment: requiredNumber(g, 178), textAngleType: requiredNumber(g, 175),
    textAlignment: requiredNumber(g, 176), textColor: requiredNumber(g, 93), textHeight: requiredNumber(g, 45), frame: flag(g, 292),
    alignLeft: flag(g, 297), alignmentSpace: requiredNumber(g, 46), blockHandle: textAt(g, 343), blockColor: requiredNumber(g, 94),
    blockScale: [requiredNumber(g, 47), requiredNumber(g, 49), requiredNumber(g, 140)], enableBlockScale: flagIf(g, 293),
    blockRotation: requiredNumber(g, 141), enableBlockRotation: flag(g, 294), blockConnection: requiredNumber(g, 177),
    scale: requiredNumber(g, 142), overwrite: flag(g, 295), annotative: flag(g, 296), breakGap: requiredNumber(g, 143),
    attachmentDirection: numberAt(g, 271), bottomAttachment: numberAt(g, 272), topAttachment: numberAt(g, 273), group298: flagIf(g, 298),
    repeated272: numberAt(attachment.slice(1), 272),
    rightAfterAlignment: g.findIndex(v => v.code === 178) > g.findIndex(v => v.code === 176) || undefined,
    rotationFlagFirst: g.findIndex(v => v.code === 294) < g.findIndex(v => v.code === 141) || undefined,
    xdata: xdata.length ? xdata : undefined
  }
}

export function dxfLeaderStyleFields(s: DxfLeaderStyleDefinition): DxfGroup[] {
  const out = [tag(100, 'AcDbMLeaderStyle')]
  for (const id of [s.textStyle, s.lineTypeHandle, s.arrowHandle, s.blockHandle]) if (id !== undefined) objectId(id)
  if (s.repeated272 !== undefined && s.bottomAttachment === undefined) throw new RangeError('Missing DXF bottom attachment')
  put(out, 179, s.version)
  out.push(tag(170, s.contentType), tag(171, s.drawOrder), tag(172, s.leaderOrder), tag(90, s.maxPoints),
    tag(40, s.firstAngle), tag(41, s.secondAngle), tag(173, s.lineType), tag(91, s.lineColor))
  put(out, 340, s.lineTypeHandle)
  out.push(tag(92, s.lineWeight), tag(290, s.landing), tag(42, s.landingGap), tag(291, s.dogleg), tag(43, s.doglegLength), tag(3, s.description))
  put(out, 341, s.arrowHandle)
  out.push(tag(44, s.arrowSize), tag(300, s.defaultText), tag(342, s.textStyle), tag(174, s.leftAttachment))
  if (!s.rightAfterAlignment) out.push(tag(178, s.rightAttachment))
  out.push(tag(175, s.textAngleType), tag(176, s.textAlignment))
  if (s.rightAfterAlignment) out.push(tag(178, s.rightAttachment))
  out.push(tag(93, s.textColor), tag(45, s.textHeight), tag(292, s.frame), tag(297, s.alignLeft), tag(46, s.alignmentSpace))
  put(out, 343, s.blockHandle)
  out.push(tag(94, s.blockColor), tag(47, s.blockScale[0]), tag(49, s.blockScale[1]), tag(140, s.blockScale[2]))
  put(out, 293, s.enableBlockScale)
  if (s.rotationFlagFirst) out.push(tag(294, s.enableBlockRotation))
  out.push(tag(141, s.blockRotation))
  if (!s.rotationFlagFirst) out.push(tag(294, s.enableBlockRotation))
  out.push(tag(177, s.blockConnection), tag(142, s.scale), tag(295, s.overwrite), tag(296, s.annotative), tag(143, s.breakGap))
  put(out, 271, s.attachmentDirection)
  put(out, 272, s.bottomAttachment)
  put(out, 272, s.repeated272)
  put(out, 273, s.topAttachment)
  put(out, 298, s.group298)
  for (const g of out) if (typeof g.value === 'number' && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF leader style field')
  writeApplications(out, s.xdata)
  return out
}

/** Dictionary keys identify styles independently of the description in group 3. */
export function dxfLeaderStyles(doc: DxfDocument): Map<string, DxfRecord> {
  const result = new Map<string, DxfRecord>()
  const root = dxfRecords(doc, 'OBJECTS')[0]
  if (!root) return result
  const id = dxfDictionary(root).get('ACAD_MLEADERSTYLE')
  if (!id) return result
  const index = dxfHandles(doc), dir = index.get(objectId(id))
  if (dir?.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF leader style dictionary')
  for (const [key, ref] of dxfDictionary(dir)) {
    const r = index.get(objectId(ref))
    if (r?.type !== 'MLEADERSTYLE') throw new SyntaxError('Missing DXF leader style ' + key)
    result.set(key, r)
  }
  return result
}

const properties = ['lineType', 'lineColor', 'lineTypeHandle', 'lineWeight', 'landing', 'landingGap', 'dogleg', 'doglegLength', 'arrowHandle', 'arrowSize',
  'contentType', 'textStyle', 'leftAttachment', 'textAngleType', 'textAlignment', 'textColor', 'textHeight', 'frame', 'defaultText', 'blockHandle',
  'blockColor', 'blockScale', 'blockRotation', 'blockConnection', 'scale', 'rightAttachment', 'switchAlignment', 'attachmentDirection',
  'topAttachment', 'bottomAttachment', 'extendToText'] as const

export type DxfLeaderOverride = 'lineType' | 'lineColor' | 'lineTypeHandle' | 'lineWeight' | 'landing' | 'landingGap' | 'dogleg' | 'doglegLength' | 'arrowHandle' | 'arrowSize' |
  'contentType' | 'textStyle' | 'leftAttachment' | 'textAngleType' | 'textAlignment' | 'textColor' | 'textHeight' | 'frame' | 'defaultText' | 'blockHandle' |
  'blockColor' | 'blockScale' | 'blockRotation' | 'blockConnection' | 'scale' | 'rightAttachment' | 'switchAlignment' | 'attachmentDirection' |
  'topAttachment' | 'bottomAttachment' | 'extendToText'
export function dxfLeaderOverrideMask(names: readonly DxfLeaderOverride[]): number {
  let mask = 0
  for (const name of names) {
    const index = properties.indexOf(name)
    if (index < 0) throw new RangeError('Unknown DXF leader override ' + name)
    mask |= 1 << index
  }
  return mask
}
export function dxfLeaderOverrides(mask: number): DxfLeaderOverride[] {
  whole(mask, 0, 0x7fffffff)
  return properties.filter((_, i) => mask & (1 << i))
}

/** Apply only explicitly flagged properties, keeping absent override values observable. */
export function dxfEffectiveLeaderStyle(style: DxfLeaderStyleDefinition, leader: DxfMultiLeader): {
  values: DxfLeaderStyleDefinition; overrides: DxfLeaderOverride[]; unresolved: DxfLeaderOverride[]
} {
  const values = { ...style }, p = leader.properties, c = leader.context, overrides = dxfLeaderOverrides(p.overrides ?? 0), unresolved: DxfLeaderOverride[] = []
  for (const key of overrides) {
    if (key === 'switchAlignment' || key === 'extendToText') { unresolved.push(key); continue }
    const value = key === 'landingGap' ? c.landingGap : key === 'textHeight' ? c.textHeight : key === 'defaultText' ? c.text?.text :
      key === 'blockScale' && p.blockScale ? [p.blockScale[0], p.blockScale[1], p.blockScale[2] ?? 1] : p[key]
    if (value === undefined) unresolved.push(key)
    else Object.assign(values, { [key]: value })
  }
  return { values, overrides, unresolved }
}
