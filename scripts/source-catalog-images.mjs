#!/usr/bin/env node
/**
 * Rebuild catalog images[] (target 5, min 3) from Wikimedia Commons files used in
 * each subject's Wikipedia articles across several languages.
 *
 * Uses the Wikipedia API (shared Commons repo) because commons.wikimedia.org is
 * unreachable on some networks; image URLs point at upload.wikimedia.org thumbs.
 *
 * Ranking: pinned files first, then files used by more language editions,
 * then portrait orientation. Overrides live in scripts/catalog-image-overrides.json.
 *
 *   node scripts/source-catalog-images.mjs            # rewrite src/data/catalog.json
 *   node scripts/source-catalog-images.mjs --dry      # print picks only
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const catalogPath = path.join(root, 'src/data/catalog.json')
const overridesPath = path.join(__dirname, 'catalog-image-overrides.json')
const reportPath = path.join(root, 'docs/qa/image-sourcing.json')
const DRY = process.argv.includes('--dry')

const UA = 'TrailTotsCatalogBot/1.1 (https://recursivetrail.com/travel-app/; education)'
const LANGS = ['de', 'fr', 'es', 'it', 'nl', 'pt', 'ru', 'ja', 'pl', 'sv']
const TARGET = 5
const MIN = 3
const THUMB_W = 1280
const MIN_SHORT = 700
const MIN_ASPECT = 0.45
const MAX_ASPECT = 1.8

const EXCLUDE_RE =
  /\b(map|range|distribution|verbreitung|diagram|logo|icon|drawing|illustration|stamp|coin|statue|sculpture|painting|skeleton|skull|museum|specimen|taxiderm\w*|mounted|chart|plate|engraving|sign|toy|plush|cake|meal|dish|juice|egg|eggs|feather|track|footprint|dead|carcass|roadkill|bone|bones|art|mural|poster|book|cartoon|emblem|flag|tattoo|ceramic|figurine|doll|costume|mascot|recipe|seed|seeds|leaf|leaves|flower|flowers|blossom|blüte|fleur|flor|anatomy|xray|x-ray|microscop\w*|cladogram|phylogen\w*|comparison|size|scale|lineart|silhouette|svg|clipart|fossil|cell|dna|graph|label\w*|caption|collage|montage|composite|grid|mosaic|tracks|scat|dung|hunting|hunter|\w*meat|oil|\w*blossoms?|blanco\d*|diversity|collage|lamp|caller|mhnt|egg\w*|gelege|keulemans|gould|naumann|vogelen|nederlandsche|haeckel|kohler|blanco|seedling\w*|sprout\w*|monet|postiglione|blossom\w*|bluete|blute|heart|kidney|radiograph\w*|insemination|assemblage|soup|cuisine|military|rabid|futter|relieve|hunt\w*|schadel|eyes?|auge|ohr|fight\w*|holes?|coop|industrial|moral|education|warrior|codex|cloak|border|chocolate|offrandes|botanical|herbarium|planche|tafel|lamina|chromolitho\w*|stuffed|naturalisee|exhibit\w*|zoolog\w*|transactions|tzsl|skelett\w*|foetus|fetus|embryo|newborn|myxomat\w*|disease\w*|infected|parasit\w*|vessel|pottery|jug|rhyton|vase|liljefors|amulet|jewel\w*|relief|carving|mosaic|tapestry|fur|furs|skin|skins|pelt|pelts|hide|dissect\w*|lungs?|organ|organs|dropping\w*|faeces|feces|molar|tooth|teeth|tusk|infotafel|tribute|sells?|seller|vendor|mange|mangy|hindquarter|kill|killed|prey|attack\w*|mating|copulat\w*|caged?|captured|trap|trapped|netted|sticker|wallpaper|vintage|historic\w*|photograph(ed)? by|portrait of|stripes|pattern|texture|closeup of (fur|skin)|wool|milk\w*|herd(ing|er)|farmer|people|man|woman|boy|girl|child|children|tourist\w*|rider|riding|show|exhibition|race|racing|trophy|slaughter|butcher\w*|meat|market|shop|store|sale|stall|price|packag\w*|tin|can|bottle|jar|brand|advert\w*|1[5-8]\d\d|engr|lithograph|watercolou?r|aquarell|gemälde|zeichnung|dessin|tableau|grabado|gravure|holzschnitt)\b/i

/** Fruit pages should show the fruit itself, not the whole tree or its flowers. */
const FRUIT_EXCLUDE_RE = /\b(\w*tree\d*|\w*baum\w*|arbre|arbol|orchard\w*|plantation|field|leaves|foliage|flower\w*|fl[eo]r\w*)\b/i

const STOP = new Set(
  'common great greater lesser little european american african asian indian eastern western northern southern domestic house wild water fruit bird birds animal family genus species tree plant the and of de la le les du des el los las und der die das di del dei da do dos real red grey gray blue black white brown golden'.split(
    ' ',
  ),
)

/** Article(s) on en.wikipedia + extra title keywords per subject. */
const SUBJECTS = {
  lion: [['Lion', 'Asiatic lion'], ['lion', 'panthera leo', 'löwe', 'loewe', 'leão', 'leone', 'león']],
  tiger: [['Tiger', 'Bengal tiger'], ['tiger', 'tigris', 'tigre']],
  elephant: [['Elephant', 'African bush elephant', 'Asian elephant'], ['elephant', 'elefant', 'éléphant', 'elefante', 'loxodonta', 'elephas']],
  giraffe: [['Giraffe'], ['giraffe', 'giraffa', 'jirafa', 'girafe']],
  zebra: [['Zebra', 'Plains zebra'], ['zebra', 'zèbre', 'cebra', 'equus quagga']],
  monkey: [['Rhesus macaque', 'Bonnet macaque', 'Monkey'], ['monkey', 'macaque', 'macaca', 'langur', 'affe']],
  panda: [['Giant panda'], ['panda', 'ailuropoda']],
  koala: [['Koala'], ['koala', 'phascolarctos']],
  kangaroo: [['Kangaroo', 'Red kangaroo', 'Eastern grey kangaroo'], ['kangaroo', 'känguru', 'kangourou', 'canguro', 'macropus', 'osphranter']],
  bear: [['Brown bear', 'Asian black bear', 'Sloth bear'], ['bear', 'ursus', 'bär', 'ours', 'oso', 'melursus']],
  wolf: [['Wolf'], ['wolf', 'canis lupus', 'loup', 'lobo', 'lupo']],
  fox: [['Red fox'], ['fox', 'vulpes', 'fuchs', 'renard', 'zorro', 'volpe']],
  deer: [['Deer', 'Chital', 'Red deer'], ['deer', 'chital', 'axis axis', 'cervus', 'hirsch', 'cerf', 'ciervo']],
  rabbit: [['Rabbit', 'European rabbit'], ['rabbit', 'oryctolagus', 'kaninchen', 'lapin', 'conejo', 'bunny']],
  squirrel: [['Squirrel', 'Red squirrel', 'Indian palm squirrel'], ['squirrel', 'sciurus', 'funambulus', 'eichhörnchen', 'écureuil', 'ardilla']],
  hedgehog: [['Hedgehog', 'European hedgehog'], ['hedgehog', 'erinaceus', 'igel', 'hérisson', 'erizo', 'riccio']],
  hippo: [['Hippopotamus'], ['hippo', 'hippopotamus', 'flusspferd', 'nilpferd']],
  rhino: [['Rhinoceros', 'Indian rhinoceros', 'White rhinoceros'], ['rhino', 'rhinoceros', 'nashorn', 'rhinocéros', 'rinoceronte', 'ceratotherium']],
  camel: [['Camel', 'Dromedary', 'Bactrian camel'], ['camel', 'camelus', 'dromedary', 'kamel', 'chameau', 'dromadaire', 'camello']],
  horse: [['Horse'], ['horse', 'equus ferus caballus', 'pferd', 'cheval', 'caballo', 'cavallo', 'stallion', 'mare', 'foal', 'pony']],
  donkey: [['Donkey'], ['donkey', 'equus asinus', 'esel', 'âne', 'burro', 'asino']],
  cow: [['Cattle', 'Zebu'], ['cow', 'cattle', 'calf', 'zebu', 'rind', 'kuh', 'vache', 'vaca', 'bos taurus', 'bos indicus']],
  buffalo: [['Water buffalo'], ['buffalo', 'bubalus', 'büffel', 'buffle', 'búfalo']],
  goat: [['Goat'], ['goat', 'capra', 'ziege', 'chèvre', 'cabra', 'kid']],
  sheep: [['Sheep'], ['sheep', 'ovis', 'schaf', 'mouton', 'oveja', 'lamb', 'ewe', 'ram']],
  pig: [['Pig', 'Domestic pig'], ['pig', 'sus scrofa', 'schwein', 'cochon', 'cerdo', 'piglet', 'sow', 'hog']],
  dog: [['Dog'], ['dog', 'canis familiaris', 'hund', 'chien', 'perro', 'puppy', 'retriever', 'beagle', 'shepherd', 'terrier']],
  cat: [['Cat'], ['cat', 'felis catus', 'katze', 'chat', 'gato', 'kitten', 'tabby']],
  mouse: [['House mouse', 'Mouse'], ['mouse', 'mus musculus', 'maus', 'souris', 'ratón', 'apodemus']],
  hamster: [['Hamster', 'Golden hamster'], ['hamster', 'mesocricetus', 'phodopus', 'cricetus']],
  otter: [['Otter', 'Eurasian otter', 'Sea otter', 'Smooth-coated otter'], ['otter', 'lutra', 'enhydra', 'lutrogale', 'loutre', 'nutria']],
  seal: [['Harbor seal', 'Grey seal', 'Earless seal'], ['seal', 'phoca', 'halichoerus', 'seehund', 'robbe', 'phoque', 'foca']],
  dolphin: [['Common bottlenose dolphin', 'Dolphin'], ['dolphin', 'tursiops', 'delphin', 'dauphin', 'delfín', 'delfino']],
  whale: [['Humpback whale', 'Whale'], ['whale', 'megaptera', 'wal', 'baleine', 'ballena', 'balena', 'orca']],
  shark: [['Shark', 'Great white shark', 'Whale shark'], ['shark', 'hai', 'requin', 'tiburón', 'squalo', 'carcharodon', 'rhincodon']],
  turtle: [['Sea turtle', 'Green sea turtle', 'Turtle'], ['turtle', 'chelonia', 'schildkröte', 'tortue', 'tortuga', 'tartaruga']],
  frog: [['Frog', 'Common frog'], ['frog', 'rana', 'frosch', 'grenouille', 'agalychnis', 'hyla']],
  crocodile: [['Crocodile', 'Mugger crocodile', 'Saltwater crocodile', 'Nile crocodile'], ['crocodile', 'crocodylus', 'krokodil', 'cocodrilo', 'coccodrillo']],
  snake: [['Snake', 'Indian cobra', 'Ball python'], ['snake', 'cobra', 'python', 'naja', 'schlange', 'serpent', 'serpiente']],
  lizard: [['Lizard', 'Green iguana', 'Indian garden lizard'], ['lizard', 'iguana', 'calotes', 'eidechse', 'lézard', 'lagarto', 'lacerta']],
  chameleon: [['Chameleon', 'Panther chameleon', 'Veiled chameleon'], ['chameleon', 'chamäleon', 'caméléon', 'camaleón', 'furcifer', 'chamaeleo']],
  penguin: [['Penguin', 'Emperor penguin', 'King penguin'], ['penguin', 'pinguin', 'manchot', 'pingüino', 'aptenodytes', 'pygoscelis', 'spheniscus']],
  cheetah: [['Cheetah'], ['cheetah', 'acinonyx', 'gepard', 'guépard', 'guepardo']],
  leopard: [['Leopard', 'Indian leopard'], ['leopard', 'panthera pardus', 'léopard', 'leopardo']],
  jaguar: [['Jaguar'], ['jaguar', 'panthera onca', 'yaguar']],
  eagle: [['Golden eagle', 'Bald eagle', 'Eagle'], ['eagle', 'aquila', 'haliaeetus', 'adler', 'aigle', 'águila']],
  owl: [['Owl', 'Barn owl', 'Snowy owl', 'Eurasian eagle-owl'], ['owl', 'eule', 'kauz', 'uhu', 'chouette', 'hibou', 'búho', 'lechuza', 'tyto', 'bubo', 'strix']],
  parrot: [['Parrot', 'Rose-ringed parakeet', 'Grey parrot'], ['parrot', 'parakeet', 'psittacula', 'psittacus', 'papagei', 'perroquet', 'loro']],
  peacock: [['Indian peafowl'], ['peacock', 'peafowl', 'peahen', 'pavo cristatus', 'pfau', 'paon', 'pavo real']],
  sparrow: [['House sparrow', 'Eurasian tree sparrow'], ['sparrow', 'passer', 'sperling', 'spatz', 'moineau', 'gorrión']],
  crow: [['House crow', 'Carrion crow', 'Large-billed crow'], ['crow', 'corvus splendens', 'corvus corone', 'corvus macrorhynchos', 'krähe', 'corneille', 'cuervo']],
  pigeon: [['Rock dove'], ['pigeon', 'columba livia', 'rock dove', 'taube', 'paloma']],
  duck: [['Mallard', 'Duck'], ['duck', 'mallard', 'anas', 'ente', 'canard', 'pato', 'duckling']],
  swan: [['Mute swan', 'Black swan', 'Swan'], ['swan', 'cygnus', 'schwan', 'cygne', 'cisne', 'cigno']],
  goose: [['Greylag goose', 'Canada goose', 'Goose'], ['goose', 'anser', 'branta', 'gans', 'oie', 'ganso', 'gosling']],
  hen: [['Chicken', 'Hen'], ['hen', 'chicken', 'chick', 'gallina', 'huhn', 'henne', 'poule']],
  rooster: [['Rooster', 'Red junglefowl'], ['rooster', 'cock', 'cockerel', 'hahn', 'coq', 'gallo', 'junglefowl', 'gallus gallus']],
  flamingo: [['Flamingo', 'Greater flamingo'], ['flamingo', 'phoenicopterus', 'flamant']],
  pelican: [['Pelican', 'Great white pelican', 'Brown pelican'], ['pelican', 'pelecanus', 'pelikan', 'pélican', 'pelícano']],
  crane: [['Crane (bird)', 'Sarus crane', 'Common crane'], ['crane', 'grus', 'antigone', 'kranich', 'grue', 'grulla']],
  stork: [['White stork', 'Painted stork', 'Stork'], ['stork', 'ciconia', 'mycteria', 'storch', 'cigogne', 'cigüeña']],
  heron: [['Grey heron', 'Great blue heron', 'Heron'], ['heron', 'ardea', 'reiher', 'héron', 'garza', 'airone']],
  kingfisher: [['Common kingfisher', 'White-throated kingfisher', 'Kingfisher'], ['kingfisher', 'alcedo', 'halcyon', 'eisvogel', 'martin-pêcheur', 'martín pescador']],
  woodpecker: [['Woodpecker', 'Great spotted woodpecker'], ['woodpecker', 'specht', 'pic', 'pájaro carpintero', 'dendrocopos', 'picus', 'dryocopus']],
  hummingbird: [['Hummingbird', "Anna's hummingbird"], ['hummingbird', 'kolibri', 'colibri', 'colibrí', 'calypte', 'archilochus', 'trochilidae']],
  toucan: [['Toucan', 'Toco toucan'], ['toucan', 'tukan', 'tucán', 'ramphastos']],
  macaw: [['Macaw', 'Scarlet macaw', 'Blue-and-yellow macaw'], ['macaw', 'ara', 'arara', 'guacamayo']],
  cockatoo: [['Cockatoo', 'Sulphur-crested cockatoo'], ['cockatoo', 'cacatua', 'kakadu', 'cacatoès', 'cacatúa']],
  canary: [['Domestic canary', 'Atlantic canary'], ['canary', 'serinus canaria', 'kanarienvogel', 'canari', 'canario']],
  robin: [['European robin'], ['robin', 'erithacus', 'rotkehlchen', 'rougegorge', 'petirrojo', 'pettirosso']],
  bluejay: [['Blue jay'], ['blue jay', 'blue_jay', 'bluejay', 'cyanocitta', 'blauhäher']],
  cardinal: [['Northern cardinal'], ['cardinal', 'cardinalis', 'kardinal']],
  dove: [['Eurasian collared dove', 'Spotted dove', 'Mourning dove'], ['dove', 'streptopelia', 'zenaida', 'spilopelia', 'turteltaube', 'türkentaube', 'tourterelle', 'tórtola']],
  seagull: [['Gull', 'Herring gull', 'Black-headed gull'], ['gull', 'seagull', 'larus', 'chroicocephalus', 'möwe', 'goéland', 'mouette', 'gaviota', 'gabbiano']],
  albatross: [['Albatross', 'Wandering albatross', 'Laysan albatross'], ['albatross', 'diomedea', 'phoebastria', 'thalassarche', 'albatros']],
  ostrich: [['Common ostrich', 'Ostrich'], ['ostrich', 'struthio', 'strauß', 'strauss', 'autruche', 'avestruz', 'struzzo']],
  emu: [['Emu'], ['emu', 'dromaius', 'émeu']],
  kiwi: [['Kiwi (bird)', 'Southern brown kiwi', 'North Island brown kiwi', 'Great spotted kiwi', 'Little spotted kiwi', 'Okarito kiwi'], ['kiwi', 'apteryx']],
  falcon: [['Peregrine falcon', 'Falcon', 'Common kestrel'], ['falcon', 'falco', 'peregrine', 'kestrel', 'falke', 'faucon', 'halcón']],
  hawk: [['Red-tailed hawk', 'Hawk', 'Shikra'], ['hawk', 'buteo', 'accipiter', 'shikra', 'habicht', 'bussard', 'buse', 'gavilán']],
  vulture: [['Vulture', 'Griffon vulture', 'Indian vulture'], ['vulture', 'gyps', 'geier', 'vautour', 'buitre', 'avvoltoio']],
  magpie: [['Eurasian magpie', 'Magpie'], ['magpie', 'pica pica', 'elster', 'pie bavarde', 'urraca', 'gazza']],
  raven: [['Common raven'], ['raven', 'corvus corax', 'kolkrabe', 'grand corbeau', 'cuervo grande']],
  starling: [['Common starling'], ['starling', 'sturnus', 'star', 'étourneau', 'estornino']],
  myna: [['Common myna', 'Myna'], ['myna', 'mynah', 'acridotheres', 'hirtenmaina', 'maina']],
  apple: [['Apple'], ['apple', 'apples', 'malus', 'apfel', 'äpfel', 'pomme', 'manzana', 'mela']],
  banana: [['Banana'], ['banana', 'bananas', 'musa', 'banane', 'plátano']],
  mango: [['Mango'], ['mango', 'mangoes', 'mangos', 'mangifera', 'mangue']],
  orange: [['Orange (fruit)', 'Navel orange', 'Blood orange', 'Valencia orange'], ['orange', 'oranges', 'citrus sinensis', 'orangen', 'naranja', 'arancia', 'apfelsine']],
  grape: [['Grape'], ['grape', 'grapes', 'vitis', 'traube', 'trauben', 'raisin', 'uva', 'uvas']],
  watermelon: [['Watermelon'], ['watermelon', 'citrullus', 'wassermelone', 'pastèque', 'sandía', 'anguria']],
  strawberry: [['Strawberry'], ['strawberry', 'strawberries', 'fragaria', 'erdbeere', 'erdbeeren', 'fraise', 'fresa', 'fragola']],
  pineapple: [['Pineapple'], ['pineapple', 'ananas', 'piña']],
  papaya: [['Papaya'], ['papaya', 'carica', 'papaye']],
  guava: [['Guava', 'Psidium guajava'], ['guava', 'psidium', 'goyave', 'guayaba', 'guave']],
  pomegranate: [['Pomegranate'], ['pomegranate', 'punica', 'granatapfel', 'grenade', 'granada', 'melograno']],
  cherry: [['Cherry'], ['cherry', 'cherries', 'prunus avium', 'kirsche', 'kirschen', 'cerise', 'cereza', 'ciliegia']],
  peach: [['Peach'], ['peach', 'peaches', 'prunus persica', 'pfirsich', 'pêche', 'melocotón', 'pesca']],
  pear: [['Pear'], ['pear', 'pears', 'pyrus', 'birne', 'birnen', 'poire', 'pera']],
  'kiwi-fruit': [['Kiwifruit'], ['kiwifruit', 'kiwi fruit', 'kiwi', 'actinidia', 'kiwis']],
  lemon: [['Lemon'], ['lemon', 'lemons', 'citrus limon', 'zitrone', 'zitronen', 'citron', 'limón', 'limone']],
  coconut: [['Coconut'], ['coconut', 'coconuts', 'cocos nucifera', 'kokosnuss', 'noix de coco', 'coco']],
  avocado: [['Avocado', 'Hass avocado'], ['avocado', 'avocados', 'persea', 'avocat', 'aguacate']],
  blueberry: [['Blueberry'], ['blueberry', 'blueberries', 'vaccinium', 'heidelbeere', 'blaubeere', 'myrtille', 'arándano']],
  raspberry: [['Raspberry'], ['raspberry', 'raspberries', 'rubus idaeus', 'himbeere', 'himbeeren', 'framboise', 'frambuesa', 'lampone']],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const cacheDir = path.join(os.tmpdir(), 'trailtots-wiki-cache')
fs.mkdirSync(cacheDir, { recursive: true })
let lastCall = 0

async function api(lang, params) {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`)
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', maxlag: '5', ...params })) url.searchParams.set(k, v)
  const cacheFile = path.join(cacheDir, crypto.createHash('sha1').update(url.href).digest('hex') + '.json')
  if (fs.existsSync(cacheFile)) return JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = lastCall + 250 - Date.now()
    lastCall = Date.now() + Math.max(0, wait)
    if (wait > 0) await sleep(wait)
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } })
      if (res.status === 429 || res.status >= 500) {
        const retry = Number(res.headers.get('retry-after')) || 5 * (attempt + 1)
        await sleep(retry * 1000)
        continue
      }
      const json = await res.json()
      fs.writeFileSync(cacheFile, JSON.stringify(json))
      return json
    } catch (err) {
      if (attempt === 7) throw err
      await sleep(2000 * (attempt + 1))
    }
  }
  throw new Error(`Gave up on ${url.href}`)
}

async function pool(items, n, fn) {
  const out = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const idx = i++
        out[idx] = await fn(items[idx], idx)
      }
    }),
  )
  return out
}

const fold = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_\-.,()]+/g, ' ')

/** Title with digits, crop/edit words and extension removed: catches near-duplicates. */
const nearKey = (title) =>
  fold(title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''))
    .replace(/\b(cropped|crop|edit|edited|retouched|denoised|adjusted|version|v\d+)\b/g, '')
    .replace(/\d+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export function thumbUrl(originalUrl, width) {
  if (!width) return originalUrl
  const m = originalUrl.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(.+)\/([^/]+)$/)
  if (!m) return originalUrl
  return `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}`
}

/** Title from an existing catalog URL (Special:FilePath or upload.wikimedia.org). */
function titleFromUrl(u) {
  const fp = u.match(/Special:FilePath\/([^?]+)/)
  if (fp) return 'File:' + decodeURIComponent(fp[1]).replace(/_/g, ' ')
  const up = u.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/)
  if (up) return 'File:' + decodeURIComponent(up[1]).replace(/_/g, ' ')
  return null
}

async function imageInfo(titles) {
  const out = new Map()
  for (let i = 0; i < titles.length; i += 40) {
    const chunk = titles.slice(i, i + 40)
    const j = await api('en', { action: 'query', titles: chunk.join('|'), prop: 'imageinfo', iiprop: 'url|size|mime|sha1' })
    for (const p of j.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (ii) out.set(p.title, { title: fileTitle(ii.url), width: ii.width, height: ii.height, mime: ii.mime, sha1: ii.sha1, url: ii.url.split('?')[0] })
    }
  }
  return out
}

async function articleImages(lang, title) {
  const files = []
  let cont = {}
  for (let page = 0; page < 4; page++) {
    const j = await api(lang, {
      action: 'query',
      titles: title,
      redirects: '1',
      generator: 'images',
      gimlimit: 'max',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|sha1',
      ...cont,
    })
    for (const p of j.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (ii) files.push({ title: fileTitle(ii.url), width: ii.width, height: ii.height, mime: ii.mime, sha1: ii.sha1, url: ii.url.split('?')[0] })
    }
    if (!j.continue) break
    cont = j.continue
  }
  return files
}

/** Canonical `File:` title from the upload URL (wikis localize the namespace). */
function fileTitle(url) {
  return 'File:' + decodeURIComponent(url.split('?')[0].split('/').pop()).replace(/_/g, ' ')
}

async function leadImage(lang, title) {
  const j = await api(lang, { action: 'query', titles: title, redirects: '1', prop: 'pageimages', piprop: 'name' })
  const name = j.query?.pages?.[0]?.pageimage
  return name ? 'File:' + name.replace(/_/g, ' ') : null
}

async function langTitles(enTitle) {
  const j = await api('en', { action: 'query', titles: enTitle, redirects: '1', prop: 'langlinks', lllimit: 'max' })
  const page = j.query?.pages?.[0]
  const links = (page?.langlinks ?? []).filter((l) => LANGS.includes(l.lang))
  return [{ lang: 'en', title: page?.title ?? enTitle }, ...links.map((l) => ({ lang: l.lang, title: l.title }))]
}

function keywordsFor(id, item, extra, articleTitles) {
  const words = new Set(extra.map(fold))
  for (const t of [item.nameEn, ...articleTitles]) {
    for (const w of fold(t).split(/\s+/)) if (w.length >= 4 && !STOP.has(w)) words.add(w)
  }
  return [...words]
}

function relevant(title, keywords) {
  const t = ` ${fold(title.replace(/^File:/, ''))} `
  return keywords.some((k) => {
    const re = new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
    return re.test(t)
  })
}

const isPortrait = (f) => f.width / f.height <= 0.8

function passes(f, { pinned = false } = {}) {
  if (f.mime !== 'image/jpeg') return 'mime'
  const short = Math.min(f.width, f.height)
  if (short < (pinned ? 400 : MIN_SHORT)) return 'small'
  const aspect = f.width / f.height
  if (!pinned && (aspect < MIN_ASPECT || aspect > MAX_ASPECT)) return 'aspect'
  if (!pinned && EXCLUDE_RE.test(fold(f.title.replace(/^File:/, '')))) return 'excluded-word'
  return null
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
const overrides = fs.existsSync(overridesPath) ? JSON.parse(fs.readFileSync(overridesPath, 'utf8')) : {}
const globalExclude = new Set((overrides._exclude ?? []).map((t) => (t.startsWith('File:') ? t : `File:${t}`)))
const usedSha = new Set()
const usedNear = new Set()
const report = {}

const results = await pool(catalog, 2, async (item) => {
  const cfg = SUBJECTS[item.id]
  if (!cfg) throw new Error(`No SUBJECTS entry for ${item.id}`)
  const [articles, extraKw] = cfg
  const ov = overrides[item.id] ?? {}
  const exclude = new Set([...(ov.exclude ?? []).map((t) => (t.startsWith('File:') ? t : `File:${t}`)), ...globalExclude])

  const pages = (await Promise.all(articles.map(langTitles))).flat()
  const keywords = keywordsFor(item.id, item, extraKw, [])
  const byTitle = new Map()
  const lists = await pool(pages, 2, (p) => articleImages(p.lang, p.title).catch(() => []))
  const leads = await pool(pages, 2, (p) => leadImage(p.lang, p.title).catch(() => null))
  lists.forEach((files, i) => {
    for (const f of files) {
      const prev = byTitle.get(f.title)
      if (prev) prev.wikis.add(pages[i].lang)
      else byTitle.set(f.title, { ...f, wikis: new Set([pages[i].lang]), leads: 0 })
    }
  })
  for (const t of leads) if (t && byTitle.has(t)) byTitle.get(t).leads++
  for (const f of byTitle.values()) f.score = f.wikis.size + 3 * f.leads

  const pinTitles = (ov.pin ?? []).map((t) => (t.startsWith('File:') ? t : `File:${t}`))
  const pinInfo = pinTitles.length ? await imageInfo(pinTitles) : new Map()

  const rejected = {}
  const candidates = []
  for (const f of byTitle.values()) {
    if (exclude.has(f.title) || pinInfo.has(f.title)) continue
    const why =
      passes(f) ??
      (item.category === 'fruit' && FRUIT_EXCLUDE_RE.test(fold(f.title)) ? 'fruit-not-visible' : null) ??
      (relevant(f.title, keywords) ? null : 'off-subject-title')
    if (why) {
      rejected[why] = (rejected[why] ?? 0) + 1
      continue
    }
    candidates.push(f)
  }
  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      Number(isPortrait(b)) - Number(isPortrait(a)) ||
      a.width / a.height - b.width / b.height,
  )

  const pinned = pinTitles.map((t) => pinInfo.get(t)).filter(Boolean)
  return { item, ov, candidates, pinned, rejected, keywords, missingPins: pinTitles.filter((t) => !pinInfo.has(t)) }
})

for (const { item, ov, candidates, pinned, rejected, keywords, missingPins } of results) {
  const target = ov.count ?? TARGET
  const picks = []
  const localNear = new Set()
  const take = (f, isPin) => {
    if (picks.length >= target) return
    if (!isPin && passes(f)) return
    const nk = nearKey(f.title)
    if (usedSha.has(f.sha1) || localNear.has(nk) || (!isPin && usedNear.has(nk))) return
    usedSha.add(f.sha1)
    localNear.add(nk)
    usedNear.add(nk)
    picks.push(f)
  }
  for (const f of pinned) take(f, true)
  // Prefer portrait among the well-used files, then fill by rank.
  const strong = candidates.filter((c) => c.score >= 2)
  for (const f of strong.filter(isPortrait)) take(f, false)
  for (const f of strong) take(f, false)
  if (picks.length < MIN) for (const f of candidates) take(f, false)

  const focus = ov.focus ?? {}
  item.images = picks.map((f) => {
    const src = thumbUrl(f.url, f.width > THUMB_W ? THUMB_W : 0)
    const w = f.width > THUMB_W ? THUMB_W : f.width
    const h = Math.round((f.height * w) / f.width)
    const entry = { src, w, h }
    const fk = focus[f.title.replace(/^File:/, '')]
    if (fk) entry.focus = fk
    return entry
  })
  item.imageUrl = item.images[0]?.src ?? item.imageUrl
  item.imageAttribution = `Wikimedia Commons — ${picks.map((p) => p.title.replace(/^File:/, '')).join('; ')}`
  delete item.youtubeId
  delete item.youtubeTitle
  report[item.id] = {
    count: picks.length,
    portrait: picks.filter(isPortrait).length,
    picks: picks.map((p) => ({ title: p.title, w: p.width, h: p.height, score: p.score ?? 'pin' })),
    candidates: candidates.length,
    rejected,
    missingPins,
    keywords,
  }
  const flag = picks.length < MIN ? '  <-- BELOW MIN' : ''
  console.log(`${item.id.padEnd(12)} ${picks.length} (${report[item.id].portrait} portrait) from ${candidates.length}${flag}`)
}

const counts = Object.values(report).map((r) => r.count)
console.log('\nSubjects:', counts.length, '| 5:', counts.filter((c) => c >= 5).length, '| 4:', counts.filter((c) => c === 4).length, '| 3:', counts.filter((c) => c === 3).length, '| <3:', counts.filter((c) => c < 3).length)

fs.mkdirSync(path.dirname(reportPath), { recursive: true })
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n')
if (!DRY) fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n')
