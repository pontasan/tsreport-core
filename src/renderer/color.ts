// Template color parsing shared by every backend. Colors travel as strings
// through the whole pipeline; besides #RGB/#RRGGBB(AA) the template accepts
// print and calibrated colors:
//   cmyk(C,M,Y,K)        - process color, components in percent (0-100)
//   spot(Name,C,M,Y,K)   - spot color with its CMYK alternate (percent)
//   devicen(Name1,Name2;T1,T2;C,M,Y,K)
//   calgray(G,WX,WY,WZ,Gamma)
//   calrgb(R,G,B,WX,WY,WZ,GR,GG,GB[, nine Matrix values])
//   lab(L,A,B,WX,WY,WZ[, AMin,AMax,BMin,BMax])
// The PDF backend emits these natively; Canvas and SVG display an sRGB
// approximation.

import { xyzWithWhitePointToSrgb } from '../pdf/xyz-color.js'

export type CalibratedColor =
  | {
      kind: 'calgray'
      gray: number
      whitePoint: [number, number, number]
      gamma: number
    }
  | {
      kind: 'calrgb'
      components: [number, number, number]
      whitePoint: [number, number, number]
      gamma: [number, number, number]
      matrix: [number, number, number, number, number, number, number, number, number]
    }
  | {
      kind: 'lab'
      components: [number, number, number]
      whitePoint: [number, number, number]
      range: [number, number, number, number]
    }

export interface DeviceNColor {
  names: string[]
  tints: number[]
  alternateCmyk: [number, number, number, number]
}

export interface TemplateColor {
  /** sRGB approximation, 0..1 */
  r: number
  g: number
  b: number
  /** Native CMYK components 0..1 (null for RGB colors) */
  cmyk: [number, number, number, number] | null
  /** Spot color name (null for process colors) */
  spotName: string | null
  /** DeviceN process/spot colorants (null for non-DeviceN colors) */
  deviceN: DeviceNColor | null
  /** Native calibrated PDF color space (null for RGB/CMYK/spot colors) */
  calibrated: CalibratedColor | null
  /** Alpha 0..1 (from #RRGGBBAA; print colors are opaque) */
  alpha: number
}

const HEX = /^#?(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

function numericList(body: string): number[] | null {
  const parts = body.split(',')
  const values = new Array<number>(parts.length)
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i]!.trim()
    if (!NUMBER.test(token)) return null
    const value = Number(token)
    if (!Number.isFinite(value)) return null
    values[i] = value
  }
  return values
}

function percentages(body: string): number[] | null {
  const values = numericList(body)
  if (values === null) return null
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!
    if (value < 0 || value > 100) return null
    values[i] = value / 100
  }
  return values
}

function inUnitRange(value: number): boolean {
  return value >= 0 && value <= 1
}

function whitePoint(args: number[], offset: number): [number, number, number] | null {
  const x = args[offset]!, y = args[offset + 1]!, z = args[offset + 2]!
  return x > 0 && y > 0 && z > 0 ? [x, y, z] : null
}

function labToRgb(l: number, a: number, b: number, wp: [number, number, number]): [number, number, number] {
  const fy = (l + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const xr = labPivotInverse(fx)
  const yr = l > 8 ? Math.pow((l + 16) / 116, 3) : l / 903.3
  const zr = labPivotInverse(fz)
  return xyzWithWhitePointToSrgb(xr * wp[0], yr * wp[1], zr * wp[2], wp)
}

function labPivotInverse(v: number): number {
  const v3 = v * v * v
  return v3 > 216 / 24389 ? v3 : (116 * v - 16) / 903.3
}

function calrgbToRgb(
  components: [number, number, number],
  white: [number, number, number],
  gamma: [number, number, number],
  matrix: [number, number, number, number, number, number, number, number, number],
): [number, number, number] {
  const a = Math.pow(components[0], gamma[0])
  const b = Math.pow(components[1], gamma[1])
  const c = Math.pow(components[2], gamma[2])
  const x = matrix[0] * a + matrix[3] * b + matrix[6] * c
  const y = matrix[1] * a + matrix[4] * b + matrix[7] * c
  const z = matrix[2] * a + matrix[5] * b + matrix[8] * c
  return xyzWithWhitePointToSrgb(x, y, z, white)
}

function parsePrintColor(value: string): TemplateColor | null {
  if (!value.endsWith(')')) return null
  const start = value.indexOf('(')
  if (start < 0) return null
  const name = value.slice(0, start).toLowerCase()
  const body = value.slice(start + 1, -1)
  if (name === 'cmyk' || name === 'spot' || name === 'devicen') {
    let spotName: string | null = null
    let deviceN: DeviceNColor | null = null
    let process = body
    if (name === 'spot') {
      const comma = body.indexOf(',')
      if (comma < 0) return null
      // The editor represents a spot awaiting its name as a process color.
      spotName = body.slice(0, comma).trim() || null
      if (spotName && /[()]/.test(spotName)) return null
      process = body.slice(comma + 1)
    }
    const parts = name === 'devicen' ? body.split(';') : null
    if (parts !== null) {
      if (parts.length !== 3) return null
      process = parts[2]!
    }
    const channels = percentages(process)
    if (channels === null || channels.length !== 4) return null
    const cmyk: [number, number, number, number] = [channels[0]!, channels[1]!, channels[2]!, channels[3]!]
    if (parts !== null) {
      const names = parts[0]!.split(',')
      const tints = percentages(parts[1]!)
      if (tints === null || names.length !== tints.length) return null
      for (let i = 0; i < names.length; i++) {
        const ink = names[i]!.trim()
        if (!ink || /[()]/.test(ink)) return null
        names[i] = ink
      }
      deviceN = { names, tints, alternateCmyk: cmyk }
    }
    const scale = 1 - cmyk[3]
    return {
      r: (1 - cmyk[0]) * scale, g: (1 - cmyk[1]) * scale, b: (1 - cmyk[2]) * scale,
      cmyk: deviceN === null ? cmyk : null, spotName, deviceN, calibrated: null, alpha: 1,
    }
  }
  if (name !== 'calgray' && name !== 'calrgb' && name !== 'lab') return null
  const args = numericList(body)
  if (args === null) return null
  const wp = whitePoint(args, name === 'calgray' ? 1 : 3)
  if (wp === null) return null
  let calibrated: CalibratedColor
  let rgb: [number, number, number]
  if (name === 'calgray') {
    const gray = args[0]!, gamma = args[4]!
    if (args.length !== 5 || !inUnitRange(gray) || gamma <= 0) return null
    const y = Math.pow(gray, gamma)
    rgb = xyzWithWhitePointToSrgb(y * wp[0], y * wp[1], y * wp[2], wp)
    calibrated = { kind: 'calgray', gray, whitePoint: wp, gamma }
  } else if (name === 'calrgb') {
    if (args.length !== 9 && args.length !== 18) return null
    const components: [number, number, number] = [args[0]!, args[1]!, args[2]!]
    const gamma: [number, number, number] = [args[6]!, args[7]!, args[8]!]
    for (let i = 0; i < 3; i++) if (!inUnitRange(components[i]!) || gamma[i]! <= 0) return null
    const matrix: [number, number, number, number, number, number, number, number, number] = args.length === 18
      ? [args[9]!, args[10]!, args[11]!, args[12]!, args[13]!, args[14]!, args[15]!, args[16]!, args[17]!]
      : [1, 0, 0, 0, 1, 0, 0, 0, 1]
    rgb = calrgbToRgb(components, wp, gamma, matrix)
    calibrated = { kind: 'calrgb', components, whitePoint: wp, gamma, matrix }
  } else {
    if (args.length !== 6 && args.length !== 10) return null
    const range: [number, number, number, number] = args.length === 10
      ? [args[6]!, args[7]!, args[8]!, args[9]!] : [-100, 100, -100, 100]
    const l = args[0]!, a = args[1]!, b = args[2]!
    if (l < 0 || l > 100 || a < range[0] || a > range[1] || b < range[2] || b > range[3]) return null
    rgb = labToRgb(l, a, b, wp)
    calibrated = { kind: 'lab', components: [l, a, b], whitePoint: wp, range }
  }
  if (!rgb.every(Number.isFinite)) return null
  return { r: rgb[0], g: rgb[1], b: rgb[2], cmyk: null, spotName: null, deviceN: null, calibrated, alpha: 1 }
}

function requirePrintColor(value: string): TemplateColor {
  const parsed = parsePrintColor(value)
  if (parsed === null) throw new Error('Invalid template color: ' + JSON.stringify(value))
  return parsed
}

export function parseTemplateColor(color: string): TemplateColor {
  const trimmed = color.trim()
  if (!HEX.test(trimmed)) return requirePrintColor(trimmed)
  const hex = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed
  const short = hex.length <= 4
  const bits = short ? 4 : 8
  const mask = (1 << bits) - 1
  const hasAlpha = hex.length === 4 || hex.length === 8
  const packed = parseInt(hex, 16)
  const rgb = hasAlpha ? packed >>> bits : packed
  return {
    r: (rgb >>> (2 * bits)) / mask,
    g: ((rgb >>> bits) & mask) / mask,
    b: (rgb & mask) / mask,
    alpha: hasAlpha ? (packed & mask) / mask : 1,
    cmyk: null, spotName: null, deviceN: null, calibrated: null,
  }
}

/** True only for complete, valid native print color expressions. */
export function isPrintColor(color: string): boolean {
  return parsePrintColor(color.trim()) !== null
}

function displayByte(value: number): string {
  return Math.round(value * 255).toString(16).padStart(2, '0')
}

function displayHex(parsed: TemplateColor): string {
  return '#' + displayByte(parsed.r) + displayByte(parsed.g) + displayByte(parsed.b)
}

/** Converts a print color to its #RRGGBB approximation, preserving arbitrary CSS. */
export function toDisplayColor(color: string): string {
  const parsed = parsePrintColor(color.trim())
  return parsed === null ? color : displayHex(parsed)
}

/** Backend colors follow the template grammar, unlike CSS passed to toDisplayColor. */
export function templateDisplayColor(color: string): string {
  const value = color.trim()
  if (HEX.test(value)) return value.startsWith('#') ? value : '#' + value
  return displayHex(requirePrintColor(value))
}
