import { useEffect, useRef } from 'react'
import { reduced, clamp01, easeInOut3 } from './moltenGL.js'

/**
 * Showreel analog — a sticky panel that grows from an inset card to full
 * bleed as you scroll through a tall track. Content is Aura-branded, no asset.
 */
export default function ScrollGrow({ children, className = '' }) {
    const trackRef = useRef(null)
    const cardRef = useRef(null)

    useEffect(() => {
        const track = trackRef.current
        const card = cardRef.current
        if (!track || !card) return
        const still = reduced()
        let raf = 0
        const update = () => {
            raf = requestAnimationFrame(update)
            const vh = window.innerHeight
            const r = track.getBoundingClientRect()
            const k = still ? 1 : easeInOut3(clamp01(-r.top / (vh * 0.7)))
            const ix = (1 - k) * 12
            const iy = (1 - k) * 34
            card.style.clipPath = `inset(${iy.toFixed(2)}% ${ix.toFixed(2)}% 0% ${ix.toFixed(2)}%)`
        }
        raf = requestAnimationFrame(update)
        return () => cancelAnimationFrame(raf)
    }, [])

    return (
        <section ref={trackRef} className={'relative ' + className} style={{ height: '180svh' }} aria-label="Feature">
            <div className="sticky top-0 h-[100svh] flex items-center justify-center overflow-hidden">
                <div ref={cardRef} className="relative w-full h-full overflow-hidden will-change-[clip-path] bg-[#0a2bd8] text-white">
                    {children}
                </div>
            </div>
        </section>
    )
}
