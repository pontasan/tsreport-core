import { decodeBytes } from './strings.js'

/** The pre-group comma format has record headers, free text lines and a DOS
 * logical end marker. Padding after that marker is not drawing content. */
export interface DxfEarlyRecord {
  name: string
  layer: number
  lines: string[]
}
export interface DxfEarlyDocument {
  records: DxfEarlyRecord[]
  padding: Uint8Array
  lineEnding: '\r\n' | '\n' | '\r'
}

const header = /^([A-Z][A-Z0-9_]*),(\d+)$/
const free: Record<string, number> = { TEXT: 2, BLOCK: 2, INSERT: 2, LOAD: 1 }
export function readEarlyDxf(bytes: Uint8Array): DxfEarlyDocument {
  const end = bytes.indexOf(26)
  if (end < 0) throw new SyntaxError('Missing early DXF end marker')
  const text = decodeBytes(bytes.subarray(0, end), 'windows-1252')
  const lineEnding = text.includes('\r\n') ? '\r\n' : text.includes('\r') ? '\r' : '\n'
  const lines = text.split(lineEnding)
  if (lines.pop() !== '') throw new SyntaxError('Missing early DXF line break')
  const records: DxfEarlyRecord[] = []
  let current: DxfEarlyRecord | undefined
  for (const line of lines) {
    const m = header.exec(line)
    if (m && (!current || current.lines.length >= (free[current.name] ?? 0))) {
      current = { name: m[1]!, layer: Number(m[2]), lines: [] }
      records.push(current)
    } else {
      if (!current) throw new SyntaxError('Missing early DXF record')
      current.lines.push(line)
    }
  }
  if (!current) throw new SyntaxError('Empty early DXF')
  return { records, padding: new Uint8Array(bytes.subarray(end + 1)), lineEnding }
}

export function writeEarlyDxf(doc: DxfEarlyDocument): Uint8Array {
  const lines: string[] = []
  for (const r of doc.records) {
    const key = r.name + ',' + r.layer
    if (!header.test(key) || !Number.isSafeInteger(r.layer) || r.lines.length < (free[r.name] ?? 0)) throw new RangeError('Invalid early DXF record')
    lines.push(key)
    for (const [i, line] of r.lines.entries()) {
      if (/[\r\n\x1a]/.test(line) || (i >= (free[r.name] ?? 0) && header.test(line))) throw new RangeError('Invalid early DXF line')
      lines.push(line)
    }
  }
  if (!lines.length) throw new RangeError('Empty early DXF')
  const text = lines.join(doc.lineEnding) + doc.lineEnding
  const map = new Map<string, number>()
  const repertoire = decodeBytes(Uint8Array.from({ length: 256 }, (_, i) => i), 'windows-1252')
  for (let i = 0; i < 256; i++)map.set(repertoire[i]!, i)
  const bytes = new Uint8Array(text.length + 1 + doc.padding.length)
  for (let i = 0; i < text.length; i++) {
    const b = map.get(text[i]!)
    if (b === undefined) throw new RangeError('Character cannot be represented in early DXF')
    bytes[i] = b
  }
  bytes[text.length] = 26
  bytes.set(doc.padding, text.length + 1)
  return bytes
}
