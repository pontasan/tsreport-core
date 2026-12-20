import type { DxfRenderObject } from './renderobjects.js'
import { reactors } from './reactors.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfSections, dxfVersion, dxfValue, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfHandles, dxfTables, type DxfExtendedData } from './sections.js'
import { drawingEdit } from './drawing.js'
import { tag } from './fields.js'
import { dxfObjectLinks, objectId, recordId, objectOwner, extensionId, dictionaryKey, dxfNamedObject, dxfNamedObjectGroups, type DxfNamedData, type DxfDictionaryData, type DxfSortTable, type DxfEntityGroup } from './namedobjects.js'

export interface DxfDictionaryIndex {
  root?: string
  records: Map<string, DxfRecord>
  directories: Map<string, DxfDictionaryData>
  issues: { kind: 'missing' | 'owner' | 'multiple' | 'cycle' | 'default' | 'root'; dictionary: string; target?: string }[]
}

export function dxfDictionaryIndex(doc: DxfDocument): DxfDictionaryIndex {
  const records = new Map<string, DxfRecord>(), directories = new Map<string, DxfDictionaryData>()
  const issues: DxfDictionaryIndex['issues'] = []
  const all = dxfRecords(doc, 'OBJECTS')
  for (const r of all) {
    if (dxfValue(r, 5) === undefined) continue
    const id = recordId(r)
    if (records.has(id)) throw new SyntaxError('Duplicate DXF object handle ' + id)
    records.set(id, r)
    if (r.type === 'DICTIONARY' || r.type === 'ACDBDICTIONARYWDFLT') {
      const d = dxfNamedObject(r).data
      if (d.type === 'DICTIONARY' || d.type === 'ACDBDICTIONARYWDFLT') directories.set(id, d)
    }
  }
  const root = all[0]?.type === 'DICTIONARY' ? recordId(all[0]) : undefined
  if (all.length && !root) issues.push({ kind: 'root', dictionary: '' })
  const parents = new Map<string, string>()
  for (const [dictionary, d] of directories) {
    const defaultId = d.type === 'ACDBDICTIONARYWDFLT' ? objectId(d.defaultHandle) : '0'
    let found = defaultId === '0'
    for (const entry of d.entries) {
      const target = objectId(entry.handle), r = records.get(target)
      if (target === defaultId) found = true
      if (!r) issues.push({ kind: 'missing', dictionary, target })
      else {
        const owner = objectOwner(r)
        if (owner && owner !== dictionary) issues.push({ kind: 'owner', dictionary, target })
      }
      if (parents.has(target)) issues.push({ kind: 'multiple', dictionary, target })
      parents.set(target, dictionary)
    }
    if (!found) issues.push({ kind: 'default', dictionary, target: defaultId })
  }
  const visited = new Set<string>()
  for (const id of directories.keys()) {
    if (visited.has(id)) continue
    const path = new Set<string>()
    let key: string | undefined = id
    while (key && !visited.has(key)) {
      visited.add(key)
      path.add(key)
      key = parents.get(key)
    }
    if (key && path.has(key)) issues.push({ kind: 'cycle', dictionary: key })
  }
  return { root, records, directories, issues }
}

function lookup(dir: DxfDictionaryData, name: string) {
  const key = dictionaryKey(name)
  return dir.entries.find(e => dictionaryKey(e.name) === key)
}

export function dxfDictionaryEntry(index: DxfDictionaryIndex, path: readonly string[], base = index.root): DxfRecord | undefined {
  if (!base) return
  let id = objectId(base)
  for (const name of path) {
    const d = index.directories.get(id)
    if (!d) throw new RangeError('Expected DXF dictionary ' + id)
    const e = lookup(d, name)
    if (!e) return
    id = objectId(e.handle)
    if (!index.records.has(id)) throw new SyntaxError('Dangling DXF dictionary entry ' + name)
  }
  return index.records.get(id)
}

export function dxfRedrawOrder(table: DxfSortTable, records: readonly DxfRecord[]): DxfRecord[] {
  const keys = new Map<string, bigint>()
  for (const e of table.entries) {
    const id = objectId(e.entity)
    if (id === '0') continue
    if (keys.has(id)) throw new RangeError('Duplicate DXF draw-order entry ' + id)
    const sort = BigInt('0x' + objectId(e.sort))
    keys.set(id, sort === 0n ? 1n << 64n : sort)
  }
  const owner = objectId(table.block)
  return records.map(r => {
    if (objectOwner(r) !== owner) throw new RangeError('DXF draw-order block mismatch')
    const id = recordId(r)
    return { r, key: keys.get(id) ?? BigInt('0x' + id) }
  }).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0).map(e => e.r)
}

type Edit = ReturnType<typeof drawingEdit>
export function validRecord(doc: DxfDocument, r: DxfRecord) {
  if (doc.groups[r.end]?.code !== 0 || r.end - r.start !== r.groups.length || r.groups.some((g, i) => g !== doc.groups[r.start + i])) throw new RangeError('Stale DXF record')
}

function replacement(r: DxfRecord, data: DxfNamedData, version: string) {
  const obj = dxfNamedObject(r, version)
  if (data.type !== obj.data.type) throw new RangeError('DXF dictionary object type mismatch')
  const fields = dxfNamedObjectGroups({ ...obj, data }, version)
  for (const g of r.groups) if (g.code === 999) fields.push(g)
  return fields
}

export function renameDxfDictionaryEntry(doc: DxfDocument, r: DxfRecord, oldName: string, newName: string): void {
  const d = dxfNamedObject(r).data
  if (d.type !== 'DICTIONARY' && d.type !== 'ACDBDICTIONARYWDFLT') throw new RangeError('Expected DXF dictionary')
  const entry = lookup(d, oldName)
  if (!entry) throw new RangeError('Missing DXF dictionary key ' + oldName)
  const conflict = lookup(d, newName)
  if (conflict && conflict !== entry) throw new RangeError('Duplicate DXF dictionary key ' + newName)
  validRecord(doc, r)
  r.groups.find(g => g.code === 3 && g.value === entry.name)!.value = newName
}

export function setDxfDictionaryDefault(doc: DxfDocument, r: DxfRecord, name: string | null): void {
  const d = dxfNamedObject(r).data
  if (d.type !== 'ACDBDICTIONARYWDFLT') throw new RangeError('Expected DXF dictionary with default')
  const entry = name === null ? undefined : lookup(d, name)
  if (name !== null && !entry) throw new RangeError('Missing DXF default entry')
  validRecord(doc, r)
  r.groups.find(g => g.code === 340)!.value = entry?.handle ?? '0'
}

function memberRecord(index: Map<string, DxfRecord>, id: string) {
  const r = index.get(objectId(id))
  if (!r || !r.groups.some(g => g.code === 100 && g.value === 'AcDbEntity')) throw new RangeError('Missing DXF group member ' + id)
  return r
}

function changeMembers(edit: Edit, handles: Map<string, DxfRecord>, id: string, previous: readonly string[], members: readonly string[]) {
  const old = new Set(previous.map(objectId)), next = new Set(members.map(objectId))
  if (next.size !== members.length) throw new RangeError('Duplicate DXF group member')
  for (const key of next) {
    const r = memberRecord(handles, key)
    if (!old.has(key)) reactors(edit, r, id, true)
  }
  for (const key of old) if (!next.has(key)) reactors(edit, memberRecord(handles, key), id, false)
}

function validateSort(table: DxfSortTable, handles: Map<string, DxfRecord>) {
  const block = objectId(table.block)
  if (handles.get(block)?.type !== 'BLOCK_RECORD') throw new RangeError('Missing DXF sort block')
  const seen = new Set<string>()
  for (const e of table.entries) {
    const id = objectId(e.entity)
    if (id === '0') continue
    if (seen.has(id) || objectOwner(memberRecord(handles, id)) !== block) throw new RangeError('Invalid DXF draw-order entity ' + id)
    seen.add(id)
  }
}

export function setDxfNamedData(doc: DxfDocument, r: DxfRecord, data: Exclude<DxfNamedData, DxfDictionaryData>): void {
  validRecord(doc, r)
  const version = dxfVersion(doc)
  const groups = replacement(r, data, version)
  if (data.type === 'GROUP') {
    const before = dxfNamedObject(r).data as DxfEntityGroup
    const edit = drawingEdit(doc, version)
    changeMembers(edit, dxfHandles(doc), recordId(r), before.members, data.members)
    edit.inserts.push({ at: r.start, end: r.end, groups })
    edit.commitClasses(new Map())
    return
  }
  if (data.type === 'SORTENTSTABLE') {
    const previous = dxfNamedObject(r).data as DxfSortTable
    if (objectId(previous.block) !== objectId(data.block)) throw new RangeError('Cannot reassign a DXF sort block')
    validateSort(data, dxfHandles(doc))
  }
  replaceDxfRecord(doc, r, groups)
}


function addEntry(edit: Edit, r: DxfRecord, name: string, handle: string, hard: boolean) {
  const end = r.groups.findIndex(g => g.code === 1001 || (g.code === 100 && g.value === 'AcDbDictionaryWithDefault'))
  edit.inserts.push({ at: end < 0 ? r.end : r.start + end, groups: [tag(3, name), tag(hard ? 360 : 350, handle)] })
}

function addRecord(out: DxfGroup[], data: DxfNamedData, handle: string, owner: string, version: string, reactor = true) {
  const groups = dxfNamedObjectGroups({ data, handle, owner, reactors: reactor ? [owner] : undefined }, version)
  for (const g of groups) out.push(g)
}

export function planDictionaryEntry(doc: DxfDocument, edit: Edit, groups: DxfGroup[], index: DxfDictionaryIndex,
  path: readonly string[], id: string, version: string, owner?: DxfRecord): string {
  if (!index.root) throw new RangeError('Missing DXF root dictionary')
  let parent = index.root
  if (owner) {
    validRecord(doc, owner)
    const extension = extensionId(owner)
    if (extension) {
      parent = extension
      const directory = index.records.get(parent)
      if (!directory || objectOwner(directory) !== recordId(owner)) throw new SyntaxError('Invalid DXF extension dictionary')
    } else {
      parent = edit.handle()
      const at = owner.groups.findIndex(g => g.code === (owner.type === 'DIMSTYLE' ? 105 : 5))
      const sourceId = recordId(owner)
      edit.inserts.push({ at: owner.start + at + 1, groups: [tag(102, '{ACAD_XDICTIONARY'), tag(360, parent), tag(102, '}')] })
      addRecord(groups, { type: 'DICTIONARY', entries: [], hardOwner: true, cloning: 1 }, parent, sourceId, version, false)
    }
  }
  for (const [i, name] of path.entries()) {
    const last = i === path.length - 1
    const directory = index.directories.get(parent)
    const record = index.records.get(parent)
    if (record && !directory) throw new RangeError('Not a DXF dictionary ' + parent)
    const entry = directory && lookup(directory, name)
    if (entry) {
      if (last) throw new RangeError('Duplicate DXF dictionary key ' + name)
      parent = objectId(entry.handle)
      if (!index.directories.has(parent)) throw new RangeError('Invalid DXF dictionary path ' + name)
      continue
    }
    const target = last ? id : edit.handle()
    const hard = directory ? !!directory.hardOwner : !!owner
    if (record) addEntry(edit, record, name, target, hard)
    else groups.push(tag(3, name), tag(hard ? 360 : 350, target))
    if (!last) {
      addRecord(groups, { type: 'DICTIONARY', entries: [], hardOwner: hard, cloning: 1 }, target, parent, version)
      parent = target
    }
  }
  return parent
}

/** Add a named object. Create missing intermediate dictionaries in the same transaction. */
export function appendDxfNamedObject(doc: DxfDocument, path: readonly string[], data: DxfNamedData, owner?: DxfRecord): string {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1012') throw new RangeError('DXF named objects require AC1012')
  if (!path.length) throw new RangeError('Missing DXF dictionary path')
  const keys = path.map(dictionaryKey)
  if (data.type === 'GROUP' && (owner || keys.length !== 2 || keys[0] !== 'ACAD_GROUP')) throw new RangeError('DXF group requires ACAD_GROUP')
  if (data.type === 'DICTIONARYVAR' && (owner || keys.length !== 2 || keys[0] !== 'ACDBVARIABLEDICTIONARY')) throw new RangeError('DXF variable requires ACDBVARIABLEDICTIONARY')
  if ((data.type === 'DICTIONARY' || data.type === 'ACDBDICTIONARYWDFLT') &&
    (data.entries.length || (data.type === 'ACDBDICTIONARYWDFLT' && objectId(data.defaultHandle) !== '0'))) throw new RangeError('New DXF dictionary must be empty')
  const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
  const index = dxfDictionaryIndex(doc)
  if (!section || !index.root) throw new RangeError('Missing DXF root dictionary')
  const edit = drawingEdit(doc, version), groups: DxfGroup[] = []
  const id = edit.handle()
  if (data.type === 'GROUP') changeMembers(edit, dxfHandles(doc), id, [], data.members)
  if (data.type === 'SORTENTSTABLE') {
    const handles = dxfHandles(doc)
    validateSort(data, handles)
    const block = handles.get(objectId(data.block))!
    if (owner) validRecord(doc, owner)
    if ((owner && owner.start !== block.start) || keys.length !== 1 || keys[0] !== 'ACAD_SORTENTS') throw new RangeError('Expected ACAD_SORTENTS on the DXF sort block')
    owner = block
  }
  const parent = planDictionaryEntry(doc, edit, groups, index, path, id, version, owner)
  addRecord(groups, data, id, parent, version)
  edit.inserts.push({ at: section.end, groups })
  edit.commit(data.type, false)
  return id
}

function removeEntry(edit: Edit, r: DxfRecord, key: string) {
  const start = r.groups.findIndex(g => g.code === 3 && g.value === key)
  const next = r.groups.findIndex((g, i) => i > start && g.code !== 999)
  if (start < 0 || next < 0 || ![350, 360].includes(r.groups[next]!.code)) throw new RangeError('Missing DXF dictionary entry')
  edit.inserts.push({ at: r.start + start, end: r.start + next + 1, groups: r.groups.slice(start + 1, next) })
}

/** Delete one unreferenced leaf or empty dictionary. External references must be resolved first. */
export function removeDxfNamedObject(doc: DxfDocument, r: DxfRecord): void {
  validRecord(doc, r)
  const version = dxfVersion(doc)
  const obj = dxfNamedObject(r, version)
  const d = obj.data
  if ((d.type === 'DICTIONARY' || d.type === 'ACDBDICTIONARYWDFLT') && d.entries.length) throw new RangeError('Nonempty DXF dictionary')
  removeLeaf(doc, r, d.type === 'GROUP' ? d.members : undefined)
}

export function removeLeaf(doc: DxfDocument, r: DxfRecord, members?: readonly string[]) {
  const version = dxfVersion(doc), parent = objectOwner(r), id = recordId(r)
  if (!parent || parent === '0' || extensionId(r)) throw new RangeError('Cannot remove DXF root or extended object')
  const index = dxfDictionaryIndex(doc)
  const directory = index.directories.get(parent)
  const entries = directory?.entries.filter(e => objectId(e.handle) === id)
  if (!entries || entries.length !== 1) throw new RangeError('Missing unique DXF dictionary owner')
  if (directory?.type === 'ACDBDICTIONARYWDFLT' && objectId(directory.defaultHandle) === id) throw new RangeError('Cannot remove the DXF dictionary default')
  const edit = drawingEdit(doc, version)
  removeEntry(edit, index.records.get(parent)!, entries[0]!.name)
  if (members) changeMembers(edit, dxfHandles(doc), id, members, [])
  edit.inserts.push({ at: r.start, end: r.end, groups: [] })
  const removed = edit.inserts.slice().sort((a, b) => a.at - b.at)
  let j = 0
  for (let i = 0; i < doc.groups.length; i++) {
    if (i === removed[j]?.at) { i = removed[j++]!.end! - 1; continue }
    const g = doc.groups[i]!
    if ((g.code >= 330 && g.code <= 369 || g.code >= 390 && g.code <= 399 || g.code === 480 || g.code === 481 || g.code === 1005) &&
      typeof g.value === 'string' && /^[a-f0-9]{1,16}$/i.test(g.value) && objectId(g.value) === id) throw new RangeError('DXF object is still referenced')
  }
  const cls = dxfRecords(doc, 'CLASSES').find(c => String(dxfValue(c, 1)).toUpperCase() === r.type)
  const count = cls?.groups.find(g => g.code === 91)
  if (count && typeof count.value === 'number' && count.value > 0) edit.counts.push([count, count.value - 1])
  edit.commitClasses(new Map())
}

export interface DxfDisplayLinks {
  groups: Map<string, DxfEntityGroup>
  orders: Map<string, DxfSortTable>
  issues: { kind: 'member' | 'reactor' | 'block' | 'sort' | 'null' | 'duplicate'; handle: string; target: string }[]
}

/** Diagnose dangling group members and sort handles separately from raw decoding. */
export function dxfDisplayLinks(doc: DxfDocument): DxfDisplayLinks {
  const records = dxfRecords(doc, 'OBJECTS').filter(r => r.type === 'GROUP' || r.type === 'SORTENTSTABLE')
  const groups = new Map<string, DxfEntityGroup>(), orders = new Map<string, DxfSortTable>()
  const issues: DxfDisplayLinks['issues'] = []
  if (!records.length) return { groups, orders, issues }
  const handles = dxfHandles(doc)
  for (const r of records) {
    const handle = recordId(r)
    const d = dxfNamedObject(r).data
    const seen = new Set<string>()
    if (d.type === 'GROUP') {
      groups.set(handle, d)
      for (const member of d.members) {
        const target = objectId(member), entity = handles.get(target)
        if (seen.has(target)) issues.push({ kind: 'duplicate', handle, target })
        seen.add(target)
        if (!entity || !entity.groups.some(g => g.code === 100 && g.value === 'AcDbEntity')) issues.push({ kind: 'member', handle, target })
        else if (!dxfObjectLinks(entity).reactors.includes(handle)) issues.push({ kind: 'reactor', handle, target })
      }
    } else if (d.type === 'SORTENTSTABLE') {
      orders.set(handle, d)
      const block = objectId(d.block)
      const owner = handles.get(block)
      if (owner?.type !== 'BLOCK_RECORD' || extensionId(owner) !== objectOwner(r)) issues.push({ kind: 'block', handle, target: block })
      for (const pair of d.entries) {
        const target = objectId(pair.entity), entity = handles.get(target)
        if (target === '0') { issues.push({ kind: 'null', handle, target }); continue }
        if (seen.has(target)) issues.push({ kind: 'duplicate', handle, target })
        seen.add(target)
        if (!entity || objectOwner(entity) !== block) issues.push({ kind: 'sort', handle, target })
      }
    }
  }
  return { groups, orders, issues }
}

export function planNamedBody(doc: DxfDocument, type: 'DIMASSOC' | 'MLEADERSTYLE' | 'LIGHTLIST' | 'SUNSTUDY' | 'MATERIAL' | 'VISUALSTYLE' | 'ACAD_PROXY_OBJECT' | 'VBA_PROJECT' | 'LAYER_INDEX' | 'LAYER_FILTER' | 'GEODATA' | DxfRenderObject['type'], path: readonly string[], body: readonly DxfGroup[], owner?: DxfRecord) {
  const version = dxfVersion(doc)
  const minimum = type === 'ACAD_PROXY_OBJECT' ? 'AC1012' : type === 'GEODATA' ? 'AC1021' : 'AC1015'
  if (!path.length) throw new RangeError('Missing DXF dictionary path')
  path.forEach(dictionaryKey)
  if (!/^AC\d{4}$/.test(version) || version < minimum) throw new RangeError('DXF object registration requires ' + minimum)
  const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
  if (!section) throw new SyntaxError('Missing DXF OBJECTS section')
  const index = dxfDictionaryIndex(doc), edit = drawingEdit(doc, version)
  const groups: DxfGroup[] = [], id = edit.handle()
  const parent = planDictionaryEntry(doc, edit, groups, index, path, id, version, owner)
  groups.push(tag(0, type), tag(5, id), tag(102, '{ACAD_REACTORS'), tag(330, parent), tag(102, '}'), tag(330, parent))
  for (const g of body) groups.push(g)
  edit.inserts.push({ at: section.end, groups })
  return { id, edit, groups }
}

export function registerData(doc: DxfDocument, edit: Edit, s: { xdata?: readonly DxfExtendedData[] }) {
  if (!s.xdata?.length) return
  const table = dxfTables(doc).find(t => t.name === 'APPID')
  if (!table) throw new SyntaxError('Missing DXF application table')
  const existing = new Set(table.records.map(r => String(dxfValue(r, 2)).toUpperCase()))
  const groups: DxfGroup[] = []
  for (const x of s.xdata) {
    const key = x.application.toUpperCase()
    if (existing.has(key)) continue
    existing.add(key)
    groups.push(tag(0, 'APPID'), tag(5, edit.handle()), tag(330, recordId(table.header)), tag(100, 'AcDbSymbolTableRecord'),
      tag(100, 'AcDbRegAppTableRecord'), tag(2, x.application), tag(70, 0))
  }
  if (!groups.length) return
  const count = table.header.groups.find(g => g.code === 70)
  if (count && typeof count.value === 'number' && count.value < existing.size) edit.counts.push([count, existing.size])
  edit.inserts.push({ at: table.end.start, groups })
}
