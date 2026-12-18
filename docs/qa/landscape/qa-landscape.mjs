// QA for docs/specs/2026-12-18-watch-landscape-no-replay-requirements.md
// usage: node qa-landscape.mjs <base-under-test> <out-dir> [<baseline-base>]
import fs from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] || 'http://localhost:4180/travel-app/'
const OUT = process.argv[3] || '/tmp/ttqa/qa-landscape'
const BASELINE = process.argv[4] || ''
fs.mkdirSync(OUT, { recursive: true })
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const instrument = () => {
  const L = (window.__log = [])
  const t = () => Math.round(performance.now())
  const ss = window.speechSynthesis
  const sp = ss.speak.bind(ss)
  ss.speak = (u) => {
    L.push({ t: t(), ev: 'speak', text: u.text })
    return sp(u)
  }
  const P = AudioBufferSourceNode.prototype
  const st = P.start
  P.start = function (...a) {
    window.__ctx = this.context
    L.push({ t: t(), ev: 'src.start', loop: this.loop, dur: this.buffer?.duration ?? 0 })
    return st.apply(this, a)
  }
}

const browser = await chromium.launch({ channel: 'chrome' })
const mobile = (w, h) => browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const desktop = (w, h) => browser.newContext({ viewport: { width: w, height: h } })

const log = (page) => page.evaluate(() => window.__log)
const clear = (page) => page.evaluate(() => (window.__log.length = 0))
const activeSubject = (page) => page.evaluate(() => document.querySelector('.subject.is-active')?.closest('.reel-slide')?.dataset.subject)
const scrollState = (page) =>
  page.evaluate(() => {
    const sc = document.querySelector('.reel-scroller')
    const slides = [...document.querySelectorAll('.reel-slide')]
    const act = document.querySelector('.subject.is-active')?.closest('.reel-slide')
    return {
      top: sc.scrollTop,
      h: sc.clientHeight,
      idx: slides.indexOf(act),
      slideTop: act?.getBoundingClientRect().top,
    }
  })

async function openWatch(ctx, base = BASE) {
  await ctx.addInitScript(instrument)
  const page = await ctx.newPage()
  if (base === BASE) {
    await page.goto(`${base}watch`, { waitUntil: 'domcontentloaded' })
  } else {
    // Live before this fix can't deep-link /watch; go via the nav.
    await page.goto(base, { waitUntil: 'domcontentloaded' })
    await page.locator('.bottom-nav a', { hasText: 'Watch' }).click()
  }
  await page.waitForSelector('.subject.is-active')
  await page.waitForTimeout(1500)
  return page
}

const layout = (page) =>
  page.evaluate(() => {
    const r = (el) => {
      if (!el) return null
      const b = el.getBoundingClientRect()
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }
    }
    const btns = [...document.querySelectorAll('.watch-chrome button')]
    const subj = document.querySelector('.subject.is-active')
    const nav = document.querySelector('.bottom-nav')
    const en = subj?.querySelector('.name-en')
    const hi = subj?.querySelector('.name-hi')
    return {
      chips: [...document.querySelectorAll('.watch-chrome .chip')].map(r),
      pause: r(btns.find((b) => /^(Pause|Play)$/.test(b.textContent.trim()))),
      sound: r(document.querySelector('.watch-chrome [aria-label^="Sound"]')),
      nav: nav && getComputedStyle(nav).display !== 'none' ? r(nav) : null,
      enX: r(en)?.x,
      enW: r(en)?.w,
      enFont: en && getComputedStyle(en).fontSize,
      hiFont: hi && getComputedStyle(hi).fontSize,
      dots: r(subj?.querySelector('.photo-dots')),
      labelAlign: subj && getComputedStyle(subj.querySelector('.img-labels')).textAlign,
    }
  })

const photoFit = (page) =>
  page.evaluate(() => {
    const ph = document.querySelector('.subject.is-active .photo.is-on')
    const fg = ph?.querySelector('.photo-fg')
    const bg = ph?.querySelector('.photo-bg')
    if (!fg || !fg.naturalWidth) return null
    const box = fg.getBoundingClientRect()
    const s = Math.min(box.width / fg.naturalWidth, box.height / fg.naturalHeight)
    const rw = fg.naturalWidth * s
    const rh = fg.naturalHeight * s
    return {
      fit: getComputedStyle(fg).objectFit,
      boxW: box.width,
      boxH: box.height,
      rw: Math.round(rw),
      rh: Math.round(rh),
      fillsHeight: Math.abs(rh - box.height) < 2,
      sideGap: Math.round((box.width - rw) / 2),
      bgBlur: bg ? getComputedStyle(bg).filter : '',
      vw: innerWidth,
      vh: innerHeight,
    }
  })

// ---------- 1. Fresh visit: no Replay, Tap to hear unlock, tap photo doesn't replay ----------
{
  const ctx = await mobile(390, 844)
  const page = await openWatch(ctx)
  const replayCount = await page.getByText('Replay', { exact: false }).count()
  check('fresh: no "Replay" text anywhere on Watch', replayCount === 0, `${replayCount} matches`)
  const tap = page.locator('.subject.is-active .tap-to-hear')
  check('fresh: "Tap to hear" shown while audio blocked', (await tap.count()) === 1 && (await tap.isVisible()))
  await page.screenshot({ path: `${OUT}/watch-390x844-fresh-tap-to-hear.png` })
  await page.getByRole('button', { name: 'Pause' }).click()
  await clear(page)
  await tap.click()
  await page.waitForTimeout(7000)
  let L = await log(page)
  const speaks = L.filter((e) => e.ev === 'speak').map((e) => e.text)
  const loop = L.find((e) => e.ev === 'src.start' && e.loop)
  check('unlock: voiceover EN then HI', speaks[0] === 'Lion' && speaks[1] === 'शेर', speaks.join(' → '))
  check('unlock: animal sound loops after voiceover', !!loop, loop ? `${loop.dur.toFixed(2)}s loop` : 'none')
  check('unlock: "Tap to hear" disappears', (await page.locator('.tap-to-hear').count()) === 0)
  check('after unlock: still no Replay button', (await page.getByText('Replay').count()) === 0)
  await clear(page)
  await page.touchscreen.tap(195, 420)
  await page.mouse.click(195, 420)
  await page.waitForTimeout(2500)
  L = await log(page)
  check('tap on photo does not replay speech', !L.some((e) => e.ev === 'speak'), JSON.stringify(L.map((e) => e.text || e.ev)))
  check('subject element is not a button', (await page.locator('.subject.is-active[role="button"]').count()) === 0)
  await page.getByRole('button', { name: 'Play' }).click()
  await clear(page)
  await page.evaluate(() => {
    const sc = document.querySelector('.reel-scroller')
    sc.scrollTo({ top: sc.scrollTop + sc.clientHeight, behavior: 'instant' })
  })
  await page.waitForTimeout(2500)
  L = await log(page)
  check('next subject voiceover plays automatically', L.some((e) => e.ev === 'speak' && e.text === 'Tiger'), (await activeSubject(page)) ?? '')
  await ctx.close()
}

// ---------- 2. Portrait + desktop parity ----------
const parity = {}
for (const [w, h, kind] of [
  [390, 844, 'm'],
  [360, 800, 'm'],
  [1440, 900, 'd'],
]) {
  for (const [label, base] of [['new', BASE], ...(BASELINE ? [['live', BASELINE]] : [])]) {
    const ctx = kind === 'm' ? await mobile(w, h) : await desktop(w, h)
    const page = await openWatch(ctx, base)
    await page.getByRole('button', { name: 'Pause' }).click()
    await page.waitForTimeout(1200)
    parity[`${label}-${w}x${h}`] = await layout(page)
    await page.screenshot({ path: `${OUT}/${label === 'live' ? 'baseline-live-' : ''}watch-${w}x${h}.png` })
    await ctx.close()
  }
  const n = parity[`new-${w}x${h}`]
  check(`${w}x${h}: bottom nav visible`, !!n.nav, JSON.stringify(n.nav))
  check(`${w}x${h}: labels centered (portrait/desktop layout)`, n.labelAlign === 'center')
  if (BASELINE) {
    const o = parity[`live-${w}x${h}`]
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    check(`${w}x${h}: chips identical to live`, same(n.chips, o.chips))
    check(`${w}x${h}: pause + sound identical to live`, same(n.pause, o.pause) && same(n.sound, o.sound), `${JSON.stringify([n.pause, n.sound])} vs ${JSON.stringify([o.pause, o.sound])}`)
    check(`${w}x${h}: nav identical to live`, same(n.nav, o.nav))
    check(`${w}x${h}: name styles identical to live`, n.enFont === o.enFont && n.hiFont === o.hiFont && n.enX === o.enX, `${n.enFont}/${n.hiFont} vs ${o.enFont}/${o.hiFont}`)
    check(`${w}x${h}: photo dots identical to live`, same(n.dots, o.dots))
  }
}

// ---------- 3. Landscape phones ----------
for (const [w, h] of [
  [844, 390],
  [800, 360],
]) {
  const ctx = await mobile(w, h)
  const page = await openWatch(ctx)
  const L0 = await layout(page)
  check(`${w}x${h}: bottom nav hidden`, L0.nav === null)
  const ctrl = [...L0.chips, L0.pause, L0.sound]
  const centers = ctrl.map((b) => b.y + b.h / 2)
  const rowH = Math.max(...ctrl.map((b) => b.y + b.h)) - Math.min(...ctrl.map((b) => b.y))
  check(`${w}x${h}: controls in one slim row`, Math.max(...centers) - Math.min(...centers) <= 2 && rowH <= 44, `row height ${rowH}px`)
  const overlap = ctrl.some((a, i) => ctrl.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w))
  check(`${w}x${h}: controls don't overlap`, !overlap)
  const fit = await photoFit(page)
  check(`${w}x${h}: photo contained`, fit?.fit === 'contain' && fit.rw <= fit.boxW + 1 && fit.rh <= fit.boxH + 1, JSON.stringify(fit))
  check(`${w}x${h}: photo full height, centered, blurred sides`, fit?.fillsHeight && fit.boxH === h && fit.sideGap > 0 && /blur/.test(fit.bgBlur), `rendered ${fit?.rw}x${fit?.rh}, side gap ${fit?.sideGap}px`)
  const lab = await page.evaluate(() => {
    const el = document.querySelector('.subject.is-active .img-labels')
    const b = el.getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height, op: getComputedStyle(el).opacity, align: getComputedStyle(el).textAlign }
  })
  const area = (lab.w * lab.h) / (w * h)
  check(`${w}x${h}: labels compact bottom-left`, lab.x < w * 0.05 && lab.y + lab.h > h - 40 && lab.x + lab.w < w * 0.5 && lab.align === 'left', `box ${Math.round(lab.w)}x${Math.round(lab.h)} at ${Math.round(lab.x)},${Math.round(lab.y)}`)
  check(`${w}x${h}: labels cover little of the photo`, area < 0.15, `${(area * 100).toFixed(1)}% of screen`)
  await page.screenshot({ path: `${OUT}/watch-${w}x${h}.png` })

  const op = () => page.evaluate(() => getComputedStyle(document.querySelector('.watch-chrome')).opacity)
  check(`${w}x${h}: controls visible at start`, (await op()) === '1')
  await page.waitForTimeout(3200)
  check(`${w}x${h}: controls auto-hide after ~3s`, (await op()) === '0')
  check(`${w}x${h}: labels stay visible while controls hidden`, (await page.evaluate(() => getComputedStyle(document.querySelector('.subject.is-active .img-labels')).opacity)) === '1')
  const hiddenClick = await page.evaluate(() => getComputedStyle(document.querySelector('.watch-chrome .chip')).pointerEvents)
  check(`${w}x${h}: hidden controls aren't tappable`, hiddenClick === 'none')
  await page.screenshot({ path: `${OUT}/watch-${w}x${h}-controls-hidden.png` })
  await clear(page)
  await page.touchscreen.tap(w / 2, h / 2)
  await page.waitForTimeout(600)
  check(`${w}x${h}: tap brings controls back`, (await op()) === '1')
  const Lt = await log(page)
  check(`${w}x${h}: reveal tap doesn't replay speech`, !Lt.some((e) => e.ev === 'speak'))
  await page.getByRole('button', { name: 'Birds' }).click()
  await page.waitForTimeout(800)
  check(`${w}x${h}: chips usable after reveal`, (await page.locator('.chip.active').textContent()) === 'Birds')
  await page.waitForTimeout(3300)
  check(`${w}x${h}: controls hide again after next 3s idle`, (await op()) === '0')
  // Vertical swipe moves one subject and lands exactly.
  const before = await scrollState(page)
  await page.evaluate(() => {
    const sc = document.querySelector('.reel-scroller')
    sc.scrollBy({ top: sc.clientHeight * 0.6, behavior: 'instant' })
  })
  await page.waitForTimeout(1200)
  const after = await scrollState(page)
  check(`${w}x${h}: swipe moves to next subject and snaps`, after.idx === before.idx + 1 && Math.abs(after.top - after.idx * after.h) <= 1, JSON.stringify({ before, after }))
  await ctx.close()
}

// ---------- 4. Rotation mid-page ----------
{
  const ctx = await mobile(390, 844)
  const page = await openWatch(ctx)
  await page.locator('.tap-to-hear').click()
  await page.evaluate(() => {
    const sc = document.querySelector('.reel-scroller')
    sc.scrollTo({ top: sc.clientHeight * 2, behavior: 'instant' })
  })
  await page.waitForTimeout(500)
  const s0 = await activeSubject(page)
  const tArrive = Date.now()
  const st0 = await scrollState(page)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/rotate-1-portrait.png` })
  const photo0 = await page.evaluate(() => document.querySelector('.subject.is-active .photo.is-on')?.dataset.photo)

  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(700)
  const s1 = await activeSubject(page)
  const st1 = await scrollState(page)
  const photo1 = await page.evaluate(() => document.querySelector('.subject.is-active .photo.is-on')?.dataset.photo)
  check('rotate → landscape: same subject', s1 === s0, `${s0} → ${s1}`)
  check('rotate → landscape: same photo', photo1 === photo0, `${photo0} → ${photo1}`)
  check('rotate → landscape: snapped exactly', st1.idx === st0.idx && Math.abs(st1.top - st1.idx * st1.h) <= 1 && Math.abs(st1.slideTop) <= 1, JSON.stringify(st1))
  check('rotate → landscape: nav hidden', (await layout(page)).nav === null)
  await page.screenshot({ path: `${OUT}/rotate-2-landscape.png` })

  await page.waitForTimeout(1500)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(700)
  const s2 = await activeSubject(page)
  const st2 = await scrollState(page)
  check('rotate → portrait: same subject', s2 === s0, `${s0} → ${s2}`)
  check('rotate → portrait: snapped exactly', st2.idx === st0.idx && Math.abs(st2.top - st2.idx * st2.h) <= 1 && Math.abs(st2.slideTop) <= 1, JSON.stringify(st2))
  check('rotate → portrait: nav back', (await layout(page)).nav !== null)
  check('rotate → portrait: controls visible', (await page.evaluate(() => getComputedStyle(document.querySelector('.watch-chrome')).opacity)) === '1')
  await page.screenshot({ path: `${OUT}/rotate-3-portrait.png` })

  // Timing: auto-advance still fires ~10s after arriving on the page.
  let tNext = 0
  while (Date.now() - tArrive < 14000) {
    if ((await activeSubject(page)) !== s0) {
      tNext = Date.now()
      break
    }
    await page.waitForTimeout(100)
  }
  const elapsed = tNext ? tNext - tArrive : -1
  check('rotation keeps the 10s auto-advance timing', elapsed > 9000 && elapsed < 11000, `${elapsed}ms`)
  await page.waitForTimeout(1200)
  const st3 = await scrollState(page)
  check('auto-advance after rotation lands exactly on next subject', st3.idx === st0.idx + 1 && Math.abs(st3.top - st3.idx * st3.h) <= 1, JSON.stringify(st3))
  await ctx.close()
}

// ---------- 5. Deep links + reloads ----------
{
  const ctx = await mobile(390, 844)
  const page = await ctx.newPage()
  const expect = {
    watch: async () => (await page.locator('.subject.is-active').count()) === 1,
    places: async () => /Places/i.test((await page.locator('h1').first().textContent({ timeout: 5000 }).catch(() => '')) || ''),
    log: async () => (await page.locator('h1.brand').count()) > 0 && (await page.locator('.bottom-nav a.active').textContent()) === 'Log',
  }
  for (const route of ['watch', 'places', 'log']) {
    const resp = await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    const okOpen = (await expect[route]()) && !/github pages|file not found/i.test(await page.content())
    check(`direct open /${route} renders app`, okOpen, `HTTP ${resp.status()}, url ${new URL(page.url()).pathname}`)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    check(`reload /${route} renders app`, (await expect[route]()) && new URL(page.url()).pathname.endsWith(`/${route}`), new URL(page.url()).pathname)
  }
  await ctx.close()
}

await browser.close()
fs.writeFileSync(`${OUT}/qa-results.json`, JSON.stringify({ base: BASE, results, parity }, null, 2))
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
