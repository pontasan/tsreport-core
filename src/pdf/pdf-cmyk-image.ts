import { sha256 } from '../encryption/sha256.js'

/** Bind the native stream to the exact editable preview, including after serialization. */
export function pdfPreviewDigest(bytes: Uint8Array): string {
  const digest = sha256(bytes)
  let hex = ''
  for (let i = 0; i < digest.length; i++) hex += digest[i]!.toString(16).padStart(2, '0')
  return hex
}

// Neugebauer overprint primaries, RGB bytes sampled from a 16-patch
// unprofiled DeviceCMYK chart with Poppler 26.02.0. Bits: C M Y K.
const primaries = new Uint8Array([
  255,255,255, 35,31,32, 255,242,0, 28,26,0,
  236,0,140, 36,0,0, 237,28,36, 34,0,0,
  0,173,239, 0,15,36, 0,166,80, 0,19,0,
  46,49,146, 0,0,2, 54,54,57, 0,0,0,
])

/** Interpolate ink coverage instead of clipping each ink plus black at 100%. */
export function deviceCmykImageToRgb(values: number[]): [number, number, number] {
  const c = values[0]!, m = values[1]!, y = values[2]!, k = values[3]!
  const cm0 = (1 - c) * (1 - m), cm1 = (1 - c) * m, cm2 = c * (1 - m), cm3 = c * m
  const yk0 = (1 - y) * (1 - k), yk1 = (1 - y) * k, yk2 = y * (1 - k), yk3 = y * k
  const rgb: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    rgb[i] = (
      cm0 * (primaries[i]! * yk0 + primaries[i+3]! * yk1 + primaries[i+6]! * yk2 + primaries[i+9]! * yk3)
      + cm1 * (primaries[i+12]! * yk0 + primaries[i+15]! * yk1 + primaries[i+18]! * yk2 + primaries[i+21]! * yk3)
      + cm2 * (primaries[i+24]! * yk0 + primaries[i+27]! * yk1 + primaries[i+30]! * yk2 + primaries[i+33]! * yk3)
      + cm3 * (primaries[i+36]! * yk0 + primaries[i+39]! * yk1 + primaries[i+42]! * yk2 + primaries[i+45]! * yk3)
    ) / 255
  }
  return rgb
}
