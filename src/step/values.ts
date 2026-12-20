/** Physical encoding of an ISO 10303-21 exchange file (`p21` clear text or `stpz` gzip). */
export type StepFormat = 'p21' | 'stpz'

export type StepVec2 = readonly [number, number]
export type StepVec3 = readonly [number, number, number]

/**
 * Discriminated AST for every parameter token defined by ISO 10303-21 (Editions 1-3).
 * Keeping integers and reals distinct preserves untyped EXPRESS SELECT semantics on round-trip.
 */
export type StepValue =
  | { kind: 'unset' }
  | { kind: 'derived' }
  | { kind: 'integer'; value: number | bigint }
  | { kind: 'real'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'enum'; value: string }
  | { kind: 'binary'; bytes: Uint8Array; bitLength: number }
  | { kind: 'ref'; id: number }
  | { kind: 'constant'; name: string }
  | { kind: 'url'; uri: string }
  | { kind: 'typed'; typeName: string; parameter: StepValue }
  | { kind: 'list'; items: StepValue[] }

export interface StepSimpleRecord {
  typeName: string
  parameters: StepValue[]
}

/**
 * An entity instance in a DATA section (`#id = TYPE(...)` or complex `#id = (A(...) B(...))`).
 */
export interface StepEntity {
  id: number
  records: StepSimpleRecord[]
  /** Legacy Edition 1 `&SCOPE ... ENDSCOPE` local instances, if present. */
  scope?: StepEntity[]
  /** Optional Edition 1 `EXPORT (#id, ...)` list attached to `&SCOPE`. */
  exports?: number[]
}

export interface StepHeaderEntity {
  typeName: string
  parameters: StepValue[]
}

export interface StepAnchorTag {
  name: string
  value: StepValue
}

export interface StepAnchorItem {
  name: string
  value: StepValue
  tags?: StepAnchorTag[]
}

export interface StepReferenceItem {
  lhs: { kind: 'ref'; id: number } | { kind: 'constant'; name: string }
  uri: string
}

export interface StepDataSection {
  name?: string
  schema?: string
  entities: StepEntity[]
}

export interface StepDocument {
  format: StepFormat
  header: StepHeaderEntity[]
  anchors?: StepAnchorItem[]
  references?: StepReferenceItem[]
  dataSections: StepDataSection[]
  signatures?: string[]
}

export interface StepReadOptions {
  /** Fallback character encoding for non-conformant raw 8-bit bytes inside string literals. */
  encoding?: string
}

export interface StepWriteOptions {
  format?: StepFormat
  lineEnding?: '\n' | '\r\n'
  /**
   * `'ascii'` (default) emits standard `\X2\...\X0\` / `\X4\...\X0\` directives accepted by all CAD kernels.
   * `'utf8'` emits Edition 3 raw UTF-8 characters inside string literals.
   */
  stringEncoding?: 'ascii' | 'utf8'
}

export function stepUnset(): StepValue {
  return { kind: 'unset' }
}

export function stepDerived(): StepValue {
  return { kind: 'derived' }
}

export function stepInt(value: number | bigint): StepValue {
  if (typeof value === 'bigint') return { kind: 'integer', value }
  if (!Number.isInteger(value)) throw new RangeError('Expected an integer STEP value: ' + value)
  return { kind: 'integer', value }
}

export function stepReal(value: number): StepValue {
  if (!Number.isFinite(value)) throw new RangeError('Expected a finite real STEP value: ' + value)
  return { kind: 'real', value }
}

export function stepString(value: string): StepValue {
  return { kind: 'string', value }
}

export function stepEnum(value: string): StepValue {
  const normalized = value.trim().replace(/^\.|\.$/g, '').toUpperCase()
  if (!/^[A-Z_][A-Z0-9_]*$/.test(normalized)) {
    throw new RangeError('Invalid STEP enumeration identifier: ' + value)
  }
  return { kind: 'enum', value: normalized }
}

export function stepBool(value: boolean | 'unknown'): StepValue {
  return { kind: 'enum', value: value === 'unknown' ? 'U' : value ? 'T' : 'F' }
}

export function stepBinary(bytes: Uint8Array, bitLength = bytes.length * 8): StepValue {
  if (!Number.isInteger(bitLength) || bitLength < 0) {
    throw new RangeError('Invalid STEP binary bit length: ' + bitLength)
  }
  const minBytes = Math.ceil(bitLength / 8)
  if (bytes.length < minBytes) {
    throw new RangeError('STEP binary buffer too short for bit length ' + bitLength)
  }
  return { kind: 'binary', bytes: bytes.slice(0, minBytes), bitLength }
}

export function stepRef(id: number): StepValue {
  if (!Number.isInteger(id) || id <= 0) throw new RangeError('Invalid STEP entity instance id: ' + id)
  return { kind: 'ref', id }
}

export function stepTyped(typeName: string, parameter: StepValue): StepValue {
  const normalized = typeName.trim().toUpperCase()
  if (!/^[A-Z_][A-Z0-9_]*$/.test(normalized)) {
    throw new RangeError('Invalid STEP type keyword: ' + typeName)
  }
  return { kind: 'typed', typeName: normalized, parameter }
}

export function stepList(items: readonly StepValue[]): StepValue {
  return { kind: 'list', items: [...items] }
}

/** Extract a finite numeric value from an integer, real, or typed numeric parameter. */
export function stepNumber(value: StepValue | undefined): number | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepNumber(value.parameter)
  if (value.kind === 'real') return value.value
  if (value.kind === 'integer') return typeof value.value === 'bigint' ? Number(value.value) : value.value
  return undefined
}

/** Extract a STEP BOOLEAN or LOGICAL (`.T.` -> true, `.F.` -> false, `.U.` -> undefined). */
export function stepBoolean(value: StepValue | undefined): boolean | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepBoolean(value.parameter)
  if (value.kind !== 'enum') return undefined
  if (value.value === 'T' || value.value === 'TRUE') return true
  if (value.value === 'F' || value.value === 'FALSE') return false
  return undefined
}

/** Extract string content from a plain or typed STEP string parameter. */
export function stepText(value: StepValue | undefined): string | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepText(value.parameter)
  return value.kind === 'string' ? value.value : undefined
}

/** Extract an entity instance `#id` from a ref or typed ref parameter. */
export function stepRefId(value: StepValue | undefined): number | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepRefId(value.parameter)
  return value.kind === 'ref' ? value.id : undefined
}

/** Extract a homogeneous list of finite numbers (such as 2D/3D coordinates or knot vectors). */
export function stepNumberList(value: StepValue | undefined): number[] | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepNumberList(value.parameter)
  if (value.kind !== 'list') return undefined
  const out: number[] = []
  for (const item of value.items) {
    const n = stepNumber(item)
    if (n === undefined) return undefined
    out.push(n)
  }
  return out
}

/** Extract a list of `#id` entity references from a STEP aggregate parameter. */
export function stepRefList(value: StepValue | undefined): number[] | undefined {
  if (!value) return undefined
  if (value.kind === 'typed') return stepRefList(value.parameter)
  if (value.kind !== 'list') return undefined
  const out: number[] = []
  for (const item of value.items) {
    const id = stepRefId(item)
    if (id === undefined) return undefined
    out.push(id)
  }
  return out
}
