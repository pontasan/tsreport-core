import { Fields, tag, whole } from './fields.js'
import type { DxfGroup } from './groups.js'
import type { DxfRecord } from './document.js'
import type { DxfExtendedData } from './sections.js'
import type { DxfXY } from './hatch.js'

export interface DxfRenderBase {
  version: number
  name: string
  materials: boolean
  /** Older records use integer quality in group 90 instead of a bit in group 290. */
  textureSampling: boolean | number
  backFaces: boolean
  shadows: boolean
  preview: string
  description?: string
  displayIndex?: number
  predefined?: boolean
  xdata?: readonly DxfExtendedData[]
}
export interface DxfRenderFilter {
  filter: 0 | 1 | 2 | 3 | 4
  width: number
  height: number
}

export interface DxfRapidPreset extends DxfRenderBase, DxfRenderFilter {
  type: 'RAPIDRTRENDERSETTINGS'
  presetVersion: number
  durationType: 0 | 1 | 2
  levels: number
  minutes: number
  accuracy: 0 | 1 | 2
  /** Some writers place the predefined bit after the filter. */
  predefinedAtEnd?: boolean
}
export interface DxfRayTracePreset extends DxfRenderBase, DxfRenderFilter {
  type: 'MENTALRAYRENDERSETTINGS'
  presetVersion: number
  minimumRate: number
  maximumRate: number
  contrast: readonly [number, number, number, number]
  shadowMode: 0 | 1 | 2
  shadowMaps: boolean
  rayTracing: boolean
  /** Reflection, refraction and total depths. */
  rayDepth: readonly [number, number, number]
  globalIllumination: boolean
  photonsPerSample: number
  usePhotonRadius: boolean
  photonRadius: number
  photonsPerLight: number
  photonDepth: readonly [number, number, number]
  finalGather: boolean
  gatherRays: number
  useMinimumRadius: boolean
  useMaximumRadius: boolean
  radiusInPixels: boolean
  gatherRadii: DxfXY
  luminanceScale: number
  diagnosticMode: 0 | 1 | 2 | 4
  diagnosticGrid: 0 | 1 | 2
  gridSize: number
  diagnosticPhoton: 0 | 1
  diagnosticBsp: 0 | 1
  exportStatistics: boolean
  statisticsFile: string
  tileSize: number
  tileOrder: 0 | 1 | 2 | 3 | 4 | 5
  memoryLimit: number
  diagnosticSamples?: boolean
  energyMultiplier?: number
}
export type DxfRenderPreset = DxfRapidPreset | DxfRayTracePreset | (DxfRenderBase & { type: 'RENDERSETTINGS' })

export type DxfRenderTarget = { mode: 'levels'; levels: number } | { mode: 'time'; minutes: number } | { mode: 'unlimited' }

/** Explicitly select the ordering of the two finite duration codes. */
export function dxfRenderTarget(preset: DxfRapidPreset, convention: 'level-first' | 'time-first'): DxfRenderTarget {
  if (convention !== 'level-first' && convention !== 'time-first') throw new RangeError('Unknown DXF duration convention')
  const mode = whole(preset.durationType, 0, 2)
  if (mode === 2) return { mode: 'unlimited' }
  return mode === (convention === 'level-first' ? 0 : 1) ? { mode: 'levels', levels: preset.levels } : { mode: 'time', minutes: preset.minutes }
}

export function renderFlag(f: Fields, code = 290) {
  const value = f.take(code)
  if (typeof value !== 'boolean') throw new SyntaxError('Invalid DXF render flag ' + code)
  return value
}
function readBase(r: DxfRecord) {
  const f = new Fields(r, 'AcDbRenderSettings')
  const base: DxfRenderBase = {
    version: f.number(90), name: f.text(1), materials: renderFlag(f),
    textureSampling: f.is(90) ? f.number(90) : renderFlag(f), backFaces: renderFlag(f), shadows: renderFlag(f), preview: f.text(1)
  }
  if (f.is(1)) base.description = f.text(1)
  if (f.is(90)) base.displayIndex = f.number(90)
  if (f.is(290)) base.predefined = renderFlag(f)
  f.end()
  return base
}
function readFilter(f: Fields): DxfRenderFilter {
  return { filter: f.number(70) as DxfRenderFilter['filter'], width: f.number(40), height: f.number(40) }
}
function depth(f: Fields): [number, number, number] { return [f.number(90), f.number(90), f.number(90)] }

export function readPreset(r: DxfRecord): DxfRenderPreset {
  const type = r.type
  const common = readBase(r)
  if (type === 'RENDERSETTINGS') return { ...common, type }
  if (type === 'RAPIDRTRENDERSETTINGS') {
    const f = new Fields(r, 'AcDbRapidRTRenderSettings')
    const result: DxfRapidPreset = {
      ...common, type, presetVersion: f.number(90), durationType: f.number(70) as DxfRapidPreset['durationType'],
      levels: f.number(90), minutes: f.number(90), accuracy: f.number(70) as DxfRapidPreset['accuracy'], ...readFilter(f)
    }
    if (f.is(290)) {
      if (result.predefined !== undefined) throw new SyntaxError('Duplicate DXF predefined flag')
      result.predefined = renderFlag(f)
      result.predefinedAtEnd = true
    }
    f.end()
    return result
  }
  if (type !== 'MENTALRAYRENDERSETTINGS') throw new RangeError('Expected DXF render preset')
  const f = new Fields(r, 'AcDbMentalRayRenderSettings')
  const result: DxfRayTracePreset = {
    ...common, type, presetVersion: f.number(90), minimumRate: f.number(90), maximumRate: f.number(90), ...readFilter(f),
    contrast: [f.number(40), f.number(40), f.number(40), f.number(40)], shadowMode: f.number(70) as DxfRayTracePreset['shadowMode'],
    shadowMaps: renderFlag(f), rayTracing: renderFlag(f), rayDepth: depth(f), globalIllumination: renderFlag(f),
    photonsPerSample: f.number(90), usePhotonRadius: renderFlag(f), photonRadius: f.number(40), photonsPerLight: f.number(90), photonDepth: depth(f),
    finalGather: renderFlag(f), gatherRays: f.number(90), useMinimumRadius: renderFlag(f), useMaximumRadius: renderFlag(f), radiusInPixels: renderFlag(f),
    gatherRadii: [f.number(40), f.number(40)], luminanceScale: f.number(40),
    diagnosticMode: f.number(70) as DxfRayTracePreset['diagnosticMode'], diagnosticGrid: f.number(70) as DxfRayTracePreset['diagnosticGrid'],
    gridSize: f.number(40), diagnosticPhoton: f.number(70) as 0 | 1, diagnosticBsp: f.number(70) as 0 | 1, exportStatistics: renderFlag(f),
    statisticsFile: f.text(1), tileSize: f.number(90), tileOrder: f.number(70) as DxfRayTracePreset['tileOrder'], memoryLimit: f.number(90)
  }
  if (f.is(290)) result.diagnosticSamples = renderFlag(f)
  if (f.is(40)) result.energyMultiplier = f.number(40)
  f.end()
  return result
}

function filter(p: DxfRenderFilter) {
  return [tag(70, whole(p.filter, 0, 4)), tag(40, p.width), tag(40, p.height)]
}
function writeDepth(values: readonly [number, number, number]) {
  return [tag(90, values[0]), tag(90, values[1]), tag(90, values[2])]
}

export function presetFields(p: DxfRenderPreset): DxfGroup[] {
  const out = [tag(100, 'AcDbRenderSettings'), tag(90, p.version), tag(1, p.name), tag(290, p.materials),
  tag(typeof p.textureSampling === 'boolean' ? 290 : 90, p.textureSampling), tag(290, p.backFaces), tag(290, p.shadows), tag(1, p.preview)]
  if (p.description !== undefined) out.push(tag(1, p.description))
  if (p.displayIndex !== undefined) out.push(tag(90, p.displayIndex))
  if (p.type === 'RAPIDRTRENDERSETTINGS' && p.predefinedAtEnd) {
    if (p.predefined === undefined) throw new RangeError('Missing DXF predefined flag')
  } else if (p.predefined !== undefined) out.push(tag(290, p.predefined))
  if (p.type === 'RENDERSETTINGS') return out
  if (p.type === 'RAPIDRTRENDERSETTINGS') {
    out.push(tag(100, 'AcDbRapidRTRenderSettings'), tag(90, p.presetVersion), tag(70, whole(p.durationType, 0, 2)),
      tag(90, whole(p.levels, 1, 50)), tag(90, whole(p.minutes, 1, 1440)), tag(70, whole(p.accuracy, 0, 2)), ...filter(p))
    if (p.predefinedAtEnd) out.push(tag(290, p.predefined!))
    return out
  }
  if (![0, 1, 2, 4].includes(p.diagnosticMode)) throw new RangeError('Invalid DXF diagnostic mode')
  out.push(tag(100, 'AcDbMentalRayRenderSettings'), tag(90, p.presetVersion), tag(90, whole(p.minimumRate, -3, 5)), tag(90, whole(p.maximumRate, p.minimumRate, 5)), ...filter(p),
    tag(40, p.contrast[0]), tag(40, p.contrast[1]), tag(40, p.contrast[2]), tag(40, p.contrast[3]),
    tag(70, whole(p.shadowMode, 0, 2)), tag(290, p.shadowMaps), tag(290, p.rayTracing), ...writeDepth(p.rayDepth), tag(290, p.globalIllumination),
    tag(90, p.photonsPerSample), tag(290, p.usePhotonRadius), tag(40, p.photonRadius), tag(90, p.photonsPerLight), ...writeDepth(p.photonDepth),
    tag(290, p.finalGather), tag(90, p.gatherRays), tag(290, p.useMinimumRadius), tag(290, p.useMaximumRadius), tag(290, p.radiusInPixels),
    tag(40, p.gatherRadii[0]), tag(40, p.gatherRadii[1]), tag(40, p.luminanceScale), tag(70, p.diagnosticMode), tag(70, whole(p.diagnosticGrid, 0, 2)),
    tag(40, p.gridSize), tag(70, whole(p.diagnosticPhoton, 0, 1)), tag(70, whole(p.diagnosticBsp, 0, 1)), tag(290, p.exportStatistics),
    tag(1, p.statisticsFile), tag(90, whole(p.tileSize, 4, 512)), tag(70, whole(p.tileOrder, 0, 5)), tag(90, whole(p.memoryLimit, 128, 0x7fffffff)))
  if (p.diagnosticSamples !== undefined) out.push(tag(290, p.diagnosticSamples))
  if (p.energyMultiplier !== undefined) out.push(tag(40, p.energyMultiplier))
  return out
}
