import { useEffect, useRef } from 'react'
import { reduced, clamp01 } from './moltenGL.js'

const easeOut3 = (x) => 1 - Math.pow(1 - x, 3)

/**
 * Manifesto section — a yellow field under a curved edge that bulges with
 * scroll; each uppercase line rises in as it enters the viewport.
 */
export default function MoltenManifesto({ kicker, lines, className = '' }) {
    const ref = useRef(null)
    const edgeRef = useRef(null)

    useEffect(() => {
        const sec = ref.current
        if (!sec) return
        const still = reduced()
        const edge = edgeRef.current
        const lineEls = Array.from(sec.querySelectorAll('[data-line]'))
        let raf = 0
        const update = () => {
            raf = requestAnimationFrame(update)
            const vh = window.innerHeight
            const r = sec.getBoundingClientRect()
            if (edge) {
                const k = clamp01((vh - r.top) / (vh * 0.9))
                const bulge = (1 - k) * 100
                edge.setAttribute('d', `M0,${bulge.toFixed(1)} C25,${(bulge * 0.15).toFixed(1)} 75,${(bulge * 0.15).toFixed(1)} 100,${bulge.toFixed(1)} L100,101 L0,101 Z`)
            }
            lineEls.forEach((el, i) => {
                const p = still ? 1 : easeOut3(clamp01((vh * 0.92 - el.getBoundingClientRect().top) / (vh * 0.25) - i * 0.05))
                el.style.transform = `translateY(${((1 - p) * 105).toFixed(1)}%)`
            })
        }
        raf = requestAnimationFrame(update)
        return () => cancelAnimationFrame(raf)
    }, [])

    return (
        <section ref={ref} className={'relative z-10 ' + className} aria-label="Manifesto">
            <svg className="absolute left-0 top-0 h-[12svh] w-full block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path ref={edgeRef} d="M0,100 C25,15 75,15 100,100 L100,101 L0,101 Z" fill="var(--bg-primary)" />
            </svg>
            <div className="relative px-6 sm:px-10 pt-[calc(12svh+2rem)] pb-16 sm:pb-24">
                {kicker && <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[color:var(--text-muted)] mb-6">{kicker}</p>}
                <p className="font-extrabold uppercase leading-[0.98] tracking-[-0.035em] text-[clamp(1.7rem,4.6vw,3.4rem)] text-[color:var(--text-primary)]">
                    {lines.map((l, i) => (
                        <span key={i} className="block overflow-hidden pb-[0.04em]">
                            <i data-line="" className="block not-italic">{l}</i>
                        </span>
                    ))}
                </p>
            </div>
        </section>
    )
}
