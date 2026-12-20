import { Sink } from './codec.js'
import { latinBytes } from './strings.js'

const SLIDE_SIGNATURE = new TextEncoder().encode('AutoCAD Slide\r\n\x1a\0')
const SLIDE_LIB_SIGNATURE = new TextEncoder().encode('AutoCAD Slide Library 1.0\r\n\x1a\0\0\0\0')

export type DxfSlideRecord =
  | { kind: 'color'; color: number }
  | { kind: 'vector'; from: readonly [number, number]; to: readonly [number, number] }
  | { kind: 'fill'; vertices: readonly (readonly [number, number])[] }

export interface DxfSlide {
  level: 1 | 2
  littleEndian: boolean
  width: number
  height: number
  aspectRatio: number
  hardwareFill: number
  records: DxfSlideRecord[]
}

export interface DxfSlideInit {
  level?: 1 | 2
  littleEndian?: boolean
  width: number
  height: number
  aspectRatio?: number
  hardwareFill?: number
  records: readonly DxfSlideRecord[]
}

export interface DxfSlideLibraryEntry {
  name: string
  slide: DxfSlide
}

function signedByte(b: number): number {
  return b > 127 ? b - 256 : b
}

/** Read an AutoCAD Slide (.sld) binary buffer (Level 1 old header and Level 2 portable header). */
export function readDxfSlide(input: Uint8Array | ArrayBuffer): DxfSlide {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (b.length < 31 || !SLIDE_SIGNATURE.every((v, i) => b[i] === v)) {
    throw new SyntaxError('Invalid AutoCAD Slide signature')
  }
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const typeIndicator = b[17]!
  if (typeIndicator !== 56 && typeIndicator !== 0x56) {
    throw new SyntaxError('Invalid AutoCAD Slide type indicator: ' + typeIndicator)
  }
  const level = b[18]!
  let littleEndian = true
  let width: number
  let height: number
  let aspectRatio: number
  let hardwareFill: number
  let at: number

  if (level === 2) {
    const testLE = view.getUint16(29, true)
    const testBE = view.getUint16(29, false)
    if (testLE === 0x1234) littleEndian = true
    else if (testBE === 0x1234) littleEndian = false
    else throw new SyntaxError('Invalid AutoCAD Slide endian test word')
    width = view.getInt16(19, littleEndian)
    height = view.getInt16(21, littleEndian)
    // Spec: aspect ratio in Level 2 is always written least-significant-byte first, scaled by 1e7.
    aspectRatio = view.getInt32(23, true) / 10_000_000
    hardwareFill = view.getInt16(27, littleEndian)
    at = 31
  } else if (level === 1) {
    if (b.length < 32) throw new RangeError('Truncated old-format AutoCAD Slide header')
    width = view.getInt16(19, true)
    height = view.getInt16(21, true)
    aspectRatio = view.getFloat64(23, true)
    hardwareFill = view.getInt16(31 - 1, true)
    // Old slide header: 17 (id) + 1 (type) + 1 (level) + 2 (highX) + 2 (highY) + 8 (double aspect) + 2 (hwfill) + 1 (filler) = 34 bytes
    if (b.length < 34) throw new RangeError('Truncated old-format AutoCAD Slide header')
    hardwareFill = view.getInt16(31, true)
    at = 34
  } else {
    throw new SyntaxError('Unsupported AutoCAD Slide level: ' + level)
  }

  if (width < 0 || height < 0 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    throw new RangeError('Invalid AutoCAD Slide dimensions')
  }

  const records: DxfSlideRecord[] = []
  let lastX = 0
  let lastY = 0
  let flood: [number, number][] | null = null
  let expectedFloodCount = 0

  while (at < b.length) {
    if (at + 2 > b.length) throw new RangeError('Truncated AutoCAD Slide record at byte ' + at)
    const word = view.getUint16(at, littleEndian)
    at += 2
    const high = (word >>> 8) & 0xff
    const low = word & 0xff

    if (high <= 0x7f) {
      if (at + 6 > b.length) throw new RangeError('Truncated AutoCAD Slide vector record')
      const fromX = (word << 16) >> 16
      const fromY = view.getInt16(at, littleEndian)
      const toX = view.getInt16(at + 2, littleEndian)
      const toY = view.getInt16(at + 4, littleEndian)
      at += 6
      lastX = fromX
      lastY = fromY
      records.push({ kind: 'vector', from: [fromX, fromY], to: [toX, toY] })
    } else if (high === 0xfb) {
      if (at + 3 > b.length) throw new RangeError('Truncated AutoCAD Slide offset vector')
      const dx0 = signedByte(low)
      const dy0 = signedByte(b[at]!)
      const dx1 = signedByte(b[at + 1]!)
      const dy1 = signedByte(b[at + 2]!)
      at += 3
      const fromX = lastX + dx0
      const fromY = lastY + dy0
      const toX = lastX + dx1
      const toY = lastY + dy1
      lastX = fromX
      lastY = fromY
      records.push({ kind: 'vector', from: [fromX, fromY], to: [toX, toY] })
    } else if (high === 0xfc) {
      break
    } else if (high === 0xfd) {
      if (at + 4 > b.length) throw new RangeError('Truncated AutoCAD Slide solid fill record')
      const vx = view.getInt16(at, littleEndian)
      const vy = view.getInt16(at + 2, littleEndian)
      at += 4
      if (vy < 0) {
        if (flood === null) {
          flood = []
          expectedFloodCount = vx
        } else {
          if (expectedFloodCount > 0 && flood.length !== expectedFloodCount) {
            throw new SyntaxError('AutoCAD Slide solid fill vertex count mismatch')
          }
          records.push({ kind: 'fill', vertices: flood })
          flood = null
          expectedFloodCount = 0
        }
      } else {
        if (flood === null) throw new SyntaxError('Unexpected AutoCAD Slide fill vertex outside flood sequence')
        flood.push([vx, vy])
      }
    } else if (high === 0xfe) {
      if (at + 1 > b.length) throw new RangeError('Truncated AutoCAD Slide common-endpoint vector')
      const dx = signedByte(low)
      const dy = signedByte(b[at]!)
      at += 1
      const fromX = lastX
      const fromY = lastY
      const toX = lastX + dx
      const toY = lastY + dy
      lastX = toX
      lastY = toY
      records.push({ kind: 'vector', from: [fromX, fromY], to: [toX, toY] })
    } else if (high === 0xff) {
      records.push({ kind: 'color', color: low })
    } else {
      throw new SyntaxError('Unknown AutoCAD Slide record opcode 0x' + high.toString(16))
    }
  }
  if (flood !== null) throw new SyntaxError('Unclosed AutoCAD Slide solid fill sequence')
  return { level: level as 1 | 2, littleEndian, width, height, aspectRatio, hardwareFill, records }
}

/** Serialize a DxfSlide into an AutoCAD Slide (.sld) binary buffer. */
export function writeDxfSlide(slide: DxfSlideInit): Uint8Array {
  const level = slide.level ?? 2
  const aspectRatio = slide.aspectRatio ?? (slide.height > 0 ? slide.width / slide.height : 1)
  if ((level !== 1 && level !== 2) || slide.width < 0 || slide.width > 0x7fff ||
      slide.height < 0 || slide.height > 0x7fff || !Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    throw new RangeError('Invalid AutoCAD Slide header values')
  }
  const le = level === 1 ? true : (slide.littleEndian ?? true)
  const sink = new Sink()
  sink.put(SLIDE_SIGNATURE)
  sink.byte(56)
  sink.byte(level)

  const put16 = (val: number): void => {
    const p = sink.space(2)
    sink.view.setInt16(p, val, le)
  }
  const putU16 = (val: number): void => {
    const p = sink.space(2)
    sink.view.setUint16(p, val, le)
  }

  put16(slide.width)
  put16(slide.height)
  if (level === 2) {
    const p = sink.space(4)
    sink.view.setInt32(p, Math.round(aspectRatio * 10_000_000), true)
    put16(slide.hardwareFill ?? 2)
    putU16(0x1234)
  } else {
    const p = sink.space(8)
    sink.view.setFloat64(p, aspectRatio, true)
    put16(slide.hardwareFill ?? 2)
    sink.byte(0)
  }

  for (const rec of slide.records) {
    if (rec.kind === 'color') {
      if (!Number.isInteger(rec.color) || rec.color < 0 || rec.color > 255) {
        throw new RangeError('Invalid AutoCAD Slide color: ' + rec.color)
      }
      putU16(0xff00 | rec.color)
    } else if (rec.kind === 'vector') {
      const [x0, y0] = rec.from
      const [x1, y1] = rec.to
      if (x0 < 0 || x0 > 0x7fff || y0 < 0 || y0 > 0x7fff || x1 < 0 || x1 > 0x7fff || y1 < 0 || y1 > 0x7fff) {
        throw new RangeError('AutoCAD Slide vector coordinates out of 0..32767 range')
      }
      put16(x0)
      put16(y0)
      put16(x1)
      put16(y1)
    } else if (rec.kind === 'fill') {
      if (rec.vertices.length < 3) throw new RangeError('AutoCAD Slide solid fill requires at least 3 vertices')
      putU16(0xfd00)
      put16(rec.vertices.length)
      put16(-1)
      for (const [vx, vy] of rec.vertices) {
        if (vx < 0 || vx > 0x7fff || vy < 0 || vy > 0x7fff) {
          throw new RangeError('AutoCAD Slide fill vertex out of 0..32767 range')
        }
        putU16(0xfd00)
        put16(vx)
        put16(vy)
      }
      putU16(0xfd00)
      put16(0)
      put16(-1)
    }
  }
  putU16(0xfc00)
  return sink.bytes.slice(0, sink.size)
}

/** Read an AutoCAD Slide Library (.slb) binary archive into named DxfSlide entries. */
export function readDxfSlideLibrary(input: Uint8Array | ArrayBuffer): DxfSlideLibraryEntry[] {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (b.length < 68 || !SLIDE_LIB_SIGNATURE.every((v, i) => b[i] === v)) {
    throw new SyntaxError('Invalid AutoCAD Slide Library signature')
  }
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const dir: { name: string; offset: number }[] = []
  let at = 32
  let foundTerminator = false
  while (at + 36 <= b.length) {
    const firstByte = b[at]!
    if (firstByte === 0) {
      foundTerminator = true
      at += 36
      break
    }
    let nameEnd = at
    while (nameEnd < at + 32 && b[nameEnd] !== 0) nameEnd++
    const name = latinBytes(b.subarray(at, nameEnd))
    const offset = view.getUint32(at + 32, true)
    dir.push({ name, offset })
    at += 36
  }
  if (!foundTerminator) throw new SyntaxError('Missing AutoCAD Slide Library directory terminator')
  const entries: DxfSlideLibraryEntry[] = []
  for (let i = 0; i < dir.length; i++) {
    const item = dir[i]!
    const nextOffset = i + 1 < dir.length ? dir[i + 1]!.offset : b.length
    if (item.offset < at || item.offset >= b.length || nextOffset < item.offset || nextOffset > b.length) {
      throw new RangeError('Invalid AutoCAD Slide Library offset for ' + item.name)
    }
    entries.push({ name: item.name, slide: readDxfSlide(b.subarray(item.offset, nextOffset)) })
  }
  return entries
}

/** Serialize named DxfSlide entries into an AutoCAD Slide Library (.slb) binary archive. */
export function writeDxfSlideLibrary(entries: readonly { name: string; slide: DxfSlideInit }[]): Uint8Array {
  const sink = new Sink()
  sink.put(SLIDE_LIB_SIGNATURE)
  const encodedSlides: Uint8Array[] = []
  const names: Uint8Array[] = []
  for (const entry of entries) {
    if (!entry.name || entry.name.length > 31 || /[\x00-\x1f]/.test(entry.name)) {
      throw new RangeError('Invalid AutoCAD Slide Library entry name: ' + entry.name)
    }
    const nameBytes = new TextEncoder().encode(entry.name)
    if (nameBytes.length > 31) throw new RangeError('AutoCAD Slide Library name exceeds 31 bytes: ' + entry.name)
    names.push(nameBytes)
    encodedSlides.push(writeDxfSlide(entry.slide))
  }

  let slideOffset = 32 + (entries.length + 1) * 36
  for (let i = 0; i < entries.length; i++) {
    const p = sink.space(36)
    sink.bytes.fill(0, p, p + 36)
    sink.bytes.set(names[i]!, p)
    sink.view.setUint32(p + 32, slideOffset, true)
    slideOffset += encodedSlides[i]!.length
  }
  // Terminating 36-byte null entry
  const term = sink.space(36)
  sink.bytes.fill(0, term, term + 36)

  for (const s of encodedSlides) sink.put(s)
  return sink.bytes.slice(0, sink.size)
}
