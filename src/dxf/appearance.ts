import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfVersion, dxfValue, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfHandles, dxfDictionary, type DxfExtendedData } from './sections.js'
import { dictionaryKey, objectId, objectOwner, recordId } from './namedobjects.js'
import { dxfDictionaryIndex, dxfDictionaryEntry, planNamedBody, registerData, validRecord } from './directories.js'
import { drawingEdit } from './drawing.js'
import { dxfVisualStyle, dxfVisualStyleFields, type DxfVisualStyle } from './visualstyle.js'
import { dxfMaterial, dxfMaterialFields, type DxfMaterial } from './material.js'
import { replaceGraphics } from './proxygraphics.js'
import { dxfClasses, dxfProxyClass, type DxfClass } from './classes.js'
import { tag } from './fields.js'

export interface DxfAppearanceLink {
  source: DxfRecord
  scope: 'entity' | 'view' | 'layer' | 'study' | 'header'
  kind: 'MATERIAL' | 'VISUALSTYLE'
  handle: string
  status: 'ok' | 'missing' | 'wrongType' | 'null'
  target?: DxfRecord
}

function definitions(index: ReturnType<typeof dxfDictionaryIndex>, kind: DxfAppearanceLink['kind'], classes: readonly DxfClass[], proxies: Map<string, DxfRecord>) {
  const owner = dxfDictionaryEntry(index, ['ACAD_' + kind])
  const result = new Map<string, DxfRecord>()
  if (!owner) return result
  const parent = recordId(owner)
  for (const [key, handle] of dxfDictionary(owner)) {
    const record = index.records.get(objectId(handle))
    if (!record || objectOwner(record) !== parent) throw new SyntaxError('Invalid DXF ' + kind + ' entry ' + key)
    if (record.type === kind) result.set(key, record)
    else if (record.type === 'ACAD_PROXY_OBJECT' && dxfProxyClass(record, classes).name === kind) proxies.set(key, record)
    else throw new SyntaxError('Wrong DXF class for ' + kind + ' entry ' + key)
  }
  return result
}

export function dxfAppearanceDefinitions(doc: DxfDocument): { materials: Map<string, DxfRecord>; visualStyles: Map<string, DxfRecord>; materialProxies: Map<string, DxfRecord>; visualStyleProxies: Map<string, DxfRecord> } {
  const index = dxfDictionaryIndex(doc), classes = dxfClasses(doc)
  const materialProxies = new Map<string, DxfRecord>(), visualStyleProxies = new Map<string, DxfRecord>()
  return { materials: definitions(index, 'MATERIAL', classes, materialProxies), visualStyles: definitions(index, 'VISUALSTYLE', classes, visualStyleProxies), materialProxies, visualStyleProxies }
}

function link(source: DxfRecord, scope: DxfAppearanceLink['scope'], kind: DxfAppearanceLink['kind'], id: string, index: ReadonlyMap<string, DxfRecord>): DxfAppearanceLink {
  const handle = objectId(id)
  if (handle === '0') return { source, scope, kind, handle, status: 'null' }
  const target = index.get(handle)
  return { source, scope, kind, handle, target, status: !target ? 'missing' : target.type === kind ? 'ok' : 'wrongType' }
}

export const viewClasses = new Map([['VPORT', 'AcDbViewportTableRecord'], ['VIEW', 'AcDbViewTableRecord'], ['VIEWPORT', 'AcDbViewport']])
const headerStyles = new Map([['$INTERFEREOBJVS', 345], ['$INTERFEREVPVS', 346], ['$DRAGVS', 349]])

/** Inspect known hard pointers only. Other subclasses can reuse 347 for unrelated references. */
export function dxfAppearanceLinks(doc: DxfDocument, index: ReadonlyMap<string, DxfRecord> = dxfHandles(doc)): DxfAppearanceLink[] {
  const result: DxfAppearanceLink[] = []
  for (const source of dxfRecords(doc, 'HEADER')) {
    const code = headerStyles.get(source.type)
    if (code !== undefined) result.push(link(source, 'header', 'VISUALSTYLE', String(dxfValue(source, code)), index))
  }
  for (const source of index.values()) {
    const view = viewClasses.get(source.type)
    let marker = '', depth = 0
    for (const g of source.groups) {
      if (g.code === 1001) break
      if (g.code === 102) {
        if (String(g.value).startsWith('{')) depth++
        else if (String(g.value).endsWith('}')) depth--
      }
      if (depth) continue
      if (g.code === 100) marker = String(g.value)
      if (g.code === 347 && (marker === 'AcDbEntity' || marker === 'AcDbLayerTableRecord')) result.push(link(source, marker === 'AcDbEntity' ? 'entity' : 'layer', 'MATERIAL', String(g.value), index))
      if ((g.code === 348 && (marker === view || marker === 'AcDbLayerTableRecord' || marker === 'AcDbEntity')) || (g.code === 342 && marker === 'AcDbSunStudy')) {
        result.push(link(source, marker === 'AcDbEntity' ? 'entity' : marker === 'AcDbLayerTableRecord' ? 'layer' : marker === 'AcDbSunStudy' ? 'study' : 'view', 'VISUALSTYLE', String(g.value), index))
      }
    }
  }
  return result
}

function styleVersion(doc: DxfDocument, v: DxfVisualStyle) {
  const version = dxfVersion(doc)
  const expected = version >= 'AC1027' ? 'indexed' : version >= 'AC1024' ? 'tagged' : 'classic'
  if (v.format !== expected) throw new RangeError('DXF ' + version + ' requires ' + expected + ' visual style encoding')
}

export function appendDxfMaterial(doc: DxfDocument, v: DxfMaterial): string {
  dictionaryKey(v.name)
  const { id, edit } = planNamedBody(doc, 'MATERIAL', ['ACAD_MATERIAL', v.name], dxfMaterialFields(v))
  registerData(doc, edit, v)
  edit.commit('MATERIAL', false)
  return id
}
export function appendDxfVisualStyle(doc: DxfDocument, key: string, v: DxfVisualStyle): string {
  dictionaryKey(key)
  styleVersion(doc, v)
  const { id, edit } = planNamedBody(doc, 'VISUALSTYLE', ['ACAD_VISUALSTYLE', key], dxfVisualStyleFields(v))
  registerData(doc, edit, v)
  edit.commit('VISUALSTYLE', false)
  return id
}

function update(doc: DxfDocument, r: DxfRecord, body: DxfGroup[], v: { xdata?: readonly DxfExtendedData[] }) {
  validRecord(doc, r)
  const i = r.groups.findIndex(g => g.code === 100 && g.value === body[0]!.value)
  if (i < 0) throw new SyntaxError('Missing DXF appearance subclass')
  const edit = drawingEdit(doc, dxfVersion(doc))
  const groups = r.groups.slice(0, i).concat(body)
  for (let j = i + 1; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 100) throw new SyntaxError('Unexpected DXF appearance subclass')
    if (g.code === 999) groups.push(g)
    if (g.code === 1001 && v.xdata === undefined) {
      for (let k = j; k < r.groups.length; k++)groups.push(r.groups[k]!)
      break
    }
  }
  edit.inserts.push({ at: r.start, end: r.end, groups })
  registerData(doc, edit, v)
  return edit
}

export function setDxfVisualStyle(doc: DxfDocument, r: DxfRecord, v: DxfVisualStyle): void {
  const old = dxfVisualStyle(r)
  if (old.format !== v.format) styleVersion(doc, v)
  update(doc, r, dxfVisualStyleFields(v), v).commitClasses(new Map())
}

export function setDxfMaterial(doc: DxfDocument, r: DxfRecord, v: DxfMaterial): void {
  const before = dxfMaterial(r)
  const edit = update(doc, r, dxfMaterialFields(v), v)
  if (before.name !== v.name) {
    const next = dictionaryKey(v.name)
    const index = dxfDictionaryIndex(doc), owner = dxfDictionaryEntry(index, ['ACAD_MATERIAL'])
    if (!owner || recordId(owner) !== objectOwner(r)) throw new RangeError('Missing DXF material dictionary')
    const id = recordId(r)
    let key: string | undefined
    for (const [name, handle] of dxfDictionary(owner)) {
      if (objectId(handle) === id) {
        if (key !== undefined) throw new RangeError('Multiple DXF material keys')
        key = name
      } else if (dictionaryKey(name) === next) throw new RangeError('Duplicate DXF material name')
    }
    if (key === undefined) throw new RangeError('Unregistered DXF material')
    const at = owner.groups.findIndex(g => g.code === 3 && g.value === key)
    edit.inserts.push({ at: owner.start + at, end: owner.start + at + 1, groups: [tag(3, v.name)] })
  }
  edit.commitClasses(new Map())
}

/** Change one material or visual style pointer. A null handle removes the field. */
export function setDxfAppearanceReference(doc: DxfDocument, r: DxfRecord, kind: 'MATERIAL' | 'VISUALSTYLE', handle: string | null, scope?: 'entity' | 'view' | 'layer'): void {
  validRecord(doc, r)
  if (dxfVersion(doc) < 'AC1021') throw new RangeError('DXF appearance references require AC1021')
  const material = kind === 'MATERIAL'
  const owner = scope ?? (r.type === 'LAYER' ? 'layer' : !material && viewClasses.has(r.type) ? 'view' : 'entity')
  if (material && owner === 'view') throw new RangeError('DXF view cannot bind a material')
  const cls = owner === 'layer' ? 'AcDbLayerTableRecord' : owner === 'entity' ? 'AcDbEntity' : viewClasses.get(r.type)
  if (handle !== null && (objectId(handle) === '0' || dxfHandles(doc).get(objectId(handle))?.type !== kind)) throw new RangeError('Invalid DXF appearance target')
  changeAppearanceLink(doc, r, cls, material ? 347 : 348, handle)
}

export function changeAppearanceLink(doc: DxfDocument, r: DxfRecord, cls: string | undefined, code: 332 | 347 | 348, handle: string | null) {
  const start = r.groups.findIndex(g => g.code === 100 && g.value === cls)
  if (start < 0) throw new RangeError('Invalid DXF appearance owner')
  let at = -1, end = start + 1, depth = 0, insert = -1
  for (; end < r.groups.length; end++) {
    const g = r.groups[end]!
    if (g.code === 102) {
      if (String(g.value).startsWith('{')) depth++
      else if (String(g.value).endsWith('}')) depth--
    }
    if (depth) continue
    if (g.code === 100 || g.code === 1001 || (cls === 'AcDbEntity' && (g.code === 92 || g.code === 160))) break
    if (code === 332 && insert < 0 && ([333, 334, 348, 292, 282, 141, 142, 63, 421, 431, 361].includes(g.code) ||
      r.type === 'VPORT' && (g.code === 60 || g.code === 61))) insert = end
    if (g.code === code) {
      if (at >= 0) throw new SyntaxError('Duplicate DXF appearance link')
      at = end
    }
  }
  if (handle === null && at < 0) return
  const groups = r.groups.slice()
  groups.splice(at < 0 ? (insert < 0 ? end : insert) : at, at < 0 ? 0 : 1, ...(handle === null ? [] : [tag(code, handle)]))
  replaceDxfRecord(doc, r, groups.some(g => g.code === 100 && g.value === 'AcDbEntity') ? replaceGraphics({ ...r, groups }, null) : groups)
}
