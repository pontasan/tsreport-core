declare module 'node:module' {
  export function createRequire(filename: string): (specifier: string) => unknown
}

declare module 'node:crypto' {
  export function randomFillSync(buffer: Uint8Array): Uint8Array
}

declare const process: {
  cwd(): string
  execPath: string
}

declare module 'node:fs' {
  export function openSync(path: string, flags: 'r'): number
  export function closeSync(fd: number): void
  export function fstatSync(fd: number, options: { bigint: true }): { size: bigint, mtimeNs: bigint, ctimeNs: bigint }
  export function readSync(fd: number, buffer: Uint8Array, offset: number, length: number, position: number): number
}

declare module 'node:os' {
  export function cpus(): unknown[]
}

declare module 'node:worker_threads' {
  export class Worker {
    constructor(path: URL, options: { workerData: unknown, resourceLimits: { maxOldGenerationSizeMb: number } })
    once(event: 'error', listener: (error: Error) => void): void
    once(event: 'exit', listener: (code: number) => void): void
    on<T>(event: 'message', listener: (message: T) => void): void
    postMessage(message: unknown): void
    terminate(): Promise<number>
  }
  export const workerData: unknown
  export const parentPort: {
    postMessage(message: unknown): void
    on<T>(event: 'message', listener: (message: T) => void): void
    close(): void
  } | null
}
