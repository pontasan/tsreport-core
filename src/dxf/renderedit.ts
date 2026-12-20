import type { DxfDocument } from './groups.js'
import { dxfRecords, dxfVersion, type DxfRecord } from './document.js'
import { dxfHandles } from './sections.js'
import { objectId, recordId, objectOwner } from './namedobjects.js'
import { dxfDictionaryIndex, dxfDictionaryEntry, planNamedBody, validRecord, registerData, removeLeaf } from './directories.js'
import { drawingEdit } from './drawing.js'
import { updatedObjectFields } from './objects.js'
import { viewClasses, changeAppearanceLink } from './appearance.js'
import { isBackground, isRenderObject, dxfRenderObject, dxfRenderObjectFields, type DxfRenderObject } from './renderobjects.js'
import type { DxfRapidPreset, DxfRayTracePreset } from './renderpresets.js'

export interface DxfRenderEntry {
  record: DxfRecord
  handle: string
  path?: string[]
  data: DxfRenderObject
}
export interface DxfRenderLink {
  source: DxfRecord
  handle: string
  code: 332 | 340
  target?: DxfRecord
  kind: 'background' | 'sun'
  status: 'ok' | 'missing' | 'wrongType' | 'null' | 'cycle'
}

/** Follow the actual owner dictionaries. The active copy and a named preset may have identical names. */
export function dxfRenderEntries(doc: DxfDocument): DxfRenderEntry[] {
  const index = dxfDictionaryIndex(doc)
  const parents = new Map<string, { parent: string; key: string }>()
  const shared = new Set<string>()
  for (const [parent, d] of index.directories) for (const entry of d.entries) {
    const id = objectId(entry.handle)
    if (parents.has(id)) shared.add(id)
    parents.set(id, { parent, key: entry.name })
  }
  function path(id: string) {
    const seen = new Set<string>(), names: string[] = []
    while (id !== index.root) {
      if (seen.has(id) || shared.has(id)) return
      seen.add(id)
      const row = parents.get(id), child = index.records.get(id)
      if (!row || !child || objectOwner(child) !== row.parent) return
      names.push(row.key)
      id = row.parent
    }
    return names.reverse()
  }
  const result: DxfRenderEntry[] = []
  for (const record of dxfRecords(doc, 'OBJECTS')) if (isRenderObject(record.type)) {
    const handle = recordId(record)
    result.push({ record, handle, path: path(handle), data: dxfRenderObject(record) })
  }
  return result
}

function targetInfo(v: DxfRenderObject) {
  if (v.type === 'RAPIDRTRENDERENVIRONMENT' || v.type === 'IBL_BACKGROUND') return { kind: 'background', handle: v.background } as const
  if (v.type === 'SKYLIGHT_BACKGROUND') return { kind: 'sun', handle: v.sun } as const
}

function linkStatus(handles: ReadonlyMap<string, DxfRecord>, handle: string, kind: DxfRenderLink['kind'], start?: string): DxfRenderLink['status'] {
  let id = objectId(handle)
  if (id === '0') return 'null'
  const seen = new Set<string>()
  if (start) seen.add(start)
  while (!seen.has(id)) {
    seen.add(id)
    const r = handles.get(id)
    if (!r) return 'missing'
    if (kind === 'sun') return r.type === 'SUN' ? 'ok' : 'wrongType'
    if (!isBackground(r.type)) return 'wrongType'
    if (r.type !== 'RAPIDRTRENDERENVIRONMENT' && r.type !== 'IBL_BACKGROUND') return 'ok'
    const next = targetInfo(dxfRenderObject(r))!
    id = objectId(next.handle)
    if (id === '0') return 'ok'
  }
  return 'cycle'
}

export function dxfRenderLinks(doc: DxfDocument, handles: ReadonlyMap<string, DxfRecord> = dxfHandles(doc)): DxfRenderLink[] {
  const result: DxfRenderLink[] = []
  function add(source: DxfRecord, handle: string, code: 332 | 340, kind: DxfRenderLink['kind']) {
    result.push({ source, handle, code, kind, target: handles.get(objectId(handle)), status: linkStatus(handles, handle, kind, recordId(source)) })
  }
  for (const source of handles.values()) {
    if (isBackground(source.type)) {
      const info = targetInfo(dxfRenderObject(source))
      if (info) add(source, info.handle, 340, info.kind)
    }
    const cls = viewClasses.get(source.type)
    if (!cls) continue
    let active = false, depth = 0
    for (const g of source.groups) {
      if (g.code === 1001) break
      if (g.code === 102) {
        if (String(g.value).startsWith('{')) depth++
        else if (String(g.value).endsWith('}')) depth--
      }
      if (depth) continue
      if (g.code === 100) active = g.value === cls
      if (active && g.code === 332) add(source, String(g.value), 332, 'background')
    }
  }
  return result
}

function requireTarget(doc: DxfDocument, v: DxfRenderObject, source?: string) {
  const info = targetInfo(v)
  if (!info || objectId(info.handle) === '0') return
  const status = linkStatus(dxfHandles(doc), info.handle, info.kind, source)
  if (status !== 'ok') throw new RangeError('Invalid DXF render target: ' + status)
}

function renderVersion(doc: DxfDocument, v: DxfRenderObject) {
  // Legacy ray tracing presets also occur as registered classes in AC1015 and AC1018.
  const min = v.type === 'MENTALRAYRENDERSETTINGS' ? 'AC1015' :
    v.type === 'RAPIDRTRENDERENVIRONMENT' || v.type === 'RAPIDRTRENDERSETTINGS' || v.type === 'IBL_BACKGROUND' ? 'AC1027' : 'AC1021'
  if (dxfVersion(doc) < min) throw new RangeError('DXF render registration requires ' + min)
}

/** Register at a supplied path in the named object dictionary. */
export function appendDxfRenderObject(doc: DxfDocument, path: readonly string[], value: DxfRenderObject): string {
  renderVersion(doc, value)
  requireTarget(doc, value)
  const { id, edit } = planNamedBody(doc, value.type, path, dxfRenderObjectFields(value))
  registerData(doc, edit, value)
  edit.commit(value.type, false)
  return id
}

export function setDxfRenderObject(doc: DxfDocument, r: DxfRecord, value: DxfRenderObject): void {
  validRecord(doc, r)
  if (r.type !== value.type) throw new RangeError('Mismatched DXF render object')
  const old = dxfRenderObject(r)
  if (targetInfo(old)?.handle !== targetInfo(value)?.handle) requireTarget(doc, value, recordId(r))
  const next = value.xdata === undefined && old.xdata ? { ...value, xdata: old.xdata } : value
  const groups = updatedObjectFields(r, dxfRenderObjectFields(old), dxfRenderObjectFields(next))
  const edit = drawingEdit(doc, dxfVersion(doc))
  edit.inserts.push({ at: r.start, end: r.end, groups })
  if (value.xdata?.length) registerData(doc, edit, value)
  edit.commitClasses(new Map())
}

/** Store a separate active copy. Keep the named preset and its dictionary entry unchanged. */
export function setDxfActiveRenderPreset(doc: DxfDocument, preset: DxfRapidPreset | DxfRayTracePreset): string {
  if (preset.type !== 'RAPIDRTRENDERSETTINGS' && preset.type !== 'MENTALRAYRENDERSETTINGS') throw new RangeError('Expected DXF renderer-specific preset')
  const path = [preset.type === 'RAPIDRTRENDERSETTINGS' ? 'ACAD_RENDER_ACTIVE_RAPIDRT_SETTINGS' : 'ACAD_RENDER_ACTIVE_SETTINGS']
  const index = dxfDictionaryIndex(doc)
  const current = dxfDictionaryEntry(index, path)
  if (current && objectOwner(current) !== index.root) throw new SyntaxError('Invalid DXF active preset owner')
  const value = { ...preset, xdata: preset.xdata ?? [] }
  if (!current) return appendDxfRenderObject(doc, path, value)
  setDxfRenderObject(doc, current, value)
  return recordId(current)
}

export function setDxfViewBackground(doc: DxfDocument, r: DxfRecord, handle: string | null): void {
  validRecord(doc, r)
  const cls = viewClasses.get(r.type)
  if (!cls || dxfVersion(doc) < 'AC1021') throw new RangeError('Expected DXF view with background support')
  if (handle !== null && linkStatus(dxfHandles(doc), handle, 'background') !== 'ok') throw new RangeError('Invalid DXF view background')
  changeAppearanceLink(doc, r, cls, 332, handle)
}

export function removeDxfRenderObject(doc: DxfDocument, r: DxfRecord): void {
  validRecord(doc, r)
  dxfRenderObject(r)
  removeLeaf(doc, r)
}
