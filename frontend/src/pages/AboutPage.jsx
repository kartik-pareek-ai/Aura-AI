import { Sparkles, Cpu, Database, Layout, ShieldCheck, ArrowRight, Github, Linkedin, Atom, Zap, Palette, FlaskConical, Brain, Plug, Compass, HardDrive } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { RiseTitle, MagneticButton } from '../components/motion/MotionPrimitives.jsx'

const ARCHITECTURE_HIGHLIGHTS = [
    {
        icon: <Cpu size={24} className="text-[color:var(--primary)]" />,
        title: 'LLM Orchestration Engine',
        desc: 'Single Groq gateway (GPT-OSS 120B with 20B fallback) behind ask_groq(), with multi-role system prompting, bounded context trimming, retry on transient failures, and natural Hindi/Hinglish multilingual intelligence.'
    },
    {
        icon: <Database size={24} className="text-[color:var(--info)]" />,
        title: 'Stateless Backend, Client-Side Sessions',
        desc: 'Flask API stores nothing between requests — conversation history and profiles travel as bounded payloads and persist in browser localStorage (10 threads, 7-day retention), so user data never touches a server-side database.'
    },
    {
        icon: <Layout size={24} className="text-[color:var(--primary)]" />,
        title: 'Reactive Full-Stack Frontend',
        desc: 'Built with React 18 & Vite, featuring context-based session state management, a responsive chat sidebar, and a glassmorphic dark UI.'
    },
    {
        icon: <ShieldCheck size={24} className="text-[color:var(--success)]" />,
        title: 'Document & ATS Analysis',
        desc: 'Multipart PDF/DOCX/TXT upload handling with text extraction and heuristic keyword scoring to evaluate ATS compatibility across the curated career knowledge base.'
    }
]

const TECH_STACK = [
    { name: 'React 18', category: 'Frontend', Icon: Atom },
    { name: 'Vite 5', category: 'Build Tool', Icon: Zap },
    { name: 'Tailwind CSS', category: 'Styling', Icon: Palette },
    { name: 'Python Flask', category: 'Backend API', Icon: FlaskConical },
    { name: 'Groq GPT-OSS', category: 'AI Inference', Icon: Brain },
    { name: 'REST APIs', category: 'Architecture', Icon: Plug },
    { name: 'React Router', category: 'Navigation', Icon: Compass },
    { name: 'localStorage', category: 'Client Sessions', Icon: HardDrive }
]

const TEAM_MEMBERS = [
    {
        initials: 'KP',
        name: 'Kartik Pareek',
        badge: 'Team Lead',
        roleLine: 'Full-Stack Engineer & AI Systems Developer',
        bio: 'Led the architecture and overall build of Aura AI — the Flask REST API backend, React frontend shell, Groq GPT-OSS inference pipeline, and the document scoring systems that power the mentor, resume and interview tools.',
        github: 'https://github.com/kartik-pareek-ai',
        linkedin: 'https://www.linkedin.com/in/kartikpareekai',
        accent: 'var(--primary)',
    },
    {
        initials: 'VD',
        name: 'Vijay Dhakad',
        badge: 'AI Engineer',
        roleLine: 'AI & Backend Engineer — Groq LLM Systems',
        bio: 'Owned Aura\'s AI backend end to end: Groq GPT-OSS orchestration with task-routed model fallback, NDJSON token-by-token chat streaming, resume and job-description analysis pipelines, the mock-interview engine, the offline eval harness, and the SQLite progress store.',
        github: 'https://github.com/vijaydhakad9',
        linkedin: 'https://www.linkedin.com/in/vijay-dhakad-56ba2b388/',
        accent: 'var(--info)',
    },
    {
        initials: 'AJ',
        name: 'Anubhav Joshi',
        badge: 'Frontend Engineer',
        roleLine: 'Frontend & UI Engineer — React & Design System',
        bio: 'Built Aura\'s React 18 + Vite interface — the design system and theme layer, the workspace shell with sidebar and topbar, every tool page from resume studio to mock interviews, the motion primitives, and fully responsive mobile layouts.',
        github: 'https://github.com/AnavJoshi',
        linkedin: 'https://www.linkedin.com/in/anubhav-joshi-357219424/',
        accent: 'var(--success)',
    },
]

export default function AboutPage() {
    return (
        <div className="page-enter max-w-5xl mx-auto px-5 py-12">
            
            {/* Hero Section */}
            <div className="text-center mb-16">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold mb-4"
                    style={{ background: 'rgba(var(--accent-rgb),0.12)', border: '1px solid rgba(var(--accent-rgb),0.3)', color: 'var(--primary)' }}>
                    <Sparkles size={13} />
                    Team Project
                </div>
                <h1 className="font-serif text-5xl sm:text-6xl mb-4 tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    <RiseTitle text="About Aura AI" delay={0.1} />
                </h1>
                <p className="text-lg max-w-2xl mx-auto text-[color:var(--text-muted)] leading-relaxed">
                    An advanced, multilingual AI career mentorship and intelligence platform designed and engineered from scratch.
                </p>
            </div>

            {/* Team Credits */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-[color:var(--text-primary)] mb-2">Meet the team</h2>
                <p className="text-center text-sm text-[color:var(--text-muted)] mb-8 max-w-lg mx-auto">
                    Aura AI was built as a first-year team project for CS50x. All three members are B.Tech Computer Science &amp; Engineering students (AI/ML specialization) at Poornima University, Jaipur — and every member contributed equally to the same build.
                </p>
                <div className="space-y-8">
                    {TEAM_MEMBERS.map(member => (
                        <div key={member.name} className="glass-card p-8 sm:p-10 border border-[rgba(var(--line-rgb),0.08)]"
                            style={{ borderRadius: '24px' }}>
                            <div className="flex flex-col md:flex-row items-center gap-8">
                                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl flex items-center justify-center text-4xl font-black flex-shrink-0"
                                    style={{
                                        background: member.accent,
                                        color: 'var(--primary-ink)',
                                        boxShadow: `0 12px 30px color-mix(in srgb, ${member.accent} 30%, transparent)`
                                    }}>
                                    {member.initials}
                                </div>
                                <div className="flex-1 text-center md:text-left">
                                    <div className="inline-block px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider text-[color:var(--primary)] bg-[color:var(--accent-100)] border border-[rgba(var(--accent-rgb),0.25)] mb-2">
                                        {member.badge}
                                    </div>
                                    <h2 className="font-serif text-4xl mb-2 text-[color:var(--text-primary)]">{member.name}</h2>
                                    <p className="text-sm font-semibold text-[color:var(--primary)] mb-3">{member.roleLine}</p>
                                    <p className="text-sm text-[color:var(--text-muted)] leading-relaxed mb-5">{member.bio}</p>
                                    <div className="flex items-center justify-center md:justify-start gap-5 mt-5">
                                        <a href={member.github} target="_blank" rel="noreferrer"
                                            className="inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--text-primary)] hover:text-[color:var(--primary)] transition-colors">
                                            <Github size={15} /> GitHub
                                        </a>
                                        <a href={member.linkedin} target="_blank" rel="noreferrer"
                                            className="inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--text-primary)] hover:text-[color:var(--primary)] transition-colors">
                                            <Linkedin size={15} /> LinkedIn
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* System Architecture Highlights */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-[color:var(--text-primary)] mb-2">
                    Engineering & Architecture
                </h2>
                <p className="text-center text-sm text-[color:var(--text-muted)] mb-8 max-w-lg mx-auto">
                    Built for performance, scalability, and seamless recruiter demonstrations.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {ARCHITECTURE_HIGHLIGHTS.map(item => (
                        <div key={item.title} className="glass-card p-6 rounded-2xl border border-[rgba(var(--line-rgb),0.08)] hover:border-[rgba(var(--accent-rgb),0.35)] transition-all">
                            <div className="mb-4 w-12 h-12 rounded-xl flex items-center justify-center bg-[color:var(--bg-secondary)] border border-[color:var(--border-subtle)]">
                                {item.icon}
                            </div>
                            <h3 className="text-lg font-bold text-[color:var(--text-primary)] mb-2">{item.title}</h3>
                            <p className="text-xs sm:text-sm text-[color:var(--text-muted)] leading-relaxed">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Tech Stack Grid */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-[color:var(--text-primary)] mb-6">
                    Technology Stack
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {TECH_STACK.map(tech => (
                        <div key={tech.name} className="glass-card card-lift p-4 rounded-xl text-center border border-[color:var(--border-subtle)]/80">
                            <tech.Icon size={22} className="mx-auto mb-1.5" color="var(--primary)" />
                            <div className="font-bold text-sm text-[color:var(--text-primary)]">{tech.name}</div>
                            <div className="text-[11px] text-[color:var(--text-muted)]">{tech.category}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* CTA */}
            <div className="glass-card p-8 sm:p-10 text-center rounded-3xl border border-[rgba(var(--accent-rgb),0.3)]"
                style={{ background: 'rgba(var(--accent-rgb),0.05)' }}>
                <h3 className="text-2xl font-bold text-[color:var(--text-primary)] mb-2">Experience Aura AI in Action</h3>
                <p className="text-sm text-[color:var(--text-muted)] mb-6 max-w-md mx-auto">
                    Try the interactive AI chat, analyze a resume, or practice a mock interview session.
                </p>
                <NavLink to="/chat">
                    <MagneticButton className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-xl shadow-lg">
                        Launch Chat Console
                        <ArrowRight size={16} />
                    </MagneticButton>
                </NavLink>
            </div>

            {/* Footer */}
            <div className="text-center mt-12 text-xs text-[color:var(--text-dim)]">
                Aura AI • Built by Kartik Pareek, Vijay Dhakad and Anubhav Joshi
            </div>
        </div>
    )
}
