import type { DxfRecord } from './document.js'
import type { DxfGroup } from './groups.js'
import type { DxfPoint } from './entities.js'
import { tag } from './fields.js'

/** Select one subclass. Exclude common handles, application data and XDATA. */
export function annotationBody(record: DxfRecord, marker: string): DxfGroup[] {
  const groups: DxfGroup[] = []
  let depth = 0, active = false, modern = false
  for (const g of record.groups) {
    if (g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      continue
    }
    if (depth || g.code === 999) continue
    if (g.code === 100) {
      modern = true
      if (active) break
      if (g.value === marker) { active = true; groups.length = 0 }
    } else if (active || !modern) groups.push(g)
  }
  if (modern && !active) throw new SyntaxError('Missing DXF subclass ' + marker)
  return groups
}

export function numberAt(groups: readonly DxfGroup[], code: number): number | undefined {
  const v = groups.find(g => g.code === code)?.value
  if (v === undefined) return undefined
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new SyntaxError('Invalid DXF field ' + code)
  return v
}
export function requiredNumber(groups: readonly DxfGroup[], code: number): number {
  const v = numberAt(groups, code)
  if (v === undefined) throw new SyntaxError('Missing DXF field ' + code)
  return v
}
export function textAt(groups: readonly DxfGroup[], code: number): string | undefined {
  const v = groups.find(g => g.code === code)?.value
  if (v === undefined) return undefined
  if (typeof v !== 'string') throw new SyntaxError('Invalid DXF text ' + code)
  return v
}
export function coordinates(groups: readonly DxfGroup[], code: number): DxfPoint {
  const x = requiredNumber(groups, code), y = requiredNumber(groups, code + 10), z = numberAt(groups, code + 20)
  return z === undefined ? [x, y] : [x, y, z]
}
export function optionalPoint(groups: readonly DxfGroup[], code: number): DxfPoint | undefined {
  if (!groups.some(g => g.code === code || g.code === code + 10 || g.code === code + 20)) return undefined
  return coordinates(groups, code)
}
export function put(groups: DxfGroup[], code: number, value: number | string | boolean | undefined): void {
  if (value !== undefined) groups.push(tag(code, value))
}
export function putPoint(groups: DxfGroup[], code: number, p: DxfPoint | undefined): void {
  if (!p) return
  groups.push(tag(code, p[0]), tag(code + 10, p[1]))
  put(groups, code + 20, p[2])
}

