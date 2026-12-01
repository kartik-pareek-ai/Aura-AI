import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import RoadmapCard from '../components/RoadmapCard.jsx'
import SkillBadge from '../components/SkillBadge.jsx'
import MilestonePlan from '../components/MilestonePlan.jsx'
import { auraApi } from '../api/auraApi.js'
import { Loader, Download, Map, CalendarRange, IndianRupee, Wrench, Target, Hammer } from 'lucide-react'
import { SegPill, RiseTitle, CountUp } from '../components/motion/MotionPrimitives.jsx'

const ROLES = [
    { key: 'data_scientist', label: 'Data Scientist' },
    { key: 'ml_engineer', label: 'ML Engineer' },
    { key: 'ai_engineer', label: 'AI Engineer' },
    { key: 'full_stack_developer', label: 'Full Stack' },
    { key: 'cyber_security_analyst', label: 'Cyber Security' },
]

export default function RoadmapsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const [selectedRole, setSelectedRole] = useState(searchParams.get('role') || 'data_scientist')
    const [semester, setSemester] = useState(1)
    const [roadmap, setRoadmap] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [view, setView] = useState('semester')

    const fetchRoadmap = async (role, sem) => {
        setLoading(true)
        setError(null)
        try {
            const data = await auraApi.getRoadmap(role, sem, [])
            setRoadmap(data)
        } catch {
            setError('Could not reach the server. Check your connection and try again.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchRoadmap(selectedRole, semester)
    }, [selectedRole, semester])

    const handleRoleChange = (key) => {
        setSelectedRole(key)
        setSearchParams({ role: key })
    }

    const handlePrint = () => window.print()

    return (
        <div className="page-enter max-w-6xl mx-auto px-6 py-12">
            <div className="flex items-start justify-between mb-8 flex-wrap gap-4">
                <div>
                    <h1 className="text-4xl font-black mb-2" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                        <RiseTitle text="Semester" />{' '}
                        <RiseTitle text="Roadmaps" className="font-serif italic text-[color:var(--primary)]" delay={0.12} />
                    </h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Select your career path and semester to see your personalized roadmap.
                    </p>
                </div>
                <button onClick={handlePrint} className="btn-ghost flex items-center gap-2">
                    <Download size={14} />
                    Save as PDF
                </button>
            </div>

            <div className="flex gap-2 flex-wrap mb-6" role="group" aria-label="Career track">
                {ROLES.map(r => (
                    <SegPill
                        key={r.key}
                        id="roadmap-role-pill"
                        active={selectedRole === r.key}
                        onClick={() => handleRoleChange(r.key)}
                    >
                        {r.label}
                    </SegPill>
                ))}
            </div>

            {/* View toggle */}
            <div className="seg-group mb-6" role="group" aria-label="Roadmap view">
                {[
                    { key: 'semester', label: 'Semester Path', icon: <Map size={14} /> },
                    { key: 'plan', label: 'Milestone Plan', icon: <CalendarRange size={14} /> },
                ].map(v => (
                    <SegPill key={v.key} id="roadmap-view-pill" active={view === v.key}
                        onClick={() => setView(v.key)}
                        className="inline-flex items-center gap-1.5">
                        {v.icon}{v.label}
                    </SegPill>
                ))}
            </div>

            {view === 'plan' ? (
                <MilestonePlan key={selectedRole} careerRole={selectedRole} />
            ) : (
            <>
            <div className="flex items-center gap-3 mb-8">
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 500 }}>Current Semester:</span>
                <div className="flex gap-1.5" role="group" aria-label="Semester">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(s => (
                        <SegPill
                            key={s}
                            id="roadmap-semester-pill"
                            active={semester === s}
                            onClick={() => setSemester(s)}
                            className="tnum"
                            style={{ minWidth: '2.4rem', padding: '0.45rem 0.6rem' }}
                        >{s}</SegPill>
                    ))}
                </div>
            </div>

            {loading && (
                <div className="flex justify-center py-20">
                    <Loader size={28} color="var(--primary)" className="animate-spin" />
                </div>
            )}

            {error && (
                <div className="glass-card p-6 text-center" style={{ borderColor: 'rgba(var(--danger-rgb),0.35)', background: 'rgba(var(--danger-rgb),0.08)' }}>
                    <p style={{ color: 'var(--danger)' }}>{error}</p>
                </div>
            )}

            {!loading && !error && roadmap && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    
                    <div className="lg:col-span-2">
                        <div className="glass-card p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h2 style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                                        {roadmap.career_title} — Learning Path
                                    </h2>
                                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                        {roadmap.total_semesters} semesters · {roadmap.roadmap?.length} phases
                                    </p>
                                </div>
                                
                                <div className="text-right">
                                    <CountUp value={roadmap.skill_gap?.completion_percentage || 0} suffix="%" className="block" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)' }} />
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Readiness</div>
                                </div>
                            </div>

                            
                            <div className="progress-bar mb-6">
                                <div className="progress-fill" style={{ width: `${roadmap.skill_gap?.completion_percentage || 0}%` }} />
                            </div>

                            
                            <div>
                                {roadmap.roadmap?.map((item, i) => (
                                    <RoadmapCard
                                        key={item.semester}
                                        item={item}
                                        isLast={i === roadmap.roadmap.length - 1}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    
                    <div className="flex flex-col gap-4">
                        
                        <div className="glass-card p-5">
                            <h3 className="flex items-center gap-2" style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                                <IndianRupee size={15} color="var(--primary)" /> Salary Range (India)
                            </h3>
                            {[
                                { label: 'Fresher', val: roadmap.salary_range?.fresher, color: 'var(--success)' },
                                { label: 'Mid', val: roadmap.salary_range?.mid, color: 'var(--secondary)' },
                                { label: 'Senior', val: roadmap.salary_range?.senior, color: 'var(--primary)' },
                            ].map(s => (
                                <div key={s.label} className="flex justify-between items-center mb-2">
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.label}</span>
                                    <span className="tnum" style={{ fontSize: '0.85rem', fontWeight: 600, color: s.color }}>{s.val}</span>
                                </div>
                            ))}
                        </div>

                        
                        <div className="glass-card p-5">
                            <h3 className="flex items-center gap-2" style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                                <Wrench size={15} color="var(--primary)" /> Tools & Frameworks
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                                {roadmap.tools_frameworks?.slice(0, 10).map(t => (
                                    <SkillBadge key={t} name={t} variant="cyan" />
                                ))}
                            </div>
                        </div>

                        
                        {roadmap.skill_gap?.missing?.length > 0 && (
                            <div className="glass-card p-5">
                                <h3 className="flex items-center gap-2" style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                                    <Target size={15} color="var(--primary)" /> Skills to Build
                                </h3>
                                <div className="flex flex-wrap gap-1.5">
                                    {roadmap.skill_gap.missing.slice(0, 8).map(s => (
                                        <SkillBadge key={s} name={s} variant="red" />
                                    ))}
                                </div>
                            </div>
                        )}

                        
                        <div className="glass-card p-5">
                            <h3 className="flex items-center gap-2" style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                                <Hammer size={15} color="var(--primary)" /> Projects to Build
                            </h3>
                            {roadmap.projects?.slice(0, 4).map(p => (
                                <div key={p} className="flex items-start gap-2 mb-1.5">
                                    <span style={{ color: 'var(--primary)', fontSize: '0.8rem', marginTop: '2px' }}>▸</span>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>{p}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
            </>
            )}
        </div>
    )
}
