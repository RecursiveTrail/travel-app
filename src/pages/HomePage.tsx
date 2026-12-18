import { Link } from 'react-router-dom'

export function HomePage() {
  return (
    <main className="page home-page">
      <div className="home-hero">
        <p className="home-kicker muted">Road trip + baby smiles</p>
        <h1 className="brand home-brand">TrailTots</h1>
        <p className="home-tagline">Log places on the road. Watch gentle animal reels in the car.</p>
        <div className="home-actions">
          <Link className="btn" to="/log">
            Log
          </Link>
          <Link className="btn btn-secondary" to="/places">
            Places
          </Link>
          <Link className="btn home-watch" to="/watch">
            Watch
          </Link>
        </div>
        <Link className="home-credits muted" to="/credits">
          Sound credits
        </Link>
      </div>
      <style>{`
        .home-page {
          min-height: calc(100dvh - var(--nav-h) - var(--safe-bottom));
          display: flex;
          align-items: stretch;
        }
        .home-hero {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 0.85rem;
          padding: 1.5rem 0 2rem;
          background:
            linear-gradient(160deg, rgba(255,255,255,0.55), transparent 60%),
            url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cpath fill='%232f6f4e' fill-opacity='0.06' d='M0 120c40-20 80-20 120 0s80 20 120 0v40H0z'/%3E%3C/svg%3E");
          background-size: cover, 180px;
        }
        .home-kicker {
          margin: 0;
          font-size: 0.95rem;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .home-brand {
          margin: 0;
          font-size: clamp(3rem, 14vw, 4.4rem);
          line-height: 0.95;
          color: var(--ink);
        }
        .home-tagline {
          margin: 0;
          max-width: 18rem;
          font-size: 1.1rem;
          color: var(--ink-muted);
          line-height: 1.35;
        }
        .home-actions {
          display: grid;
          gap: 0.75rem;
          margin-top: 1.25rem;
        }
        .home-credits {
          align-self: center;
          margin-top: 0.5rem;
          font-size: 0.9rem;
        }
        .home-watch {
          background: var(--accent-2);
          color: var(--ink);
        }
      `}</style>
    </main>
  )
}
