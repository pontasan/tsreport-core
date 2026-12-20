import {
  stepList,
  stepNumber,
  stepRefId,
  stepString,
  stepText,
  type StepDocument,
  type StepEntity,
  type StepHeaderEntity,
  type StepSimpleRecord,
  type StepValue,
} from './values.js'

export interface StepHeaderInfo {
  description: string[]
  implementationLevel: string
  name: string
  timeStamp: string
  author: string[]
  organization: string[]
  preprocessorVersion: string
  originatingSystem: string
  authorization: string
  schemas: string[]
}

export interface StepUnits {
  /** Multiplier converting file length values into millimeters (e.g. 1 for mm, 1000 for m, 25.4 for inch). */
  lengthScaleToMm: number
  /** Human-readable length unit symbol (`'mm'`, `'m'`, `'cm'`, `'in'`, `'ft'`, etc.). */
  lengthUnit: string
  /** Multiplier converting file plane-angle values into radians (e.g. 1 for rad, pi/180 for deg). */
  angleScaleToRad: number
  /** Human-readable plane-angle unit symbol (`'rad'` or `'deg'`). */
  angleUnit: string
}

function readStringList(value: StepValue | undefined): string[] {
  if (!value || value.kind !== 'list') return []
  const out: string[] = []
  for (const item of value.items) {
    const s = stepText(item)
    if (s !== undefined) out.push(s)
  }
  return out
}

/**
 * Extract structured ISO 10303-21 `FILE_DESCRIPTION`, `FILE_NAME`, and `FILE_SCHEMA` metadata.
 */
export function stepHeader(doc: StepDocument): StepHeaderInfo {
  const desc = doc.header.find(h => h.typeName.toUpperCase() === 'FILE_DESCRIPTION')
  const name = doc.header.find(h => h.typeName.toUpperCase() === 'FILE_NAME')
  const schema = doc.header.find(h => h.typeName.toUpperCase() === 'FILE_SCHEMA')
  return {
    description: readStringList(desc?.parameters[0]),
    implementationLevel: stepText(desc?.parameters[1]) ?? '2;1',
    name: stepText(name?.parameters[0]) ?? '',
    timeStamp: stepText(name?.parameters[1]) ?? '',
    author: readStringList(name?.parameters[2]),
    organization: readStringList(name?.parameters[3]),
    preprocessorVersion: stepText(name?.parameters[4]) ?? '',
    originatingSystem: stepText(name?.parameters[5]) ?? '',
    authorization: stepText(name?.parameters[6]) ?? '',
    schemas: readStringList(schema?.parameters[0]),
  }
}

function upsertHeaderRecord(doc: StepDocument, record: StepHeaderEntity, preferredIndex: number): void {
  const idx = doc.header.findIndex(h => h.typeName.toUpperCase() === record.typeName)
  if (idx >= 0) doc.header[idx] = record
  else doc.header.splice(Math.min(preferredIndex, doc.header.length), 0, record)
}

/**
 * Update or populate standard ISO 10303-21 HEADER section records (`FILE_DESCRIPTION`, `FILE_NAME`, `FILE_SCHEMA`).
 */
export function setStepHeader(doc: StepDocument, patch: Partial<StepHeaderInfo>): void {
  const cur = stepHeader(doc)
  const next: StepHeaderInfo = { ...cur, ...patch }
  upsertHeaderRecord(
    doc,
    {
      typeName: 'FILE_DESCRIPTION',
      parameters: [
        stepList((next.description.length ? next.description : ['']).map(stepString)),
        stepString(next.implementationLevel || '2;1'),
      ],
    },
    0,
  )
  upsertHeaderRecord(
    doc,
    {
      typeName: 'FILE_NAME',
      parameters: [
        stepString(next.name),
        stepString(next.timeStamp),
        stepList((next.author.length ? next.author : ['']).map(stepString)),
        stepList((next.organization.length ? next.organization : ['']).map(stepString)),
        stepString(next.preprocessorVersion),
        stepString(next.originatingSystem),
        stepString(next.authorization),
      ],
    },
    1,
  )
  upsertHeaderRecord(
    doc,
    {
      typeName: 'FILE_SCHEMA',
      parameters: [stepList((next.schemas.length ? next.schemas : ['AUTOMOTIVE_DESIGN']).map(stepString))],
    },
    2,
  )
}

function visitEntities(doc: StepDocument, fn: (entity: StepEntity) => void): void {
  const walk = (entity: StepEntity): void => {
    if (entity.scope) {
      for (const child of entity.scope) walk(child)
    }
    fn(entity)
  }
  for (const section of doc.dataSections) {
    for (const entity of section.entities) walk(entity)
  }
}

/**
 * List all entity instances across DATA sections (including `&SCOPE` entities), optionally filtered by record `typeName`
 * (matching both simple entities and complex external-mapping entities).
 */
export function stepEntities(doc: StepDocument, typeName?: string): StepEntity[] {
  const target = typeName?.trim().toUpperCase()
  const out: StepEntity[] = []
  visitEntities(doc, entity => {
    if (!target || entity.records.some(r => r.typeName === target)) {
      out.push(entity)
    }
  })
  return out
}

/**
 * Index all `#id` entity instances across DATA sections (including `&SCOPE` entities) and reject duplicate IDs.
 */
export function stepEntityMap(doc: StepDocument): Map<number, StepEntity> {
  const map = new Map<number, StepEntity>()
  visitEntities(doc, entity => {
    if (map.has(entity.id)) {
      throw new SyntaxError('Duplicate STEP entity instance #' + entity.id)
    }
    map.set(entity.id, entity)
  })
  return map
}

/**
 * Return the matching `StepSimpleRecord` on an entity (or the sole record when `typeName` is omitted on a simple entity).
 */
export function stepRecord(entity: StepEntity, typeName?: string): StepSimpleRecord | undefined {
  if (!typeName) return entity.records.length === 1 ? entity.records[0] : undefined
  const target = typeName.trim().toUpperCase()
  return entity.records.find(r => r.typeName === target)
}

/**
 * Collect every outgoing `#id` entity reference contained inside a `StepEntity`'s parameters.
 */
export function stepReferences(entity: StepEntity): number[] {
  const ids: number[] = []
  const visit = (v: StepValue): void => {
    if (v.kind === 'ref') ids.push(v.id)
    else if (v.kind === 'typed') visit(v.parameter)
    else if (v.kind === 'list') for (const item of v.items) visit(item)
  }
  for (const rec of entity.records) {
    for (const p of rec.parameters) visit(p)
  }
  return ids
}

export function nextStepId(doc: StepDocument): number {
  let max = 0
  visitEntities(doc, entity => {
    if (entity.id > max) max = entity.id
  })
  return max + 1
}

function normalizeRecords(input: StepSimpleRecord | readonly StepSimpleRecord[]): StepSimpleRecord[] {
  const list = Array.isArray(input) ? (input as readonly StepSimpleRecord[]) : [input as StepSimpleRecord]
  if (list.length === 0) throw new RangeError('STEP entity requires at least one record')
  return list.map(r => {
    const typeName = r.typeName.trim().toUpperCase()
    if (!/^[!]?[A-Z_][A-Z0-9_]*$/.test(typeName)) {
      throw new RangeError('Invalid STEP entity type name: ' + r.typeName)
    }
    return { typeName, parameters: [...r.parameters] }
  })
}

/**
 * Allocate the next free `#id` and append a simple or complex entity to the target DATA section.
 */
export function appendStepEntity(
  doc: StepDocument,
  records: StepSimpleRecord | readonly StepSimpleRecord[],
  sectionIndex = 0,
): number {
  const section = doc.dataSections[sectionIndex]
  if (!section) throw new RangeError('Missing STEP DATA section at index ' + sectionIndex)
  const id = nextStepId(doc)
  section.entities.push({ id, records: normalizeRecords(records) })
  return id
}

/**
 * Replace an existing entity's record(s) in place by `#id`.
 */
export function replaceStepEntity(
  doc: StepDocument,
  id: number,
  records: StepSimpleRecord | readonly StepSimpleRecord[],
): void {
  const normalized = normalizeRecords(records)
  let updated = false
  visitEntities(doc, entity => {
    if (!updated && entity.id === id) {
      entity.records = normalized
      updated = true
    }
  })
  if (updated) return
  throw new RangeError('STEP entity #' + id + ' not found')
}

/**
 * Delete an entity by `#id`. Throws if any remaining entity still references `#id`.
 */
export function removeStepEntity(doc: StepDocument, id: number): boolean {
  visitEntities(doc, entity => {
    if (entity.id !== id && stepReferences(entity).includes(id)) {
      throw new RangeError('Cannot remove STEP entity #' + id + ' referenced by #' + entity.id)
    }
  })
  const removeFromList = (list: StepEntity[]): boolean => {
    const idx = list.findIndex(e => e.id === id)
    if (idx >= 0) {
      list.splice(idx, 1)
      return true
    }
    for (const ent of list) {
      if (ent.scope && removeFromList(ent.scope)) return true
    }
    return false
  }
  for (const section of doc.dataSections) {
    if (removeFromList(section.entities)) return true
  }
  return false
}

const SI_PREFIX_SCALE: Readonly<Record<string, { factor: number; symbol: string }>> = {
  EXA: { factor: 1e18, symbol: 'E' },
  PETA: { factor: 1e15, symbol: 'P' },
  TERA: { factor: 1e12, symbol: 'T' },
  GIGA: { factor: 1e9, symbol: 'G' },
  MEGA: { factor: 1e6, symbol: 'M' },
  KILO: { factor: 1e3, symbol: 'k' },
  HECTO: { factor: 1e2, symbol: 'h' },
  DECA: { factor: 1e1, symbol: 'da' },
  DECI: { factor: 1e-1, symbol: 'd' },
  CENTI: { factor: 1e-2, symbol: 'c' },
  MILLI: { factor: 1e-3, symbol: 'm' },
  MICRO: { factor: 1e-6, symbol: 'u' },
  NANO: { factor: 1e-9, symbol: 'n' },
  PICO: { factor: 1e-12, symbol: 'p' },
}

function evalUnitScale(
  entity: StepEntity,
  map: Map<number, StepEntity>,
  kind: 'length' | 'angle',
  depth = 0,
): { scale: number; symbol: string } | undefined {
  if (depth > 8) return undefined
  const conv = stepRecord(entity, 'CONVERSION_BASED_UNIT')
  if (conv) {
    const unitLabel = (stepText(conv.parameters[0]) ?? '').trim()
    const measureId = stepRefId(conv.parameters[1])
    const measureEntity = measureId !== undefined ? map.get(measureId) : undefined
    if (measureEntity) {
      const mwc =
        stepRecord(measureEntity, 'MEASURE_WITH_UNIT') ??
        stepRecord(measureEntity, 'LENGTH_MEASURE_WITH_UNIT') ??
        stepRecord(measureEntity, 'PLANE_ANGLE_MEASURE_WITH_UNIT') ??
        measureEntity.records.find(r => r.typeName.endsWith('MEASURE_WITH_UNIT'))
      if (mwc) {
        const factor = stepNumber(mwc.parameters[0])
        const baseId = stepRefId(mwc.parameters[1])
        const baseEntity = baseId !== undefined ? map.get(baseId) : undefined
        if (factor !== undefined && baseEntity) {
          const base = evalUnitScale(baseEntity, map, kind, depth + 1)
          if (base) {
            const upper = unitLabel.toUpperCase()
            const sym =
              upper.includes('INCH') ? 'in'
              : upper.includes('FOOT') || upper.includes('FEET') ? 'ft'
              : upper.includes('DEGREE') ? 'deg'
              : unitLabel || base.symbol
            return { scale: factor * base.scale, symbol: sym }
          }
        }
      }
    }
  }
  const si = stepRecord(entity, 'SI_UNIT')
  if (!si) return undefined
  const prefixParam = si.parameters[0]
  const nameParam = si.parameters[1]
  const prefix = prefixParam?.kind === 'enum' ? SI_PREFIX_SCALE[prefixParam.value] : undefined
  const unitName = nameParam?.kind === 'enum' ? nameParam.value : undefined
  if (kind === 'length' && unitName === 'METRE') {
    // Base metre is 1000 mm.
    const factor = (prefix?.factor ?? 1) * 1000
    const symbol = (prefix?.symbol ?? '') + 'm'
    return { scale: factor, symbol }
  }
  if (kind === 'angle' && unitName === 'RADIAN') {
    const factor = prefix?.factor ?? 1
    const symbol = (prefix?.symbol ?? '') + 'rad'
    return { scale: factor, symbol }
  }
  return undefined
}

/**
 * Resolve length (to millimeters) and plane-angle (to radians) units from `GLOBAL_UNIT_ASSIGNED_CONTEXT` or unit entities.
 */
export function stepUnits(doc: StepDocument): StepUnits {
  const map = stepEntityMap(doc)
  let lengthScaleToMm = 1
  let lengthUnit = 'mm'
  let angleScaleToRad = 1
  let angleUnit = 'rad'

  const candidateIds: number[] = []
  for (const entity of map.values()) {
    const ctx = stepRecord(entity, 'GLOBAL_UNIT_ASSIGNED_CONTEXT')
    if (ctx && ctx.parameters[0]?.kind === 'list') {
      for (const item of ctx.parameters[0].items) {
        const id = stepRefId(item)
        if (id !== undefined) candidateIds.push(id)
      }
    }
  }
  const candidates =
    candidateIds.length > 0
      ? candidateIds.map(id => map.get(id)).filter((e): e is StepEntity => e !== undefined)
      : Array.from(map.values())

  let gotLength = false
  let gotAngle = false
  for (const entity of candidates) {
    if (!gotLength && entity.records.some(r => r.typeName === 'LENGTH_UNIT')) {
      const resolved = evalUnitScale(entity, map, 'length')
      if (resolved) {
        lengthScaleToMm = resolved.scale
        lengthUnit = resolved.symbol
        gotLength = true
      }
    }
    if (!gotAngle && entity.records.some(r => r.typeName === 'PLANE_ANGLE_UNIT')) {
      const resolved = evalUnitScale(entity, map, 'angle')
      if (resolved) {
        angleScaleToRad = resolved.scale
        angleUnit = resolved.symbol
        gotAngle = true
      }
    }
  }

  return { lengthScaleToMm, lengthUnit, angleScaleToRad, angleUnit }
}
