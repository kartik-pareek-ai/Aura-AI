import { useEffect, useRef } from 'react'
import { reduced } from './moltenGL.js'

/** Caveat script word that "writes itself" left→right via a mask reveal. */
export default function ScriptWord({ children, className = '', delay = 0 }) {
    const ref = useRef(null)
    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (reduced()) { el.style.setProperty('--w', '100%'); return }
        const t0 = performance.now()
        const DUR = 900
        let raf = 0
        const tick = () => {
            const k = Math.min(1, (performance.now() - t0 - delay) / DUR)
            const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
            el.style.setProperty('--w', (Math.max(0, e) * 100).toFixed(1) + '%')
            if (k < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [delay])
    return (
        <span
            ref={ref}
            className={'font-script ' + className}
            style={{
                WebkitMaskImage: 'linear-gradient(90deg,#000 var(--w,0%),transparent calc(var(--w,0%) + 6%))',
                maskImage: 'linear-gradient(90deg,#000 var(--w,0%),transparent calc(var(--w,0%) + 6%))',
            }}
        >
            {children}
        </span>
    )
}
