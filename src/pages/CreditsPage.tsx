import { Link } from 'react-router-dom'
import catalogData from '../data/catalog.json'
import type { CatalogItem } from '../data/types'
import { soundCredits } from '../lib/useSubjectAudio'

const names = new Map((catalogData as CatalogItem[]).map((c) => [c.id, c.nameEn]))

export function CreditsPage() {
  return (
    <main className="page credits-page">
      <p>
        <Link to="/">← Home</Link>
      </p>
      <h1 className="brand">Sound credits</h1>
      <p className="muted">
        Animal and bird recordings from Wikimedia Commons and Freesound, trimmed and volume-normalized for TrailTots.
        Each clip keeps its original license.
      </p>
      <ul className="credits-list">
        {soundCredits.map((s) => (
          <li key={s.id}>
            <strong>{names.get(s.id) ?? s.id}</strong>:{' '}
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.title}
            </a>{' '}
            by {s.author}, {s.license}
          </li>
        ))}
      </ul>
      <style>{`
        .credits-list {
          padding-left: 1.1rem;
          line-height: 1.45;
          font-weight: 500;
          font-size: 0.92rem;
        }
        .credits-list li {
          margin-bottom: 0.45rem;
          overflow-wrap: anywhere;
        }
      `}</style>
    </main>
  )
}
