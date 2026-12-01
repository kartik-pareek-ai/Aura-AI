import { useEffect, useRef } from 'react'
import {
    makeGl, uploadTex, paintText, INK_FRAG,
    clamp01, easeOut3, easeInOut3, inkLife, swooshAt, reduced,
} from './moltenGL.js'

const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5)

/**
 * Liquid-ink overlay canvas. Absolutely positioned inside a `relative`
 * parent; pointer-events are always off so it never blocks content.
 *
 * mode 0: ink trail follows the pointer (optionally with drop/swoosh intro
 *         and chrome-over-text where the trail crosses `maskEls`)
 * mode 1: a lagging liquid blob (chain + orbiting droplets) reveals the
 *         tiles painted by `paintTiles` — pointer-driven or auto-wandering
 */
export default function InkCanvas({
    ink = [0.05, 0.05, 0.05],
    mode = 0,
    intro = 'none',
    maskEls = null,
    maskSelector = null,
    paintTiles = null,
    autoWander = false,
    className = '',
}) {
    const canvasRef = useRef(null)
    const boxRef = useRef(null)

    useEffect(() => {
        const canvas = canvasRef.current
        const box = canvas && canvas.parentElement
        if (!canvas || !box) return
        const still = reduced()
        const g = still ? null : makeGl(canvas, INK_FRAG)
        if (!g) return
        const D = dpr()
        const masks = maskSelector ? Array.from(box.querySelectorAll(maskSelector)) : (maskEls || [])

        let boxSize = { w: 1, h: 1 }
        let nameBox = { top: 0, h: 1 }
        const size = () => {
            const r = box.getBoundingClientRect()
            const w = Math.max(1, Math.round(r.width))
            const h = Math.max(1, Math.round(r.height))
            if (canvas.width !== Math.round(w * D) || canvas.height !== Math.round(h * D)) {
                canvas.width = Math.round(w * D)
                canvas.height = Math.round(h * D)
            }
            boxSize = { w, h }
            if (masks.length) {
                const rs = masks.map((el) => el.getBoundingClientRect())
                const top = Math.min(...rs.map((r) => r.top)) - r.top
                const bottom = Math.max(...rs.map((r) => r.bottom)) - r.top
                nameBox = { top, h: Math.max(1, bottom - top) }
            }
        }
        const paintMask = () => {
            const c = document.createElement('canvas')
            c.width = canvas.width
            c.height = canvas.height
            const x = c.getContext('2d')
            if (!x || !masks.length) return
            const o = box.getBoundingClientRect()
            masks.forEach((el) => el && paintText(x, el, o, D))
            uploadTex(g, c)
        }
        const paintTilesTex = () => {
            if (!paintTiles) return
            const c = document.createElement('canvas')
            c.width = canvas.width
            c.height = canvas.height
            const x = c.getContext('2d')
            if (!x) return
            x.scale(D, D)
            paintTiles(x, boxSize, D, box)
            uploadTex(g, c)
        }
        size()
        paintMask()
        paintTilesTex()
        const ro = new ResizeObserver(() => { size(); paintMask(); paintTilesTex() })
        ro.observe(box)

        // ---- pointer ----
        let px = -1e4, py = -1e4, lastPx = -1e4, lastPy = -1e4
        const onMove = (e) => { px = e.clientX; py = e.clientY }
        window.addEventListener('pointermove', onMove, { passive: true })

        const trail = []
        const pushTrail = (x, y, r, hold, born = performance.now() / 1000) => {
            trail.push({ x, y, r, born, hold })
            if (trail.length > 50) trail.shift()
        }
        const chain = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }))
        let chainInit = false
        let wander = 0
        let swooshU = 0
        // intro timeline waits for the app loader so drop/swoosh play on reveal
        let t0 = window.__auraLoaded ? performance.now() / 1000 : -1
        const arm = () => { t0 = performance.now() / 1000 }
        if (t0 < 0) window.addEventListener('aura:loaded', arm, { once: true })

        const pts = new Float32Array(64 * 3)
        const draw = (blobs, m, inkRgb, time) => {
            const { gl } = g
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
            gl.clearColor(0, 0, 0, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
            const n = Math.min(64, blobs.length)
            pts.fill(0)
            for (let i = 0; i < n; i++) {
                pts[i * 3] = blobs[i].x
                pts[i * 3 + 1] = blobs[i].y
                pts[i * 3 + 2] = blobs[i].r
            }
            gl.uniform2f(g.u('uRes'), gl.canvas.width, gl.canvas.height)
            gl.uniform1f(g.u('uDpr'), D)
            gl.uniform3fv(g.u('uPts'), pts)
            gl.uniform1i(g.u('uCount'), n)
            gl.uniform1f(g.u('uTime'), time)
            gl.uniform3f(g.u('uInk'), inkRgb[0], inkRgb[1], inkRgb[2])
            gl.uniform1i(g.u('uMode'), m)
            gl.uniform1f(g.u('uHasTex'), g.tex ? 1 : 0)
            if (g.tex) {
                gl.activeTexture(gl.TEXTURE0)
                gl.bindTexture(gl.TEXTURE_2D, g.tex)
                gl.uniform1i(g.u('uTex'), 0)
            }
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }

        const inView = () => {
            const r = box.getBoundingClientRect()
            return r.bottom > -50 && r.top < window.innerHeight + 50
        }

        let raf = 0
        const frame = () => {
            raf = requestAnimationFrame(frame)
            const tn = performance.now() / 1000
            const t = t0 < 0 ? -1 : tn - t0
            const vh = window.innerHeight
            const blobs = []

            if (mode === 1) {
                // ---- reveal blob: lagging chain + orbiting droplets ----
                const r = box.getBoundingClientRect()
                const inside = px > r.left && px < r.right && py > r.top && py < r.bottom
                if (!still && autoWander) wander += 0.004
                const tw = still ? 0 : tn
                const tx = inside ? px - r.left : boxSize.w * (0.5 + 0.36 * Math.sin(wander * 2.1))
                const ty = inside
                    ? py - r.top
                    : clamp01((vh * 0.5 - r.top) / Math.max(1, boxSize.h)) * boxSize.h + Math.sin(wander * 3.3) * boxSize.h * 0.08
                if (!chainInit) {
                    chain.forEach((c) => { c.x = tx; c.y = ty })
                    chainInit = true
                }
                chain.forEach((c, i) => {
                    const lead = i === 0 ? { x: tx, y: ty } : chain[i - 1]
                    const k = still ? 1 : i === 0 ? 0.06 : 0.2
                    c.x += (lead.x - c.x) * k
                    c.y += (lead.y - c.y) * k
                })
                const base = Math.min(boxSize.w, 1400) * 0.155
                chain.forEach((c, i) => blobs.push({ x: c.x, y: c.y, r: base * (1 - i * 0.08) * (1 + 0.12 * Math.sin(tw * 2.3 + i * 1.7)) }))
                const head = chain[0]
                for (let j = 0; j < 2; j++) {
                    const a2 = tw * (0.9 + j * 0.5) + j * 2.4
                    blobs.push({ x: head.x + Math.cos(a2) * base * 0.75, y: head.y + Math.sin(a2) * base * 0.6, r: base * (0.42 - j * 0.08) })
                }
                if (inView()) draw(blobs, 1, ink, tn)
                return
            }

            // ---- mode 0: ink trail ----
            if (!inView()) { draw([], 0, ink, tn); return }
            const unit = masks.length ? nameBox.h / 180 : boxSize.h / 600

            // intro: hanging drop over the top of the box + scripted swoosh
            if (!still && intro !== 'none' && t >= 0 && t < 4.2) {
                const dropK = easeOut3(clamp01((t - 0.4) / 0.5))
                for (let j = 0; j < 14; j++) {
                    const u = j / 13
                    const wob = Math.sin(tn * 1.7 - u * 4) * 6 * (1 - u)
                    blobs.push({
                        x: boxSize.w * (0.3 + 0.14 * u) + wob,
                        y: nameBox.top + nameBox.h * (0.04 - 0.38 * u + 0.11 * u * u) + Math.sin(tn * 2.1 - u * 3) * 3 * u,
                        r: Math.max(14, 42 * (1 - u)) * unit * dropK,
                    })
                }
                if (intro === 'swoosh' && t > 0.4 && t < 3.9) {
                    const u = easeInOut3(clamp01((t - 0.7) / 1.2))
                    const step = 38 * unit
                    while (swooshU < u) {
                        const p = swooshAt(swooshU)
                        const hx = p[0] * boxSize.w
                        const hy = nameBox.top + p[1] * nameBox.h
                        const last = trail[trail.length - 1]
                        if (!last || Math.hypot(last.x - hx, last.y - hy) >= step) {
                            pushTrail(hx, hy, 31 * unit * (0.88 + 0.2 * Math.sin(swooshU * 9)), 1.2, tn - (t - 0.7) + swooshU * 1.2)
                        }
                        swooshU += 0.004
                    }
                }
            }

            // pointer trail
            const r = box.getBoundingClientRect()
            const lx = px - r.left
            const ly = py - r.top
            if (!still && t > 1 && lx > 0 && ly > 0 && lx < boxSize.w && ly < boxSize.h) {
                const d = Math.hypot(px - lastPx, py - lastPy)
                if (d > 14) {
                    const speed = Math.min(1, d / 60)
                    const steps = lastPx < -1e3 ? 1 : Math.min(6, Math.ceil(d / 22))
                    for (let s = 1; s <= steps; s++) {
                        const f = s / steps
                        pushTrail(
                            lastPx < -1e3 ? lx : lx - (px - lastPx) * (1 - f),
                            lastPx < -1e3 ? ly : ly - (py - lastPy) * (1 - f),
                            (20 + 12 * speed) * unit, 0.35,
                        )
                    }
                    lastPx = px
                    lastPy = py
                }
            }
            for (let i = trail.length - 1; i >= 0; i--) {
                const b = trail[i]
                const k = inkLife(tn - b.born, b.hold)
                if (k <= 0) { trail.splice(i, 1); continue }
                blobs.push({ x: b.x, y: b.y + (1 - k) * 18 * unit, r: b.r * Math.sqrt(k) })
            }
            draw(blobs.slice(-64), 0, ink, tn)
        }
        raf = requestAnimationFrame(frame)

        return () => {
            cancelAnimationFrame(raf)
            ro.disconnect()
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('aura:loaded', arm)
            if (g.tex) g.gl.deleteTexture(g.tex)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return <canvas ref={canvasRef} className={'pointer-events-none absolute inset-0 h-full w-full ' + className} aria-hidden="true" />
}
