import { TrendingUp, DollarSign, BarChart3, Cpu, Bot, Globe, ShieldCheck, Target } from 'lucide-react'
import SkillBadge from './SkillBadge.jsx'

const ROLE_ICONS = {
    data_scientist: BarChart3,
    ml_engineer: Cpu,
    ai_engineer: Bot,
    full_stack_developer: Globe,
    cyber_security_analyst: ShieldCheck,
}

export default function CareerCard({ career, onClick }) {
    const Icon = ROLE_ICONS[career.key] || Target
    return (
        <div
            onClick={() => onClick && onClick(career)}
            className="glass-card card-lift p-5 cursor-pointer"
            style={{ position: 'relative', overflow: 'hidden' }}
        >

            <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                    <div className="icon-tile w-11 h-11">
                        <Icon size={20} color="var(--primary)" />
                    </div>
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: '1.05rem', color: '#f0f0ff', marginBottom: '0.15rem' }}>
                            {career.title}
                        </h3>
                        <div className="flex items-center gap-1 tnum" style={{ color: 'var(--secondary)', fontSize: '0.78rem', fontWeight: 500 }}>
                            <DollarSign size={11} />
                            <span>{career.salary_range?.fresher} → {career.salary_range?.senior}</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-1" style={{
                    fontSize: '0.7rem', color: '#86efac', fontWeight: 500,
                    background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)',
                    borderRadius: '20px', padding: '0.2rem 0.55rem'
                }}>
                    <TrendingUp size={10} />
                    High demand
                </div>
            </div>

            
            <p style={{ fontSize: '0.82rem', color: '#8b8ba8', lineHeight: '1.55', marginBottom: '1rem' }}>
                {career.description?.slice(0, 120)}…
            </p>

            
            <div className="flex flex-wrap gap-1.5">
                {career.key_skills?.slice(0, 4).map(skill => (
                    <SkillBadge key={skill} name={skill} />
                ))}
            </div>
        </div>
    )
}
