/**
 * Scene3D — small living 3D illustrations for the Overview sections, CSS 3D only
 * (no WebGL, no extra dependency). Only `transform` and `opacity` are animated.
 *
 *   Stage3D       framed stage: pointer parallax, pauses when scrolled out of view
 *   Globe3D       spinning wireframe globe with pulsing nodes and a satellite  (Network)
 *   CoinPair3D    USDT and USDC coins spinning side by side                    (Stablecoins)
 *   SwapPair3D    two coins trading places on one orbit                        (DEX)
 *   Cube3D        slowly turning cube with an icon on each side                (Contracts)
 *   LayerStack3D  plates that lift apart and settle                            (Tech stack)
 *   Reveal        fade-up on scroll
 *
 * Decorative only: no balances, prices or transactions. Honours prefers-reduced-motion.
 * Render <Scene3DStyles /> once on the page that uses these.
 */
import { useRef } from 'react'
import { motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { Coin3D, Orbiter, HERO3D_CSS } from './Hero3D'
import { Q } from '../theme'

const CSS = `
@keyframes q3s-spin  { to { transform: rotateY(360deg); } }
@keyframes q3s-orbit { to { transform: rotateZ(360deg); } }
@keyframes q3s-cube  { from { transform: rotateX(-22deg) rotateY(0deg); } to { transform: rotateX(-22deg) rotateY(360deg); } }
@keyframes q3s-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
@keyframes q3s-lift  { 0%,100% { transform: translateZ(calc(var(--i) * 8px)); } 50% { transform: translateZ(calc(var(--i) * 24px)); } }
@keyframes q3s-node  { 0%,100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes q3s-halo  { 0%,100% { opacity: .5; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
.q3s-paused, .q3s-paused * { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) {
  .q3s, .q3s * , .q3d, .q3d * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
}
`

/** Keyframes for every scene on the page. Render once. */
export function Scene3DStyles() {
  return <style>{HERO3D_CSS + CSS}</style>
}

// ─── Stage: frame + pointer parallax + pause when off-screen ────────────────
export function Stage3D({ children, height = 132, tint = 'rgba(14,165,233,0.14)' }: {
  children: React.ReactNode; height?: number; tint?: string
}) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { margin: '120px' })
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const rotY = useSpring(useTransform(px, [-1, 1], [-14, 14]), { stiffness: 80, damping: 15 })
  const rotX = useSpring(useTransform(py, [-1, 1], [9, -9]), { stiffness: 80, damping: 15 })

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduce) return
    const r = e.currentTarget.getBoundingClientRect()
    px.set(((e.clientX - r.left) / r.width) * 2 - 1)
    py.set(((e.clientY - r.top) / r.height) * 2 - 1)
  }
  function onLeave() { px.set(0); py.set(0) }

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`q3s ${inView ? '' : 'q3s-paused'}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{
        position: 'relative', height, marginBottom: 16, borderRadius: 14, overflow: 'hidden',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `radial-gradient(ellipse at 50% 55%, ${tint} 0%, rgba(8,14,26,0) 68%), ${Q.surf}`,
        border: `1px solid ${Q.border}`, perspective: 700, touchAction: 'pan-y',
      }}
    >
      <motion.div style={{ transformStyle: 'preserve-3d', rotateX: reduce ? 0 : rotX, rotateY: reduce ? 0 : rotY, pointerEvents: 'none' }}>
        {children}
      </motion.div>
    </div>
  )
}

// ─── Globe: wireframe sphere, pulsing nodes, orbiting satellite ──────────────
const NODES = [
  { a: 20, b: 25, d: 0 }, { a: 110, b: -20, d: 0.6 }, { a: 200, b: 35, d: 1.2 },
  { a: 290, b: -30, d: 1.8 }, { a: 60, b: 62, d: 2.4 }, { a: 250, b: -58, d: 0.9 },
]

export function Globe3D({ size = 104 }: { size?: number }) {
  const R = size / 2
  const line = 'rgba(56,189,248,0.5)'
  return (
    <div style={{ width: size, height: size, transformStyle: 'preserve-3d', transform: 'rotateX(-18deg) rotateZ(-12deg)' }}>
      <div style={{ position: 'relative', width: size, height: size, transformStyle: 'preserve-3d', animation: 'q3s-spin 24s linear infinite' }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%',
          background: 'radial-gradient(circle at 35% 30%, rgba(56,189,248,0.28), rgba(14,165,233,0.06) 60%, transparent 74%)' }} />
        {[0, 60, 120].map(a => (
          <div key={a} style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${line}`, transform: `rotateY(${a}deg)` }} />
        ))}
        {[-42, 0, 42].map(lat => {
          const r = R * Math.cos((lat * Math.PI) / 180)
          const y = R * Math.sin((lat * Math.PI) / 180)
          return (
            <div key={lat} style={{ position: 'absolute', left: R - r, top: R - r, width: r * 2, height: r * 2, borderRadius: '50%',
              border: `1px solid ${line}`, transform: `translateY(${-y}px) rotateX(90deg)` }} />
          )
        })}
        {NODES.map((n, i) => (
          <span key={i} style={{ position: 'absolute', left: R - 3, top: R - 3, width: 6, height: 6, borderRadius: '50%',
            background: '#7dd3fc', boxShadow: '0 0 8px 2px rgba(125,211,252,0.7)',
            transform: `rotateY(${n.a}deg) rotateX(${n.b}deg) translateZ(${R}px)`,
            animation: `q3s-node 3s ease-in-out ${n.d}s infinite` }} />
        ))}
      </div>
      {/* satellite on a tilted ring */}
      <div style={{ position: 'absolute', left: R, top: R, width: 0, height: 0, transformStyle: 'preserve-3d', transform: 'rotateX(76deg)' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: R * 2.7, height: R * 2.7, borderRadius: '50%',
          border: '1px dashed rgba(167,139,250,0.4)', transform: 'translate(-50%,-50%)' }} />
        <div style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, transformStyle: 'preserve-3d', animation: 'q3s-orbit 9s linear infinite' }}>
          <span style={{ position: 'absolute', left: R * 1.35 - 4, top: -4, width: 8, height: 8, borderRadius: '50%',
            background: '#a78bfa', boxShadow: '0 0 10px 3px rgba(167,139,250,0.7)' }} />
        </div>
      </div>
    </div>
  )
}

// ─── Stablecoins: two coins spinning side by side ────────────────────────────
export function CoinPair3D() {
  return (
    <div style={{ display: 'flex', gap: 34, transformStyle: 'preserve-3d' }}>
      <div style={{ animation: 'q3s-float 5s ease-in-out infinite', transformStyle: 'preserve-3d' }}>
        <Coin3D symbol="USDT" size={74} edge="#16705a" edgeHi="#26a17b" spinSeconds={8} />
      </div>
      <div style={{ animation: 'q3s-float 5s ease-in-out -2.5s infinite', transformStyle: 'preserve-3d' }}>
        <Coin3D symbol="USDC" size={74} edge="#1b4f8f" edgeHi="#2775ca" spinSeconds={9} spinDelay={-3} />
      </div>
    </div>
  )
}

// ─── DEX: two coins trading places on one orbit ──────────────────────────────
export function SwapPair3D() {
  return (
    <div style={{ position: 'relative', width: 230, height: 110, transformStyle: 'preserve-3d' }}>
      <span style={{ position: 'absolute', left: '50%', top: '53%', width: 30, height: 30, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(56,189,248,0.55), transparent 70%)',
        transform: 'translate(-50%,-50%)', animation: 'q3s-halo 3s ease-in-out infinite' }} />
      <Orbiter radius={86} seconds={9} delay={0}>
        <div style={{ position: 'absolute', left: -21, top: -21 }}>
          <Coin3D symbol="QMS" size={42} edge="#3b2f9e" edgeHi="#6c5ce7" spinSeconds={7} />
        </div>
      </Orbiter>
      <Orbiter radius={86} seconds={9} delay={-4.5}>
        <div style={{ position: 'absolute', left: -21, top: -21 }}>
          <Coin3D symbol="USDC" size={42} edge="#1b4f8f" edgeHi="#2775ca" spinSeconds={7} spinDelay={-2} />
        </div>
      </Orbiter>
    </div>
  )
}

// ─── Contracts: a turning cube with an icon on every side ────────────────────
export function Cube3D({ Icon, color, size = 46 }: { Icon: LucideIcon; color: string; size?: number }) {
  const h = size / 2
  const face = (transform: string, icon: boolean): React.CSSProperties => ({
    position: 'absolute', inset: 0, borderRadius: 9, transform,
    background: `${color}22`, border: `1.5px solid ${color}77`, boxShadow: `inset 0 0 12px ${color}33`,
    display: 'flex', alignItems: 'center', justifyContent: 'center', backfaceVisibility: 'visible',
    ...(icon ? {} : { background: `${color}38` }),
  })
  return (
    <div aria-hidden="true" className="q3s" style={{ width: size, height: size, flexShrink: 0, perspective: 360 }}>
      <div style={{ position: 'relative', width: size, height: size, transformStyle: 'preserve-3d', animation: 'q3s-cube 14s linear infinite' }}>
        {[`translateZ(${h}px)`, `rotateY(90deg) translateZ(${h}px)`, `rotateY(180deg) translateZ(${h}px)`, `rotateY(-90deg) translateZ(${h}px)`].map((t, i) => (
          <div key={i} style={face(t, true)}><Icon size={Math.round(size * 0.42)} style={{ color }} /></div>
        ))}
        <div style={face(`rotateX(90deg) translateZ(${h}px)`, false)} />
        <div style={face(`rotateX(-90deg) translateZ(${h}px)`, false)} />
      </div>
    </div>
  )
}

// ─── Tech stack: plates that lift apart and settle ───────────────────────────
export function LayerStack3D({ colors = ['#6c5ce7', '#0ea5e9', '#26a17b', '#fbbf24'], size = 92 }: { colors?: string[]; size?: number }) {
  return (
    <div style={{ width: size, height: size, transformStyle: 'preserve-3d', transform: 'rotateX(58deg) rotateZ(-38deg)' }}>
      {colors.map((c, i) => (
        <div key={c} style={{
          position: 'absolute', inset: 0, borderRadius: 14, background: `${c}2b`, border: `1.5px solid ${c}`,
          boxShadow: `0 0 16px ${c}40`, animation: `q3s-lift 6s ease-in-out ${i * 0.08}s infinite`,
          ...({ '--i': i } as React.CSSProperties),
        }} />
      ))}
    </div>
  )
}

// ─── Reveal: fade-up on scroll ───────────────────────────────────────────────
export function Reveal({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
    >
      {children}
    </motion.div>
  )
}
