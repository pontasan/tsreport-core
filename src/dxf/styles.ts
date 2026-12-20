/**
 * DXF Color (AutoCAD Color Index 0..256 & 24-bit TrueColor), Lineweight, and Drawing Units.
 */

const HUE_LEVELS: readonly [number, number, number][] = [
  [1, 0, 0], [1, 0.25, 0], [1, 0.5, 0], [1, 0.75, 0],
  [1, 1, 0], [0.75, 1, 0], [0.5, 1, 0], [0.25, 1, 0],
  [0, 1, 0], [0, 1, 0.25], [0, 1, 0.5], [0, 1, 0.75],
  [0, 1, 1], [0, 0.75, 1], [0, 0.5, 1], [0, 0.25, 1],
  [0, 0, 1], [0.25, 0, 1], [0.5, 0, 1], [0.75, 0, 1],
  [1, 0, 1], [1, 0, 0.75], [1, 0, 0.5], [1, 0, 0.25],
]

const SHADE_MAXIMA = [255, 189, 129, 104, 79] as const

function buildAciPalette(): Uint32Array {
  const table = new Uint32Array(256)
  table[1] = 0xff0000
  table[2] = 0xffff00
  table[3] = 0x00ff00
  table[4] = 0x00ffff
  table[5] = 0x0000ff
  table[6] = 0xff00ff
  table[7] = 0xffffff
  table[8] = 0x414141
  table[9] = 0x808080
  for (let hue = 0; hue < 24; hue++) {
    const [hr, hg, hb] = HUE_LEVELS[hue]!
    const q0 = Math.floor(255 * hr)
    const q1 = Math.floor(255 * hg)
    const q2 = Math.floor(255 * hb)
    for (let s = 0; s < 5; s++) {
      const vmax = SHADE_MAXIMA[s]!
      const evenIdx = 10 + hue * 10 + s * 2
      const er = Math.floor((vmax * q0) / 255)
      const eg = Math.floor((vmax * q1) / 255)
      const eb = Math.floor((vmax * q2) / 255)
      table[evenIdx] = (er << 16) | (eg << 8) | eb

      const vmin = Math.round((vmax * 2) / 3)
      const span = vmax - vmin
      const or = Math.floor(vmin + span * hr)
      const og = Math.floor(vmin + span * hg)
      const ob = Math.floor(vmin + span * hb)
      table[evenIdx + 1] = (or << 16) | (og << 8) | ob
    }
  }
  table[250] = 0x333333
  table[251] = 0x505050
  table[252] = 0x696969
  table[253] = 0x828282
  table[254] = 0xbebebe
  table[255] = 0xffffff
  return table
}

const ACI_PALETTE = buildAciPalette()

/** Format a 24-bit 0xRRGGBB integer as a CSS '#rrggbb' string. */
export function dxfRgbHex(rgb: number): string {
  if (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff) {
    throw new RangeError('Invalid 24-bit RGB color: ' + rgb)
  }
  return '#' + rgb.toString(16).padStart(6, '0')
}

/** Parse a CSS '#rgb' or '#rrggbb' string into a 24-bit 0xRRGGBB integer, or null if not hex. */
export function dxfParseHexColor(color: string): number | null {
  const s = color.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return parseInt(s.slice(1), 16)
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = parseInt(s[1]!, 16)
    const g = parseInt(s[2]!, 16)
    const b = parseInt(s[3]!, 16)
    return ((r * 17) << 16) | ((g * 17) << 8) | (b * 17)
  }
  return null
}

/**
 * Return the 24-bit 0xRRGGBB color for an AutoCAD Color Index (1..255).
 * Index 7 resolves to black (0x000000) on light backgrounds (default) and white (0xFFFFFF) on dark backgrounds.
 */
export function dxfAciRgb(aci: number, lightBackground = true): number {
  const index = Math.abs(aci)
  if (!Number.isInteger(index) || index < 1 || index > 255) {
    throw new RangeError('Expected DXF ACI color in 1..255, received ' + aci)
  }
  if (index === 7) return lightBackground ? 0x000000 : 0xffffff
  return ACI_PALETTE[index]!
}

/** Return the '#rrggbb' hex color for an AutoCAD Color Index (1..255). */
export function dxfAciHex(aci: number, lightBackground = true): string {
  return dxfRgbHex(dxfAciRgb(aci, lightBackground))
}

/** Find the closest standard ACI color (1..255) for a 24-bit 0xRRGGBB value. */
export function dxfNearestAci(rgb: number, lightBackground = true): number {
  if (!Number.isInteger(rgb) || rgb < 0 || rgb > 0xffffff) {
    throw new RangeError('Invalid 24-bit RGB color: ' + rgb)
  }
  const r = (rgb >> 16) & 0xff
  const g = (rgb >> 8) & 0xff
  const b = rgb & 0xff
  if (lightBackground && r === 0 && g === 0 && b === 0) return 7
  if (!lightBackground && r === 255 && g === 255 && b === 255) return 7
  let bestIndex = 7
  let bestDist = Infinity
  for (let i = 1; i <= 255; i++) {
    const c = i === 7 ? (lightBackground ? 0x000000 : 0xffffff) : ACI_PALETTE[i]!
    const dr = r - ((c >> 16) & 0xff)
    const dg = g - ((c >> 8) & 0xff)
    const db = b - (c & 0xff)
    const dist = dr * dr + dg * dg + db * db
    if (dist < bestDist) {
      bestDist = dist
      bestIndex = i
      if (dist === 0) break
    }
  }
  return bestIndex
}

/** Decode DXF group 440 / AcCmTransparency 32-bit packed value to an opacity in [0, 1]. */
export function dxfTransparencyToOpacity(packed: number | undefined): number {
  if (packed === undefined) return 1
  const u = packed >>> 0
  // Bit 25 (0x02000000) signals explicit alpha byte in low 8 bits (0 = transparent, 255 = opaque).
  if ((u & 0x02000000) !== 0) {
    const alpha = u & 0xff
    return Math.max(0, Math.min(1, alpha / 255))
  }
  return 1
}

/** Encode an opacity in [0, 1] into DXF group 440 / AcCmTransparency packed format. */
export function dxfOpacityToTransparency(opacity: number): number {
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
    throw new RangeError('Invalid DXF opacity: ' + opacity)
  }
  return 0x02000000 | Math.round(opacity * 255)
}

/** Standard DXF lineweight enum values in hundredths of a millimeter (1/100 mm). */
export const DXF_STANDARD_LINEWEIGHTS: readonly number[] = [
  0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50,
  53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211,
]

/**
 * Convert a resolved DXF lineweight enum (-3 Default or 0..211 in 1/100 mm) to millimeters.
 * Negative inheritance sentinels (-1 ByLayer, -2 ByBlock) must be resolved before calling,
 * or default to `defaultMm` (0.25 mm).
 */
export function dxfLineWeightMm(weight: number | undefined, defaultMm = 0.25): number {
  if (weight === undefined || weight < 0) return defaultMm
  return weight / 100
}

/**
 * Convert a resolved DXF lineweight enum to points (1 pt = 1/72 inch = 25.4/72 mm).
 * Weight 0 (hairline) resolves to `hairlinePt` (default 0.25 pt so hairlines remain visible).
 */
export function dxfLineWeightPt(weight: number | undefined, defaultMm = 0.25, hairlinePt = 0.25): number {
  if (weight === 0) return hairlinePt
  const mm = dxfLineWeightMm(weight, defaultMm)
  const pt = (mm * 72) / 25.4
  return pt > 0 ? pt : hairlinePt
}

/** Find the nearest standard DXF lineweight enum (0..211) for a stroke width in points. */
export function dxfNearestLineWeight(strokeWidthPt: number): number {
  if (!Number.isFinite(strokeWidthPt) || strokeWidthPt < 0) {
    throw new RangeError('Invalid stroke width in pt: ' + strokeWidthPt)
  }
  const hundredthsMm = (strokeWidthPt * 25.4 * 100) / 72
  let best = 0
  let bestDiff = Infinity
  for (let i = 0; i < DXF_STANDARD_LINEWEIGHTS.length; i++) {
    const candidate = DXF_STANDARD_LINEWEIGHTS[i]!
    const diff = Math.abs(hundredthsMm - candidate)
    if (diff < bestDiff) {
      bestDiff = diff
      best = candidate
    }
  }
  return best
}

// Physical millimeter length for each $INSUNITS code (0..24).
// Unitless (0) defaults to 1 mm when physical conversion is requested unless overridden.
const INSUNITS_TO_MM: readonly number[] = [
  1,                    // 0: Unitless (1:1 mm convention when unscaled)
  25.4,                 // 1: Inches
  304.8,                // 2: Feet
  1_609_344,            // 3: Miles
  1,                    // 4: Millimeters
  10,                   // 5: Centimeters
  1_000,                // 6: Meters
  1_000_000,            // 7: Kilometers
  0.0000254,            // 8: Microinches
  0.0254,               // 9: Mils
  914.4,                // 10: Yards
  1e-7,                 // 11: Angstroms
  1e-6,                 // 12: Nanometers
  0.001,                // 13: Microns
  100,                  // 14: Decimeters
  10_000,               // 15: Decameters
  100_000,              // 16: Hectometers
  1_000_000_000_000,    // 17: Gigameters
  1.495978707e14,       // 18: Astronomical units
  9.4607304725808e18,   // 19: Light years
  3.085677581491367e19, // 20: Parsecs
  1200_000 / 3937,      // 21: US Survey Feet
  100_000 / 3937,       // 22: US Survey Inches
  3600_000 / 3937,      // 23: US Survey Yards
  6336000_000 / 3937,   // 24: US Survey Miles
]

/** Millimeters per 1 drawing unit for $INSUNITS code (0..24). */
export function dxfUnitToMm(insunits: number | undefined, unitlessMm = 1): number {
  if (insunits === undefined || insunits === 0) return unitlessMm
  if (!Number.isInteger(insunits) || insunits < 0 || insunits >= INSUNITS_TO_MM.length) {
    throw new RangeError('Invalid DXF $INSUNITS code: ' + insunits)
  }
  return INSUNITS_TO_MM[insunits]!
}

/** Points (1/72 inch) per 1 drawing unit for $INSUNITS code (0..24). */
export function dxfUnitToPt(insunits: number | undefined, unitlessPt = 1): number {
  if (insunits === undefined || insunits === 0) return unitlessPt
  return (dxfUnitToMm(insunits) * 72) / 25.4
}
