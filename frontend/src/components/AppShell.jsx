import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
    Home, MessagesSquare, FileText, Mic, Map, Hammer, Wand2,
    LibraryBig, History, Info, ArrowUpRight, Search, Route, Sparkles
} from 'lucide-react'

const NAV_SPRING = { type: 'spring', bounce: 0, duration: 0.4 }

function NavItem({ to, icon: Icon, children, end }) {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
                `relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-[13.5px] font-semibold transition-colors ${
                    isActive ? 'text-[#0d0d0d]' : 'text-[color:var(--shell-muted)] hover:text-[color:var(--shell-text)]'
                }`
            }
        >
            {({ isActive }) => (
                <>
                    {isActive && (
                        <motion.span
                            layoutId="shell-nav-pill"
                            className="absolute inset-0 rounded-full"
                            style={{ background: 'var(--accent)' }}
                            transition={NAV_SPRING}
                        />
                    )}
                    <Icon size={16} className="relative flex-shrink-0" />
                    <span className="relative truncate">{children}</span>
                </>
            )}
        </NavLink>
    )
}

function NavGroup({ label, children }) {
    return (
        <div className="mb-5">
            <div className="px-3.5 pb-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[color:var(--shell-muted)]">
                {label}
            </div>
            <div className="flex flex-col gap-0.5">{children}</div>
        </div>
    )
}

export function Sidebar() {
    return (
        <aside className="hidden lg:flex flex-col w-64 flex-shrink-0 rounded-[26px] bg-[color:var(--shell-bg)] border border-[color:var(--shell-line)] p-4 overflow-y-auto">
            <NavLink to="/" className="flex items-baseline gap-1.5 px-2 pt-1 pb-5">
                <span className="font-serif text-[1.4rem] leading-none font-extrabold tracking-[-0.04em] text-[color:var(--shell-text)]">Aura</span>
                <span className="font-script text-[1.6rem] leading-none text-[color:var(--shell-text)]">AI</span>
            </NavLink>

            <NavGroup label="Workspace">
                <NavItem to="/" icon={Home} end>Home</NavItem>
                <NavItem to="/chat" icon={MessagesSquare}>Mentor</NavItem>
                <NavItem to="/resume" icon={FileText}>Resume Studio</NavItem>
                <NavItem to="/interview" icon={Mic}>Mock Interview</NavItem>
                <NavItem to="/roadmaps" icon={Map}>Roadmaps</NavItem>
            </NavGroup>

            <NavGroup label="Toolkit">
                <NavItem to="/resume/build" icon={Hammer}>Resume Builder</NavItem>
                <NavItem to="/doc-editor" icon={Wand2}>Doc Corrector</NavItem>
                <NavItem to="/careers" icon={LibraryBig}>Career Database</NavItem>
                <NavItem to="/history" icon={History}>History</NavItem>
                <NavItem to="/about" icon={Info}>About</NavItem>
            </NavGroup>

            <div className="mt-auto rounded-2xl border border-[color:var(--shell-card-line)] bg-[color:var(--shell-card)] p-4">
                <div className="flex items-center gap-2 mb-1.5">
                    <Route size={14} className="text-[color:var(--shell-text)]" />
                    <span className="text-[12.5px] font-bold text-[color:var(--shell-text)]">Your roadmap</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[color:var(--shell-muted)] mb-3">
                    Semester paths, milestone plans, and interview scores — synced to your private workspace history.
                </p>
                <div className="flex gap-2">
                    <NavLink to="/roadmaps" className="flex-1 text-center text-[11.5px] font-bold rounded-full py-1.5 bg-[color:var(--accent)] text-[#0d0d0d]">
                        Roadmaps
                    </NavLink>
                    <NavLink to="/history" className="flex-1 text-center text-[11.5px] font-semibold rounded-full py-1.5 border border-[color:var(--shell-line)] text-[color:var(--shell-muted)]">
                        History
                    </NavLink>
                </div>
            </div>
        </aside>
    )
}

const JUMPS = [
    { label: 'Home', to: '/' },
    { label: 'Mentor', to: '/chat' },
    { label: 'Resume Studio', to: '/resume' },
    { label: 'Resume Builder', to: '/resume/build' },
    { label: 'Doc Corrector', to: '/doc-editor' },
    { label: 'Mock Interview', to: '/interview' },
    { label: 'Roadmaps', to: '/roadmaps' },
    { label: 'Career Database', to: '/careers' },
    { label: 'History', to: '/history' },
    { label: 'About', to: '/about' },
]

export function Topbar() {
    const navigate = useNavigate()
    const [q, setQ] = useState('')

    const jump = (e) => {
        e.preventDefault()
        const hit = JUMPS.find(j => j.label.toLowerCase().includes(q.trim().toLowerCase()))
        if (hit) { navigate(hit.to); setQ('') }
    }

    return (
        <header className="flex items-center gap-3 rounded-[26px] bg-[color:var(--shell-bg)] border border-[color:var(--shell-line)] px-4 py-3">
            <form onSubmit={jump} className="flex-1 max-w-md">
                <div className="flex items-center gap-2 rounded-full border border-[color:var(--border-subtle)] bg-[color:var(--bg-card)] px-3.5 py-2">
                    <Search size={14} className="text-[color:var(--text-dim)] flex-shrink-0" />
                    <input
                        value={q}
                        onChange={e => setQ(e.target.value)}
                        placeholder="Quick jump — try “interview” or “resume”…"
                        className="w-full bg-transparent text-[13px] text-[color:var(--text-primary)] placeholder:text-[color:var(--text-dim)] focus:outline-none"
                    />
                </div>
            </form>

            <div className="ml-auto flex items-center gap-2">
                <NavLink to="/chat">
                    <button className="btn-primary hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-[13px]">
                        <Sparkles size={14} />
                        Open Mentor
                        <ArrowUpRight size={13} />
                    </button>
                </NavLink>
            </div>
        </header>
    )
}
