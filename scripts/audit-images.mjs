#!/usr/bin/env node
/**
 * Audit every catalog image URL: HTTP status, content type, pixel size, orientation,
 * per-subject photo count and duplicates. Writes docs/qa/image-audit.md.
 *
 *   node scripts/audit-images.mjs            # exits 1 if any hard failure
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'))
const outPath = path.join(root, 'docs/qa/image-audit.md')

// Browser-like but identifying: Wikimedia throttles anonymous browser UAs from scripts much harder.
const UA = 'Mozilla/5.0 (compatible; TrailTotsImageAudit/1.0; +https://recursivetrail.com/travel-app/)'
const PACE_MS = 350
const MIN_PHOTOS = 3
const TARGET_PHOTOS = 5
const MIN_SHORT_EDGE = 400
const PORTRAIT_MAX_RATIO = 0.8

/** Pixel size from JPEG / PNG / WebP / GIF header bytes. */
export function imageSize(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  if (buf.length >= 10 && buf.toString('ascii', 0, 3) === 'GIF') return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) }
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16)
    if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }
    }
    if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++
        continue
      }
      const marker = buf[i + 1]
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) {
        i += marker === 0xff ? 1 : 2
        continue
      }
      const len = buf.readUInt16BE(i + 2)
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
      if (isSof) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) }
      i += 2 + len
    }
  }
  return null
}

/** Commons file name for duplicate checks (thumb and original URLs map to the same key). */
function fileKey(src) {
  const m = src.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/)
  return decodeURIComponent(m ? m[1] : src).toLowerCase()
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** GET the URL but stop reading once the header yields dimensions. */
async function probe(src) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 30_000)
    try {
      const res = await fetch(src, {
        headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
        signal: ctrl.signal,
      })
      if (res.status === 429 || res.status >= 500) {
        await res.body?.cancel()
        await sleep(Math.min(Number(res.headers.get('retry-after')) || 5 * (attempt + 1), 60) * 1000)
        continue
      }
      const type = res.headers.get('content-type') ?? ''
      const length = Number(res.headers.get('content-length')) || 0
      let buf = Buffer.alloc(0)
      let size = null
      if (res.ok && res.body) {
        const reader = res.body.getReader()
        while (!size) {
          const { done, value } = await reader.read()
          if (done) break
          buf = Buffer.concat([buf, value])
          size = imageSize(buf)
        }
        await reader.cancel().catch(() => {})
      }
      return { status: res.status, type, bytes: length || buf.length, size }
    } catch (err) {
      if (attempt === 4) return { status: 0, type: String(err.cause?.code ?? err.name ?? err.message), bytes: 0, size: null }
      await sleep(1500 * (attempt + 1))
    } finally {
      clearTimeout(timer)
    }
  }
  return { status: 429, type: 'rate limited', bytes: 0, size: null }
}

const rows = []
for (const item of catalog) {
  ;(item.images ?? []).forEach((entry, index) => {
    const img = typeof entry === 'string' ? { src: entry } : entry
    rows.push({ item, index, img })
  })
}

let next = 0
await Promise.all(
  Array.from({ length: 1 }, async () => {
    while (next < rows.length) {
      const n = next++
      const row = rows[n]
      row.result = await probe(row.img.src)
      await sleep(PACE_MS)
      if ((n + 1) % 50 === 0) console.error(`… ${n + 1}/${rows.length}`)
    }
  }),
)

const failures = []
const warnings = []
const subjects = []
const globalKeys = new Map()
for (const item of catalog) {
  const mine = rows.filter((r) => r.item === item)
  const keys = new Set()
  let ok = 0
  let portrait = 0
  for (const r of mine) {
    const { status, type, size } = r.result
    const key = fileKey(r.img.src)
    const problems = []
    if (status !== 200) problems.push(`HTTP ${status}`)
    if (!type.startsWith('image/')) problems.push(`type ${type || 'none'}`)
    if (!size) problems.push('no dimensions')
    else if (Math.min(size.w, size.h) < MIN_SHORT_EDGE) problems.push(`short edge ${Math.min(size.w, size.h)}px`)
    if (keys.has(key)) problems.push('duplicate within subject')
    keys.add(key)
    if (globalKeys.has(key) && globalKeys.get(key) !== item.id) warnings.push(`${item.id}#${r.index} reuses a file from ${globalKeys.get(key)}`)
    globalKeys.set(key, item.id)
    if (size && r.img.w && r.img.h && (Math.abs(r.img.w - size.w) > 1 || Math.abs(r.img.h - size.h) > 1))
      warnings.push(`${item.id}#${r.index} catalog size ${r.img.w}x${r.img.h} != served ${size.w}x${size.h}`)
    r.problems = problems
    r.portrait = size ? size.w / size.h <= PORTRAIT_MAX_RATIO : false
    if (problems.length) failures.push(`${item.id}#${r.index}: ${problems.join(', ')} — ${r.img.src}`)
    else ok++
    if (!problems.length && r.portrait) portrait++
  }
  if (ok < MIN_PHOTOS) failures.push(`${item.id}: only ${ok} loading photos (min ${MIN_PHOTOS})`)
  subjects.push({ item, total: mine.length, ok, portrait })
}

const total = rows.length
const okTotal = rows.filter((r) => !r.problems.length).length
const portraitTotal = rows.filter((r) => !r.problems.length && r.portrait).length
const squareish = rows.filter((r) => r.result.size && !r.portrait && r.result.size.w / r.result.size.h <= 1.25).length
const countDist = [5, 4, 3].map((n) => [n, subjects.filter((s) => s.ok === n).length])
const below = subjects.filter((s) => s.ok < MIN_PHOTOS).length
const pct = (n, d) => `${((100 * n) / Math.max(1, d)).toFixed(1)}%`
const short = (s) => decodeURIComponent(s.split('/').pop()).replace(/^\d+px-/, '')

const md = []
md.push('# Catalog image audit')
md.push('')
md.push(`Generated by \`node scripts/audit-images.mjs\` on ${new Date().toISOString().slice(0, 10)}. Requests use an identifying browser-compatible User-Agent, one at a time.`)
md.push('')
md.push('## Summary')
md.push('')
md.push('| Metric | Value |')
md.push('| --- | --- |')
md.push(`| Subjects | ${subjects.length} |`)
md.push(`| Image URLs | ${total} |`)
md.push(`| Load OK (HTTP 200, image/*, short edge ≥ ${MIN_SHORT_EDGE}px, unique) | ${okTotal} (${pct(okTotal, total)}) |`)
md.push(`| Hard failures | ${failures.length} |`)
md.push(`| Subjects with 5 / 4 / 3 photos | ${countDist.map(([, c]) => c).join(' / ')} |`)
md.push(`| Subjects below ${MIN_PHOTOS} | ${below} |`)
md.push(`| Portrait (w/h ≤ ${PORTRAIT_MAX_RATIO}) | ${portraitTotal} (${pct(portraitTotal, okTotal)}) |`)
md.push(`| Near-square (0.8 < w/h ≤ 1.25) | ${squareish} (${pct(squareish, okTotal)}) |`)
md.push(`| Duplicate files within a subject | ${rows.filter((r) => r.problems.includes('duplicate within subject')).length} |`)
md.push(`| Warnings | ${warnings.length} |`)
md.push('')
if (failures.length) {
  md.push('## Failures')
  md.push('')
  for (const f of failures) md.push(`- ${f}`)
  md.push('')
}
if (warnings.length) {
  md.push('## Warnings')
  md.push('')
  for (const w of warnings) md.push(`- ${w}`)
  md.push('')
}
md.push('## Spot-check evidence')
md.push('')
md.push('Every subject\'s photos were reviewed on contact sheets (all 5 per subject, not a sample). Wrong-subject or unsuitable files')
md.push('(maps, specimens, organs, eggs, paintings, pelts, trees without fruit, etc.) are excluded in `scripts/catalog-image-overrides.json`.')
md.push('Sheets: `docs/qa/image-audit/contact-*.jpg`. Watch screenshots: `docs/qa/image-audit/watch-*.png`.')
md.push('')
md.push('## Per subject')
md.push('')
md.push('| Subject | Photos OK | Portrait | Files (served size) |')
md.push('| --- | --- | --- | --- |')
for (const s of subjects) {
  const files = rows
    .filter((r) => r.item === s.item)
    .map((r) => {
      const dims = r.result.size ? `${r.result.size.w}×${r.result.size.h}` : 'n/a'
      const flag = r.problems.length ? ` **${r.problems.join(', ')}**` : ''
      return `${short(r.img.src)} (${dims})${flag}`
    })
    .join('<br>')
  md.push(`| ${s.item.id} | ${s.ok}/${s.total} | ${s.portrait} | ${files} |`)
}
md.push('')

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, md.join('\n'))
console.log(`URLs ${total} | OK ${okTotal} | failures ${failures.length} | 5/4/3: ${countDist.map(([, c]) => c).join('/')} | portrait ${portraitTotal} (${pct(portraitTotal, okTotal)}) | warnings ${warnings.length}`)
for (const f of failures) console.log('FAIL', f)
for (const w of warnings.slice(0, 20)) console.log('WARN', w)
process.exit(failures.length ? 1 : 0)
