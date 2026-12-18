// Local stand-in for the Apps Script Places API (scripts/apps-script/Code.gs).
// Mimics Apps Script: POST/GET on /exec answer 302 to /echo, which serves the JSON with CORS.
// Usage: node scripts/mock-places-api.mjs [port]
//   VITE_PLACES_API_URL=http://localhost:8787/exec npm run dev
// Fault injection: GET /fail?mode=ok|slow|500|reject|down  (down = /exec drops the connection)
import http from 'node:http'

const port = Number(process.argv[2] || 8787)
const KEYS = ['timestamp', 'placeName', 'mapsLink', 'category', 'visitStatus', 'kidFriendly', 'rating', 'notes', 'tripDay', 'submittedBy']
const rows = []
const replies = new Map()
let mode = 'ok'
let seq = 0

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Access-Control-Allow-Origin': '*', ...headers })
  res.end(body)
}

function redirectWith(res, obj) {
  const id = String(++seq)
  replies.set(id, JSON.stringify(obj))
  send(res, 302, '', { Location: `/echo?id=${id}` })
}

function handleExec(req, res, raw) {
  if (req.method === 'GET') return redirectWith(res, { ok: true, rows: [...rows].reverse() })
  console.log(`POST content-type=${req.headers['content-type']} body=${raw}`)
  if (mode === 'reject') return redirectWith(res, { ok: false, error: 'Mock rejection' })
  let data
  try {
    data = JSON.parse(raw || '{}')
  } catch (err) {
    return redirectWith(res, { ok: false, error: String(err) })
  }
  if (data.website_url) return redirectWith(res, { ok: true })
  const name = String(data.placeName || '').trim()
  const link = String(data.mapsLink || '').trim()
  if (!name) return redirectWith(res, { ok: false, error: 'Place name is required' })
  if (!/^https?:\/\//i.test(link)) return redirectWith(res, { ok: false, error: 'Maps link must start with http' })
  const row = { timestamp: new Date().toISOString() }
  for (const k of KEYS.slice(1)) row[k] = String(data[k] || '').slice(0, 2000)
  rows.push(row)
  redirectWith(res, { ok: true })
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`)
    if (url.pathname === '/fail') {
      mode = url.searchParams.get('mode') || 'ok'
      return send(res, 200, `mode=${mode}\n`)
    }
    if (url.pathname === '/echo') {
      const body = replies.get(url.searchParams.get('id')) ?? '{"ok":false,"error":"expired"}'
      return send(res, 200, body, { 'Content-Type': 'application/json' })
    }
    if (url.pathname !== '/exec') return send(res, 404, 'not found')
    if (req.method === 'OPTIONS') return send(res, 405, 'Apps Script has no preflight')
    if (mode === 'down') return req.socket.destroy()
    if (mode === '500') return send(res, 500, 'boom')
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const delay = mode === 'slow' ? 1500 : 0
      setTimeout(() => handleExec(req, res, raw), delay)
    })
  })
  .listen(port, () => console.log(`mock places API on http://localhost:${port}/exec`))
