import { NavLink, useLocation } from 'react-router-dom'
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
    const { pathname } = useLocation()
    if (pathname === '/chat') return null

    return (
        <>
            <nav
                aria-label="Quick navigation"
                className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40"
            >
                <div className="flex items-center gap-1 rounded-full border border-[rgba(244,239,228,0.14)] bg-[#1c1813]/90 backdrop-blur-xl px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
                    {ITEMS.map(({ to, label, Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className="relative flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-full text-[10px] font-semibold text-cream-500"
                        >
                            {({ isActive }) => (
                                <>
                                    {isActive && (
                                        <motion.span
                                            layoutId="mobile-nav-active"
                                            className="absolute inset-0 rounded-full bg-ember-400/15 border border-ember-400/30"
                                            transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                                        />
                                    )}
                                    <Icon size={16} className="relative" />
                                    <span className={`relative ${isActive ? 'text-ember-300' : ''}`}>{label}</span>
                                </>
                            )}
                        </NavLink>
                    ))}
                </div>
            </nav>
            {/* in-flow spacer so the fixed bar never covers page content */}
            <div className="h-20 md:hidden" aria-hidden="true" />
        </>
    )
}
