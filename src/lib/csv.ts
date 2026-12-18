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

/** RFC 4180 records; quoted fields may contain commas, quotes ("") and newlines. */
export function parseCsv(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cur = ''
  let inQuotes = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      record.push(cur)
      cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      record.push(cur)
      records.push(record)
      record = []
      cur = ''
    } else {
      cur += ch
    }
  }
  if (cur !== '' || record.length > 0) {
    record.push(cur)
    records.push(record)
  }
  return records.filter((r) => r.some((c) => c.trim() !== ''))
}

function normHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, ' ')
}

const HEADER_MAP: Record<string, keyof PlaceRow> = {
  timestamp: 'timestamp',
  'place name': 'placeName',
  'google maps link': 'mapsLink',
  category: 'category',
  'visit status': 'visitStatus',
  'kid-friendly': 'kidFriendly',
  rating: 'rating',
  notes: 'notes',
  'trip day': 'tripDay',
  'submitted by': 'submittedBy',
}

const SLASH_TS = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?$/
const ISO_TS = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/

type Parts = { a: number; b: number; y: number; h: number; mi: number; s: number }

function slashParts(ts: string): Parts | null {
  const m = SLASH_TS.exec(ts.trim())
  if (!m) return null
  let h = Number(m[4] ?? 0)
  const ampm = m[7]?.toLowerCase()
  if (ampm === 'pm' && h < 12) h += 12
  if (ampm === 'am' && h === 12) h = 0
  return { a: Number(m[1]), b: Number(m[2]), y: Number(m[3]), h, mi: Number(m[5] ?? 0), s: Number(m[6] ?? 0) }
}

function outOfOrder(times: (number | null)[]): number {
  let count = 0
  for (let i = 1; i < times.length; i++) {
    const prev = times[i - 1]
    const cur = times[i]
    if (prev === null || cur === null || cur < prev) count++
  }
  return count
}

/**
 * Sheet timestamps follow the Sheet locale (e.g. `18/12/2026 10:05:00` or `12/18/2026 4:24:38`).
 * Day-first vs month-first is decided once for the whole column. When no value settles it, the reading
 * that best matches sheet row order wins (form responses append oldest to newest); ties go month-first.
 */
function timestampsToMillis(values: string[]): (number | null)[] {
  const slash = values.map(slashParts)
  const dayFirstSeen = slash.some((p) => p && p.a > 12)
  const monthFirstSeen = slash.some((p) => p && p.b > 12)
  if (monthFirstSeen !== dayFirstSeen) return readTimestamps(values, slash, monthFirstSeen)
  const asMonthFirst = readTimestamps(values, slash, true)
  const asDayFirst = readTimestamps(values, slash, false)
  return outOfOrder(asDayFirst) < outOfOrder(asMonthFirst) ? asDayFirst : asMonthFirst
}

function readTimestamps(values: string[], slash: (Parts | null)[], monthFirst: boolean): (number | null)[] {
  return values.map((v, i) => {
    const p = slash[i]
    if (p) {
      const [day, month] = monthFirst ? [p.b, p.a] : [p.a, p.b]
      if (month < 1 || month > 12 || day < 1 || day > 31) return null
      return new Date(p.y, month - 1, day, p.h, p.mi, p.s).getTime()
    }
    const iso = ISO_TS.exec(v.trim())
    if (iso) {
      return new Date(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0), +(iso[6] ?? 0)).getTime()
    }
    return null
  })
}

/** Newest first. Falls back to reversed sheet order (form responses append) when any timestamp can't be read. */
export function parsePlacesCsv(text: string): PlaceRow[] {
  const records = parseCsv(text)
  if (records.length < 2) return []

  const keys = records[0].map((h) => HEADER_MAP[normHeader(h)])
  if (!keys.includes('placeName')) throw new Error('The trip sheet has no "Place name" column')

  const rows: PlaceRow[] = []
  for (const cols of records.slice(1)) {
    const row: PlaceRow = {
      timestamp: '',
      placeName: '',
      mapsLink: '',
      category: '',
      visitStatus: '',
      kidFriendly: '',
      rating: '',
      notes: '',
      tripDay: '',
      submittedBy: '',
    }
    keys.forEach((key, idx) => {
      if (key) row[key] = (cols[idx] ?? '').trim()
    })
    if (row.placeName) rows.push(row)
  }

  const times = timestampsToMillis(rows.map((r) => r.timestamp))
  const order = rows.map((_, i) => i)
  if (times.every((t) => t !== null)) {
    order.sort((x, y) => (times[y] as number) - (times[x] as number) || y - x)
  } else {
    order.reverse()
  }
  return order.map((i) => rows[i])
}
