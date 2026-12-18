#!/usr/bin/env node
/**
 * Portrait (w/h ≤ 0.8) replacement candidates for catalog subjects that are mostly landscape.
 * Searches Commons "Quality images" and "Featured pictures" through api.wikimedia.org
 * (commons.wikimedia.org itself is blocked on some networks), reads sizes through the
 * en.wikipedia shared-repo API, and writes numbered contact sheets for visual review.
 *
 *   node scripts/find-portrait-images.mjs                 # subjects with ≤ 3 portrait photos
 *   node scripts/find-portrait-images.mjs lion hippo      # only these
 *
 * Output: docs/qa/portrait-candidates.json, scripts/.image-cache/portrait-sheets/<id>.jpg
 * Picks go in scripts/portrait-swaps.json and are applied by scripts/apply-portrait-swaps.mjs.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'))
const outPath = path.join(root, 'docs/qa/portrait-candidates.json')
const sheetDir = path.join(root, 'scripts/.image-cache/portrait-sheets')
const thumbCache = path.join(__dirname, '.image-cache/portrait-thumbs')
const UA = 'TrailTotsCatalogBot/1.1 (https://recursivetrail.com/travel-app/; education)'
const MAX_CANDIDATES = 9
const MIN_SHORT = 1000
const CATEGORIES = ['Quality_images', 'Featured_pictures_on_Wikimedia_Commons', null]
const SKIP_RE = /\b(map|skull|skeleton|specimen|museum|mhnt|taxiderm|mounted|stuffed|statue|sculpture|painting|drawing|egg|eggs|dead|carcass|meat|dish|market|stamp|coin|toy|plush|logo|diagram|x-?ray)\b/i

export const QUERIES = {
  lion: ['Panthera leo'], tiger: ['Panthera tigris'], elephant: ['Elephas maximus', 'Loxodonta africana'],
  zebra: ['Equus quagga'], monkey: ['Macaca'], panda: ['Ailuropoda melanoleuca'], kangaroo: ['Macropus', 'Osphranter rufus'],
  bear: ['Ursus arctos'], wolf: ['Canis lupus lupus', 'gray wolf'], fox: ['Vulpes vulpes'], deer: ['Axis axis', 'Cervus elaphus'],
  rabbit: ['Oryctolagus cuniculus'], squirrel: ['Sciurus vulgaris', 'Funambulus'], hedgehog: ['Erinaceus europaeus'],
  hippo: ['Hippopotamus amphibius'], rhino: ['Rhinoceros unicornis', 'Ceratotherium simum', 'Diceros bicornis'],
  camel: ['Camelus dromedarius', 'Camelus bactrianus'], horse: ['Equus ferus caballus', 'horse'], donkey: ['Equus asinus', 'donkey'],
  cow: ['Bos taurus', 'cow'], buffalo: ['Bubalus bubalis', 'water buffalo'], goat: ['Capra hircus', 'goat'], sheep: ['Ovis aries', 'sheep'],
  pig: ['Sus scrofa domesticus', 'piglet', 'domestic pig'], dog: ['Canis familiaris', 'dog'], cat: ['Felis catus', 'cat'],
  mouse: ['Mus musculus', 'Apodemus sylvaticus'], hamster: ['Mesocricetus auratus', 'hamster'],
  otter: ['Lutra lutra', 'Enhydra lutris', 'Lutrogale perspicillata'], seal: ['Phoca vitulina', 'Halichoerus grypus'],
  dolphin: ['Tursiops truncatus'], whale: ['Megaptera novaeangliae', 'Orcinus orca'], shark: ['Carcharodon carcharias', 'Rhincodon typus', 'shark'],
  turtle: ['Chelonia mydas', 'sea turtle'], frog: ['frog', 'Rana temporaria', 'Agalychnis callidryas'], crocodile: ['Crocodylus'],
  snake: ['Naja', 'Python regius', 'snake'], lizard: ['Iguana iguana', 'Calotes versicolor', 'lizard'], chameleon: ['Chamaeleo', 'Furcifer pardalis'],
  penguin: ['Aptenodytes', 'Spheniscus'], cheetah: ['Acinonyx jubatus'], leopard: ['Panthera pardus'], jaguar: ['Panthera onca'],
  eagle: ['Haliaeetus leucocephalus', 'Aquila chrysaetos'], owl: ['Bubo bubo', 'Tyto alba', 'Strix aluco'],
  parrot: ['Psittacula krameri', 'Psittacus erithacus'], peacock: ['Pavo cristatus'], sparrow: ['Passer domesticus'],
  crow: ['Corvus splendens', 'Corvus corone'], pigeon: ['Columba livia'], duck: ['Anas platyrhynchos'], swan: ['Cygnus olor'],
  goose: ['Anser anser', 'Branta canadensis'], hen: ['Gallus gallus domesticus', 'hen'], rooster: ['rooster', 'Gallus gallus domesticus'],
  flamingo: ['Phoenicopterus'], pelican: ['Pelecanus'], crane: ['Grus grus', 'Antigone antigone'], stork: ['Ciconia ciconia'],
  heron: ['Ardea cinerea'], kingfisher: ['Alcedo atthis'], woodpecker: ['Dendrocopos major'], hummingbird: ['Calypte anna', 'hummingbird'],
  toucan: ['Ramphastos'], macaw: ['Ara macao', 'Ara ararauna'], cockatoo: ['Cacatua galerita'], canary: ['Serinus canaria'],
  robin: ['Erithacus rubecula'], bluejay: ['Cyanocitta cristata'], cardinal: ['Cardinalis cardinalis'],
  dove: ['Streptopelia decaocto', 'Spilopelia chinensis'], seagull: ['Larus argentatus', 'Chroicocephalus ridibundus'],
  albatross: ['Diomedea', 'Phoebastria', 'Thalassarche'], ostrich: ['Struthio camelus'], emu: ['Dromaius novaehollandiae'],
  kiwi: ['Apteryx'], falcon: ['Falco peregrinus', 'Falco tinnunculus'], hawk: ['Buteo jamaicensis', 'Accipiter'], vulture: ['Gyps fulvus'],
  magpie: ['Pica pica'], raven: ['Corvus corax'], starling: ['Sturnus vulgaris'], myna: ['Acridotheres tristis'],
  apple: ['apples', 'Malus domestica fruit'], banana: ['bananas', 'banana fruit'], mango: ['mango fruit', 'mangoes'],
  orange: ['oranges fruit', 'Citrus sinensis fruit'], grape: ['grapes'], watermelon: ['watermelon'], strawberry: ['strawberries'],
  pineapple: ['pineapple'], papaya: ['papaya fruit'], guava: ['guava fruit', 'Psidium guajava fruit'], pomegranate: ['pomegranate'],
  cherry: ['cherries'], peach: ['peaches', 'peach fruit'], pear: ['pears', 'pear fruit'], 'kiwi-fruit': ['kiwifruit'],
  lemon: ['lemons'], coconut: ['coconut'], avocado: ['avocado'], blueberry: ['blueberries'], raspberry: ['raspberries'],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let last = 0
async function get(url, binary = false) {
  for (let i = 0; i < 6; i++) {
    const wait = last + 1100 - Date.now()
    if (wait > 0) await sleep(wait)
    last = Date.now()
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA }, signal: AbortSignal.timeout(30_000) })
      if (res.ok) return binary ? Buffer.from(await res.arrayBuffer()) : res.json()
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status} ${url}`)
      await sleep((Number(res.headers.get('retry-after')) || 5 * (i + 1)) * 1000)
    } catch (e) {
      if (String(e.message).startsWith('HTTP 4')) throw e
      await sleep(3000 * (i + 1))
    }
  }
  throw new Error(`gave up ${url}`)
}

const fileOf = (src) => decodeURIComponent(src.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/)?.[1] ?? src).replace(/_/g, ' ')
const portrait = (w, h) => w / h <= 0.8

export function thumbUrl(url, width) {
  const m = url.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(.+)\/([^/]+)$/)
  return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}` : url
}

export async function imageInfo(titles) {
  const out = new Map()
  for (let i = 0; i < titles.length; i += 40) {
    const q = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|mime|sha1',
      titles: titles.slice(i, i + 40).join('|'),
    })
    const j = await get(`https://en.wikipedia.org/w/api.php?${q}`)
    for (const p of j.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (ii) out.set(p.title, { title: p.title, w: ii.width, h: ii.height, mime: ii.mime, sha1: ii.sha1, url: ii.url.split('?')[0] })
    }
  }
  return out
}

function sheet(id, cands) {
  const py = `
import sys, json
from PIL import Image, ImageDraw, ImageFont
items = json.loads(sys.argv[1]); out = sys.argv[2]
W, H = 260, 400
cols = min(len(items), 5); rows = (len(items) + cols - 1) // cols
img = Image.new('RGB', (cols * W, rows * (H + 24)), 'white')
d = ImageDraw.Draw(img)
try: font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 15)
except Exception: font = None
for n, it in enumerate(items):
    x, y = (n % cols) * W, (n // cols) * (H + 24)
    try:
        t = Image.open(it['path']).convert('RGB'); t.thumbnail((W - 6, H - 6))
        img.paste(t, (x + (W - t.width) // 2, y + (H - t.height) // 2))
    except Exception as e:
        d.text((x + 10, y + 10), 'ERR', fill='red', font=font)
    d.text((x + 6, y + H + 3), it['label'][:34], fill='black', font=font)
img.save(out, quality=82)
`
  const items = cands.filter((c) => c.thumb).map((c, n) => ({ path: c.thumb, label: `${n}: ${c.title.replace(/^File:/, '')}` }))
  if (!items.length) return
  fs.mkdirSync(sheetDir, { recursive: true })
  execFileSync('python3', ['-c', py, JSON.stringify(items), path.join(sheetDir, `${id}.jpg`)])
}

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const report = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {}
  const used = new Set(catalog.flatMap((s) => s.images.map((i) => `File:${fileOf(i.src)}`)))
  fs.mkdirSync(thumbCache, { recursive: true })
  for (const s of catalog) {
    const have = s.images.filter((i) => portrait(i.w, i.h)).length
    if (only.length ? !only.includes(s.id) : have > 3 || report[s.id]) continue
    const titles = new Map()
    for (const term of QUERIES[s.id] ?? [s.nameEn]) {
      for (const cat of CATEGORIES) {
        const q = new URLSearchParams({ q: `${term}${cat ? ` incategory:${cat}` : ''} filetype:bitmap`, limit: '60' })
        const j = await get(`https://api.wikimedia.org/core/v1/commons/search/page?${q}`).catch(() => ({ pages: [] }))
        for (const p of j.pages ?? []) if (!titles.has(p.title)) titles.set(p.title, { cat, term })
      }
    }
    const info = await imageInfo([...titles.keys()].filter((t) => !used.has(t) && !SKIP_RE.test(t)))
    const cands = [...info.values()]
      .filter((f) => f.mime === 'image/jpeg' && portrait(f.w, f.h) && f.w / f.h >= 0.5 && Math.min(f.w, f.h) >= MIN_SHORT)
      .map((f) => ({ ...f, ...titles.get(f.title) }))
      .sort((a, b) => CATEGORIES.indexOf(a.cat) - CATEGORIES.indexOf(b.cat))
      .slice(0, MAX_CANDIDATES)
    for (const c of cands) {
      const local = path.join(thumbCache, `${c.sha1}.jpg`)
      if (!fs.existsSync(local)) {
        try {
          fs.writeFileSync(local, await get(thumbUrl(c.url, 330), true))
        } catch {
          continue
        }
      }
      c.thumb = local
    }
    sheet(s.id, cands)
    report[s.id] = { have, candidates: cands.map(({ thumb: _thumb, ...c }) => c) }
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
    console.log(`${s.id.padEnd(12)} portrait ${have}/${s.images.length}  found ${titles.size}  candidates ${cands.length}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
