import { useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { VOICE_LANGS, DEFAULT_VOICE_LANG } from '../utils/speech.js'

const storedLang = () => {
    try {
        const v = localStorage.getItem('aura-voice-lang')
        return VOICE_LANGS.some(l => l.code === v) ? v : DEFAULT_VOICE_LANG
    } catch { return DEFAULT_VOICE_LANG }
}

export function useVoiceLang() {
    const [lang, setLang] = useState(storedLang)
    const update = (code) => {
        setLang(code)
        try { localStorage.setItem('aura-voice-lang', code) } catch { }
    }
    return [lang, update]
}

export function VoiceLangSelect({ lang, onChange, className = '' }) {
    return (
        <select
            value={lang}
            onChange={e => onChange(e.target.value)}
            aria-label="Voice recognition language"
            title="Voice language — English (India) handles Hinglish best"
            className={`bg-transparent text-[11px] font-semibold text-[color:var(--text-muted)] border border-[rgba(var(--line-rgb),0.14)] rounded-lg px-1.5 py-1.5 outline-none cursor-pointer hover:text-[color:var(--text-primary)] ${className}`}
        >
            {VOICE_LANGS.map(l => <option key={l.code} value={l.code} className="bg-[color:var(--bg-card)] text-[color:var(--text-primary)]">{l.label}</option>)}
        </select>
    )
}

/* Dictation mic — red pulsing state while listening, tap again to stop. */
export default function MicButton({ listening, onClick, disabled, size = 16, dim = 40, className = '' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            title={listening ? 'Listening… tap to stop' : 'Speak instead of typing (English, Hindi, Hinglish)'}
            className={`relative flex items-center justify-center rounded-xl transition-all flex-shrink-0 ${
                listening
                    ? 'bg-[color:var(--danger)] text-[color:var(--primary-ink)] animate-pulse'
                    : 'text-[color:var(--text-muted)] hover:text-[color:var(--primary)] hover:bg-[rgba(var(--accent-rgb),0.08)]'
            } ${disabled && !listening ? 'opacity-40 cursor-not-allowed' : ''} ${className}`}
            style={{ width: dim, height: dim }}
        >
            {listening ? <Square size={size} fill="currentColor" /> : <Mic size={size} />}
        </button>
    )
}
