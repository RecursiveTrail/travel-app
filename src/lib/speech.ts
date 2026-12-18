export type SpeakOptions = {
  /** Called once after the Hindi utterance ends (or a safety timeout elapses). */
  onDone?: () => void
  /** Called when the browser refuses speech until a user gesture. */
  onBlocked?: () => void
}

/** Short names finish well within this; guards against browsers that never fire `end`. */
const SAFETY_MS = 6000

export function speakEnThenHi(nameEn: string, nameHi: string, opts: SpeakOptions = {}): () => void {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    opts.onDone?.()
    return () => {}
  }

  let live = true
  let doneFired = false
  const done = () => {
    if (!live || doneFired) return
    doneFired = true
    window.clearTimeout(safety)
    opts.onDone?.()
  }
  const failed = (e: SpeechSynthesisErrorEvent) => {
    if (!live) return
    if (e.error === 'not-allowed') {
      live = false
      window.clearTimeout(safety)
      opts.onBlocked?.()
    }
  }

  window.speechSynthesis.cancel()

  const en = new SpeechSynthesisUtterance(nameEn)
  en.lang = 'en-IN'
  en.rate = 0.9

  const hi = new SpeechSynthesisUtterance(nameHi)
  hi.lang = 'hi-IN'
  hi.rate = 0.9

  en.onend = () => {
    if (live) window.speechSynthesis.speak(hi)
  }
  en.onerror = (e) => {
    failed(e)
    if (live && e.error !== 'interrupted' && e.error !== 'canceled') window.speechSynthesis.speak(hi)
  }
  hi.onend = done
  hi.onerror = (e) => {
    failed(e)
    if (e.error !== 'interrupted' && e.error !== 'canceled') done()
  }

  const safety = window.setTimeout(done, SAFETY_MS)
  window.speechSynthesis.speak(en)

  return () => {
    live = false
    window.clearTimeout(safety)
    window.speechSynthesis.cancel()
  }
}
