import { motion, useMotionValue, useSpring, useReducedMotion, animate } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export const EASE_OUT = [0.16, 1, 0.3, 1]
export const EASE_ROUTE = [0.22, 1, 0.36, 1]

/* Clip-reveal heading — each word slides up from behind an overflow mask */
export function RiseTitle({ text, className = '', style, delay = 0 }) {
    const words = String(text).split(' ')
    return (
        <span className={className} style={{ display: 'inline-block', ...style }}>
            {words.map((w, i) => (
                <span key={i} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom', paddingBottom: '0.08em', marginBottom: '-0.08em' }}>
                    <motion.span
                        className="inline-block"
                        initial={{ y: '115%' }}
                        animate={{ y: '0%' }}
                        transition={{ duration: 0.7, ease: EASE_OUT, delay: delay + i * 0.045 }}
                    >
                        {w}{i < words.length - 1 ? '\u00A0' : ''}
                    </motion.span>
                </span>
            ))}
        </span>
    )
}

/* Route-level transition wrapper — fade + rise + slight scale */
export function MotionPage({ children, className = '', style }) {
    return (
        <motion.div
            className={className}
            style={style}
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.99 }}
            transition={{ duration: 0.7, ease: EASE_ROUTE }}
        >
            {children}
        </motion.div>
    )
}

/* Stagger container + item for card grids */
export const staggerContainer = {
    hidden: {},
    show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
}
export const staggerItem = {
    hidden: { opacity: 0, y: 24 },
    show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_ROUTE } },
}

/* Magnetic wrapper — pointer-follow pull on desktop, disabled on touch/reduced motion */
export function Magnetic({ children, strength = 0.35, className = '', style }) {
    const ref = useRef(null)
    const reduced = useReducedMotion()
    const x = useMotionValue(0)
    const y = useMotionValue(0)
    const sx = useSpring(x, { stiffness: 260, damping: 26 })
    const sy = useSpring(y, { stiffness: 260, damping: 26 })

    useEffect(() => { if (reduced) { x.set(0); y.set(0) } }, [reduced, x, y])

    const handleMove = (e) => {
        const el = ref.current
        if (!el || reduced || e.pointerType === 'touch') return
        const r = el.getBoundingClientRect()
        x.set((e.clientX - (r.left + r.width / 2)) * strength)
        y.set((e.clientY - (r.top + r.height / 2)) * strength)
    }
    const reset = () => { x.set(0); y.set(0) }

    return (
        <motion.div
            ref={ref}
            className={className}
            style={{ ...style, x: sx, y: sy, display: 'inline-block' }}
            onPointerMove={handleMove}
            onPointerLeave={reset}
        >
            {children}
        </motion.div>
    )
}

/* Tap-scale wrapper for primary CTAs */
export function TapScale({ children, className = '', style }) {
    return (
        <motion.div
            className={className}
            style={{ ...style, display: 'inline-block' }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        >
            {children}
        </motion.div>
    )
}

/* Magnetic primary button — pointer pull + tactile tap, drop-in for .btn-primary */
export function MagneticButton({ children, className = '', style, strength = 0.3, disabled, ...props }) {
    const reduced = useReducedMotion()
    const x = useMotionValue(0)
    const y = useMotionValue(0)
    const sx = useSpring(x, { stiffness: 260, damping: 26 })
    const sy = useSpring(y, { stiffness: 260, damping: 26 })

    useEffect(() => { if (reduced) { x.set(0); y.set(0) } }, [reduced, x, y])

    const handleMove = (e) => {
        if (disabled || reduced || e.pointerType === 'touch') return
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - (r.left + r.width / 2)) * strength)
        y.set((e.clientY - (r.top + r.height / 2)) * strength)
    }
    const reset = () => { x.set(0); y.set(0) }

    return (
        <motion.button
            className={className}
            style={{ ...style, x: sx, y: sy }}
            whileTap={disabled || reduced ? undefined : { scale: 0.97 }}
            onPointerMove={handleMove}
            onPointerLeave={reset}
            disabled={disabled}
            {...props}
        >
            {children}
        </motion.button>
    )
}

/* Animated count-up number — respects reduced motion via MotionConfig */
export function CountUp({ value, decimals = 0, suffix = '', prefix = '', className = '', style }) {
    const [display, setDisplay] = useState(value)
    const prev = useRef(value)
    const numeric = typeof value === 'number' ? value : parseFloat(value)

    useEffect(() => {
        if (Number.isNaN(numeric)) { setDisplay(value); return }
        const controls = animate(prev.current, numeric, {
            duration: 0.8,
            ease: EASE_OUT,
            onUpdate: (v) => setDisplay(Number(v.toFixed(decimals))),
        })
        prev.current = numeric
        return () => controls.stop()
    }, [numeric, decimals, value])

    return (
        <span className={`tnum ${className}`} style={style}>
            {prefix}{Number.isNaN(numeric) ? value : display}{suffix}
        </span>
    )
}

/* Spring-filled progress bar (scaleX) */
export function SpringBar({ value, max = 100, color = 'var(--primary)', height = 6, className = '', style }) {
    const pct = Math.min(Math.max((value / max) * 100, 0), 100)
    return (
        <div className={className} style={{ height, borderRadius: height / 2, background: 'var(--border-subtle)', overflow: 'hidden', ...style }}>
            <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: pct / 100 }}
                transition={{ type: 'spring', stiffness: 120, damping: 22 }}
                style={{
                    height: '100%', width: '100%', borderRadius: height / 2,
                    background: color, transformOrigin: 'left center',
                }}
            />
        </div>
    )
}

/* Segmented pill with shared layoutId active indicator.
   Drop-in for .seg buttons: parent must be a .seg-group or pill row.
   Uses .seg-spring-on (text-only active state) so the animated
   layoutId pill supplies the background — avoids double backgrounds. */
export function SegPill({ active, id, children, onClick, className = '', style, ...rest }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={`seg seg-spring ${active ? 'seg-spring-on' : ''} ${className}`}
            style={{ position: 'relative', ...style }}
            {...rest}
        >
            {active && (
                <motion.span
                    layoutId={id}
                    className="absolute inset-0 rounded-full"
                    style={{ background: 'var(--primary)', zIndex: 0 }}
                    transition={{ type: 'spring', bounce: 0, duration: 0.45 }}
                />
            )}
            <span style={{ position: 'relative', zIndex: 1 }}>{children}</span>
        </button>
    )
}
