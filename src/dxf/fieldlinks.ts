import { objectId as fieldId, recordId, objectOwner as fieldOwner, extensionId } from './namedobjects.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfVersion, replaceDxfRecord, type DxfRecord } from './document.js'
import { dxfHandles, dxfDictionary } from './sections.js'
import { dxfField, dxfFieldList, updatedField, type DxfField, type DxfFieldList, type DxfFieldValue } from './fielddata.js'
import { dxfText, mtext } from './entities.js'
import { tag } from './fields.js'

export type DxfFieldTree = Omit<DxfField, 'children'> & { children: readonly DxfFieldTree[] }
export interface DxfFieldBinding {
  owner: DxfRecord
  key: string
  handle: string
}
export interface DxfFieldIndex {
  fields: Map<string, DxfField>
  lists: Map<string, DxfFieldList>
  bindings: DxfFieldBinding[]
  issues: { kind: 'count' | 'missing' | 'duplicate' | 'unlisted' | 'owner' | 'cycle' | 'object' | 'registry'; handle: string; target?: string }[]
}
export interface DxfFieldResult {
  cache: DxfFieldValue
  formatted: string
  status: number
  errorCode: number
  errorMessage: string
}

export function dxfFieldIndex(doc: DxfDocument): DxfFieldIndex {
  return indexFields(dxfHandles(doc), dxfRecords(doc, 'OBJECTS'))
}

export function indexFields(index: Map<string, DxfRecord>, records: DxfRecord[]): DxfFieldIndex {
  const fields = new Map<string, DxfField>(), lists = new Map<string, DxfFieldList>()
  const issues: DxfFieldIndex['issues'] = [], bindings: DxfFieldBinding[] = []
  for (const r of records) {
    if (r.type === 'FIELD' || r.type === 'ACAD_FIELD') fields.set(recordId(r), dxfField(r))
    if (r.type === 'FIELDLIST') lists.set(recordId(r), dxfFieldList(r))
  }
  const root = records[0]
  const registry = root?.type === 'DICTIONARY' ? dxfDictionary(root).get('ACAD_FIELDLIST') : undefined
  const registryId = registry && fieldId(registry)
  if (registryId && !lists.has(registryId)) issues.push({ kind: 'registry', handle: registryId })
  const listed = new Set<string>()
  for (const [handle, list] of lists) {
    if (registryId !== handle || !root || fieldOwner(index.get(handle)!) !== recordId(root)) issues.push({ kind: 'registry', handle })
    if (list.declaredCount !== list.handles.length) issues.push({ kind: 'count', handle })
    for (const ref of list.handles) {
      const target = fieldId(ref)
      if (!fields.has(target)) issues.push({ kind: 'missing', handle, target })
      if (listed.has(target)) issues.push({ kind: 'duplicate', handle, target })
      listed.add(target)
    }
  }
  const parent = new Map<string, string>()
  for (const [handle, field] of fields) {
    if (!listed.has(handle)) issues.push({ kind: 'unlisted', handle })
    for (const ref of field.objects) {
      const target = fieldId(ref)
      if (!index.has(target)) issues.push({ kind: 'object', handle, target })
    }
    for (const ref of field.children) {
      const target = fieldId(ref)
      if (!fields.has(target)) { issues.push({ kind: 'missing', handle, target }); continue }
      if (parent.has(target)) issues.push({ kind: 'duplicate', handle, target })
      parent.set(target, handle)
      if (fieldOwner(index.get(target)!) !== handle) issues.push({ kind: 'owner', handle, target })
    }
  }
  const visited = new Set<string>()
  for (const handle of fields.keys()) {
    if (parent.has(handle)) {
      if (visited.has(handle)) continue
      const path = new Set<string>()
      let id: string | undefined = handle
      while (id && !visited.has(id)) {
        path.add(id)
        visited.add(id)
        id = parent.get(id)
      }
      if (id && path.has(id)) issues.push({ kind: 'cycle', handle: id })
      continue
    }
    const dict = index.get(fieldOwner(index.get(handle)!))
    const ext = dict && index.get(fieldOwner(dict))
    const owner = ext && index.get(fieldOwner(ext))
    if (dict?.type === 'DICTIONARY' && ext?.type === 'DICTIONARY' && owner && extensionId(owner) === recordId(ext)) {
      const directory = dxfDictionary(ext).get('ACAD_FIELD')
      const entry = [...dxfDictionary(dict)].find(([, id]) => fieldId(id) === handle)
      if (directory && fieldId(directory) === recordId(dict) && entry) {
        bindings.push({ owner, key: entry[0], handle })
        continue
      }
    }
    issues.push({ kind: 'owner', handle })
  }
  return { fields, lists, bindings, issues }
}

export function dxfFieldTree(index: DxfFieldIndex, handle: string): DxfFieldTree {
  const nodes = new Map<string, DxfFieldTree>()
  const queue = [fieldId(handle)]
  for (const id of queue) {
    if (nodes.has(id)) throw new SyntaxError('Repeated or cyclic DXF child field')
    const field = index.fields.get(id)
    if (!field) throw new SyntaxError('Missing DXF field ' + id)
    nodes.set(id, { ...field, children: [] })
    for (const child of field.children) queue.push(fieldId(child))
  }
  for (const [id, node] of nodes) node.children = index.fields.get(id)!.children.map(child => nodes.get(fieldId(child))!)
  return nodes.get(queue[0]!)!
}

export function fieldNodes(tree: DxfFieldTree) {
  const nodes = new Set<DxfFieldTree>([tree])
  for (const node of nodes) for (const child of node.children) {
    if (nodes.has(child)) throw new RangeError('Cyclic or shared DXF field tree')
    nodes.add(child)
  }
  return [...nodes]
}

function expand(expression: string, children: readonly string[]) {
  return expression.replace(/%<\\_FldIdx\s+(\d+)>%/gi, (_, index: string) => {
    const value = children[Number(index)]
    if (value === undefined) throw new SyntaxError('Invalid DXF field expression index')
    return value
  })
}

/** Resolve text placeholders using saved leaf results or caller-supplied values. */
export function dxfFieldText(tree: DxfFieldTree, resolve?: (node: DxfFieldTree) => string): string {
  const results = new Map<DxfFieldTree, string>()
  for (const node of fieldNodes(tree).reverse()) {
    if (node.evaluator.toLowerCase() === '_text') {
      results.set(node, expand(node.expression, node.children.map(c => results.get(c)!)))
    } else {
      const result = resolve ? resolve(node) : node.formatted
      if (result === undefined) throw new RangeError('Missing DXF field display value')
      results.set(node, result)
    }
  }
  return results.get(tree)!
}

export function dxfFieldTextChecksum(text: string) {
  let sum = 0
  for (let i = 0; i < text.length; i++)sum += (i + 1) * text.charCodeAt(i)
  return sum
}

function textGroups(owner: DxfRecord, text: string, version: string) {
  if (!['TEXT', 'MTEXT', 'ATTDEF', 'ATTRIB'].includes(owner.type)) throw new RangeError('Unsupported DXF field text owner')
  const groups: DxfGroup[] = []
  let applied = false
  for (const g of owner.groups) {
    if (!applied && owner.type === 'MTEXT' && g.code === 3) continue
    if (!applied && g.code === 1) {
      if (owner.type === 'MTEXT') for (const part of mtext(text, version)) groups.push(part)
      else groups.push(tag(1, text))
      applied = true
    } else groups.push(g)
  }
  if (!applied) throw new SyntaxError('Missing DXF field text')
  return groups
}

function parentResult(field: DxfField, text: string): DxfField {
  const data = field.data.map(d => d.key === 'ACFD_FIELDTEXT_CHECKSUM' ? { key: d.key, value: { ...d.value, code: 140 as const, value: dxfFieldTextChecksum(text) } } : d)
  if (field.cache?.code === 1) return { ...field, data, formatted: text, cache: { ...field.cache, value: text } }
  if (field.cache && field.cache.dataType !== 0) throw new RangeError('Unsupported DXF parent cache')
  return { ...field, data, formatted: field.formatted ? text : field.formatted }
}

/** Publish a computed leaf result to an attached text field in one edit. */
export function setDxfFieldResult(doc: DxfDocument, record: DxfRecord, result: DxfFieldResult): void {
  const records = dxfHandles(doc)
  const index = indexFields(records, dxfRecords(doc, 'OBJECTS'))
  const id = recordId(record), leaf = index.fields.get(id)
  if (!leaf || record.groups.some((g, i) => doc.groups[record.start + i] !== g)) throw new RangeError('Stale or missing DXF field')
  if (leaf.children.length || leaf.evaluator.toLowerCase() === '_text') throw new RangeError('Expected a DXF leaf evaluator')
  if (index.issues.length) throw new SyntaxError('Inconsistent DXF field graph')
  const edits = new Map<DxfRecord, DxfGroup[]>()
  let key = id, display = result.formatted
  const state = (leaf.state & ~4) | 8 | 16 | 32
  index.fields.set(id, { ...leaf, cache: result.cache, formatted: result.formatted, state, status: result.status, errorCode: result.errorCode, errorMessage: result.errorMessage })
  while (true) {
    const current = records.get(key)!
    const field = index.fields.get(key)!
    edits.set(current, updatedField(current, field))
    const next = fieldOwner(current)
    const parent = index.fields.get(next)
    if (!parent) break
    if (parent.evaluator.toLowerCase() !== '_text') throw new RangeError('DXF parent requires an evaluator')
    display = expand(parent.expression, parent.children.map(ref => fieldId(ref) === key ? display : dxfFieldText(dxfFieldTree(index, ref))))
    index.fields.set(next, parentResult(parent, display))
    key = next
  }
  const binding = index.bindings.find(b => b.handle === key)
  if (binding?.key !== 'TEXT') throw new RangeError('Expected a DXF text field binding')
  const original = dxfText(binding.owner)
  if (original !== display) edits.set(binding.owner, textGroups(binding.owner, display, dxfVersion(doc)))
  const groups: DxfGroup[] = []
  let at = 0
  for (const [r, values] of [...edits].sort(([a], [b]) => a.start - b.start)) {
    while (at < r.start) groups.push(doc.groups[at++]!)
    for (const g of values) groups.push(g)
    at = r.end
  }
  while (at < doc.groups.length) groups.push(doc.groups[at++]!)
  doc.groups = groups
}

/** Explicitly rebuild an existing registry from actual field objects. */
export function rebuildDxfFieldList(doc: DxfDocument): void {
  const records = dxfHandles(doc)
  const index = indexFields(records, dxfRecords(doc, 'OBJECTS'))
  if (index.lists.size !== 1 || index.issues.some(i => i.kind === 'registry')) throw new SyntaxError('Expected a single registered DXF field list')
  const [id, list] = [...index.lists][0]!
  const remaining = new Set(index.fields.keys())
  const handles: string[] = []
  for (const ref of list.handles) if (remaining.delete(fieldId(ref))) handles.push(ref)
  for (const ref of remaining) handles.push(recordId(records.get(ref)!))
  const record = records.get(id)!
  const start = record.groups.findIndex(g => g.code === 100 && g.value === 'AcDbIdSet') + 1
  const end = record.groups.findIndex((g, i) => i >= start && g.code === 100)
  const groups = [tag(90, handles.length)]
  for (const handle of handles) groups.push(tag(330, handle))
  for (const g of record.groups.slice(start, end)) if (g.code === 999) groups.push(g)
  replaceDxfRecord(doc, record, record.groups.slice(0, start).concat(groups, record.groups.slice(end)))
}
