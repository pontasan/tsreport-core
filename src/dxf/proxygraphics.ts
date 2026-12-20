import { dxfBinaryGroups } from './sections.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import { tag, whole } from './fields.js'

export interface DxfProxyGraphics {
  sizeCode: 92 | 160
  commands: readonly { type: number; data: Uint8Array }[]
}

function span(r: DxfRecord, native = false) {
  const begin = r.groups.findIndex(g => g.code === 100 && (native
    ? g.value === 'AcDbProxyEntity' || g.value === 'AcDbZombieEntity' : g.value === 'AcDbEntity'))
  if (begin < 0) return
  let j = begin + 1
  for (; j < r.groups.length; j++) {
    const code = r.groups[j]!.code
    if (code === 100 || code === 1001) break
    if (code === 92 || code === 160) {
      const start = j++
      while (j < r.groups.length && (r.groups[j]!.code === 310 || r.groups[j]!.code === 999)) j++
      return { start, end: j, code }
    }
  }
  return { start: j, end: j, code: undefined }
}

export function dxfProxyGraphics(r: DxfRecord): DxfProxyGraphics | undefined {
  const native = r.type === 'ACAD_PROXY_ENTITY'
  const where = span(r, native)
  if (!where?.code) return
  const size = Number(r.groups[where.start]!.value)
  const chunks: Uint8Array[] = []
  let total = 0
  for (let i = where.start + 1; i < where.end; i++) {
    const g = r.groups[i]!
    if (g.code === 999) continue
    if (!(g.value instanceof Uint8Array)) throw new SyntaxError('Invalid DXF graphics data')
    chunks.push(g.value)
    total += g.value.length
  }
  if (native && size === 0 && total === 0) return
  if (total !== size || size < 8) throw new SyntaxError('DXF graphics length mismatch')
  const bytes = new Uint8Array(total)
  let at = 0
  for (const b of chunks) { bytes.set(b, at); at += b.length }
  const view = new DataView(bytes.buffer)
  if (view.getUint32(0, true) !== size) throw new SyntaxError('Invalid DXF graphics header')
  const commands = []
  for (let offset = 8; offset < size;) {
    if (size - offset < 8) throw new SyntaxError('Truncated DXF graphics command')
    const n = view.getUint32(offset, true)
    if (n < 8 || offset + n > size) throw new SyntaxError('Invalid DXF graphics command size')
    commands.push({ type: view.getUint32(offset + 4, true), data: bytes.subarray(offset + 8, offset + n) })
    offset += n
  }
  if (view.getUint32(4, true) !== commands.length) throw new SyntaxError('DXF graphics command count mismatch')
  return { sizeCode: where.code as 92 | 160, commands }
}

export function dxfProxyGraphicBytes(commands: DxfProxyGraphics['commands']): Uint8Array {
  let size = 8
  for (const c of commands) size += 8 + c.data.length
  whole(size, 8, 0xffffffff)
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer)
  view.setUint32(0, size, true)
  view.setUint32(4, commands.length, true)
  let offset = 8
  for (const c of commands) {
    view.setUint32(offset, c.data.length + 8, true)
    view.setUint32(offset + 4, whole(c.type, 0, 0xffffffff), true)
    bytes.set(c.data, offset + 8)
    offset += 8 + c.data.length
  }
  return bytes
}

export function dxfProxyGraphicsFields(graphics: DxfProxyGraphics): DxfGroup[] {
  const bytes = dxfProxyGraphicBytes(graphics.commands)
  const size = bytes.length
  return [tag(graphics.sizeCode, graphics.sizeCode === 160 ? BigInt(size) : size), ...dxfBinaryGroups(bytes)]
}

export function replaceGraphics(r: DxfRecord, graphics: DxfProxyGraphics | null) {
  const where = span(r)
  if (!where) throw new RangeError('Missing DXF entity subclass')
  const keep = r.groups.slice(where.start, where.end).filter(g => g.code === 999)
  return r.groups.slice(0, where.start).concat(graphics ? dxfProxyGraphicsFields(graphics) : [], keep, r.groups.slice(where.end))
}

export function setDxfProxyGraphics(doc: DxfDocument, r: DxfRecord, graphics: DxfProxyGraphics | null): void {
  if (r.type === 'ACAD_PROXY_ENTITY') {
    const where = span(r, true)
    if (!where?.code) throw new RangeError('Missing DXF proxy graphics size')
    if (graphics && graphics.sizeCode !== where.code) throw new RangeError('DXF proxy graphics size code mismatch')
    const fields = graphics ? dxfProxyGraphicsFields(graphics) : [tag(where.code, where.code === 160 ? 0n : 0)]
    const comments = r.groups.slice(where.start, where.end).filter(g => g.code === 999)
    replaceDxfRecord(doc, r, r.groups.slice(0, where.start).concat(fields, comments, r.groups.slice(where.end)))
    return
  }
  if (graphics && graphics.sizeCode !== (dxfVersion(doc) >= 'AC1024' ? 160 : 92)) throw new RangeError('DXF graphics size code does not match version')
  replaceDxfRecord(doc, r, replaceGraphics(r, graphics))
}
