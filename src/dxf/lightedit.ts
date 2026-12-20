import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfSections, dxfVersion, type DxfRecord } from './document.js'
import { dxfHandles, type DxfExtendedData } from './sections.js'
import { dictionaryKey, objectId, recordId, objectOwner } from './namedobjects.js'
import { planNamedBody, registerData, validRecord } from './directories.js'
import { drawingEdit } from './drawing.js'
import { replaceGraphics } from './proxygraphics.js'
import { tag } from './fields.js'
import {
  dxfLight, dxfLightFields, dxfLightList, dxfLightListFields, dxfResolveLightList,
  dxfSun, dxfSunFields, dxfSunStudy, dxfSunStudyFields,
  type DxfLight, type DxfLightList, type DxfSun, type DxfSunStudy
} from './lighting.js'

function checkLights(doc: DxfDocument, v: DxfLightList) {
  for (const link of dxfResolveLightList(v, dxfHandles(doc))) {
    if (link.status !== 'ok') throw new RangeError('Invalid DXF light reference ' + link.handle + ' ' + link.status)
  }
}
function checkStudy(doc: DxfDocument, v: DxfSunStudy) {
  const index = dxfHandles(doc)
  for (const [handle, kind] of [[v.pageSetup, 'PLOTSETTINGS'], [v.view, 'VIEW'], [v.visualStyle, 'VISUALSTYLE'], [v.textStyle, 'STYLE']] as const) {
    const key = objectId(handle)
    if (key !== '0' && index.get(key)?.type !== kind) throw new RangeError('Invalid DXF study pointer to ' + kind)
  }
}

export function appendDxfLightList(doc: DxfDocument, name: string, v: DxfLightList): string {
  dictionaryKey(name)
  checkLights(doc, v)
  const { id, edit } = planNamedBody(doc, 'LIGHTLIST', ['ACAD_LIGHT', name], dxfLightListFields(v))
  registerData(doc, edit, v)
  edit.commit('LIGHTLIST', false)
  return id
}
export function appendDxfSunStudy(doc: DxfDocument, v: DxfSunStudy): string {
  dictionaryKey(v.name)
  checkStudy(doc, v)
  const { id, edit } = planNamedBody(doc, 'SUNSTUDY', ['ACAD_SUNSTUDY', v.name], dxfSunStudyFields(v))
  registerData(doc, edit, v)
  edit.commit('SUNSTUDY', false)
  return id
}

function sunLink(owner: DxfRecord) {
  if (!['VIEW', 'VPORT', 'VIEWPORT'].includes(owner.type)) throw new RangeError('Expected a DXF view or viewport')
  const first = owner.groups.findIndex(g => g.code === 1001)
  const end = first < 0 ? owner.groups.length : first
  let depth = 0
  for (let at = 0; at < end; at++) {
    const g = owner.groups[at]!
    if (g.code === 102) {
      if (String(g.value).startsWith('{')) depth++
      else if (String(g.value).endsWith('}')) depth--
    } else if (!depth && g.code === 361) return { at, count: 1, key: objectId(String(g.value)) }
  }
  return { at: end, count: 0, key: '0' }
}

export function dxfViewSun(owner: DxfRecord, index: ReadonlyMap<string, DxfRecord>): DxfRecord | undefined {
  const { key } = sunLink(owner)
  if (key === '0') return
  const row = index.get(key)
  if (row?.type !== 'SUN' || objectOwner(row) !== recordId(owner)) throw new SyntaxError('Invalid DXF sun link')
  return row
}

export function appendDxfSun(doc: DxfDocument, owner: DxfRecord, v: DxfSun): string {
  validRecord(doc, owner)
  const version = dxfVersion(doc)
  if (!/^AC\d{4}$/.test(version) || version < 'AC1015') throw new RangeError('DXF sun registration requires AC1015')
  const { at, count, key } = sunLink(owner)
  if (key !== '0') throw new RangeError('DXF view already owns a sun')
  const section = dxfSections(doc).find(s => s.name === 'OBJECTS')
  if (!section) throw new SyntaxError('Missing DXF OBJECTS section')
  const edit = drawingEdit(doc, version), id = edit.handle()
  const groups = [tag(0, 'SUN'), tag(5, id), tag(330, recordId(owner))].concat(dxfSunFields(v))
  edit.inserts.push({ at: owner.start + at, end: owner.start + at + count, groups: [tag(361, id)] }, { at: section.end, groups })
  registerData(doc, edit, v)
  edit.commit('SUN', false)
  return id
}

function update(doc: DxfDocument, r: DxfRecord, original: DxfGroup[], fields: DxfGroup[], v: { xdata?: readonly DxfExtendedData[] }) {
  validRecord(doc, r)
  const i = r.groups.findIndex(g => g.code === 100 && g.value === fields[0]!.value)
  if (i < 0) throw new SyntaxError('Missing DXF lighting subclass')
  const edit = drawingEdit(doc, dxfVersion(doc))
  // Reject edits that would erase an unrecognized extension or repeated field.
  const counts = new Map<number, number>()
  for (const g of original) {
    if (g.code === 1001) break
    counts.set(g.code, (counts.get(g.code) ?? 0) + 1)
  }
  const body = r.groups.slice(0, i).concat(fields)
  let xdata = false
  for (let j = i; j < r.groups.length; j++) {
    const g = r.groups[j]!
    if (g.code === 1001) xdata = true
    if (xdata && v.xdata === undefined) {
      for (let k = j; k < r.groups.length; k++) body.push(r.groups[k]!)
      break
    }
    if (g.code === 999) body.push(g)
    else if (!xdata) {
      const n = counts.get(g.code)
      if (!n) throw new RangeError('Unrecognized DXF lighting field ' + g.code)
      counts.set(g.code, n - 1)
    }
  }
  const groups = r.type === 'LIGHT' ? replaceGraphics({ ...r, groups: body }, null) : body
  edit.inserts.push({ at: r.start, end: r.end, groups })
  registerData(doc, edit, v)
  return edit
}

export function setDxfSun(doc: DxfDocument, r: DxfRecord, v: DxfSun): void {
  update(doc, r, dxfSunFields(dxfSun(r)), dxfSunFields(v), v).commitClasses(new Map())
}
export function setDxfLightList(doc: DxfDocument, r: DxfRecord, v: DxfLightList): void {
  checkLights(doc, v)
  update(doc, r, dxfLightListFields(dxfLightList(r)), dxfLightListFields(v), v).commitClasses(new Map())
}
export function setDxfSunStudy(doc: DxfDocument, r: DxfRecord, v: DxfSunStudy): void {
  const before = dxfSunStudy(r)
  if (before.name !== v.name) throw new RangeError('Renaming a DXF sun study requires updating its dictionary')
  checkStudy(doc, v)
  update(doc, r, dxfSunStudyFields(before), dxfSunStudyFields(v), v).commitClasses(new Map())
}

export function setDxfLight(doc: DxfDocument, r: DxfRecord, v: DxfLight): void {
  const before = dxfLight(r)
  const edit = update(doc, r, dxfLightFields(before), dxfLightFields(v), v)
  if (before.name !== v.name) {
    const key = recordId(r)
    for (const list of dxfRecords(doc, 'OBJECTS')) {
      if (list.type !== 'LIGHTLIST') continue
      const data = dxfLightList(list)
      let index = 0
      const start = list.groups.findIndex(g => g.code === 100 && g.value === 'AcDbLightList')
      for (let i = start + 1; i < list.groups.length && index < data.lights.length; i++) {
        const f = list.groups[i]!
        if (f.code !== 1) continue
        if (objectId(data.lights[index++]!.handle) === key) {
          edit.inserts.push({ at: list.start + i, end: list.start + i + 1, groups: [tag(1, v.name)] })
        }
      }
    }
  }
  edit.commitClasses(new Map())
}
