import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfSections, dxfVersion, type DxfRecord } from './document.js'
import { dxfHandles } from './sections.js'
import { recordId, objectId, objectOwner } from './namedobjects.js'
import { dxfDictionaryIndex, dxfDictionaryEntry, planDictionaryEntry, validRecord, registerData } from './directories.js'
import { drawingEdit, planEntity } from './drawing.js'
import { replaceGraphics } from './proxygraphics.js'
import { updatedObjectFields } from './objects.js'
import { tag } from './fields.js'
import type { DxfEntity } from './entities.js'
import {
  dxfSectionPlane, dxfSectionManager, dxfSectionLine, dxfSectionSettings,
  dxfSectionPlaneFields, dxfSectionManagerFields, dxfSectionLineFields, dxfSectionSettingsFields,
  type DxfSectionPlane, type DxfSectionManager, type DxfSectionLine, type DxfSectionSettings
} from './cutplanes.js'

export interface DxfSectionEntry {
  record: DxfRecord
  plane: DxfSectionPlane
  settingsRecord: DxfRecord
  settings: DxfSectionSettings
}
export interface DxfSectionRegistry {
  manager?: DxfRecord
  data?: DxfSectionManager
  entries: DxfSectionEntry[]
}

const path = ['ACAD_SECTION_MANAGER']
function registry(doc: DxfDocument, index: ReturnType<typeof dxfDictionaryIndex>, handles: ReadonlyMap<string, DxfRecord>): DxfSectionRegistry {
  const manager = dxfDictionaryEntry(index, path)
  const entries: DxfSectionEntry[] = []
  const members = new Set<string>()
  if (manager && objectOwner(manager) !== index.root) throw new SyntaxError('Incorrect DXF section manager owner')
  const data = manager && dxfSectionManager(manager)
  for (const member of data?.members ?? []) {
    const id = objectId(member), record = handles.get(id)
    if (!record || record.type !== 'SECTIONOBJECT') throw new SyntaxError('Invalid DXF section member ' + id)
    const plane = dxfSectionPlane(record), settingsRecord = index.records.get(objectId(plane.settings))
    if (!settingsRecord || objectOwner(settingsRecord) !== id) throw new SyntaxError('Invalid DXF section settings owner')
    members.add(id)
    entries.push({ record, plane, settingsRecord, settings: dxfSectionSettings(settingsRecord) })
  }
  for (const [id, r] of handles) {
    if (r.type === 'SECTIONOBJECT' && !members.has(id)) throw new SyntaxError('Unregistered DXF section plane ' + id)
    if ((r.type === 'SECTION_MANAGER' || r.type === 'SECTIONMANAGER') && (!manager || manager.start !== r.start)) throw new SyntaxError('Unregistered DXF section manager')
  }
  return { manager, data, entries }
}

/** Resolve the named manager, its ordered member list, and each plane's owned settings. */
export function dxfSectionRegistry(doc: DxfDocument): DxfSectionRegistry {
  return registry(doc, dxfDictionaryIndex(doc), dxfHandles(doc))
}

function uniqueName(reg: DxfSectionRegistry, name: string, except?: DxfRecord) {
  if (reg.entries.some(e => e.record.start !== except?.start && e.plane.name.toUpperCase() === name.toUpperCase())) throw new RangeError('Duplicate DXF section name')
}
function targets(handles: ReadonlyMap<string, DxfRecord>, settings: DxfSectionSettings) {
  for (const g of settings.generations) {
    if ((g.options & 3) === 3 || ![0, 16, 32, 64].includes(g.options & 112)) throw new RangeError('Incompatible DXF section generation options')
    for (const id of g.sources) {
      const source = handles.get(objectId(id))
      if (!source?.groups.some(f => f.code === 100 && f.value === 'AcDbEntity')) throw new RangeError('Invalid DXF section source')
    }
    const block = objectId(g.destination)
    if (block !== '0' && handles.get(block)?.type !== 'BLOCK_RECORD') throw new RangeError('Invalid DXF section destination')
    if ((g.options & 3) === 2 && !g.sources.length) throw new RangeError('Missing DXF section selection')
    if ((g.options & 112) === 32 && block === '0') throw new RangeError('Missing DXF section destination block')
    if ((g.options & 112) === 64 && !g.file.trim()) throw new RangeError('Missing DXF section destination file')
  }
}

type Edit = ReturnType<typeof drawingEdit>
function change(edit: Edit, record: DxfRecord, before: DxfGroup[], after: DxfGroup[], clear: boolean) {
  const start = record.groups.findIndex(g => g.code === 100 && g.value === before[0]!.value)
  if (record.groups.slice(start).filter(g => g.code !== 999).length !== before.length) throw new SyntaxError('Unexpected DXF section extension')
  const groups = updatedObjectFields(record, before, after)
  edit.inserts.push({ at: record.start, end: record.end, groups: clear ? replaceGraphics({ ...record, groups }, null) : groups })
}
function updateManager(edit: Edit, manager: DxfRecord, data: DxfSectionManager, members: readonly string[]) {
  change(edit, manager, dxfSectionManagerFields(data), dxfSectionManagerFields({ ...data, fullUpdate: true, members }), false)
}

/** Assign both handles and register the plane and its settings in one edit. */
export function appendDxfSectionPlane(doc: DxfDocument, plane: Omit<DxfSectionPlane, 'settings'>, settings: DxfSectionSettings,
  appearance: Pick<DxfEntity, 'layer' | 'lineType' | 'color' | 'trueColor' | 'lineWeight' | 'material' | 'entityVisualStyle'> = {}): string {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1021') throw new RangeError('DXF section planes require AC1021')
  const objects = dxfSections(doc).find(s => s.name === 'OBJECTS')
  if (!objects) throw new RangeError('Missing DXF OBJECTS section')
  const index = dxfDictionaryIndex(doc), handles = dxfHandles(doc)
  const reg = registry(doc, index, handles)
  uniqueName(reg, plane.name)
  targets(handles, settings)
  const edit = drawingEdit(doc, version), id = edit.handle()
  const { layer, lineType, color, trueColor, lineWeight, material, entityVisualStyle } = appearance
  const fields = dxfSectionPlaneFields({ ...plane, settings: id })
  const { first } = planEntity(doc, { layer, lineType, color, trueColor, lineWeight, material, entityVisualStyle, type: 'CUSTOM', name: 'SECTIONOBJECT', fields }, version, edit, 'model', settings.xdata)
  const classes = new Map([['SECTIONOBJECT', 1], ['SECTION_SETTINGS', 1]])
  const groups = [tag(0, 'SECTION_SETTINGS'), tag(5, id), tag(330, first)].concat(dxfSectionSettingsFields(settings))
  if (reg.manager) {
    updateManager(edit, reg.manager, reg.data!, [...reg.data!.members, first])
  } else {
    const manager = edit.handle()
    const parent = planDictionaryEntry(doc, edit, groups, index, path, manager, version)
    groups.push(tag(0, 'SECTION_MANAGER'), tag(5, manager), tag(102, '{ACAD_REACTORS'), tag(330, parent), tag(102, '}'), tag(330, parent),
      ...dxfSectionManagerFields({ fullUpdate: false, members: [first] }))
    classes.set('SECTION_MANAGER', 1)
  }
  edit.inserts.push({ at: objects.end, groups })
  edit.commitClasses(classes, 'SECTIONOBJECT')
  return first
}

/** A settings edit may change the cached graphics even when all vertices are unchanged. */
export function setDxfSectionPlane(doc: DxfDocument, r: DxfRecord, plane: DxfSectionPlane, settings?: DxfSectionSettings): void {
  validRecord(doc, r)
  const handles = dxfHandles(doc), reg = registry(doc, dxfDictionaryIndex(doc), handles)
  const entry = reg.entries.find(e => e.record.start === r.start)
  if (!entry || objectId(plane.settings) !== objectId(entry.plane.settings)) throw new RangeError('Invalid DXF section settings link')
  uniqueName(reg, plane.name, r)
  const edit = drawingEdit(doc, dxfVersion(doc))
  change(edit, r, dxfSectionPlaneFields(entry.plane), dxfSectionPlaneFields({ ...plane, xdata: plane.xdata ?? entry.plane.xdata }), true)
  if (settings) {
    targets(handles, settings)
    change(edit, entry.settingsRecord, dxfSectionSettingsFields(entry.settings),
      dxfSectionSettingsFields({ ...settings, xdata: settings.xdata ?? entry.settings.xdata }), false)
  }
  updateManager(edit, reg.manager!, reg.data!, reg.data!.members)
  registerData(doc, edit, { xdata: [...plane.xdata ?? [], ...settings?.xdata ?? []] })
  edit.commitClasses(new Map())
}

export function setDxfSectionLine(doc: DxfDocument, r: DxfRecord, value: DxfSectionLine): void {
  validRecord(doc, r)
  const prev = dxfSectionLine(r)
  const edit = drawingEdit(doc, dxfVersion(doc))
  change(edit, r, dxfSectionLineFields(prev), dxfSectionLineFields({ ...value, xdata: value.xdata ?? prev.xdata }), true)
  registerData(doc, edit, value)
  edit.commitClasses(new Map())
}
