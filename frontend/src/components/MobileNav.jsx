import { NavLink, useMatch } from 'react-router-dom'
import { motion } from 'motion/react'
import { Home, MessagesSquare, FileText, Mic, Map } from 'lucide-react'

const ITEMS = [
    { to: '/', label: 'Home', Icon: Home, end: true },
    { to: '/chat', label: 'Mentor', Icon: MessagesSquare },
    { to: '/resume', label: 'Resume', Icon: FileText },
    { to: '/interview', label: 'Interview', Icon: Mic },
    { to: '/roadmaps', label: 'Roadmaps', Icon: Map },
]

/* Floating bottom quick-nav for mobile — hidden on /chat where the
   composer sits at the bottom edge, and on desktop. */
export default function MobileNav() {
    const isChat = useMatch('/chat')
    if (isChat) return null

    return (
        <>
            <nav
                aria-label="Quick navigation"
                className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40"
            >
                <div className="flex items-center gap-1 rounded-full border border-[rgba(var(--line-rgb),0.14)] bg-[color:var(--bg-card)]/90 backdrop-blur-xl px-2 py-1.5 shadow-[0_10px_30px_rgba(var(--line-rgb),0.28)]">
                    {ITEMS.map(({ to, label, Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className="relative flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-full text-[10px] font-semibold text-[color:var(--text-muted)]"
                        >
                            {({ isActive }) => (
                                <>
                                    {isActive && (
                                        <motion.span
                                            layoutId="mobile-nav-active"
                                            className="absolute inset-0 rounded-full bg-[color:var(--accent-100)] border border-[rgba(var(--accent-rgb),0.3)]"
                                            transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                                        />
                                    )}
                                    <Icon size={16} className="relative" />
                                    <span className={`relative ${isActive ? 'text-[color:var(--primary)]' : ''}`}>{label}</span>
                                </>
                            )}
                        </NavLink>
                    ))}
                </div>
            </nav>
            {/* in-flow spacer so the fixed bar never covers page content */}
            <div className="h-20 lg:hidden" aria-hidden="true" />
        </>
    )
}
