#!/usr/bin/env node
/**
 * Trim, normalize and encode reviewed sound picks into public/sounds/<id>.mp3 and
 * write src/data/sounds.json (attribution) + docs/qa/sound-coverage.md.
 *
 * Picks live in scripts/sound-picks.json:
 *   { "<id>": { "file": "<Commons file name>", "start"?: sec, "dur"?: sec, "lowpass"?: Hz, "note"?: "..." } }
 * Without start, the loudest window of `dur` (default 4s, clamped 2–5s) is used.
 *
 *   node scripts/build-sounds.mjs           # build all picks
 *   node scripts/build-sounds.mjs lion owl  # only these
 *   node scripts/build-sounds.mjs --spectro # also write docs/qa/spectrograms/<id>.png
 *   node scripts/build-sounds.mjs --trial   # encode all candidates for review (no outputs written)
 */
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const FFMPEG = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'
const FFPROBE = fs.existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe'
const picks = JSON.parse(fs.readFileSync(path.join(__dirname, 'sound-picks.json'), 'utf8'))
const cands = {}
for (const f of fs.readdirSync(path.join(root, 'docs/qa')).filter((n) => /^sound-candidates.*\.json$/.test(n))) {
  for (const [id, e] of Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'docs/qa', f), 'utf8')))) {
    const cur = (cands[id] ??= { ...e, candidates: [] })
    for (const c of e.candidates) if (!cur.candidates.some((x) => x.file === c.file)) cur.candidates.push(c)
  }
}
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'))
const outDir = path.join(root, 'public/sounds')
const spectroDir = path.join(root, 'docs/qa/spectrograms')
const soundsJson = path.join(root, 'src/data/sounds.json')
const coverageMd = path.join(root, 'docs/qa/sound-coverage.md')

const args = process.argv.slice(2)
const SPECTRO = args.includes('--spectro')
const only = args.filter((a) => !a.startsWith('--'))

const TARGET_LUFS = -16
const LIMIT = 0.7 // ≈ −3 dBFS
const MAX_GAIN_DB = 30
const FADE = 0.05
const SR = 8000

function ff(argv, opts = {}) {
  return execFileSync(FFMPEG, ['-hide_banner', '-nostdin', ...argv], {
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  })
}

function stderrOf(argv) {
  return spawnSync(FFMPEG, ['-hide_banner', '-nostdin', ...argv], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr
}

function probe(file, entries) {
  return execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', entries, '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  }).trim()
}

/** Loudest window of `dur` seconds using 50ms RMS frames. */
function loudestStart(src, dur) {
  const pcm = ff(['-i', src, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'])
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2))
  const total = samples.length / SR
  if (total <= dur) return { start: 0, dur: total, total }
  const frame = SR / 20
  const energy = []
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let e = 0
    for (let j = i; j < i + frame; j++) e += samples[j] * samples[j]
    energy.push(e / frame)
  }
  const w = Math.round(dur * 20)
  let sum = 0
  for (let i = 0; i < w; i++) sum += energy[i]
  let best = sum
  let bestI = 0
  for (let i = w; i < energy.length; i++) {
    sum += energy[i] - energy[i - w]
    if (sum > best) {
      best = sum
      bestI = i - w + 1
    }
  }
  return { start: Math.max(0, bestI / 20 - 0.1), dur, total }
}

function finalLoudness(file) {
  const err = stderrOf(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'])
  const summary = err.slice(err.lastIndexOf('Summary:'))
  const I = Number(summary.match(/I:\s+(-?[\d.]+) LUFS/)?.[1])
  const peak = Number(summary.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])
  return { lufs: I, peakDb: peak }
}

/**
 * Trim → mono → gain to −16 LUFS → peak limiter (−3 dBFS) → 50ms fades → 96k mp3.
 * Clips under 2s are padded with silence. Gain is corrected iteratively because the
 * limiter pulls peaky sounds (snorts, drums) below target on the first pass.
 */
export function encodeClip(src, p, out) {
  const want = Math.min(5, Math.max(2, p.dur ?? 4))
  const win = p.start != null ? { start: p.start, dur: want } : loudestStart(src, want)
  const mono = Number(probe(src, 'stream=channels')) >= 2 ? 'pan=mono|c0=0.5*c0+0.5*c1,' : ''
  const tmp = `${out}.wav`
  ff(['-y', '-ss', win.start.toFixed(2), '-t', win.dur.toFixed(2), '-i', src, '-af', `aresample=44100,${mono}highpass=f=70${p.lowpass ? `,lowpass=f=${p.lowpass}` : ''}`, '-ac', '1', tmp])
  const pad = win.dur < 2 ? ',apad=whole_dur=2.5' : ''
  let gain = TARGET_LUFS - finalLoudness(tmp).lufs
  let loud
  for (let i = 0; i < 4; i++) {
    gain = Math.min(MAX_GAIN_DB, gain)
    const af = `volume=${gain.toFixed(2)}dB,alimiter=limit=${LIMIT}:attack=5:release=60:level=false,afade=t=in:d=${FADE},areverse,afade=t=in:d=${FADE},areverse${pad}`
    ff(['-y', '-i', tmp, '-af', af, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', out])
    loud = finalLoudness(out)
    const err = TARGET_LUFS - loud.lufs
    if (Math.abs(err) <= 0.7 || gain >= MAX_GAIN_DB) break
    gain += err
  }
  fs.rmSync(tmp, { force: true })
  const dur = Number(probe(out, 'format=duration').split('\n').pop())
  return { start: win.start, dur, lufs: loud.lufs, peakDb: loud.peakDb, bytes: fs.statSync(out).size }
}

function credit(c) {
  return {
    source: c.source ?? 'Wikimedia Commons',
    author: c.author || 'Unknown',
    license: c.license,
    url: c.page,
    title: c.title && c.source === 'Freesound' ? c.title : c.file,
  }
}

/** Encode every downloaded candidate to scripts/.sound-cache/trials/<id>/<n>.mp3 for tagging/review. */
function trials() {
  const dir = path.join(__dirname, '.sound-cache/trials')
  const manifest = []
  for (const [id, entry] of Object.entries(cands)) {
    if (only.length && !only.includes(id)) continue
    fs.mkdirSync(path.join(dir, id), { recursive: true })
    entry.candidates
      .filter((c) => c.licenseOk && c.local)
      .forEach((c, n) => {
        const out = path.join(dir, id, `${n}-${c.file.replace(/[^\w]+/g, '_').slice(0, 40)}.mp3`)
        if (fs.existsSync(out)) {
          manifest.push({ id, file: c.file, trial: path.relative(root, out) })
          return
        }
        try {
          const r = encodeClip(path.join(root, c.local), {}, out)
          manifest.push({ id, file: c.file, trial: path.relative(root, out), ...r })
        } catch (e) {
          console.warn(`${id}: ${c.file} failed: ${String(e.message).slice(0, 120)}`)
        }
      })
    console.log(`trials ${id}`)
  }
  fs.writeFileSync(path.join(dir, only.length ? `manifest-${only.join('-')}.json` : 'manifest.json'), JSON.stringify(manifest, null, 1))
}

async function main() {
  if (args.includes('--trial')) return trials()
  fs.mkdirSync(outDir, { recursive: true })
  if (SPECTRO) fs.mkdirSync(spectroDir, { recursive: true })
  const existing = fs.existsSync(soundsJson) ? JSON.parse(fs.readFileSync(soundsJson, 'utf8')) : []
  const byId = new Map(existing.map((s) => [s.id, s]))

  for (const [id, p] of Object.entries(picks)) {
    if (only.length && !only.includes(id)) continue
    if (!p.file) {
      byId.delete(id)
      continue
    }
    const c = cands[id]?.candidates.find((x) => x.file === p.file)
    if (!c?.local) throw new Error(`${id}: pick ${p.file} not downloaded`)
    const src = path.join(root, c.local)
    const out = path.join(outDir, `${id}.mp3`)
    const { start, dur, lufs, peakDb, bytes } = encodeClip(src, p, out)
    if (SPECTRO) {
      ff(['-y', '-i', out, '-lavfi', 'showspectrumpic=s=480x200:legend=0:color=intensity', path.join(spectroDir, `${id}.png`)])
    }
    byId.set(id, {
      id,
      file: `sounds/${id}.mp3`,
      ...credit(c),
      start: Number(start.toFixed(2)),
      dur: Number(dur.toFixed(2)),
      lufs,
      peakDb,
      bytes,
    })
    console.log(`${id.padEnd(12)} ${start.toFixed(1)}s+${dur.toFixed(1)}s  ${lufs} LUFS  peak ${peakDb}  ${(bytes / 1024).toFixed(0)}KB  ${c.license}`)
  }

  const order = catalog.map((x) => x.id)
  const list = [...byId.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  fs.writeFileSync(
    soundsJson,
    JSON.stringify(list.map(({ id, file, source, author, license, url, title }) => ({ id, file, source, author, license, url, title })), null, 2) + '\n',
  )
  writeCoverage(list)
}

function writeCoverage(list) {
  const have = new Set(list.map((s) => s.id))
  const lines = ['# Animal sound coverage', '', 'Generated by `node scripts/build-sounds.mjs`.', '']
  let totalBytes = 0
  const lic = {}
  for (const cat of ['animal', 'bird']) {
    const subs = catalog.filter((c) => c.category === cat)
    const n = subs.filter((s) => have.has(s.id)).length
    lines.push(`- ${cat}s: ${n}/${subs.length} (${Math.round((100 * n) / subs.length)}%)`)
  }
  for (const s of list) {
    totalBytes += s.bytes ?? 0
    lic[s.license] = (lic[s.license] ?? 0) + 1
  }
  lines.push(`- total size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`)
  lines.push(`- licenses: ${Object.entries(lic).map(([k, v]) => `${k} ×${v}`).join(', ')}`)
  lines.push('', '| id | category | clip | LUFS | peak dBFS | license | author | source |', '| --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const c of catalog) {
    if (c.category === 'fruit') continue
    const s = list.find((x) => x.id === c.id)
    const note = picks[c.id]?.note ?? ''
    if (!s) {
      lines.push(`| ${c.id} | ${c.category} | — (name repeat) ${note} | | | | | |`)
      continue
    }
    lines.push(
      `| ${c.id} | ${c.category} | ${s.start}s +${s.dur}s | ${s.lufs} | ${s.peakDb} | ${s.license} | ${s.author.replace(/\|/g, '/')} | [${s.title.replace(/\|/g, '/')}](${s.url}) |`,
    )
  }
  fs.writeFileSync(coverageMd, lines.join('\n') + '\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
