import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import formConfig from '../content/places-form.json'
import {
  PLACES_API_URL,
  RejectedError,
  queuePlace,
  readPending,
  removePending,
  submitPlace,
  waitForFlush,
  type PlacePayload,
} from '../lib/placesApi'

type FieldKey = keyof typeof formConfig.fields
type Values = Record<FieldKey, string>

const fieldKeys = Object.keys(formConfig.fields) as FieldKey[]
const emptyValues = Object.fromEntries(fieldKeys.map((k) => [k, ''])) as Values

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'queued'; reason: string }
  | { kind: 'error'; message: string }

export function LogPage() {
  const startedAt = useRef(Date.now())
  const [values, setValues] = useState<Values>(emptyValues)
  const [honeypot, setHoneypot] = useState('')
  const [errors, setErrors] = useState<Partial<Record<FieldKey | 'form', string>>>({})
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [queuedId, setQueuedId] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const fields = formConfig.fields
  const configured = Boolean(PLACES_API_URL)
  const busy = status.kind === 'sending'

  function setValue(key: FieldKey, value: string) {
    setValues((v) => ({ ...v, [key]: value }))
  }

  function validate(): boolean {
    const next: Partial<Record<FieldKey | 'form', string>> = {}
    for (const key of fieldKeys) {
      if (fields[key].required && !values[key].trim()) next[key] = 'Required'
    }
    const maps = values.mapsLink.trim()
    if (maps && !/^https?:\/\//i.test(maps)) next.mapsLink = 'Maps link must start with http'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!configured || busy || !validate()) return
    if (Date.now() - startedAt.current < formConfig.minSubmitMs) {
      setErrors({ form: 'Please take a moment before submitting.' })
      return
    }

    const payload = {
      ...(Object.fromEntries(fieldKeys.map((k) => [k, values[k].trim()])) as Values),
      website_url: honeypot,
    } satisfies PlacePayload

    setStatus({ kind: 'sending' })

    if (queuedId) {
      await waitForFlush()
      if (!readPending().some((p) => p.id === queuedId)) {
        setQueuedId(null)
        setStatus({ kind: 'idle' })
        setSuccess(true)
        return
      }
      removePending(queuedId)
    }

    try {
      await submitPlace(payload)
      setQueuedId(null)
      setStatus({ kind: 'idle' })
      setSuccess(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong'
      if (err instanceof RejectedError) {
        setQueuedId(null)
        setStatus({ kind: 'error', message: `Not saved: ${message}` })
        return
      }
      setQueuedId(queuePlace(payload, message, queuedId ?? undefined))
      setStatus({ kind: 'queued', reason: message })
    }
  }

  function logAnother() {
    setValues(emptyValues)
    setHoneypot('')
    setErrors({})
    setStatus({ kind: 'idle' })
    setQueuedId(null)
    setSuccess(false)
    startedAt.current = Date.now()
  }

  if (success) {
    return (
      <main className="page">
        <div className="success-pulse" role="status" aria-live="polite" style={{ background: 'var(--surface)', borderRadius: 16, padding: '1.5rem' }}>
          <h1 className="brand" style={{ marginTop: 0 }}>
            Saved
          </h1>
          <p className="muted">The place is in the TrailTots trip sheet.</p>
          <button className="btn" type="button" onClick={logAnother}>
            Log another
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="page">
      <h1 className="brand" style={{ marginTop: 0, fontSize: '2rem' }}>
        Log a place
      </h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Quick stop notes for the road trip sheet.
      </p>
      {!configured && (
        <p role="alert" className="places-notice places-notice-error">
          Saving is switched off: the trip sheet link isn't set up in this build yet.
        </p>
      )}

      <form noValidate onSubmit={onSubmit} style={{ position: 'relative', paddingBottom: '4.5rem' }}>
        <div className="honeypot" aria-hidden="true">
          <label>
            Leave blank
            <input
              type="text"
              name={formConfig.honeypotName}
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </label>
        </div>

        {fieldKeys.map((key) => {
          const field = fields[key]
          const id = `field-${key}`
          return (
            <div className="field" key={key}>
              <label htmlFor={id}>
                {field.label}
                {field.required ? ' *' : ''}
              </label>
              {field.type === 'textarea' ? (
                <textarea
                  id={id}
                  name={key}
                  rows={'rows' in field ? field.rows : 3}
                  placeholder={field.placeholder}
                  value={values[key]}
                  onChange={(e) => setValue(key, e.target.value)}
                />
              ) : field.type === 'select' ? (
                <select id={id} name={key} value={values[key]} onChange={(e) => setValue(key, e.target.value)}>
                  <option value="">{field.placeholder}</option>
                  {'options' in field && field.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={key}
                  type={field.type === 'url' ? 'url' : 'text'}
                  placeholder={field.placeholder}
                  inputMode={field.type === 'url' ? 'url' : undefined}
                  value={values[key]}
                  onChange={(e) => setValue(key, e.target.value)}
                />
              )}
              <div className="field-error">{errors[key] ?? ''}</div>
            </div>
          )
        })}

        {errors.form && (
          <p role="alert" style={{ color: 'var(--danger)' }}>
            {errors.form}
          </p>
        )}
        {status.kind === 'queued' && (
          <div role="alert" className="places-notice places-notice-warn">
            <strong>Saved on phone, will send when online.</strong>
            <span>Couldn't reach the trip sheet ({status.reason}). Your entry is kept below; tap Try again to resend now.</span>
          </div>
        )}
        {status.kind === 'error' && (
          <p role="alert" className="places-notice places-notice-error">
            {status.message}
          </p>
        )}

        <div style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + 0.5rem)', background: 'linear-gradient(transparent, var(--bg) 30%)', paddingTop: '1rem' }}>
          <button className="btn" type="submit" disabled={busy || !configured} style={{ width: '100%' }}>
            {busy ? 'Sending…' : status.kind === 'queued' ? 'Try again' : 'Submit'}
          </button>
          {status.kind === 'queued' && (
            <button className="btn btn-ghost" type="button" onClick={logAnother} style={{ width: '100%', marginTop: '0.5rem' }}>
              Log another (this one stays queued)
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
