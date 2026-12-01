import { useState } from 'react'
import { ChevronDown, Hammer, Flag, BookOpen, Loader, Sparkles, RefreshCw, FileDown, Printer } from 'lucide-react'
import { auraApi } from '../api/auraApi'
import { roadmapPlanToMarkdown, downloadMarkdown } from '../utils/exportPlan'
import { MagneticButton } from './motion/MotionPrimitives.jsx'

function WeekRow({ week }) {
    return (
        <div style={{
            border: '1px solid var(--border-subtle)', borderRadius: 12,
            padding: '0.85rem 1rem', background: 'var(--bg-secondary)',
            display: 'flex', flexDirection: 'column', gap: '0.5rem'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{
                    minWidth: 34, height: 24, borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: 'rgba(var(--accent-rgb),0.12)', border: '1px solid rgba(var(--accent-rgb),0.3)',
                    color: 'var(--warning-soft)', fontSize: '0.72rem', fontWeight: 700
                }} className="tnum">W{week.week}</span>
                <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600 }}>{week.focus}</span>
            </div>
            {week.topics?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {week.topics.map((t, i) => (
                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            <BookOpen size={11} color="var(--primary)" />{t}
                        </span>
                    ))}
                </div>
            )}
            {week.build_task && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Hammer size={13} color="var(--secondary)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: 1.5 }}><span style={{ color: 'var(--secondary)', fontWeight: 600 }}>Build: </span>{week.build_task}</p>
                </div>
            )}
            {week.checkpoint && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Flag size={13} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: 1.5 }}><span style={{ color: 'var(--success)', fontWeight: 600 }}>Checkpoint: </span>{week.checkpoint}</p>
                </div>
            )}
        </div>
    )
}

function PhaseCard({ phase, index, defaultOpen }) {
    const [open, setOpen] = useState(defaultOpen)
    return (
        <div style={{
            border: `1px solid ${open ? 'rgba(var(--accent-rgb),0.35)' : 'var(--border-subtle)'}`,
            borderRadius: 16, background: 'var(--bg-card)', overflow: 'hidden',
            transition: 'border-color 0.2s ease'
        }}>
            <button
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                    padding: '1rem 1.25rem', background: 'transparent', border: 'none',
                    cursor: 'pointer', textAlign: 'left', fontFamily: "'Plus Jakarta Sans', sans-serif"
                }}
            >
                <span style={{
                    width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                    background: 'rgba(var(--accent-rgb),0.12)', border: '1px solid rgba(var(--accent-rgb),0.3)',
                    color: 'var(--warning-soft)', fontSize: '0.8rem', fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                }} className="tnum">{index + 1}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.95rem' }}>{phase.title}</span>
                    {phase.summary && (
                        <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {phase.summary}
                        </span>
                    )}
                </span>
                <span style={{
                    fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-dim)',
                    background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)',
                    borderRadius: 20, padding: '3px 10px', flexShrink: 0
                }} className="tnum">{phase.weeks?.length || 0} weeks</span>
                <ChevronDown size={16} color="var(--text-muted)" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease', flexShrink: 0 }} />
            </button>
            <div className={open ? 'mp-weeks' : 'mp-weeks mp-weeks-hidden'}>
                {(phase.weeks || []).map(w => <WeekRow key={w.week} week={w} />)}
            </div>
        </div>
    )
}

export default function MilestonePlan({ careerRole }) {
    const [weeks, setWeeks] = useState(12)
    const [focusArea, setFocusArea] = useState('')
    const [plan, setPlan] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const generate = async () => {
        setLoading(true); setError(''); setPlan(null)
        try {
            const data = await auraApi.getRoadmapPlan(careerRole, weeks, focusArea.trim())
            if (data.error) setError(data.error)
            else {
                setPlan(data)
                auraApi.recordHistory('roadmap_plan', {
                    career_role: data.career_role,
                    total_weeks: data.total_weeks,
                    focus_area: focusArea.trim(),
                    generated_by: data.generated_by,
                    phase_count: (data.phases || []).length,
                }).catch(() => {})
            }
        } catch (e) {
            setError(e.message || 'Could not generate the plan. Please try again.')
        }
        setLoading(false)
    }

    return (
        <div>
            {/* Controls */}
            <div className="glass-card" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                            Weeks available: <span className="tnum" style={{ color: 'var(--primary)' }}>{weeks}</span>
                        </label>
                        <input
                            type="range" min={4} max={26} step={1} value={weeks}
                            onChange={e => setWeeks(Number(e.target.value))}
                            style={{ width: '100%', accentColor: 'var(--primary)' }}
                            aria-label="Number of weeks"
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                            <span>4</span><span>26</span>
                        </div>
                    </div>
                    <div style={{ flex: '2 1 260px' }}>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                            Focus area <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>(optional)</span>
                        </label>
                        <input
                            value={focusArea}
                            onChange={e => setFocusArea(e.target.value.slice(0, 120))}
                            placeholder="e.g. backend-heavy, placements, freelance gigs…"
                            style={{
                                width: '100%', padding: '0.6rem 0.9rem', background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-input)', borderRadius: 10,
                                color: 'var(--text-primary)', fontSize: '0.85rem', fontFamily: "'Plus Jakarta Sans', sans-serif", outline: 'none'
                            }}
                        />
                    </div>
                    <MagneticButton onClick={generate} disabled={loading} className="btn-primary" style={{ padding: '0.65rem 1.4rem', fontSize: '0.88rem' }}>
                        {loading ? <Loader size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={15} />}
                        {plan ? 'Regenerate' : 'Generate Plan'}
                    </MagneticButton>
                </div>
            </div>

            {loading && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {[0, 1, 2].map(i => (
                        <div key={i} className="glass-card" style={{ padding: '1.25rem', opacity: 0.6 }}>
                            <div style={{ height: 16, width: '40%', borderRadius: 6, background: 'var(--border-subtle)', marginBottom: 12 }} />
                            <div style={{ height: 12, width: '90%', borderRadius: 6, background: 'var(--border-subtle)', marginBottom: 8 }} />
                            <div style={{ height: 12, width: '70%', borderRadius: 6, background: 'var(--border-subtle)' }} />
                        </div>
                    ))}
                    <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Designing your milestone plan…</p>
                </div>
            )}

            {error && (
                <div className="glass-card" style={{ padding: '1rem 1.25rem', borderColor: 'rgba(var(--danger-rgb),0.35)', background: 'rgba(var(--danger-rgb),0.08)' }}>
                    <p style={{ color: 'var(--danger-soft)', fontSize: '0.85rem' }}>{error}</p>
                </div>
            )}

            {plan && !loading && (
                <div style={{ animation: 'fadeIn 0.4s ease' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                            <h3 style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '1.05rem' }}>{plan.career_role} — {plan.total_weeks}-Week Plan</h3>
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 2 }}>
                                {plan.phases?.length || 0} phases · {plan.generated_by === 'knowledge_base' ? 'curated curriculum' : 'AI-generated'}
                            </p>
                        </div>
                        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button onClick={generate} disabled={loading} className="btn-ghost" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
                                <RefreshCw size={13} /> Regenerate
                            </button>
                            <button onClick={() => downloadMarkdown(
                                `aura-${(plan.career_role || 'career').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-plan-${new Date().toISOString().slice(0, 10)}.md`,
                                roadmapPlanToMarkdown(plan)
                            )} className="btn-ghost" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <FileDown size={13} /> Export .md
                            </button>
                            <button onClick={() => window.print()} className="btn-ghost" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Printer size={13} /> Print / PDF
                            </button>
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {(plan.phases || []).map((p, i) => (
                            <PhaseCard key={i} phase={p} index={i} defaultOpen={i === 0} />
                        ))}
                    </div>
                </div>
            )}

            {!plan && !loading && !error && (
                <div className="glass-card" style={{ padding: '2.5rem 1.5rem', textAlign: 'center' }}>
                    <Sparkles size={32} color="var(--primary)" style={{ margin: '0 auto 0.75rem', opacity: 0.7 }} />
                    <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: 4 }}>No plan yet</p>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', maxWidth: 420, margin: '0 auto' }}>
                        Pick your timeline and focus, then generate a phase-by-phase plan with weekly build tasks and checkpoints.
                    </p>
                </div>
            )}

            <style>{`
                .mp-weeks { padding: 0 1.25rem 1.25rem; display: flex; flex-direction: column; gap: 10px; }
                .mp-weeks-hidden { display: none; }
                @media print { .mp-weeks-hidden { display: flex !important; } }
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes fadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
            `}</style>
        </div>
    )
}
