/** File group values are stored without rounding or collapsing duplicate codes. */
export type DxfValue = string | number | boolean | bigint | Uint8Array
export type DxfValueType = 'string' | 'double' | 'int16' | 'int32' | 'int64' | 'boolean' | 'binary'
export interface DxfGroup {
  code: number
  value: DxfValue
}
export type DxfFormat = 'ascii' | 'binary'
export interface DxfDocument {
  format: DxfFormat
  groups: DxfGroup[]
  dosEof?: boolean
  /** Code width when a binary file has no version header. */
  binaryCodeWidth?: 1 | 2
}
export interface DxfReadOptions {
  /** Keep the spelling and line breaks of unchanged ASCII groups for writeDxf. */
  preserveFormatting?: boolean
  /** Original byte encoding for pre-2007 drawings without a usable code page. */
  encoding?: string
  /** Specify the type of nonstandard codes. */
  groupTypes?: Readonly<Record<number, DxfValueType>>
}
export interface DxfWriteOptions {
  format?: DxfFormat
  lineEnding?: '\r\n' | '\n' | '\r'
  groupTypes?: Readonly<Record<number, DxfValueType>>
}

/** Negative application-only codes are never file codes. */
export function dxfValueType(code: number): DxfValueType | undefined {
  if (!Number.isInteger(code) || code < 0) return undefined
  if (code <= 9) return 'string'
  if (code <= 59) return 'double'
  if (code <= 79) return 'int16'
  if (code >= 90 && code <= 99) return 'int32'
  if ((code >= 100 && code <= 102) || code === 105) return 'string'
  if (code >= 110 && code <= 149) return 'double'
  if (code >= 160 && code <= 169) return 'int64'
  if (code >= 170 && code <= 179) return 'int16'
  if (code >= 210 && code <= 239) return 'double'
  if (code >= 270 && code <= 289) return 'int16'
  if (code >= 290 && code <= 299) return 'boolean'
  if (code >= 300 && code <= 309) return 'string'
  if ((code >= 310 && code <= 319) || code === 1004) return 'binary'
  if (code >= 320 && code <= 369) return 'string'
  if (code >= 370 && code <= 389) return 'int16'
  if (code >= 390 && code <= 399) return 'string'
  if (code >= 400 && code <= 409) return 'int16'
  if (code >= 410 && code <= 419) return 'string'
  if (code >= 420 && code <= 429) return 'int32'
  if (code >= 430 && code <= 439) return 'string'
  if (code >= 440 && code <= 459) return 'int32'
  if (code >= 460 && code <= 469) return 'double'
  if (code >= 470 && code <= 481) return 'string'
  if ((code >= 999 && code <= 1003) || code === 1005) return 'string'
  if ((code >= 1010 && code <= 1013) || (code >= 1020 && code <= 1023) ||
    (code >= 1030 && code <= 1033) || (code >= 1040 && code <= 1042)) return 'double'
  if (code === 1070) return 'int16'
  if (code === 1071 || code === 5010) return 'int32'
  if (code === 5005) return 'string'
  if (code === 5003) return 'int16'
  if (code === 5001 || code === 5004 || code === 5008) return 'double'
  return undefined
}

export function kind(code: number, binary: boolean, options: DxfReadOptions): DxfValueType {
  if (!Number.isInteger(code) || code < 0 || code > 65535) throw new RangeError('Invalid DXF group code ' + code)
  if (code === 999 && binary) throw new RangeError('Group 999 comments are not part of binary DXF')
  const type = dxfValueType(code) ?? options.groupTypes?.[code]
  if (type !== undefined) return type
  // Text files delimit even an unrecognized value by a newline. With binary
  // data the type must be known before consuming any payload bytes.
  if (!binary) return 'string'
  throw new RangeError('Unknown binary DXF group code ' + code)
}

export function check(group: DxfGroup, type: DxfValueType, where: string): void {
  const v = group.value
  switch (type) {
    case 'string':
      if (typeof v === 'string') return
      break
    case 'double':
      if (typeof v === 'number' && Number.isFinite(v)) return
      break
    case 'int16':
      if (typeof v === 'number' && Number.isInteger(v) && v >= -32768 && v <= 32767) return
      break
    case 'int32':
      if (typeof v === 'number' && Number.isInteger(v) && v >= -2147483648 && v <= 4294967295) return
      break
    case 'int64':
      if (typeof v === 'bigint' && BigInt.asIntN(64, v) === v) return
      break
    case 'binary':
      if (v instanceof Uint8Array && v.length <= 127) return
      break
    case 'boolean':
      if (typeof v === 'boolean') return
      break
  }
  throw new RangeError('Invalid DXF ' + type + ' for group ' + group.code + ' at ' + where)
}

export function hex(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += b.toString(16).padStart(2, '0')
  return s.toUpperCase()
}

export function parseValue(raw: string, type: DxfValueType, line: number): DxfValue {
  if (type === 'string') return raw
  const s = raw.trim()
  switch (type) {
    case 'double':
      if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(s)) return Number(s)
      break
    case 'int16':
    case 'int32':
      if (/^[+-]?\d+$/.test(s)) return Number(s)
      break
    case 'int64':
      if (/^[+-]?\d{1,20}$/.test(s)) return BigInt(s)
      break
    case 'boolean':
      if (s === '0' || s === '1') return s === '1'
      break
    case 'binary': {
      if (s.length > 254 || s.length % 2 || /[^0-9a-f]/i.test(s)) break
      const bytes = new Uint8Array(s.length / 2)
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16)
      return bytes
    }
  }
  throw new SyntaxError('Invalid DXF ' + type + ' at line ' + line)
}
