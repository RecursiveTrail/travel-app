// QA for docs/specs/2026-12-18-watch-no-zoom-requirements.md
// usage: node qa-no-zoom.mjs <base-under-test> <out-dir>
// (run from a dir with playwright installed; swipe/tap regressions: ../swipe/qa-swipe.mjs)
import fs from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.argv[2] || 'http://localhost:4191/travel-app/'
const OUT = process.argv[3] || '/tmp/ttqa/no-zoom'
fs.mkdirSync(OUT, { recursive: true })
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await chromium.launch({ channel: 'chrome' })

const pts = (cx, cy, d, vertical) =>
  vertical
    ? [
        { x: cx, y: cy - d, id: 0 },
        { x: cx, y: cy + d, id: 1 },
      ]
    : [
        { x: cx - d, y: cy, id: 0 },
        { x: cx + d, y: cy, id: 1 },
      ]
async function pinch(cdp, cx, cy, vertical = false) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(cx, cy, 30, vertical) })
  for (let i = 1; i <= 12; i++) {
    await sleep(25)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(cx, cy, 30 + i * 12, vertical) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await sleep(500)
}
async function tap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await sleep(40)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const scale = (page) => page.evaluate(() => window.visualViewport.scale)
const meta = (page) => page.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null)

async function open(ctx, path) {
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(new URL(path, BASE).href, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(800)
  const cdp = await ctx.newCDPSession(page)
  return { page, cdp, errors }
}
const navTap = async (page, cdp, label) => {
  const r = await page.evaluate((l) => {
    const a = [...document.querySelectorAll('.bottom-nav a')].find((x) => x.textContent.trim() === l)
    const b = a.getBoundingClientRect()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }, label)
  await tap(cdp, r.x, r.y)
  await page.waitForTimeout(600)
}

for (const [label, dev] of [['iphone13', devices['iPhone 13']], ['pixel7', devices['Pixel 7']]]) {
  const { defaultBrowserType, ...d } = dev
  const { width: W, height: H } = d.viewport

  // Control: Log zooms before Watch was ever opened
  {
    const ctx = await browser.newContext(d)
    const { page, cdp } = await open(ctx, 'log')
    const original = await meta(page)
    await pinch(cdp, W / 2, H / 2)
    check(`${label}: control — pinch on fresh Log zooms`, (await scale(page)) > 1, `scale=${await scale(page)} meta="${original}"`)
    await ctx.close()
  }

  const ctx = await browser.newContext(d)
  const { page, cdp, errors } = await open(ctx, '')
  const original = await meta(page)
  await navTap(page, cdp, 'Watch')
  await page.waitForSelector('.subject.is-active')
  const m = await meta(page)
  check(`${label}: Watch meta locked`, m === 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover', m)

  const activeId = () => page.evaluate(() => document.querySelector('.subject.is-active').closest('.reel-slide').dataset.subject)
  const startId = await activeId()
  await pinch(cdp, W / 2, H / 2)
  check(`${label}: two-finger pinch on Watch keeps scale 1`, (await scale(page)) === 1, `scale=${await scale(page)}`)
  await pinch(cdp, W / 2, H / 2, true)
  check(`${label}: vertical pinch on Watch keeps scale 1 and does not page`, (await scale(page)) === 1 && (await activeId()) === startId, `scale=${await scale(page)} ${startId}->${await activeId()}`)
  await cdp.send('Input.synthesizePinchGesture', { x: W / 2, y: H / 2, scaleFactor: 2.5, gestureSourceType: 'touch' })
  await sleep(400)
  check(`${label}: synthesized pinch gesture on Watch keeps scale 1 and does not page`, (await scale(page)) === 1 && (await activeId()) === startId, `scale=${await scale(page)} ${startId}->${await activeId()}`)

  await tap(cdp, W / 2, H / 2)
  await sleep(120)
  await tap(cdp, W / 2, H / 2)
  await sleep(600)
  const afterId = await page.evaluate(() => document.querySelector('.subject.is-active').closest('.reel-slide').dataset.subject)
  check(`${label}: double-tap on photo keeps scale 1 and stays on page`, (await scale(page)) === 1 && afterId === startId, `scale=${await scale(page)} ${startId}->${afterId}`)

  const iosGesture = await page.evaluate(() =>
    ['gesturestart', 'gesturechange', 'gestureend'].map((t) => {
      const e = new Event(t, { cancelable: true, bubbles: true })
      document.body.dispatchEvent(e)
      return e.defaultPrevented
    }),
  )
  check(`${label}: iOS gesture* events prevented on Watch`, iosGesture.every(Boolean), JSON.stringify(iosGesture))
  const btnTA = await page.evaluate(() => [...document.querySelectorAll('.watch-root button')].map((b) => getComputedStyle(b).touchAction))
  check(`${label}: Watch buttons touch-action manipulation`, btnTA.length > 0 && btnTA.every((t) => t === 'manipulation'), [...new Set(btnTA)].join(','))
  await page.screenshot({ path: `${OUT}/${label}-watch-after-pinch.png` })

  for (const to of ['Log', 'Places']) {
    await navTap(page, cdp, to)
    const mm = await meta(page)
    const iosAfter = await page.evaluate(() => {
      const e = new Event('gesturestart', { cancelable: true, bubbles: true })
      document.body.dispatchEvent(e)
      return e.defaultPrevented
    })
    check(`${label}: ${to} meta restored exactly, gesture listeners removed`, mm === original && !iosAfter, `"${mm}" gesturePrevented=${iosAfter}`)
    await pinch(cdp, W / 2, H / 2)
    const s = await scale(page)
    check(`${label}: pinch on ${to} after Watch zooms`, s > 1, `scale=${s}`)
    await page.screenshot({ path: `${OUT}/${label}-${to.toLowerCase()}-zoomed.png` })
    await page.evaluate(() => window.scrollTo(0, 0))
    await cdp.send('Emulation.resetPageScaleFactor').catch(() => {})
    await sleep(300)
  }
  check(`${label}: no console/page errors`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// Desktop ctrl+wheel
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const probe = () =>
    new Promise((res) => {
      const f = (e) => res(e.defaultPrevented)
      window.addEventListener('wheel', f, { once: true })
      setTimeout(() => res('no-event'), 1000)
    })
  const { page, errors } = await open(ctx, 'watch')
  await page.mouse.move(720, 450)
  await page.keyboard.down('Control')
  let p = page.evaluate(probe)
  await page.mouse.wheel(0, -100)
  const onWatch = await p
  await page.keyboard.up('Control')
  p = page.evaluate(probe)
  await page.mouse.wheel(0, 100)
  const plainWatch = await p
  check('desktop: ctrl+wheel prevented on Watch, plain wheel not', onWatch === true && plainWatch === false, `ctrl=${onWatch} plain=${plainWatch}`)
  await page.goto(new URL('log', BASE).href)
  await page.waitForTimeout(500)
  await page.mouse.move(720, 450)
  await page.keyboard.down('Control')
  p = page.evaluate(probe)
  await page.mouse.wheel(0, -100)
  const onLog = await p
  await page.keyboard.up('Control')
  check('desktop: ctrl+wheel not prevented on Log', onLog === false, `ctrl=${onLog}`)
  check('desktop: no console/page errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

fs.writeFileSync(`${OUT}/qa-results.json`, JSON.stringify({ base: BASE, results }, null, 2))
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
await browser.close()
process.exit(failed.length ? 1 : 0)
