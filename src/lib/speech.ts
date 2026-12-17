export function speakEnThenHi(nameEn: string, nameHi: string): () => void {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    return () => {}
  }

  window.speechSynthesis.cancel()

  const en = new SpeechSynthesisUtterance(nameEn)
  en.lang = 'en-IN'
  en.rate = 0.9

  const hi = new SpeechSynthesisUtterance(nameHi)
  hi.lang = 'hi-IN'
  hi.rate = 0.9

  en.onend = () => {
    window.speechSynthesis.speak(hi)
  }

  window.speechSynthesis.speak(en)

  return () => {
    window.speechSynthesis.cancel()
  }
}
