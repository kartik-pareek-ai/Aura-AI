import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import InkCanvas from './InkCanvas.jsx'

export const INK_TILES = ['#ff4b3a', '#9ff27a', '#ff6a1a', '#c9a7ff', '#4aa3ff', '#ffc2a1', '#ff8fd0', '#3fe0c5', '#ffb000', '#8ad1ff', '#ff4b3a', '#9ff27a']

/**
 * Work-grid section — a liquid blob follows the pointer (or wanders on its
 * own) and uncovers the coloured tiles underneath each card.
 * `tiles`: [{tile, ink, title, kind, year, href, icon, label}]
 */
export default function MoltenTiles({ kicker, title, tiles, className = '' }) {
    const paintTiles = useCallback((ctx, box, d, sec) => {
        // ctx is pre-scaled by devicePixelRatio — work in CSS pixels
        ctx.fillStyle = '#f6d400'
        ctx.fillRect(0, 0, box.w, box.h)
        const cards = sec ? Array.from(sec.querySelectorAll('[data-card]')) : []
        const o = sec ? sec.getBoundingClientRect() : { left: 0, top: 0 }
        cards.forEach((el, i) => {
            const r = el.getBoundingClientRect()
            const w = tiles[i] || {}
            const tile = w.tile || INK_TILES[i % INK_TILES.length]
            ctx.fillStyle = tile
            ctx.fillRect(r.left - o.left, r.top - o.top, r.width + 1, r.height + 1)
        })
    }, [tiles])

    return (
        <section className={'relative ' + className} aria-label={title || 'Selected work'}>
            <InkCanvas mode={1} ink={[0, 0, 0]} paintTiles={paintTiles} autoWander className="z-0" />
            <div className="relative z-10 px-6 sm:px-10 pt-16 sm:pt-24 pb-20 sm:pb-28">
                {kicker && <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[color:var(--text-muted)] mb-4">{kicker}</p>}
                {title && <h2 className="text-[clamp(1.8rem,4vw,3rem)] font-extrabold uppercase tracking-[-0.035em] text-[color:var(--text-primary)] mb-10">{title}</h2>}
                <ul className="grid grid-cols-2 md:grid-cols-3 gap-0">
                    {tiles.map((t, i) => (
                        <li key={i} className="relative aspect-square flex items-center justify-center" data-card="">
                            <Link to={t.href || '#'} className="absolute inset-0" aria-label={t.label || t.title} />
                            <div className="pointer-events-none flex flex-col items-center gap-3 px-4 text-center">
                                {t.icon && <span className="text-[#0d0d0d]">{t.icon}</span>}
                                <span className="text-[13px] sm:text-[15px] font-bold uppercase tracking-[0.06em] text-[#0d0d0d]">{t.label || t.title}</span>
                            </div>
                            <div className="pointer-events-none absolute left-[8%] right-[8%] bottom-[7%] flex justify-between text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0d0d0d]">
                                <span>{t.kind || ''}</span>
                                <span className="opacity-60">{t.year || ''}</span>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    )
}
