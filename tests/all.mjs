// Every browser check, two at a time so they don't slow each other past their limits.
// Uses your installed Chrome, and needs the built version: npm run build, then npm run preview -- --port 4322.
import { spawn } from 'node:child_process'
const todo = [['promises'], ['keyboard'], ['list'], ['sidebar'], ['devices', 'touch'], ['devices', 'fold'], ['devices', 'sizes'], ['access', 'light'], ['access', 'dark']]
let failed = 0
const run = ([file, ...args]) => new Promise((done) => {
  let out = ''
  const p = spawn(process.execPath, [`tests/${file}.mjs`, ...args])
  p.stdout.on('data', (d) => (out += d))
  p.stderr.on('data', (d) => (out += d))
  p.on('close', (code) => {
    if (code) failed++
    console.log(`${code ? 'FAIL' : 'ok  '} ${[file, ...args].join(' ')}: ${out.match(/^ok/gm)?.length ?? 0} checks passed`)
    if (code) console.log(out)
    done()
  })
})
const worker = async () => { while (todo.length) await run(todo.shift()) }
await Promise.all([worker(), worker()])
process.exit(failed ? 1 : 0)
