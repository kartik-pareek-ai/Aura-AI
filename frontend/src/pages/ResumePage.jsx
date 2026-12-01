import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, FileText, CheckCircle, AlertCircle, Loader, BarChart3, Zap, TrendingUp, Target, RefreshCw, Briefcase, FileDown, Printer, MessagesSquare } from 'lucide-react'
import { auraApi } from '../api/auraApi'
import { resumeResultToMarkdown, jdAnalysisToMarkdown, downloadMarkdown } from '../utils/exportPlan'

const ScoreRing = ({ score, size = 120 }) => {
    const r = 46
    const circ = 2 * Math.PI * r
    const dash = (score / 100) * circ
    const color = score >= 75 ? 'var(--success)' : score >= 50 ? 'var(--warning)' : 'var(--danger)' 
    return (
        <svg width={size} height={size} viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
            <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8"
                strokeDasharray={`${dash} ${circ}`} strokeDashoffset={circ * 0.25}
                strokeLinecap="round" style={{ transition: 'stroke-dasharray 1s ease', filter: `drop-shadow(0 0 6px rgba(0,0,0,0.05))` }} />
            <text x="50" y="46" textAnchor="middle" fill={color} fontSize="20" fontWeight="700" fontFamily="Figtree, sans-serif">{score}</text>
            <text x="50" y="60" textAnchor="middle" fill="var(--text-muted)" fontSize="9">/100</text>
        </svg>
    )
}

const SectionBar = ({ label, score, max }) => {
    const pct = max > 0 ? (score / max) * 100 : 0
    const color = pct >= 75 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)'
    return (
        <div style={{ marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{label}</span>
                <span style={{ color, fontWeight: 600 }}>{score}/{max}</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, borderRadius: 3, background: color, transition: 'width 1s ease' }} />
            </div>
        </div>
    )
}

const CategoryBar = ({ label, score }) => (
    <SectionBar label={label} score={score} max={100} />
)

const BulletRewrite = ({ item, index }) => (
    <div style={{
        border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '0.9rem 1rem',
        background: 'var(--bg-secondary)', marginBottom: '0.75rem'
    }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)', letterSpacing: '0.04em' }}>BULLET {index + 1}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--danger)', fontSize: '0.75rem', fontWeight: 700, marginTop: 2, flexShrink: 0 }}>BEFORE</span>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: 1.55 }}>{item.original}</p>
            </div>
            {item.improved && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--success)', fontSize: '0.75rem', fontWeight: 700, marginTop: 2, flexShrink: 0 }}>AFTER</span>
                    <p style={{ color: 'var(--text-primary)', fontSize: '0.84rem', lineHeight: 1.55 }}>{item.improved}</p>
                </div>
            )}
        </div>
    </div>
)

const BadgeList = ({ items, variant = 'gap' }) => {
    if (!items?.length) return null
    const styles = variant === 'gap'
        ? { background: 'rgba(224,123,106,0.1)', border: '1px solid rgba(224,123,106,0.35)', color: 'var(--danger-soft)' }
        : { background: 'rgba(127,168,201,0.1)', border: '1px solid rgba(127,168,201,0.35)', color: 'var(--info-soft)' }
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {items.map((item, i) => (
                <span key={i} style={{
                    padding: '5px 12px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 600,
                    ...styles
                }}>{item}</span>
            ))}
        </div>
    )
}

export default function ResumePage() {
    const navigate = useNavigate()
    const [mode, setMode] = useState('upload') 
    const [text, setText] = useState('')
    const [file, setFile] = useState(null)
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState(null)
    const [error, setError] = useState('')
    const [jdText, setJdText] = useState('')
    const [jdRole, setJdRole] = useState('')
    const [jdLoading, setJdLoading] = useState(false)
    const [jdResult, setJdResult] = useState(null)
    const [jdResultRole, setJdResultRole] = useState('')
    const [jdError, setJdError] = useState('')
    const [extracted, setExtracted] = useState(null)   // { filename, text }
    const [extracting, setExtracting] = useState(false)
    const fileRef = useRef()
    const selectionRef = useRef(0)

    const pickFile = async (f) => {
        if (!f) return
        const token = ++selectionRef.current
        if (f.size > 3 * 1024 * 1024) { setError('File is over the 3MB limit. Please upload a smaller file.'); setFile(null); setExtracted(null); setExtracting(false); return }
        setFile(f); setError(''); setExtracted(null)
        setExtracting(true)
        try {
            const data = await auraApi.extractResumeFile(f)
            if (token === selectionRef.current) setExtracted({ filename: data.filename || f.name, text: data.text || '' })
        } catch (e) {
            // Extraction failed (scanned/corrupt) — fall back to direct file analysis
            if (token === selectionRef.current) setError(e.message || 'Could not extract text from this file.')
        }
        if (token === selectionRef.current) setExtracting(false)
    }

    const handleDrop = (e) => {
        e.preventDefault()
        pickFile(e.dataTransfer.files[0])
    }

    const analyze = async () => {
        if (mode === 'upload' && extracting) return
        setLoading(true); setError(''); setResult(null)
        try {
            let data
            if (mode === 'paste') {
                if (text.trim().length < 50) { setError('Resume text too short! Please paste your complete resume.'); setLoading(false); return }
                data = await auraApi.analyzeResumeText(text)
            } else {
                if (!file) { setError('Please select or drop a resume file.'); setLoading(false); return }
                // Prefer the extracted (optionally edited) text when available
                if (extracted?.text?.trim()) {
                    data = await auraApi.analyzeResumeText(extracted.text)
                } else {
                    data = await auraApi.analyzeResumeFile(file)
                }
            }
            if (data.error) { setError(data.error) } else {
                setResult(data)
                // Fire-and-forget history record for progress tracking
                auraApi.recordHistory('resume_analysis', {
                    score: data.overall_score ?? data.score,
                    overall_score: data.overall_score,
                    ats_level: data.ats_level || data.ats_compatibility || '',
                    ats_compatibility: data.ats_compatibility,
                    category_scores: data.category_scores || {},
                    section_scores: data.section_scores || {},
                    strengths: data.strengths || [],
                    skill_gaps: data.skill_gaps || [],
                    bullet_rewrites: (data.bullet_rewrites || []).slice(0, 6),
                    missing_keywords: data.missing_keywords || [],
                    verdict: data.verdict || '',
                    analysis: data.analysis_summary || data.analysis || '',
                    word_count: data.word_count,
                    filename: extracted?.filename || file?.name || '',
                }).catch(() => {})
            }
        } catch (e) {
            setError(e.message || 'Could not reach the server. Check your connection and try again.')
        }
        setLoading(false)
    }

    const analyzeJd = async () => {
        const trimmed = jdText.trim()
        if (trimmed.length < 100) {
            setJdError('Paste the full job description (at least 100 characters).')
            return
        }
        setJdLoading(true); setJdError(''); setJdResult(null)
        const submittedRole = jdRole.trim()
        try {
            // Attach the pasted resume text when available so alignment is resume-aware
            const resumeSnippet = mode === 'paste' ? text.trim().slice(0, 12000) : ''
            const data = await auraApi.analyzeJd({ jdText: trimmed, resumeText: resumeSnippet, targetRole: submittedRole })
            if (data.error) setJdError(data.error)
            else {
                setJdResult(data)
                setJdResultRole(submittedRole)
                auraApi.recordHistory('jd_analysis', {
                    target_role: submittedRole,
                    matched_skills: data.matched_skills || [],
                    missing_jd_requirements: data.missing_jd_requirements || [],
                    role_fit_summary: data.role_fit_summary || '',
                    interview_focus_topics: data.interview_focus_topics || [],
                    priority_actions: data.priority_actions || [],
                }).catch(() => {})
            }
        } catch (e) {
            setJdError(e.message || 'Could not reach the server. Check your connection and try again.')
        }
        setJdLoading(false)
    }

    const exportResumePlan = () => {
        if (!result) return
        downloadMarkdown(`aura-resume-action-plan-${new Date().toISOString().slice(0, 10)}.md`, resumeResultToMarkdown(result))
    }

    const exportJdPlan = () => {
        if (!jdResult) return
        downloadMarkdown(`aura-jd-alignment-${new Date().toISOString().slice(0, 10)}.md`, jdAnalysisToMarkdown(jdResult))
    }

    const atsColor = { High: 'var(--success)', Medium: 'var(--warning)', Low: 'var(--danger)' }

    return (
        <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 1rem' }}>
            <div style={{ maxWidth: 860, margin: '0 auto' }}>
                
                <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: '0.75rem' }}>
                        <div style={{ padding: '0.5rem', borderRadius: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}>
                            <FileText size={22} color="var(--primary)" />
                        </div>
                    </div>
                    <h1 className="logo-text" style={{ fontSize: '2.2rem', display: 'block', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                        Resume <span className="logo-text-ai">Analyzer</span>
                    </h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
                        AI-powered resume scoring with ATS analysis — get a score out of 100 + actionable improvements
                    </p>
                </div>

                
                <div style={{ display: 'flex', gap: 8, marginBottom: '1.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 4, maxWidth: 380, margin: '0 auto 1.5rem' }}>
                    {['upload', 'paste'].map(m => (
                        <button key={m} onClick={() => setMode(m)}
                            style={{
                                flex: 1, padding: '0.5rem', borderRadius: 9, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', fontFamily: 'Figtree, sans-serif',
                                background: mode === m ? 'var(--primary)' : 'transparent',
                                color: mode === m ? 'white' : 'var(--text-muted)', transition: 'all 0.2s',
                                boxShadow: mode === m ? 'var(--shadow-sm)' : 'none'
                            }}>
                            {m === 'upload' ? 'Upload File' : 'Paste Text'}
                        </button>
                    ))}
                </div>

                
                <div className="glass-card" style={{ padding: '1.75rem', marginBottom: '1.5rem' }}>
                    {mode === 'upload' ? (
                        <>
                        <div onDragOver={e => e.preventDefault()} onDrop={handleDrop}
                            onClick={() => fileRef.current.click()}
                            onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    fileRef.current?.click()
                                }
                            }}
                            role="button"
                            tabIndex={0}
                            aria-label="Upload resume file"
                            style={{
                                border: `2px dashed ${file ? 'var(--primary)' : 'var(--border-input)'}`,
                                borderRadius: 14, padding: '3rem 2rem', textAlign: 'center', cursor: 'pointer',
                                background: file ? 'var(--bg-secondary)' : 'var(--bg-card)', transition: 'all 0.2s'
                            }}>
                            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" style={{ display: 'none' }}
                                onChange={e => {
                                    const f = e.target.files[0]
                                    e.target.value = ''
                                    pickFile(f)
                                }} />
                            {file ? (
                                <div>
                                    <CheckCircle size={40} color="var(--success)" style={{ margin: '0 auto 0.75rem' }} />
                                    <p style={{ color: 'var(--success-soft)', fontWeight: 600 }}>{file.name}</p>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 4 }}>
                                        {(file.size / 1024).toFixed(1)} KB{extracting ? ' • Extracting text…' : extracted ? ' • Text extracted — review below' : ''}
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <Upload size={40} color="var(--primary)" style={{ margin: '0 auto 0.75rem' }} />
                                    <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 4 }}>Drag & drop your resume</p>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.83rem' }}>PDF, DOCX, or TXT • Max 3MB</p>
                                </div>
                            )}
                        </div>
                        {extracted && (
                            <div style={{ marginTop: '1rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 600 }}>
                                        Extracted text — edit anything before analyzing
                                    </span>
                                    <span style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>{extracted.text.length.toLocaleString()} chars</span>
                                </div>
                                <textarea value={extracted.text}
                                    onChange={e => setExtracted(prev => ({ ...prev, text: e.target.value }))}
                                    style={{
                                        width: '100%', minHeight: 180, background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                                        borderRadius: 12, padding: '1rem', color: 'var(--text-primary)', fontSize: '0.85rem', fontFamily: 'Figtree, sans-serif',
                                        resize: 'vertical', outline: 'none', lineHeight: 1.6
                                    }} />
                            </div>
                        )}
                        </>
                    ) : (
                        <textarea value={text} onChange={e => setText(e.target.value)}
                            placeholder="Paste your full resume text here…&#10;&#10;Example:&#10;Name: Alex Kumar&#10;Email: alex@email.com&#10;Skills: Python, React, Machine Learning...&#10;Experience: ..."
                            style={{
                                width: '100%', minHeight: 280, background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                                borderRadius: 12, padding: '1rem', color: 'var(--text-primary)', fontSize: '0.88rem', fontFamily: 'Figtree, sans-serif',
                                resize: 'vertical', outline: 'none', lineHeight: 1.6
                            }} />
                    )}

                    {error && (
                        <div style={{
                            display: 'flex', gap: 8, alignItems: 'center', marginTop: '1rem', padding: '0.75rem 1rem',
                            background: 'rgba(224,123,106,0.1)', border: '1px solid rgba(224,123,106,0.35)', borderRadius: 10
                        }}>
                            <AlertCircle size={16} color="#e07b6a" />
                            <p style={{ color: '#eda894', fontSize: '0.85rem' }}>{error}</p>
                        </div>
                    )}

                    <button onClick={analyze} disabled={loading || (mode === 'upload' && extracting)}
                        className="btn-primary" style={{ width: '100%', marginTop: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0.85rem', fontSize: '1rem', opacity: loading || (mode === 'upload' && extracting) ? 0.7 : 1 }}>
                        {loading ? <><Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />Analyzing your resume…</>
                            : extracting && mode === 'upload' ? <><Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />Extracting text…</>
                            : <><Zap size={18} />Analyze Resume</>}
                    </button>
                </div>

                {/* JD Tailored Analysis */}
                <div className="glass-card" style={{ padding: '1.75rem', marginBottom: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '0.75rem' }}>
                        <Briefcase size={18} color="var(--primary)" />
                        <h3 style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '1rem' }}>Target Job Description</h3>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '1rem' }}>
                        Paste a JD to get matched/missing skills, a role-fit summary, and interview focus topics.{mode === 'paste' && text.trim().length >= 50 ? ' Your pasted resume text will be included automatically.' : ''}
                    </p>
                    <input
                        value={jdRole}
                        onChange={e => setJdRole(e.target.value.slice(0, 80))}
                        placeholder="Target role (optional) — e.g. Backend Engineer, Product Analyst…"
                        style={{
                            width: '100%', marginBottom: '0.75rem', padding: '0.65rem 1rem', background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-input)', borderRadius: 10, color: 'var(--text-primary)',
                            fontSize: '0.88rem', fontFamily: 'Figtree, sans-serif', outline: 'none'
                        }} />
                    <textarea value={jdText} onChange={e => setJdText(e.target.value)}
                        placeholder="Paste the full job description here (responsibilities, requirements, skills)…"
                        style={{
                            width: '100%', minHeight: 140, background: 'var(--bg-secondary)', border: '1px solid var(--border-input)',
                            borderRadius: 12, padding: '1rem', color: 'var(--text-primary)', fontSize: '0.88rem', fontFamily: 'Figtree, sans-serif',
                            resize: 'vertical', outline: 'none', lineHeight: 1.6
                        }} />

                    {jdError && (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: '0.75rem', padding: '0.7rem 1rem', background: 'rgba(224,123,106,0.1)', border: '1px solid rgba(224,123,106,0.35)', borderRadius: 10 }}>
                            <AlertCircle size={15} color="#e07b6a" />
                            <p style={{ color: '#eda894', fontSize: '0.83rem' }}>{jdError}</p>
                        </div>
                    )}

                    <button onClick={analyzeJd} disabled={jdLoading}
                        className="btn-primary no-print" style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0.75rem', fontSize: '0.95rem', opacity: jdLoading ? 0.7 : 1 }}>
                        {jdLoading ? <><Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />Analyzing JD…</> : <><Zap size={16} />Analyze Job Fit</>}
                    </button>

                    {jdResult && (
                        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-subtle)', animation: 'fadeIn 0.4s ease' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
                                <h4 style={{ color: 'var(--primary)', fontWeight: 700 }}>JD Alignment Report</h4>
                                <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    <button onClick={() => {
                                        const focusBits = [
                                            ...(jdResult.missing_jd_requirements || []).slice(0, 3),
                                            ...(jdResult.interview_focus_topics || []).slice(0, 3),
                                        ].join(', ').slice(0, 150)
                                        navigate('/interview', {
                                            state: {
                                                role: jdResultRole || 'Software Engineer',
                                                focusArea: focusBits,
                                                autostart: true,
                                            }
                                        })
                                    }} className="btn-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <MessagesSquare size={13} /> Practice These Gaps
                                    </button>
                                    <button onClick={exportJdPlan} className="btn-ghost" style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <FileDown size={13} /> Export .md
                                    </button>
                                    <button onClick={() => window.print()} className="btn-ghost" style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <Printer size={13} /> Print / PDF
                                    </button>
                                </div>
                            </div>

                            {jdResult.role_fit_summary && (
                                <div style={{ padding: '0.85rem 1rem', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', marginBottom: '1rem' }}>
                                    <p style={{ color: 'var(--text-primary)', fontSize: '0.88rem', lineHeight: 1.6 }}>{jdResult.role_fit_summary}</p>
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
                                <div>
                                    <h5 style={{ color: 'var(--success)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.6rem' }}>Matched Skills</h5>
                                    <BadgeList items={jdResult.matched_skills} variant="keyword" />
                                </div>
                                <div>
                                    <h5 style={{ color: 'var(--danger)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.6rem' }}>Missing Requirements</h5>
                                    <BadgeList items={jdResult.missing_jd_requirements} variant="gap" />
                                </div>
                            </div>

                            {jdResult.interview_focus_topics?.length > 0 && (
                                <div style={{ marginTop: '1.25rem' }}>
                                    <h5 style={{ color: 'var(--info)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.6rem' }}>Interview Focus Topics</h5>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        {jdResult.interview_focus_topics.map((t, i) => (
                                            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                                                <Target size={13} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />{t}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {jdResult.priority_actions?.length > 0 && (
                                <div style={{ marginTop: '1.25rem' }}>
                                    <h5 style={{ color: 'var(--warning)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.6rem' }}>Priority Actions</h5>
                                    <ol style={{ marginLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--text-primary)', fontSize: '0.86rem', lineHeight: 1.55 }}>
                                        {jdResult.priority_actions.map((a, i) => <li key={i}>{a}</li>)}
                                    </ol>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                
                {result && (
                    <div style={{ animation: 'fadeIn 0.5s ease' }}>

                        {/* Score overview */}
                        <div className="glass-card" style={{ padding: '1.75rem', marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                <ScoreRing score={result.overall_score ?? result.score} size={130} />
                                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Overall Score</span>
                            </div>
                            <div style={{ flex: 1, minWidth: 220 }}>
                                <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                                    <button onClick={exportResumePlan} className="btn-ghost" style={{ padding: '0.4rem 0.85rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <FileDown size={13} /> Export Action Plan (.md)
                                    </button>
                                    <button onClick={() => window.print()} className="btn-ghost" style={{ padding: '0.4rem 0.85rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <Printer size={13} /> Print / Save PDF
                                    </button>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem', flexWrap: 'wrap' }}>
                                    <span style={{
                                        padding: '4px 14px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600,
                                        background: `rgba(${result.ats_level === 'High' ? '16, 185, 129' : result.ats_level === 'Medium' ? '245, 158, 11' : '239, 68, 68'},0.1)`,
                                        color: atsColor[result.ats_level] || '#F59E0B',
                                        border: `1px solid ${atsColor[result.ats_level] || '#F59E0B'}`
                                    }}>
                                        ATS: {result.ats_level || 'Medium'}
                                    </span>
                                    {result.word_count > 0 && (
                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{result.word_count} words</span>
                                    )}
                                </div>
                                {result.ats_reason && (
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '0.75rem', fontStyle: 'italic' }}>{result.ats_reason}</p>
                                )}
                                {result.category_scores ? (
                                    <div>
                                        <CategoryBar label="Skills Match" score={result.category_scores.skills_match || 0} />
                                        <CategoryBar label="Project Impact" score={result.category_scores.project_impact || 0} />
                                        <CategoryBar label="Clarity & Formatting" score={result.category_scores.clarity_formatting || 0} />
                                    </div>
                                ) : result.section_scores && Object.keys(result.section_scores).length > 0 ? (
                                    <div>
                                        <SectionBar label="Format & Structure" score={result.section_scores.format || 0} max={20} />
                                        <SectionBar label="Keywords & ATS" score={result.section_scores.keywords || 0} max={25} />
                                        <SectionBar label="Work Experience" score={result.section_scores.experience || 0} max={25} />
                                        <SectionBar label="Skills" score={result.section_scores.skills || 0} max={20} />
                                        <SectionBar label="Education" score={result.section_scores.education || 0} max={10} />
                                    </div>
                                ) : (
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>See detailed analysis below for section breakdown.</p>
                                )}
                            </div>
                        </div>

                        {/* Verdict */}
                        {result.verdict && (
                            <div className="glass-card" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', borderLeft: '3px solid var(--primary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.4rem' }}>
                                    <Target size={15} color="var(--primary)" />
                                    <span style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem' }}>Verdict</span>
                                </div>
                                <p style={{ color: 'var(--text-primary)', fontSize: '0.9rem', lineHeight: 1.65 }}>{result.verdict}</p>
                            </div>
                        )}

                        {/* Strengths + Gaps */}
                        {(result.strengths?.length > 0 || result.skill_gaps?.length > 0 || result.missing_keywords?.length > 0) && (
                            <div className="glass-card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                                    {result.strengths?.length > 0 && (
                                        <div>
                                            <h3 style={{ color: 'var(--success)', fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem' }}>
                                                <TrendingUp size={16} /> What's Working
                                            </h3>
                                            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                {result.strengths.map((s, i) => (
                                                    <li key={i} style={{ color: 'var(--text-primary)', fontSize: '0.85rem', lineHeight: 1.55, paddingLeft: '1.1rem', position: 'relative' }}>
                                                        <span style={{ position: 'absolute', left: 0, color: 'var(--success)' }}>•</span>{s}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    {result.skill_gaps?.length > 0 && (
                                        <div>
                                            <h3 style={{ color: 'var(--danger)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.95rem' }}>Skill Gaps</h3>
                                            <BadgeList items={result.skill_gaps} variant="gap" />
                                        </div>
                                    )}
                                </div>
                                {result.missing_keywords?.length > 0 && (
                                    <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-subtle)' }}>
                                        <h3 style={{ color: 'var(--info)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Missing ATS Keywords</h3>
                                        <BadgeList items={result.missing_keywords} variant="keyword" />
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Bullet rewrites */}
                        {result.bullet_rewrites?.length > 0 && (
                            <div className="glass-card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
                                <h3 style={{ color: 'var(--primary)', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <RefreshCw size={17} /> Bullet-Point Upgrades
                                </h3>
                                {result.bullet_rewrites.map((item, i) => (
                                    <BulletRewrite key={i} item={item} index={i} />
                                ))}
                            </div>
                        )}

                        {/* Summary / detailed analysis */}
                        {result.analysis && (
                            <div className="glass-card" style={{ padding: '1.75rem' }}>
                                <h3 style={{ color: 'var(--primary)', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <BarChart3 size={18} /> {result.category_scores ? 'Analysis Summary' : 'Detailed Analysis'}
                                </h3>
                                <div className="markdown-content" style={{ whiteSpace: 'pre-wrap', color: 'var(--text-primary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
                                    {result.analysis}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <style>{`@keyframes spin { to { transform: rotate(360deg); } } @keyframes fadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }`}</style>
        </div>
    )
}
