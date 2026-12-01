import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'

/* Speech recognition works best per-language; en-IN handles accented
   English + Hinglish well, hi-IN covers Hindi/Hinglish, en-US plain English. */
export const VOICE_LANGS = [
    { code: 'en-IN', label: 'English (India)' },
    { code: 'hi-IN', label: 'हिन्दी' },
    { code: 'en-US', label: 'English (US)' },
]

export const DEFAULT_VOICE_LANG = 'en-IN'

const getRecognition = () =>
    (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null

export const speechRecognitionSupported = !!getRecognition()
export const speechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

const AUTO_STOP_MS = 60000

/* Push-to-talk dictation. continuous + interimResults so users can speak
   multiple sentences; tap mic again (or 60s timeout) to finish.
   - onInterim(partial): live partial transcript of the in-flight utterance
   - onFinal(segment): each finalized segment, in order
   - onEnd(): recognition stopped (manual or timeout)                    */
export function useVoiceInput({ lang = DEFAULT_VOICE_LANG, onInterim, onFinal, onEnd, onError }) {
    const [listening, setListening] = useState(false)
    const recRef = useRef(null)
    const timerRef = useRef(null)
    const cbRef = useRef({ onInterim, onFinal, onEnd, onError })
    cbRef.current = { onInterim, onFinal, onEnd, onError }
    const langRef = useRef(lang)
    langRef.current = lang

    const cleanup = useCallback(() => {
        clearTimeout(timerRef.current)
        timerRef.current = null
        const rec = recRef.current
        recRef.current = null
        // Detach handlers so a trailing `end` event from an errored or
        // stopped recognizer can't fire stale onEnd/onresult callbacks.
        if (rec) {
            rec.onresult = null
            rec.onend = null
            rec.onerror = null
        }
        setListening(false)
    }, [])

    const stop = useCallback(() => {
        try { recRef.current?.stop() } catch { /* already stopped */ }
    }, [])

    const start = useCallback(() => {
        const SR = getRecognition()
        if (!SR) {
            toast.error('Voice input is not supported in this browser — try Chrome or Edge.')
            return
        }
        const rec = new SR()
        rec.lang = langRef.current
        rec.continuous = true
        rec.interimResults = true
        rec.maxAlternatives = 1

        rec.onresult = (e) => {
            let interim = ''
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const r = e.results[i]
                if (r.isFinal) cbRef.current.onFinal?.(r[0].transcript)
                else interim += r[0].transcript
            }
            if (interim) cbRef.current.onInterim?.(interim)
        }
        rec.onend = () => { cleanup(); cbRef.current.onEnd?.() }
        rec.onerror = (e) => {
            if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
                toast.error('Microphone access denied — allow mic permission and try again.')
            } else if (e.error === 'network') {
                toast.error('Voice service unreachable — check your connection.')
            } else if (e.error !== 'aborted' && e.error !== 'no-speech') {
                toast.error('Voice input error — please try again.')
            }
            cleanup()
        }

        recRef.current = rec
        try {
            rec.start()
            setListening(true)
            timerRef.current = setTimeout(() => { try { rec.stop() } catch { } }, AUTO_STOP_MS)
        } catch {
            toast.error('Could not start the microphone.')
            cleanup()
        }
    }, [cleanup])

    const toggle = useCallback(() => {
        if (recRef.current) stop()
        else start()
    }, [start, stop])

    /* Hard abort — detaches handlers BEFORE aborting so the browser's
       trailing `end`/`result` events can't fire stale callbacks (e.g.
       auto-send after unmount, or dictation leaking into the next question). */
    const abort = useCallback(() => {
        const rec = recRef.current
        recRef.current = null
        clearTimeout(timerRef.current)
        timerRef.current = null
        if (rec) {
            rec.onresult = null
            rec.onend = null
            rec.onerror = null
            try { rec.abort() } catch { }
        }
        setListening(false)
    }, [])

    useEffect(() => () => abort(), [abort])

    return { supported: speechRecognitionSupported, listening, start, stop, toggle, abort }
}

/* --- Text-to-speech for reading interview questions aloud --- */

export function speakText(text, { lang = 'en-IN', rate = 1, onEnd } = {}) {
    if (!speechSynthesisSupported || !text?.trim()) return false
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = rate
    const voices = window.speechSynthesis.getVoices()
    const voice = voices.find(v => v.lang === lang)
        || voices.find(v => v.lang && v.lang.startsWith(lang.split('-')[0]))
    if (voice) u.voice = voice
    u.onend = () => onEnd?.()
    u.onerror = () => onEnd?.()
    window.speechSynthesis.speak(u)
    return true
}

export function stopSpeaking() {
    if (speechSynthesisSupported) window.speechSynthesis.cancel()
}
