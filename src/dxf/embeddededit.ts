import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfVersion, type DxfRecord } from './document.js'
import { dxfDictionaryIndex, dxfDictionaryEntry, planNamedBody, registerData, validRecord } from './directories.js'
import { objectOwner, recordId } from './namedobjects.js'
import { drawingEdit } from './drawing.js'
import { replaceGraphics } from './proxygraphics.js'
import { dxfOleFrame, dxfOleFrameFields, dxfVbaProject, dxfVbaProjectFields, type DxfOleFrame, type DxfVbaProject } from './embedded.js'

const projectPath = ['ACAD_VBA', 'VBAProject'] as const

export function dxfVbaProjectRecord(doc: DxfDocument): DxfRecord | undefined {
  const index = dxfDictionaryIndex(doc)
  const owner = dxfDictionaryEntry(index, [projectPath[0]])
  if (!owner) return
  const project = dxfDictionaryEntry(index, [projectPath[1]], recordId(owner))
  if (!project) return
  if (project.type !== 'VBA_PROJECT' || objectOwner(project) !== recordId(owner)) throw new SyntaxError('Invalid DXF project dictionary entry')
  return project
}

export function appendDxfVbaProject(doc: DxfDocument, v: DxfVbaProject): string {
  const { id, edit } = planNamedBody(doc, 'VBA_PROJECT', projectPath, dxfVbaProjectFields(v))
  registerData(doc, edit, v)
  edit.commit('VBA_PROJECT', false)
  return id
}

function update(doc: DxfDocument, r: DxfRecord, body: DxfGroup[], v: DxfOleFrame | DxfVbaProject) {
  validRecord(doc, r)
  const start = r.groups.findIndex(g => g.code === 100 && g.value === body[0]!.value)
  if (start < 0) throw new SyntaxError('Missing DXF embedded subclass')
  const groups = r.groups.slice(0, start)
  for (const g of body) groups.push(g)
  for (let j = start + 1; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 100 || g.code === 102) throw new RangeError('Unsupported DXF embedded extension')
    if (g.code === 1001 && v.xdata === undefined) {
      for (let k = j; k < r.groups.length; k++)groups.push(r.groups[k]!)
      break
    }
    if (g.code === 999) groups.push(g)
  }
  const edit = drawingEdit(doc, dxfVersion(doc))
  const changed = v.type !== 'VBA_PROJECT' && groups.some(g => g.code === 100 && g.value === 'AcDbEntity') ?
    replaceGraphics({ ...r, groups }, null) : groups
  edit.inserts.push({ at: r.start, end: r.end, groups: changed })
  registerData(doc, edit, v)
  edit.commitClasses(new Map())
}

export function setDxfOleFrame(doc: DxfDocument, r: DxfRecord, v: DxfOleFrame): void {
  const old = dxfOleFrame(r)
  if (old.type !== v.type) throw new RangeError('Cannot change DXF OLE frame type')
  if (old.type === 'OLE2FRAME' && v.type === 'OLE2FRAME') {
    if (v.paper !== undefined && old.paper !== v.paper) throw new RangeError('Move the DXF OLE frame to its destination space first')
    v = { ...v, paper: old.paper }
  }
  update(doc, r, dxfOleFrameFields(v), v)
}

export function setDxfVbaProject(doc: DxfDocument, r: DxfRecord, v: DxfVbaProject): void {
  dxfVbaProject(r)
  update(doc, r, dxfVbaProjectFields(v), v)
}
