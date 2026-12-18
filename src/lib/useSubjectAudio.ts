import { useCallback, useEffect, useRef, useState } from 'react'
import soundsData from '../data/sounds.json'
import { speakEnThenHi } from './speech'

export type AudioSubject = {
  id: string
  category: string
  nameEn: string
  nameHi: string
}

type SoundCredit = {
  id: string
  file: string
  source: string
  author: string
  license: string
  url: string
  title: string
}

export const soundCredits = soundsData as SoundCredit[]

const SOUND_FILE = new Map(soundCredits.map((s) => [s.id, s.file]))
const SOUND_LEVEL = 0.6
const GAP_MS = 300
const FADE_OUT_S = 0.3
const FADE_IN_S = 0.05
const REPEAT_AT_MS = 6000
const STORAGE_KEY = 'trailtots.sound'

export function hasSound(id: string): boolean {
  return SOUND_FILE.has(id)
}

/** Sound on/off, remembered in localStorage. */
export function useSoundSetting(): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== 'off'
    } catch {
      return true
    }
  })
  const toggle = useCallback(() => {
    setOn((prev) => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
      } catch {
        // storage unavailable (private mode); keep in-memory state
      }
      return next
    })
  }, [])
  return [on, toggle]
}

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }
type SessionNavigator = Navigator & { audioSession?: { type: string } }

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
  if (!AC) return null
  try {
    // Play through the iOS ringer/silent switch like a media app.
    const nav = navigator as SessionNavigator
    if (nav.audioSession) nav.audioSession.type = 'playback'
  } catch {
    // older Safari
  }
  ctx = new AC()
  return ctx
}

/** Must run inside a user gesture handler to unlock audio on iOS/Chrome. */
function unlockCtx() {
  const c = getCtx()
  if (!c) return
  if (c.state !== 'running') void c.resume()
  const src = c.createBufferSource()
  src.buffer = c.createBuffer(1, 1, 22050)
  src.connect(c.destination)
  src.start(0)
}

const clips = new Map<string, Promise<AudioBuffer | null>>()

function loadClip(id: string): Promise<AudioBuffer | null> {
  const file = SOUND_FILE.get(id)
  const c = getCtx()
  if (!file || !c) return Promise.resolve(null)
  let p = clips.get(id)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${file}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((ab) => c.decodeAudioData(ab))
      .catch(() => {
        clips.delete(id)
        return null
      })
    clips.set(id, p)
  }
  return p
}

/** Keep decoded clips only for the subjects in `keep`. */
function trimClips(keep: (string | undefined)[]) {
  for (const id of [...clips.keys()]) if (!keep.includes(id)) clips.delete(id)
}

/**
 * Per-page audio: EN + HI voiceover → 300ms gap → the subject's real sound looping
 * until the subject changes (300ms fade out). Subjects without a clip (fruits, no
 * recording) repeat the name once ~6s into the page instead.
 */
export function useSubjectAudio(
  subject: AudioSubject | null | undefined,
  nextSubject: AudioSubject | null | undefined,
  enabled: boolean,
): { needsGesture: boolean; replay: () => void } {
  const [needsGesture, setNeedsGesture] = useState(false)
  const token = useRef(0)
  const cancelSpeech = useRef<(() => void) | null>(null)
  const timers = useRef<number[]>([])
  const loop = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null)
  const pageStart = useRef(0)

  const stopSound = useCallback((fadeS: number) => {
    const cur = loop.current
    loop.current = null
    if (!cur || !ctx) return
    const now = ctx.currentTime
    cur.gain.gain.cancelScheduledValues(now)
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, now)
    cur.gain.gain.linearRampToValueAtTime(0, now + fadeS)
    try {
      cur.src.stop(now + fadeS + 0.02)
    } catch {
      // already stopped
    }
  }, [])

  const stopAll = useCallback(
    (fadeS: number) => {
      token.current++
      for (const t of timers.current) window.clearTimeout(t)
      timers.current = []
      cancelSpeech.current?.()
      cancelSpeech.current = null
      stopSound(fadeS)
    },
    [stopSound],
  )

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }

  const playLoop = useCallback(
    async (t: number, id: string) => {
      const c = getCtx()
      const buf = await loadClip(id)
      if (t !== token.current || !buf || !c) return
      if (c.state !== 'running') {
        try {
          await c.resume()
        } catch {
          // needs a gesture
        }
        if (t !== token.current) return
        if ((c.state as AudioContextState) !== 'running') {
          setNeedsGesture(true)
          return
        }
      }
      stopSound(0.05)
      const src = c.createBufferSource()
      src.buffer = buf
      src.loop = true
      const gain = c.createGain()
      const now = c.currentTime
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(SOUND_LEVEL, now + FADE_IN_S)
      src.connect(gain).connect(c.destination)
      src.start(now)
      loop.current = { src, gain }
    },
    [stopSound],
  )

  /** Start the page sequence; synchronous speech start so it can run inside a tap. */
  const start = useCallback(
    (s: AudioSubject, fromGesture: boolean) => {
      stopAll(FADE_OUT_S)
      const t = token.current
      const withSound = hasSound(s.id)
      if (withSound) void loadClip(s.id)
      const speak = (onDone?: () => void) => {
        cancelSpeech.current = speakEnThenHi(s.nameEn, s.nameHi, {
          onDone,
          onBlocked: () => {
            if (t === token.current) setNeedsGesture(true)
          },
        })
      }
      speak(() => {
        if (t !== token.current) return
        if (withSound) {
          later(() => void playLoop(t, s.id), GAP_MS)
        } else {
          const elapsed = Date.now() - pageStart.current
          later(() => {
            if (t === token.current) speak()
          }, Math.max(GAP_MS, REPEAT_AT_MS - elapsed))
        }
      })
      if (fromGesture) setNeedsGesture(false)
      else {
        const c = getCtx()
        if (c && c.state !== 'running') {
          void c.resume().catch(() => {})
          later(() => {
            if (t === token.current && c.state !== 'running') setNeedsGesture(true)
          }, 400)
        }
      }
    },
    [stopAll, playLoop],
  )

  const subjectId = subject?.id
  const subjectRef = useRef(subject)
  useEffect(() => {
    subjectRef.current = subject
  })

  // No cleanup here: start() fades the previous page out, and muting must cut instantly.
  useEffect(() => {
    const s = subjectRef.current
    if (!s || !enabled) {
      stopAll(enabled ? FADE_OUT_S : 0.03)
      return
    }
    pageStart.current = Date.now()
    start(s, false)
  }, [subjectId, enabled, start, stopAll])

  useEffect(() => () => stopAll(0.05), [stopAll])

  const nextId = nextSubject?.id
  useEffect(() => {
    trimClips([subjectId, nextId])
    if (enabled && nextId && hasSound(nextId)) void loadClip(nextId)
  }, [subjectId, nextId, enabled])

  useEffect(() => {
    const onTap = () => unlockCtx()
    document.addEventListener('touchend', onTap, { passive: true })
    document.addEventListener('click', onTap)
    return () => {
      document.removeEventListener('touchend', onTap)
      document.removeEventListener('click', onTap)
    }
  }, [])

  const replay = useCallback(() => {
    unlockCtx()
    const s = subjectRef.current
    if (!s || !enabled) return
    start(s, true)
  }, [enabled, start])

  return { needsGesture, replay }
}
