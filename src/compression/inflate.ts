import { adler32 } from './adler32.js'

/**
 * Pure JavaScript inflate (deflate decompression) implementation
 * RFC 1951 compliant
 * Used for decompressing WOFF tables
 * No external dependencies, works in both Node.js and browsers
 */

// Code lengths for the fixed Huffman table
const FIXED_LIT_LEN_LENGTHS = new Uint8Array(288)
// 0-143: 8bit, 144-255: 9bit, 256-279: 7bit, 280-287: 8bit
for (let i = 0; i <= 143; i++) FIXED_LIT_LEN_LENGTHS[i] = 8
for (let i = 144; i <= 255; i++) FIXED_LIT_LEN_LENGTHS[i] = 9
for (let i = 256; i <= 279; i++) FIXED_LIT_LEN_LENGTHS[i] = 7
for (let i = 280; i <= 287; i++) FIXED_LIT_LEN_LENGTHS[i] = 8

const FIXED_DIST_LENGTHS = new Uint8Array(32)
for (let i = 0; i < 32; i++) FIXED_DIST_LENGTHS[i] = 5

// Extra bits and base values for length codes
const LENGTH_EXTRA_BITS = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
]
const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115,
  131, 163, 195, 227, 258,
]

// Extra bits and base values for distance codes
const DIST_EXTRA_BITS = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12,
  13, 13,
]
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537,
  2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
]

// Code length order (RFC 1951 Section 3.2.7)
const CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

/**
 * Huffman table
 */
interface HuffmanTable {
  /** Number of symbols per code length */
  counts: Uint16Array
  /** Sorted symbol array */
  symbols: Uint16Array
  prefix: Uint16Array
}

/**
 * Bit reader (LSB-first)
 */
class BitReader {
  private readonly data: Uint8Array
  private pos: number
  private bitBuf: number
  private bitCount: number

  constructor(data: Uint8Array, offset: number) {
    this.data = data
    this.pos = offset
    this.bitBuf = 0
    this.bitCount = 0
  }

  /** Current byte position */
  get bytePosition(): number {
    return this.pos - (this.bitCount >> 3)
  }

  /** Align the bit buffer to a byte boundary */
  alignToByte(): void {
    const discard = this.bitCount & 7
    this.bitBuf >>>= discard
    this.bitCount -= discard
  }

  /** Read n bits (safe up to 25 bits) */
  readBits(n: number): number {
    while (this.bitCount < n) {
      if (this.pos >= this.data.length) {
        throw new Error('Inflate: unexpected end of data')
      }
      this.bitBuf |= this.data[this.pos]! << this.bitCount
      this.pos++
      this.bitCount += 8
    }
    const val = this.bitBuf & ((1 << n) - 1)
    this.bitBuf >>>= n
    this.bitCount -= n
    return val
  }

  /** Read a Uint16 in little-endian (after byte alignment) */
  readUint16LE(): number {
    this.alignToByte()
    const lo = this.readBits(8)
    const hi = this.readBits(8)
    return lo | (hi << 8)
  }

  /** Copy the specified number of bytes */
  copyBytes(dest: Uint8Array, destOffset: number, count: number): void {
    this.alignToByte()
    // Consume the bytes remaining in the bit buffer first
    const bytePos = this.pos - (this.bitCount >> 3)
    if (bytePos + count > this.data.length) throw new Error('Inflate: unexpected end of data')
    this.pos = bytePos
    this.bitBuf = 0
    this.bitCount = 0
    dest.set(this.data.subarray(this.pos, this.pos + count), destOffset)
    this.pos += count
  }

  /** Decode a symbol using a Huffman table */
  decodeSymbol(table: HuffmanTable): number {
    // A nine-bit lookup covers all fixed codes and most dynamic ones.
    while (this.bitCount < 9 && this.pos < this.data.length) {
      this.bitBuf |= this.data[this.pos++]! << this.bitCount
      this.bitCount += 8
    }
    const entry = table.prefix[this.bitBuf & 511]!
    const length = entry & 15
    if (length && length <= this.bitCount) {
      this.bitBuf >>>= length
      this.bitCount -= length
      return entry >>> 4
    }
    let code = 0
    let first = 0
    let index = 0

    for (let len = 1; len <= 15; len++) {
      code |= this.readBits(1)
      const count = table.counts[len]!
      if (code < first + count) {
        return table.symbols[index + (code - first)]!
      }
      index += count
      first = (first + count) << 1
      code <<= 1
    }

    throw new Error('Inflate: invalid huffman code')
  }
}

/**
 * Build a Huffman table from a code length array
 */
function buildHuffmanTable(lengths: Uint8Array, count: number): HuffmanTable {
  const counts = new Uint16Array(16)
  const symbols = new Uint16Array(count)

  // Count the number of codes for each length
  for (let i = 0; i < count; i++) {
    if (lengths[i]!) {
      counts[lengths[i]!]!++
    }
  }

  let remaining = 1
  for (let len = 1; len <= 15; len++) {
    remaining = 2 * remaining - counts[len]!
    if (remaining < 0) throw new Error('Inflate: oversubscribed Huffman tree')
  }

  // Sort symbols (by length, then by symbol value within the same length)
  const offsets = new Uint16Array(16)
  for (let len = 1; len < 16; len++) {
    offsets[len] = offsets[len - 1]! + counts[len - 1]!
  }

  for (let sym = 0; sym < count; sym++) {
    if (lengths[sym]!) {
      symbols[offsets[lengths[sym]!]!] = sym
      offsets[lengths[sym]!]!++
    }
  }

  // Canonical codes arrive most-significant bit first in the LSB buffer.
  const prefix = new Uint16Array(512)
  let code = 0, index = 0
  for (let len = 1; len <= 9; len++, code <<= 1) {
    for (let i = 0; i < counts[len]!; i++, code++) {
      let reversed = 0
      for (let bit = 0; bit < len; bit++) reversed = (reversed << 1) | ((code >> bit) & 1)
      const entry = (symbols[index++]! << 4) | len
      for (let j = reversed; j < 512; j += 1 << len) prefix[j] = entry
    }
  }
  return { counts, symbols, prefix }
}

/**
 * Decode dynamic Huffman tables
 */
function decodeDynamicTables(bits: BitReader): { litLen: HuffmanTable; dist: HuffmanTable } {
  const hlit = bits.readBits(5) + 257
  const hdist = bits.readBits(5) + 1
  const hclen = bits.readBits(4) + 4
  if (hlit > 286) throw new Error('Inflate: invalid literal/length code count')

  // Read the code lengths for the code length table
  const codeLenLengths = new Uint8Array(19)
  for (let i = 0; i < hclen; i++) {
    codeLenLengths[CODE_LENGTH_ORDER[i]!] = bits.readBits(3)
  }

  const codeLenTable = buildHuffmanTable(codeLenLengths, 19)

  // Decode the literal/length + distance code lengths
  const totalCodes = hlit + hdist
  const allLengths = new Uint8Array(totalCodes)
  let i = 0

  while (i < totalCodes) {
    const sym = bits.decodeSymbol(codeLenTable)
    if (sym < 16) {
      allLengths[i++] = sym
    } else if (sym === 16) {
      // Repeat the previous value 3-6 times
      const repeat = bits.readBits(2) + 3
      if (i === 0 || i + repeat > totalCodes) throw new Error('Inflate: invalid code length repeat')
      const prev = allLengths[i - 1]!
      for (let j = 0; j < repeat; j++) {
        allLengths[i++] = prev
      }
    } else if (sym === 17) {
      // Repeat 0 for 3-10 times
      const repeat = bits.readBits(3) + 3
      i += repeat
      if (i > totalCodes) throw new Error('Inflate: invalid code length repeat')
    } else if (sym === 18) {
      // Repeat 0 for 11-138 times
      const repeat = bits.readBits(7) + 11
      i += repeat
      if (i > totalCodes) throw new Error('Inflate: invalid code length repeat')
    }
  }

  if (!allLengths[256]) throw new Error('Inflate: missing end-of-block code')
  const litLenLengths = allLengths.subarray(0, hlit)
  const distLengths = allLengths.subarray(hlit, hlit + hdist)

  return {
    litLen: buildHuffmanTable(litLenLengths as Uint8Array, hlit),
    dist: buildHuffmanTable(distLengths as Uint8Array, hdist),
  }
}

const fixedLiteralTable = buildHuffmanTable(FIXED_LIT_LEN_LENGTHS, 288)
const fixedDistanceTable = buildHuffmanTable(FIXED_DIST_LENGTHS, 32)

/** Object wrapping the output buffer (for reference sharing) */
interface OutputBuffer {
  buf: Uint8Array
  sink?: InflateSink
}

interface InflateSink {
  write: (chunk: Uint8Array) => void
  start: number
  total: number
  checksum: number
  window: number
}

// Keep the complete LZ history across chunks, including overlapping copies.
// A stored block needs at most 65535 free bytes after compaction.
function reserve(out: OutputBuffer, pos: number, length: number): number {
  const needed = pos + length
  if (needed <= out.buf.length) return pos
  const sink = out.sink
  if (sink) {
    const bytes = out.buf.subarray(sink.start, pos)
    sink.checksum = adler32(bytes, sink.checksum)
    sink.total += bytes.length
    sink.write(bytes)
    out.buf.copyWithin(0, pos - sink.window, pos)
    sink.start = sink.window
    return sink.window
  }
  let newSize = out.buf.length
  while (newSize < needed) newSize *= 2
  const newBuf = new Uint8Array(newSize)
  newBuf.set(out.buf)
  out.buf = newBuf
  return pos
}

/**
 * Decode a compressed block
 */
function decodeBlock(
  bits: BitReader,
  litLenTable: HuffmanTable,
  distTable: HuffmanTable,
  out: OutputBuffer,
  outPos: number,
  windowSize: number,
): number {
  for (;;) {
    const sym = bits.decodeSymbol(litLenTable)

    if (sym < 256) {
      // Literal byte
      outPos = reserve(out, outPos, 1)
      out.buf[outPos++] = sym
    } else if (sym === 256) {
      // End of block
      return outPos
    } else {
      // Length + distance pair (LZ77)
      const lenIdx = sym - 257
      if (lenIdx >= LENGTH_BASE.length) throw new Error('Inflate: reserved length code')
      let length = LENGTH_BASE[lenIdx]!
      if (LENGTH_EXTRA_BITS[lenIdx]!) {
        length += bits.readBits(LENGTH_EXTRA_BITS[lenIdx]!)
      }

      const distSym = bits.decodeSymbol(distTable)
      if (distSym >= DIST_BASE.length) throw new Error('Inflate: reserved distance code')
      let distance = DIST_BASE[distSym]!
      if (DIST_EXTRA_BITS[distSym]!) {
        distance += bits.readBits(DIST_EXTRA_BITS[distSym]!)
      }
      if (distance > windowSize) throw new Error('Inflate: back-reference distance exceeds the declared window')

      // Copy the back-reference (accounting for overlap). A distance pointing
      // before the start of the output is an invalid deflate stream; reject it
      // rather than reading out of bounds and emitting zero bytes.
      if (outPos < distance) {
        throw new Error('Inflate: back-reference distance exceeds output')
      }
      outPos = reserve(out, outPos, length)
      let srcPos = outPos - distance
      if (distance === 1 && length >= 32) {
        out.buf.fill(out.buf[srcPos]!, outPos, outPos + length)
        outPos += length
      } else {
        for (let i = 0; i < length; i++) out.buf[outPos++] = out.buf[srcPos++]!
      }
    }
  }
}

/**
 * Decompress deflate-compressed data
 * @param data Compressed data (raw deflate, no zlib header)
 * @param outputSize Output size (if known)
 * @returns Decompressed data
 */
export function inflate(data: Uint8Array, outputSize?: number, dictionary?: Uint8Array, windowSize = 32768): Uint8Array {
  return inflateDetailed(data, outputSize, dictionary, windowSize).data
}

function inflateDetailed(data: Uint8Array, outputSize?: number, dictionary?: Uint8Array, windowSize = 32768, sink?: InflateSink): { data: Uint8Array, bytesConsumed: number } {
  const bits = new BitReader(data, 0)

  // Output buffer (grows dynamically for whole-buffer callers).
  // outputSize is only a pre-allocation hint: an untrusted caller (e.g. a WOFF
  // table's declared origLength) could claim gigabytes to force a huge up-front
  // allocation, so cap the initial buffer to a small multiple of the actual
  // compressed input. Genuine content still grows the buffer to whatever the
  // real decompressed stream needs.
  const dictionaryBytes = dictionary === undefined
    ? new Uint8Array(0)
    : dictionary.subarray(Math.max(0, dictionary.length - windowSize))
  const initialSizeWithoutDictionary = outputSize !== undefined
    ? Math.min(outputSize, data.length * 8 + 1024)
    : data.length * 4
  const initialSize = Math.max(1, dictionaryBytes.length + initialSizeWithoutDictionary)
  const out: OutputBuffer = sink ? { buf: new Uint8Array(windowSize + 131072), sink } : { buf: new Uint8Array(initialSize) }
  out.buf.set(dictionaryBytes)
  const outputStart = dictionaryBytes.length
  let outPos = outputStart

  let bfinal: number
  do {
    bfinal = bits.readBits(1)
    const btype = bits.readBits(2)

    if (btype === 0) {
        // Stored (uncompressed) block
        const len = bits.readUint16LE()
        const nlen = bits.readUint16LE()
        if ((len ^ 0xFFFF) !== nlen) {
          throw new Error('Inflate: invalid stored block length')
        }
        outPos = reserve(out, outPos, len)
        bits.copyBytes(out.buf, outPos, len)
        outPos += len
    } else if (btype === 1) {
        // Fixed Huffman
        outPos = decodeBlock(bits, fixedLiteralTable, fixedDistanceTable, out, outPos, windowSize)
    } else if (btype === 2) {
        // Dynamic Huffman
        const { litLen, dist } = decodeDynamicTables(bits)
        outPos = decodeBlock(bits, litLen, dist, out, outPos, windowSize)
    } else {
      throw new Error('Inflate: invalid block type')
    }
  } while (!bfinal)

  bits.alignToByte()
  return { data: out.buf.subarray(sink ? sink.start : outputStart, outPos), bytesConsumed: bits.bytePosition }
}

/**
 * Decompress zlib-format (RFC 1950) data
 * Validates the RFC 1950 header and Adler-32 checksum.
 */
export function zlibInflate(data: Uint8Array, dictionary?: Uint8Array): Uint8Array {
  return decodeZlibMember(data, dictionary)
}

/** Only unpredicted image samples have an independently known inflated length. */
export function inflateImageSamples(data: Uint8Array, sampleBytes: number): Uint8Array {
  return decodeZlibMember(data, undefined, sampleBytes)
}

// Consumers must process each borrowed chunk synchronously and publish the
// result only after the final block and the checksum have both been checked.
export function inflateImageChunks(data: Uint8Array, sampleBytes: number | undefined, write: (chunk: Uint8Array) => void): void {
  const sink: InflateSink = { write, start: 0, total: 0, checksum: 1, window: 0 }
  write(decodeZlibMember(data, undefined, sampleBytes, sink))
}

function decodeZlibMember(data: Uint8Array, dictionary?: Uint8Array, sampleBytes?: number, sink?: InflateSink): Uint8Array {
  if (data.length < (sampleBytes === undefined ? 6 : 2)) {
    throw new Error('Inflate: data too short for zlib format')
  }
  const cmf = data[0]!
  const flg = data[1]!

  // CMF checks
  const cm = cmf & 0x0F
  if (cm !== 8) {
    throw new Error(`Inflate: unsupported compression method ${cm}`)
  }
  if ((cmf >>> 4) > 7) throw new Error('Inflate: invalid zlib window size')

  // FLG check
  if ((cmf * 256 + flg) % 31 !== 0) {
    throw new Error('Inflate: invalid zlib header checksum')
  }

  const hasDictionary = (flg & 0x20) !== 0
  let compressedOffset = 2
  if (hasDictionary) {
    if (data.length < 10) throw new Error('Inflate: data too short for a preset dictionary stream')
    if (dictionary === undefined) throw new Error('Inflate: preset dictionary data is required')
    const expectedDictionaryId = ((data[2]! << 24) | (data[3]! << 16) | (data[4]! << 8) | data[5]!) >>> 0
    if (adler32(dictionary) !== expectedDictionaryId) throw new Error('Inflate: preset dictionary Adler-32 mismatch')
    compressedOffset = 6
  }

  // RFC 1950 section 2.2: bytes following ADLER32 are outside this member.
  const windowSize = 1 << ((cmf >>> 4) + 8)
  if (sink) sink.window = windowSize
  const { data: output, bytesConsumed } = inflateDetailed(
    data.subarray(compressedOffset), undefined, hasDictionary ? dictionary : undefined, windowSize, sink,
  )
  const trailer = compressedOffset + bytesConsumed
  const available = Math.min(4, data.length - trailer)
  if (available < 4 && output.length + (sink?.total ?? 0) !== sampleBytes) throw new Error('Inflate: incomplete Adler-32 checksum')
  const actual = adler32(output, sink?.checksum)
  for (let i = 0; i < available; i++) {
    if (data[trailer + i] !== ((actual >>> (24 - 8 * i)) & 255)) throw new Error('Inflate: invalid Adler-32 checksum')
  }
  return output
}

/** Decompresses one or more RFC 1952 gzip members with full header/trailer validation. */
export function gzipInflate(data: Uint8Array): Uint8Array {
  const members: Uint8Array[] = []
  let position = 0
  let totalLength = 0
  while (position < data.length) {
    const memberStart = position
    if (position + 10 > data.length || data[position] !== 0x1f || data[position + 1] !== 0x8b) {
      throw new Error('Inflate: invalid gzip member header')
    }
    if (data[position + 2] !== 8) throw new Error(`Inflate: unsupported gzip compression method ${data[position + 2]}`)
    const flags = data[position + 3]!
    if ((flags & 0xe0) !== 0) throw new Error('Inflate: gzip reserved flags are set')
    position += 10
    if ((flags & 0x04) !== 0) {
      if (position + 2 > data.length) throw new Error('Inflate: truncated gzip extra-field length')
      const extraLength = data[position]! | data[position + 1]! << 8
      position += 2
      if (position + extraLength > data.length) throw new Error('Inflate: truncated gzip extra field')
      position += extraLength
    }
    if ((flags & 0x08) !== 0) position = skipGzipZeroTerminated(data, position, 'file name')
    if ((flags & 0x10) !== 0) position = skipGzipZeroTerminated(data, position, 'comment')
    if ((flags & 0x02) !== 0) {
      if (position + 2 > data.length) throw new Error('Inflate: truncated gzip header CRC')
      const expectedHeaderCrc = data[position]! | data[position + 1]! << 8
      const actualHeaderCrc = crc32(data.subarray(memberStart, position)) & 0xffff
      if (actualHeaderCrc !== expectedHeaderCrc) throw new Error('Inflate: invalid gzip header CRC')
      position += 2
    }
    const decoded = inflateDetailed(data.subarray(position))
    position += decoded.bytesConsumed
    if (position + 8 > data.length) throw new Error('Inflate: truncated gzip trailer')
    const expectedCrc = readUint32Le(data, position)
    const expectedSize = readUint32Le(data, position + 4)
    if (crc32(decoded.data) !== expectedCrc) throw new Error('Inflate: invalid gzip data CRC')
    if ((decoded.data.length >>> 0) !== expectedSize) throw new Error('Inflate: invalid gzip uncompressed size')
    position += 8
    members.push(decoded.data)
    totalLength += decoded.data.length
  }
  const output = new Uint8Array(totalLength)
  let outputPosition = 0
  for (const member of members) {
    output.set(member, outputPosition)
    outputPosition += member.length
  }
  return output
}

function skipGzipZeroTerminated(data: Uint8Array, position: number, label: string): number {
  while (position < data.length && data[position] !== 0) position++
  if (position >= data.length) throw new Error(`Inflate: unterminated gzip ${label}`)
  return position + 1
}

function readUint32Le(data: Uint8Array, position: number): number {
  return (data[position]! | data[position + 1]! << 8 | data[position + 2]! << 16 | data[position + 3]! << 24) >>> 0
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i]!
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) !== 0 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}
