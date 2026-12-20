import type { DxfDocument, DxfGroup } from './groups.js'
import { dxfRecords, dxfValue, type DxfRecord } from './document.js'
import { tag, whole } from './fields.js'

export interface DxfClass {
  name: string
  className: string
  application: string
  proxyFlags: number
  instances?: number
  wasProxy: boolean
  isEntity: boolean
}

function text(record: DxfRecord, code: number): string {
  const value = dxfValue(record, code)
  if (typeof value !== 'string') throw new SyntaxError('Missing DXF CLASS string ' + code)
  return value
}

function integer(record: DxfRecord, code: number, max: number, min = 0): number {
  const value = dxfValue(record, code)
  if (typeof value !== 'number') throw new SyntaxError('Missing DXF CLASS number ' + code)
  return whole(value, min, max)
}

export function dxfClasses(doc: DxfDocument): DxfClass[] {
  const result: DxfClass[] = []
  for (const r of dxfRecords(doc, 'CLASSES')) {
    if (r.type !== 'CLASS') throw new SyntaxError('Unexpected DXF class record ' + r.type)
    const entry: DxfClass = {
      name: text(r, 1), className: text(r, 2), application: text(r, 3),
      proxyFlags: integer(r, 90, 0xffffffff, -0x80000000),
      wasProxy: integer(r, 280, 1) === 1, isEntity: integer(r, 281, 1) === 1,
    }
    if (dxfValue(r, 91) !== undefined) entry.instances = integer(r, 91, 0x7fffffff)
    result.push(entry)
  }
  return result
}

export function dxfClassGroups(entry: DxfClass): DxfGroup[] {
  if ((!entry.name && entry.isEntity) || !entry.className) throw new RangeError('Empty DXF class name')
  const groups = [tag(0, 'CLASS'), tag(1, entry.name), tag(2, entry.className),
  tag(3, entry.application), tag(90, whole(entry.proxyFlags, -0x80000000, 0xffffffff))]
  if (entry.instances !== undefined) groups.push(tag(91, whole(entry.instances, 0, 0x7fffffff)))
  groups.push(tag(280, entry.wasProxy ? 1 : 0), tag(281, entry.isEntity ? 1 : 0))
  return groups
}

const knownClasses = new Map<string, [string, string, number, boolean]>([
  ['ACDBDICTIONARYWDFLT', ['AcDbDictionaryWithDefault', 'ObjectDBX Classes', 0, false]],
  ['ACDBPLACEHOLDER', ['AcDbPlaceHolder', 'ObjectDBX Classes', 0, false]],
  ['DICTIONARYVAR', ['AcDbDictionaryVar', 'ObjectDBX Classes', 0, false]],
  ['SORTENTSTABLE', ['AcDbSortentsTable', 'ObjectDBX Classes', 0, false]],
  ['OBJECT_PTR', ['CAseDLPNTableRecord', 'ASE-LPNTableRecord', 1, false]],
  ['RENDERGLOBAL', ['AcDbRenderGlobal', 'SCENEOE', 0, false]],
  ['RENDERENVIRONMENT', ['AcDbRenderEnvironment', 'SCENEOE', 0, false]],
  ['SKYLIGHT_BACKGROUND', ['AcDbSkyBackground', 'SCENEOE', 0, false]],
  ['IBL_BACKGROUND', ['AcDbIBLBackground', 'SCENEOE', 0, false]],
  ['MENTALRAYRENDERSETTINGS', ['AcDbMentalRayRenderSettings', 'SCENEOE', 1024, false]],
  ['RAPIDRTRENDERSETTINGS', ['AcDbRapidRTRenderSettings', 'ObjectDBX Classes', 1024, false]],
  ['RAPIDRTRENDERENVIRONMENT', ['AcDbRapidRTRenderEnvironment', 'SCENEOE', 1153, false]],
  ['RENDERSETTINGS', ['AcDbRenderSettings', 'SCENEOE', 1153, false]],
  ['GRADIENT_BACKGROUND', ['AcDbGradientBackground', 'SCENEOE', 1153, false]],
  ['GROUND_PLANE_BACKGROUND', ['AcDbGroundPlaneBackground', 'SCENEOE', 1153, false]],
  ['IMAGE_BACKGROUND', ['AcDbImageBackground', 'SCENEOE', 1153, false]],
  ['SOLID_BACKGROUND', ['AcDbSolidBackground', 'SCENEOE', 1153, false]],
  ['LAYER_INDEX', ['AcDbLayerIndex', 'ObjectDBX Classes', 0, false]],
  ['LAYER_FILTER', ['AcDbLayerFilter', 'ObjectDBX Classes', 0, false]],
  ['IDBUFFER', ['AcDbIdBuffer', 'ObjectDBX Classes', 0, false]],
  ['GEODATA', ['AcDbGeoData', 'ObjectDBX Classes', 4095, false]],
  ['VBA_PROJECT', ['AcDbVbaProject', 'acadvba', 0, false]],
  ['ACAD_EVALUATION_GRAPH', ['AcDbEvalGraph', 'ObjectDBX Classes', 1153, false]],
  ['ACSH_HISTORY_CLASS', ['AcDbShHistory', 'ObjectDBX Classes', 1153, false]],
  ['ACSH_BOX_CLASS', ['AcDbShBox', 'ObjectDBX Classes', 1153, false]],
  ['ACSH_SWEEP_CLASS', ['AcDbShSweep', 'ObjectDBX Classes', 1153, false]],
  ['MATERIAL', ['AcDbMaterial', 'ObjectDBX Classes', 1153, false]],
  ['VISUALSTYLE', ['AcDbVisualStyle', 'ObjectDBX Classes', 4095, false]],
  ['SURFACE', ['AcDbSurface', 'ObjectDBX Classes', 1025, true]],
  ['PLANESURFACE', ['AcDbPlaneSurface', 'ObjectDBX Classes', 4095, true]],
  ['EXTRUDEDSURFACE', ['AcDbExtrudedSurface', 'ObjectDBX Classes', 0, true]],
  ['LOFTEDSURFACE', ['AcDbLoftedSurface', 'ObjectDBX Classes', 0, true]],
  ['REVOLVEDSURFACE', ['AcDbRevolvedSurface', 'ObjectDBX Classes', 0, true]],
  ['SWEPTSURFACE', ['AcDbSweptSurface', 'ObjectDBX Classes', 0, true]],
  ['SECTIONLINE', ['AcDbSectionSymbol', 'AcModelDocObj', 129, true]],
  ['SECTIONOBJECT', ['AcDbSection', 'ObjectDBX Classes', 1025, true]],
  ['SECTION_MANAGER', ['AcDbSectionManager', 'ObjectDBX Classes', 1024, false]],
  ['SECTION_SETTINGS', ['AcDbSectionSettings', 'ObjectDBX Classes', 1024, false]],
  ['LIGHT', ['AcDbLight', 'SCENEOE', 1025, true]],
  ['LIGHTLIST', ['AcDbLightList', 'SCENEOE', 1153, false]],
  ['SUN', ['AcDbSun', 'SCENEOE', 1153, false]],
  ['SUNSTUDY', ['AcDbSunStudy', 'SCENEOE', 1153, false]],
  ['DIMASSOC', ['AcDbDimAssoc', 'AcDbDimAssoc', 0, false]],
  ['MLEADERSTYLE', ['AcDbMLeaderStyle', 'ACDB_MLEADERSTYLE_CLASS', 4095, false]],
  ['FIELD', ['AcDbField', 'ObjectDBX Classes', 1152, false]],
  ['FIELDLIST', ['AcDbFieldList', 'ObjectDBX Classes', 1152, false]],
  ['TABLESTYLE', ['AcDbTableStyle', 'ObjectDBX Classes', 4095, false]],
  ['ACAD_TABLE', ['AcDbTable', 'ObjectDBX Classes', 1025, true]],
  ['ACDBDATATABLE', ['AcDbDataTable', 'ObjectDBX Classes', 0, false]],
  ['DATATABLE', ['AcDbDataTable', 'ObjectDBX Classes', 0, false]],
  ['Coordination Model', ['AcDbNavisworksModel', 'ObjectDBX Classes', 1, true]],
  ['AcDbNavisworksModelDef', ['AcDbNavisworksModelDef', 'ObjectDBX Classes', 1024, false]],
  ['IMAGE', ['AcDbRasterImage', 'ISM', 2175, true]],
  ['IMAGEDEF', ['AcDbRasterImageDef', 'ISM', 0, false]],
  ['IMAGEDEF_REACTOR', ['AcDbRasterImageDefReactor', 'ISM', 1, false]],
  ['RASTERVARIABLES', ['AcDbRasterVariables', 'ISM', 0, false]],
  ['WIPEOUT', ['AcDbWipeout', 'WipeOut', 2175, true]],
  ['WIPEOUTVARIABLES', ['AcDbWipeoutVariables', 'WipeOut', 0, false]],
  ['ARCALIGNEDTEXT', ['AcDbArcAlignedText', 'ATEXT|AutoCAD Express Tool|expresstools@autodesk.com', 0, true]],
  ['RTEXT', ['RText', 'RText|AutoCAD Express Tool|expresstools@autodesk.com', 0, true]],
])
for (const prefix of ['Pdf', 'Dgn', 'Dwf']) {
  knownClasses.set(prefix.toUpperCase() + 'UNDERLAY', ['AcDb' + prefix + 'Reference', 'ObjectDBX Classes', prefix === 'Pdf' ? 4095 : 0, true])
  knownClasses.set(prefix.toUpperCase() + 'DEFINITION', ['AcDb' + prefix + 'Definition', 'ObjectDBX Classes', 1153, false])
}

export function drawingClass(name: string): DxfClass | undefined {
  const attachment = knownClasses.get(name)
  if (attachment) {
    const [className, application, proxyFlags, isEntity] = attachment
    return { name, className, application, proxyFlags, isEntity, wasProxy: false }
  }
  if (name === 'HELIX') return {
    name, className: 'AcDbHelix', application: 'ObjectDBX Classes', proxyFlags: 4095, isEntity: true, wasProxy: false
  }
  if (name === 'ARC_DIMENSION' || name === 'LARGE_RADIAL_DIMENSION' || name === 'MULTILEADER' || name === 'MLEADER') {
    const leader = name === 'MULTILEADER' || name === 'MLEADER'
    return {
      name, className: leader ? 'AcDbMLeader' : name === 'ARC_DIMENSION' ? 'AcDbArcDimension' : 'AcDbRadialDimensionLarge',
      application: leader ? 'ACDB_MLEADER_CLASS' : 'ObjectDBX Classes', proxyFlags: 1025, isEntity: true, wasProxy: false
    }
  }
  if (name !== 'MESH' && name !== 'MPOLYGON') return undefined
  const mesh = name === 'MESH'
  return {
    name, className: mesh ? 'AcDbSubDMesh' : 'AcDbMPolygon',
    application: mesh ? 'ObjectDBX Classes' : 'AcMPolygonObj15',
    proxyFlags: mesh ? 0 : 3071, isEntity: true, wasProxy: false,
  }
}

/** Proxy class IDs start at 500 in CLASSES record order. */
export function dxfProxyClass(record: DxfRecord, classes: readonly DxfClass[]): DxfClass {
  const entity = record.type === 'ACAD_PROXY_ENTITY'
  if (!entity && record.type !== 'ACAD_PROXY_OBJECT') throw new RangeError('Expected DXF proxy')
  const i = record.groups.findIndex(g => g.code === 100 &&
    (entity ? g.value === 'AcDbProxyEntity' || g.value === 'AcDbZombieEntity'
      : g.value === 'AcDbProxyObject' || g.value === 'AcDbZombieObject'))
  if (i < 0) throw new SyntaxError('Missing DXF proxy subclass')
  const body = { ...record, groups: record.groups.slice(i + 1) }
  const id = dxfValue(body, 91)
  if (dxfValue(body, 90) !== (entity ? 498 : 499) || typeof id !== 'number' || !Number.isInteger(id)) {
    throw new SyntaxError('Invalid DXF proxy class ID')
  }
  const result = classes[id - 500]
  if (!result || result.isEntity !== entity) throw new SyntaxError('Unresolved DXF proxy class ' + id)
  return result
}
