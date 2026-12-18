// Local stand-in for the Google Form (`formResponse`) and the public Sheet CSV (gviz).
// Entry names come from src/content/places-form.json, so placeholder entries work too.
// Usage: node scripts/mock-places-form.mjs [port]
//   VITE_PLACES_FORM_ACTION=http://localhost:8788/formResponse \
//   VITE_PLACES_CSV_URL=http://localhost:8788/csv npm run dev
// Fault injection:
//   GET /fail?form=ok|lag|drop|404|down   lag = row shows up 6s late, drop = 200 but no row, down = connection dropped
//   GET /fail?csv=ok|401|down             401 = Sheet not public, down = connection dropped
//   GET /reset                            clears rows and faults
import fs from 'node:fs'
import http from 'node:http'

const port = Number(process.argv[2] || 8788)
const configPath = new URL('../src/content/places-form.json', import.meta.url)
const HEADERS = ['Timestamp']
let rows = []
let formMode = 'ok'
let csvMode = 'ok'

function fields() {
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  return Object.values(cfg.fields).map((f) => ({ entry: f.entry, label: f.label }))
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function csvCell(v) {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

function toCsv() {
  const f = fields()
  const lines = [[...HEADERS, ...f.map((x) => x.label)]]
  for (const r of rows) lines.push([r.timestamp, ...f.map((x) => r[x.entry] ?? '')])
  return lines.map((l) => l.map((c) => csvCell(String(c))).join(',')).join('\n')
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers)
  res.end(body)
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`)
    if (url.pathname === '/fail') {
      formMode = url.searchParams.get('form') ?? formMode
      csvMode = url.searchParams.get('csv') ?? csvMode
      return send(res, 200, `form=${formMode} csv=${csvMode}\n`)
    }
    if (url.pathname === '/reset') {
      rows = []
      formMode = 'ok'
      csvMode = 'ok'
      return send(res, 200, 'reset\n')
    }
    if (url.pathname === '/csv') {
      if (csvMode === 'down') return req.socket.destroy()
      if (csvMode === '401') return send(res, 401, '<!DOCTYPE html><p>Sign in</p>', { 'Content-Type': 'text/html' })
      return send(res, 200, toCsv(), { 'Content-Type': 'text/csv; charset=utf-8', 'Access-Control-Allow-Origin': '*' })
    }
    if (url.pathname === '/formResponse' && req.method === 'POST') {
      if (formMode === 'down') return req.socket.destroy()
      let raw = ''
      req.on('data', (c) => (raw += c))
      req.on('end', () => {
        const data = Object.fromEntries(new URLSearchParams(raw))
        console.log(`POST formResponse mode=${formMode} ${JSON.stringify(data)}`)
        if (formMode === '404') return send(res, 404, '<p>Not found</p>', { 'Content-Type': 'text/html' })
        const row = { timestamp: stamp(), ...data }
        if (formMode === 'ok') rows.push(row)
        if (formMode === 'lag') setTimeout(() => rows.push({ ...row, timestamp: stamp() }), 6000)
        send(res, 200, '<p>Your response has been recorded.</p>', { 'Content-Type': 'text/html' })
      })
      return
    }
    send(res, 404, 'not found')
  })
  .listen(port, () => console.log(`mock Google Form + Sheet CSV on http://localhost:${port}`))
