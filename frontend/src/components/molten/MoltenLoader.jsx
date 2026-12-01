import { useEffect, useRef, useState } from 'react'
import { makeGl, LOADER_FRAG, LOADER_END, easeOut3, span, reduced } from './moltenGL.js'

/**
 * Molten Ink intro loader — a navy screen where an X mark of dots grows into
 * a diagonal dot field, melts into stripes and floods the screen yellow.
 * Plays once per page load (~3s), click to skip, disabled for reduced motion.
 */
export default function MoltenLoader({ onDone }) {
    const canvasRef = useRef(null)
    const [gone, setGone] = useState(false)
    const doneRef = useRef(false)

    const finish = () => {
        if (doneRef.current) return
        doneRef.current = true
        window.__auraLoaded = true
        window.dispatchEvent(new Event('aura:loaded'))
        setGone(true)
        onDone && onDone()
    }

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        if (reduced()) {
            const id = setTimeout(finish, 250)
            return () => clearTimeout(id)
        }
        const g = makeGl(canvas, LOADER_FRAG)
        if (!g) { finish(); return }
        const D = Math.min(window.devicePixelRatio || 1, 1.5)
        const size = () => {
            const r = canvas.parentElement.getBoundingClientRect()
            canvas.width = Math.max(1, Math.round(r.width * D))
            canvas.height = Math.max(1, Math.round(r.height * D))
        }
        size()
        const ro = new ResizeObserver(size)
        ro.observe(canvas.parentElement)

        const t0 = performance.now() / 1000
        let raf = 0
        const frame = () => {
            raf = requestAnimationFrame(frame)
            const t = performance.now() / 1000 - t0
            const { gl } = g
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
            gl.uniform2f(g.u('uRes'), gl.canvas.width, gl.canvas.height)
            gl.uniform1f(g.u('uDpr'), D)
            gl.uniform1f(g.u('uT'), t)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            if (t >= LOADER_END + 0.05) finish()
        }
        raf = requestAnimationFrame(frame)
        const fadeTimer = setTimeout(() => {
            canvas.parentElement.style.opacity = String(1 - easeOut3(span(performance.now() / 1000 - t0, [LOADER_END - 0.4, LOADER_END + 0.1])))
        }, 2400)
        const fadeTick = setInterval(() => {
            const el = canvas.parentElement
            if (!el) return
            const t = performance.now() / 1000 - t0
            el.style.opacity = String(Math.max(0, 1 - easeOut3(span(t, [LOADER_END - 0.4, LOADER_END + 0.1]))))
        }, 50)
        return () => {
            cancelAnimationFrame(raf)
            clearTimeout(fadeTimer)
            clearInterval(fadeTick)
            ro.disconnect()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    if (gone) return null
    return (
        <div
            className="fixed inset-0 z-[100] cursor-pointer"
            onClick={finish}
            role="button"
            aria-label="Skip intro"
            style={{ opacity: 1, transition: 'opacity 0.2s' }}
        >
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </div>
    )
}
