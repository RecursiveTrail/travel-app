import { useCallback, useEffect, useState } from 'react'
import {
  PENDING_EVENT,
  PLACES_CSV_READY,
  fetchPlaces,
  flushPending,
  readPending,
  type PendingPlace,
  type PlaceRow,
} from '../lib/places'

function updatedLabel(at: number, now: number): string {
  const mins = Math.floor((now - at) / 60000)
  if (mins < 1) return 'Updated just now'
  if (mins === 1) return 'Updated 1 min ago'
  if (mins < 60) return `Updated ${mins} min ago`
  return `Updated at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

function PlaceDetails({ row }: { row: Omit<PlaceRow, 'timestamp'> }) {
  return (
    <>
      <span className="muted">{[row.category, row.visitStatus, row.tripDay].filter(Boolean).join(' · ')}</span>
      {row.mapsLink && (
        <a href={row.mapsLink} target="_blank" rel="noreferrer">
          Open in Maps
        </a>
      )}
      {row.notes && <span className="muted">{row.notes}</span>}
    </>
  )
}

export function PlacesPage() {
  const [rows, setRows] = useState<PlaceRow[]>([])
  const [pending, setPending] = useState<PendingPlace[]>(() => readPending())
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    if (!PLACES_CSV_READY) {
      setLoading(false)
      setError("The trip sheet link isn't set up in this build yet.")
      return
    }
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchPlaces())
      setUpdatedAt(Date.now())
      setNow(Date.now())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load places')
      return
    } finally {
      setLoading(false)
    }
    if (readPending().length === 0) return
    if ((await flushPending()) > 0) {
      try {
        setRows(await fetchPlaces())
        setUpdatedAt(Date.now())
        setNow(Date.now())
      } catch {
        // The list from a moment ago is still shown.
      }
    }
  }, [])

  useEffect(() => {
    void load()
    const onOnline = () => void load()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [load])

  useEffect(() => {
    const sync = () => setPending(readPending())
    window.addEventListener(PENDING_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(PENDING_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(id)
  }, [])

  const pendingNewestFirst = [...pending].reverse()
  const empty = !loading && !error && rows.length === 0 && pending.length === 0

  return (
    <main className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <h1 className="brand" style={{ margin: 0, fontSize: '2rem' }}>
          Places
        </h1>
        <button
          className="btn btn-secondary places-refresh"
          type="button"
          onClick={() => void load()}
          disabled={loading || !PLACES_CSV_READY}
          aria-busy={loading}
        >
          {loading && <span className="places-spinner" aria-hidden="true" />}
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <p className="muted" aria-live="polite">
        Newest first from the trip sheet.
        {updatedAt && !loading ? ` ${updatedLabel(updatedAt, now)}.` : ''}
      </p>

      {error && !loading && (
        <div role="alert" className="places-notice places-notice-error">
          <span>
            {error}
            {rows.length > 0 ? ' Showing the last list loaded.' : ''}
          </span>
          {PLACES_CSV_READY && (
            <button className="btn btn-secondary" type="button" onClick={() => void load()} style={{ justifySelf: 'start' }}>
              Retry
            </button>
          )}
        </div>
      )}
      {empty && <p className="muted">No places yet. Log one from the Log tab.</p>}

      <div>
        {pendingNewestFirst.map((item) => (
          <article className="list-row" key={item.id}>
            <strong style={{ fontSize: '1.15rem' }}>
              {item.payload.placeName} <span className="places-tag">Not sent yet</span>
            </strong>
            <PlaceDetails row={item.payload} />
            <span className="places-pending-note">{item.lastError ?? 'Saved on phone, will send when online.'}</span>
          </article>
        ))}
        {rows.map((row, i) => (
          <article className="list-row" key={`${row.placeName}-${row.timestamp}-${i}`}>
            <strong style={{ fontSize: '1.15rem' }}>{row.placeName}</strong>
            <PlaceDetails row={row} />
          </article>
        ))}
      </div>
    </main>
  )
}
