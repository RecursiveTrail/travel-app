#!/usr/bin/env node
/**
 * Apply hand-reviewed portrait picks (scripts/portrait-swaps.json, chosen from the
 * contact sheets written by find-portrait-images.mjs) to src/data/catalog.json.
 *
 * Per subject: fill up to 5 photos, then replace the widest landscape photos with
 * the picks. If the lead photo is landscape, the first pick becomes the lead.
 * The final file list is written to catalog-image-overrides.json as `pin` so a
 * later source-catalog-images.mjs run reproduces it.
 *
 *   node scripts/apply-portrait-swaps.mjs [--dry]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { imageInfo, thumbUrl } from './find-portrait-images.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = path.join(root, 'src/data/catalog.json')
const overridesPath = path.join(root, 'scripts/catalog-image-overrides.json')
const swaps = JSON.parse(fs.readFileSync(path.join(root, 'scripts/portrait-swaps.json'), 'utf8'))
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
const overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf8'))
const DRY = process.argv.includes('--dry')
const TARGET = 5
const THUMB_W = 1280

const isPortrait = (im) => im.w / im.h <= 0.8
const info = await imageInfo(Object.values(swaps).flat())

for (const [id, picks] of Object.entries(swaps)) {
  const item = catalog.find((c) => c.id === id)
  if (!item) throw new Error(`unknown subject ${id}`)
  const titles = item.imageAttribution.replace(/^Wikimedia Commons — /, '').split('; ')
  if (titles.length !== item.images.length) throw new Error(`${id}: attribution/images mismatch`)
  const current = item.images.map((im, i) => ({ ...im, title: titles[i] }))

  const fresh = picks.map((t) => {
    const f = info.get(t)
    if (!f) throw new Error(`${id}: no imageinfo for ${t}`)
    const w = Math.min(f.w, THUMB_W)
    return { src: f.w > THUMB_W ? thumbUrl(f.url, THUMB_W) : f.url, w, h: Math.round((f.h * w) / f.w), title: t.replace(/^File:/, '') }
  })

  const out = [...current]
  const queue = [...fresh]
  while (out.length < TARGET && queue.length) out.push(queue.shift())
  const widest = out
    .map((im, i) => ({ i, r: im.w / im.h }))
    .filter(({ i, r }) => r > 0.8 && !fresh.includes(out[i]))
    .sort((a, b) => b.r - a.r)
  for (const { i } of widest) {
    if (!queue.length) break
    out[i] = queue.shift()
  }
  if (queue.length) console.warn(`${id}: ${queue.length} pick(s) unused`)
  if (!isPortrait(out[0])) {
    const j = out.findIndex(isPortrait)
    if (j > 0) out.unshift(...out.splice(j, 1))
  }

  const before = current.filter(isPortrait).length
  item.images = out.map(({ title: _title, ...im }) => im)
  item.imageUrl = item.images[0].src
  item.imageAttribution = `Wikimedia Commons — ${out.map((im) => im.title).join('; ')}`
  overrides[id] = { ...(overrides[id] ?? {}), pin: out.map((im) => im.title) }
  console.log(`${id.padEnd(12)} portrait ${before}/${current.length} -> ${out.filter(isPortrait).length}/${out.length}`)
}

const all = catalog.flatMap((c) => c.images)
console.log(`\nPortrait share: ${all.filter(isPortrait).length}/${all.length} (${((100 * all.filter(isPortrait).length) / all.length).toFixed(1)}%)`)
if (!DRY) {
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n')
  fs.writeFileSync(overridesPath, JSON.stringify(overrides, null, 2) + '\n')
}
