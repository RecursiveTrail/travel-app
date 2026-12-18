// Mimics GitHub Pages: serves dist/ under /travel-app/, unknown paths get 404.html with status 404.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const DIST = process.argv[2]
const PORT = Number(process.argv[3] || 4180)
const BASE = '/travel-app/'
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.csv': 'text/csv' }

http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0])
    if (!url.startsWith(BASE)) {
      res.writeHead(404, { 'content-type': 'text/plain' })
      return res.end('outside base')
    }
    let file = path.join(DIST, url.slice(BASE.length))
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (fs.existsSync(file)) {
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' })
      return fs.createReadStream(file).pipe(res)
    }
    const fallback = path.join(DIST, '404.html')
    if (fs.existsSync(fallback)) {
      res.writeHead(404, { 'content-type': 'text/html' })
      return fs.createReadStream(fallback).pipe(res)
    }
    res.writeHead(404, { 'content-type': 'text/html' })
    res.end('<h1>404 File not found</h1><p>GitHub Pages</p>')
  })
  .listen(PORT, () => console.log(`ghpages-like server on http://localhost:${PORT}${BASE}`))
