import { useState, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { Mic, Send, Trophy, CheckCircle, ChevronRight, Loader, RotateCcw, Target, ListChecks, AlertTriangle, FileDown, Printer, Volume2, Square } from 'lucide-react'
import { auraApi } from '../api/auraApi'
import { interviewSummaryToMarkdown, downloadMarkdown } from '../utils/exportPlan'
import { SegPill, MagneticButton, CountUp, RiseTitle, SpringBar } from '../components/motion/MotionPrimitives.jsx'
import { useVoiceInput, speakText, stopSpeaking, speechSynthesisSupported } from '../utils/speech.js'
import MicButton, { VoiceLangSelect, useVoiceLang } from '../components/VoiceControls.jsx'

const CAREER_FIELDS = [
    'Software Engineer', 'Data Scientist', 'AI/ML Engineer', 'Full Stack Developer',
    'DevOps Engineer', 'Cybersecurity Analyst', 'Product Manager', 'UX Designer',
    'Business Analyst', 'Marketing Manager', 'Finance Analyst', 'HR Manager',
    'Doctor (MBBS)', 'CA (Chartered Accountant)', 'IAS Officer (UPSC)', 'Lawyer',
    'Mechanical Engineer', 'Civil Engineer', 'Electrical Engineer', 'Content Creator',
]

const LEVELS = ['Fresher (0-1 yr)', 'Junior (1-3 yrs)', 'Mid-Level (3-5 yrs)', 'Senior (5+ yrs)']

const ScoreBadge = ({ score }) => {
    const c = score >= 8 ? 'var(--success)' : score >= 6 ? 'var(--warning)' : 'var(--danger)'
    return (
        <span style={{
            padding: '4px 12px', borderRadius: 20, fontWeight: 600, fontSize: '0.8rem',
            background: `rgba(${score >= 8 ? '16, 185, 129' : score >= 6 ? '245, 158, 11' : '239, 68, 68'}, 0.1)`,
            color: c, border: `1px solid ${c}`
        }}>
            {score}/10
        </span>
    )
}

export default function InterviewPage() {
    const location = useLocation()
    const autoStarted = useRef(false)
    const [phase, setPhase] = useState('setup') 
    const [role, setRole] = useState('Software Engineer')
    const [level, setLevel] = useState('Fresher (0-1 yr)')
    const [focusArea, setFocusArea] = useState('')
    const [interviewId, setInterviewId] = useState(null)
    const [currentQ, setCurrentQ] = useState('')
    const [qMeta, setQMeta] = useState({})
    const [qNum, setQNum] = useState(1)
    const [totalQ, setTotalQ] = useState(8)
    const [answer, setAnswer] = useState('')
    const [loading, setLoading] = useState(false)
    const [feedback, setFeedback] = useState(null)
    const [feedbackStructured, setFeedbackStructured] = useState(null)
    const [history, setHistory] = useState([])
    const [summary, setSummary] = useState(null)
    const [error, setError] = useState('')
    const [speaking, setSpeaking] = useState(false)
    const [voiceLang, setVoiceLang] = useVoiceLang()
    const answerBaseRef = useRef('')
    const answerFinalsRef = useRef('')

    const startInterview = async (preset = null) => {
        const startRole = preset?.role || role
        const startLevel = preset?.level || level
        const startFocus = preset?.focusArea ?? focusArea
        setRole(startRole); setLevel(startLevel); setFocusArea(startFocus)
        setLoading(true); setError('')
        try {
            const data = await auraApi.startInterview(startRole, startLevel.split(' ')[0], startFocus.trim())
            setInterviewId(data.interview_id)
            setCurrentQ(data.question || '')
            setQNum(data.question_num || 1)
            setTotalQ(data.total_questions || 8)
            setQMeta({ type: data.question_type || '', focus: data.focus_area || '' })
            setPhase('interview')
            setHistory([])
            setFeedback(null)
            setFeedbackStructured(null)
        } catch (err) {
            setError(err.message || 'Could not reach the server. Check your connection and try again.')
        }
        setLoading(false)
    }

    const submitAnswer = async () => {
        const trimmed = answer.trim()
        if (!trimmed) return
        if (trimmed.length < 20) {
            setError('Answer too short — give at least 2-4 sentences so the AI can evaluate it properly.')
            return
        }
        setLoading(true); setError('')
        try {
            const data = await auraApi.submitAnswer(interviewId, trimmed)
            const entry = { question: currentQ, answer: trimmed, feedback: data.feedback, score: data.score, qNum }
            setHistory(prev => [...prev, entry])
            setFeedback({ text: data.feedback, score: data.score })
            setFeedbackStructured(data.structured_feedback || null)
            setAnswer('')

            if (data.completed && data.summary) {
                setSummary(data.summary)
                setPhase('complete')
                auraApi.recordHistory('interview_session', {
                    role,
                    level,
                    overall_score: data.summary.overall_score,
                    grade: data.summary.grade,
                    grade_color: data.summary.grade_color,
                    message: data.summary.message,
                    focus_areas_to_improve: data.summary.focus_areas_to_improve || [],
                    scores: data.summary.scores || [],
                    per_question: data.summary.per_question || [],
                    total_questions: data.summary.total_questions,
                }).catch(() => {})
            } else if (data.question) {
                setCurrentQ(data.question)
                setQNum(data.question_num || (qNum + 1))
                setQMeta({ type: data.question_type || '', focus: data.focus_area || '' })
            }
        } catch (err) {
            setError(err.message || 'Answer submit mein error. Try again!')
        }
        setLoading(false)
    }

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && e.ctrlKey) submitAnswer()
    }

    const joinParts = (...parts) => parts.map(p => (p || '').trim()).filter(Boolean).join(' ')

    // Dictation into the answer box — appends speech to whatever is typed,
    // never auto-submits so the candidate can review first.
    const answerVoice = useVoiceInput({
        lang: voiceLang,
        onInterim: (partial) => setAnswer(joinParts(answerBaseRef.current, answerFinalsRef.current, partial)),
        onFinal: (seg) => {
            answerFinalsRef.current = joinParts(answerFinalsRef.current, seg)
            setAnswer(joinParts(answerBaseRef.current, answerFinalsRef.current))
        },
        onEnd: () => {
            setAnswer(joinParts(answerBaseRef.current, answerFinalsRef.current))
            answerFinalsRef.current = ''
            answerBaseRef.current = ''
        },
    })

    const toggleSpeak = () => {
        if (speaking) { stopSpeaking(); setSpeaking(false); return }
        if (!currentQ || !speechSynthesisSupported) return
        const ok = speakText(currentQ, {
            lang: voiceLang === 'hi-IN' ? 'hi-IN' : 'en-IN',
            onEnd: () => setSpeaking(false),
        })
        if (ok) setSpeaking(true)
    }

    const toggleAnswerVoice = () => {
        if (answerVoice.listening) { answerVoice.stop(); return }
        if (loading) return
        answerBaseRef.current = answer.trim()
        answerFinalsRef.current = ''
        setAnswer(answerBaseRef.current)
        answerVoice.start()
    }

    // Abort (not stop) on question change/unmount — detaches handlers so
    // trailing recognition events can't write the old question's dictation
    // into the next answer or fire callbacks after unmount.
    useEffect(() => {
        stopSpeaking()
        setSpeaking(false)
        answerVoice.abort()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentQ])
    useEffect(() => () => { stopSpeaking(); answerVoice.abort() }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Pre-seed from navigation state (e.g. "Start focused interview" on the
    // resume/JD page) and optionally auto-start the session.
    useEffect(() => {
        const s = location.state
        if (!s || autoStarted.current) return
        if (s.role) setRole(s.role)
        if (s.level) setLevel(s.level)
        if (s.focusArea) setFocusArea(s.focusArea)
        if (s.autostart) {
            autoStarted.current = true
            startInterview({ role: s.role, level: s.level, focusArea: s.focusArea || '' })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const gradeColor = { green: 'var(--success)', blue: 'var(--info)', yellow: 'var(--warning)', red: 'var(--danger)' }

    
    if (phase === 'setup') return (
        <div className="page-enter" style={{ minHeight: 'calc(100vh - 100px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
            <div style={{ maxWidth: 560, width: '100%' }}>
                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                    <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', boxShadow: 'var(--shadow-sm)' }}>
                        <Target size={26} color="var(--primary)" />
                    </div>
                    <h1 className="logo-text" style={{ fontSize: '2rem', display: 'block', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                        <RiseTitle text="Mock" />{' '}
                        <RiseTitle text="Interview" className="logo-text-ai" delay={0.12} />
                    </h1>
                    <p style={{ color: 'var(--text-muted)' }}>AI-powered mock interview for any career field — get scored + feedback</p>
                </div>

                <div className="glass-card" style={{ padding: '1.75rem' }}>
                    <div style={{ marginBottom: '1.25rem' }}>
                        <label style={{ color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 600, display: 'block', marginBottom: '0.5rem' }}>Career Field / Role</label>
                        <select value={role} onChange={e => setRole(e.target.value)}
                            style={{
                                width: '100%', padding: '0.7rem 1rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                                borderRadius: 10, color: 'var(--text-primary)', fontSize: '0.95rem', fontFamily: "'Plus Jakarta Sans', sans-serif", outline: 'none'
                            }}>
                            {(CAREER_FIELDS.includes(role) ? CAREER_FIELDS : [role, ...CAREER_FIELDS]).map(f => <option key={f} value={f}>{f}</option>)}
                        </select>
                        <input placeholder="Ya custom field likho: e.g. Graphic Designer, Chef, Pilot..."
                            onKeyDown={e => e.key === 'Enter' && setRole(e.target.value)}
                            onBlur={e => { if (e.target.value) setRole(e.target.value) }}
                            style={{
                                width: '100%', marginTop: '0.5rem', padding: '0.7rem 1rem', background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-input)', borderRadius: 10, color: 'var(--text-primary)', fontSize: '0.9rem',
                                fontFamily: "'Plus Jakarta Sans', sans-serif", outline: 'none'
                            }} />
                    </div>

                    <div style={{ marginBottom: '1.75rem' }}>
                        <label style={{ color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 600, display: 'block', marginBottom: '0.5rem' }}>Experience Level</label>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Experience level">
                            {LEVELS.map(l => (
                                <SegPill key={l} id="interview-level-pill" active={level === l}
                                    onClick={() => setLevel(l)} style={{ flex: '1 1 auto' }}>
                                    {l}
                                </SegPill>
                            ))}
                        </div>
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                        <label style={{ color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 600, display: 'block', marginBottom: '0.5rem' }}>
                            Focus Area <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>(optional)</span>
                        </label>
                        <input
                            value={focusArea}
                            onChange={e => setFocusArea(e.target.value.slice(0, 120))}
                            placeholder="e.g. system design, DSA, behavioral, React performance…"
                            style={{
                                width: '100%', padding: '0.7rem 1rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                                borderRadius: 10, color: 'var(--text-primary)', fontSize: '0.9rem', fontFamily: "'Plus Jakarta Sans', sans-serif", outline: 'none'
                            }} />
                        <p style={{ color: 'var(--text-dim)', fontSize: '0.75rem', marginTop: '0.35rem' }}>
                            The interviewer will probe this area and adapt follow-ups to your weak spots.
                        </p>
                    </div>

                    {error && (
                        <div style={{ padding: '0.7rem 1rem', borderRadius: 10, background: 'rgba(var(--danger-rgb),0.1)', border: '1px solid rgba(var(--danger-rgb),0.35)', marginBottom: '1rem' }}>
                            <p style={{ color: 'var(--danger-soft)', fontSize: '0.85rem' }}>{error}</p>
                        </div>
                    )}

                    <MagneticButton onClick={startInterview} disabled={loading} className="btn-primary"
                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0.9rem', fontSize: '1rem' }}>
                        {loading ? <><Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />Preparing questions...</> : <><ChevronRight size={18} />Start Mock Interview</>}
                    </MagneticButton>
                </div>
            </div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    )

    
    if (phase === 'interview') return (
        <div className="page-enter" style={{ minHeight: 'calc(100vh - 100px)', padding: '2rem 1rem' }}>
            <div style={{ maxWidth: 720, margin: '0 auto' }}>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <span className="flex items-center gap-1.5" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>
                        <Target size={13} color="var(--primary)" /> {role} — {level.split(' ')[0]}
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="tnum" style={{ color: 'var(--primary)', fontSize: '0.85rem', fontWeight: 600 }}>Q{qNum} of {totalQ}</span>
                        <SpringBar value={qNum} max={totalQ} height={6} style={{ width: 100, borderRadius: 3 }} />
                    </div>
                </div>

                
                <div className="glass-card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', gap: 12 }}>
                        <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Mic size={18} color="var(--primary)" />
                        </div>
                        <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Interviewer</p>
                                {qMeta.type && (
                                    <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'rgba(var(--info-rgb),0.12)', border: '1px solid rgba(var(--info-rgb),0.3)', color: 'var(--info-soft)' }}>
                                        {qMeta.type.replace('_', ' ')}
                                    </span>
                                )}
                                {qMeta.focus && (
                                    <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'rgba(var(--accent-rgb),0.12)', border: '1px solid rgba(var(--accent-rgb),0.3)', color: 'var(--warning-soft)' }}>
                                        {qMeta.focus}
                                    </span>
                                )}
                                {speechSynthesisSupported && (
                                    <button
                                        onClick={toggleSpeak}
                                        aria-label={speaking ? 'Stop reading question' : 'Read question aloud'}
                                        title={speaking ? 'Stop reading' : 'Read question aloud'}
                                        className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold rounded-full px-2.5 py-1 transition-colors"
                                        style={{
                                            color: speaking ? 'var(--danger)' : 'var(--text-muted)',
                                            background: speaking ? 'rgba(var(--danger-rgb),0.1)' : 'rgba(var(--line-rgb),0.05)',
                                            border: `1px solid ${speaking ? 'rgba(var(--danger-rgb),0.35)' : 'var(--border-subtle)'}`,
                                        }}
                                    >
                                        {speaking ? <Square size={11} fill="currentColor" /> : <Volume2 size={12} />}
                                        {speaking ? 'Stop' : 'Listen'}
                                    </button>
                                )}
                            </div>
                            <p style={{ color: 'var(--text-primary)', fontSize: '1.05rem', lineHeight: 1.65, fontWeight: 500 }}>{currentQ}</p>
                        </div>
                    </div>
                </div>

                
                {feedback && (
                    <div className="glass-card" style={{ padding: '1.25rem', marginBottom: '1.25rem', borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <span style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.85rem' }}>AI Feedback — previous answer</span>
                            <ScoreBadge score={feedback.score} />
                        </div>
                        {feedbackStructured && (feedbackStructured.strengths?.length > 0 || feedbackStructured.missing?.length > 0 || feedbackStructured.ideal_answer_outline?.length > 0 || feedbackStructured.verdict) ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
                                {feedbackStructured.strengths?.length > 0 && (
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                            <CheckCircle size={14} color="var(--success)" />
                                            <span style={{ fontWeight: 700, color: 'var(--success)', fontSize: '0.8rem' }}>STRENGTHS</span>
                                        </div>
                                        <ul style={{ marginLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            {feedbackStructured.strengths.map((s, i) => <li key={i}>{s}</li>)}
                                        </ul>
                                    </div>
                                )}
                                {feedbackStructured.missing?.length > 0 && (
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                            <AlertTriangle size={14} color="var(--warning)" />
                                            <span style={{ fontWeight: 700, color: 'var(--warning)', fontSize: '0.8rem' }}>WHAT WAS MISSING</span>
                                        </div>
                                        <ul style={{ marginLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            {feedbackStructured.missing.map((m, i) => <li key={i}>{m}</li>)}
                                        </ul>
                                    </div>
                                )}
                                {feedbackStructured.ideal_answer_outline?.length > 0 && (
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                            <ListChecks size={14} color="var(--info)" />
                                            <span style={{ fontWeight: 700, color: 'var(--info)', fontSize: '0.8rem' }}>IDEAL ANSWER OUTLINE</span>
                                        </div>
                                        <ol style={{ marginLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            {feedbackStructured.ideal_answer_outline.map((o, i) => <li key={i}>{o}</li>)}
                                        </ol>
                                    </div>
                                )}
                                {feedbackStructured.verdict && (
                                    <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{feedbackStructured.verdict}</p>
                                )}
                            </div>
                        ) : (
                            <div className="markdown-content" style={{ fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                                {feedback.text}
                            </div>
                        )}
                    </div>
                )}

                
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                    {error && (
                        <div style={{ padding: '0.6rem 1rem', borderRadius: 8, background: 'rgba(var(--danger-rgb),0.1)', border: '1px solid rgba(var(--danger-rgb),0.35)', marginBottom: '0.75rem' }}>
                            <p style={{ color: 'var(--danger-soft)', fontSize: '0.85rem' }}>{error}</p>
                        </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                        <span style={{ color: 'var(--text-dim)', fontSize: '0.78rem' }}>
                            {answerVoice.listening ? 'Listening… tap mic to stop' : 'Type or speak your answer (English, Hindi, Hinglish)'}
                        </span>
                        {answerVoice.supported && (
                            <span className="flex items-center gap-1.5">
                                <VoiceLangSelect lang={voiceLang} onChange={setVoiceLang} />
                                <MicButton
                                    listening={answerVoice.listening}
                                    onClick={toggleAnswerVoice}
                                    disabled={loading}
                                    dim={36}
                                    size={15}
                                />
                            </span>
                        )}
                    </div>
                    <textarea value={answer} onChange={e => setAnswer(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Type your answer here… (English or Hindi)&#10;&#10;Tip: press Ctrl+Enter to submit"
                        rows={5} style={{
                            width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                            borderRadius: 10, padding: '1rem', color: 'var(--text-primary)', fontSize: '0.95rem', fontFamily: "'Plus Jakarta Sans', sans-serif",
                            resize: 'vertical', outline: 'none', lineHeight: 1.6
                        }} />
                    <button onClick={submitAnswer} disabled={loading || !answer.trim()} className="btn-primary"
                        style={{
                            width: '100%', marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0.8rem',
                            opacity: (!answer.trim() || loading) ? 0.6 : 1
                        }}>
                        {loading ? <><Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />Evaluating...</> : <><Send size={16} />{feedback ? 'Submit & Next Question' : 'Submit Answer'}</>}
                    </button>
                </div>
            </div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    )

    
    if (phase === 'complete' && summary) return (
        <div className="page-enter" style={{ minHeight: 'calc(100vh - 100px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
            <div style={{ maxWidth: 620, width: '100%' }}>
                <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                    <Trophy size={52} color="var(--warning)" style={{ margin: '0 auto 1rem', filter: 'drop-shadow(0 0 16px rgba(var(--warning-rgb),0.25))' }} />
                    <h2 style={{ color: 'var(--text-primary)', fontSize: '1.6rem', fontWeight: 800, marginBottom: '0.5rem' }}>Interview Complete!</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>{role} — {level.split(' ')[0]}</p>

                    <div className="tnum" style={{
                        fontSize: '4rem', fontWeight: 800, fontFamily: "'Plus Jakarta Sans', sans-serif", color: gradeColor[summary.grade_color] || 'var(--warning)',
                        marginBottom: '0.5rem', lineHeight: 1.1
                    }}>
                        <CountUp value={summary.overall_score} suffix="%" />
                    </div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: gradeColor[summary.grade_color], marginBottom: '0.3rem' }}>{summary.grade}</div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1rem', marginBottom: '2rem' }}>{summary.message}</p>

                    <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                        {(summary.scores || []).map((s, i) => <ScoreBadge key={i} score={s} />)}
                    </div>

                    {summary.focus_areas_to_improve?.length > 0 && (
                        <div style={{ textAlign: 'left', marginBottom: '1.75rem' }}>
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.6rem' }}>Areas to improve before your next session:</p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                                {summary.focus_areas_to_improve.map((t, i) => (
                                    <span key={i} style={{
                                        padding: '5px 12px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 600,
                                        background: 'rgba(var(--danger-rgb),0.1)', border: '1px solid rgba(var(--danger-rgb),0.35)', color: 'var(--danger-soft)'
                                    }}>{t.replace(/_/g, ' ')}</span>
                                ))}
                            </div>
                        </div>
                    )}

                    {summary.per_question?.length > 0 && (() => {
                        const breakdown = (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {summary.per_question.map((q, i) => (
                                    <div key={i} style={{
                                        border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '0.9rem 1rem',
                                        background: 'var(--bg-secondary)'
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: '0.4rem' }}>
                                            <p style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600, lineHeight: 1.5 }}>Q{i + 1}. {q.question}</p>
                                            <ScoreBadge score={q.score} />
                                        </div>
                                        {q.missing?.length > 0 && (
                                            <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                                                Missing: {q.missing.join(' · ')}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )
                        return (
                            <>
                                <details style={{ textAlign: 'left', marginBottom: '1.75rem' }}>
                                    <summary className="no-print" style={{ cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                                        Question-by-question breakdown
                                    </summary>
                                    {breakdown}
                                </details>
                                {/* Print-only copy so collapsed disclosures still export fully */}
                                <div className="print-only" style={{ textAlign: 'left', marginBottom: '1.75rem' }}>
                                    <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>Question-by-question breakdown</p>
                                    {breakdown}
                                </div>
                            </>
                        )
                    })()}

                    <div className="no-print" style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                        <button onClick={() => downloadMarkdown(
                            `aura-interview-report-${new Date().toISOString().slice(0, 10)}.md`,
                            interviewSummaryToMarkdown(summary, role, level.split(' ')[0])
                        )} className="btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                            <FileDown size={15} /> Export Report (.md)
                        </button>
                        <button onClick={() => window.print()} className="btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                            <Printer size={15} /> Print / Save PDF
                        </button>
                    </div>

                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button onClick={() => { setPhase('setup'); setHistory([]); setFeedback(null); setFeedbackStructured(null); setQMeta({}) }} className="btn-ghost"
                            style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <RotateCcw size={15} />Try Again
                        </button>
                        <button onClick={() => { setPhase('setup'); setHistory([]); setFeedback(null); setFeedbackStructured(null); setQMeta({}) }} className="btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Target size={15} />New Interview
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )

    return null
}
