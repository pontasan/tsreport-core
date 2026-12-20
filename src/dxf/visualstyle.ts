import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { Fields, tag, whole } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { writeApplications } from './symbols.js'
import { put } from './annotation-fields.js'

export interface DxfAppearanceColor {
  index: number
  rgb?: number
  name?: string
}

export interface DxfVisualTraits {
  lightingModel?: number
  lightingQuality?: number
  faceColorMode?: number
  faceFlags?: number
  faceOpacity?: number
  specularLevel?: number
  monochrome?: DxfAppearanceColor
  edgeModel?: number
  edges?: number
  intersectionColor?: DxfAppearanceColor
  obscuredColor?: DxfAppearanceColor
  obscuredPattern?: number
  intersectionPattern?: number
  creaseAngle?: number
  edgeFlags?: number
  edgeColor?: DxfAppearanceColor
  edgeOpacity?: number
  edgeWidth?: number
  overhang?: number
  jitter?: number
  silhouetteColor?: DxfAppearanceColor
  silhouetteWidth?: number
  haloGap?: number
  isolines?: number
  preciseHiddenLines?: boolean
  displayFlags?: number
  brightness?: number
  shadowType?: number
  useDrawOrder?: boolean
  viewportTransparency?: boolean
  lightingEnabled?: boolean
  posterize?: boolean
  monochromeEffect?: boolean
  blur?: boolean
  pencil?: boolean
  bloom?: boolean
  pastel?: boolean
  blurAmount?: number
  pencilAngle?: number
  pencilScale?: number
  pencilPattern?: number
  pencilColor?: DxfAppearanceColor
  bloomThreshold?: number
  bloomRadius?: number
  tintColor?: DxfAppearanceColor
  adjustFaces?: boolean
  postContrast?: number
  postBrightness?: number
  postPower?: number
  tint?: boolean
  bloomIntensity?: number
  color?: DxfAppearanceColor
  transparency?: number
  edgeWiggle?: number
  edgeTexturePath?: string
  depthOfField?: boolean
  focusDistance?: number
  focusWidth?: number
}

export interface DxfVisualStyle {
  description: string
  styleType: number
  format: 'classic' | 'tagged' | 'indexed'
  internal?: boolean
  traits: DxfVisualTraits
  /** 0 inherits, 1 sets, 2 clears bits, 3 adds bits. */
  operations?: Partial<Record<keyof DxfVisualTraits, 0 | 1 | 2 | 3>>
  /** Separate color immediately preceding the monochrome color in older files. */
  baseColor?: DxfAppearanceColor
  edgeApplication?: number
  group45?: number
  xdata?: readonly DxfExtendedData[]
}

// The indexed encoding uses one wire type per property, in property ID order.
const traits: readonly [keyof DxfVisualTraits, number, number, boolean][] = [
  ['lightingModel', 71, 90, false],
  ['lightingQuality', 72, 90, false],
  ['faceColorMode', 73, 90, false],
  ['faceFlags', 90, 90, true],
  ['faceOpacity', 40, 40, false],
  ['specularLevel', 41, 40, false],
  ['monochrome', 63, 62, false],
  ['edgeModel', 74, 90, false],
  ['edges', 91, 90, true],
  ['intersectionColor', 64, 62, false],
  ['obscuredColor', 65, 62, false],
  ['obscuredPattern', 75, 90, false],
  ['intersectionPattern', 175, 90, false],
  ['creaseAngle', 42, 40, false],
  ['edgeFlags', 92, 90, true],
  ['edgeColor', 66, 62, false],
  ['edgeOpacity', 43, 40, false],
  ['edgeWidth', 76, 90, false],
  ['overhang', 77, 90, false],
  ['jitter', 78, 90, false],
  ['silhouetteColor', 67, 62, false],
  ['silhouetteWidth', 79, 90, false],
  ['haloGap', 170, 90, false],
  ['isolines', 171, 90, false],
  ['preciseHiddenLines', 290, 290, false],
  ['displayFlags', 93, 90, true],
  ['brightness', 44, 40, false],
  ['shadowType', 173, 90, false],
  ['useDrawOrder', 0, 290, false],
  ['viewportTransparency', 0, 290, false],
  ['lightingEnabled', 0, 290, false],
  ['posterize', 0, 290, false],
  ['monochromeEffect', 0, 290, false],
  ['blur', 0, 290, false],
  ['pencil', 0, 290, false],
  ['bloom', 0, 290, false],
  ['pastel', 0, 290, false],
  ['blurAmount', 0, 90, false],
  ['pencilAngle', 0, 40, false],
  ['pencilScale', 0, 40, false],
  ['pencilPattern', 0, 90, false],
  ['pencilColor', 0, 62, false],
  ['bloomThreshold', 0, 90, false],
  ['bloomRadius', 0, 90, false],
  ['tintColor', 0, 62, false],
  ['adjustFaces', 0, 290, false],
  ['postContrast', 0, 90, false],
  ['postBrightness', 0, 90, false],
  ['postPower', 0, 90, false],
  ['tint', 0, 290, false],
  ['bloomIntensity', 0, 90, false],
  ['color', 0, 62, false],
  ['transparency', 0, 40, false],
  ['edgeWiggle', 0, 90, false],
  ['edgeTexturePath', 0, 1, false],
  ['depthOfField', 0, 290, false],
  ['focusDistance', 0, 40, false],
  ['focusWidth', 0, 40, false],
]
function readFlag(f: Fields, code: number) {
  const value = f.take(code)
  if (typeof value !== 'boolean') throw new SyntaxError('Invalid DXF visual style flag')
  return value
}
export function appearanceColor(f: Fields, code: number): DxfAppearanceColor {
  const c: DxfAppearanceColor = { index: f.number(code) }
  if (f.is(code + 358)) c.rgb = f.number(code + 358)
  if (f.is(code + 368)) c.name = f.text(code + 368)
  return c
}
export function colorFields(g: DxfGroup[], code: number, value: DxfAppearanceColor) {
  g.push(tag(code, whole(value.index, -32768, 32767)))
  if (value.rgb !== undefined) g.push(tag(code + 358, whole(value.rgb, 0, 0xffffff)))
  put(g, code + 368, value.name)
}
function operation(value: number, bits: boolean) {
  return whole(value, 0, bits ? 3 : 1) as 0 | 1 | 2 | 3
}
export function dxfVisualStyle(r: DxfRecord): DxfVisualStyle {
  if (r.type !== 'VISUALSTYLE') throw new RangeError('Expected DXF VISUALSTYLE')
  const f = new Fields(r, 'AcDbVisualStyle')
  const description = f.text(2), styleType = f.number(70)
  const version = f.is(177) ? whole(f.number(177), 2, 3) : 1
  const result: DxfVisualStyle = { description, styleType, format: version === 1 ? 'classic' : version === 2 ? 'tagged' : 'indexed', traits: {}, xdata: dxfXData(r) }
  if (version > 1) {
    result.internal = readFlag(f, 291)
    result.operations = {}
  }
  if (version === 3 && f.number(70) !== traits.length) throw new SyntaxError('Incorrect DXF visual trait count')
  for (const [key, legacy, indexed, bits] of traits) {
    if (version !== 3 && !legacy) break
    if (version !== 3 && legacy === 63 && f.is(62)) result.baseColor = appearanceColor(f, 62)
    if (version === 1 && legacy === 93 && f.is(174)) result.edgeApplication = f.number(174)
    const code = version === 3 ? indexed : legacy
    if (version === 1 && !f.is(code)) continue
    const value = indexed === 62 ? appearanceColor(f, code) : indexed === 290 ? readFlag(f, code) : indexed === 1 ? f.text(code) : f.number(code)
    Object.assign(result.traits, { [key]: value })
    if (result.operations) result.operations[key] = operation(f.number(176), bits)
  }
  if (version === 1) {
    if (f.is(291)) result.internal = readFlag(f, 291)
    if (f.is(45)) result.group45 = f.number(45)
  }
  f.end()
  return result
}

export function dxfVisualStyleFields(v: DxfVisualStyle): DxfGroup[] {
  const g = [tag(100, 'AcDbVisualStyle'), tag(2, v.description), tag(70, v.styleType)]
  const classic = v.format === 'classic', indexed = v.format === 'indexed'
  if (!classic) {
    if (!indexed && v.format !== 'tagged') throw new RangeError('Unknown DXF visual style encoding')
    if (v.edgeApplication !== undefined || v.group45 !== undefined || (indexed && v.baseColor)) throw new RangeError('Incompatible DXF visual style fields')
    g.push(tag(177, indexed ? 3 : 2), tag(291, v.internal ?? false))
    if (indexed) g.push(tag(70, traits.length))
  }
  for (const [key, oldCode, newCode, bits] of traits) {
    const value = v.traits[key], op = v.operations?.[key]
    const code = indexed ? newCode : oldCode
    if (!indexed && code === 63 && v.baseColor) colorFields(g, 62, v.baseColor)
    if (classic && code === 93) put(g, 174, v.edgeApplication)
    if (!code) {
      if (value !== undefined || op !== undefined) throw new RangeError('Indexed DXF style required for ' + key)
      continue
    }
    if (classic && op !== undefined) throw new RangeError('Classic DXF style cannot store operations')
    if (value === undefined) {
      if (classic) continue
      throw new RangeError('Missing DXF visual trait ' + key)
    }
    if (newCode === 62) {
      if (typeof value !== 'object') throw new RangeError('Expected DXF color for ' + key)
      colorFields(g, code, value)
    } else {
      if (typeof value === 'object') throw new RangeError('Unexpected DXF color for ' + key)
      g.push(tag(code, value))
    }
    if (!classic) g.push(tag(176, operation(op ?? 1, bits)))
  }
  if (classic) {
    put(g, 291, v.internal)
    put(g, 45, v.group45)
  }
  for (const field of g) check(field, dxfValueType(field.code)!, 'visual style')
  writeApplications(g, v.xdata)
  return g
}

/** Apply the style to a known base. Bit operations require an existing bit mask. */
export function dxfApplyVisualStyle(base: DxfVisualTraits, style: DxfVisualStyle): DxfVisualTraits {
  const result = { ...base }
  for (const [key, , , bits] of traits) {
    const op = operation(style.operations?.[key] ?? 1, bits), v = style.traits[key]
    if (!op || v === undefined) continue
    if (op === 1) Object.assign(result, { [key]: v })
    else {
      const previous = result[key]
      if (typeof previous !== 'number' || typeof v !== 'number') throw new RangeError('Missing DXF base flags for ' + key)
      Object.assign(result, { [key]: op === 2 ? previous & ~v : previous | v })
    }
  }
  return result
}
