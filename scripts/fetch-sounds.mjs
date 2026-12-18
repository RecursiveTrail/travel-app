#!/usr/bin/env node
/**
 * Find openly licensed animal/bird recordings on Wikimedia Commons and download
 * candidates for review.
 *
 * commons.wikimedia.org is unreachable on some networks, so discovery goes through
 * Wikipedia (audio files embedded in species articles across many languages, and
 * Wikidata P51 "audio") and metadata through en.wikipedia's shared-repo imageinfo.
 * Files are downloaded from upload.wikimedia.org.
 *
 *   node scripts/fetch-sounds.mjs              # non-fruit subjects not yet in the report
 *   node scripts/fetch-sounds.mjs lion owl     # only these ids
 *   node scripts/fetch-sounds.mjs --search koala   # add Commons search hits (SEARCH_TERMS) to the report
 *
 * Output: scripts/.sound-cache/<id>/<file> and docs/qa/sound-candidates.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'))
const cacheDir = path.join(__dirname, '.sound-cache')
const outPath = process.env.SOUND_REPORT ? path.resolve(process.env.SOUND_REPORT) : path.join(root, 'docs/qa/sound-candidates.json')

const UA = 'TrailTotsSoundBot/1.0 (https://recursivetrail.com/travel-app/; education)'
const LANGS = ['en', 'de', 'fr', 'nl', 'pl', 'sv', 'es', 'it', 'pt', 'ru', 'fi', 'cs', 'hu', 'uk', 'no', 'da']
const AUDIO_RE = /\.(ogg|oga|wav|mp3|flac|opus)$/i
/** Spoken-article readings and word pronunciations, not animal recordings. */
const SPEECH_FILE_RE = /article|spoken|pronunciation|^LL-Q|^[A-Za-z]{2,3}-[^ ]*\.(ogg|oga|wav|mp3|flac)$|\bintro\b/i
const MAX_PER_SUBJECT = 8
const MAX_BYTES = 15_000_000

/** en.wikipedia articles to mine per subject (species first, then the sound article). */
const ARTICLES = {
  lion: ['Lion', 'Asiatic lion', 'Roar (vocalization)'],
  tiger: ['Tiger', 'Bengal tiger', 'Siberian tiger'],
  elephant: ['Asian elephant', 'African bush elephant', 'Elephant', 'Elephant communication'],
  giraffe: ['Giraffe'],
  zebra: ['Plains zebra', 'Zebra', "Grévy's zebra"],
  monkey: ['Rhesus macaque', 'Monkey', 'Howler monkey', 'Mantled howler', 'Bonnet macaque', 'Gray langur'],
  panda: ['Giant panda'],
  koala: ['Koala'],
  kangaroo: ['Red kangaroo', 'Kangaroo', 'Eastern grey kangaroo'],
  bear: ['Brown bear', 'American black bear', 'Asian black bear', 'Sloth bear'],
  wolf: ['Wolf', 'Howling', 'Gray wolf'],
  fox: ['Red fox', 'Arctic fox'],
  deer: ['Red deer', 'Chital', 'Deer', 'Elk', 'Fallow deer', 'Roe deer'],
  rabbit: ['European rabbit', 'Rabbit'],
  squirrel: ['Red squirrel', 'Eastern gray squirrel', 'Indian palm squirrel', 'Squirrel'],
  hedgehog: ['European hedgehog', 'Hedgehog'],
  hippo: ['Hippopotamus'],
  rhino: ['Black rhinoceros', 'White rhinoceros', 'Indian rhinoceros', 'Rhinoceros'],
  camel: ['Dromedary', 'Bactrian camel', 'Camel'],
  horse: ['Horse', 'Neigh', 'Horse behavior'],
  donkey: ['Donkey', 'Bray (sound)'],
  cow: ['Cattle', 'Moo', 'Zebu'],
  buffalo: ['Water buffalo', 'American bison', 'African buffalo'],
  goat: ['Goat'],
  sheep: ['Sheep', 'Bleat'],
  pig: ['Pig', 'Domestic pig', 'Wild boar'],
  dog: ['Dog', 'Bark (sound)', 'Dog communication'],
  cat: ['Cat', 'Meow', 'Purr', 'Cat communication'],
  mouse: ['House mouse', 'Mouse'],
  hamster: ['Golden hamster', 'Hamster'],
  otter: ['Eurasian otter', 'Sea otter', 'Giant otter', 'Otter', 'North American river otter'],
  seal: ['Harbor seal', 'Grey seal', 'Bearded seal', 'Weddell seal', 'Leopard seal', 'Pinniped'],
  dolphin: ['Common bottlenose dolphin', 'Dolphin', 'Bottlenose dolphin'],
  whale: ['Humpback whale', 'Whale song', 'Killer whale', 'Blue whale', 'Beluga whale'],
  shark: [],
  turtle: [],
  frog: ['Common frog', 'American bullfrog', 'Frog', 'Asian common toad', 'Green frog', 'Spring peeper'],
  crocodile: ['Nile crocodile', 'American alligator', 'Mugger crocodile', 'Saltwater crocodile'],
  snake: ['Indian cobra', 'King cobra', 'Puff adder', 'Rattlesnake'],
  lizard: [],
  chameleon: [],
  penguin: ['African penguin', 'Emperor penguin', 'King penguin', 'Penguin', 'Adélie penguin'],
  cheetah: ['Cheetah'],
  leopard: ['Leopard', 'Indian leopard', 'African leopard'],
  jaguar: ['Jaguar'],
  eagle: ['Bald eagle', 'Golden eagle', 'White-tailed eagle', 'African fish eagle'],
  owl: ['Tawny owl', 'Great horned owl', 'Eurasian eagle-owl', 'Barn owl', 'Spotted owlet', 'Barred owl'],
  parrot: ['Rose-ringed parakeet', 'Grey parrot', 'Alexandrine parakeet', 'Budgerigar'],
  peacock: ['Indian peafowl', 'Peafowl'],
  sparrow: ['House sparrow', 'Eurasian tree sparrow'],
  crow: ['House crow', 'Carrion crow', 'American crow', 'Large-billed crow'],
  pigeon: ['Rock dove', 'Feral pigeon', 'Common wood pigeon'],
  duck: ['Mallard', 'Domestic duck'],
  swan: ['Whooper swan', 'Mute swan', 'Trumpeter swan', 'Black swan', 'Tundra swan'],
  goose: ['Greylag goose', 'Canada goose', 'Domestic goose', 'Bar-headed goose'],
  hen: ['Chicken'],
  rooster: ['Chicken', 'Rooster', 'Red junglefowl'],
  flamingo: ['Greater flamingo', 'American flamingo', 'Lesser flamingo', 'Chilean flamingo'],
  pelican: ['Great white pelican', 'Brown pelican', 'Australian pelican', 'American white pelican'],
  crane: ['Common crane', 'Sarus crane', 'Sandhill crane', 'Demoiselle crane', 'Whooping crane'],
  stork: ['White stork', 'Painted stork', 'Black stork', 'Wood stork'],
  heron: ['Grey heron', 'Great blue heron', 'Purple heron', 'Black-crowned night heron'],
  kingfisher: ['Common kingfisher', 'White-throated kingfisher', 'Belted kingfisher', 'Laughing kookaburra'],
  woodpecker: ['Great spotted woodpecker', 'European green woodpecker', 'Black woodpecker', 'Pileated woodpecker', 'Woodpecker'],
  hummingbird: ["Anna's hummingbird", 'Ruby-throated hummingbird', 'Hummingbird', 'Rufous hummingbird'],
  toucan: ['Toco toucan', 'Keel-billed toucan', 'Toucan', 'Channel-billed toucan'],
  macaw: ['Scarlet macaw', 'Blue-and-yellow macaw', 'Hyacinth macaw', 'Red-and-green macaw'],
  cockatoo: ['Sulphur-crested cockatoo', 'Galah', 'Cockatoo', 'Major Mitchell\'s cockatoo'],
  canary: ['Domestic canary', 'Atlantic canary'],
  robin: ['European robin', 'American robin', 'Indian robin', 'Oriental magpie-robin'],
  bluejay: ['Blue jay'],
  cardinal: ['Northern cardinal'],
  dove: ['Eurasian collared dove', 'Laughing dove', 'Mourning dove', 'European turtle dove', 'Spotted dove'],
  seagull: ['European herring gull', 'Herring gull', 'Gull', 'Black-headed gull', 'American herring gull', 'Laughing gull'],
  albatross: ['Laysan albatross', 'Wandering albatross', 'Black-browed albatross', 'Albatross'],
  ostrich: ['Common ostrich', 'Ostrich'],
  emu: ['Emu'],
  kiwi: ['North Island brown kiwi', 'Kiwi (bird)', 'Southern brown kiwi', 'Great spotted kiwi'],
  falcon: ['Peregrine falcon', 'Common kestrel', 'American kestrel', 'Falcon'],
  hawk: ['Red-tailed hawk', 'Eurasian sparrowhawk', 'Cooper\'s hawk', 'Red-shouldered hawk', 'Shikra'],
  vulture: ['Griffon vulture', 'Indian vulture', 'Turkey vulture', 'White-rumped vulture', 'Cinereous vulture'],
  magpie: ['Eurasian magpie', 'Australian magpie', 'Black-billed magpie'],
  raven: ['Common raven'],
  starling: ['Common starling'],
  myna: ['Common myna', 'Bank myna', 'Common hill myna'],
}

/** Commons search terms for --search (scientific names match xeno-canto mirrors). */
const SEARCH_TERMS = {
  panda: ['Ailuropoda melanoleuca', 'giant panda'],
  koala: ['Phascolarctos cinereus', 'koala bellow', 'koala grunt', 'koala sound', 'koala bellowing', 'Phascolarctos'],
  kangaroo: ['Macropus giganteus', 'Osphranter rufus', 'kangaroo sound', 'wallaby'],
  rabbit: ['Oryctolagus cuniculus', 'rabbit squeal'],
  hedgehog: ['Erinaceus europaeus', 'hedgehog'],
  hippo: ['Hippopotamus amphibius', 'hippopotamus', 'hippo', 'hippopotamus grunt', 'hippo honk', 'Hippopotamus vocalization'],
  rhino: ['rhinoceros', 'Ceratotherium simum', 'Diceros bicornis'],
  camel: ['Camelus dromedarius', 'camel', 'Camelus bactrianus'],
  goat: ['Capra hircus', 'goat bleat', 'goat'],
  mouse: ['Mus musculus', 'mouse squeak'],
  hamster: ['hamster', 'Mesocricetus auratus'],
  otter: ['Lutra lutra', 'otter', 'Enhydra lutris', 'Pteronura brasiliensis', 'otter call', 'Aonyx'],
  dolphin: ['Tursiops truncatus', 'dolphin whistle', 'dolphin'],
  cheetah: ['Acinonyx jubatus', 'cheetah'],
  leopard: ['Panthera pardus', 'leopard', 'leopard sawing', 'leopard call', 'leopard growl'],
  jaguar: ['Panthera onca', 'jaguar roar'],
  elephant: ['Elephas maximus', 'Loxodonta africana', 'elephant trumpet', 'elephant trumpeting', 'elephant call'],
  peacock: ['Pavo cristatus', 'peacock call', 'peafowl'],
  stork: ['Ciconia ciconia', 'stork clattering', 'Mycteria leucocephala'],
  macaw: ['Ara macao', 'Ara ararauna', 'macaw'],
  albatross: ['Phoebastria immutabilis', 'Diomedea', 'albatross', 'albatross call', 'Thalassarche', 'Phoebastria'],
  ostrich: ['Struthio camelus', 'ostrich', 'ostrich booming', 'Struthio'],
  emu: ['Dromaius novaehollandiae', 'emu'],
  bear: ['Ursus arctos', 'bear growl', 'Melursus ursinus'],
  buffalo: ['Bubalus bubalis', 'water buffalo', 'water buffalo call', 'buffalo grunt', 'carabao', 'Bubalus'],
  whale: ['Megaptera novaeangliae song', 'humpback whale song', 'Orcinus orca calls'],
  crocodile: ['Crocodylus', 'crocodile', 'Gavialis'],
  penguin: ['Spheniscus demersus', 'Spheniscus', 'penguin call'],
  mouse: ['Apodemus', 'mouse squeaking'],
  vulture: ['Gyps fulvus', 'vulture'],
  pelican: ['Pelecanus', 'pelican call'],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const GAP_MS = 700
let lastCall = 0

async function getJson(url, tries = 7) {
  for (let i = 0; i < tries; i++) {
    const wait = lastCall + GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    lastCall = Date.now()
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) })
      if (res.status === 429 || res.status >= 500) {
        const ra = Number(res.headers.get('retry-after'))
        const err = new Error(`HTTP ${res.status}`)
        err.retryMs = ra > 0 ? ra * 1000 : 0
        throw err
      }
      return await res.json()
    } catch (e) {
      if (i === tries - 1) throw e
      await sleep(Math.max(e.retryMs ?? 0, 3000 * 2 ** i))
    }
  }
}

function api(lang, params) {
  const q = new URLSearchParams({ format: 'json', formatversion: '2', ...params })
  return getJson(`https://${lang}.wikipedia.org/w/api.php?${q}`)
}

/** en title -> { lang: title } plus wikidata QID. */
async function langTitles(enTitle) {
  const j = await api('en', {
    action: 'query',
    titles: enTitle,
    redirects: '1',
    prop: 'langlinks|pageprops',
    lllimit: 'max',
    ppprop: 'wikibase_item',
  })
  const page = j?.query?.pages?.[0]
  if (!page || page.missing) return { titles: {}, qid: null }
  const titles = { en: page.title }
  for (const ll of page.langlinks ?? []) if (LANGS.includes(ll.lang)) titles[ll.lang] = ll.title
  return { titles, qid: page.pageprops?.wikibase_item ?? null }
}

/** Audio files embedded in several articles of one language: [[title, files[]], ...]. */
async function audioInArticles(lang, titles) {
  const byTitle = new Map()
  let cont = {}
  for (let guard = 0; guard < 10; guard++) {
    const j = await api(lang, { action: 'query', titles: titles.join('|'), redirects: '1', prop: 'images', imlimit: 'max', ...cont })
    for (const page of j?.query?.pages ?? []) {
      const files = (page.images ?? []).map((im) => im.title.replace(/^[^:]+:/, '')).filter((n) => AUDIO_RE.test(n))
      if (files.length) byTitle.set(page.title, [...(byTitle.get(page.title) ?? []), ...files])
    }
    if (!j?.continue) break
    cont = j.continue
  }
  return [...byTitle]
}

async function wikidataAudio(qid) {
  if (!qid) return []
  try {
    const j = await getJson(
      `https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&entity=${qid}&property=P51`,
    )
    return (j?.claims?.P51 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean)
  } catch {
    return []
  }
}

function strip(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fileInfo(names) {
  const out = {}
  for (let i = 0; i < names.length; i += 40) {
    const batch = names.slice(i, i + 40)
    const j = await api('en', {
      action: 'query',
      titles: batch.map((n) => `File:${n}`).join('|'),
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription|Credit|UsageTerms',
    })
    for (const p of j?.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (!ii) continue
      const m = ii.extmetadata ?? {}
      out[p.title.replace(/^File:/, '')] = {
        url: ii.url,
        page: ii.descriptionurl,
        size: ii.size,
        mime: ii.mime,
        license: strip(m.LicenseShortName?.value),
        author: strip(m.Artist?.value),
        description: strip(m.ImageDescription?.value).slice(0, 300),
        credit: strip(m.Credit?.value).slice(0, 200),
      }
    }
  }
  return out
}

export function licenseOk(lic) {
  const l = lic.toLowerCase()
  if (!l) return false
  if (/fair use|non-free|copyrighted/.test(l)) return false
  return /cc0|public domain|^pd|cc[- ]by|attribution|gfdl/.test(l)
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return true
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
      return true
    } catch {
      await sleep(1500 * 2 ** i)
    }
  }
  return false
}

/** Commons full-text search via the core REST API (works where commons.wikimedia.org is blocked). */
async function searchCommons(term) {
  const q = new URLSearchParams({ q: `${term} filetype:audio`, limit: '50' })
  const j = await getJson(`https://api.wikimedia.org/core/v1/commons/search/page?${q}`)
  return (j?.pages ?? []).map((p) => p.title.replace(/^File:/, ''))
}

async function main() {
  const argv = process.argv.slice(2)
  const SEARCH = argv.includes('--search')
  const only = argv.filter((a) => !a.startsWith('--'))
  const subjects = catalog.filter((c) => c.category !== 'fruit' && (!only.length || only.includes(c.id)))
  const prev = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {}
  const report = { ...prev }
  fs.mkdirSync(cacheDir, { recursive: true })

  for (const s of subjects) {
    if (!SEARCH && !only.length && report[s.id]) continue
    const found = new Map() // file -> sources[]
    const add = (f, src) => {
      const k = f.replace(/_/g, ' ')
      if (!found.has(k)) found.set(k, [])
      found.get(k).push(src)
    }
    const perLang = {}
    for (const term of SEARCH ? SEARCH_TERMS[s.id] ?? [s.nameEn] : []) {
      for (const f of await searchCommons(term)) if (AUDIO_RE.test(f)) add(f, `search:${term}`)
    }
    for (const art of SEARCH ? [] : ARTICLES[s.id] ?? []) {
      const { titles, qid } = await langTitles(art)
      for (const f of await wikidataAudio(qid)) add(f, `wikidata:${qid}`)
      for (const [lang, t] of Object.entries(titles)) (perLang[lang] ??= []).push(t)
    }
    for (const [lang, ts] of Object.entries(perLang)) {
      for (const [t, files] of await audioInArticles(lang, ts)) for (const f of files) add(f, `${lang}:${t}`)
    }
    const names = [...found.keys()]
    const info = names.length ? await fileInfo(names) : {}
    const prevCands = SEARCH ? report[s.id]?.candidates ?? [] : []
    const cands = [...prevCands]
    for (const n of names) {
      if (cands.some((c) => c.file === n)) continue
      const i = info[n]
      if (!i) continue
      const ok = licenseOk(i.license) && i.size <= MAX_BYTES && !SPEECH_FILE_RE.test(n) && !/spoken word|pronunciation/i.test(i.description)
      cands.push({ file: n, foundIn: found.get(n), ...i, licenseOk: ok })
    }
    // Prefer files referenced by more articles, then wikidata, then smaller size.
    cands.sort(
      (a, b) =>
        Number(b.licenseOk) - Number(a.licenseOk) ||
        b.foundIn.length - a.foundIn.length ||
        a.size - b.size,
    )
    const dir = path.join(cacheDir, s.id)
    fs.mkdirSync(dir, { recursive: true })
    let n = 0
    for (const c of cands) {
      if (c.local) continue
      if (!c.licenseOk || n >= MAX_PER_SUBJECT) continue
      const local = path.join(dir, c.file.replace(/[^\w.-]+/g, '_'))
      c.local = (await download(c.url, local)) ? path.relative(root, local) : null
      if (c.local) n++
    }
    report[s.id] = { category: s.category, nameEn: s.nameEn, candidates: cands }
    console.log(`${s.id.padEnd(12)} found=${cands.length} ok=${cands.filter((c) => c.licenseOk).length} dl=${n}`)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2))
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
