#!/usr/bin/env node
/**
 * Expand catalog.json with images[] (≥3 preferred via curated Commons filenames).
 * Keeps existing imageUrl as first entry; drops youtube fields from output.
 * Offline-first: uses EXTRA map (Commons API optional if network works).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const catalogPath = path.join(root, 'src/data/catalog.json')

const UA = 'TrailTotsCatalogBot/1.0 (https://recursivetrail.com/travel-app/; education)'

/** Two+ additional Commons filenames per id (distinct from typical primaries). */
const EXTRA = {
  lion: ['Lion waiting in Namibia.jpg', 'Panthera leo at Zurich Zoo.jpg', 'Asiatic lion.jpg'],
  tiger: ['Siberian Tiger by Sergiy Yeliseev from Moscow Russia.jpg', 'Panthera tigris altaica 13 - Buffalo Zoo.jpg', 'Bengal tiger.jpg'],
  elephant: ['African bush elephant.jpg', 'Asian Elephant - Melbourne Zoo.jpg', 'Elephant near ndutu.jpg'],
  giraffe: ['Giraffe reticulated.jpg', 'Masai Giraffe.jpg', 'Giraffa camelopardalis.jpg'],
  zebra: ['Plains Zebra Equus quagga.jpg', 'Equus quagga burchellii - Etosha 2015.jpg', 'Zebra Botswana.jpg'],
  monkey: ['Crab-eating macaque (Macaca fascicularis).jpg', 'Barbary macaque.jpg', 'Japanese macaque.jpg'],
  panda: ['Ailuropoda melanoleuca Portrait.jpg', 'Giant Panda eating bamboo.jpg', 'Panda Cub sitting.jpg'],
  koala: ['Phascolarctos cinereus - Brisbane.jpg', 'Koala (Phascolarctos cinereus).jpg', 'Sleeping koala.jpg'],
  kangaroo: ['Red kangaroo.jpg', 'Eastern Grey Kangaroo.jpg', 'Macropus giganteus Zoo.jpg'],
  bear: ['Ursus arctos - Norway.jpg', 'American black bear.jpg', 'Grizzly Bear Yellowstone.jpg'],
  wolf: ['Gray Wolf Portrait.jpg', 'Canis lupus occidentalis.jpg', 'Arctic wolf.jpg'],
  fox: ['Red Fox (Vulpes vulpes).jpg', 'Vulpes vulpes sitting.jpg', 'Arctic fox.jpg'],
  deer: ['White-tailed deer.jpg', 'Red deer stag.jpg', 'Fallow deer.jpg'],
  rabbit: ['European rabbit.jpg', 'Oryctolagus cuniculus1.jpg', 'Domestic rabbit.jpg'],
  squirrel: ['Eastern Gray Squirrel.jpg', 'Red squirrel.jpg', 'Sciurus carolinensis.jpg'],
  hedgehog: ['West European hedgehog.jpg', 'Erinaceus europaeus 2.jpg', 'Hedgehog curled.jpg'],
  hippo: ['Hippo yawn.jpg', 'Hippopotamus amphibius in the water.jpg', 'Hippo Kenya.jpg'],
  rhino: ['White rhinoceros.jpg', 'Black rhinoceros.jpg', 'Indian Rhinoceros.jpg'],
  camel: ['Bactrian camel.jpg', 'Dromedary camel.jpg', 'Camelus bactrianus.jpg'],
  horse: ['Arabian horse.jpg', 'Horse galloping.jpg', 'White horse.jpg'],
  donkey: ['Donkey 1.jpg', 'Burro.jpg', 'Asinara donkey.jpg'],
  cow: ['Holstein Friesian cattle.jpg', 'Brown Swiss cow.jpg', 'Dairy cows.jpg'],
  buffalo: ['American bison.jpg', 'Cape buffalo.jpg', 'Bubalus bubalis.jpg'],
  goat: ['Domestic goat.jpg', 'Alpine goat.jpg', 'Boer goat.jpg'],
  sheep: ['Merino sheep.jpg', 'Sheep flock.jpg', 'Dorset Horn sheep.jpg'],
  pig: ['Domestic pig.jpg', 'Sus scrofa domesticus head.jpg', 'Piglet.jpg'],
  dog: ['Labrador Retriever.jpg', 'German Shepherd Dog.jpg', 'Beagle puppy.jpg'],
  cat: ['Felis catus-cat on snow.jpg', 'Orange tabby cat.jpg', 'Cat December 2006-1.jpg'],
  mouse: ['Mus musculus domesticus.jpg', 'Wood mouse.jpg', 'Field mouse.jpg'],
  hamster: ['Syrian hamster.jpg', 'Campbells dwarf hamster.jpg', 'Hamster eating.jpg'],
  otter: ['Sea otter.jpg', 'Asian small-clawed otter.jpg', 'North American river otter.jpg'],
  seal: ['Weddell seal.jpg', 'Grey seal.jpg', 'Harbor seal California.jpg'],
  dolphin: ['Common bottlenose dolphin.jpg', 'Spinner dolphin.jpg', 'Dolphin jump.jpg'],
  whale: ['Blue whale.jpg', 'Orca.jpg', 'Sperm whale.jpg'],
  shark: ['Whale shark.jpg', 'Tiger shark.jpg', 'Hammerhead shark.jpg'],
  turtle: ['Hawksbill turtle.jpg', 'Loggerhead sea turtle.jpg', 'Box turtle.jpg'],
  frog: ['Tree frog.jpg', 'Poison dart frog.jpg', 'American bullfrog.jpg'],
  crocodile: ['Saltwater crocodile.jpg', 'American crocodile.jpg', 'Crocodylus niloticus.jpg'],
  snake: ['Ball python.jpg', 'King cobra.jpg', 'Corn snake.jpg'],
  lizard: ['Green iguana.jpg', 'Monitor lizard.jpg', 'Gecko.jpg'],
  chameleon: ['Panther chameleon.jpg', 'Veiled chameleon.jpg', 'Jackson chameleon.jpg'],
  penguin: ['Adelie Penguin.jpg', 'King Penguin.jpg', 'Chinstrap Penguin.jpg'],
  cheetah: ['Acinonyx jubatus.jpg', 'Cheetah cubs.jpg', 'Cheetah running.jpg'],
  leopard: ['Indian leopard.jpg', 'Snow leopard.jpg', 'Leopard Namibia.jpg'],
  jaguar: ['Jaguar (Panthera onca).jpg', 'Jaguar Pantanal.jpg', 'Panthera onca at the Toronto Zoo.jpg'],
  eagle: ['Golden Eagle.jpg', 'Bald eagle in flight.jpg', 'White-tailed Eagle.jpg'],
  owl: ['Great Grey Owl.jpg', 'Barn Owl.jpg', 'Snowy Owl.jpg'],
  parrot: ['African grey parrot.jpg', 'Amazon parrot.jpg', 'Budgerigar.jpg'],
  peacock: ['Indian Peafowl.jpg', 'Peafowl display.jpg', 'Pavo cristatus.jpg'],
  sparrow: ['House Sparrow male.jpg', 'Tree sparrow.jpg', 'Eurasian Tree Sparrow.jpg'],
  crow: ['American Crow.jpg', 'Carrion Crow.jpg', 'Hooded Crow.jpg'],
  pigeon: ['Rock dove.jpg', 'Feral pigeon.jpg', 'Wood pigeon.jpg'],
  duck: ['Wood duck.jpg', 'Mandarin duck.jpg', 'Peking duck.jpg'],
  swan: ['Black swan.jpg', 'Whooper swan.jpg', 'Trumpeter swan.jpg'],
  goose: ['Canada goose.jpg', 'Egyptian goose.jpg', 'Snow goose.jpg'],
  hen: ['Chicken white.jpg', 'Rhode Island Red chicken.jpg', 'Hen with chicks.jpg'],
  rooster: ['Red Junglefowl rooster.jpg', 'Rooster crowing.jpg', 'Sicilian Buttercup rooster.jpg'],
  flamingo: ['Greater Flamingo.jpg', 'Chilean flamingo.jpg', 'Flamingo flock.jpg'],
  pelican: ['Brown pelican.jpg', 'American white pelican.jpg', 'Dalmatian pelican.jpg'],
  crane: ['Sandhill Crane.jpg', 'Whooping Crane.jpg', 'Red-crowned Crane.jpg'],
  stork: ['White Stork.jpg', 'Marabou stork.jpg', 'Wood stork.jpg'],
  heron: ['Great Blue Heron.jpg', 'Black-crowned Night Heron.jpg', 'Purple Heron.jpg'],
  kingfisher: ['Belted Kingfisher.jpg', 'Sacred Kingfisher.jpg', 'White-throated Kingfisher.jpg'],
  woodpecker: ['Pileated Woodpecker.jpg', 'Great Spotted Woodpecker.jpg', 'Downy Woodpecker.jpg'],
  hummingbird: ['Anna hummingbird.jpg', 'Rufous hummingbird.jpg', 'Broad-billed hummingbird.jpg'],
  toucan: ['Keel-billed toucan.jpg', 'Channel-billed Toucan.jpg', 'Toucan toco.jpg'],
  macaw: ['Blue-and-yellow macaw.jpg', 'Hyacinth macaw.jpg', 'Green-winged macaw.jpg'],
  cockatoo: ['Umbrella Cockatoo.jpg', 'Galah.jpg', 'Major Mitchell cockatoo.jpg'],
  canary: ['Yellow canary.jpg', 'Atlantic canary.jpg', 'Serinus canaria domestica.jpg'],
  robin: ['American Robin.jpg', 'European robin.jpg', 'Erithacus rubecula 2.jpg'],
  bluejay: ['Blue Jay.jpg', 'Stellers Jay.jpg', 'Cyanocitta cristata Florida.jpg'],
  cardinal: ['Northern Cardinal male.jpg', 'Cardinalis cardinalis female.jpg', 'Northern Cardinal in snow.jpg'],
  dove: ['Mourning Dove.jpg', 'Eurasian Collared Dove.jpg', 'White dove.jpg'],
  seagull: ['Herring Gull.jpg', 'Ring-billed Gull.jpg', 'Black-headed Gull.jpg'],
  albatross: ['Black-browed albatross.jpg', 'Laysan albatross.jpg', 'Royal albatross.jpg'],
  ostrich: ['Common Ostrich.jpg', 'Ostrich male.jpg', 'Struthio camelus massaicus.jpg'],
  emu: ['Emu South Australia.jpg', 'Dromaius novaehollandiae Zoo.jpg', 'Emu closeup.jpg'],
  kiwi: ['North Island Brown Kiwi.jpg', 'Apteryx rowi.jpg', 'Kiwi bird.jpg'],
  falcon: ['Peregrine Falcon.jpg', 'American Kestrel.jpg', 'Falcon in flight.jpg'],
  hawk: ['Red-tailed Hawk.jpg', 'Cooper Hawk.jpg', 'Harris Hawk.jpg'],
  vulture: ['Turkey Vulture.jpg', 'Griffon Vulture.jpg', 'Black Vulture.jpg'],
  magpie: ['Eurasian Magpie.jpg', 'Black-billed Magpie.jpg', 'Australian Magpie.jpg'],
  raven: ['Common Raven.jpg', 'Raven portrait.jpg', 'Corvus corax in flight.jpg'],
  starling: ['European Starling.jpg', 'Common Starling flock.jpg', 'Spotless Starling.jpg'],
  myna: ['Common Myna.jpg', 'Hill Myna.jpg', 'Bali myna.jpg'],
  apple: ['Red Apple.jpg', 'Granny smith.jpg', 'Apples.jpg'],
  banana: ['Banana and cross section.jpg', 'Bananas white background.jpg', 'Cavendish banana.jpg'],
  mango: ['Mangoes with cut mango.jpg', 'Mangifera indica fruit.jpg', 'Alphonso mango.jpg'],
  orange: ['Orange fruit.jpg', 'Oranges.jpg', 'Navel orange.jpg'],
  grape: ['Grapes on vine.jpg', 'Purple grapes.jpg', 'Green grapes.jpg'],
  watermelon: ['Watermelon cross section.jpg', 'Watermelon slices.jpg', 'Citrullus lanatus.jpg'],
  strawberry: ['Strawberry fruit.jpg', 'Garden strawberry.jpg', 'Strawberries.jpg'],
  pineapple: ['Pineapple and cross section.jpg', 'Ananas comosus.jpg', 'Pineapple field.jpg'],
  papaya: ['Papaya cut.jpg', 'Carica papaya.jpg', 'Papaya fruit.jpg'],
  guava: ['Guava fruits.jpg', 'Psidium guajava fruit.jpg', 'Pink guava.jpg'],
  pomegranate: ['Pomegranate fruit.jpg', 'Punica granatum.jpg', 'Pomegranate arils.jpg'],
  cherry: ['Cherries.jpg', 'Sweet cherries.jpg', 'Rainier cherries.jpg'],
  peach: ['Peach and cross section.jpg', 'Prunus persica.jpg', 'White peach.jpg'],
  pear: ['Pears.jpg', 'Conference pear.jpg', 'Bartlett pear.jpg'],
  'kiwi-fruit': ['Kiwi fruit.jpg', 'Actinidia deliciosa.jpg', 'Sliced kiwi.jpg'],
  lemon: ['Lemon.jpg', 'Lemons.jpg', 'Lemon cross section.jpg'],
  coconut: ['Coconut.jpg', 'Coconut cut.jpg', 'Coconut palm fruit.jpg'],
  avocado: ['Avocado.jpg', 'Hass avocado.jpg', 'Avocado cut.jpg'],
  blueberry: ['Blueberries.jpg', 'Vaccinium corymbosum.jpg', 'Wild blueberries.jpg'],
  raspberry: ['Raspberries.jpg', 'Rubus idaeus.jpg', 'Red raspberries.jpg'],
}

function filePathUrl(filename) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=900`
}

function uniq(arr) {
  const seen = new Set()
  const out = []
  for (const x of arr) {
    const k = x.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(x)
  }
  return out
}

async function commonsSearch(query, limit = 8) {
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.searchParams.set('action', 'query')
  url.searchParams.set('list', 'search')
  url.searchParams.set('srsearch', `filetype:bitmap ${query}`)
  url.searchParams.set('srnamespace', '6')
  url.searchParams.set('srlimit', String(limit))
  url.searchParams.set('format', 'json')
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Commons search ${res.status}`)
  const data = await res.json()
  return (data.query?.search || [])
    .map((s) => s.title.replace(/^File:/i, ''))
    .filter((t) => /\.(jpe?g|png|webp)$/i.test(t))
}

async function expandItem(item, useNetwork) {
  const primary = item.imageUrl || item.images?.[0]
  const extras = (EXTRA[item.id] || []).map(filePathUrl)
  let searched = []
  if (useNetwork) {
    try {
      const q = `${item.nameEn} ${item.category === 'fruit' ? 'fruit' : ''}`
      searched = (await commonsSearch(q.trim(), 8)).slice(0, 4).map(filePathUrl)
    } catch {
      /* offline / blocked */
    }
  }
  const images = uniq([primary, ...extras, ...searched].filter(Boolean)).slice(0, 4)
  return {
    id: item.id,
    category: item.category,
    nameEn: item.nameEn,
    nameHi: item.nameHi,
    images,
    imageUrl: images[0] || primary,
    imageAttribution: item.imageAttribution || 'Wikimedia Commons',
  }
}

async function main() {
  const useNetwork = process.argv.includes('--network')
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
  const out = []
  for (let i = 0; i < catalog.length; i++) {
    const item = catalog[i]
    const expanded = await expandItem(item, useNetwork)
    out.push(expanded)
    if ((i + 1) % 20 === 0 || i === catalog.length - 1) {
      console.log(`[${i + 1}/${catalog.length}] last=${item.id} imgs=${expanded.images.length}`)
    }
  }
  fs.writeFileSync(catalogPath, JSON.stringify(out, null, 2) + '\n')
  const ge2 = out.filter((x) => x.images.length >= 2).length
  const ge3 = out.filter((x) => x.images.length >= 3).length
  const animalsBirds = out.filter((x) => x.category !== 'fruit')
  const ab3 = animalsBirds.filter((x) => x.images.length >= 3).length
  console.log(`Done. items=${out.length} ≥2=${ge2} ≥3=${ge3} animals/birds≥3=${ab3}/${animalsBirds.length}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
