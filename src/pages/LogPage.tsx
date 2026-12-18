import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import formConfig from '../content/places-form.json'
import { PLACES_FORM_READY, savePlace, type PlacePayload, type SendPhase } from '../lib/places'

type FieldKey = keyof typeof formConfig.fields
type Values = Record<FieldKey, string>

const fieldKeys = Object.keys(formConfig.fields) as FieldKey[]
const emptyValues = Object.fromEntries(fieldKeys.map((k) => [k, ''])) as Values

type Status =
  | { kind: 'idle' }
  | { kind: 'sending'; phase: SendPhase | 'checking' }
  | { kind: 'queued'; message: string }

export function LogPage() {
  const startedAt = useRef(Date.now())
  const [values, setValues] = useState<Values>(emptyValues)
  const [honeypot, setHoneypot] = useState('')
  const [errors, setErrors] = useState<Partial<Record<FieldKey | 'form', string>>>({})
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [queuedId, setQueuedId] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const fields = formConfig.fields
  const configured = PLACES_FORM_READY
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
    if (!configured || busy || honeypot || !validate()) return
    if (Date.now() - startedAt.current < formConfig.minSubmitMs) {
      setErrors({ form: 'Please take a moment before submitting.' })
      return
    }

    const payload = Object.fromEntries(fieldKeys.map((k) => [k, values[k].trim()])) as PlacePayload

    setStatus({ kind: 'sending', phase: 'checking' })
    const result = await savePlace(payload, queuedId, (phase) => setStatus({ kind: 'sending', phase }))
    if (result.kind === 'saved') {
      setQueuedId(null)
      setStatus({ kind: 'idle' })
      setSuccess(true)
      return
    }
    setQueuedId(result.id)
    setStatus({ kind: 'queued', message: result.message })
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
            <strong>Not saved to the trip sheet yet.</strong>
            <span>
              {status.message.includes('kept on this phone')
                ? status.message
                : `${status.message} It's kept on this phone and will retry.`}{' '}
              Tap Try again to resend now.
            </span>
          </div>
        )}

        <div style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + 0.5rem)', background: 'linear-gradient(transparent, var(--bg) 30%)', paddingTop: '1rem' }}>
          <button className="btn" type="submit" disabled={busy || !configured} style={{ width: '100%' }}>
            {status.kind === 'sending'
              ? status.phase === 'verifying'
                ? 'Checking the trip sheet…'
                : 'Sending…'
              : status.kind === 'queued'
                ? 'Try again'
                : 'Submit'}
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
