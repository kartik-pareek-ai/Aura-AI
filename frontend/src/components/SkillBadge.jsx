export default function SkillBadge({ name, variant = 'default' }) {
    const colors = {
        default: { bg: 'rgba(var(--accent-rgb),0.12)', border: 'rgba(var(--accent-rgb),0.3)', color: 'var(--warning-soft)' },
        green: { bg: 'rgba(var(--success-rgb),0.1)', border: 'rgba(var(--success-rgb),0.25)', color: 'var(--success-soft)' },
        red: { bg: 'rgba(var(--danger-rgb),0.1)', border: 'rgba(var(--danger-rgb),0.25)', color: 'var(--danger-soft)' },
        cyan: { bg: 'rgba(var(--info-rgb),0.1)', border: 'rgba(var(--info-rgb),0.25)', color: 'var(--info-soft)' },
    }
    const c = colors[variant] || colors.default
    return (
        <span style={{
            display: 'inline-flex', alignItems: 'center',
            background: c.bg, border: `1px solid ${c.border}`,
            color: c.color, borderRadius: '20px',
            padding: '0.2rem 0.6rem', fontSize: '0.74rem', fontWeight: 500,
            whiteSpace: 'nowrap',
        }}>
            {name}
        </span>
    )
}
