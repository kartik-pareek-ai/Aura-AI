import { useState, useRef } from 'react'
import { Send, Compass, Map, BookOpen, Gauge } from 'lucide-react'
import { useSession } from '../context/SessionContext.jsx'
import { useVoiceInput } from '../utils/speech.js'
import MicButton, { VoiceLangSelect, useVoiceLang } from './VoiceControls.jsx'

const QUICK_ACTIONS = [
    { label: 'Set up my profile', value: 'start', icon: <Compass size={12} /> },
    { label: 'Show my roadmap', value: 'show roadmap', icon: <Map size={12} /> },
    { label: 'Free courses', value: 'free courses', icon: <BookOpen size={12} /> },
    { label: 'Skill gap check', value: 'skill gap check', icon: <Gauge size={12} /> },
]

const joinParts = (...parts) => parts.map(p => (p || '').trim()).filter(Boolean).join(' ')

export default function ChatInput() {
    const [text, setText] = useState('')
    const { send, isTyping } = useSession()
    const textareaRef = useRef(null)
    const [lang, setLang] = useVoiceLang()

    // Dictation session state: text present before the mic was pressed,
    // finalized segments, and the live interim utterance.
    const baseRef = useRef('')
    const finalsRef = useRef('')
    const heardRef = useRef(false)
    const finalHeardRef = useRef(false)

    const compose = (interim = '') => joinParts(baseRef.current, finalsRef.current, interim)

    const voice = useVoiceInput({
        lang,
        onInterim: (partial) => { heardRef.current = true; setText(compose(partial)) },
        onFinal: (segment) => {
            heardRef.current = true
            finalHeardRef.current = true
            finalsRef.current = joinParts(finalsRef.current, segment)
            setText(compose())
        },
        onEnd: () => {
            const composed = compose().trim()
            const base = baseRef.current
            const heard = heardRef.current
            const finalized = finalHeardRef.current
            finalsRef.current = ''
            baseRef.current = ''
            heardRef.current = false
            finalHeardRef.current = false
            if (finalized && composed.length >= 2 && !isTyping) {
                setText('')
                send(composed)
                textareaRef.current?.focus()
            } else {
                setText(heard && composed ? composed : base)
            }
        },
    })

    const handleSend = () => {
        const trimmed = text.trim()
        if (!trimmed || isTyping) return
        send(trimmed)
        setText('')
        textareaRef.current?.focus()
    }

    const toggleVoice = () => {
        if (voice.listening) { voice.stop(); return }
        if (isTyping) return
        baseRef.current = text.trim()
        finalsRef.current = ''
        heardRef.current = false
        finalHeardRef.current = false
        setText(baseRef.current)
        voice.start()
    }

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    return (
        <div className="border-t border-[rgba(var(--line-rgb),0.08)] px-4 py-3 sm:px-8 bg-[color:var(--bg-primary)]/90 backdrop-blur-xl">
            <div className="flex gap-2 mb-2.5 overflow-x-auto pb-1 max-w-4xl mx-auto scrollbar-none">
                {QUICK_ACTIONS.map(a => (
                    <button
                        key={a.value}
                        onClick={() => { if (!isTyping) send(a.value) }}
                        disabled={isTyping}
                        className="px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap bg-[rgba(var(--line-rgb),0.04)] border border-[rgba(var(--line-rgb),0.1)] text-[color:var(--text-dim)] hover:text-[color:var(--text-primary)] hover:border-[rgba(var(--accent-rgb),0.45)] hover:bg-[rgba(var(--accent-rgb),0.07)] transition-colors flex items-center gap-1.5 disabled:opacity-50"
                    >
                        <span className="text-[color:var(--primary)]">{a.icon}</span>
                        {a.label}
                    </button>
                ))}
            </div>

            <div className={`max-w-4xl mx-auto flex items-end gap-2 rounded-2xl border bg-[color:var(--bg-card)] p-1.5 transition-colors ${
                voice.listening ? 'border-[rgba(var(--danger-rgb),0.6)]' : 'border-[rgba(var(--line-rgb),0.12)] focus-within:border-[rgba(var(--accent-rgb),0.6)]'
            }`}>
                <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={e => setText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={voice.listening ? 'Listening… speak now' : 'Ask about a career, roadmap, resume, or interview…'}
                    disabled={isTyping || voice.listening}
                    rows={1}
                    className="flex-1 bg-transparent text-[14px] text-[color:var(--text-primary)] placeholder:text-[color:var(--text-dim)]/70 px-3 py-2 outline-none resize-none max-h-32 leading-relaxed"
                />
                {voice.supported && (
                    <>
                        {!isTyping && <VoiceLangSelect lang={lang} onChange={setLang} className="self-center" />}
                        {(!isTyping || voice.listening) && <MicButton listening={voice.listening} onClick={toggleVoice} />}
                    </>
                )}
                <button
                    onClick={handleSend}
                    disabled={!text.trim() || isTyping}
                    aria-label="Send message"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                        text.trim() && !isTyping
                            ? 'bg-[color:var(--primary)] text-[color:var(--primary-ink)] hover:brightness-110 active:scale-95'
                            : 'bg-[rgba(var(--line-rgb),0.06)] text-[color:var(--text-dim)]/50 cursor-not-allowed'
                    }`}
                >
                    <Send size={16} />
                </button>
            </div>
            {voice.listening && (
                <p className="max-w-4xl mx-auto mt-1.5 text-[11px] text-[color:var(--danger)] font-medium flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--danger)] animate-pulse" />
                    Listening — tap the mic again to send
                </p>
            )}
        </div>
    )
}
