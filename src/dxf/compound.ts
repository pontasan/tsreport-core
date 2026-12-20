import { whole } from './fields.js'

export interface DxfCompoundStream {
  kind: 'stream'
  name: string
  bytes: Uint8Array
}
export interface DxfCompoundStorage {
  kind: 'storage'
  name: string
  classId?: Uint8Array
  state?: number
  created?: bigint
  modified?: bigint
  entries: readonly (DxfCompoundStream | DxfCompoundStorage)[]
}
export interface DxfCompoundFile {
  version: 3 | 4
  minorVersion?: number
  transaction?: number
  root: DxfCompoundStorage
}

export const signature = Uint8Array.of(208, 207, 17, 224, 161, 177, 26, 225)
export const free = 0xffffffff, end = 0xfffffffe, fatMark = 0xfffffffd, difatMark = 0xfffffffc
export function compoundName(name: string) {
  if (!name || name.length > 31 || /[\x00\\/:!]/.test(name)) throw new RangeError('Invalid DXF compound entry name')
  return name
}

function upper(c: string) {
  const s = c.toUpperCase()
  return s.length === 1 ? s.charCodeAt(0) : c.charCodeAt(0)
}
export function compareNames(a: string, b: string) {
  if (a.length !== b.length) return a.length - b.length
  for (let i = 0; i < a.length; i++) {
    const diff = upper(a[i]!) - upper(b[i]!)
    if (diff) return diff
  }
  return 0
}

export function dxfCompoundEntry(file: DxfCompoundFile, path: readonly string[]): DxfCompoundStorage | DxfCompoundStream | undefined {
  let entry: DxfCompoundStorage | DxfCompoundStream = file.root
  for (const name of path) {
    if (entry.kind !== 'storage') return
    const child: DxfCompoundStorage | DxfCompoundStream | undefined = entry.entries.find(e => !compareNames(e.name, name))
    if (!child) return
    entry = child
  }
  return entry
}

function view(b: Uint8Array) { return new DataView(b.buffer, b.byteOffset, b.byteLength) }

function readChain(first: number, table: DataView, used: Uint8Array, count?: number) {
  const ids: number[] = []
  for (let id = first; id !== end; id = table.getUint32(id * 4, true)) {
    if (id >= used.length || id * 4 + 4 > table.byteLength) throw new SyntaxError('Invalid DXF compound sector')
    if (used[id]) throw new SyntaxError('Reused DXF compound sector')
    used[id] = 1
    ids.push(id)
  }
  if (count !== undefined && ids.length !== count) throw new SyntaxError('DXF compound chain length mismatch')
  return ids
}

function gather(data: Uint8Array, unit: number, ids: readonly number[], size = unit * ids.length) {
  const result = new Uint8Array(size)
  let at = 0
  for (const id of ids) {
    const n = Math.min(unit, size - at)
    result.set(data.subarray(id * unit, id * unit + n), at)
    at += n
  }
  return result
}

interface RawEntry {
  name: string
  kind: number
  red: boolean
  left: number
  right: number
  child: number
  first: number
  size: number
  at: number
}

function directoryEntry(directory: DataView, i: number, version: 3 | 4): RawEntry {
  const at = i * 128
  const kind = directory.getUint8(at + 66)
  if (i === 0 ? kind !== 5 : kind !== 1 && kind !== 2) throw new SyntaxError('Invalid DXF compound directory type')
  const n = directory.getUint16(at + 64, true)
  if (n < 4 || n > 64 || n % 2 || directory.getUint16(at + n - 2, true) !== 0) throw new SyntaxError('Invalid DXF compound name length')
  let name = ''
  for (let j = 0; j < n - 2; j += 2)name += String.fromCharCode(directory.getUint16(at + j, true))
  compoundName(name)
  const size = version === 3 ? directory.getUint32(at + 120, true) : Number(directory.getBigUint64(at + 120, true))
  if (!Number.isSafeInteger(size)) throw new SyntaxError('Invalid DXF compound stream size')
  const color = whole(directory.getUint8(at + 67), 0, 1)
  return {
    at, name, kind, red: color === 0, size, first: directory.getUint32(at + 116, true),
    left: directory.getUint32(at + 68, true), right: directory.getUint32(at + 72, true), child: directory.getUint32(at + 76, true)
  }
}

type Storage = DxfCompoundStorage & { entries: (DxfCompoundStream | DxfCompoundStorage)[] }
function storage(raw: RawEntry, d: DataView): Storage {
  return {
    kind: 'storage', name: raw.name, entries: [], classId: new Uint8Array(d.buffer, d.byteOffset + raw.at + 80, 16).slice(),
    state: d.getUint32(raw.at + 96, true), created: d.getBigUint64(raw.at + 100, true), modified: d.getBigUint64(raw.at + 108, true)
  }
}

/** Parse only the compound container. Stream contents remain inert bytes. */
export function readDxfCompound(bytes: Uint8Array): DxfCompoundFile {
  if (bytes.length < 512 || !signature.every((v, i) => bytes[i] === v)) throw new SyntaxError('Missing DXF compound signature')
  const h = view(bytes)
  const version = h.getUint16(26, true)
  if ((version !== 3 && version !== 4) || h.getUint16(28, true) !== 0xfffe || h.getUint16(30, true) !== (version === 3 ? 9 : 12) ||
    h.getUint16(32, true) !== 6 || h.getUint32(56, true) !== 4096) throw new SyntaxError('Invalid DXF compound header')
  const unit = version === 3 ? 512 : 4096
  if (bytes.length % unit || bytes.length < 3 * unit || (version === 3 && bytes.length > 0x80000000)) throw new SyntaxError('Invalid DXF compound file length')
  const body = bytes.subarray(unit), count = body.length / unit
  const directoryCount = h.getUint32(40, true), fatCount = h.getUint32(44, true), difatCount = h.getUint32(72, true)
  if (!fatCount || fatCount + difatCount >= count || fatCount * (unit / 4) < count ||
    (version === 3 && directoryCount !== 0)) throw new SyntaxError('Invalid DXF compound sector counts')
  const used = new Uint8Array(count)
  const fatIds: number[] = [], difatIds: number[] = []
  function claim(id: number, ids: number[]) {
    if (id >= count || used[id]) throw new SyntaxError('Invalid DXF compound allocation table sector')
    ids.push(id)
    used[id] = 1
  }
  function loadFatIds(at: number, n: number) {
    for (let j = 0; j < n; j++) {
      const id = h.getUint32(at + j * 4, true)
      if (fatIds.length < fatCount) claim(id, fatIds)
      else if (id !== free) throw new SyntaxError('Extra DXF compound FAT entry')
    }
  }
  loadFatIds(76, 109)
  let next = h.getUint32(68, true)
  for (let j = 0; j < difatCount; j++) {
    claim(next, difatIds)
    const at = (next + 1) * unit
    loadFatIds(at, unit / 4 - 1)
    next = h.getUint32(at + unit - 4, true)
  }
  if (next !== end || fatIds.length !== fatCount) throw new SyntaxError('Invalid DXF compound DIFAT chain')
  const fat = view(gather(body, unit, fatIds))
  for (const id of fatIds) if (fat.getUint32(id * 4, true) !== fatMark) throw new SyntaxError('Invalid DXF compound FAT marker')
  for (const id of difatIds) if (fat.getUint32(id * 4, true) !== difatMark) throw new SyntaxError('Invalid DXF compound DIFAT marker')
  const dirs = readChain(h.getUint32(48, true), fat, used, version === 4 ? directoryCount : undefined)
  if (!dirs.length) throw new SyntaxError('Missing DXF compound directory')
  const directory = view(gather(body, unit, dirs))
  const root = directoryEntry(directory, 0, version)
  if (root.name !== 'Root Entry' || root.left !== free || root.right !== free || root.size % 64) throw new SyntaxError('Invalid DXF compound root')
  const miniFat = view(gather(body, unit, readChain(h.getUint32(60, true), fat, used, h.getUint32(64, true))))
  const mini = gather(body, unit, readChain(root.first, fat, used, Math.ceil(root.size / unit)), root.size)
  const miniUsed = new Uint8Array(mini.length / 64)
  const top = storage(root, directory)
  const folders = [top]
  const entries = directory.byteLength / 128
  const visited = new Uint8Array(entries)
  visited[0] = 1
  const stack: { id: number; parent: Storage; lower?: string; upper?: string; red: boolean }[] = []
  if (root.child !== free) stack.push({ id: root.child, parent: top, red: true })
  while (stack.length) {
    const task = stack.pop()!
    if (task.id >= entries || visited[task.id]) throw new SyntaxError('Invalid DXF compound directory link')
    visited[task.id] = 1
    const item = directoryEntry(directory, task.id, version)
    if ((task.lower !== undefined && compareNames(item.name, task.lower) <= 0) || (task.upper !== undefined && compareNames(item.name, task.upper) >= 0) ||
      (task.red && item.red)) throw new SyntaxError('Invalid DXF compound sibling tree')
    if (item.right !== free) stack.push({ id: item.right, parent: task.parent, lower: item.name, upper: task.upper, red: item.red })
    if (item.left !== free) stack.push({ id: item.left, parent: task.parent, lower: task.lower, upper: item.name, red: item.red })
    if (item.kind === 1) {
      const folder = storage(item, directory)
      folders.push(folder)
      task.parent.entries.push(folder)
      if (item.child !== free) stack.push({ id: item.child, parent: folder, red: true })
    } else {
      if (item.child !== free) throw new SyntaxError('DXF compound stream has a child')
      const small = item.size < 4096
      const size = small ? 64 : unit
      const ids = readChain(item.first, small ? miniFat : fat, small ? miniUsed : used, Math.ceil(item.size / size))
      task.parent.entries.push({ kind: 'stream', name: item.name, bytes: gather(small ? mini : body, size, ids, item.size) })
    }
  }
  for (let i = 1; i < entries; i++)if (!visited[i] && directory.getUint8(i * 128 + 66)) throw new SyntaxError('Orphan DXF compound entry')
  for (const folder of folders) folder.entries.sort((a, b) => compareNames(a.name, b.name))
  return { version, minorVersion: h.getUint16(24, true), transaction: h.getUint32(52, true), root: top }
}
