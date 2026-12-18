#!/usr/bin/env node
/**
 * Freesound candidates for subjects Commons couldn't cover. The Freesound API needs a key,
 * so this reads the public search page (one request at a time) and downloads the
 * 128 kbps previews of CC0 / CC-BY / CC-BY-NC results. Sampling+ and anything else is skipped.
 *
 *   node scripts/fetch-sounds-freesound.mjs            # every id in QUERIES
 *   node scripts/fetch-sounds-freesound.mjs koala      # only these ids
 *
 * Output: scripts/.sound-cache/<id>/fs-<soundId>.mp3 and docs/qa/sound-candidates-freesound.json
 * (merged by build-sounds.mjs with the Commons candidates).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const outPath = path.join(root, 'docs/qa/sound-candidates-freesound.json')
const cacheDir = path.join(__dirname, '.sound-cache')
const UA = 'Mozilla/5.0 (Macintosh) TrailTotsSoundBot/1.0 (https://recursivetrail.com/travel-app/; education)'
const MAX_PER_SUBJECT = 14
const MAX_DUR = 120
/** Titles that are clearly not a live animal recording. */
const JUNK_RE = /accent|boing|typing|switch|keyboard|click|toy|plastic|synth|loop|bpm|beat|music|song|voice|spoken|english|pronoun|cartoon|plush|game|robot|computer|wheel|tank|shark attack|jaws|fins?\b/i

export const QUERIES = {
  koala: ['koala', 'tag:koala'],
  kangaroo: ['kangaroo', 'wallaby', 'tag:kangaroo'],
  rabbit: ['rabbit squeal', 'rabbit', 'tag:rabbit'],
  hedgehog: ['hedgehog', 'tag:hedgehog'],
  hippo: ['hippo', 'hippopotamus', 'tag:hippo'],
  rhino: ['rhino', 'rhinoceros', 'tag:rhino'],
  buffalo: ['water buffalo', 'buffalo', 'tag:buffalo'],
  mouse: ['mouse squeak', 'mice squeak', 'tag:mouse', 'House Mouse Chatter'],
  hamster: ['hamster', 'tag:hamster'],
  otter: ['otter', 'tag:otter'],
  shark: ['shark'],
  turtle: ['tortoise', 'turtle', 'tag:tortoise'],
  lizard: ['gecko', 'lizard', 'tag:gecko'],
  chameleon: ['chameleon'],
  leopard: ['leopard', 'tag:leopard'],
  albatross: ['albatross', 'tag:albatross'],
  ostrich: ['ostrich', 'tag:ostrich', 'Ostrich Male Single'],
}

const LICENSES = { 'Creative Commons 0': 'CC0', Attribution: 'CC BY 4.0', 'Attribution NonCommercial': 'CC BY-NC 4.0' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url, binary = false) {
  for (let i = 0; i < 5; i++) {
    await sleep(1200)
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) })
      if (res.ok) return binary ? Buffer.from(await res.arrayBuffer()) : res.text()
    } catch {
      // timeout or reset: retry with backoff
    }
    await sleep(3000 * 2 ** i)
  }
  throw new Error(`failed ${url}`)
}

const attr = (block, name) => block.match(new RegExp(`data-${name}="([^"]*)"`))?.[1] ?? ''
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"')

function parse(html) {
  return html
    .split('class="bw-search__result"')
    .slice(1)
    .map((b) => {
      const lic = b.match(/License: ([^"]+)"/)?.[1] ?? ''
      const desc = b.match(/<p class="text-grey[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''
      return {
        soundId: attr(b, 'sound-id'),
        author: attr(b, 'username'),
        title: unescape(attr(b, 'title')),
        dur: Number(attr(b, 'duration')),
        mp3: attr(b, 'mp3').replace('-lq.mp3', '-hq.mp3'),
        licenseName: lic,
        description: unescape(desc.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()).slice(0, 300),
      }
    })
    .filter((r) => r.soundId)
}

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const report = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {}
  for (const [id, terms] of Object.entries(QUERIES)) {
    if (only.length && !only.includes(id)) continue
    const seen = new Map((report[id]?.candidates ?? []).map((c) => [c.soundId, c]))
    for (const term of terms) {
      const tag = term.startsWith('tag:') ? term.slice(4) : null
      const q = tag ? `f=${encodeURIComponent(`tag:${tag}`)}` : `q=${encodeURIComponent(term)}`
      const html = await get(`https://freesound.org/search/?${q}`)
      for (const r of parse(html)) {
        if (seen.has(r.soundId)) continue
        const word = (tag ?? term).split(' ')[0].replace(/s$/, '').toLowerCase()
        const relevant = Boolean(tag) || `${r.title} ${r.description}`.toLowerCase().includes(word)
        seen.set(r.soundId, {
          ...r,
          file: `freesound ${r.soundId}: ${r.title}`,
          page: `https://freesound.org/people/${encodeURIComponent(r.author)}/sounds/${r.soundId}/`,
          license: LICENSES[r.licenseName] ?? r.licenseName,
          source: 'Freesound',
          licenseOk: Boolean(LICENSES[r.licenseName]) && r.dur <= MAX_DUR && relevant && !JUNK_RE.test(r.title),
          foundIn: [`freesound:${term}`],
        })
      }
    }
    const cands = [...seen.values()]
    fs.mkdirSync(path.join(cacheDir, id), { recursive: true })
    let n = cands.filter((c) => c.local).length
    for (const c of cands) {
      if (c.local || !c.licenseOk || n >= MAX_PER_SUBJECT) continue
      const local = path.join(cacheDir, id, `fs-${c.soundId}.mp3`)
      if (!fs.existsSync(local)) fs.writeFileSync(local, await get(c.mp3, true))
      c.local = path.relative(root, local)
      n++
    }
    report[id] = { candidates: cands }
    console.log(`${id.padEnd(10)} results=${cands.length} ok=${cands.filter((c) => c.licenseOk).length} dl=${n}`)
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2))
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
