import { Heart, Sparkles, Code2, Cpu, Database, Layout, ShieldCheck, ArrowRight, Github, ExternalLink, Atom, Zap, Palette, FlaskConical, Brain, Plug, Compass, HardDrive } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { RiseTitle, MagneticButton } from '../components/motion/MotionPrimitives.jsx'

const ARCHITECTURE_HIGHLIGHTS = [
    {
        icon: <Cpu size={24} className="text-ember-400" />,
        title: 'LLM Orchestration Engine',
        desc: 'Single Groq gateway (GPT-OSS 120B with 20B fallback) behind ask_groq(), with multi-role system prompting, bounded context trimming, retry on transient failures, and natural Hindi/Hinglish multilingual intelligence.'
    },
    {
        icon: <Database size={24} className="text-[#7fa8c9]" />,
        title: 'Stateless Backend, Client-Side Sessions',
        desc: 'Flask API stores nothing between requests — conversation history and profiles travel as bounded payloads and persist in browser localStorage (10 threads, 7-day retention), so user data never touches a server-side database.'
    },
    {
        icon: <Layout size={24} className="text-[#d96c3f]" />,
        title: 'Reactive Full-Stack Frontend',
        desc: 'Built with React 18 & Vite, featuring context-based session state management, a responsive chat sidebar, and a glassmorphic dark UI.'
    },
    {
        icon: <ShieldCheck size={24} className="text-emerald-400" />,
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
        bio: 'Led the architecture and overall build of Aura AI, including the Flask REST API backend, React frontend, Groq GPT-OSS inference pipeline, and document scoring systems.',
        github: 'https://github.com/kartik-pareek-ai',
        accent: '#e8892f',
    },
    {
        initials: 'VD',
        name: 'Vijay Dhakad',
        badge: 'Contributor',
        roleLine: 'Aura AI contributor',
        bio: 'Contributed to the team\'s development work on Aura AI for CS50x.',
        github: 'https://github.com/vijaydhakad9',
        accent: '#7fa8c9',
    },
    {
        initials: 'AJ',
        name: 'Anubhav Joshi',
        badge: 'Contributor',
        roleLine: 'Aura AI contributor',
        bio: 'Contributed to the team\'s development work on Aura AI for CS50x.',
        github: 'https://github.com/AnavJoshi',
        accent: '#63b57a',
    },
]

export default function AboutPage() {
    return (
        <div className="page-enter max-w-5xl mx-auto px-5 py-12">
            
            {/* Hero Section */}
            <div className="text-center mb-16">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold mb-4"
                    style={{ background: 'rgba(232,137,47,0.12)', border: '1px solid rgba(232,137,47,0.3)', color: 'var(--primary)' }}>
                    <Sparkles size={13} />
                    Team Project
                </div>
                <h1 className="font-serif text-5xl sm:text-6xl mb-4 tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    <RiseTitle text="About Aura AI" delay={0.1} />
                </h1>
                <p className="text-lg max-w-2xl mx-auto text-zinc-400 leading-relaxed">
                    An advanced, multilingual AI career mentorship and intelligence platform designed and engineered from scratch.
                </p>
            </div>

            {/* Team Credits */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-white mb-2">Meet the team</h2>
                <p className="text-center text-sm text-zinc-400 mb-8 max-w-lg mx-auto">
                    Aura AI was built as a team project for CS50x. Every member below contributed to the same build.
                </p>
                <div className="space-y-8">
                    {TEAM_MEMBERS.map(member => (
                        <div key={member.name} className="glass-card p-8 sm:p-10 border border-[rgba(244,239,228,0.08)]"
                            style={{ borderRadius: '24px' }}>
                            <div className="flex flex-col md:flex-row items-center gap-8">
                                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl flex items-center justify-center text-4xl font-black flex-shrink-0"
                                    style={{
                                        background: member.accent,
                                        color: '#1c1206',
                                        boxShadow: `0 12px 30px ${member.accent}40`
                                    }}>
                                    {member.initials}
                                </div>
                                <div className="flex-1 text-center md:text-left">
                                    <div className="inline-block px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider text-ember-300 bg-ember-400/10 border border-ember-400/25 mb-2">
                                        {member.badge}
                                    </div>
                                    <h2 className="font-serif text-4xl mb-2 text-cream-100">{member.name}</h2>
                                    <p className="text-sm font-semibold text-ember-300 mb-3">{member.roleLine}</p>
                                    <p className="text-sm text-zinc-300 leading-relaxed mb-5">{member.bio}</p>
                                    <a href={member.github} target="_blank" rel="noreferrer"
                                        className="inline-flex items-center gap-2 text-sm font-semibold text-cream-100 hover:text-ember-300 transition-colors">
                                        GitHub <ExternalLink size={14} />
                                    </a>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* System Architecture Highlights */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-white mb-2">
                    Engineering & Architecture
                </h2>
                <p className="text-center text-sm text-zinc-400 mb-8 max-w-lg mx-auto">
                    Built for performance, scalability, and seamless recruiter demonstrations.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {ARCHITECTURE_HIGHLIGHTS.map(item => (
                        <div key={item.title} className="glass-card p-6 rounded-2xl border border-[rgba(244,239,228,0.08)] hover:border-[rgba(232,137,47,0.35)] transition-all">
                            <div className="mb-4 w-12 h-12 rounded-xl flex items-center justify-center bg-zinc-900 border border-zinc-800">
                                {item.icon}
                            </div>
                            <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>
                            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Tech Stack Grid */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-white mb-6">
                    Technology Stack
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {TECH_STACK.map(tech => (
                        <div key={tech.name} className="glass-card card-lift p-4 rounded-xl text-center border border-zinc-800/80">
                            <tech.Icon size={22} className="mx-auto mb-1.5" color="var(--primary)" />
                            <div className="font-bold text-sm text-white">{tech.name}</div>
                            <div className="text-[11px] text-zinc-400">{tech.category}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* CTA */}
            <div className="glass-card p-8 sm:p-10 text-center rounded-3xl border border-[rgba(232,137,47,0.3)]"
                style={{ background: 'rgba(232,137,47,0.05)' }}>
                <h3 className="text-2xl font-bold text-white mb-2">Experience Aura AI in Action</h3>
                <p className="text-sm text-zinc-400 mb-6 max-w-md mx-auto">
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
            <div className="text-center mt-12 text-xs text-zinc-500">
                Aura AI • Built by Kartik Pareek, Vijay Dhakad and Anubhav Joshi
            </div>
        </div>
    )
}
