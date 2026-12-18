export type PlaceRow = {
  timestamp: string
  placeName: string
  mapsLink: string
  category: string
  visitStatus: string
  kidFriendly: string
  rating: string
  notes: string
  tripDay: string
  submittedBy: string
}

export type PlacePayload = Omit<PlaceRow, 'timestamp'> & { website_url: string }

export type PendingPlace = {
  id: string
  createdAt: string
  payload: PlacePayload
  lastError?: string
  rejected?: boolean
}

const configModules = import.meta.glob<{ url?: string }>('../content/places-api.json', {
  eager: true,
  import: 'default',
})

function resolveApiUrl(): string | null {
  const env = (import.meta.env.VITE_PLACES_API_URL as string | undefined)?.trim()
  const fromFile = Object.values(configModules)[0]?.url?.trim()
  const url = env || fromFile || ''
  return /^https?:\/\//i.test(url) ? url : null
}

export const PLACES_API_URL = resolveApiUrl()

const QUEUE_KEY = 'trailtots.pendingPlaces'
export const PENDING_EVENT = 'trailtots:pending-places'

/** A save that reached the server but was rejected; retrying the same data will not help. */
export class RejectedError extends Error {}

function describeNetworkError(err: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'you are offline'
  if (err instanceof TypeError) return 'no connection'
  if (err instanceof Error && err.message) return err.message
  return 'network error'
}

async function readJson(res: Response): Promise<{ ok?: boolean; error?: string; rows?: unknown }> {
  if (!res.ok) throw new Error(`Sheet API answered ${res.status}`)
  try {
    return await res.json()
  } catch {
    throw new Error('Sheet API sent an unreadable reply')
  }
}

export async function fetchPlaces(): Promise<PlaceRow[]> {
  if (!PLACES_API_URL) throw new Error('Places API URL is not configured')
  const url = new URL(PLACES_API_URL)
  url.searchParams.set('t', String(Date.now()))
  let res: Response
  try {
    res = await fetch(url.toString(), { cache: 'no-store' })
  } catch (err) {
    throw new Error(`Could not load places (${describeNetworkError(err)}).`)
  }
  const data = await readJson(res)
  if (data.ok !== true || !Array.isArray(data.rows)) {
    throw new Error(data.error || 'Sheet API did not return places')
  }
  return (data.rows as Partial<PlaceRow>[])
    .map((r) => ({
      timestamp: String(r.timestamp ?? ''),
      placeName: String(r.placeName ?? ''),
      mapsLink: String(r.mapsLink ?? ''),
      category: String(r.category ?? ''),
      visitStatus: String(r.visitStatus ?? ''),
      kidFriendly: String(r.kidFriendly ?? ''),
      rating: String(r.rating ?? ''),
      notes: String(r.notes ?? ''),
      tripDay: String(r.tripDay ?? ''),
      submittedBy: String(r.submittedBy ?? ''),
    }))
    .filter((r) => r.placeName)
}

/** Resolves only when the API answered `{ ok: true }`. Throws RejectedError for `ok: false`, Error otherwise. */
export async function submitPlace(payload: PlacePayload): Promise<void> {
  if (!PLACES_API_URL) throw new Error('Places API URL is not configured')
  let res: Response
  try {
    res = await fetch(PLACES_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    })
  } catch (err) {
    throw new Error(describeNetworkError(err))
  }
  const data = await readJson(res)
  if (data.ok === true) return
  if (data.ok === false) throw new RejectedError(data.error || 'The sheet rejected this place')
  throw new Error('Sheet API sent an unexpected reply')
}

export function readPending(): PendingPlace[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    const list = raw ? (JSON.parse(raw) as PendingPlace[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function writePending(list: PendingPlace[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(list))
  window.dispatchEvent(new Event(PENDING_EVENT))
}

/** Adds or replaces (by id) a pending entry. Returns the id. */
export function queuePlace(payload: PlacePayload, lastError: string, id?: string): string {
  const entryId = id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const list = readPending().filter((p) => p.id !== entryId)
  list.push({ id: entryId, createdAt: new Date().toISOString(), payload, lastError })
  writePending(list)
  return entryId
}

export function removePending(id: string) {
  writePending(readPending().filter((p) => p.id !== id))
}

let flushing: Promise<number> | null = null

/** Sends queued places oldest first. Resolves with how many were sent. */
export function flushPending(): Promise<number> {
  if (flushing) return flushing
  flushing = (async () => {
    let sent = 0
    if (!PLACES_API_URL) return sent
    for (const item of readPending()) {
      try {
        await submitPlace(item.payload)
        removePending(item.id)
        sent++
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Not sent'
        const rejected = err instanceof RejectedError
        writePending(readPending().map((p) => (p.id === item.id ? { ...p, lastError: message, rejected } : p)))
        if (!rejected) break
      }
    }
    return sent
  })().finally(() => {
    flushing = null
  })
  return flushing
}

export async function waitForFlush(): Promise<void> {
  if (flushing) await flushing
}

let started = false

/** Retries the queue on app open and whenever the browser comes back online. */
export function startPendingSync() {
  if (started || typeof window === 'undefined') return
  started = true
  window.addEventListener('online', () => void flushPending())
  void flushPending()
}
