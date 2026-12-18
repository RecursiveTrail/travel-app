// QA for docs/specs/2026-12-18-watch-swipe-requirements.md
// usage: node qa-swipe.mjs <base-under-test> <out-dir> [--quick]
import fs from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.argv[2] || 'http://localhost:4191/travel-app/'
const OUT = process.argv[3] || '/tmp/ttqa/swipe/after'
const QUICK = process.argv.includes('--quick')
const WATCH = new URL('watch', BASE).href
fs.mkdirSync(OUT, { recursive: true })
const catalog = JSON.parse(fs.readFileSync(`${process.env.REPO || '/Volumes/T7/work/travel-app'}/src/data/catalog.json`, 'utf8'))
const ids = catalog.map((c) => c.id)
const N = ids.length
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ channel: 'chrome' })

async function touch(cdp, type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
}
async function swipe(cdp, x, y0, y1, ms = 220, steps = 10) {
  await touch(cdp, 'touchStart', x, y0)
  for (let i = 1; i <= steps; i++) {
    await sleep(ms / steps)
    await touch(cdp, 'touchMove', x, y0 + ((y1 - y0) * i) / steps)
  }
  await touch(cdp, 'touchEnd')
}
async function tap(cdp, x, y) {
  await touch(cdp, 'touchStart', x, y)
  await sleep(60)
  await touch(cdp, 'touchMove', x + 2, y + 3)
  await sleep(40)
  await touch(cdp, 'touchEnd')
}
const activeId = (page) => page.evaluate(() => document.querySelector('.subject.is-active')?.closest('.reel-slide')?.dataset.subject)
const center = (page, sel) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect()
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null
  }, sel)

async function open(ctx) {
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(WATCH, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.subject.is-active')
  await page.waitForTimeout(600)
  const cdp = await ctx.newCDPSession(page)
  return { page, cdp, errors }
}

async function mobileSuite(label, dev, landscape) {
  const { defaultBrowserType, viewport, ...d } = dev
  const vp = landscape ? { width: viewport.height, height: viewport.width } : viewport
  const ctx = await browser.newContext({ ...d, viewport: vp, screen: vp })
  const { page, cdp, errors } = await open(ctx)
  const tag = `${label} ${landscape ? 'landscape' : 'portrait'}`
  const x = vp.width / 2
  const up = () => swipe(cdp, x, vp.height * 0.7, vp.height * 0.3)
  const down = () => swipe(cdp, x, vp.height * 0.3, vp.height * 0.7)
  await page.evaluate(() => (window.__marker = 1))

  // Wrap backwards from first, then forwards from last
  check(`${tag}: starts on first`, (await activeId(page)) === ids[0], await activeId(page))
  await down()
  await page.waitForTimeout(450)
  check(`${tag}: swipe down on first -> last`, (await activeId(page)) === ids[N - 1], await activeId(page))
  await up()
  await page.waitForTimeout(450)
  check(`${tag}: swipe up on last -> first`, (await activeId(page)) === ids[0], await activeId(page))

  // 10 ups then 10 downs, each verified
  const seen = []
  let ok = true
  for (let i = 1; i <= 10; i++) {
    await up()
    await page.waitForTimeout(400)
    const a = await activeId(page)
    seen.push(a)
    if (a !== ids[i]) ok = false
  }
  check(`${tag}: 10 swipes up, each next`, ok, seen.join(','))
  seen.length = 0
  ok = true
  for (let i = 9; i >= 0; i--) {
    await down()
    await page.waitForTimeout(400)
    const a = await activeId(page)
    seen.push(a)
    if (a !== ids[i]) ok = false
  }
  check(`${tag}: 10 swipes down, each previous`, ok, seen.join(','))

  // Rapid swipes (150ms apart) don't skip or stick
  for (let i = 0; i < 6; i++) {
    await up()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(500)
  check(`${tag}: 6 rapid swipes up -> index 6`, (await activeId(page)) === ids[6], await activeId(page))
  for (let i = 0; i < 6; i++) {
    await down()
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(500)
  check(`${tag}: 6 rapid swipes down -> index 0`, (await activeId(page)) === ids[0], await activeId(page))

  // Finger-follow mid drag + short drag springs back
  await touch(cdp, 'touchStart', x, vp.height * 0.7)
  for (let i = 1; i <= 6; i++) {
    await sleep(30)
    await touch(cdp, 'touchMove', x, vp.height * 0.7 - i * 25)
  }
  await page.waitForTimeout(80)
  const mid = await page.evaluate(() => getComputedStyle(document.querySelector('.reel-track')).transform)
  await page.screenshot({ path: `${OUT}/${label}-${landscape ? 'land' : 'port'}-mid-drag.png` })
  await touch(cdp, 'touchEnd')
  await page.waitForTimeout(400)
  check(`${tag}: track follows finger mid-drag (-150px)`, /matrix\(1, 0, 0, 1, 0, -150\)/.test(mid), mid)
  check(`${tag}: 150px drag pages`, (await activeId(page)) === ids[1], await activeId(page))

  await touch(cdp, 'touchStart', x, vp.height * 0.5)
  for (let i = 1; i <= 6; i++) {
    await sleep(80)
    await touch(cdp, 'touchMove', x, vp.height * 0.5 - i * 5)
  }
  await touch(cdp, 'touchEnd')
  await page.waitForTimeout(450)
  const tf = await page.evaluate(() => getComputedStyle(document.querySelector('.reel-track')).transform)
  check(`${tag}: short slow 30px drag springs back`, (await activeId(page)) === ids[1] && /matrix\(1, 0, 0, 1, 0, 0\)|none/.test(tf), `${await activeId(page)} ${tf}`)

  // Swipe starting on the chip row and on the name labels
  if (!landscape) {
    const chip = await center(page, '.chip-row .chip:nth-child(2)')
    await swipe(cdp, chip.x, chip.y, chip.y + 250)
    await page.waitForTimeout(450)
    check(`${tag}: swipe down starting on a chip -> previous`, (await activeId(page)) === ids[0], await activeId(page))
    const lbl = await center(page, '.subject.is-active .name-en')
    await swipe(cdp, x, lbl.y, lbl.y - 250)
    await page.waitForTimeout(450)
    check(`${tag}: swipe up starting on the name label -> next`, (await activeId(page)) === ids[1], await activeId(page))
  }

  // No page scroll / reload / pull-to-refresh
  const env = await page.evaluate(() => ({
    marker: window.__marker,
    scrollY: window.scrollY,
    touchAction: getComputedStyle(document.querySelector('.watch-root')).touchAction,
    overscroll: getComputedStyle(document.documentElement).overscrollBehaviorY,
    rootOverscroll: getComputedStyle(document.querySelector('.watch-root')).overscrollBehaviorY,
  }))
  check(`${tag}: no reload or page scroll; touch-action none; overscroll none`, env.marker === 1 && env.scrollY === 0 && env.touchAction === 'none' && env.overscroll === 'none' && env.rootOverscroll === 'none', JSON.stringify(env))

  // Taps: Pause, sound, chips (landscape: first tap wakes chrome if hidden)
  if (landscape) {
    await page.waitForTimeout(3300)
    const hidden = await page.evaluate(() => document.querySelector('.watch-chrome').classList.contains('is-hidden'))
    await tap(cdp, x, vp.height / 2)
    await page.waitForTimeout(450)
    const shown = await page.evaluate(() => !document.querySelector('.watch-chrome').classList.contains('is-hidden'))
    check(`${tag}: tap wakes hidden chrome`, hidden && shown, `hidden=${hidden} shown=${shown}`)
  }
  const before = await activeId(page)
  let p = await center(page, '.watch-pause')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(200)
  const paused = await page.textContent('.watch-pause')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(200)
  check(`${tag}: tap Pause toggles`, paused === 'Play' && (await page.textContent('.watch-pause')) === 'Pause' && (await activeId(page)) === before, paused)
  p = await center(page, '.watch-sound')
  const s0 = await page.getAttribute('.watch-sound', 'aria-pressed')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(200)
  const s1 = await page.getAttribute('.watch-sound', 'aria-pressed')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(200)
  check(`${tag}: tap sound toggles`, s0 !== s1 && (await page.getAttribute('.watch-sound', 'aria-pressed')) === s0, `${s0}->${s1}`)
  const tth = await page.$('.subject.is-active .tap-to-hear')
  if (tth) {
    p = await center(page, '.subject.is-active .tap-to-hear')
    await tap(cdp, p.x, p.y)
    await page.waitForTimeout(500)
    check(`${tag}: tap "Tap to hear" handled`, !(await page.$('.subject.is-active .tap-to-hear')), 'button gone after tap')
  } else {
    check(`${tag}: "Tap to hear" not shown (audio already allowed)`, true, 'skipped')
  }
  p = await center(page, '.chip-row .chip:nth-child(3)')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(400)
  const birdFirst = catalog.find((c) => c.category === 'bird').id
  check(`${tag}: tap Birds chip filters`, (await activeId(page)) === birdFirst, await activeId(page))
  const birds = catalog.filter((c) => c.category === 'bird').map((c) => c.id)
  await down()
  await page.waitForTimeout(450)
  check(`${tag}: Birds wraps down to last bird`, (await activeId(page)) === birds.at(-1), await activeId(page))
  p = await center(page, '.chip-row .chip:nth-child(1)')
  await tap(cdp, p.x, p.y)
  await page.waitForTimeout(400)

  // Auto-advance resets on manual swipe
  if (!QUICK) {
    await page.waitForTimeout(6000)
    await up()
    const tSwipe = Date.now()
    await page.waitForTimeout(400)
    const after = await activeId(page)
    await page.waitForTimeout(9000 - (Date.now() - tSwipe))
    const at9 = await activeId(page)
    await page.waitForTimeout(11000 - (Date.now() - tSwipe))
    const at11 = await activeId(page)
    const i = ids.indexOf(after)
    check(`${tag}: after swipe, no auto-advance at 9s, advance by 11s`, at9 === after && at11 === ids[i + 1], `${after} @9s=${at9} @11s=${at11}`)
  }

  await page.screenshot({ path: `${OUT}/${label}-${landscape ? 'land' : 'port'}.png` })
  check(`${tag}: no page errors`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await mobileSuite('iphone13', devices['iPhone 13'], false)
await mobileSuite('pixel7', devices['Pixel 7'], false)
await mobileSuite('iphone13', devices['iPhone 13'], true)
await mobileSuite('pixel7', devices['Pixel 7'], true)

// Desktop: wheel + arrow keys
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const { page, errors } = await open(ctx)
  await page.mouse.move(720, 450)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(500)
  const a1 = await activeId(page)
  // trackpad-like burst with inertia: 40 events 16ms apart
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 40 - i)
    await sleep(16)
  }
  await page.waitForTimeout(500)
  const a2 = await activeId(page)
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, -120)
  await page.waitForTimeout(500)
  const a3 = await activeId(page)
  check('desktop: one wheel notch -> next', a1 === ids[1], a1)
  check('desktop: trackpad burst -> exactly one page', a2 === ids[2], a2)
  check('desktop: wheel up -> previous', a3 === ids[1], a3)
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(450)
  const k1 = await activeId(page)
  await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(450)
  const k2 = await activeId(page)
  await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(450)
  await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(450)
  const k3 = await activeId(page)
  check('desktop: ArrowDown next, ArrowUp previous, wraps', k1 === ids[2] && k2 === ids[1] && k3 === ids[N - 1], `${k1},${k2},${k3}`)
  await page.screenshot({ path: `${OUT}/desktop-1440x900.png` })
  check('desktop: no page errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// Visual: 390x844 and 844x390
for (const [w, h] of [[390, 844], [844, 390]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const { page } = await open(ctx)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/watch-${w}x${h}.png` })
  await ctx.close()
}

fs.writeFileSync(`${OUT}/qa-results.json`, JSON.stringify({ base: BASE, results }, null, 2))
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
await browser.close()
process.exit(failed.length ? 1 : 0)
