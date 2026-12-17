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

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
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
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return out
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

export function parsePlacesCsv(text: string): PlaceRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
  if (lines.length < 2) return []

  const headers = splitCsvLine(lines[0]).map(normHeader)
  const keys = headers.map((h) => HEADER_MAP[h])

  const rows: PlaceRow[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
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

  rows.sort((a, b) => {
    const ta = Date.parse(a.timestamp) || 0
    const tb = Date.parse(b.timestamp) || 0
    return tb - ta
  })
  return rows
}
