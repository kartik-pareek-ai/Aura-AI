import { BookOpen, CheckCircle, Clock, Lock } from 'lucide-react'

const STATUS_STYLES = {
    completed: {
        icon: <CheckCircle size={14} color="var(--success-soft)" />,
        dotColor: 'var(--success)',
        borderColor: 'rgba(var(--success-rgb),0.25)',
        bg: 'rgba(var(--success-rgb),0.07)',
        label: 'Completed',
        labelColor: 'var(--success-soft)',
    },
    current: {
        icon: <Clock size={14} color="var(--warning-soft)" />,
        dotColor: 'var(--primary)',
        borderColor: 'rgba(var(--accent-rgb),0.4)',
        bg: 'rgba(var(--accent-rgb),0.08)',
        label: 'Current',
        labelColor: 'var(--warning-soft)',
    },
    upcoming: {
        icon: <Lock size={14} color="var(--text-dim)" />,
        dotColor: 'var(--text-dim)',
        borderColor: 'rgba(var(--line-rgb),0.1)',
        bg: 'transparent',
        label: 'Upcoming',
        labelColor: 'var(--text-dim)',
    },
}

export default function RoadmapCard({ item, isLast }) {
    const s = STATUS_STYLES[item.status] || STATUS_STYLES.upcoming

    return (
        <div style={{ position: 'relative', paddingLeft: '44px', paddingBottom: isLast ? 0 : '1.5rem' }}>
            
            {!isLast && (
                <div style={{
                    position: 'absolute', left: '14px', top: '28px', bottom: 0,
                    width: '2px',
                    background: item.status === 'completed'
                        ? 'var(--success)'
                        : 'rgba(var(--line-rgb),0.12)',
                }} />
            )}

            
            <div style={{
                position: 'absolute', left: '0', top: '8px',
                width: '30px', height: '30px',
                borderRadius: '50%',
                background: item.status === 'current'
                    ? 'var(--primary)'
                    : item.status === 'completed'
                        ? 'rgba(var(--success-rgb),0.25)'
                        : 'rgba(var(--line-rgb),0.9)',
                border: `2px solid ${s.dotColor}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                zIndex: 2,
                boxShadow: item.status === 'current' ? '0 0 12px rgba(var(--accent-rgb),0.45)' : 'none',
            }}>
                {s.icon}
            </div>

            
            <div style={{
                background: s.bg,
                border: `1px solid ${s.borderColor}`,
                borderRadius: '14px',
                padding: '1rem 1.15rem',
                transition: 'all 0.2s',
            }}>
                <div className="flex items-center justify-between mb-2">
                    <div>
                        <span className="tnum" style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 500 }}>
                            Semester {item.semester}
                        </span>
                        <h4 style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '1px' }}>
                            {item.title}
                        </h4>
                    </div>
                    <span style={{
                        fontSize: '0.7rem', color: s.labelColor, fontWeight: 500,
                        background: `${s.bg || 'rgba(var(--line-rgb),0.1)'}`,
                        border: `1px solid ${s.borderColor}`,
                        borderRadius: '20px', padding: '0.18rem 0.55rem'
                    }}>
                        {s.label}
                    </span>
                </div>

                
                {(item.status === 'current' || item.status === 'completed') && (
                    <div className="flex flex-col gap-1">
                        {item.topics?.slice(0, 5).map(t => (
                            <div key={t} className="flex items-center gap-2" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                <BookOpen size={11} color="var(--primary)" style={{ flexShrink: 0 }} />
                                {t}
                            </div>
                        ))}
                    </div>
                )}

                {item.status === 'upcoming' && (
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                        {item.topics?.slice(0, 3).join(', ')}…
                    </p>
                )}
            </div>
        </div>
    )
}
