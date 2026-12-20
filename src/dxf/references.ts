import { dxfCoordinationModel, dxfCoordinationModelFields, coordinationName, type DxfCoordinationDefinition, type DxfCoordinationModel } from './coordination.js'
import { dxfDictionary, dxfHandles } from './sections.js'
import { dxfRecords, dxfValue, dxfSections, type DxfRecord } from './document.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { tag } from './fields.js'
import {
  dxfExternalDefinition, dxfExternalDefinitionFields, dxfRaster, dxfRasterFields, dxfUnderlay, dxfUnderlayFields,
  dxfImageReactor, dxfImageReactorFields, dxfRasterVariables, dxfWipeoutVariables, dxfRasterVariableFields, externalHandle,
  type DxfRaster, type DxfUnderlay, type DxfImageDefinition, type DxfUnderlayDefinition, type DxfRasterVariables, type DxfWipeoutVariables
} from './attachments.js'

type Reference = DxfRaster | DxfUnderlay | DxfCoordinationModel
type Definition = DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition
type Key = string | readonly string[]

export interface DxfNamedDefinition {
  key: string | readonly string[]
  definition: DxfImageDefinition | DxfUnderlayDefinition | DxfCoordinationDefinition
}
export interface DxfAttachmentOptions {
  definitions?: readonly DxfNamedDefinition[]
  rasterVariables?: DxfRasterVariables
  wipeoutVariables?: DxfWipeoutVariables
}
export interface DxfAttachmentIndex extends DxfAttachmentOptions {
  definitions: (DxfNamedDefinition & { handle: string })[]
  references: { handle: string; section: 'BLOCKS' | 'ENTITIES'; reference: DxfRaster | DxfUnderlay | DxfCoordinationModel }[]
  issues: { handle: string; reason: string; target?: string }[]
}

const dictionaries = new Map<Definition['type'], string>([
  ['ACDBNAVISWORKSMODELDEF', 'ACAD_BIM_DEFINITIONS'],
  ['IMAGEDEF', 'ACAD_IMAGE_DICT'], ['PDFDEFINITION', 'ACAD_PDFDEFINITIONS'],
  ['DWFDEFINITION', 'ACAD_DWFDEFINITIONS'], ['DGNDEFINITION', 'ACAD_DGNDEFINITIONS']
])

export function definitionType(r: Reference): Definition['type'] {
  switch (r.type) {
    case 'COORDINATION MODEL': return 'ACDBNAVISWORKSMODELDEF'
    case 'IMAGE': return 'IMAGEDEF'
    case 'PDFUNDERLAY': return 'PDFDEFINITION'
    case 'DWFUNDERLAY': return 'DWFDEFINITION'
    case 'DGNUNDERLAY': return 'DGNDEFINITION'
    default: throw new RangeError('Unexpected DXF reference')
  }
}

function path(key: Key | undefined): readonly string[] {
  const parts = typeof key === 'string' ? [key] : key
  if (!parts?.length || parts.some(s => !s.trim() || /[\x00-\x1f]/.test(s))) throw new RangeError('Invalid DXF definition key')
  return parts
}
export function lookup(type: string, key: Key | undefined): string {
  return type + '\0' + path(key).join('\0').toUpperCase()
}

function id(value: unknown): string {
  return externalHandle(value).replace(/^0+(?=.)/, '').toUpperCase()
}
function handle(r: DxfRecord): string { return id(dxfValue(r, 5)) }

interface Source {
  key: Key
  record: DxfRecord
  owner: string
  links: Set<string>
}

function reactorList(r: DxfRecord): { links: Set<string>; end?: number } {
  const links = new Set<string>()
  let depth = 0
  for (let j = 0; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 100) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value === '{ACAD_REACTORS' || (depth && g.value.startsWith('{'))) depth++
      else if (depth && g.value.endsWith('}')) {
        depth--
        if (!depth) return { links, end: r.start + j }
      }
    } else if (depth === 1 && g.code === 330) links.add(id(g.value))
  }
  if (depth) throw new SyntaxError('Unclosed DXF attachment reactors')
  return { links }
}

function objectOwner(r: DxfRecord): string | undefined {
  let depth = 0
  for (const g of r.groups) {
    if (g.code === 100) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) depth++
      else if (g.value.endsWith('}')) depth--
    } else if (!depth && g.code === 330) return id(g.value)
  }
}

export function readDefinitions(doc: DxfDocument) {
  const objects = dxfRecords(doc, 'OBJECTS')
  const byId = new Map<string, DxfRecord>()
  const definitions = new Map<string, Source>()
  const byKey = new Map<string, Source>()
  const issues: DxfAttachmentIndex['issues'] = []
  const root = objects[0]?.type === 'DICTIONARY' ? dxfDictionary(objects[0]) : new Map<string, string>()
  for (const r of objects) {
    if (r.type !== 'DICTIONARY' && r.type !== 'IMAGEDEF_REACTOR' && r.type !== 'RASTERVARIABLES' && r.type !== 'WIPEOUTVARIABLES' && !dictionaries.has(r.type as Definition['type'])) continue
    const key = handle(r)
    if (byId.has(key)) throw new SyntaxError('Duplicate DXF attachment handle ' + key)
    byId.set(key, r)
  }
  const seen = new Set<string>()
  for (const [type, name] of dictionaries) {
    const roots = Array.from(root).filter(([key]) => key.toUpperCase() === name)
    if (roots.length > 1) throw new SyntaxError('Ambiguous DXF definition dictionary ' + name)
    const rootId = roots[0]?.[1]
    if (!rootId) continue
    const pending: { owner: string; prefix: string[] }[] = [{ owner: id(rootId), prefix: [] }]
    for (const { owner, prefix } of pending) {
      if (seen.has(owner)) throw new SyntaxError('Repeated DXF attachment dictionary ' + owner)
      seen.add(owner)
      const dict = byId.get(owner)
      if (dict?.type !== 'DICTIONARY') { issues.push({ handle: owner, reason: 'missing dictionary' }); continue }
      for (const [part, value] of dxfDictionary(dict)) {
        const key = [...prefix, part], target = id(value), record = byId.get(target)
        if (record?.type === 'DICTIONARY') { pending.push({ owner: target, prefix: key }); continue }
        if (record?.type !== type) { issues.push({ handle: target, reason: 'invalid definition entry' }); continue }
        const source = { key: key.length === 1 ? part : key, record, owner, links: reactorList(record).links }
        const qualified = lookup(type, key)
        if (byKey.has(qualified) || definitions.has(target)) throw new SyntaxError('Duplicate DXF definition entry')
        byKey.set(qualified, source)
        definitions.set(target, source)
        if (objectOwner(record) !== owner) issues.push({ handle: target, reason: 'definition owner mismatch' })
      }
    }
  }
  for (const [key, r] of byId) if (dictionaries.has(r.type as Definition['type']) && !definitions.has(key)) {
    issues.push({ handle: key, reason: 'unregistered definition' })
  }
  return { byId, definitions, byKey, issues, root }
}

/** Resolve local dictionary paths and audit links without loading external files. */
export function dxfAttachments(doc: DxfDocument): DxfAttachmentIndex {
  const { byId, definitions, issues, root } = readDefinitions(doc)
  const result: DxfAttachmentIndex = { definitions: [], references: [], issues }
  for (const [key, source] of definitions) {
    result.definitions.push({ key: source.key, handle: key, definition: dxfExternalDefinition(source.record) })
  }
  for (const name of ['ACAD_IMAGE_VARS', 'ACAD_WIPEOUT_VARS']) {
    const value = root.get(name)
    if (!value) continue
    const r = byId.get(id(value))
    if (name === 'ACAD_IMAGE_VARS' && r?.type === 'RASTERVARIABLES') result.rasterVariables = dxfRasterVariables(r)
    else if (name === 'ACAD_WIPEOUT_VARS' && r?.type === 'WIPEOUTVARIABLES') result.wipeoutVariables = dxfWipeoutVariables(r)
    else issues.push({ handle: value, reason: 'missing variable object' })
  }
  const used = new Set<string>()
  for (const section of ['BLOCKS', 'ENTITIES'] as const) {
    for (const r of dxfRecords(doc, section)) {
      let ref: Reference
      if (r.type === 'IMAGE' || r.type === 'WIPEOUT') ref = dxfRaster(r)
      else if (r.type === 'COORDINATION MODEL') ref = dxfCoordinationModel(r)
      else if (r.type === 'PDFUNDERLAY' || r.type === 'DWFUNDERLAY' || r.type === 'DGNUNDERLAY') ref = dxfUnderlay(r)
      else continue
      const key = handle(r)
      result.references.push({ handle: key, section, reference: ref })
      if (ref.type === 'WIPEOUT') continue
      const source = definitions.get(id(ref.definitionHandle))
      if (source?.record.type === definitionType(ref)) ref.definitionKey = source.key
      else issues.push({ handle: key, reason: 'unresolved definition' })
      if (ref.type !== 'IMAGE') continue
      const link = id(ref.reactorHandle), reactor = byId.get(link)
      if (used.has(link)) issues.push({ handle: key, reason: 'shared image reactor' })
      used.add(link)
      if (reactor?.type !== 'IMAGEDEF_REACTOR') issues.push({ handle: key, reason: 'missing image reactor' })
      else if (id(dxfImageReactor(reactor).imageHandle) !== key || objectOwner(reactor) !== key) {
        issues.push({ handle: key, reason: 'image reactor mismatch' })
      }
      if (source && !source.links.has(link)) issues.push({ handle: key, reason: 'unlisted image reactor' })
    }
  }
  let handles: Map<string, DxfRecord> | undefined
  for (const [key, source] of definitions) if (source.record.type === 'IMAGEDEF') {
    for (const target of source.links) {
      if (target === source.owner || byId.has(target)) continue
      handles ??= dxfHandles(doc)
      if (!handles.has(target)) issues.push({ handle: key, reason: 'dangling image reactor', target })
    }
  }
  for (const [key, r] of byId) if (r.type === 'IMAGEDEF_REACTOR' && !used.has(key)) issues.push({ handle: key, reason: 'orphan image reactor' })
  return result
}

interface DictionaryEntry { name: string; handle: string; child?: Dictionary }
interface Dictionary {
  handle: string
  owner?: string
  entries: Map<string, DictionaryEntry>
}
interface Target {
  handle: string
  owner: string
  definition: Definition
  links: string[]
}
interface Insertion { at: number; groups: DxfGroup[] }

function beginObject(out: DxfGroup[], name: string, key: string, owner: string, links: readonly string[]): void {
  out.push(tag(0, coordinationName(name)), tag(5, key), tag(102, '{ACAD_REACTORS'), tag(330, owner))
  for (const link of links) out.push(tag(330, link))
  out.push(tag(102, '}'), tag(330, owner))
}

function reactorGroups(key: string, image: string): DxfGroup[] {
  return [tag(0, 'IMAGEDEF_REACTOR'), tag(5, key), tag(330, image), ...dxfImageReactorFields({ version: 2, imageHandle: image })]
}

export interface AttachmentBinding {
  fields(r: Reference, key: string): DxfGroup[]
}

function maskFields(r: DxfRaster): DxfGroup[] {
  if (id(r.definitionHandle ?? '0') !== '0' || id(r.reactorHandle ?? '0') !== '0') throw new RangeError('Nonzero DXF wipeout reference')
  return dxfRasterFields(r)
}

/** Reserve definition and dictionary handles before serializing the drawing. */
export class AttachmentWriter implements AttachmentBinding {
  readonly counts = new Map<string, number>()
  private readonly roots = new Map<string, Dictionary>()
  private readonly dictionaries: Dictionary[] = []
  private readonly targets = new Map<string, Target>()
  private readonly reactors: DxfGroup[] = []
  private readonly variables: { name: string; key: string; type: string; fields: DxfGroup[] }[] = []
  constructor(options: DxfAttachmentOptions, private readonly allocate: () => string) {
    for (const entry of options.definitions ?? []) {
      const type = entry.definition.type, name = dictionaries.get(type)!
      let dict: Dictionary = this.roots.get(name) ?? { handle: allocate(), entries: new Map() }
      if (!this.roots.has(name)) {
        this.roots.set(name, dict)
        this.dictionaries.push(dict)
      }
      const parts = path(entry.key)
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]!, k = part.toUpperCase(), existing: DictionaryEntry | undefined = dict.entries.get(k)
        if (i + 1 === parts.length) {
          if (existing) throw new RangeError('Duplicate DXF definition key')
          const key = allocate()
          dict.entries.set(k, { name: part, handle: key })
          this.targets.set(lookup(type, parts), { handle: key, owner: dict.handle, definition: entry.definition, links: [] })
          this.counts.set(type, (this.counts.get(type) ?? 0) + 1)
        } else {
          if (existing) {
            if (!existing.child) throw new RangeError('DXF definition key conflicts with a dictionary')
            dict = existing.child
          } else {
            const child: Dictionary = { handle: allocate(), owner: dict.handle, entries: new Map() }
            dict.entries.set(k, { name: part, handle: child.handle, child })
            this.dictionaries.push(child)
            dict = child
          }
        }
      }
    }
    if (options.rasterVariables) this.variables.push({ name: 'ACAD_IMAGE_VARS', type: 'RASTERVARIABLES', key: allocate(), fields: dxfRasterVariableFields(options.rasterVariables) })
    if (options.wipeoutVariables) this.variables.push({ name: 'ACAD_WIPEOUT_VARS', type: 'WIPEOUTVARIABLES', key: allocate(), fields: dxfRasterVariableFields(options.wipeoutVariables) })
    for (const v of this.variables) this.counts.set(v.type, 1)
  }
  fields(r: Reference, key: string): DxfGroup[] {
    if (r.type === 'WIPEOUT') return maskFields(r)
    const target = this.targets.get(lookup(definitionType(r), r.definitionKey))
    if (!target) throw new RangeError('Unknown DXF attachment definition')
    if ('u' in r) {
      const reactor = this.allocate()
      target.links.push(reactor)
      this.reactors.push(...reactorGroups(reactor, key))
      return dxfRasterFields({ ...r, definitionHandle: target.handle, reactorHandle: reactor })
    }
    if (r.type === 'COORDINATION MODEL') return dxfCoordinationModelFields({ ...r, definitionHandle: target.handle })
    target.links.push(key)
    return dxfUnderlayFields({ ...r, definitionHandle: target.handle })
  }
  root(out: DxfGroup[]): void {
    for (const [name, d] of this.roots) out.push(tag(3, name), tag(350, d.handle))
    for (const v of this.variables) out.push(tag(3, v.name), tag(350, v.key))
  }
  objects(out: DxfGroup[], root: string): void {
    for (const d of this.dictionaries) {
      beginObject(out, 'DICTIONARY', d.handle, d.owner ?? root, [])
      out.push(tag(100, 'AcDbDictionary'), tag(281, 1))
      for (const v of d.entries.values()) out.push(tag(3, v.name), tag(350, v.handle))
    }
    for (const v of this.variables) {
      beginObject(out, v.type, v.key, root, [])
      out.push(...v.fields)
    }
    for (const t of this.targets.values()) {
      beginObject(out, t.definition.type, t.handle, t.owner, t.links)
      out.push(...dxfExternalDefinitionFields(t.definition))
    }
    for (const g of this.reactors) out.push(g)
  }
}

export function addDefinitionLink(inserts: Insertion[], source: Source, link: string) {
  if (source.links.has(link)) throw new SyntaxError('Duplicate DXF attachment reactor')
  const { record } = source
  const { end } = reactorList(record)
  if (end === undefined) {
    const at = record.groups.findIndex(g => g.code === 5)
    inserts.push({ at: record.start + at + 1, groups: [tag(102, '{ACAD_REACTORS'), tag(330, source.owner), tag(330, link), tag(102, '}')] })
  } else inserts.push({ at: end, groups: [tag(330, link)] })
}

/** Schedule all edits before modifying any group in the destination. */
export class AppendAttachments implements AttachmentBinding {
  readonly inserts: Insertion[] = []
  constructor(private readonly doc: DxfDocument, private readonly allocate: () => string) { }
  fields(r: Reference, key: string): DxfGroup[] {
    if (r.type === 'WIPEOUT') return maskFields(r)
    const { byKey } = readDefinitions(this.doc)
    const source = byKey.get(lookup(definitionType(r), r.definitionKey))
    if (!source) throw new RangeError('Unknown DXF attachment definition')
    const record = source.record, definitionHandle = handle(record)
    if (objectOwner(record) !== source.owner) throw new SyntaxError('Invalid DXF definition owner')
    if (r.type === 'COORDINATION MODEL') return dxfCoordinationModelFields({ ...r, definitionHandle })
    const link = r.type === 'IMAGE' ? this.allocate() : key
    addDefinitionLink(this.inserts, source, link)
    if ('u' in r) {
      const objects = dxfSections(this.doc).find(s => s.name === 'OBJECTS')!
      this.inserts.push({ at: objects.end, groups: reactorGroups(link, key) })
      return dxfRasterFields({ ...r, definitionHandle, reactorHandle: link })
    }
    return dxfUnderlayFields({ ...r, definitionHandle })
  }
}

/** Add just the missing suffix of a named dictionary path. */
export function planDefinition(doc: DxfDocument, entry: DxfNamedDefinition, allocate: () => string, inserts: Insertion[]): string {
  const { definition } = entry
  const segments = [dictionaries.get(definition.type)!, ...path(entry.key)]
  const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
  const objects = dxfRecords(doc, 'OBJECTS')
  const existing = new Map<string, DxfRecord>()
  for (const record of objects) {
    if (record.type !== 'DICTIONARY') continue
    const k = handle(record)
    if (existing.has(k)) throw new SyntaxError('Duplicate DXF dictionary handle')
    existing.set(k, record)
  }
  let parent: DxfRecord | undefined = objects[0]
  if (parent && parent.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF root dictionary')
  const appended: DxfGroup[] = []
  if (!section) appended.push(tag(0, 'SECTION'), tag(2, 'OBJECTS'))
  let owner = parent ? handle(parent) : allocate()
  if (!parent) appended.push(tag(0, 'DICTIONARY'), tag(5, owner), tag(330, '0'), tag(100, 'AcDbDictionary'), tag(281, 1))
  let definitionId = ''
  for (let j = 0; j < segments.length; j++) {
    const name = segments[j]!, leaf = j === segments.length - 1
    if (parent) {
      const entries = dxfDictionary(parent)
      const match = Array.from(entries.keys()).find(k => k.toUpperCase() === name.toUpperCase())
      if (match !== undefined) {
        if (leaf) throw new RangeError('Duplicate DXF definition key')
        const target = id(entries.get(match))
        parent = existing.get(target)
        if (!parent || objectOwner(parent) !== owner) throw new SyntaxError('Invalid DXF definition dictionary')
        owner = target
        continue
      }
    }
    const key = allocate()
    const link = [tag(3, name), tag(350, key)]
    if (parent) {
      const xdata = parent.groups.findIndex(v => v.code === 1001)
      inserts.push({ at: xdata < 0 ? parent.end : parent.start + xdata, groups: link })
      parent = undefined
    } else appended.push(...link)
    if (leaf) {
      definitionId = key
      beginObject(appended, definition.type, key, owner, [])
      appended.push(...dxfExternalDefinitionFields(definition))
    } else {
      beginObject(appended, 'DICTIONARY', key, owner, [])
      appended.push(tag(100, 'AcDbDictionary'), tag(281, 1))
      owner = key
    }
  }
  if (!section) appended.push(tag(0, 'ENDSEC'))
  const at = section?.end ?? doc.groups.findIndex(g => g.code === 0 && String(g.value).trim().toUpperCase() === 'EOF')
  inserts.push({ at, groups: appended })
  return definitionId
}
