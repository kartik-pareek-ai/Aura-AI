import { useState, useEffect, useCallback } from 'react'
import { History, FileText, Briefcase, MessageSquare, Trash2, RefreshCw, FileDown, Loader, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { auraApi } from '../api/auraApi'
import { resumeResultToMarkdown, jdAnalysisToMarkdown, interviewSummaryToMarkdown, downloadMarkdown } from '../utils/exportPlan'
import { RiseTitle, CountUp } from '../components/motion/MotionPrimitives.jsx'

const KIND_META = {
    resume_analysis: { label: 'Resume Analyses', icon: FileText, color: 'var(--primary)' },
    jd_analysis: { label: 'JD Reports', icon: Briefcase, color: 'var(--info)' },
    interview_session: { label: 'Mock Interviews', icon: MessageSquare, color: 'var(--success)' },
    roadmap_plan: { label: 'Roadmap Plans', icon: TrendingUp, color: 'var(--warning)' },
}

const fmtDate = (ts) => new Date(ts * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

const atsColor = { High: 'var(--success)', Medium: 'var(--warning)', Low: 'var(--danger)' }
const gradeColor = { green: 'var(--success)', blue: 'var(--info)', yellow: 'var(--warning)', red: 'var(--danger)' }

function ScoreDelta({ score, previous }) {
    if (score == null || previous == null) return null
    const diff = score - previous
    if (diff === 0) return <span style={{ color: 'var(--text-dim)', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Minus size={12} /> vs last</span>
    const up = diff > 0
    return (
        <span style={{ color: up ? 'var(--success)' : 'var(--danger)', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {up ? '+' : ''}{diff} vs last
        </span>
    )
}

const Chip = ({ children, color = 'var(--text-muted)' }) => (
    <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color }}>{children}</span>
)

function ResumeCard({ ev, prevScore }) {
    const p = ev.payload || {}
    const score = p.overall_score ?? p.score
    const ats = p.ats_level || p.ats_compatibility || ''
    return (
        <div className="glass-card" style={{ padding: '1rem 1.25rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        {score != null ? (
                            <CountUp value={score} style={{ fontSize: '1.4rem', fontWeight: 800, color: score >= 75 ? 'var(--success)' : score >= 50 ? 'var(--warning)' : 'var(--danger)', fontFamily: "'Plus Jakarta Sans', sans-serif", display: 'inline-block' }} />
                        ) : (
                            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-muted)' }}>—</span>
                        )}
                        <span className="tnum" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>/100</span>
                        <ScoreDelta score={score} previous={prevScore} />
                        {ats && <Chip color={atsColor[ats] || 'var(--text-muted)'}>ATS {ats}</Chip>}
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 4 }}>
                        {fmtDate(ev.created_at)}{p.filename ? ` · ${p.filename}` : ''}
                    </p>
                    {p.verdict && <p style={{ color: 'var(--text-primary)', fontSize: '0.85rem', marginTop: 6, maxWidth: 560 }}>{p.verdict}</p>}
                    {(p.skill_gaps || []).length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {p.skill_gaps.slice(0, 5).map((g, i) => <Chip key={i} color="var(--danger-soft)">{g}</Chip>)}
                        </div>
                    )}
                </div>
                <button onClick={() => downloadMarkdown(`aura-resume-${ev.id}.md`, resumeResultToMarkdown(p))}
                    className="btn-ghost no-print" style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <FileDown size={13} /> Export
                </button>
            </div>
        </div>
    )
}

function JdCard({ ev }) {
    const p = ev.payload || {}
    return (
        <div className="glass-card" style={{ padding: '1rem 1.25rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <p style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.95rem' }}>
                        {p.target_role || 'General role'}
                    </p>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 2 }}>{fmtDate(ev.created_at)}</p>
                    {p.role_fit_summary && <p style={{ color: 'var(--text-primary)', fontSize: '0.83rem', marginTop: 6, maxWidth: 560 }}>{p.role_fit_summary}</p>}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <Chip>{(p.matched_skills || []).length} matched</Chip>
                        <Chip color="var(--danger-soft)">{(p.missing_jd_requirements || []).length} missing</Chip>
                        <Chip color="var(--info-soft)">{(p.interview_focus_topics || []).length} focus topics</Chip>
                    </div>
                </div>
                <button onClick={() => downloadMarkdown(`aura-jd-${ev.id}.md`, jdAnalysisToMarkdown(p, { targetRole: p.target_role }))}
                    className="btn-ghost no-print" style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <FileDown size={13} /> Export
                </button>
            </div>
        </div>
    )
}

function InterviewCard({ ev }) {
    const p = ev.payload || {}
    const gc = gradeColor[p.grade_color] || 'var(--warning)'
    return (
        <div className="glass-card" style={{ padding: '1rem 1.25rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className="tnum" style={{ fontSize: '1.2rem', fontWeight: 800, color: gc, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{p.grade || '—'}</span>
                        <span className="tnum" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{p.overall_score != null ? `${p.overall_score}%` : ''}</span>
                        <Chip>{p.role || 'Role'} · {p.level || ''}</Chip>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 4 }}>{fmtDate(ev.created_at)} · {p.total_questions || (p.scores || []).length} questions</p>
                    {(p.focus_areas_to_improve || []).length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {p.focus_areas_to_improve.slice(0, 5).map((t, i) => <Chip key={i} color="var(--warning)">{String(t).replace(/_/g, ' ')}</Chip>)}
                        </div>
                    )}
                </div>
                <button onClick={() => downloadMarkdown(`aura-interview-${ev.id}.md`, interviewSummaryToMarkdown(p, p.role || 'Role', (p.level || '').split(' ')[0]))}
                    className="btn-ghost no-print" style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <FileDown size={13} /> Export
                </button>
            </div>
        </div>
    )
}

export default function HistoryPage() {
    const [events, setEvents] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [clearing, setClearing] = useState(false)

    const load = useCallback(async () => {
        setLoading(true); setError('')
        try {
            const data = await auraApi.getHistory('', 100)
            setEvents(data.events || [])
        } catch (e) {
            setError(e.message || 'Could not load history.')
        }
        setLoading(false)
    }, [])

    useEffect(() => { load() }, [load])

    const clearAll = async () => {
        if (!window.confirm('Clear all saved history for this browser? This cannot be undone.')) return
        setClearing(true); setError('')
        try {
            await auraApi.clearHistory()
            setEvents([])
        } catch (e) {
            setError(e.message || 'Could not clear history. Please try again.')
        }
        setClearing(false)
    }

    const byKind = (kind) => events.filter(e => e.kind === kind)
    const resumeEvents = byKind('resume_analysis')

    return (
        <div className="page-enter" style={{ minHeight: 'calc(100vh - 100px)', padding: '2rem 1rem' }}>
            <div style={{ maxWidth: 860, margin: '0 auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: '0.75rem' }}>
                            <div style={{ padding: '0.5rem', borderRadius: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
                                <History size={22} color="var(--primary)" />
                            </div>
                        </div>
                        <h1 className="logo-text" style={{ fontSize: '2rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                            <RiseTitle text="History" />{' '}
                            <RiseTitle text="&" delay={0.1} />{' '}
                            <RiseTitle text="Progress" className="logo-text-ai" delay={0.2} />
                        </h1>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                            Your resume scores, JD reports, and interview results — saved privately in this browser's workspace.
                        </p>
                    </div>
                    <div className="no-print" style={{ display: 'flex', gap: 8 }}>
                        <button onClick={load} disabled={loading || clearing} className="btn-ghost" style={{ padding: '0.5rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <RefreshCw size={14} /> Refresh
                        </button>
                        {events.length > 0 && (
                            <button onClick={clearAll} disabled={clearing || loading} className="btn-ghost" style={{ padding: '0.5rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--danger-soft)' }}>
                                <Trash2 size={14} /> {clearing ? 'Clearing…' : 'Clear'}
                            </button>
                        )}
                    </div>
                </div>

                {error && (
                    <div style={{ padding: '0.8rem 1rem', marginBottom: '1.25rem', background: 'rgba(var(--danger-rgb),0.1)', border: '1px solid rgba(var(--danger-rgb),0.35)', borderRadius: 10, color: 'var(--danger-soft)', fontSize: '0.85rem' }}>{error}</div>
                )}

                {loading ? (
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
                        <Loader size={28} color="var(--primary)" style={{ animation: 'spin 1s linear infinite' }} />
                    </div>
                ) : events.length === 0 ? (
                    <div className="glass-card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
                        <History size={36} color="var(--text-dim)" style={{ margin: '0 auto 1rem' }} />
                        <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>No history yet</p>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1.25rem' }}>
                            Analyze a resume, run a JD check, or finish a mock interview — results will appear here.
                        </p>
                    </div>
                ) : (
                    <>
                        {resumeEvents.length > 0 && (
                            <section style={{ marginBottom: '2rem' }}>
                                <h2 style={{ color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <FileText size={16} color="var(--primary)" /> Resume Score Progression
                                </h2>
                                {resumeEvents.map((ev, i) => (
                                    <ResumeCard key={ev.id} ev={ev} prevScore={resumeEvents[i + 1]?.payload?.overall_score ?? resumeEvents[i + 1]?.payload?.score} />
                                ))}
                            </section>
                        )}

                        {byKind('jd_analysis').length > 0 && (
                            <section style={{ marginBottom: '2rem' }}>
                                <h2 style={{ color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <Briefcase size={16} color="var(--info)" /> JD Alignment Reports
                                </h2>
                                {byKind('jd_analysis').map(ev => <JdCard key={ev.id} ev={ev} />)}
                            </section>
                        )}

                        {byKind('interview_session').length > 0 && (
                            <section style={{ marginBottom: '2rem' }}>
                                <h2 style={{ color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <MessageSquare size={16} color="var(--success)" /> Mock Interview Sessions
                                </h2>
                                {byKind('interview_session').map(ev => <InterviewCard key={ev.id} ev={ev} />)}
                            </section>
                        )}

                        {byKind('roadmap_plan').length > 0 && (
                            <section>
                                <h2 style={{ color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.75rem' }}>
                                    Roadmap Plans
                                </h2>
                                {byKind('roadmap_plan').map(ev => {
                                    const p = ev.payload || {}
                                    const md = [
                                        `# Aura AI — ${p.career_role || 'Career'} Milestone Plan`,
                                        `*Recorded ${new Date(ev.created_at * 1000).toISOString().slice(0, 10)}*`,
                                        '',
                                        `- **Role:** ${p.career_role || 'N/A'}`,
                                        `- **Duration:** ${p.total_weeks ?? '?'} weeks`,
                                        `- **Phases:** ${p.phase_count ?? '?'} phases`,
                                        p.focus_area ? `- **Focus:** ${p.focus_area}` : '',
                                        p.generated_by ? `- **Source:** ${p.generated_by === 'knowledge_base' ? 'curated curriculum' : 'AI-generated'}` : '',
                                        '',
                                        '_Full plan details were not retained in history — regenerate from Roadmaps to export the complete schedule._',
                                    ].filter(Boolean).join('\n')
                                    return (
                                        <div key={ev.id} className="glass-card" style={{ padding: '1rem 1.25rem', marginBottom: '0.75rem' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{p.career_role || 'Plan'}</span>
                                                    {' '}· {p.total_weeks ?? '?'} weeks{p.phase_count ? ` · ${p.phase_count} phases` : ''} · {fmtDate(ev.created_at)}
                                                </div>
                                                <button onClick={() => downloadMarkdown(`aura-roadmap-${ev.id}.md`, md)}
                                                    className="btn-ghost no-print" style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                                    <FileDown size={13} /> Export
                                                </button>
                                            </div>
                                        </div>
                                    )
                                })}
                            </section>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
