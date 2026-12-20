import { objectId as fieldId, recordId, extensionId } from './namedobjects.js'
import { drawingEdit } from './drawing.js'
import { dxfRecords, dxfSections, dxfVersion, type DxfRecord } from './document.js'
import { dxfDictionary, dxfHandles } from './sections.js'
import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfText } from './entities.js'
import { tag } from './fields.js'
import { dxfFieldFields, dxfFieldListFields } from './fielddata.js'
import { indexFields, dxfFieldText, dxfFieldTextChecksum, fieldNodes, type DxfFieldTree } from './fieldlinks.js'

function dictionary(g: DxfGroup[], id: string, owner: string, reactor: boolean) {
  g.push(tag(0, 'DICTIONARY'), tag(5, id))
  if (reactor) g.push(tag(102, '{ACAD_REACTORS'), tag(330, owner), tag(102, '}'))
  g.push(tag(330, owner), tag(100, 'AcDbDictionary'), tag(280, 1), tag(281, 1))
}
function end(r: DxfRecord) {
  const pos = r.groups.findIndex(g => g.code === 1001)
  return pos === -1 ? r.end : r.start + pos
}

/** Attach a complete field tree to text that already matches the saved display. */
export function appendDxfTextField(doc: DxfDocument, owner: DxfRecord, tree: DxfFieldTree): string {
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1015') throw new RangeError('DXF field registration requires AC1015')
  if (!['TEXT', 'MTEXT', 'ATTDEF', 'ATTRIB'].includes(owner.type)) throw new RangeError('Invalid DXF text field owner')
  const obj = dxfSections(doc).find(s => s.name === 'OBJECTS')
  const objects = dxfRecords(doc, 'OBJECTS'), root = objects[0]
  if (!obj || root?.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF root dictionary')
  const handles = dxfHandles(doc), ownerId = recordId(owner)
  const actual = handles.get(ownerId)
  if (actual?.start !== owner.start || actual.type !== owner.type || actual.groups.length !== owner.groups.length ||
    owner.groups.some((g, i) => actual.groups[i] !== g)) throw new RangeError('Stale DXF text owner')
  const display = dxfFieldText(tree)
  if (dxfText(owner) !== display) throw new RangeError('DXF owner text differs from field display')
  const index = indexFields(handles, objects)
  if (index.issues.length) throw new SyntaxError('Inconsistent DXF field graph')
  const checksum = tree.data.find(d => d.key === 'ACFD_FIELDTEXT_CHECKSUM')?.value
  if (checksum && (checksum.code !== 140 || checksum.value !== dxfFieldTextChecksum(display))) throw new RangeError('Incorrect DXF text checksum')
  const edit = drawingEdit(doc, version)
  const added: DxfGroup[] = []
  function addKey(r: DxfRecord, key: string, id: string, code: number) {
    edit.inserts.push({ at: end(r), groups: [tag(3, key), tag(code, id)] })
  }
  const extId = extensionId(owner)
  let fieldDict: string
  if (extId) {
    const extension = handles.get(extId)
    if (extension?.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF extension dictionary')
    const ref = dxfDictionary(extension).get('ACAD_FIELD')
    if (ref) {
      fieldDict = fieldId(ref)
      const dir = handles.get(fieldDict)
      if (dir?.type !== 'DICTIONARY') throw new SyntaxError('Missing DXF field dictionary')
      if (dxfDictionary(dir).has('TEXT')) throw new RangeError('DXF text already has a field')
    } else {
      fieldDict = edit.handle()
      addKey(extension, 'ACAD_FIELD', fieldDict, 360)
      dictionary(added, fieldDict, extId, true)
    }
  } else {
    const ext = edit.handle()
    const at = owner.groups.findIndex(g => g.code === 5)
    edit.inserts.push({ at: owner.start + at + 1, groups: [tag(102, '{ACAD_XDICTIONARY'), tag(360, ext), tag(102, '}')] })
    fieldDict = edit.handle()
    dictionary(added, ext, ownerId, false)
    added.push(tag(3, 'ACAD_FIELD'), tag(360, fieldDict))
    dictionary(added, fieldDict, ext, true)
  }
  const nodes = fieldNodes(tree)
  const ids = new Map<DxfFieldTree, string>(), parents = new Map<DxfFieldTree, string>()
  parents.set(tree, fieldDict)
  for (const node of nodes) {
    const id = edit.handle()
    ids.set(node, id)
    for (const child of node.children) parents.set(child, id)
    for (const ref of node.objects) if (!handles.has(fieldId(ref))) throw new RangeError('Missing DXF field object ' + ref)
  }
  const id = ids.get(tree)!
  const dir = handles.get(fieldDict)
  if (dir) addKey(dir, 'TEXT', id, 360)
  else added.push(tag(3, 'TEXT'), tag(360, id))
  for (const node of nodes) {
    added.push(tag(0, 'FIELD'), tag(5, ids.get(node)!))
    if (node === tree) added.push(tag(102, '{ACAD_REACTORS'), tag(330, fieldDict), tag(102, '}'))
    added.push(tag(330, parents.get(node)!))
    for (const g of dxfFieldFields({ ...node, children: node.children.map(c => ids.get(c)!) })) added.push(g)
  }
  const counts = new Map([['FIELD', nodes.length]])
  const listId = dxfDictionary(root).get('ACAD_FIELDLIST')
  if (listId) {
    const list = handles.get(fieldId(listId))!
    const marker = list.groups.findIndex(g => g.code === 100 && g.value === 'AcDbIdSet')
    const position = list.groups.findIndex((g, i) => i > marker && g.code === 100 && g.value === 'AcDbFieldList')
    const count = list.groups.slice(marker + 1, position).find(g => g.code === 90)
    if (!count || typeof count.value !== 'number') throw new SyntaxError('Missing DXF field count')
    edit.counts.push([count, count.value + ids.size])
    edit.inserts.push({ at: list.start + position, groups: Array.from(ids.values(), value => tag(330, value)) })
  } else {
    const list = edit.handle(), parent = recordId(root)
    addKey(root, 'ACAD_FIELDLIST', list, 350)
    added.push(tag(0, 'FIELDLIST'), tag(5, list), tag(102, '{ACAD_REACTORS'), tag(330, parent), tag(102, '}'), tag(330, parent))
    for (const g of dxfFieldListFields({ declaredCount: ids.size, handles: [...ids.values()] })) added.push(g)
    counts.set('FIELDLIST', 1)
  }
  edit.inserts.push({ at: obj.end, groups: added })
  edit.commitClasses(counts)
  return id
}
