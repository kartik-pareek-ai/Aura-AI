import { Heart, Sparkles, Code2, Cpu, Database, Layout, ShieldCheck, ArrowRight, Github, ExternalLink } from 'lucide-react'
import { NavLink } from 'react-router-dom'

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
    { name: 'React 18', category: 'Frontend', icon: '⚛️' },
    { name: 'Vite 5', category: 'Build Tool', icon: '⚡' },
    { name: 'Tailwind CSS', category: 'Styling', icon: '🎨' },
    { name: 'Python Flask', category: 'Backend API', icon: '🐍' },
    { name: 'Groq GPT-OSS', category: 'AI Inference', icon: '🧠' },
    { name: 'REST APIs', category: 'Architecture', icon: '🔌' },
    { name: 'React Router', category: 'Navigation', icon: '🧭' },
    { name: 'localStorage', category: 'Client Sessions', icon: '💾' }
]

const TEAM_MEMBERS = [
    {
        initials: 'KP',
        name: 'Kartik Pareek',
        role: 'Team Lead',
        focus: 'Architecture, AI systems, full-stack',
        accent: '#e8892f',
    },
    {
        initials: 'VD',
        name: 'Vijay Dhakad',
        role: 'Contributor',
        focus: 'Collaborated on the build',
        accent: '#7fa8c9',
    },
    {
        initials: 'AJ',
        name: 'Anubhav Joshi',
        role: 'Contributor',
        focus: 'Collaborated on the build',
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
                    About Aura <em className="text-ember-400">AI</em>
                </h1>
                <p className="text-lg max-w-2xl mx-auto text-zinc-400 leading-relaxed">
                    An advanced, multilingual AI career mentorship and intelligence platform designed and engineered from scratch.
                </p>
            </div>

            {/* Developer Spotlight Card */}
            <div className="glass-card p-8 sm:p-10 mb-14 border border-[rgba(232,137,47,0.25)]"
                style={{ borderRadius: '24px' }}>
                <div className="flex flex-col md:flex-row items-center gap-8">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl flex items-center justify-center text-5xl flex-shrink-0"
                        style={{
                            background: 'var(--primary)',
                            boxShadow: '0 12px 30px rgba(232,137,47,0.3)'
                        }}>
                        👨‍💻
                    </div>
                    <div className="flex-1 text-center md:text-left">
                        <div className="inline-block px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider text-ember-300 bg-ember-400/10 border border-ember-400/25 mb-2">
                            Team Lead & Lead Engineer
                        </div>
                        <h2 className="font-serif text-4xl mb-2 text-cream-100">Kartik Pareek</h2>
                        <p className="text-sm font-semibold text-ember-300 mb-3">
                            Full-Stack Engineer & AI Systems Developer
                        </p>
                        <p className="text-sm text-zinc-300 leading-relaxed mb-5">
                            Led the architecture and overall build of Aura AI — architecting the Flask REST API backend, designing the responsive React frontend, wiring the Groq GPT-OSS inference pipeline with model fallback and retries, and engineering the document parsing and scoring systems. Vijay Dhakad and Anubhav Joshi contributed to the build.
                        </p>
                        <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                            {['Full-Stack Architecture', 'LLM Integration', 'System Design', 'React / Vite', 'Python / Flask', 'Document Intelligence'].map(s => (
                                <span key={s} className="px-3 py-1 rounded-full text-xs font-semibold bg-zinc-800/80 text-zinc-200 border border-zinc-700/60">
                                    {s}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Team Credits */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-white mb-2">Meet the team</h2>
                <p className="text-center text-sm text-zinc-400 mb-8 max-w-lg mx-auto">
                    Aura AI was built as a team project. Kartik Pareek led the architecture and overall build; Vijay Dhakad and Anubhav Joshi contributed to development.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {TEAM_MEMBERS.map(member => (
                        <div key={member.name} className="glass-card p-6 rounded-2xl border border-[rgba(244,239,228,0.08)] text-center">
                            <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-lg font-black mb-4"
                                style={{ background: member.accent, color: '#1c1206' }}>
                                {member.initials}
                            </div>
                            <h3 className="text-lg font-bold text-white">{member.name}</h3>
                            <p className="text-xs font-semibold uppercase tracking-wider mt-1" style={{ color: member.accent }}>{member.role}</p>
                            <p className="text-xs text-zinc-400 mt-2">{member.focus}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* System Architecture Highlights */}
            <div className="mb-16">
                <h2 className="text-2xl font-black text-center text-white mb-2">
                    🛠️ Engineering & Architecture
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
                    ⚡ Technology Stack
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {TECH_STACK.map(tech => (
                        <div key={tech.name} className="glass-card p-4 rounded-xl text-center border border-zinc-800/80">
                            <div className="text-2xl mb-1.5">{tech.icon}</div>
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
                    <button className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-xl shadow-lg">
                        Launch Chat Console
                        <ArrowRight size={16} />
                    </button>
                </NavLink>
            </div>

            {/* Footer */}
            <div className="text-center mt-12 text-xs text-zinc-500">
                Aura AI • Designed & Engineered by Kartik Pareek with Vijay Dhakad and Anubhav Joshi
            </div>
        </div>
    )
}
