import { useCallback, useEffect, useState } from 'react'
import { parsePlacesCsv, type PlaceRow } from '../lib/csv'

function csvUrl(): string {
  const env = import.meta.env.VITE_PLACES_CSV_URL as string | undefined
  if (env && env.trim()) {
    const u = new URL(env, window.location.origin)
    u.searchParams.set('t', String(Date.now()))
    return u.toString()
  }
  const base = import.meta.env.BASE_URL || '/'
  return `${base}places-sample.csv?t=${Date.now()}`
}

export function PlacesPage() {
  const [rows, setRows] = useState<PlaceRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(csvUrl(), { cache: 'no-store' })
      if (!res.ok) throw new Error(`Could not load places (${res.status})`)
      const text = await res.text()
      const parsed = parsePlacesCsv(text)
      setRows(parsed)
      if (parsed.length === 0) setError('No places yet — log one or check the CSV URL.')
    } catch (err) {
      setRows([])
      setError(err instanceof Error ? err.message : 'Failed to load places')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <h1 className="brand" style={{ margin: 0, fontSize: '2rem' }}>
          Places
        </h1>
        <button className="btn btn-secondary" type="button" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>
      <p className="muted">Newest first from the trip sheet CSV.</p>

      {loading && <p className="muted">Loading…</p>}
      {error && !loading && (
        <p role="alert" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      <div>
        {rows.map((row, i) => (
          <article className="list-row" key={`${row.placeName}-${row.timestamp}-${i}`}>
            <strong style={{ fontSize: '1.15rem' }}>{row.placeName}</strong>
            <span className="muted">
              {[row.category, row.visitStatus, row.tripDay].filter(Boolean).join(' · ')}
            </span>
            {row.mapsLink && (
              <a href={row.mapsLink} target="_blank" rel="noreferrer">
                Open in Maps
              </a>
            )}
            {row.notes && <span className="muted">{row.notes}</span>}
          </article>
        ))}
      </div>
    </main>
  )
}
