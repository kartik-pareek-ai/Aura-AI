import { useState } from 'react'
import { useNavigate, NavLink } from 'react-router-dom'
import {
    ArrowRight, ArrowUpRight, MessagesSquare, FileText, Hammer, Wand2,
    Mic, Map, LibraryBig, History,
} from 'lucide-react'
import { useSession } from '../context/SessionContext.jsx'
import { RiseTitle, MagneticButton } from '../components/motion/MotionPrimitives.jsx'
import InkCanvas from '../components/molten/InkCanvas.jsx'
import ScriptWord from '../components/molten/ScriptWord.jsx'
import MoltenManifesto from '../components/molten/MoltenManifesto.jsx'
import MoltenTiles, { INK_TILES } from '../components/molten/MoltenTiles.jsx'
import ScrollGrow from '../components/molten/ScrollGrow.jsx'
import FooterInk from '../components/molten/FooterInk.jsx'

const QUICK_PROMPTS = [
    'How do I become an AI/ML Engineer?',
    'Build me a 6-month Full-Stack roadmap',
    'Prepare me for a frontend interview',
    'Compare Data Scientist vs Data Engineer',
]

const TOOL_TILES = [
    { title: 'Career Mentor', label: 'Mentor', kind: 'Chat', tile: INK_TILES[0], icon: <MessagesSquare size={30} />, href: '/chat' },
    { title: 'Resume Studio', label: 'Resume', kind: 'ATS', tile: INK_TILES[1], icon: <FileText size={30} />, href: '/resume' },
    { title: 'Resume Builder', label: 'Builder', kind: 'Studio', tile: INK_TILES[2], icon: <Hammer size={30} />, href: '/resume/build' },
    { title: 'Doc Corrector', label: 'Corrector', kind: 'Editor', tile: INK_TILES[3], icon: <Wand2 size={30} />, href: '/doc-editor' },
    { title: 'Mock Interviews', label: 'Interview', kind: 'Practice', tile: INK_TILES[4], icon: <Mic size={30} />, href: '/interview' },
    { title: 'Roadmaps', label: 'Roadmaps', kind: 'Paths', tile: INK_TILES[5], icon: <Map size={30} />, href: '/roadmaps' },
    { title: 'Career Database', label: 'Careers', kind: '50+ roles', tile: INK_TILES[6], icon: <LibraryBig size={30} />, href: '/careers' },
    { title: 'History', label: 'Progress', kind: 'Saved', tile: INK_TILES[7], icon: <History size={30} />, href: '/history' },
]

export default function HomePage() {
    const [promptText, setPromptText] = useState('')
    const navigate = useNavigate()
    const { send } = useSession()

    const goWithPrompt = (query) => {
        navigate('/chat')
        setTimeout(() => send(query), 300)
    }

    const handlePromptSubmit = (e) => {
        e.preventDefault()
        const query = promptText.trim()
        if (!query) return
        setPromptText('')
        goWithPrompt(query)
    }

    return (
        <div className="min-h-[calc(100vh-100px)] flex flex-col max-w-6xl mx-auto px-6 sm:px-10 pt-14 sm:pt-20 pb-16">
            {/* Hero — molten ink trails the pointer and turns chrome over the title */}
            <div className="relative mb-10 sm:mb-14">
                <InkCanvas
                    mode={0}
                    intro="swoosh"
                    ink={[0.05, 0.05, 0.05]}
                    maskSelector=".molten-hero-mask"
                    className="z-20"
                />
                <div className="max-w-3xl relative z-10">
                <div className="flex items-baseline gap-2.5 mb-5">
                    <span className="text-[1.7rem] font-extrabold tracking-[-0.04em] text-[color:var(--text-primary)]">AURA</span>
                    <ScriptWord className="text-[2.7rem] leading-none text-[color:var(--primary)]" delay={150}>ai</ScriptWord>
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[color:var(--primary)] mb-6">
                    Free · Private · No login
                </p>

                <h1 className="font-serif text-[2.75rem] sm:text-7xl leading-[1.04] tracking-[-0.01em] text-[color:var(--text-primary)] mb-7">
                    <span className="block molten-hero-mask"><RiseTitle text="Career guidance that" /></span>
                    <span className="block molten-hero-mask"><RiseTitle text="actually knows you." className="text-[color:var(--primary)]" delay={0.18} /></span>
                </h1>

                <p className="text-[15px] sm:text-lg text-[color:var(--text-dim)] leading-relaxed max-w-xl mb-10">
                    One short profile powers your AI mentor, resume studio, mock interviews,
                    and semester roadmaps. Everything runs in your browser — nothing to sign up for.
                </p>

                {/* Prompt console */}
                <form onSubmit={handlePromptSubmit} className="mb-5">
                    <div className="flex items-center gap-3 rounded-2xl border border-[rgba(var(--line-rgb),0.14)] bg-[color:var(--bg-card)]/90 px-4 py-2.5 shadow-[var(--shadow-md)] focus-within:border-[rgba(var(--accent-rgb),0.6)] transition-colors">
                        <MessagesSquare size={17} className="text-[color:var(--text-dim)] flex-shrink-0" />
                        <input
                            type="text"
                            value={promptText}
                            onChange={(e) => setPromptText(e.target.value)}
                            placeholder="Ask about a career, a role, or your next step…"
                            className="w-full bg-transparent py-2 text-[15px] text-[color:var(--text-primary)] placeholder:text-[color:var(--text-dim)]/70 focus:outline-none"
                        />
                        <MagneticButton
                            type="submit"
                            disabled={!promptText.trim()}
                            className="flex-shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[color:var(--primary)] px-4 py-2 text-[13px] font-semibold text-[color:var(--primary-ink)] hover:brightness-110 disabled:opacity-40 disabled:hover:bg-[color:var(--primary)] transition-colors"
                        >
                            Ask
                            <ArrowRight size={14} />
                        </MagneticButton>
                    </div>
                </form>

                <div className="flex flex-wrap gap-2">
                    {QUICK_PROMPTS.map((q) => (
                        <button
                            key={q}
                            onClick={() => goWithPrompt(q)}
                            className="rounded-full border border-[rgba(var(--line-rgb),0.12)] px-3.5 py-1.5 text-[12.5px] text-[color:var(--text-dim)] hover:text-[color:var(--text-primary)] hover:border-[rgba(var(--accent-rgb),0.5)] hover:bg-[color:var(--accent-100)] transition-colors"
                        >
                            {q}
                        </button>
                    ))}
                </div>
                </div>
            </div>

            {/* Showreel — panel grows to full bleed on scroll */}
            <ScrollGrow className="-mx-6 sm:-mx-10">
                <div className="flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
                    <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/60">One workspace</p>
                    <h2 className="max-w-3xl text-[clamp(2rem,6vw,4.5rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.04em] text-white">
                        Every tool your career needs, melting into one place.
                    </h2>
                    <p className="max-w-md text-[14px] leading-relaxed text-white/75">
                        Mentor, resume studio, mock interviews and roadmaps — powered by one short profile.
                    </p>
                    <MagneticButton
                        onClick={() => navigate('/chat')}
                        className="mt-2 inline-flex items-center gap-2 rounded-full border-2 border-white bg-white px-6 py-2.5 text-[14px] font-bold text-[#0a2bd8] transition-transform hover:-translate-y-0.5"
                    >
                        Start Mentoring <ArrowRight size={15} />
                    </MagneticButton>
                </div>
            </ScrollGrow>

            {/* Manifesto — lines rise in under a curved yellow edge */}
            <MoltenManifesto
                kicker="Why Aura"
                lines={[
                    'Career mentorship,',
                    'resume craft, mock interviews,',
                    'and semester roadmaps —',
                    'all in one warm workspace.',
                ]}
                className="-mx-6 sm:-mx-10"
            />

            {/* Tool grid — a liquid blob uncovers the tiles */}
            <div className="flex items-baseline justify-between px-0 pb-2">
                <h2 className="text-[clamp(1.6rem,3.4vw,2.4rem)] font-extrabold uppercase tracking-[-0.035em] text-[color:var(--text-primary)]">The toolkit</h2>
                <NavLink
                    to="/careers"
                    className="text-[12px] font-semibold text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)] inline-flex items-center gap-1 transition-colors"
                >
                    50+ career paths <ArrowUpRight size={13} />
                </NavLink>
            </div>
            <MoltenTiles tiles={TOOL_TILES} />

            {/* Footer — yellow ink trails the pointer on black */}
            <FooterInk sign="AURA" className="-mx-6 sm:-mx-10 rounded-t-[26px]">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12.5px] text-[#f6d400]/60">
                    <div className="flex items-center gap-2">
                        <span className="font-serif text-base text-[#f6d400]">Aura</span>
                        <span>·</span>
                        <span>Built by Kartik Pareek, Vijay Dhakad and Anubhav Joshi for CS50x</span>
                    </div>
                    <div className="flex items-center gap-6">
                        <NavLink to="/chat" className="hover:text-[#f6d400] transition-colors">Mentor</NavLink>
                        <NavLink to="/resume" className="hover:text-[#f6d400] transition-colors">Resume</NavLink>
                        <NavLink to="/interview" className="hover:text-[#f6d400] transition-colors">Interview</NavLink>
                        <NavLink to="/about" className="hover:text-[#f6d400] transition-colors">About</NavLink>
                    </div>
                </div>
            </FooterInk>
        </div>
    )
}
