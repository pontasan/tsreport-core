import { execFileSync } from 'node:child_process'
import { localPython, systemPython } from './test-python.mjs'

execFileSync(systemPython, ['-m', 'venv', '.venv'], { stdio: 'inherit' })
execFileSync(localPython, ['-m', 'pip', 'install', 'fonttools', 'brotli'], { stdio: 'inherit' })
