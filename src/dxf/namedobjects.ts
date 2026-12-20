import type { DxfGroup } from './groups.js'
import { check, dxfValueType } from './groups.js'
import { dxfValue, type DxfRecord } from './document.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { tag, whole } from './fields.js'

export interface DxfDictionaryEntry {
  name: string
  handle: string
  /** Group 350 or 360. Independent of the dictionary's own hard-owner flag. */
  hard: boolean
}
export type DxfDictionaryData = {
  hardOwner?: boolean
  cloning?: number
  entries: readonly DxfDictionaryEntry[]
} & ({ type: 'DICTIONARY' } | { type: 'ACDBDICTIONARYWDFLT'; defaultHandle: string })
export interface DxfXRecord {
  type: 'XRECORD'
  cloning?: number
  groups: readonly DxfGroup[]
}
export interface DxfEntityGroup {
  type: 'GROUP'
  description: string
  unnamed: boolean
  selectable: boolean
  members: readonly string[]
}
export interface DxfSortTable {
  type: 'SORTENTSTABLE'
  block: string
  entries: readonly { entity: string; sort: string }[]
}
export type DxfNamedData = DxfDictionaryData | DxfXRecord | DxfEntityGroup | DxfSortTable
  | { type: 'DICTIONARYVAR'; schema: number; value: string }
  | { type: 'ACDBPLACEHOLDER'; version?: number }
  | { type: 'OBJECT_PTR' }
export interface DxfNamedObject {
  handle: string
  owner?: string
  reactors?: readonly string[]
  extension?: string
  data: DxfNamedData
  xdata?: readonly DxfExtendedData[]
}

export function objectId(id: string): string {
  if (!/^[0-9a-f]{1,16}$/i.test(id)) throw new SyntaxError('Invalid DXF object handle')
  return id.replace(/^0+(?=.)/, '').toUpperCase()
}

function ref(id: string, nullable = false) {
  if (objectId(id) === '0' && !nullable) throw new SyntaxError('Null DXF dictionary reference')
  return id
}

export function dictionaryKey(s: string) {
  if (!s.trim() || /[\x00\r\n]/.test(s)) throw new RangeError('Invalid DXF dictionary key')
  return s.toUpperCase()
}

// XRECORD data may itself contain subclass markers and group 102.
// Only the header uses 102 for application-defined control strings.
class Reader {
  pos = 0
  constructor(private groups: readonly DxfGroup[]) { }
  code() { return this.groups[this.pos]?.code }
  read(code: number) {
    const g = this.groups[this.pos++]
    if (!g || g.code !== code) throw new SyntaxError('Expected DXF object group ' + code)
    return g.value
  }
  text(code: number) {
    const v = this.read(code)
    if (typeof v !== 'string') throw new SyntaxError('Invalid DXF object string')
    return v
  }
  int(code: number, max: number) {
    const v = this.read(code)
    if (typeof v !== 'number') throw new SyntaxError('Invalid DXF object number')
    return whole(v, 0, max)
  }
  marker(name: string) {
    if (this.text(100) !== name) throw new SyntaxError('Expected DXF subclass ' + name)
  }
  payload() {
    const start = this.pos
    while (this.pos < this.groups.length && this.code() !== 1001) this.pos++
    return this.groups.slice(start, this.pos)
  }
}

function dictionary(f: Reader, type: 'DICTIONARY' | 'ACDBDICTIONARYWDFLT'): DxfDictionaryData {
  f.marker('AcDbDictionary')
  const hardOwner = f.code() === 280 ? !!f.int(280, 1) : undefined
  const cloning = f.code() === 281 ? f.int(281, 5) : undefined
  const entries: DxfDictionaryEntry[] = [], seen = new Set<string>()
  while (f.code() === 3) {
    const name = f.text(3), key = dictionaryKey(name), hard = f.code() === 360
    if (seen.has(key)) throw new SyntaxError('Duplicate DXF dictionary key ' + name)
    seen.add(key)
    entries.push({ name, hard, handle: ref(f.text(hard ? 360 : 350)) })
  }
  if (type === 'DICTIONARY') return { type, hardOwner, cloning, entries }
  f.marker('AcDbDictionaryWithDefault')
  return { type, hardOwner, cloning, entries, defaultHandle: ref(f.text(340), true) }
}

function data(f: Reader, type: string, version: string): DxfNamedData {
  switch (type) {
    case 'DICTIONARY': case 'ACDBDICTIONARYWDFLT': return dictionary(f, type)
    case 'XRECORD': {
      f.marker('AcDbXrecord')
      const cloning = version >= 'AC1015' && f.code() === 280 ? f.int(280, 5) : undefined
      const groups = f.payload()
      for (const g of groups) validatePayload(g)
      return { type, cloning, groups }
    }
    case 'GROUP': {
      f.marker('AcDbGroup')
      const description = f.text(300), unnamed = !!f.int(70, 1), selectable = !!f.int(71, 1), members: string[] = []
      while (f.code() === 340) members.push(ref(f.text(340)))
      return { type, description, unnamed, selectable, members }
    }
    case 'SORTENTSTABLE': {
      f.marker('AcDbSortentsTable')
      const block = ref(f.text(330)), entries = []
      while (f.code() === 331) entries.push({ entity: ref(f.text(331), true), sort: ref(f.text(5), true) })
      return { type, block, entries }
    }
    case 'DICTIONARYVAR':
      f.marker('DictionaryVariables')
      return { type, schema: f.int(280, 32767), value: f.text(1) }
    case 'ACDBPLACEHOLDER':
      if (f.code() !== 100) return { type }
      f.marker('AcDbPlaceHolder')
      return { type, version: f.int(280, 32767) }
    case 'OBJECT_PTR': return { type }
    default: throw new RangeError('Unsupported DXF dictionary object ' + type)
  }
}

export function dxfNamedObject(r: DxfRecord, version = 'AC1032'): DxfNamedObject {
  const f = new Reader(r.groups.filter(g => g.code !== 999))
  if (f.text(0).trim().toUpperCase() !== r.type) throw new SyntaxError('DXF object name mismatch')
  const handle = ref(f.text(5))
  let reactors: string[] | undefined, extension: string | undefined
  while (f.code() === 102) {
    const name = f.text(102)
    if (name === '{ACAD_REACTORS' && !reactors) {
      reactors = []
      while (f.code() === 330) reactors.push(ref(f.text(330), true))
    } else if (name === '{ACAD_XDICTIONARY' && !extension) extension = ref(f.text(360))
    else throw new SyntaxError('Invalid DXF object control group ' + name)
    if (f.text(102) !== '}') throw new SyntaxError('Unclosed DXF object control group')
  }
  const owner = f.code() === 330 ? ref(f.text(330), true) : undefined
  const result: DxfNamedObject = { handle, reactors, extension, owner, data: data(f, r.type, version) }
  if (f.code() === 1001) result.xdata = dxfXData(r)
  else if (f.code() !== undefined) throw new SyntaxError('Unexpected DXF object group ' + f.code())
  return result
}

function validatePayload(g: DxfGroup) {
  const type = dxfValueType(g.code)
  if (!type || [0, 5, 105, 999, 1001].includes(g.code)) throw new RangeError('Invalid DXF XRECORD group ' + g.code)
  check(g, type, 'XRECORD')
}

function addData(out: DxfGroup[], d: DxfNamedData, version: string) {
  switch (d.type) {
    case 'DICTIONARY': case 'ACDBDICTIONARYWDFLT': {
      out.push(tag(100, 'AcDbDictionary'))
      if (d.hardOwner !== undefined) out.push(tag(280, Number(d.hardOwner)))
      if (d.cloning !== undefined) out.push(tag(281, whole(d.cloning, 0, 5)))
      const seen = new Set<string>()
      for (const item of d.entries) {
        const key = dictionaryKey(item.name)
        if (seen.has(key)) throw new RangeError('Duplicate DXF dictionary key ' + item.name)
        seen.add(key)
        out.push(tag(3, item.name), tag(item.hard ? 360 : 350, ref(item.handle)))
      }
      if (d.type === 'ACDBDICTIONARYWDFLT') out.push(tag(100, 'AcDbDictionaryWithDefault'), tag(340, ref(d.defaultHandle, true)))
      break
    }
    case 'XRECORD':
      out.push(tag(100, 'AcDbXrecord'))
      if (d.cloning !== undefined) {
        if (version < 'AC1015') throw new RangeError('XRECORD cloning requires AC1015')
        out.push(tag(280, whole(d.cloning, 0, 5)))
      } else if (version >= 'AC1015' && d.groups[0]?.code === 280) throw new RangeError('Ambiguous leading DXF XRECORD group 280')
      for (const g of d.groups) { validatePayload(g); out.push({ ...g }) }
      break
    case 'GROUP':
      out.push(tag(100, 'AcDbGroup'), tag(300, d.description), tag(70, Number(d.unnamed)), tag(71, Number(d.selectable)))
      for (const member of d.members) out.push(tag(340, ref(member)))
      break
    case 'SORTENTSTABLE':
      out.push(tag(100, 'AcDbSortentsTable'), tag(330, ref(d.block)))
      for (const e of d.entries) out.push(tag(331, ref(e.entity, true)), tag(5, ref(e.sort, true)))
      break
    case 'DICTIONARYVAR':
      out.push(tag(100, 'DictionaryVariables'), tag(280, whole(d.schema, 0, 32767)), tag(1, d.value))
      break
    case 'ACDBPLACEHOLDER':
      if (d.version !== undefined) out.push(tag(100, 'AcDbPlaceHolder'), tag(280, whole(d.version, 0, 32767)))
      break
    case 'OBJECT_PTR': break
  }
}

/** Encode a complete OBJECTS record, including the handle and application data. */
export function dxfNamedObjectGroups(o: DxfNamedObject, version = 'AC1032'): DxfGroup[] {
  const out = [tag(0, o.data.type), tag(5, ref(o.handle))]
  if (o.extension !== undefined) out.push(tag(102, '{ACAD_XDICTIONARY'), tag(360, ref(o.extension)), tag(102, '}'))
  if (o.reactors) {
    out.push(tag(102, '{ACAD_REACTORS'))
    for (const id of o.reactors) out.push(tag(330, ref(id, true)))
    out.push(tag(102, '}'))
  }
  if (o.owner !== undefined) out.push(tag(330, ref(o.owner, true)))
  addData(out, o.data, version)
  for (const x of o.xdata ?? []) {
    if (!x.application) throw new RangeError('Empty DXF application name')
    out.push(tag(1001, x.application))
    let depth = 0
    for (const g of x.groups) {
      const type = dxfValueType(g.code)
      if (!type || g.code < 1000 || g.code === 1001 || g.code > 1071) throw new RangeError('Invalid DXF object XDATA')
      check(g, type, 'XDATA')
      if (g.code === 1002) {
        if (g.value === '{') depth++
        else if (g.value === '}' && depth) depth--
        else throw new RangeError('Invalid DXF XDATA list delimiter')
      }
      out.push({ ...g })
    }
    if (depth) throw new RangeError('Unclosed DXF object XDATA list')
  }
  return out
}


export function recordId(r: DxfRecord) {
  const id = dxfValue(r, r.type === 'DIMSTYLE' ? 105 : 5)
  if (typeof id !== 'string') throw new SyntaxError('Missing DXF object handle')
  return objectId(id)
}
export function objectOwner(r: DxfRecord) { return dxfObjectLinks(r).owner ?? '' }
export function extensionId(r: DxfRecord) { return dxfObjectLinks(r).extension }

export interface DxfObjectLinks {
  owner?: string
  extension?: string
  reactors: string[]
}

/** Read only the common header. Group 330 has other meanings inside subclasses. */
export function dxfObjectLinks(r: DxfRecord): DxfObjectLinks {
  const links: DxfObjectLinks = { reactors: [] }
  const stack: string[] = []
  for (const g of r.groups) {
    if (g.code === 100 || g.code === 1001) break
    if (g.code === 102 && typeof g.value === 'string') {
      if (g.value.startsWith('{')) stack.push(g.value)
      else if (g.value.endsWith('}') && !stack.pop()) throw new SyntaxError('Unexpected DXF control delimiter')
    } else if (g.code === 330) {
      const id = objectId(String(g.value))
      if (!stack.length) links.owner = id
      else if (stack[stack.length - 1] === '{ACAD_REACTORS') links.reactors.push(id)
    } else if (g.code === 360 && stack[stack.length - 1] === '{ACAD_XDICTIONARY') links.extension = objectId(String(g.value))
  }
  if (stack.length) throw new SyntaxError('Unclosed DXF object header')
  return links
}
