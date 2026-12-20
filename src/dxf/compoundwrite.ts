import { compareNames, compoundName, signature, end, free, fatMark, difatMark, type DxfCompoundFile, type DxfCompoundStorage, type DxfCompoundStream } from './compound.js'
import { whole } from './fields.js'

interface Node {
  entry: DxfCompoundStream | DxfCompoundStorage
  left: number
  right: number
  child: number
  first: number
  size: number
}

function node(entry: Node['entry']): Node {
  compoundName(entry.name)
  return { entry, left: free, right: free, child: free, first: entry.kind === 'storage' ? 0 : end, size: entry.kind === 'stream' ? entry.bytes.length : 0 }
}

function tree(rows: Node[], start: number, stop: number): number {
  if (start === stop) return free
  const mid = start + Math.floor((stop - start) / 2), row = rows[mid]!
  row.left = tree(rows, start, mid)
  row.right = tree(rows, mid + 1, stop)
  return mid
}

function flatten(root: DxfCompoundStorage) {
  if (root.name !== 'Root Entry' || root.kind !== 'storage') throw new RangeError('Invalid DXF compound root')
  const nodes = [node(root)]
  const seen = new Set<DxfCompoundStorage>()
  for (let i = 0; i < nodes.length; i++) {
    const row = nodes[i]!, entry = row.entry
    if (entry.kind === 'stream') continue
    if (seen.has(entry)) throw new RangeError('Repeated DXF compound storage')
    seen.add(entry)
    const start = nodes.length
    const list = entry.entries.slice().sort((a, b) => compareNames(a.name, b.name))
    for (let j = 0; j < list.length; j++) {
      const e = list[j]!
      if (j && !compareNames(e.name, list[j - 1]!.name)) throw new RangeError('Duplicate DXF compound entry name')
      nodes.push(node(e))
    }
    row.child = tree(nodes, start, nodes.length)
  }
  return nodes
}

function time(value: bigint | undefined) {
  if (value === undefined) return 0n
  if (BigInt.asUintN(64, value) !== value) throw new RangeError('Invalid DXF compound timestamp')
  return value
}
function writeEntry(bytes: Uint8Array, d: DataView, at: number, row: Node, isRoot: boolean) {
  const v = row.entry
  for (let j = 0; j < v.name.length; j++)d.setUint16(at + j * 2, v.name.charCodeAt(j), true)
  d.setUint16(at + 64, (v.name.length + 1) * 2, true)
  bytes[at + 66] = isRoot ? 5 : v.kind === 'storage' ? 1 : 2
  bytes[at + 67] = 1
  d.setUint32(at + 68, row.left, true)
  d.setUint32(at + 72, row.right, true)
  d.setUint32(at + 76, row.child, true)
  if (v.kind === 'storage') {
    if (v.classId !== undefined) {
      if (v.classId.length !== 16) throw new RangeError('DXF compound class ID must contain 16 bytes')
      bytes.set(v.classId, at + 80)
    }
    d.setUint32(at + 96, whole(v.state ?? 0, 0, free), true)
    d.setBigUint64(at + 100, time(v.created), true)
    d.setBigUint64(at + 108, time(v.modified), true)
  }
  d.setUint32(at + 116, row.first, true)
  d.setBigUint64(at + 120, BigInt(row.size), true)
}

/** Rebuild sector allocation and directory trees from logical storage entries. */
export function writeDxfCompound(file: DxfCompoundFile): Uint8Array {
  if (file.version !== 3 && file.version !== 4) throw new RangeError('Invalid DXF compound version')
  const rows = flatten(file.root)
  const unit = file.version === 3 ? 512 : 4096, slots = unit / 4
  const dirs = Math.ceil(rows.length * 128 / unit)
  let normal = dirs, mini = 0
  for (const row of rows) {
    if (row.entry.kind === 'storage' || row.size === 0) continue
    if (row.size < 4096) {
      row.first = mini
      mini += Math.ceil(row.size / 64)
    } else {
      row.first = normal
      normal += Math.ceil(row.size / unit)
    }
  }
  const miniStart = normal, miniUnits = Math.ceil(mini * 64 / unit)
  rows[0]!.first = mini ? miniStart : end
  rows[0]!.size = mini * 64
  const miniFatStart = miniStart + miniUnits, miniFatUnits = Math.ceil(mini / slots)
  const fatStart = miniFatStart + miniFatUnits
  let fatUnits = 0, difatUnits = 0
  for (; ;) {
    const n = Math.ceil((fatStart + fatUnits + difatUnits) / slots)
    if (n === fatUnits) break
    fatUnits = n
    difatUnits = Math.max(0, Math.ceil((fatUnits - 109) / (slots - 1)))
  }
  const difatStart = fatStart + fatUnits
  const length = (difatStart + difatUnits + 1) * unit
  if (!Number.isSafeInteger(length) || difatStart + difatUnits > 0xfffffffa || mini > 0xfffffffa ||
    (file.version === 3 && length > 0x80000000)) throw new RangeError('DXF compound file too large')
  const bytes = new Uint8Array(length), d = new DataView(bytes.buffer)
  const u = (at: number, value: number) => d.setUint32(at, value, true)
  bytes.set(signature)
  d.setUint16(24, whole(file.minorVersion ?? 62, 0, 65535), true)
  d.setUint16(26, file.version, true)
  d.setUint16(28, 0xfffe, true)
  d.setUint16(30, file.version === 3 ? 9 : 12, true)
  d.setUint16(32, 6, true)
  u(40, file.version === 4 ? dirs : 0)
  u(44, fatUnits)
  u(48, 0)
  u(52, whole(file.transaction ?? 0, 0, free))
  u(56, 4096)
  u(60, mini ? miniFatStart : end)
  u(64, miniFatUnits)
  u(68, difatUnits ? difatStart : end)
  u(72, difatUnits)
  for (let j = 0; j < 109; j++)u(76 + 4 * j, j < fatUnits ? fatStart + j : free)
  const fatBase = (fatStart + 1) * unit, miniBase = (miniFatStart + 1) * unit
  bytes.fill(255, miniBase)
  function chain(base: number, first: number, n: number) {
    for (let i = 0; i < n; i++)u(base + 4 * (first + i), i + 1 === n ? end : first + i + 1)
  }
  chain(fatBase, 0, dirs)
  chain(fatBase, miniStart, miniUnits)
  chain(fatBase, miniFatStart, miniFatUnits)
  for (let i = 0; i < fatUnits; i++)u(fatBase + 4 * (fatStart + i), fatMark)
  let id = 109
  for (let i = 0; i < difatUnits; i++) {
    const at = (difatStart + i + 1) * unit
    u(fatBase + 4 * (difatStart + i), difatMark)
    for (let j = 0; j < slots - 1 && id < fatUnits; j++)u(at + 4 * j, fatStart + id++)
    u(at + unit - 4, i + 1 === difatUnits ? end : difatStart + i + 1)
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    writeEntry(bytes, d, unit + 128 * i, row, i === 0)
    if (row.entry.kind === 'storage' || !row.size) continue
    const small = row.size < 4096
    chain(small ? miniBase : fatBase, row.first, Math.ceil(row.size / (small ? 64 : unit)))
    bytes.set(row.entry.bytes, small ? (miniStart + 1) * unit + 64 * row.first : (row.first + 1) * unit)
  }
  for (let i = rows.length; i < dirs * unit / 128; i++)bytes.fill(255, unit + 128 * i + 68, unit + 128 * i + 80)
  return bytes
}
