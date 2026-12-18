// Touch-swipe repro on Watch. usage: node repro.mjs <watch-url> <out-dir>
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
    return { idx: cat, subject: act?.dataset.subject, scrollTop: s ? Math.round(s.scrollTop) : null, n: slides.length, docScroll: window.scrollY }
  }, ids)

for (const [name, dev] of [['iphone13', devices['iPhone 13']], ['pixel7', devices['Pixel 7']]]) {
  const { defaultBrowserType, ...d } = dev
  const ctx = await browser.newContext({ ...d })
  const page = await ctx.newPage()
  await page.goto(URL, { waitUntil: 'networkidle' }).catch(() => {})
  await page.waitForTimeout(1200)
  const cdp = await ctx.newCDPSession(page)
  const vp = page.viewportSize()
  const x = vp.width / 2
  const log = [{ step: 'start', ...(await state(page)) }]
  const seq = ['up', 'up', 'up', 'down', 'down', 'down', 'down']
  for (const dir of seq) {
    const [y0, y1] = dir === 'up' ? [vp.height * 0.7, vp.height * 0.3] : [vp.height * 0.3, vp.height * 0.7]
    await swipe(cdp, x, y0, y1)
    await page.waitForTimeout(900)
    log.push({ step: `swipe ${dir}`, ...(await state(page)) })
  }
  await page.screenshot({ path: `${OUT}/${name}.png` })
  report[name] = log
  console.log(name)
  console.table(log)
  await ctx.close()
}
fs.writeFileSync(`${OUT}/repro.json`, JSON.stringify(report, null, 2))
await browser.close()
