import { dxfXData } from './sections.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { requiredNumber, textAt, put } from './annotation-fields.js'
import { tag, whole } from './fields.js'

export interface DxfTextStyle {
  name: string
  flags: number
  fixedHeight: number
  widthFactor: number
  oblique: number
  generation: number
  lastHeight: number
  font: string
  bigFont?: string
  typeface?: { family: string; flags: number }
}

export function dxfTextStyle(r: DxfRecord): DxfTextStyle {
  if (r.type !== 'STYLE') throw new RangeError('Expected a DXF text style')
  const data = dxfXData(r).find(item => item.application === 'ACAD')?.groups
  const groups: DxfGroup[] = []
  let depth = 0
  for (const g of r.groups) {
    if (g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
    } else if (!depth) groups.push(g)
  }
  const name = textAt(groups, 2), font = textAt(groups, 3)
  if (name === undefined || font === undefined) throw new SyntaxError('Missing DXF style name or font')
  const family = data && textAt(data, 1000)
  return {
    name, font, flags: requiredNumber(groups, 70), fixedHeight: requiredNumber(groups, 40), widthFactor: requiredNumber(groups, 41),
    oblique: requiredNumber(groups, 50), generation: requiredNumber(groups, 71), lastHeight: requiredNumber(groups, 42), bigFont: textAt(groups, 4),
    typeface: data && family !== undefined && data.some(g => g.code === 1071) ? { family, flags: requiredNumber(data, 1071) } : undefined
  }
}

/** Row after the table record markers, including optional font XDATA. */
export function dxfTextStyleFields(s: DxfTextStyle): DxfGroup[] {
  const out = [tag(2, s.name), tag(70, s.flags), tag(40, s.fixedHeight), tag(41, s.widthFactor), tag(50, s.oblique), tag(71, s.generation), tag(42, s.lastHeight), tag(3, s.font)]
  put(out, 4, s.bigFont)
  if (s.typeface) out.push(tag(1001, 'ACAD'), tag(1000, s.typeface.family), tag(1071, s.typeface.flags))
  return out
}

export function styleRows(styles: readonly DxfTextStyle[], version: string) {
  const standard: DxfTextStyle = { name: 'STANDARD', flags: 0, fixedHeight: 0, widthFactor: 1, oblique: 0, generation: 0, lastHeight: 2.5, font: 'txt', bigFont: '' }
  const rows = [dxfTextStyleFields(standard)], names = new Set<string>()
  for (const s of styles) {
    const shape = !!(s.flags & 1)
    if (shape ? !s.font : !s.name.trim()) throw new RangeError('Missing DXF style name or shape file')
    const key = shape ? 'shape:' + s.font.toUpperCase() : s.name.toUpperCase()
    if (names.has(key)) throw new RangeError('Duplicate DXF style ' + key)
    names.add(key)
    if (s.typeface && version < 'AC1009') throw new RangeError('DXF font metadata requires XDATA')
    whole(s.flags, 0, 32767)
    whole(s.generation, 0, 7)
    if (!(s.widthFactor > 0 && s.fixedHeight >= 0)) throw new RangeError('Invalid DXF text style dimensions')
    const row = dxfTextStyleFields(s)
    for (const g of row) if (typeof g.value === 'number' && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF text style')
    if (key === 'STANDARD') rows[0] = row
    else rows.push(row)
  }
  return rows
}
