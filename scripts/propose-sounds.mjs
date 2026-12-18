#!/usr/bin/env node
/**
 * Rank tagged trial clips per subject (AudioSet tags in scripts/.sound-cache/trials/tags.json,
 * produced by scripts/tag-sounds.py) and print proposals for manual review.
 *
 * Pipeline: fetch-sounds.mjs → build-sounds.mjs --trial → tag-sounds.py → propose-sounds.mjs →
 * edit sound-picks.json by hand → build-sounds.mjs --spectro → tag-sounds.py --final
 *
 *   node scripts/propose-sounds.mjs [ids...]          # table of ranked candidates
 *   node scripts/propose-sounds.mjs --write [ids...]  # also merge top picks into sound-picks.json (keeps manual picks)
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const tags = JSON.parse(fs.readFileSync(path.join(__dirname, '.sound-cache/trials/tags.json'), 'utf8'))
const picksPath = path.join(__dirname, 'sound-picks.json')
const picks = fs.existsSync(picksPath) ? JSON.parse(fs.readFileSync(picksPath, 'utf8')) : {}
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
const only = args.filter((a) => !a.startsWith('--'))

const BIG_CAT = /Roaring cats|^Roar$|Growling/
const BIRD = /^Bird|Bird vocalization|Chirp|Squawk|Caw|Hoot|Coo|Honk|Quack|Cluck|Crowing|Owl|Crow|Pigeon|Duck|Goose|Chicken|Fowl|Turkey/
const RELEVANT = {
  lion: BIG_CAT, tiger: BIG_CAT, leopard: BIG_CAT, jaguar: BIG_CAT, cheetah: /Roaring cats|Cat|Purr|Chirp|Growling|Animal/,
  dog: /^Dog$|Bark|Bow-wow|Yip/, cat: /^Cat$|Meow|Purr|Caterwaul/, wolf: /Howl|Canidae/, fox: /Canidae|Yip|Bark|Howl|Animal/,
  horse: /^Horse$|Neigh/, donkey: /Horse|Neigh|Animal|Livestock/, cow: /Cattle|Moo/, buffalo: /Cattle|Moo|Animal/,
  pig: /^Pig$|Oink/, goat: /Goat|Bleat/, sheep: /Sheep|Bleat/, camel: /Animal|Livestock|Growling/,
  mouse: /Rodents|Mouse|Squeak/, hamster: /Rodents|Mouse|Squeak/, squirrel: /Rodents|Mouse|Squeak|Chirp|Animal/,
  frog: /Frog|Croak/, snake: /Hiss|Snake|Rattle/, crocodile: /Animal|Growling|Roar/,
  whale: /Whale vocalization/, dolphin: /Whale vocalization|Animal|Squeak|Chirp/, seal: /Animal|Bark|Growling|Whale/,
  elephant: /Animal|Roar|Trumpet/, monkey: /Animal|Howl|Roar|Wild animals|Chimp|Monkey/,
  hen: /Chicken|Cluck|Fowl/, rooster: /Crowing|cock-a-doodle|Chicken|Fowl/, duck: /^Duck$|Quack/,
  goose: /Goose|Honk/, swan: /Goose|Honk|Bird/, pigeon: /Pigeon|Coo/, dove: /Pigeon|Coo/,
  crow: /^Crow$|Caw/, raven: /^Crow$|Caw|Bird/, owl: /^Owl$|Hoot/,
}
const DEFAULT_ANIMAL = /^Animal$|Wild animals|Growling|Roar|Livestock/
const HUMAN_MAX = 0.15
const MUSIC_MAX = 0.2

function score(t, category) {
  const re = RELEVANT[t.id] ?? (category === 'bird' ? BIRD : DEFAULT_ANIMAL)
  const rel = Math.max(0, ...t.top.filter(([l]) => re.test(l)).map(([, p]) => p))
  const speech = Math.max(
    t.human.Speech ?? 0,
    t.human['Male speech, man speaking'] ?? 0,
    t.human['Female speech, woman speaking'] ?? 0,
    t.human['Child speech, kid speaking'] ?? 0,
    t.human.Conversation ?? 0,
    t.human['Narration, monologue'] ?? 0,
    t.human.Singing ?? 0,
    t.human.Laughter ?? 0,
  )
  const music = t.human.Music ?? 0
  const ok = rel >= 0.1 && speech < HUMAN_MAX && music < MUSIC_MAX
  return { rel, speech, music, ok, s: rel - 2 * speech - music }
}

const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/catalog.json'), 'utf8'))
const cat = new Map(catalog.map((c) => [c.id, c.category]))
const byId = {}
for (const t of Object.values(tags)) (byId[t.id] ??= []).push({ ...t, ...score(t, cat.get(t.id)) })

for (const c of catalog) {
  if (c.category === 'fruit' || (only.length && !only.includes(c.id))) continue
  const list = (byId[c.id] ?? []).sort((a, b) => Number(b.ok) - Number(a.ok) || b.s - a.s)
  console.log(`## ${c.id}${picks[c.id] ? `  [pick: ${picks[c.id].file ?? 'none'}]` : ''}`)
  for (const t of list) {
    console.log(
      `  ${t.ok ? 'OK ' : '-- '} rel=${t.rel.toFixed(2)} sp=${t.speech.toFixed(2)} mu=${t.music.toFixed(2)}  ${t.file}  | ${t.top
        .slice(0, 4)
        .map(([l, p]) => `${l} ${p.toFixed(2)}`)
        .join(', ')}`,
    )
  }
  const best = list.find((t) => t.ok)
  if (WRITE && best && !picks[c.id]) picks[c.id] = { file: best.file, auto: true }
}
if (WRITE) fs.writeFileSync(picksPath, JSON.stringify(picks, null, 2) + '\n')
