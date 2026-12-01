import { useEffect, useRef } from 'react'
import InkCanvas from './InkCanvas.jsx'
import { reduced, easeOut3, clamp01, inkLife } from './moltenGL.js'

const easeInOut3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

/**
 * Black footer band — big sign-off where yellow ink follows the pointer,
 * plus the signature drip that pours in from the top as the footer arrives.
 */
export default function FooterInk({ sign = 'AURA', children, className = '' }) {
    const ref = useRef(null)
    const dripRef = useRef(null)

    // drip: a column of blobs that runs down as the footer scrolls into view
    useEffect(() => {
        const sec = ref.current
        const drip = dripRef.current
        if (!sec || !drip || reduced()) return
        let raf = 0
        const update = () => {
            raf = requestAnimationFrame(update)
            const vh = window.innerHeight
            const r = sec.getBoundingClientRect()
            const enter = clamp01((vh - r.top) / Math.max(1, Math.min(r.height, vh * 0.6)))
            const p = easeOut3(clamp01(enter / 0.45))
            const len = p * r.height * 0.5
            drip.style.height = `${len.toFixed(1)}px`
            drip.style.opacity = String(clamp01(enter * 2))
        }
        raf = requestAnimationFrame(update)
        return () => cancelAnimationFrame(raf)
    }, [])

    return (
        <footer ref={ref} className={'relative overflow-hidden bg-[#0d0d0d] text-[#f6d400] ' + className}>
            {/* drip column */}
            <div
                ref={dripRef}
                aria-hidden="true"
                className="absolute left-1/2 top-0 w-[3px] -translate-x-1/2 rounded-full bg-[#f6d400] opacity-0"
                style={{ background: 'linear-gradient(#f6d400, rgba(246,212,0,0))' }}
            />
            <InkCanvas ink={[0.965, 0.83, 0]} mode={0} intro="none" className="z-[1]" />
            <div className="relative z-10 flex min-h-[340px] sm:min-h-[480px] flex-col justify-end px-6 sm:px-10 pb-8 sm:pb-10">
                <h2 className="mb-2 select-none text-center font-extrabold uppercase leading-[0.85] tracking-[-0.045em] text-[#f6d400]" style={{ fontSize: 'clamp(3rem, 11vw, 10rem)' }}>
                    {sign}
                </h2>
                <div className="mt-6">{children}</div>
            </div>
        </footer>
    )
}
