// Starts the dev backend and Vite for testing on the M3 (SPEC-v2 Subtask 8),
// or with --poll-once runs exactly one poller pass against the dev database.
// Settings come from .env.local (DEV_BACKEND_PORT, DEV_VITE_PORT, DEV_DB_PATH);
// the backend itself never reads .env files. No dependencies.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

const PRODUCTION_PORTS = new Set([22110, 3000, 3100, 3200, 3300, 3400, 3500, 3600, 3601, 3700, 3800])

function readEnvFile(path) {
  const env = {}
  if (!existsSync(path)) return env
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (!match || line.trim().startsWith('#')) continue
    env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return env
}

function fail(message) {
  console.error(`dev-all: ${message}`)
  process.exit(1)
}

const file = readEnvFile(resolve('.env.local'))
const backendPort = Number(file.DEV_BACKEND_PORT)
const vitePort = Number(file.DEV_VITE_PORT)
const rawDbPath = file.DEV_DB_PATH ?? ''
const dbPath = resolve(rawDbPath.replace(/^~(?=\/|$)/, homedir()))

if (!Number.isInteger(backendPort) || !Number.isInteger(vitePort)) {
  fail('DEV_BACKEND_PORT and DEV_VITE_PORT must be set in .env.local')
}
if (PRODUCTION_PORTS.has(backendPort) || PRODUCTION_PORTS.has(vitePort)) {
  fail('a production port is configured in .env.local; dev must use its own ports')
}
if (rawDbPath === '') fail('DEV_DB_PATH must be set in .env.local')
if (dbPath.startsWith('/srv/')) fail('DEV_DB_PATH points into /srv (production); use a dev copy')

const apiTarget = `http://127.0.0.1:${backendPort}`
const backendEnv = {
  ...process.env,
  HOST: '127.0.0.1',
  PORT: String(backendPort),
  DB_PATH: dbPath,
  POLLER: 'off',
}

if (process.argv.includes('--poll-once')) {
  const child = spawn(process.execPath, ['server/poll-once.ts'], { env: backendEnv, stdio: 'inherit' })
  child.on('exit', (code) => process.exit(code ?? 1))
} else {
  const children = []

  function start(name, command, args, env) {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
    for (const stream of [child.stdout, child.stderr]) {
      let rest = ''
      stream.on('data', (chunk) => {
        const lines = (rest + chunk.toString()).split('\n')
        rest = lines.pop() ?? ''
        for (const line of lines) console.log(`[${name}] ${line}`)
      })
    }
    child.on('exit', (code, signal) => {
      console.log(`[${name}] exited (${signal ?? code})`)
      stopAll(code ?? 0)
    })
    children.push(child)
    return child
  }

  let stopping = false
  function stopAll(code) {
    if (stopping) return
    stopping = true
    for (const child of children) if (child.exitCode === null) child.kill('SIGTERM')
    setTimeout(() => process.exit(code), 300)
  }

  process.on('SIGINT', () => stopAll(0))
  process.on('SIGTERM', () => stopAll(0))

  console.log(`dev-all: backend ${apiTarget} (DB ${dbPath}, poller off), Vite http://127.0.0.1:${vitePort}/Spritverbrauch/`)
  start('api', process.execPath, ['server/index.ts'], backendEnv)
  // Vite reads DEV_* itself (loadEnv); the variable from the environment wins
  // over the file, so the proxy always points at this backend.
  start(
    'vite',
    process.execPath,
    [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'],
    { ...process.env, DEV_API_TARGET: apiTarget },
  )
}
