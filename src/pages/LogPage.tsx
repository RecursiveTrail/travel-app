import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import formConfig from '../content/places-form.json'

type FieldKey = keyof typeof formConfig.fields

const isPlaceholderAction = formConfig.action.includes('PLACEHOLDER')

export function LogPage() {
  const startedAt = useRef(Date.now())
  const [errors, setErrors] = useState<Partial<Record<FieldKey | 'form', string>>>({})
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [awaiting, setAwaiting] = useState(false)
  const [demoNote, setDemoNote] = useState(false)

  const fields = formConfig.fields

  const requiredKeys = useMemo(
    () => (Object.keys(fields) as FieldKey[]).filter((k) => fields[k].required),
    [fields],
  )

  function validate(form: HTMLFormElement): boolean {
    const next: Partial<Record<FieldKey | 'form', string>> = {}
    for (const key of requiredKeys) {
      const field = fields[key]
      const el = form.elements.namedItem(field.entry) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null
      const value = el?.value?.trim() ?? ''
      if (!value) next[key] = 'Required'
    }
    const maps = (form.elements.namedItem(fields.mapsLink.entry) as HTMLInputElement | null)?.value?.trim() ?? ''
    if (maps && !/^https?:\/\//i.test(maps)) {
      next.mapsLink = 'Maps link must start with http'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget
    const hp = form.elements.namedItem(formConfig.honeypotName) as HTMLInputElement | null
    if (hp?.value) {
      e.preventDefault()
      return
    }
    if (!validate(form)) {
      e.preventDefault()
      return
    }
    if (Date.now() - startedAt.current < formConfig.minSubmitMs) {
      e.preventDefault()
      setErrors({ form: 'Please take a moment before submitting.' })
      return
    }

    if (isPlaceholderAction) {
      e.preventDefault()
      setBusy(true)
      setDemoNote(true)
      window.setTimeout(() => {
        setBusy(false)
        setSuccess(true)
      }, 500)
      return
    }

    setBusy(true)
    setAwaiting(true)
  }

  function onIframeLoad() {
    if (!awaiting) return
    setAwaiting(false)
    setBusy(false)
    setSuccess(true)
  }

  if (success) {
    return (
      <main className="page">
        <div className="success-pulse" role="status" aria-live="polite" style={{ background: 'var(--surface)', borderRadius: 16, padding: '1.5rem' }}>
          <h1 className="brand" style={{ marginTop: 0 }}>
            Saved
          </h1>
          <p className="muted">
            {demoNote
              ? 'Form IDs are still placeholders — create/link the Google Form (docs/ops-sheet.md). Your values were validated in-app. Demo places are in the Places list via sample CSV; live Sheet already has headers + sample rows.'
              : 'Thanks — the place was sent to the TrailTots sheet.'}
          </p>
          <button className="btn" type="button" onClick={() => { setSuccess(false); setDemoNote(false); startedAt.current = Date.now() }}>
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
      {isPlaceholderAction && (
        <p className="muted" style={{ fontSize: '0.9rem' }}>
          Google Form not linked yet — submit still validates and shows success; wire <code>places-form.json</code> when Form is ready.
        </p>
      )}

      <form
        action={formConfig.action}
        method={formConfig.method}
        target="places-iframe"
        noValidate
        onSubmit={onSubmit}
        style={{ position: 'relative', paddingBottom: '4.5rem' }}
      >
        <div className="honeypot" aria-hidden="true">
          <label>
            Leave blank
            <input type="text" name={formConfig.honeypotName} tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        {(Object.keys(fields) as FieldKey[]).map((key) => {
          const field = fields[key]
          const id = `field-${key}`
          return (
            <div className="field" key={key}>
              <label htmlFor={id}>
                {field.label}
                {field.required ? ' *' : ''}
              </label>
              {field.type === 'textarea' ? (
                <textarea id={id} name={field.entry} rows={'rows' in field ? field.rows : 3} placeholder={field.placeholder} />
              ) : field.type === 'select' ? (
                <select id={id} name={field.entry} defaultValue="">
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
                  name={field.entry}
                  type={field.type === 'url' ? 'url' : 'text'}
                  placeholder={field.placeholder}
                  inputMode={field.type === 'url' ? 'url' : undefined}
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

        <div style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + 0.5rem)', background: 'linear-gradient(transparent, var(--bg) 30%)', paddingTop: '1rem' }}>
          <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Sending…' : 'Submit'}
          </button>
        </div>
      </form>

      <iframe name="places-iframe" id="places-iframe" title="Form submission target" hidden tabIndex={-1} onLoad={onIframeLoad} />
    </main>
  )
}
