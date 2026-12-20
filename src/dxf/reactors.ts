import type { DxfRecord } from './document.js'
import type { drawingEdit } from './drawing.js'
import { objectId } from './namedobjects.js'
import { tag } from './fields.js'

type Edit = ReturnType<typeof drawingEdit>
export function reactors(edit: Edit, r: DxfRecord, id: string, add: boolean) {
  let start = -1, end = -1
  for (let i = 0; i < r.groups.length; i++) {
    const g = r.groups[i]!
    if (g.code === 100) break
    if (g.code === 102 && g.value === '{ACAD_REACTORS') start = i
    if (start >= 0 && g.code === 102 && g.value === '}') { end = i; break }
  }
  if (start < 0) {
    if (!add) throw new SyntaxError('Missing DXF object reactor')
    const at = r.start + r.groups.findIndex(g => g.code === 5) + 1
    edit.inserts.push({ at, groups: [tag(102, '{ACAD_REACTORS'), tag(330, id), tag(102, '}')] })
    return
  }
  if (end < 0) throw new SyntaxError('Unclosed DXF object reactors')
  const refs = r.groups.slice(start + 1, end)
  const pos = refs.findIndex(g => g.code === 330 && objectId(String(g.value)) === id)
  if (add) {
    if (pos === -1) edit.inserts.push({ at: r.start + end, groups: [tag(330, id)] })
  } else {
    if (pos < 0) throw new SyntaxError('Missing DXF object reactor')
    const at = r.start + start
    if (refs.length === 1) edit.inserts.push({ at, end: r.start + end + 1, groups: [] })
    else edit.inserts.push({ at: at + pos + 1, end: at + pos + 2, groups: [] })
  }
}
