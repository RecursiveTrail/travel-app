import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import catalogData from '../data/catalog.json'
import type { CatalogCategory, CatalogItem } from '../data/types'
import { speakEnThenHi } from '../lib/speech'

type Filter = 'all' | CatalogCategory
type SlideKind = 'image' | 'video'

type FlatSlide = {
  key: string
  item: CatalogItem
  kind: SlideKind
}

const catalog = catalogData as CatalogItem[]
const AUTO_A_MS = 4000
const AUTO_B_MS = 8000

export function WatchPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const [active, setActive] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [needsGesture, setNeedsGesture] = useState(false)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const touchRef = useRef(false)
  const cancelSpeech = useRef<(() => void) | null>(null)
  const spokenFor = useRef<string | null>(null)
  const scrollLock = useRef(false)

  const items = useMemo(() => {
    if (filter === 'all') return catalog
    return catalog.filter((c) => c.category === filter)
  }, [filter])

  const slides: FlatSlide[] = useMemo(() => {
    const out: FlatSlide[] = []
    for (const item of items) {
      out.push({ key: `${item.id}-a`, item, kind: 'image' })
      out.push({ key: `${item.id}-b`, item, kind: 'video' })
    }
    return out
  }, [items])

  useEffect(() => {
    setActive(0)
    spokenFor.current = null
    const el = scrollerRef.current
    if (el) el.scrollTop = 0
  }, [filter])

  const current = slides[active]

  const speakCurrent = useCallback(() => {
    if (!current || current.kind !== 'image') return
    cancelSpeech.current?.()
    try {
      cancelSpeech.current = speakEnThenHi(current.item.nameEn, current.item.nameHi)
      setNeedsGesture(false)
    } catch {
      setNeedsGesture(true)
    }
  }, [current])

  useEffect(() => {
    if (!current || current.kind !== 'image') {
      cancelSpeech.current?.()
      return
    }
    if (spokenFor.current === current.key) return
    spokenFor.current = current.key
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
    const slide = slides[active]
    if (!slide) return
    const ms = slide.kind === 'image' ? AUTO_A_MS : AUTO_B_MS
    const timer = window.setTimeout(() => goTo(active + 1), ms)
    return () => window.clearTimeout(timer)
  }, [active, slides, userPaused, goTo])

  function onScroll() {
    const el = scrollerRef.current
    if (!el || !slides.length || scrollLock.current) return
    const h = el.clientHeight || 1
    const idx = Math.round(el.scrollTop / h)
    const clamped = Math.max(0, Math.min(slides.length - 1, idx))
    if (clamped !== active) setActive(clamped)

    // Endless: at last slide, after idle jump to first (and vice versa via auto)
    if (clamped === slides.length - 1 && el.scrollTop > (slides.length - 1) * h - 2) {
      // stay; auto-advance wraps via goTo
    }
  }

  useEffect(() => {
    const next = slides[(active + 1) % Math.max(slides.length, 1)]
    if (!next) return
    const img = new Image()
    img.src = next.item.imageUrl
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
        {slides.map((slide, i) => {
          const near = Math.abs(i - active) <= 1
          return (
            <section className="reel-slide" key={slide.key} data-kind={slide.kind}>
              {slide.kind === 'image' ? (
                <ImageSlide
                  item={slide.item}
                  active={i === active}
                  onReplay={speakCurrent}
                  needsGesture={needsGesture && i === active}
                />
              ) : (
                <VideoSlide item={slide.item} mount={near && i === active} />
              )}
            </section>
          )
        })}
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
  active,
  onReplay,
  needsGesture,
}: {
  item: CatalogItem
  active: boolean
  onReplay: () => void
  needsGesture: boolean
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="img-slide" onClick={onReplay} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onReplay()}>
      {!failed ? (
        <img
          src={item.imageUrl}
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
        <button type="button" className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); onReplay() }}>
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
          animation: fadeIn 0.45s ease;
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
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: none; }
        }
      `}</style>
    </div>
  )
}

function VideoSlide({ item, mount }: { item: CatalogItem; mount: boolean }) {
  const [playing, setPlaying] = useState(false)
  const src = `https://www.youtube-nocookie.com/embed/${item.youtubeId}?playsinline=1&rel=0&modestbranding=1`

  useEffect(() => {
    if (!mount) setPlaying(false)
  }, [mount])

  return (
    <div className="vid-slide">
      {mount && playing ? (
        <iframe
          title={item.youtubeTitle || item.nameEn}
          src={`${src}&autoplay=1&mute=1`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button type="button" className="yt-fallback" onClick={() => setPlaying(true)}>
          <img
            src={`https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          <span className="play-big">▶</span>
          <span className="yt-caption">{item.nameEn}</span>
        </button>
      )}
      <style>{`
        .vid-slide {
          height: 100%;
          background: #000;
          display: grid;
        }
        .vid-slide iframe {
          width: 100%;
          height: 100%;
          border: 0;
        }
        .yt-fallback {
          position: relative;
          border: 0;
          padding: 0;
          margin: 0;
          background: #000;
          color: #fff;
          cursor: pointer;
          min-height: 100%;
          width: 100%;
        }
        .yt-fallback img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          opacity: 0.85;
        }
        .play-big {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          font-size: 4rem;
          text-shadow: 0 4px 20px rgba(0,0,0,0.5);
        }
        .yt-caption {
          position: absolute;
          left: 0;
          right: 0;
          bottom: calc(var(--nav-h) + 1.25rem);
          font-family: var(--font-display);
          font-size: clamp(1.8rem, 7vw, 2.8rem);
          text-align: center;
        }
      `}</style>
    </div>
  )
}
