import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, dxfSections, type DxfRecord } from './document.js'
import { dictionaryKey, objectId, objectOwner, recordId } from './namedobjects.js'
import { planNamedBody, registerData, validRecord } from './directories.js'
import { dxfClassGroups, dxfClasses, type DxfClass } from './classes.js'
import { dxfProxyFields, dxfProxy, dxfProxyReferences, proxySourceClass, type DxfProxy, type DxfProxyReference } from './proxy.js'
import { drawingEdit } from './drawing.js'
import { tag } from './fields.js'

/** Append without renumbering existing proxy class IDs. */
export function appendDxfProxyClass(doc: DxfDocument, entry: DxfClass): number {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1012') throw new RangeError('DXF classes require AC1012')
  const classes = dxfClasses(doc)
  if (!entry.name || classes.some(c => c.name === entry.name)) throw new RangeError('Empty or duplicate DXF proxy class')
  if (entry.instances !== undefined && (entry.instances !== 0 || version < 'AC1018')) throw new RangeError('Invalid new DXF proxy instance count')
  const fields = dxfClassGroups(version >= 'AC1018' ? { ...entry, instances: 0 } : entry)
  const sections = dxfSections(doc)
  const section = sections.find(s => s.name === 'CLASSES')
  if (section) doc.groups.splice(section.end, 0, ...fields)
  else {
    const at = sections.find(s => s.name !== 'HEADER')?.start ?? sections[0]!.end + 1
    doc.groups.splice(at, 0, tag(0, 'SECTION'), tag(2, 'CLASSES'), ...fields, tag(0, 'ENDSEC'))
  }
  return classes.length + 500
}

export function appendDxfProxyObject(doc: DxfDocument, path: readonly string[], v: DxfProxy, owner?: DxfRecord): string {
  if (v.type !== 'ACAD_PROXY_OBJECT') throw new RangeError('Expected DXF proxy object')
  if (!path.length) throw new RangeError('Missing DXF proxy dictionary key')
  for (const key of path) dictionaryKey(key)
  const cls = proxySourceClass(v, dxfClasses(doc))
  const { id, edit } = planNamedBody(doc, v.type, path, dxfProxyFields(v), owner)
  registerData(doc, edit, v)
  edit.commit(cls.name, false)
  return id
}

export function setDxfProxy(doc: DxfDocument, r: DxfRecord, v: DxfProxy): void {
  validRecord(doc, r)
  const original = dxfProxy(r)
  if (original.type !== v.type || original.classId !== v.classId) throw new RangeError('Changing DXF proxy class requires a new record')
  proxySourceClass(v, dxfClasses(doc))
  const i = r.groups.findIndex(g => g.code === 100 && (g.value === 'AcDbProxyObject' || g.value === 'AcDbProxyEntity' || g.value === 'AcDbZombieObject' || g.value === 'AcDbZombieEntity'))
  const edit = drawingEdit(doc, dxfVersion(doc))
  const groups: DxfGroup[] = r.groups.slice(0, i)
  for (const field of dxfProxyFields(v)) groups.push(field)
  let embedded = false
  for (let j = i + 1; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 100) embedded = true
    if (g.code === 1001 && v.xdata === undefined) {
      for (let k = j; k < r.groups.length; k++)groups.push(r.groups[k]!)
      break
    }
    if (g.code === 1001) embedded = false
    if (!embedded && g.code === 999) groups.push(g)
  }
  edit.inserts.push({ at: r.start, end: r.end, groups })
  registerData(doc, edit, v)
  edit.commitClasses(new Map())
}

export interface DxfProxyLink extends DxfProxyReference {
  kind: 'softPointer' | 'hardPointer' | 'softOwner' | 'hardOwner'
  status: 'ok' | 'null' | 'missing' | 'ownerMismatch'
  target?: DxfRecord
}

export function dxfProxyLinks(r: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfProxyLink[] {
  const id = recordId(r)
  const rows: DxfProxyLink[] = []
  for (const ref of dxfProxyReferences(dxfProxy(r))) {
    const key = objectId(ref.handle)
    const kind = ref.code === 330 ? 'softPointer' : ref.code === 340 ? 'hardPointer' : ref.code === 350 ? 'softOwner' : 'hardOwner'
    const target = key === '0' ? undefined : index.get(key)
    const status = key === '0' ? 'null' : !target ? 'missing' : ref.code >= 350 && objectOwner(target) !== id ? 'ownerMismatch' : 'ok'
    rows.push({ ...ref, kind, status, target })
  }
  return rows
}
