import { coordinationName } from './coordination.js'
import { proxySourceClass } from './proxy.js'
import { reactors } from './reactors.js'
import { objectId } from './namedobjects.js'
import { dxfBlockBoundaryGroups, newBlockFields, type DxfBlockProperties, type DxfBoundaryStyle } from './blockrecords.js'
import { dxfAppIdFields, newLayerFields, layerKey, patternRows, styleKey, type DxfAppId, type DxfLineType } from './symbols.js'
import type { DxfExtendedData } from './sections.js'
import { styleRows, type DxfTextStyle } from './textstyle.js'
import { TableWriter, planTable, type DxfTabularOptions } from './tableblocks.js'
import { LayoutWriter, layoutDestination, type DxfLayoutOptions, type LayoutSpace } from './layouts.js'
import { dxfViewTableFields, type DxfViewTableEntry } from './views.js'
import { AttachmentWriter, AppendAttachments, planDefinition, type DxfAttachmentOptions, type DxfNamedDefinition } from './references.js'
import { dxfMlineStyle, dxfMlineStyleFields, type DxfMlineStyle, type DxfMline } from './multilines.js'
import { dxfDimensionStyleFields, type DxfDimensionStyle } from './dimstyles.js'
import { dxfClasses, dxfClassGroups, drawingClass, type DxfClass } from './classes.js'
import type { DxfDocument, DxfFormat, DxfGroup } from './groups.js'
import type { DxfEntity, DxfPoint } from './entities.js'
import { dxfDictionary, dxfTables } from './sections.js'
import { emitEntity } from './entities.js'
import { point, tag } from './fields.js'
import { dxfHeader, dxfRecords, dxfSections, dxfValue, dxfVersion, setDxfHeader } from './document.js'

export type DxfVersion = 'AC1006' | 'AC1009' | 'AC1012' | 'AC1014' | 'AC1015' | 'AC1018' | 'AC1021' | 'AC1024' | 'AC1027' | 'AC1032'
export interface DxfLayer {
  name: string
  color?: number
  flags?: number
  trueColor?: number
  colorName?: string
  lineType?: string
  plot?: boolean
  lineWeight?: number
  plotStyle?: string
  material?: string
  visualStyle?: string
  xdata?: readonly DxfExtendedData[]
}
export interface DxfBlock {
  flags?: number
  description?: string
  path?: string
  beginStyle?: DxfBoundaryStyle
  endStyle?: DxfBoundaryStyle
  record?: DxfBlockProperties
  xdata?: readonly DxfExtendedData[]
  name: string
  base?: DxfPoint
  entities: readonly DxfEntity[]
}
export interface DxfDrawingOptions extends DxfAttachmentOptions, DxfLayoutOptions, DxfTabularOptions {
  applications?: readonly DxfAppId[]
  lineTypes?: readonly DxfLineType[]
  textStyles?: readonly DxfTextStyle[]
  viewTables?: readonly DxfViewTableEntry[]
  mlineStyles?: readonly DxfMlineStyle[]
  dimensionStyles?: readonly DxfDimensionStyle[]
  classes?: readonly DxfClass[]
  version?: DxfVersion
  format?: DxfFormat
  units?: number
  layers?: readonly DxfLayer[]
  blocks?: readonly DxfBlock[]
  entities?: readonly DxfEntity[]
  paperSpace?: readonly DxfEntity[]
}

function symbol(name: string): string {
  if (!name.trim() || /[\x00-\x1f<>/\\":;?*|=]/.test(name)) throw new RangeError('Invalid DXF symbol ' + name)
  return name.toUpperCase()
}

function blockName(name: string): string {
  if (/^\*[DUAXTE]\d+$/i.test(name)) return name.toUpperCase()
  return symbol(name)
}

interface MlineEntry {
  style: DxfMlineStyle
  handle: string
}

function bindMline(e: DxfEntity & DxfMline, entry: MlineEntry | undefined): DxfEntity {
  if (!entry) throw new RangeError('Undefined DXF multiline style ' + e.style)
  const count = entry.style.elements.length
  if (e.elementCount !== undefined && e.elementCount !== count) throw new RangeError('DXF multiline style count mismatch')
  return { ...e, style: entry.style.name, styleHandle: entry.handle, elementCount: count }
}

function existingMline(doc: DxfDocument, name: string): MlineEntry | undefined {
  const objects = dxfRecords(doc, 'OBJECTS')
  const root = objects[0]
  if (root?.type !== 'DICTIONARY') return
  const id = dxfDictionary(root).get('ACAD_MLINESTYLE')
  if (!id) return
  const dict = objects.find(r => r.type === 'DICTIONARY' && dxfValue(r, 5) === id)
  if (!dict) throw new SyntaxError('Missing DXF multiline style dictionary')
  for (const [key, handle] of dxfDictionary(dict)) {
    if (key.toUpperCase() !== name.toUpperCase()) continue
    const r = objects.find(r => r.type === 'MLINESTYLE' && dxfValue(r, 5) === handle)
    if (!r) throw new SyntaxError('Missing DXF multiline style object')
    return { style: { ...dxfMlineStyle(r), name: key }, handle }
  }
}

export function createDxf(options: DxfDrawingOptions = {}): DxfDocument {
  const version = options.version ?? 'AC1032'
  if (!/^AC10(?:06|09|12|14|15|18|21|24|27|32)$/.test(version)) throw new RangeError('Unsupported DXF creation version ' + version)
  const modern = version >= 'AC1012', layouts = version >= 'AC1015'
  const g: DxfGroup[] = []
  let counter = 1
  const handle = () => (counter++).toString(16).toUpperCase()
  const section = (name: string) => g.push(tag(0, 'SECTION'), tag(2, name))
  const end = () => g.push(tag(0, 'ENDSEC'))
  const layers = new Map<string, DxfLayer>()
  for (const l of options.layers ?? []) {
    const key = layerKey(l.name)
    if (layers.has(key)) throw new RangeError('Duplicate layer ' + l.name)
    layers.set(key, l)
  }
  if (!layers.has('0')) layers.set('0', { name: '0' })
  const names = new Map<string, DxfBlock>()
  for (const b of options.blocks ?? []) {
    const key = blockName(b.name)
    if (names.has(key)) throw new RangeError('Duplicate block ' + b.name)
    names.set(key, b)
  }
  const sheets = new LayoutWriter(options, layouts, handle)
  const spaces = sheets.spaces
  const tabular = new TableWriter(options, layouts, handle)
  for (const block of options.blocks ?? []) tabular.plan(block.entities, names)
  tabular.plan(options.entities ?? [], names)
  for (const space of spaces) tabular.plan(space.items, names)
  const blocks = [...names.values()]
  // Topological removal also detects cycles across forward block references.
  const incoming = new Map(Array.from(names.keys(), key => [key, 0]))
  const edges = new Map<string, string[]>()
  for (const [name, block] of names) {
    const targets: string[] = []
    for (const e of block.entities) {
      if (e.type !== 'INSERT' && e.type !== 'ACAD_TABLE') continue
      const key = e.type === 'ACAD_TABLE' ? tabular.name(e) : blockName(e.name)
      if (!names.has(key)) throw new RangeError('Undefined DXF block ' + key)
      incoming.set(key, incoming.get(key)! + 1)
      targets.push(key)
    }
    edges.set(name, targets)
  }
  const queue = Array.from(names.keys()).filter(key => incoming.get(key) === 0)
  for (const key of queue) {
    for (const target of edges.get(key)!) {
      const count = incoming.get(target)! - 1
      incoming.set(target, count)
      if (count === 0) queue.push(target)
    }
  }
  if (queue.length !== names.size) throw new RangeError('Circular DXF block reference')
  const classes = new Map<string, DxfClass>()
  const classCounts = new Map<string, number>()
  for (const entry of options.classes ?? []) {
    if (!modern) throw new RangeError('CLASSES requires AC1012')
    if (entry.instances !== undefined && version < 'AC1018') throw new RangeError('CLASS count requires AC1018')
    const key = coordinationName(entry.name)
    if (classes.has(key)) throw new RangeError('Duplicate DXF class ' + entry.name)
    classes.set(key, entry)
  }
  const styles = new Map<string, DxfDimensionStyle>()
  for (const style of options.dimensionStyles ?? []) {
    const key = symbol(style.name)
    if (styles.has(key)) throw new RangeError('Duplicate DXF dimension style ' + style.name)
    styles.set(key, style)
  }
  const mlines = new Map<string, MlineEntry>()
  for (const style of options.mlineStyles ?? []) {
    if (!modern) throw new RangeError('MLINESTYLE requires AC1012')
    const key = symbol(style.name)
    if (mlines.has(key)) throw new RangeError('Duplicate DXF multiline style ' + style.name)
    mlines.set(key, { style, handle: handle() })
  }
  const attachments = new AttachmentWriter(options, handle)
  if (version < 'AC1027' && attachments.counts.has('ACDBNAVISWORKSMODELDEF')) throw new RangeError('DXF coordination models require AC1027')
  if (!modern && attachments.counts.size) throw new RangeError('DXF attachment objects require AC1012')
  function emit(e: DxfEntity, owner: string, paper = false) {
    const entity = e.type === 'ACAD_TABLE' ? tabular.bind(e) : e.type === 'MLINE' ? bindMline(e, mlines.get(symbol(e.style))) : e
    return emitEntity(g, entity, version, owner, handle, attachments, paper)
  }
  function emitPaper(space: LayoutSpace) {
    for (const entity of space.items) {
      const id = emit(entity, space.owner, true)
      if (entity.type === 'VIEWPORT') space.viewports.push(id)
    }
  }
  const apps = new Set(['ACAD'])
  const applicationRows = new Map<string, DxfAppId>()
  for (const app of options.applications ?? []) {
    if (version < 'AC1009') throw new RangeError('APPID requires AC1009')
    const key = app.name.toUpperCase()
    if (applicationRows.has(key)) throw new RangeError('Duplicate DXF application ' + app.name)
    applicationRows.set(key, app)
  }
  for (const layer of layers.values()) for (const entry of layer.xdata ?? []) apps.add(entry.application)
  function collect(entities: readonly DxfEntity[]) {
    for (const e of entities) {
      const name = e.type === 'CUSTOM' ? e.name : e.type === 'ACAD_PROXY_ENTITY'
        ? proxySourceClass(e, options.classes ?? []).name : coordinationName(e.type)
      if (e.type === 'DIMENSION' || e.type === 'ARC_DIMENSION' || e.type === 'LARGE_RADIAL_DIMENSION' ||
        e.type === 'LEADER' || e.type === 'TOLERANCE') {
        const style = e.style ?? 'STANDARD'
        if (version >= 'AC1009' && !styles.has(symbol(style))) styles.set(symbol(style), { name: style })
      }
      if ('xdata' in e) for (const x of e.xdata ?? []) apps.add(x.application)
      if (e.type === 'IMAGE') attachments.counts.set('IMAGEDEF_REACTOR', (attachments.counts.get('IMAGEDEF_REACTOR') ?? 0) + 1)
      const entry = classes.get(name) ?? drawingClass(name)
      if (entry) {
        if (!entry.isEntity) throw new RangeError('DXF class is not an entity ' + name)
        classes.set(name, entry)
        classCounts.set(name, (classCounts.get(name) ?? 0) + 1)
      }
      if (e.layer !== undefined && !layers.has(layerKey(e.layer))) layers.set(layerKey(e.layer), { name: e.layer })
      if ((e.type === 'INSERT' || e.type === 'POLYLINE') && e.sequenceEnd?.layer && !layers.has(layerKey(e.sequenceEnd.layer))) {
        layers.set(layerKey(e.sequenceEnd.layer), { name: e.sequenceEnd.layer })
      }
      if (e.type === 'INSERT' && !names.has(blockName(e.name))) throw new RangeError('Undefined DXF block ' + e.name)
      for (const field of e.extra ?? []) if (field.code === 1001) apps.add(String(field.value))
    }
  }
  for (const b of blocks) {
    if (!modern && b.record) throw new RangeError('BLOCK_RECORD requires AC1012')
    for (const entry of b.record?.xdata ?? []) apps.add(entry.application)
    for (const entry of b.xdata ?? []) apps.add(entry.application)
    for (const marker of [b.beginStyle, b.endStyle]) {
      if (marker?.layer && !layers.has(layerKey(marker.layer))) layers.set(layerKey(marker.layer), { name: marker.layer })
    }
    collect(b.entities)
  }
  collect(options.entities ?? [])
  for (const space of spaces) collect(space.items)
  for (const [type, count] of [...attachments.counts, ...tabular.counts]) {
    const name = coordinationName(type)
    const entry = classes.get(name) ?? drawingClass(name)!
    if (entry.isEntity) throw new RangeError('DXF class is not an object ' + name)
    classes.set(name, entry)
    classCounts.set(name, count)
  }
  const seed = tag(5, '')
  section('HEADER')
  g.push(tag(9, '$ACADVER'), tag(1, version), tag(9, '$DWGCODEPAGE'), tag(3, 'ANSI_1252'))
  if (options.paperLayouts) g.push(tag(9, '$TILEMODE'), tag(70, 0))
  if (!modern) g.push(tag(9, '$HANDLING'), tag(70, 1))
  g.push(tag(9, '$HANDSEED'), seed, tag(9, '$INSBASE'), ...point(10, [0, 0]))
  if (options.units !== undefined) {
    if (!layouts || !Number.isInteger(options.units) || options.units < 0 || options.units > 24) throw new RangeError('Invalid DXF insertion units for version')
    g.push(tag(9, '$INSUNITS'), tag(70, options.units))
  }
  end()
  if (modern) {
    section('CLASSES')
    for (const entry of classes.values()) {
      const count = classCounts.get(coordinationName(entry.name)) ?? 0
      if (entry.instances !== undefined && entry.instances !== count) throw new RangeError('Incorrect DXF class count')
      g.push(...dxfClassGroups(version >= 'AC1018' ? { ...entry, instances: count } : entry))
    }
    end()
  }
  section('TABLES')
  function table(name: string, subclass: string, rows: DxfGroup[][], reserved?: readonly string[]) {
    const id = handle()
    g.push(tag(0, 'TABLE'), tag(2, name))
    if (modern) g.push(tag(5, id), tag(330, '0'), tag(100, 'AcDbSymbolTable'))
    g.push(tag(70, rows.length))
    if (name === 'DIMSTYLE' && layouts) g.push(tag(100, 'AcDbDimStyleTable'), tag(71, 0))
    const ids: string[] = []
    for (const row of rows) {
      g.push(tag(0, name))
      if (modern) {
        const key = reserved ? reserved[ids.length]! : handle()
        ids.push(key)
        g.push(tag(name === 'DIMSTYLE' ? 105 : 5, key), tag(330, id), tag(100, 'AcDbSymbolTableRecord'), tag(100, 'AcDb' + subclass + 'TableRecord'))
      }
      for (const group of row) g.push(group)
    }
    g.push(tag(0, 'ENDTAB'))
    return ids
  }
  const viewTables = new Map<string, DxfGroup[][]>()
  const viewNames = new Set<string>()
  for (const v of options.viewTables ?? []) {
    const name = v.type === 'VPORT' && v.name.toUpperCase() === '*ACTIVE' ? '*ACTIVE' : symbol(v.name)
    const key = v.type + '/' + name
    if (v.type !== 'VPORT' && viewNames.has(key)) throw new RangeError('Duplicate DXF view table name ' + v.name)
    viewNames.add(key)
    for (const x of v.xdata ?? []) apps.add(x.application)
    if (!viewTables.has(v.type)) viewTables.set(v.type, [])
    viewTables.get(v.type)!.push(dxfViewTableFields(v))
  }
  const modelViews = viewTables.has('VPORT') ? table('VPORT', 'Viewport', viewTables.get('VPORT')!) : []
  const styleFields = styleRows(options.textStyles ?? [], version)
  const styleIds = new Map<string, string>()
  const reserved = modern && options.lineTypes?.length ? styleFields.map(row => {
    const shape = !!(Number(row.find(g => g.code === 70)!.value) & 1)
    const id = handle()
    styleIds.set(styleKey(String(row.find(g => g.code === (shape ? 3 : 2))!.value), shape), id)
    return id
  }) : undefined
  const patterns = patternRows(options.lineTypes ?? [], styleIds, version)
  const lineNames = new Set(patterns.map(row => String(row[0]!.value).toUpperCase()))
  table('LTYPE', 'Linetype', patterns)
  table('LAYER', 'Layer', Array.from(layers.values(), layer => {
    if (layer.lineType && !lineNames.has(layer.lineType.toUpperCase())) throw new RangeError('Undefined DXF layer line type ' + layer.lineType)
    return newLayerFields(layer, version)
  }))
  const [textStyle] = table('STYLE', 'TextStyle', styleFields, reserved)
  if (viewTables.has('VIEW')) table('VIEW', 'View', viewTables.get('VIEW')!)
  if (viewTables.has('UCS')) table('UCS', 'UCS', viewTables.get('UCS')!)
  for (const name of apps) if (!applicationRows.has(name.toUpperCase())) applicationRows.set(name.toUpperCase(), { name })
  if (version >= 'AC1009') table('APPID', 'RegApp', Array.from(applicationRows.values(), dxfAppIdFields))
  if (styles.size) {
    if (version < 'AC1009') throw new RangeError('Dimension styles require AC1009')
    table('DIMSTYLE', 'DimStyle', Array.from(styles.values(), style => {
      const fields = dxfDimensionStyleFields(style)
      if (layouts && textStyle && !fields.some(g => g.code === 340)) fields.push(tag(340, textStyle))
      return fields
    }))
  }
  const entries = [...(modern ? spaces : []), ...blocks.map(b => ({ name: b.name, owner: '', layout: '0', title: '' }))]
  if (modern) {
    const id = handle()
    g.push(tag(0, 'TABLE'), tag(2, 'BLOCK_RECORD'), tag(5, id), tag(330, '0'), tag(100, 'AcDbSymbolTable'), tag(70, entries.length))
    for (const item of entries) {
      item.owner = handle()
      tabular.handles.set(item.name.toUpperCase(), item.owner)
      g.push(tag(0, 'BLOCK_RECORD'), tag(5, item.owner), tag(330, id), tag(100, 'AcDbSymbolTableRecord'), tag(100, 'AcDbBlockTableRecord'))
      const block = names.get(item.name.toUpperCase())
      for (const group of newBlockFields(item.name, item.layout, block?.record, version)) g.push(group)
    }
    g.push(tag(0, 'ENDTAB'))
  }
  end()
  if (entries.length) {
    section('BLOCKS')
    for (const item of entries) {
      const block = names.get(item.name.toUpperCase())
      const variable = block?.entities.some(e => e.type === 'ATTDEF' && !((e.flags ?? 0) & 2))
      const flags = (block?.flags ?? 0) | (variable ? 2 : 0) | (block?.name.startsWith('*') ? 1 : 0)
      if (block?.path && !(flags & 12)) throw new RangeError('DXF external block path requires reference or overlay flags')
      const [x, y, z = 0] = block?.base ?? [0, 0]
      const owner = modern ? item.owner : undefined
      for (const field of dxfBlockBoundaryGroups({
        layer: '0', ...block?.beginStyle, type: 'BLOCK', handle: handle(), owner, name: item.name,
        flags, base: [x, y, z], alternateName: item.name, path: block?.path ?? '', description: block?.description, xdata: block?.xdata
      }, version)) g.push(field)
      if ('spec' in item && item !== spaces[0] && item !== spaces[1]) emitPaper(item)
      for (const e of block?.entities ?? []) emit(e, item.owner)
      for (const field of dxfBlockBoundaryGroups({
        layer: '0', ...block?.endStyle, type: 'ENDBLK', handle: handle(), owner
      }, version)) g.push(field)
    }
    end()
  }
  section('ENTITIES')
  for (const e of options.entities ?? []) emit(e, spaces[0]!.owner)
  emitPaper(spaces[1]!)
  end()
  if (modern) {
    section('OBJECTS')
    const root = handle(), dict = handle()
    g.push(tag(0, 'DICTIONARY'), tag(5, root), tag(330, '0'), tag(100, 'AcDbDictionary'), tag(281, 1))
    attachments.root(g)
    tabular.root(g)
    const mlineDict = mlines.size ? handle() : undefined
    if (mlineDict) g.push(tag(3, 'ACAD_MLINESTYLE'), tag(350, mlineDict))
    if (layouts) {
      sheets.root(g)
      sheets.objects(g, root, dict, modelViews)
    }
    attachments.objects(g, root)
    tabular.objects(g, root)
    if (mlineDict) {
      g.push(tag(0, 'DICTIONARY'), tag(5, mlineDict), tag(330, root), tag(100, 'AcDbDictionary'), tag(281, 1))
      for (const entry of mlines.values()) g.push(tag(3, entry.style.name), tag(350, entry.handle))
      for (const entry of mlines.values()) {
        g.push(tag(0, 'MLINESTYLE'), tag(5, entry.handle), tag(102, '{ACAD_REACTORS'), tag(330, mlineDict),
          tag(102, '}'), tag(330, mlineDict))
        for (const field of dxfMlineStyleFields(entry.style)) g.push(field)
      }
    }
    end()
  }
  g.push(tag(0, 'EOF'))
  seed.value = handle()
  return { format: options.format ?? 'ascii', groups: g }
}

/** Reserve all handles and compute changes against one immutable set of offsets. */
export function drawingEdit(doc: DxfDocument, version: string) {
  const seed = dxfHeader(doc, '$HANDSEED')[0]
  let next = 1n
  const reserved = new Set<string>()
  let keyClass = '', inKeyList = false, inDataRecord = false
  for (const g of doc.groups) {
    if (g.code === 0) {
      inDataRecord = g.value === 'ACDSRECORD'
      keyClass = g.value === 'SORTENTSTABLE' ? 'AcDbSortentsTable' : g.value === 'LIGHTLIST' ? 'AcDbLightList' : ''
      inKeyList = false
    }
    if (keyClass && g.code === 100 && g.value === keyClass) inKeyList = true
    // A missing reference must not become a link to a newly allocated object.
    if (((g.code === 320 && inDataRecord) || g.code >= 330 && g.code <= 369 || g.code >= 390 && g.code <= 399 ||
      g.code === 480 || g.code === 481 || g.code === 1005) && typeof g.value === 'string' && /^[a-f0-9]{1,16}$/i.test(g.value)) {
      reserved.add(objectId(g.value))
    }
    if (inKeyList) continue
    if ((g.code === 5 || g.code === 105) && typeof g.value === 'string' && /^[a-f0-9]{1,16}$/i.test(g.value)) {
      const id = BigInt('0x' + g.value) + (g === seed ? 0n : 1n)
      if (id > next) next = id
    }
  }
  const current = () => {
    while (reserved.has(next.toString(16).toUpperCase())) next++
    if (next > 0xffffffffffffffffn) throw new RangeError('DXF handle space exhausted')
    return next.toString(16).toUpperCase()
  }
  const handle = () => {
    const value = current()
    next++
    return value
  }
  const inserts: { at: number; end?: number; groups: DxfGroup[] }[] = []
  const counts: [DxfGroup, number][] = []
  function commit(type: string, entity: boolean, reactor = false) {
    const needed = new Map([[type, 1]])
    if (reactor) needed.set('IMAGEDEF_REACTOR', 1)
    commitClasses(needed, entity ? type : undefined)
  }
  function commitClasses(needed: ReadonlyMap<string, number>, entity?: string) {
    const declared = dxfRecords(doc, 'CLASSES')
    const additions: DxfGroup[] = []
    for (const [name, amount] of needed) {
      const isEntity = entity === name
      const existing = declared.find(r => coordinationName(String(dxfValue(r, 1))) === name)
      if (existing) {
        if (dxfValue(existing, 281) !== Number(isEntity)) throw new RangeError('Incorrect DXF class kind ' + name)
        const field = existing.groups.find(g => g.code === 91)
        if (field && typeof field.value === 'number') counts.push([field, field.value + amount])
      } else {
        const entry = drawingClass(name)
        if (!entry) continue
        if (entry.isEntity !== isEntity) throw new RangeError('Incorrect DXF class kind ' + name)
        if (version >= 'AC1018') entry.instances = amount
        additions.push(...dxfClassGroups(entry))
      }
    }
    if (additions.length) {
      const sections = dxfSections(doc)
      const classes = sections.find(s => s.name === 'CLASSES')
      if (classes) inserts.push({ at: classes.end, groups: additions })
      else {
        const at = sections.find(s => s.name !== 'HEADER')?.start ?? sections[0]!.end + 1
        inserts.unshift({ at, groups: [tag(0, 'SECTION'), tag(2, 'CLASSES'), ...additions, tag(0, 'ENDSEC')] })
      }
    }

    const nextHandle = current()
    const updated: DxfGroup[] = []
    let offset = 0
    for (const { at, end, groups } of inserts.sort((a, b) => a.at - b.at)) {
      if (at < offset) throw new RangeError('Overlapping DXF edits')
      while (offset < at) updated.push(doc.groups[offset++]!)
      for (const g of groups) updated.push(g)
      if (end !== undefined) offset = end
    }
    while (offset < doc.groups.length) updated.push(doc.groups[offset++]!)
    doc.groups = updated
    for (const [count, value] of counts) count.value = value
    if (seed) seed.value = nextHandle
    else if (version >= 'AC1012') setDxfHeader(doc, '$HANDSEED', [tag(5, nextHandle)])
  }
  return { current, handle, inserts, counts, commit, commitClasses }
}

/** Register a new file definition, including its parent dictionaries. */
export function appendDxfDefinition(doc: DxfDocument, entry: DxfNamedDefinition): string {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1012') throw new RangeError('DXF definitions require AC1012')
  const edit = drawingEdit(doc, version)
  if (version < 'AC1027' && entry.definition.type === 'ACDBNAVISWORKSMODELDEF') throw new RangeError('DXF coordination models require AC1027')
  const result = planDefinition(doc, entry, edit.handle, edit.inserts)
  edit.commit(coordinationName(entry.definition.type), false)
  return result
}

/** Append to the model, the active sheet or a named layout. VIEWPORT and paper OLE frames default to paper. */
export function appendDxfEntity(doc: DxfDocument, entity: DxfEntity, space: 'model' | 'paper' | { layout: string } = entity.type === 'VIEWPORT' || (entity.type === 'OLE2FRAME' && entity.paper) ? 'paper' : 'model'): string {
  const version = dxfVersion(doc) || 'AC1009'
  if (!/^AC\d{4}$/.test(version) || version < 'AC1006') {
    throw new RangeError('Entity creation requires R10 or later')
  }
  const edit = drawingEdit(doc, version)
  const { first, type } = planEntity(doc, entity, version, edit, space)
  edit.commit(coordinationName(type), true, entity.type === 'IMAGE')
  return first
}

export function planEntity(doc: DxfDocument, entity: DxfEntity, version: string, edit: ReturnType<typeof drawingEdit>,
  space: 'model' | 'paper' | { layout: string }, applications?: readonly DxfExtendedData[]) {
  const section = dxfSections(doc).find(s => s.name === 'ENTITIES')
  if (!section) throw new RangeError('Missing DXF ENTITIES section')
  const tables = dxfRecords(doc, 'TABLES')
  if (entity.type === 'INSERT' && !dxfRecords(doc, 'BLOCKS').some(r =>
    r.type === 'BLOCK' && String(dxfValue(r, 2)).toUpperCase() === entity.name.toUpperCase())) {
    throw new RangeError('Undefined DXF block ' + entity.name)
  }
  const destination = typeof space === 'object' ? layoutDestination(doc, space.layout) : undefined
  const paper = destination ? destination.paper : space === 'paper'
  const target = destination?.block ?? (paper ? '*PAPER_SPACE' : '*MODEL_SPACE')
  const block = tables.find(r => r.type === 'BLOCK_RECORD' && String(dxfValue(r, 2)).toUpperCase() === target)
  const owner = block ? dxfValue(block, 5) : '0'
  if (typeof owner !== 'string') throw new SyntaxError('Invalid DXF space handle')
  const { handle, counts, inserts } = edit
  const pending: DxfGroup[] = []
  const attachments = new AppendAttachments(doc, handle)
  const bound = entity.type === 'MLINE' ? bindMline(entity, existingMline(doc, entity.style))
    : entity.type === 'ACAD_TABLE' ? planTable(doc, entity, version, edit,
      (out, e, id) => emitEntity(out, e, version, id, handle, attachments))
      : entity
  const first = emitEntity(pending, bound, version, owner, handle, attachments, paper)
  if ((entity.type === 'MULTILEADER' || entity.type === 'MLEADER') && entity.properties.style && objectId(entity.properties.style) !== '0') {
    const key = objectId(entity.properties.style)
    const style = dxfRecords(doc, 'OBJECTS').find(r => r.type === 'MLEADERSTYLE' && objectId(String(dxfValue(r, 5))) === key)
    if (!style) throw new RangeError('Missing DXF leader style ' + key)
    reactors(edit, style, first, true)
  }
  const registrations = new Map<string, Set<string>>()
  if (applications?.length) registrations.set('APPID', new Set(applications.map(x => x.application)))
  if (entity.layer !== undefined) {
    layerKey(entity.layer)
    registrations.set('LAYER', new Set([entity.layer]))
  }
  if ((entity.type === 'POLYLINE' || entity.type === 'INSERT') && entity.sequenceEnd?.layer) {
    layerKey(entity.sequenceEnd.layer)
    if (!registrations.has('LAYER')) registrations.set('LAYER', new Set())
    registrations.get('LAYER')!.add(entity.sequenceEnd.layer)
  }
  for (const g of pending) {
    if (g.code !== 1001 || typeof g.value !== 'string') continue
    if (!registrations.has('APPID')) registrations.set('APPID', new Set())
    registrations.get('APPID')!.add(g.value)
  }
  // Allocate all handles before modifying any existing table or header.
  inserts.push({ at: destination?.end ?? section.end, groups: pending }, ...attachments.inserts)
  const type = entity.type === 'CUSTOM' ? entity.name : entity.type === 'ACAD_PROXY_ENTITY'
    ? proxySourceClass(entity, dxfClasses(doc)).name : entity.type
  if (registrations.size) {
    for (const table of dxfTables(doc)) {
      const names = registrations.get(table.name.toUpperCase())
      if (!names) continue
      const seen = new Set(table.records.map(r => String(dxfValue(r, 2)).toUpperCase()))
      const groups: DxfGroup[] = []
      for (const name of names) {
        if (seen.has(name.toUpperCase())) continue
        seen.add(name.toUpperCase())
        const layer = table.name.toUpperCase() === 'LAYER'
        groups.push(tag(0, table.name))
        if (version >= 'AC1012') {
          const tableId = dxfValue(table.header, 5)
          if (typeof tableId !== 'string') throw new SyntaxError('Missing DXF table handle')
          groups.push(tag(5, handle()), tag(330, tableId), tag(100, 'AcDbSymbolTableRecord'),
            tag(100, layer ? 'AcDbLayerTableRecord' : 'AcDbRegAppTableRecord'))
        }
        groups.push(tag(2, name), tag(70, 0))
        if (layer) groups.push(tag(62, 7), tag(6, 'CONTINUOUS'))
      }
      if (!groups.length) continue
      const count = table.header.groups.find(g => g.code === 70)
      if (count && typeof count.value === 'number' && count.value < seen.size) counts.push([count, seen.size])
      inserts.push({ at: table.end.start, groups })
    }
  }
  return { first, type }
}
