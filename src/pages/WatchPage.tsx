import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import catalogData from '../data/catalog.json'
import type { CatalogCategory, CatalogItem } from '../data/types'
import { itemImages } from '../data/types'
import { speakEnThenHi } from '../lib/speech'

type Filter = 'all' | CatalogCategory

type FlatSlide = {
  key: string
  item: CatalogItem
  imageUrl: string
  imageIndex: number
  isFirstOfItem: boolean
}

const catalog = catalogData as CatalogItem[]
const AUTO_MS = 10_000
const FADE_MS = 750

export function WatchPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const [active, setActive] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [needsGesture, setNeedsGesture] = useState(false)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const touchRef = useRef(false)
  const cancelSpeech = useRef<(() => void) | null>(null)
  const spokenForItem = useRef<string | null>(null)
  const scrollLock = useRef(false)

  const items = useMemo(() => {
    if (filter === 'all') return catalog
    return catalog.filter((c) => c.category === filter)
  }, [filter])

  const slides: FlatSlide[] = useMemo(() => {
    const out: FlatSlide[] = []
    for (const item of items) {
      const imgs = itemImages(item)
      imgs.forEach((imageUrl, imageIndex) => {
        out.push({
          key: `${item.id}-${imageIndex}`,
          item,
          imageUrl,
          imageIndex,
          isFirstOfItem: imageIndex === 0,
        })
      })
    }
    return out
  }, [items])

  useEffect(() => {
    setActive(0)
    spokenForItem.current = null
    const el = scrollerRef.current
    if (el) el.scrollTop = 0
  }, [filter])

  const current = slides[active]

  const speakCurrent = useCallback(() => {
    if (!current) return
    cancelSpeech.current?.()
    try {
      cancelSpeech.current = speakEnThenHi(current.item.nameEn, current.item.nameHi)
      setNeedsGesture(false)
    } catch {
      setNeedsGesture(true)
    }
  }, [current])

  useEffect(() => {
    if (!current) {
      cancelSpeech.current?.()
      return
    }
    // Speak once per item when entering that item's first image page
    if (!current.isFirstOfItem) return
    if (spokenForItem.current === current.item.id) return
    spokenForItem.current = current.item.id
    const t = window.setTimeout(() => speakCurrent(), 120)
    return () => window.clearTimeout(t)
  }, [current, speakCurrent])

  const goTo = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const el = scrollerRef.current
      if (!el || !slides.length) return
      const next = ((index % slides.length) + slides.length) % slides.length
      const h = el.clientHeight || window.innerHeight
      scrollLock.current = true
      el.scrollTo({ top: next * h, behavior })
      setActive(next)
      window.setTimeout(() => {
        scrollLock.current = false
      }, behavior === 'smooth' ? 450 : 50)
    },
    [slides.length],
  )

  useEffect(() => {
    if (!slides.length || userPaused || touchRef.current) return
    const timer = window.setTimeout(() => goTo(active + 1), AUTO_MS)
    return () => window.clearTimeout(timer)
  }, [active, slides, userPaused, goTo])

  function onScroll() {
    const el = scrollerRef.current
    if (!el || !slides.length || scrollLock.current) return
    const h = el.clientHeight || 1
    const idx = Math.round(el.scrollTop / h)
    const clamped = Math.max(0, Math.min(slides.length - 1, idx))
    if (clamped !== active) setActive(clamped)
  }

  // Prefetch next 1–2 images
  useEffect(() => {
    if (!slides.length) return
    for (let offset = 1; offset <= 2; offset++) {
      const next = slides[(active + offset) % slides.length]
      if (!next?.imageUrl) continue
      const img = new Image()
      img.src = next.imageUrl
    }
  }, [active, slides])

  if (!slides.length) {
    return (
      <main className="page" style={{ color: 'var(--reel-fg)' }}>
        <p>No items for this filter.</p>
      </main>
    )
  }

  return (
    <main className="watch-root">
      <div className="watch-chrome">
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
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: 44, padding: '0.35rem 0.8rem', fontSize: '0.85rem' }}
          onClick={() => setUserPaused((p) => !p)}
        >
          {userPaused ? 'Play' : 'Pause'}
        </button>
      </div>

      <div
        className="reel-scroller"
        ref={scrollerRef}
        onScroll={onScroll}
        onTouchStart={() => {
          touchRef.current = true
          setUserPaused(true)
        }}
        onTouchEnd={() => {
          touchRef.current = false
          window.setTimeout(() => setUserPaused(false), 1800)
        }}
      >
        {slides.map((slide, i) => (
          <section className="reel-slide" key={slide.key}>
            <ImageSlide
              key={slide.key}
              item={slide.item}
              imageUrl={slide.imageUrl}
              active={i === active}
              onReplay={speakCurrent}
              needsGesture={needsGesture && i === active}
            />
          </section>
        ))}
      </div>

      <style>{`
        .watch-root {
          position: relative;
          height: 100dvh;
          background: var(--reel-bg);
          color: var(--reel-fg);
          overflow: hidden;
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
        .reel-scroller {
          height: 100%;
          overflow-y: auto;
          scroll-snap-type: y mandatory;
          scroll-behavior: smooth;
          -webkit-overflow-scrolling: touch;
        }
        .reel-slide {
          height: 100%;
          min-height: 100%;
          scroll-snap-align: start;
          scroll-snap-stop: always;
          position: relative;
        }
      `}</style>
    </main>
  )
}

function ImageSlide({
  item,
  imageUrl,
  active,
  onReplay,
  needsGesture,
}: {
  item: CatalogItem
  imageUrl: string
  active: boolean
  onReplay: () => void
  needsGesture: boolean
}) {
  const [failed, setFailed] = useState(false)

  return (
    <div
      className={`img-slide${active ? ' is-active' : ''}`}
      onClick={onReplay}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onReplay()}
    >
      {!failed ? (
        <img
          src={imageUrl}
          alt={item.nameEn}
          loading={active ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="img-fallback" aria-hidden>
          {item.nameEn.slice(0, 1)}
        </div>
      )}
      <div className="img-labels">
        <h2 className="name-en">{item.nameEn}</h2>
        <p className="name-hi">{item.nameHi}</p>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={(e) => {
            e.stopPropagation()
            onReplay()
          }}
        >
          {needsGesture ? 'Tap to hear' : 'Replay'}
        </button>
      </div>
      <style>{`
        .img-slide {
          height: 100%;
          display: grid;
          place-items: center;
          background: #0a1611;
          cursor: pointer;
          overflow: hidden;
        }
        .img-slide img,
        .img-fallback {
          width: 100%;
          height: 100%;
          object-fit: cover;
          opacity: 0;
          transition: opacity ${FADE_MS}ms ease;
        }
        .img-slide.is-active img,
        .img-slide.is-active .img-fallback {
          opacity: 1;
        }
        .img-fallback {
          display: grid;
          place-items: center;
          font-family: var(--font-display);
          font-size: 30vw;
          color: var(--accent-2);
          background: radial-gradient(circle at 30% 20%, #1d3b2c, #0a1611 70%);
        }
        .img-labels {
          position: absolute;
          left: 0;
          right: 0;
          bottom: calc(var(--nav-h) + 1rem);
          padding: 1rem 1.25rem;
          background: linear-gradient(transparent, rgba(15,31,24,0.92));
          text-align: center;
          opacity: 0;
          transform: translateY(8px);
          transition: opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease;
        }
        .img-slide.is-active .img-labels {
          opacity: 1;
          transform: none;
        }
        .name-en {
          margin: 0;
          font-family: var(--font-display);
          font-size: clamp(2.5rem, 10vw, 4rem);
          line-height: 1;
        }
        .name-hi {
          margin: 0.35rem 0 0.85rem;
          font-size: clamp(1.4rem, 6vw, 2.2rem);
          opacity: 0.92;
        }
      `}</style>
    </div>
  )
}
