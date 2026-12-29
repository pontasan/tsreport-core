import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const systemPython = process.platform === 'win32' ? 'python' : 'python3'
export const localPython = resolve('.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
export const testPython = process.env.PYTHON ?? (existsSync('.venv/pyvenv.cfg') ? localPython : systemPython)
