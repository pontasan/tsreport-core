import type { DxfGroup, DxfValue } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfPoint } from './entities.js'

export function tag(code: number, value: DxfValue): DxfGroup {
  return { code, value }
}

export function point(code: number, p: DxfPoint): DxfGroup[] {
  return [tag(code, p[0]), tag(code + 10, p[1]), tag(code + 20, p[2] ?? 0)]
}

export function pair(code: number, p: readonly [number, number]): DxfGroup[] {
  return [tag(code, p[0]), tag(code + 10, p[1])]
}

export function whole(v: number, min: number, max: number): number {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError('DXF integer out of range: ' + v)
  return v
}

export function positive(v: number): number {
  if (!(v > 0 && Number.isFinite(v))) throw new RangeError('Expected a positive DXF measurement')
  return v
}

/** Repeated codes within a structured subclass are positional. A search
 * over the whole entity would also see counts from proxy graphics. */
export class Fields {
  private offset = 0
  private readonly groups: DxfGroup[] = []
  constructor(record: DxfRecord, subclass: string) {
    const start = record.groups.findIndex(g => g.code === 100 && g.value === subclass)
    if (start < 0) throw new SyntaxError('Missing DXF subclass ' + subclass)
    for (let i = start + 1; i < record.groups.length; i++) {
      const g = record.groups[i]!
      if (g.code === 100 || g.code === 1001) break
      if (g.code !== 999) this.groups.push(g)
    }
  }

  is(code: number, ahead = 0): boolean {
    return this.groups[this.offset + ahead]?.code === code
  }

  take(code: number): DxfValue {
    const g = this.groups[this.offset++]
    if (g?.code !== code) throw new SyntaxError('Expected DXF group ' + code + ', found ' + (g?.code ?? 'end'))
    return g.value
  }

  number(code: number): number {
    const n = this.take(code)
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new SyntaxError('Invalid DXF number at ' + code)
    return n
  }

  text(code: number): string {
    const s = this.take(code)
    if (typeof s !== 'string') throw new SyntaxError('Invalid DXF string at ' + code)
    return s
  }

  marker(code: number, value: string): void {
    if (this.text(code) !== value) throw new SyntaxError('Expected DXF marker ' + value)
  }

  count(code: number): number {
    const n = this.number(code)
    if (!Number.isInteger(n) || n < 0 || n > this.groups.length - this.offset) {
      throw new SyntaxError('Invalid DXF count at ' + code)
    }
    return n
  }

  flag(code: number): boolean {
    return whole(this.number(code), 0, 1) === 1
  }

  pair(code: number): [number, number] {
    return [this.number(code), this.number(code + 10)]
  }

  point(code: number): [number, number, number] {
    return [this.number(code), this.number(code + 10), this.number(code + 20)]
  }

  until(code: number): DxfGroup[] {
    const start = this.offset
    while (this.offset < this.groups.length && !this.is(code)) this.offset++
    return this.groups.slice(start, this.offset)
  }

  end(): void {
    if (this.offset !== this.groups.length) throw new SyntaxError('Unexpected DXF group ' + this.groups[this.offset]!.code)
  }
}
