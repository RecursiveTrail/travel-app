import formConfig from '../content/places-form.json'
import { parsePlacesCsv, type PlaceRow } from './csv'

export type { PlaceRow }

export type PlacePayload = Omit<PlaceRow, 'timestamp'>
type FieldKey = keyof PlacePayload

export type PendingPlace = {
  id: string
  createdAt: string
  payload: PlacePayload
  lastError?: string
  /** True once the Form POST may have gone out; resends check the sheet first. */
  attempted?: boolean
  /** Rows matching this place (name + link) in the sheet just before the last POST. */
  baseline?: number | null
}

export type SaveResult =
  | { kind: 'saved' }
  | { kind: 'queued'; id: string; message: string }

const env = import.meta.env as Record<string, string | undefined>
const FORM_ACTION = (env.VITE_PLACES_FORM_ACTION || formConfig.action || '').trim()
const CSV_URL = (env.VITE_PLACES_CSV_URL || formConfig.sheetCsvUrl || '').trim()

const fieldKeys = Object.keys(formConfig.fields) as FieldKey[]
const entryNames = Object.fromEntries(fieldKeys.map((k) => [k, formConfig.fields[k].entry.trim()])) as Record<
  FieldKey,
  string
>

export const PLACES_FORM_READY =
  /^https?:\/\//i.test(FORM_ACTION) &&
  !/PLACEHOLDER/i.test(FORM_ACTION) &&
  fieldKeys.every((k) => entryNames[k].startsWith('entry.'))

export const PLACES_CSV_READY = /^https?:\/\//i.test(CSV_URL)

const QUEUE_KEY = 'trailtots.pendingPlaces'
export const PENDING_EVENT = 'trailtots:pending-places'

const POLL_MS = 2000
const VERIFY_MS = 20000
const IFRAME_TIMEOUT_MS = 15000

export const UNCONFIRMED_MESSAGE = "Couldn't confirm the save. It's kept on this phone and will retry."

function describeNetworkError(err: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'you are offline'
  if (err instanceof TypeError) return 'no connection'
  if (err instanceof Error && err.message) return err.message
  return 'network error'
}

function csvRequestUrl(): string {
  const url = new URL(CSV_URL)
  if (!url.searchParams.has('headers')) url.searchParams.set('headers', '1')
  url.searchParams.set('_', String(Date.now()))
  return url.toString()
}

export async function fetchPlaces(): Promise<PlaceRow[]> {
  if (!PLACES_CSV_READY) throw new Error("The trip sheet link isn't set up in this build yet.")
  let res: Response
  try {
    res = await fetch(csvRequestUrl(), { cache: 'no-store', credentials: 'omit' })
  } catch (err) {
    throw new Error(`Couldn't reach the trip sheet (${describeNetworkError(err)}).`)
  }
  if (res.status === 401 || res.status === 403) throw new Error("The trip sheet isn't shared for reading yet.")
  if (!res.ok) throw new Error(`The trip sheet answered ${res.status}.`)
  const text = await res.text()
  if (/^\s*</.test(text)) throw new Error('The trip sheet sent a page instead of the list.')
  return parsePlacesCsv(text)
}

function norm(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase()
}

function countMatches(rows: PlaceRow[], payload: PlacePayload): number {
  const name = norm(payload.placeName)
  const link = norm(payload.mapsLink)
  return rows.filter((r) => norm(r.placeName) === name && norm(r.mapsLink) === link).length
}

/** Posts a fresh hidden form into a fresh hidden iframe; resolves when the response loads (or on timeout). */
function postToForm(payload: PlacePayload): Promise<void> {
  return new Promise((resolve) => {
    const target = `places-iframe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const iframe = document.createElement('iframe')
    iframe.name = target
    iframe.title = 'Places form submission target'
    iframe.tabIndex = -1
    iframe.style.display = 'none'
    document.body.appendChild(iframe)

    const form = document.createElement('form')
    form.method = 'POST'
    form.action = FORM_ACTION
    form.target = target
    form.acceptCharset = 'UTF-8'
    form.style.display = 'none'
    for (const key of fieldKeys) {
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = entryNames[key]
      input.value = payload[key] ?? ''
      form.appendChild(input)
    }
    document.body.appendChild(form)

    let done = false
    const finish = () => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      form.remove()
      window.setTimeout(() => iframe.remove(), 1000)
      resolve()
    }
    iframe.addEventListener('load', () => {
      try {
        if (iframe.contentWindow?.location.href === 'about:blank') return
      } catch {
        // Cross-origin: this is the Form's response.
      }
      finish()
    })
    const timer = window.setTimeout(finish, IFRAME_TIMEOUT_MS)
    form.submit()
  })
}

async function verifySaved(payload: PlacePayload, baseline: number): Promise<boolean> {
  const deadline = Date.now() + VERIFY_MS
  while (Date.now() < deadline) {
    try {
      if (countMatches(await fetchPlaces(), payload) > baseline) return true
    } catch {
      // Keep polling until the deadline.
    }
    await new Promise((r) => window.setTimeout(r, POLL_MS))
  }
  return false
}

export function readPending(): PendingPlace[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    const list = raw ? (JSON.parse(raw) as PendingPlace[]) : []
    return Array.isArray(list) ? list.filter((p) => p && p.payload && p.id) : []
  } catch {
    return []
  }
}

function writePending(list: PendingPlace[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(list))
  window.dispatchEvent(new Event(PENDING_EVENT))
}

function upsertPending(entry: PendingPlace) {
  const list = readPending()
  const idx = list.findIndex((p) => p.id === entry.id)
  if (idx >= 0) list[idx] = entry
  else list.push(entry)
  writePending(list)
}

export function removePending(id: string) {
  writePending(readPending().filter((p) => p.id !== id))
}

export type SendPhase = 'sending' | 'verifying'

/**
 * One honest attempt for a queued entry: snapshot the sheet, POST, then read back.
 * The entry leaves the queue only once its row is seen in the sheet.
 */
async function sendEntry(
  entry: PendingPlace,
  onPhase?: (phase: SendPhase) => void,
): Promise<'sent' | 'unconfirmed' | 'unreachable'> {
  let rows: PlaceRow[]
  try {
    rows = await fetchPlaces()
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Not sent'
    upsertPending({ ...entry, lastError: message })
    return 'unreachable'
  }
  const count = countMatches(rows, entry.payload)
  if (entry.attempted) {
    const alreadyThere = entry.baseline == null ? count > 0 : count > entry.baseline
    if (alreadyThere) {
      removePending(entry.id)
      return 'sent'
    }
  }

  upsertPending({ ...entry, attempted: true, baseline: count })
  onPhase?.('sending')
  await postToForm(entry.payload)
  onPhase?.('verifying')
  if (await verifySaved(entry.payload, count)) {
    removePending(entry.id)
    return 'sent'
  }
  upsertPending({ ...entry, attempted: true, baseline: count, lastError: UNCONFIRMED_MESSAGE })
  return 'unconfirmed'
}

let chain: Promise<unknown> = Promise.resolve()

/** Runs sends one at a time so a Log save and a background resend never race on the same sheet snapshot. */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

function samePayload(a: PlacePayload, b: PlacePayload): boolean {
  return fieldKeys.every((k) => (a[k] ?? '') === (b[k] ?? ''))
}

/** Saves a place from the Log form. Success only after the row is read back from the sheet. */
export function savePlace(
  payload: PlacePayload,
  existingId: string | null,
  onPhase?: (phase: SendPhase) => void,
): Promise<SaveResult> {
  return exclusive(async () => {
    const existing = existingId ? readPending().find((p) => p.id === existingId) : undefined
    if (existingId && !existing) return { kind: 'saved' } as const

    const entry: PendingPlace =
      existing && samePayload(existing.payload, payload)
        ? existing
        : {
            id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            createdAt: existing?.createdAt ?? new Date().toISOString(),
            payload,
          }
    upsertPending(entry)

    const outcome = await sendEntry(entry, onPhase)
    if (outcome === 'sent') return { kind: 'saved' } as const
    const message = readPending().find((p) => p.id === entry.id)?.lastError ?? UNCONFIRMED_MESSAGE
    return { kind: 'queued', id: entry.id, message }
  })
}

let flushing: Promise<number> | null = null

/** Resends queued places oldest first; stops at the first one that can't be confirmed. Resolves with how many were confirmed. */
export function flushPending(): Promise<number> {
  if (flushing) return flushing
  flushing = exclusive(async () => {
    let sent = 0
    if (!PLACES_FORM_READY || !PLACES_CSV_READY) return sent
    for (const item of readPending()) {
      if (!readPending().some((p) => p.id === item.id)) continue
      const outcome = await sendEntry(item)
      if (outcome !== 'sent') break
      sent++
    }
    return sent
  }).finally(() => {
    flushing = null
  })
  return flushing
}

let started = false

/** Resends the queue on app open and whenever the browser comes back online. */
export function startPendingSync() {
  if (started || typeof window === 'undefined') return
  started = true
  window.addEventListener('online', () => void flushPending())
  void flushPending()
}
