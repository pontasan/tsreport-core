import type { DxfGroup } from './groups.js'
import type { DxfLayer } from './drawing.js'
import type { DxfRecord } from './document.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { numberAt, requiredNumber, textAt, put } from './annotation-fields.js'
import { objectId } from './namedobjects.js'
import { tag, whole } from './fields.js'

export interface DxfAppId { name: string; flags?: number }
export interface DxfLineElement {
  length: number
  flags?: number
  shape?: number
  styleHandle?: string
  /** Text style name or shape file in the destination drawing. */
  style?: string
  scale?: number
  rotation?: number
  offsetX?: number
  offsetY?: number
  text?: string
}
export interface DxfLineType {
  name: string
  flags?: number
  description?: string
  alignment?: number
  length?: number
  elements: readonly DxfLineElement[]
}

export function symbolBody(r: DxfRecord, type: string) {
  if (r.type !== type) throw new RangeError('Expected DXF ' + type)
  const out: DxfGroup[] = []
  let depth = 0
  for (let i = 1; i < r.groups.length; i++) {
    const g = r.groups[i]!
    if (g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
      if (depth < 0) throw new SyntaxError('Invalid DXF control group')
    } else if (!depth && g.code !== 100 && g.code !== 999) out.push(g)
  }
  if (depth) throw new SyntaxError('Unclosed DXF control group')
  return out
}
export function requiredText(g: readonly DxfGroup[], code: number) {
  const value = textAt(g, code)
  if (value === undefined) throw new SyntaxError('Missing DXF string ' + code)
  return value
}
export function writeApplications(out: DxfGroup[], data: readonly DxfExtendedData[] | undefined) {
  if (!data) return
  const start = out.length
  for (const item of data) {
    out.push(tag(1001, item.application))
    for (const g of item.groups) {
      if (g.code === 1001 || g.code < 1000 || g.code > 1071) throw new RangeError('Invalid DXF application group')
      out.push({ ...g })
    }
  }
  dxfXData({ type: '', start: 0, end: out.length - start, groups: out.slice(start) })
}
function named(name: string, flags = 0) {
  if (!name.trim() || /[\x00-\x1f]/.test(name)) throw new RangeError('Invalid DXF record name')
  return [tag(2, name), tag(70, whole(flags, 0, 32767))]
}

export function dxfAppId(record: DxfRecord): DxfAppId {
  const g = symbolBody(record, 'APPID')
  return { name: requiredText(g, 2), flags: requiredNumber(g, 70) }
}
export function dxfAppIdFields(app: DxfAppId): DxfGroup[] { return named(app.name, app.flags) }

export function dxfLayer(record: DxfRecord): DxfLayer {
  const g = symbolBody(record, 'LAYER'), plot = g.find(v => v.code === 290)?.value
  if (plot !== undefined && typeof plot !== 'boolean') throw new SyntaxError('Invalid DXF layer plot flag')
  const xdata = dxfXData(record)
  return {
    name: requiredText(g, 2), flags: requiredNumber(g, 70), color: requiredNumber(g, 62), trueColor: numberAt(g, 420), colorName: textAt(g, 430),
    lineType: requiredText(g, 6), plot, lineWeight: numberAt(g, 370), plotStyle: textAt(g, 390), material: textAt(g, 347), visualStyle: textAt(g, 348),
    xdata: xdata.length ? xdata : undefined
  }
}

/** Negative color switches a layer off independently of the frozen bit. */
export function dxfLayerFields(layer: DxfLayer, version = 'AC1032'): DxfGroup[] {
  const out = named(layer.name, layer.flags)
  const color = whole(layer.color ?? 7, -255, 255)
  if (version < 'AC1015' && (layer.plot !== undefined || layer.lineWeight !== undefined || layer.plotStyle !== undefined)) throw new RangeError('DXF layer plotting requires AC1015')
  if (version < 'AC1018' && (layer.trueColor !== undefined || layer.colorName !== undefined)) throw new RangeError('DXF layer true color requires AC1018')
  if (version < 'AC1021' && (layer.material !== undefined || layer.visualStyle !== undefined)) throw new RangeError('DXF layer material requires AC1021')
  out.push(tag(62, color))
  if (layer.trueColor !== undefined) out.push(tag(420, whole(layer.trueColor, 0, 0xffffff)))
  put(out, 430, layer.colorName)
  out.push(tag(6, layer.lineType ?? 'CONTINUOUS'))
  put(out, 290, layer.plot)
  if (layer.lineWeight !== undefined) out.push(tag(370, whole(layer.lineWeight, -3, 211)))
  for (const id of [layer.plotStyle, layer.material, layer.visualStyle]) if (id !== undefined) objectId(id)
  put(out, 390, layer.plotStyle)
  put(out, 347, layer.material)
  put(out, 348, layer.visualStyle)
  writeApplications(out, layer.xdata)
  return out
}
export function newLayerFields(layer: DxfLayer, version: string) {
  if (layer.color === 0) throw new RangeError('Invalid DXF layer color')
  if (layer.lineType !== undefined && !layer.lineType.trim()) throw new RangeError('Missing DXF layer line type')
  return dxfLayerFields(layer, version)
}
export function layerKey(name: string) {
  if (!name.trim() || /[\x00-\x1f<>/\\":;?|=]/.test(name) || name.slice(1).includes('*') || name === '*') throw new RangeError('Invalid DXF layer name ' + name)
  return name.toUpperCase()
}

export function dxfLayerTransparency(layer: DxfLayer): number | undefined {
  const item = layer.xdata?.find(x => x.application.toUpperCase() === 'ACCMTRANSPARENCY')
  return item ? requiredNumber(item.groups, 1071) : undefined
}

export function dxfLineTypeLength(line: DxfLineType): number {
  let length = 0
  for (const item of line.elements) length += Math.abs(item.length)
  return length
}

export function dxfLineType(record: DxfRecord): DxfLineType {
  const g = symbolBody(record, 'LTYPE')
  const parts: DxfLineElement[] = []
  for (let i = 0; i < g.length; i++) {
    if (g[i]!.code !== 49) continue
    let end = i + 1
    while (end < g.length && g[end]!.code !== 49) end++
    const item = g.slice(i, end)
    parts.push({
      length: requiredNumber(item, 49), flags: numberAt(item, 74), shape: numberAt(item, 75), styleHandle: textAt(item, 340),
      scale: numberAt(item, 46), rotation: numberAt(item, 50), offsetX: numberAt(item, 44), offsetY: numberAt(item, 45), text: textAt(item, 9)
    })
    i = end - 1
  }
  if (parts.length !== requiredNumber(g, 73)) throw new SyntaxError('DXF line pattern count mismatch')
  return { name: requiredText(g, 2), flags: requiredNumber(g, 70), description: requiredText(g, 3), alignment: requiredNumber(g, 72), length: requiredNumber(g, 40), elements: parts }
}

export function dxfLineTypeFields(line: DxfLineType, version = 'AC1032'): DxfGroup[] {
  const out = named(line.name, line.flags)
  const length = line.length ?? dxfLineTypeLength(line)
  if (!(length >= 0 && Number.isFinite(length)) || line.alignment !== undefined && line.alignment !== 65) throw new RangeError('Invalid DXF line pattern')
  out.push(tag(3, line.description ?? ''), tag(72, 65), tag(73, whole(line.elements.length, 0, 32767)), tag(40, length))
  for (const e of line.elements) {
    const flags = whole(e.flags ?? (e.text !== undefined ? 2 : e.shape !== undefined ? 4 : 0), 0, 7)
    if (!Number.isFinite(e.length)) throw new RangeError('Invalid DXF dash length')
    out.push(tag(49, e.length))
    if (flags && version < 'AC1012') throw new RangeError('Complex line patterns require AC1012')
    if (e.flags !== undefined || flags) out.push(tag(74, flags))
    if (!flags) {
      if (e.text !== undefined || e.shape !== undefined || e.styleHandle !== undefined || e.style !== undefined || e.rotation !== undefined || e.scale !== undefined || e.offsetX !== undefined || e.offsetY !== undefined) throw new RangeError('Unexpected DXF line pattern data')
      continue
    }
    if (!e.styleHandle || objectId(e.styleHandle) === '0') throw new RangeError('Missing DXF line pattern style handle')
    if ((flags & 6) === 2) {
      if (e.text === undefined || (e.shape ?? 0) !== 0) throw new RangeError('Invalid DXF line pattern text')
    } else if ((flags & 6) !== 4 || e.shape === undefined || e.text !== undefined) throw new RangeError('Invalid DXF line pattern shape')
    put(out, 75, e.shape === undefined ? undefined : whole(e.shape, 0, 32767))
    out.push(tag(340, e.styleHandle))
    put(out, 46, e.scale)
    put(out, 50, e.rotation)
    put(out, 44, e.offsetX)
    put(out, 45, e.offsetY)
    put(out, 9, e.text)
  }
  for (const g of out) if (typeof g.value === 'number' && !Number.isFinite(g.value)) throw new RangeError('Non-finite DXF line pattern')
  return out
}

/** Resolve source style handles to names before copying complex patterns. */
export function dxfLinkedLineType(r: DxfRecord, styles: readonly DxfRecord[]): DxfLineType {
  const line = dxfLineType(r)
  const byId = new Map<string, DxfRecord>()
  for (const row of styles) {
    if (row.type !== 'STYLE') continue
    const id = textAt(row.groups, 5)
    if (id) byId.set(objectId(id), row)
  }
  for (const part of line.elements) {
    if (!part.styleHandle) continue
    const row = byId.get(objectId(part.styleHandle))
    if (!row) throw new SyntaxError('Unresolved DXF line style ' + part.styleHandle)
    const shape = !!((part.flags ?? 0) & 4)
    if (shape !== !!(requiredNumber(row.groups, 70) & 1)) throw new SyntaxError('Mismatched DXF line style')
    part.style = requiredText(row.groups, shape ? 3 : 2)
  }
  return line
}

export function styleKey(name: string, shape: boolean) { return (shape ? 'shape:' : 'text:') + name.toUpperCase() }

export function boundPattern(line: DxfLineType, styles: ReadonlyMap<string, string>, version: string) {
  const elements = line.elements.map(e => {
    const flags = e.flags ?? (e.text !== undefined ? 2 : e.shape !== undefined ? 4 : 0)
    if (!flags) return version >= 'AC1012' ? { ...e, flags } : e
    if (!e.style) throw new RangeError('Supply a destination DXF text style name or shape file')
    const styleHandle = styles.get(styleKey(e.style, !!(flags & 4)))
    if (!styleHandle) throw new RangeError('Undefined DXF line style ' + e.style)
    return { ...e, flags, styleHandle, shape: e.shape ?? (e.text !== undefined ? 0 : undefined), rotation: e.rotation ?? 0 }
  })
  return dxfLineTypeFields({ ...line, elements }, version)
}

export function patternRows(lines: readonly DxfLineType[], styles: ReadonlyMap<string, string>, version: string) {
  const names = version >= 'AC1012' ? ['ByBlock', 'ByLayer', 'Continuous'] : ['CONTINUOUS']
  const types = new Map<string, DxfLineType>()
  for (const name of names) types.set(name.toUpperCase(), { name, elements: [] })
  const added = new Set<string>()
  for (const line of lines) {
    const key = line.name.toUpperCase()
    if (added.has(key)) throw new RangeError('Duplicate DXF line type ' + line.name)
    added.add(key)
    types.set(key, line)
  }
  return Array.from(types.values(), line => boundPattern(line, styles, version))
}
