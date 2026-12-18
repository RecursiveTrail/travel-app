// Edge-case touch repro on the current (scroll-snap) Watch. usage: node repro2.mjs <watch-url> <out-dir>
import fs from 'node:fs'
import { chromium, devices } from 'playwright'

const URL = process.argv[2] || 'https://recursivetrail.com/travel-app/watch'
const OUT = process.argv[3] || '/tmp/ttqa/swipe/before'
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const report = {}
const ids = JSON.parse(fs.readFileSync('/Volumes/T7/work/travel-app/src/data/catalog.json','utf8')).map((c) => c.id)

async function swipe(cdp, x, y0, y1, ms = 220, steps = 10) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] })
  for (let i = 1; i <= steps; i++) {
    await new Promise((r) => setTimeout(r, ms / steps))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / steps }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const state = (page) =>
  page.evaluate((ids) => {
    const s = document.querySelector('.reel-scroller')
    const slides = [...document.querySelectorAll('.reel-slide')]
    const act = document.querySelector('.subject.is-active')?.closest('.reel-slide')
    const cat = ids.indexOf(act?.dataset.subject)
    const h = s?.clientHeight || 1
    return { idx: cat, shownPage: s ? +(s.scrollTop / h).toFixed(2) : null }
  }, ids)

for (const [name, dev] of [['iphone13', devices['iPhone 13']], ['pixel7', devices['Pixel 7']]]) {
  const { defaultBrowserType, ...d } = dev
  const ctx = await browser.newContext({ ...d })
  const page = await ctx.newPage()
  await page.goto(URL, { waitUntil: 'networkidle' }).catch(() => {})
  await page.waitForTimeout(1000)
  const cdp = await ctx.newCDPSession(page)
  const vp = page.viewportSize()
  const x = vp.width / 2
  const up = () => swipe(cdp, x, vp.height * 0.7, vp.height * 0.3)
  const down = () => swipe(cdp, x, vp.height * 0.3, vp.height * 0.7)
  const log = []
  const rec = async (step) => log.push({ step, ...(await state(page)) })

  // A: rapid swipes (a toddler/parent flicking quickly)
  for (let i = 0; i < 6; i++) {
    await up()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(1200)
  await rec('A: 6 rapid ups from 0 (expect 6)')
  for (let i = 0; i < 6; i++) {
    await down()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(1200)
  await rec('A: 6 rapid downs (expect 0)')

  // B: wrap down from first
  await down()
  await page.waitForTimeout(1500)
  await rec('B: down on first (expect last=104)')

  // C: wait for auto-advance then swipe right as it fires
  await page.goto(URL, { waitUntil: 'networkidle' }).catch(() => {})
  const t0 = Date.now()
  await page.waitForTimeout(9_850 - 0)
  await up()
  await page.waitForTimeout(1500)
  await rec(`C: swipe up at ~${Math.round((Date.now() - t0) / 1000)}s as auto-advance fires (expect 2)`)

  // D: swipe during smooth goTo (auto-advance) animation
  await page.waitForTimeout(8_000)
  const s = await state(page)
  await page.waitForTimeout(2_100)
  await up()
  await page.waitForTimeout(1500)
  await rec(`D: swipe up ~100ms after an auto-advance from ${s.idx} (expect ${s.idx + 2})`)

  // E: swipe starting on the labels / chips area
  const before = (await state(page)).idx
  await swipe(cdp, x, vp.height - 60, vp.height * 0.35)
  await page.waitForTimeout(1200)
  await rec(`E: swipe up starting on the name labels (expect ${before + 1})`)
  const before2 = (await state(page)).idx
  await swipe(cdp, 60, 25, vp.height * 0.6)
  await page.waitForTimeout(1200)
  await rec(`E: swipe down starting on the chip row (expect ${before2 - 1})`)

  report[name] = log
  console.log(name)
  console.table(log)
  await ctx.close()
}
fs.writeFileSync(`${OUT}/repro-edge.json`, JSON.stringify(report, null, 2))
await browser.close()
