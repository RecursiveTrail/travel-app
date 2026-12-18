import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react'
import catalogData from '../data/catalog.json'
import type { CatalogCategory, CatalogItem } from '../data/types'
import { backdropSrc, itemImages } from '../data/types'
import { useSoundSetting, useSubjectAudio } from '../lib/useSubjectAudio'
import { useNoZoom } from '../lib/useNoZoom'
import { useWakeLock } from '../lib/useWakeLock'

type Filter = 'all' | CatalogCategory

const catalog = catalogData as CatalogItem[]
const AUTO_MS = 10_000
const FADE_MS = 600
const CHROME_HIDE_MS = 3000
const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 500px)'
const PAGE_MS = 280
const TAP_PX = 10
const SWIPE_PX = 40
const FLICK_PX_PER_MS = 0.5
const WHEEL_PX = 30
const WHEEL_GAP_MS = 200

type Drag = { id: number; x: number; y: number; t: number; dy: number; on: boolean }

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export function WatchPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const [active, setActive] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [moving, setMoving] = useState(false)
  const [soundOn, toggleSound] = useSoundSetting()
  const landscape = useMediaQuery(LANDSCAPE_PHONE)
  useWakeLock(!userPaused)
  useNoZoom()
  const [chromeHidden, setChromeHidden] = useState(false)
  const [chromeWake, setChromeWake] = useState(0)
  const [wasLandscape, setWasLandscape] = useState(landscape)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const activeRef = useRef(active)
  const anim = useRef<{ target: number; timer: number } | null>(null)
  const drag = useRef<Drag | null>(null)
  const suppressClickUntil = useRef(0)
  const wheel = useRef({ last: -Infinity, sum: 0, fired: false })

  if (landscape !== wasLandscape) {
    setWasLandscape(landscape)
    setChromeHidden(false)
  }

  useEffect(() => {
    activeRef.current = active
  }, [active])

  const wakeChrome = useCallback(() => {
    setChromeHidden(false)
    setChromeWake((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!landscape || chromeHidden) return
    const t = window.setTimeout(() => setChromeHidden(true), CHROME_HIDE_MS)
    return () => window.clearTimeout(t)
  }, [landscape, chromeHidden, chromeWake])

  const items = useMemo(() => {
    if (filter === 'all') return catalog
    return catalog.filter((c) => c.category === filter)
  }, [filter])

  const setTrack = useCallback((y: string, animate: boolean) => {
    const el = trackRef.current
    if (!el) return
    el.style.transition = animate ? `transform ${PAGE_MS}ms cubic-bezier(0.22, 0.8, 0.3, 1)` : 'none'
    el.style.transform = `translate3d(0, ${y}, 0)`
  }, [])

  // The track is shifted by one page while a page change animates; committing `active` re-centres it with no transition.
  useLayoutEffect(() => {
    setTrack('0px', false)
  }, [active, items, setTrack])

  const finishPage = useCallback(() => {
    const a = anim.current
    if (!a) return
    window.clearTimeout(a.timer)
    anim.current = null
    activeRef.current = a.target
    setActive(a.target)
    setMoving(false)
  }, [])

  const page = useCallback(
    (dir: 1 | -1) => {
      const n = items.length
      if (n < 2) return
      finishPage()
      const target = (((activeRef.current + dir) % n) + n) % n
      setMoving(true)
      setTrack(dir > 0 ? '-100%' : '100%', true)
      anim.current = { target, timer: window.setTimeout(finishPage, PAGE_MS + 20) }
    },
    [items.length, finishPage, setTrack],
  )

  function chooseFilter(next: Filter) {
    if (next === filter) return
    if (anim.current) {
      window.clearTimeout(anim.current.timer)
      anim.current = null
    }
    drag.current = null
    activeRef.current = 0
    setFilter(next)
    setActive(0)
    setMoving(false)
  }

  useEffect(() => () => window.clearTimeout(anim.current?.timer), [])

  const current = items[active]
  const { needsGesture, replay: unlockAudio } = useSubjectAudio(
    current,
    items.length > 1 ? items[(active + 1) % items.length] : undefined,
    soundOn,
  )

  useEffect(() => {
    if (!items.length || userPaused || moving) return
    const timer = window.setTimeout(() => page(1), AUTO_MS)
    return () => window.clearTimeout(timer)
  }, [active, items, userPaused, moving, page])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.key === 'ArrowDown') page(1)
      else if (e.key === 'ArrowUp') page(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [page])

  useEffect(() => {
    const html = document.documentElement
    const prev = html.style.overscrollBehavior
    html.style.overscrollBehavior = 'none'
    return () => {
      html.style.overscrollBehavior = prev
    }
  }, [])

  function onPointerDown(e: ReactPointerEvent) {
    wakeChrome()
    if (e.pointerType !== 'mouse' && !e.isPrimary) {
      // A second finger means a pinch, not a swipe.
      const d = drag.current
      drag.current = null
      if (d?.on) {
        suppressClickUntil.current = e.timeStamp + 500
        setTrack('0px', true)
        setMoving(false)
      }
      return
    }
    if (e.pointerType === 'mouse' || items.length < 2) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dy: 0, on: false }
  }

  function onPointerMove(e: ReactPointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.on) {
      if (Math.hypot(dx, dy) < TAP_PX) return
      if (Math.abs(dx) > Math.abs(dy)) {
        drag.current = null
        return
      }
      d.on = true
      finishPage()
      setMoving(true)
    }
    d.dy = dy
    setTrack(`${dy}px`, false)
  }

  function onPointerUp(e: ReactPointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (!d.on) return
    suppressClickUntil.current = e.timeStamp + 500
    const dy = e.clientY - d.y
    const speed = dy / Math.max(1, e.timeStamp - d.t)
    if (dy <= -SWIPE_PX || speed <= -FLICK_PX_PER_MS) page(1)
    else if (dy >= SWIPE_PX || speed >= FLICK_PX_PER_MS) page(-1)
    else {
      setTrack('0px', true)
      setMoving(false)
    }
  }

  function onPointerCancel(e: ReactPointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (!d.on) return
    setTrack('0px', true)
    setMoving(false)
  }

  function onWheel(e: ReactWheelEvent) {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
    const w = wheel.current
    if (e.timeStamp - w.last > WHEEL_GAP_MS) {
      w.sum = 0
      w.fired = false
    }
    w.last = e.timeStamp
    if (w.fired) return
    w.sum += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY
    if (Math.abs(w.sum) < WHEEL_PX) return
    w.fired = true
    page(w.sum > 0 ? 1 : -1)
  }

  if (!items.length) {
    return (
      <main className="page" style={{ color: 'var(--reel-fg)' }}>
        <p>No items for this filter.</p>
      </main>
    )
  }

  return (
    <main
      className="watch-root"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
      onClickCapture={(e) => {
        if (e.timeStamp < suppressClickUntil.current) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
    >
      <div className={`watch-chrome${landscape && chromeHidden ? ' is-hidden' : ''}`}>
        <div className="chip-row">
          {([
            ['all', 'All'],
            ['animal', 'Animals'],
            ['bird', 'Birds'],
            ['fruit', 'Fruits'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip${filter === id ? ' active' : ''}`}
              onClick={() => chooseFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="watch-ctrls">
          <button
            type="button"
            className="btn btn-ghost watch-pause"
            onClick={() => setUserPaused((p) => !p)}
          >
            {userPaused ? 'Play' : 'Pause'}
          </button>
          <button
            type="button"
            className="btn btn-ghost watch-sound"
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Sound on' : 'Sound off'}
            title={soundOn ? 'Sound on' : 'Sound off'}
            onClick={toggleSound}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
              {soundOn ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 6 6M22 9l-6 6" />}
            </svg>
          </button>
        </div>
      </div>

      <div className="reel-track" ref={trackRef}>
        {items.map((item, i) => {
          const n = items.length
          let rel = (((i - active) % n) + n) % n
          if (rel > n / 2) rel -= n
          if (Math.abs(rel) > 2) return null
          return (
            <section
              className="reel-slide"
              key={`${filter}-${item.id}`}
              data-subject={item.id}
              style={{ transform: `translate3d(0, ${rel * 100}%, 0)` }}
              aria-hidden={rel !== 0}
            >
              <SubjectSlide
                item={item}
                active={rel === 0}
                near={Math.abs(rel) === 1}
                paused={userPaused}
                onUnlock={unlockAudio}
                needsGesture={needsGesture && rel === 0}
              />
            </section>
          )
        })}
      </div>

      <style>{`
        .watch-root {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100%;
          height: 100dvh;
          background: var(--reel-bg);
          color: var(--reel-fg);
          overflow: hidden;
          touch-action: none;
          overscroll-behavior: none;
          -webkit-user-select: none;
          user-select: none;
          -webkit-touch-callout: none;
        }
        .watch-root button {
          touch-action: manipulation;
        }
        .bottom-nav.reels-nav {
          touch-action: none;
        }
        .watch-ctrls {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.4rem;
          flex-shrink: 0;
        }
        .watch-pause {
          min-height: 44px;
          padding: 0.35rem 0.8rem;
          font-size: 0.85rem;
        }
        .watch-sound {
          min-height: 44px;
          min-width: 44px;
          padding: 0.35rem 0.6rem;
        }
        .watch-chrome {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          z-index: 5;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.5rem;
          padding: calc(0.6rem + env(safe-area-inset-top, 0px)) 0.75rem 0.5rem;
          background: linear-gradient(180deg, rgba(15,31,24,0.85), transparent);
          pointer-events: none;
        }
        .watch-chrome .chip-row,
        .watch-chrome .btn {
          pointer-events: auto;
        }
        .reel-track {
          position: absolute;
          inset: 0;
          will-change: transform;
        }
        .reel-slide {
          position: absolute;
          inset: 0;
          overflow: hidden;
        }
        @media ${LANDSCAPE_PHONE} {
          .watch-root {
            width: 100dvw;
          }
          .watch-chrome {
            align-items: center;
            flex-wrap: nowrap;
            padding: calc(0.35rem + env(safe-area-inset-top, 0px))
              calc(0.6rem + env(safe-area-inset-right, 0px)) 0.9rem
              calc(0.6rem + env(safe-area-inset-left, 0px));
            background: linear-gradient(180deg, rgba(15,31,24,0.7), transparent);
            transition: opacity 400ms ease;
          }
          .watch-chrome.is-hidden {
            opacity: 0;
          }
          .watch-chrome.is-hidden .chip-row,
          .watch-chrome.is-hidden .btn {
            pointer-events: none;
          }
          .watch-chrome .chip-row {
            flex-wrap: nowrap;
            gap: 0.35rem;
          }
          .watch-chrome .chip {
            min-height: 34px;
            padding: 0.2rem 0.7rem;
            font-size: 0.85rem;
          }
          .watch-ctrls {
            flex-direction: row;
            align-items: center;
          }
          .watch-pause,
          .watch-sound {
            min-height: 34px;
            min-width: 34px;
            padding: 0.2rem 0.6rem;
          }
        }
      `}</style>
    </main>
  )
}

function SubjectSlide({
  item,
  active,
  near,
  paused,
  onUnlock,
  needsGesture,
}: {
  item: CatalogItem
  active: boolean
  near: boolean
  paused: boolean
  onUnlock: () => void
  needsGesture: boolean
}) {
  const photos = useMemo(() => itemImages(item), [item])
  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set())
  const [step, setStep] = useState(0)
  const [prevIdx, setPrevIdx] = useState<number | null>(null)
  const [wasActive, setWasActive] = useState(active)

  if (active !== wasActive) {
    setWasActive(active)
    setStep(0)
    setPrevIdx(null)
  }

  const usable = photos.map((_, i) => i).filter((i) => !failed.has(i))
  const shownIdx = usable.length ? usable[step % usable.length] : null

  useEffect(() => {
    if (!active || paused || usable.length < 2 || step >= usable.length - 1) return
    const t = window.setTimeout(() => {
      setPrevIdx(shownIdx)
      setStep((s) => s + 1)
    }, AUTO_MS / usable.length)
    return () => window.clearTimeout(t)
  }, [active, paused, step, usable.length, shownIdx])

  const markFailed = (i: number) =>
    setFailed((prev) => {
      if (prev.has(i)) return prev
      const next = new Set(prev)
      next.add(i)
      return next
    })

  // Inactive slides only mount the first photo; the active one mounts all so the next fades in loaded.
  const mounted = active ? usable : usable.slice(0, 1)

  return (
    <div className={`subject${active ? ' is-active' : ''}`} aria-label={`${item.nameEn}, ${item.nameHi}`}>
      {mounted.map((i) => {
        const photo = photos[i]
        const on = i === shownIdx
        const was = i === prevIdx && !on
        return (
          <div key={photo.src} className={`photo${on ? ' is-on' : ''}${was ? ' was-on' : ''}`} data-photo={i}>
            <img className="photo-bg" src={backdropSrc(photo.src)} alt="" aria-hidden loading={active || near ? 'eager' : 'lazy'} referrerPolicy="no-referrer" />
            <img
              className="photo-fg"
              src={photo.src}
              alt={item.nameEn}
              width={photo.w}
              height={photo.h}
              style={photo.focus ? { objectPosition: photo.focus } : undefined}
              loading={active || near ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => markFailed(i)}
            />
          </div>
        )
      })}
      {shownIdx === null ? (
        <div className="img-fallback" aria-hidden>
          {item.nameEn.slice(0, 1)}
        </div>
      ) : null}
      {active && usable.length > 1 ? (
        <div className="photo-dots" aria-hidden>
          {usable.map((i, n) => (
            <span key={i} className={n === step % usable.length ? 'on' : undefined} />
          ))}
        </div>
      ) : null}
      <div className="img-labels">
        <h2 className="name-en">{item.nameEn}</h2>
        <p className="name-hi">{item.nameHi}</p>
        {needsGesture ? (
          <button type="button" className="btn btn-ghost tap-to-hear" onClick={onUnlock}>
            Tap to hear
          </button>
        ) : null}
      </div>
      <style>{`
        .subject {
          position: absolute;
          inset: 0;
          overflow: hidden;
          background: var(--reel-bg);
        }
        .photo {
          position: absolute;
          inset: 0;
          opacity: 0;
          transition: opacity ${FADE_MS}ms ease;
        }
        .photo.is-on {
          opacity: 1;
        }
        .photo-bg,
        .photo-fg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          max-width: none;
        }
        .photo-bg {
          object-fit: cover;
          filter: blur(24px) brightness(0.5);
          transform: scale(1.15);
        }
        .photo-fg {
          object-fit: contain;
          object-position: center;
        }
        .subject.is-active .photo.is-on .photo-fg,
        .subject.is-active .photo.was-on .photo-fg {
          animation: fg-in 900ms ease-out both;
        }
        .subject.is-active .photo.is-on .photo-bg,
        .subject.is-active .photo.was-on .photo-bg {
          animation: bg-drift ${AUTO_MS}ms linear both;
        }
        @keyframes fg-in {
          from { transform: scale(0.94); }
          to { transform: scale(1); }
        }
        @keyframes bg-drift {
          from { transform: scale(1.15) translate(0, 0); }
          to { transform: scale(1.35) translate(-3%, -2%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .subject.is-active .photo .photo-fg,
          .subject.is-active .photo .photo-bg {
            animation: none;
          }
        }
        .img-fallback {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          font-family: var(--font-display);
          font-size: 30vw;
          color: var(--accent-2);
          background: radial-gradient(circle at 30% 20%, #1d3b2c, #0a1611 70%);
        }
        .photo-dots {
          position: absolute;
          left: 0;
          right: 0;
          top: calc(4.4rem + env(safe-area-inset-top, 0px));
          z-index: 2;
          display: flex;
          justify-content: center;
          gap: 6px;
          pointer-events: none;
        }
        .photo-dots span {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: rgba(247, 255, 249, 0.4);
          transition: background ${FADE_MS}ms ease, transform ${FADE_MS}ms ease;
        }
        .photo-dots span.on {
          background: var(--accent-2);
          transform: scale(1.3);
        }
        .img-labels {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 2;
          padding: 2.5rem 1.25rem calc(var(--nav-h) + var(--safe-bottom) + 0.9rem);
          background: linear-gradient(transparent, rgba(15,31,24,0.88) 55%);
          text-align: center;
          opacity: 0;
          transform: translateY(8px);
          transition: opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease;
        }
        .subject.is-active .img-labels {
          opacity: 1;
          transform: none;
        }
        .name-en {
          margin: 0;
          font-family: var(--font-display);
          font-size: clamp(2.2rem, 9vw, 3.6rem);
          line-height: 1;
          text-shadow: 0 2px 12px rgba(0,0,0,0.45);
        }
        .name-hi {
          margin: 0.3rem 0 0.7rem;
          font-size: clamp(1.3rem, 5.5vw, 2rem);
          opacity: 0.95;
          text-shadow: 0 2px 10px rgba(0,0,0,0.45);
        }
        @media ${LANDSCAPE_PHONE} {
          .photo-dots {
            top: auto;
            left: auto;
            right: calc(0.9rem + env(safe-area-inset-right, 0px));
            bottom: calc(0.9rem + env(safe-area-inset-bottom, 0px));
          }
          .img-labels {
            left: calc(0.6rem + env(safe-area-inset-left, 0px));
            right: auto;
            bottom: calc(0.6rem + env(safe-area-inset-bottom, 0px));
            max-width: 45%;
            padding: 0.4rem 0.75rem 0.45rem;
            border-radius: 12px;
            background: rgba(15,31,24,0.62);
            text-align: left;
          }
          .name-en {
            font-size: 1.6rem;
          }
          .name-hi {
            margin: 0.1rem 0 0;
            font-size: 1.05rem;
          }
          .tap-to-hear {
            min-height: 34px;
            margin-top: 0.35rem;
            padding: 0.2rem 0.7rem;
            font-size: 0.85rem;
          }
        }
      `}</style>
    </div>
  )
}
