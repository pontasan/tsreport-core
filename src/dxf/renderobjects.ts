import { check, dxfValueType, type DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import { Fields, tag } from './fields.js'
import { dxfXData, type DxfExtendedData } from './sections.js'
import { objectId } from './namedobjects.js'
import { writeApplications } from './symbols.js'
import { dxfObjectData, dxfObjectFields, type DxfObjectData } from './objects.js'
import { renderFlag, readPreset, presetFields, type DxfRenderPreset } from './renderpresets.js'
import type { DxfXY } from './hatch.js'

export type DxfRenderBackground = {
  version?: number
  xdata?: readonly DxfExtendedData[]
} & (
    | { type: 'SOLID_BACKGROUND'; color: number }
    | { type: 'GRADIENT_BACKGROUND'; top: number; middle: number; bottom: number; horizon: number; height: number; rotation: number }
    | { type: 'GROUND_PLANE_BACKGROUND'; skyZenith: number; skyHorizon: number; undergroundHorizon: number; undergroundAzimuth: number; near: number; far: number }
    | { type: 'IMAGE_BACKGROUND'; file: string; fit: boolean; maintainAspect: boolean; tile: boolean; offset: DxfXY; scale: DxfXY }
    | { type: 'RAPIDRTRENDERENVIRONMENT' | 'IBL_BACKGROUND'; enabled: boolean; file: string; rotation: number; displayImage: boolean; displayCode?: 290 | 291; background: string }
    | { type: 'SKYLIGHT_BACKGROUND'; sun: string }
  )

export type DxfRenderObject = DxfRenderPreset | DxfRenderBackground | (
  Extract<DxfObjectData, { type: 'RENDERENVIRONMENT' | 'RENDERGLOBAL' }> & { xdata?: readonly DxfExtendedData[] }
)

const backgrounds: Record<DxfRenderBackground['type'], string> = {
  SOLID_BACKGROUND: 'AcDbSolidBackground', GRADIENT_BACKGROUND: 'AcDbGradientBackground',
  GROUND_PLANE_BACKGROUND: 'AcDbGroundPlaneBackground', IMAGE_BACKGROUND: 'AcDbImageBackground',
  IBL_BACKGROUND: 'AcDbIBLBackground', RAPIDRTRENDERENVIRONMENT: 'AcDbIBLBackground', SKYLIGHT_BACKGROUND: 'AcDbSkyBackground'
}
export function isBackground(type: string): type is DxfRenderBackground['type'] {
  return Object.prototype.hasOwnProperty.call(backgrounds, type)
}
export function isRenderObject(type: string): type is DxfRenderObject['type'] {
  return isBackground(type) || type === 'MENTALRAYRENDERSETTINGS' || type === 'RAPIDRTRENDERSETTINGS' || type === 'RENDERSETTINGS' || type === 'RENDERGLOBAL' || type === 'RENDERENVIRONMENT'
}

function readBackground(r: DxfRecord, type: DxfRenderBackground['type']): DxfRenderBackground {
  const f = new Fields(r, backgrounds[type])
  const colors = type === 'SOLID_BACKGROUND' || type === 'GRADIENT_BACKGROUND' || type === 'GROUND_PLANE_BACKGROUND'
  const version = f.is(90) && (!colors || f.is(90, 1)) ? { version: f.number(90) } : {}
  let result: DxfRenderBackground
  switch (type) {
    case 'SOLID_BACKGROUND':
      result = { type, ...version, color: f.number(90) }
      break
    case 'GRADIENT_BACKGROUND':
      result = { type, ...version, top: f.number(90), middle: f.number(91), bottom: f.number(92), horizon: f.number(140), height: f.number(141), rotation: f.number(142) }
      break
    case 'GROUND_PLANE_BACKGROUND':
      result = { type, ...version, skyZenith: f.number(90), skyHorizon: f.number(91), undergroundHorizon: f.number(92), undergroundAzimuth: f.number(93), near: f.number(94), far: f.number(95) }
      break
    case 'IMAGE_BACKGROUND':
      result = {
        type, ...version, file: f.text(300), fit: renderFlag(f), maintainAspect: renderFlag(f, 291), tile: renderFlag(f, 292),
        offset: [f.number(140), f.number(141)], scale: [f.number(142), f.number(143)]
      }
      break
    case 'SKYLIGHT_BACKGROUND':
      result = { type, ...version, sun: f.text(340) }
      break
    case 'RAPIDRTRENDERENVIRONMENT': case 'IBL_BACKGROUND': {
      const enabled = renderFlag(f), file = f.text(1), rotation = f.number(40)
      const code = f.is(291) ? 291 : 290
      result = { type, ...version, enabled, file, rotation, displayImage: renderFlag(f, code), background: f.text(340) }
      if (code === 291) result.displayCode = code
      break
    }
  }
  f.end()
  return result
}
function writeBackground(b: DxfRenderBackground) {
  const out = [tag(100, backgrounds[b.type])]
  if (b.version !== undefined) out.push(tag(90, b.version))
  switch (b.type) {
    case 'SOLID_BACKGROUND': out.push(tag(90, b.color)); break
    case 'GRADIENT_BACKGROUND':
      out.push(tag(90, b.top), tag(91, b.middle), tag(92, b.bottom), tag(140, b.horizon), tag(141, b.height), tag(142, b.rotation))
      break
    case 'GROUND_PLANE_BACKGROUND':
      out.push(tag(90, b.skyZenith), tag(91, b.skyHorizon), tag(92, b.undergroundHorizon), tag(93, b.undergroundAzimuth), tag(94, b.near), tag(95, b.far))
      break
    case 'IMAGE_BACKGROUND':
      out.push(tag(300, b.file), tag(290, b.fit), tag(291, b.maintainAspect), tag(292, b.tile), tag(140, b.offset[0]), tag(141, b.offset[1]), tag(142, b.scale[0]), tag(143, b.scale[1]))
      break
    case 'SKYLIGHT_BACKGROUND':
      objectId(b.sun)
      out.push(tag(340, b.sun))
      break
    case 'RAPIDRTRENDERENVIRONMENT': case 'IBL_BACKGROUND':
      objectId(b.background)
      if (b.rotation < -180 || b.rotation > 180) throw new RangeError('Invalid DXF lighting rotation')
      if (b.displayCode !== undefined && b.displayCode !== 290 && b.displayCode !== 291) throw new RangeError('Invalid DXF lighting flag code')
      out.push(tag(290, b.enabled), tag(1, b.file), tag(40, b.rotation), tag(b.displayCode ?? 290, b.displayImage), tag(340, b.background))
      break
  }
  return out
}

export function dxfRenderObjectFields(value: DxfRenderObject): DxfGroup[] {
  let out: DxfGroup[]
  switch (value.type) {
    case 'MENTALRAYRENDERSETTINGS': case 'RAPIDRTRENDERSETTINGS': case 'RENDERSETTINGS':
      out = presetFields(value)
      break
    case 'RENDERGLOBAL': case 'RENDERENVIRONMENT': out = dxfObjectFields(value); break
    default:
      if (!isBackground(value.type)) throw new RangeError('Unknown DXF render object')
      out = writeBackground(value)
  }
  writeApplications(out, value.xdata)
  for (const g of out) check(g, dxfValueType(g.code)!, 'render object')
  return out
}

/** Reject unknown subclasses and positional ambiguities before editing any drawing. */
export function dxfRenderObject(r: DxfRecord): DxfRenderObject {
  const type = r.type
  let value: DxfRenderObject
  if (type === 'RENDERGLOBAL' || type === 'RENDERENVIRONMENT') {
    const object = dxfObjectData(r)
    if (object.type !== type) throw new SyntaxError('Mismatched DXF render object')
    value = object
  } else if (isBackground(type)) value = readBackground(r, type)
  else value = readPreset(r)
  const data = dxfXData(r)
  if (data.length) value.xdata = data
  const fields = dxfRenderObjectFields(value)
  const at = r.groups.findIndex(g => g.code === 100)
  const original = r.groups.slice(at).filter(g => g.code !== 999)
  if (original.length !== fields.length || fields.some((g, i) => g.code !== original[i]!.code || g.value !== original[i]!.value)) {
    throw new SyntaxError('Unexpected DXF render object fields')
  }
  return value
}
