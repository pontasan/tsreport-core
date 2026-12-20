import { whole } from './fields.js'
import type { DxfPoint } from './entities.js'

export interface DxfGraphicTraits {
  colors?: readonly number[]
  layers?: readonly number[]
  lineTypes?: readonly number[]
  markers?: readonly number[]
  normals?: readonly DxfPoint[]
  visibility?: readonly number[]
  orientation?: number
}

export interface DxfGraphicSurface {
  vertices: readonly DxfPoint[]
  edgeTraits: DxfGraphicTraits
  faceTraits: DxfGraphicTraits
  vertexTraits: DxfGraphicTraits
}

/** Eight-bit strings retain their original code page bytes. Wide strings use UTF-16LE. */
export interface DxfGraphicString {
  value: string | Uint8Array
  padding?: Uint8Array
}

export interface DxfGraphicText {
  position: DxfPoint
  normal: DxfPoint
  direction: DxfPoint
  text: DxfGraphicString
  height: number
  widthFactor: number
  oblique: number
}

export interface DxfGraphicTextStyle {
  length: number
  interpretCodes: boolean
  tracking: number
  backwards: boolean
  upsideDown: boolean
  vertical: boolean
  underline: boolean
  overline: boolean
  font: DxfGraphicString
  bigFont: DxfGraphicString
}

export type DxfGraphicCommand =
  | { type: 1; minimum: DxfPoint; maximum: DxfPoint }
  | { type: 2; center: DxfPoint; radius: number; normal: DxfPoint }
  | { type: 3; first: DxfPoint; second: DxfPoint; third: DxfPoint }
  | { type: 4; center: DxfPoint; radius: number; normal: DxfPoint; startDirection: DxfPoint; sweep: number; arcType: number }
  | { type: 5; first: DxfPoint; second: DxfPoint; third: DxfPoint; arcType: number }
  | { type: 6 | 7; points: readonly DxfPoint[] }
  | ({ type: 8; rows: number; columns: number } & DxfGraphicSurface)
  | ({ type: 9; faces: readonly { negative: boolean; indices: readonly number[] }[] } & DxfGraphicSurface)
  | ({ type: 10 | 36 } & DxfGraphicText)
  | ({ type: 11 } & DxfGraphicText & DxfGraphicTextStyle)
  | ({ type: 38; bold: boolean; italic: boolean; charset: number; pitchFamily: number; typeface: DxfGraphicString } & DxfGraphicText & DxfGraphicTextStyle)
  | { type: 12 | 13; first: DxfPoint; second: DxfPoint }
  | { type: 14 | 16 | 18 | 19 | 22 | 23 | 51; value: number }
  | { type: 20; fill: boolean }
  | { type: 24 | 25; value: number }
  | { type: 26; mode: number; index: number }
  | { type: 27; extrusion: DxfPoint; origin: DxfPoint; boundary: readonly (readonly [number, number])[]; matrix: readonly number[]; inverse: readonly number[]; frontEnabled: boolean; backEnabled: boolean; front: number; back: number; drawBoundary: boolean }
  | { type: 28 | 31 | 37 }
  | { type: 29; matrix: readonly number[] }
  | { type: 30; matrix: readonly number[]; extension: Uint8Array }
  | { type: 32; points: readonly DxfPoint[]; normal: DxfPoint }
  | { type: 33; packed: Uint8Array; trailer: Uint8Array }
  | { type: 34; material: bigint }
  | { type: 35; first: number; second: number; projection: number; uTiling: number; vTiling: number; autoTransform: number; last: number }

class Input {
  readonly view: DataView
  offset = 0
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  }
  take(length: number) {
    const pos = this.offset
    if (length < 0 || length > this.bytes.length - pos) throw new SyntaxError('Truncated DXF graphics field')
    this.offset += length
    return pos
  }
  u() { return this.view.getUint32(this.take(4), true) }
  i() { return this.view.getInt32(this.take(4), true) }
  flag() { return !!whole(this.u(), 0, 1) }
  real() {
    const v = this.view.getFloat64(this.take(8), true)
    if (!Number.isFinite(v)) throw new SyntaxError('Invalid DXF graphics coordinate')
    return v
  }
  point(): DxfPoint { return [this.real(), this.real(), this.real()] }
  points(n: number) {
    if (n > (this.bytes.length - this.offset) / 24) throw new SyntaxError('Invalid DXF graphics point count')
    const result: DxfPoint[] = []
    for (let i = 0; i < n; i++)result.push(this.point())
    return result
  }
  ints(n: number) {
    if (n > (this.bytes.length - this.offset) / 4) throw new SyntaxError('Invalid DXF graphics trait count')
    const result: number[] = []
    for (let i = 0; i < n; i++)result.push(this.u())
    return result
  }
  matrix() {
    const m = []
    for (let i = 0; i < 16; i++)m.push(this.real())
    return m
  }
  block(n: number) {
    const start = this.take(n)
    return this.bytes.subarray(start, start + n)
  }
  string(wide: boolean): DxfGraphicString {
    const start = this.offset
    let value: string | Uint8Array
    if (wide) {
      let text = ''
      for (; ;) {
        const code = this.view.getUint16(this.take(2), true)
        if (!code) break
        text += String.fromCharCode(code)
      }
      value = text
    } else {
      const end = this.bytes.indexOf(0, start)
      if (end < 0) throw new SyntaxError('Unterminated DXF graphics string')
      value = this.bytes.subarray(start, end)
      this.offset = end + 1
    }
    const padding = this.block((-this.offset) & 3)
    return { value, padding }
  }
}
class Output {
  view = new DataView(new ArrayBuffer(128))
  offset = 0
  next(n: number) {
    const at = this.offset
    if (at + n > this.view.byteLength) {
      const bytes = new Uint8Array(Math.max(at + n, this.view.byteLength * 2))
      bytes.set(new Uint8Array(this.view.buffer))
      this.view = new DataView(bytes.buffer)
    }
    this.offset += n
    return at
  }
  u(v: number) { const at = this.next(4); this.view.setUint32(at, whole(v, 0, 0xffffffff), true) }
  i(v: number) { const at = this.next(4); this.view.setInt32(at, whole(v, -0x80000000, 0x7fffffff), true) }
  flag(v: boolean) { this.u(whole(Number(v), 0, 1)) }
  real(v: number) {
    if (!Number.isFinite(v)) throw new RangeError('Invalid DXF graphics coordinate')
    const at = this.next(8)
    this.view.setFloat64(at, v, true)
  }
  point(p: DxfPoint) { this.real(p[0]); this.real(p[1]); this.real(p[2] ?? 0) }
  points(ps: readonly DxfPoint[]) { for (const p of ps) this.point(p) }
  matrix(m: readonly number[]) {
    if (m.length !== 16) throw new RangeError('Expected 16 DXF matrix coefficients')
    for (const v of m) this.real(v)
  }
  block(bytes: Uint8Array) {
    const at = this.next(bytes.length)
    new Uint8Array(this.view.buffer, at, bytes.length).set(bytes)
  }
  string(v: DxfGraphicString, wide: boolean) {
    if (typeof v.value === 'string') {
      if (!wide || v.value.includes('\0')) throw new RangeError('Invalid wide DXF graphics string')
      for (let i = 0; i < v.value.length; i++) {
        const at = this.next(2)
        this.view.setUint16(at, v.value.charCodeAt(i), true)
      }
      this.next(2)
    } else {
      if (wide || v.value.includes(0)) throw new RangeError('Invalid narrow DXF graphics string')
      this.block(v.value)
      this.next(1)
    }
    const pad = (-this.offset) & 3
    if (v.padding?.length === pad) this.block(v.padding)
    else this.next(pad)
  }
}

function traits(input: Input, n: number, kind: 'edge' | 'face' | 'vertex'): DxfGraphicTraits {
  const bits = input.u()
  if (bits & ~(kind === 'edge' ? 0x67 : kind === 'face' ? 0xe3 : 0x480)) throw new SyntaxError('Invalid DXF graphics trait mask')
  const t: DxfGraphicTraits = {}
  if (bits & 1) t.colors = input.ints(n)
  if (bits & 2) t.layers = input.ints(n)
  if (bits & 4) t.lineTypes = input.ints(n)
  if (bits & 32) t.markers = input.ints(n)
  if (bits & 128) t.normals = input.points(n)
  if (bits & 64) t.visibility = input.ints(n)
  if (bits & 1024) t.orientation = input.u()
  return t
}
function emitTraits(out: Output, t: DxfGraphicTraits, n: number, kind: 'edge' | 'face' | 'vertex') {
  const bits = (t.colors ? 1 : 0) | (t.layers ? 2 : 0) | (t.lineTypes ? 4 : 0) | (t.markers ? 32 : 0) | (t.visibility ? 64 : 0) | (t.normals ? 128 : 0) | (t.orientation !== undefined ? 1024 : 0)
  if (bits & ~(kind === 'edge' ? 0x67 : kind === 'face' ? 0xe3 : 0x480)) throw new RangeError('Incompatible DXF graphics traits')
  out.u(bits)
  for (const a of [t.colors, t.layers, t.lineTypes, t.markers, t.normals, t.visibility]) {
    if (!a) continue
    if (a.length !== n) throw new RangeError('Incorrect DXF graphics trait count')
    for (const v of a) {
      if (typeof v === 'number') out.u(v)
      else out.point(v)
    }
  }
  if (t.orientation !== undefined) out.u(t.orientation)
}
function surface(input: Input, vertices: DxfPoint[], edges: number, faces: number): DxfGraphicSurface {
  return { vertices, edgeTraits: traits(input, edges, 'edge'), faceTraits: traits(input, faces, 'face'), vertexTraits: traits(input, vertices.length, 'vertex') }
}
function emitSurface(out: Output, v: DxfGraphicSurface, edges: number, faces: number) {
  emitTraits(out, v.edgeTraits, edges, 'edge')
  emitTraits(out, v.faceTraits, faces, 'face')
  emitTraits(out, v.vertexTraits, v.vertices.length, 'vertex')
}

function parse(input: Input, type: number): DxfGraphicCommand | undefined {
  const r = input
  switch (type) {
    case 1: return { type, minimum: r.point(), maximum: r.point() }
    case 2: return { type, center: r.point(), radius: r.real(), normal: r.point() }
    case 3: return { type, first: r.point(), second: r.point(), third: r.point() }
    case 4: return { type, center: r.point(), radius: r.real(), normal: r.point(), startDirection: r.point(), sweep: r.real(), arcType: r.u() }
    case 5: return { type, first: r.point(), second: r.point(), third: r.point(), arcType: r.u() }
    case 6: case 7: return { type, points: r.points(r.u()) }
    case 8: {
      const rows = whole(r.u(), 1, 0xffffffff), columns = whole(r.u(), 1, 0xffffffff)
      const vertices = r.points(rows * columns)
      return { type, rows, columns, ...surface(r, vertices, (rows - 1) * columns + (columns - 1) * rows, (rows - 1) * (columns - 1)) }
    }
    case 9: {
      const vertices = r.points(r.u()), faces = []
      let count = r.u(), edges = 0
      while (count) {
        const k = r.i(), n = Math.abs(k)
        if (!n || n >= count) throw new SyntaxError('Invalid DXF shell face size')
        const indices = r.ints(n)
        for (const i of indices) whole(i, 0, vertices.length - 1)
        faces.push({ negative: k < 0, indices })
        edges += n
        count -= n + 1
      }
      return { type, faces, ...surface(r, vertices, edges, faces.length) }
    }
    case 10: case 36: return { type, position: r.point(), normal: r.point(), direction: r.point(), height: r.real(), widthFactor: r.real(), oblique: r.real(), text: r.string(type === 36) }
    case 11: case 38: {
      const common = {
        position: r.point(), normal: r.point(), direction: r.point(), text: r.string(type === 38), length: r.i(), interpretCodes: r.flag(),
        height: r.real(), widthFactor: r.real(), oblique: r.real(), tracking: r.real(), backwards: r.flag(), upsideDown: r.flag(), vertical: r.flag(), underline: r.flag(), overline: r.flag()
      }
      if (type === 11) return { type, ...common, font: r.string(false), bigFont: r.string(false) }
      return { type, ...common, bold: r.flag(), italic: r.flag(), charset: r.u(), pitchFamily: r.u(), typeface: r.string(true), font: r.string(true), bigFont: r.string(true) }
    }
    case 12: case 13: return { type, first: r.point(), second: r.point() }
    case 14: case 16: case 18: case 19: case 22: case 23: case 51: return { type, value: r.u() }
    case 20: return { type, fill: r.flag() }
    case 24: case 25: return { type, value: r.real() }
    case 26: return { type, mode: r.u(), index: r.u() }
    case 27: {
      const extrusion = r.point(), origin = r.point(), n = r.u(), boundary: [number, number][] = []
      if (n > (r.bytes.length - r.offset) / 16) throw new SyntaxError('Invalid DXF clipping point count')
      for (let i = 0; i < n; i++)boundary.push([r.real(), r.real()])
      return { type, extrusion, origin, boundary, matrix: r.matrix(), inverse: r.matrix(), frontEnabled: r.flag(), backEnabled: r.flag(), front: r.real(), back: r.real(), drawBoundary: r.flag() }
    }
    case 28: case 31: case 37: return { type }
    case 29: return { type, matrix: r.matrix() }
    case 30: return { type, matrix: r.matrix(), extension: r.block(r.bytes.length - r.offset) }
    case 32: return { type, points: r.points(r.u()), normal: r.point() }
    case 33: return { type, packed: r.block(r.u()), trailer: r.block(3) }
    case 34: return { type, material: r.view.getBigUint64(r.take(8), true) }
    case 35: return { type, first: r.u(), second: r.u(), projection: r.u(), uTiling: r.u(), vTiling: r.u(), autoTransform: r.u(), last: r.u() }
  }
}

export function dxfGraphicCommand(command: { type: number; data: Uint8Array }): DxfGraphicCommand | undefined {
  const input = new Input(command.data)
  const result = parse(input, command.type)
  if (result && input.offset !== input.bytes.length) throw new SyntaxError('Trailing DXF graphics data for command ' + command.type)
  return result
}

export function dxfGraphicCommandBytes(v: DxfGraphicCommand): { type: number; data: Uint8Array } {
  const w = new Output()
  switch (v.type) {
    case 1: w.point(v.minimum); w.point(v.maximum); break
    case 2: case 4:
      w.point(v.center); w.real(v.radius); w.point(v.normal)
      if (v.type === 4) { w.point(v.startDirection); w.real(v.sweep); w.u(v.arcType) }
      break
    case 3: case 5:
      w.point(v.first); w.point(v.second); w.point(v.third)
      if (v.type === 5) w.u(v.arcType)
      break
    case 6: case 7: case 32:
      w.u(v.points.length); w.points(v.points)
      if (v.type === 32) w.point(v.normal)
      break
    case 8: {
      const { rows, columns } = v
      if (rows < 1 || columns < 1 || rows * columns !== v.vertices.length) throw new RangeError('Incorrect DXF mesh vertex count')
      w.u(rows); w.u(columns); w.points(v.vertices)
      emitSurface(w, v, (rows - 1) * columns + (columns - 1) * rows, (rows - 1) * (columns - 1))
      break
    }
    case 9: {
      w.u(v.vertices.length); w.points(v.vertices)
      let edges = 0
      for (const f of v.faces) edges += f.indices.length
      w.u(edges + v.faces.length)
      for (const f of v.faces) {
        if (!f.indices.length) throw new RangeError('Empty DXF shell face')
        w.i(f.negative ? -f.indices.length : f.indices.length)
        for (const i of f.indices) w.u(whole(i, 0, v.vertices.length - 1))
      }
      emitSurface(w, v, edges, v.faces.length)
      break
    }
    case 10: case 36: case 11: case 38: {
      const wide = v.type === 36 || v.type === 38
      w.point(v.position); w.point(v.normal); w.point(v.direction)
      if (v.type === 11 || v.type === 38) { w.string(v.text, wide); w.i(v.length); w.flag(v.interpretCodes) }
      w.real(v.height); w.real(v.widthFactor); w.real(v.oblique)
      if (v.type === 11 || v.type === 38) {
        w.real(v.tracking); w.flag(v.backwards); w.flag(v.upsideDown); w.flag(v.vertical); w.flag(v.underline); w.flag(v.overline)
        if (v.type === 38) {
          w.flag(v.bold); w.flag(v.italic); w.u(v.charset); w.u(v.pitchFamily); w.string(v.typeface, true)
        }
        w.string(v.font, wide); w.string(v.bigFont, wide)
      } else w.string(v.text, wide)
      break
    }
    case 12: case 13: w.point(v.first); w.point(v.second); break
    case 14: case 16: case 18: case 19: case 22: case 23: case 51: w.u(v.value); break
    case 20: w.flag(v.fill); break
    case 24: case 25: w.real(v.value); break
    case 26: w.u(v.mode); w.u(v.index); break
    case 27:
      w.point(v.extrusion); w.point(v.origin); w.u(v.boundary.length)
      for (const p of v.boundary) { w.real(p[0]); w.real(p[1]) }
      w.matrix(v.matrix); w.matrix(v.inverse); w.flag(v.frontEnabled); w.flag(v.backEnabled); w.real(v.front); w.real(v.back); w.flag(v.drawBoundary)
      break
    case 28: case 31: case 37: break
    case 29: case 30:
      w.matrix(v.matrix)
      if (v.type === 30) w.block(v.extension)
      break
    case 33:
      if (v.trailer.length !== 3) throw new RangeError('Invalid DXF packed polyline trailer')
      w.u(v.packed.length); w.block(v.packed); w.block(v.trailer)
      break
    case 34: {
      if (BigInt.asUintN(64, v.material) !== v.material) throw new RangeError('Invalid DXF material ID')
      const at = w.next(8)
      w.view.setBigUint64(at, v.material, true)
      break
    }
    case 35: w.u(v.first); w.u(v.second); w.u(v.projection); w.u(v.uTiling); w.u(v.vTiling); w.u(v.autoTransform); w.u(v.last); break
    default: throw new RangeError('Unknown DXF graphics command')
  }
  return { type: v.type, data: new Uint8Array(w.view.buffer, 0, w.offset) }
}
