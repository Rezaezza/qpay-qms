/**
 * Hero3D — a living 3D scene for the Overview hero, built with CSS 3D only
 * (no WebGL, no extra dependency). Only `transform` and `opacity` are animated.
 *
 *  - a QMS coin with real thickness spins in the centre
 *  - USDC and USDT coins orbit it on a tilted plane
 *  - three glass tiles (Payroll, Escrow, Swap) float in front
 *  - the whole stage follows the pointer (parallax) and gently sways when idle
 *
 * Decorative only: it shows no balances, prices or transactions.
 * Respects prefers-reduced-motion (animations off, no parallax).
 */
import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import { ArrowLeftRight, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { TokenIcon } from './TokenIcon'
import { Q } from '../theme'

const BASE_W = 340
const BASE_H = 290

// ─── Keyframes (transform / opacity only) ────────────────────────────────────
export const HERO3D_CSS = `
@keyframes q3d-spin     { to { transform: rotateY(360deg); } }
@keyframes q3d-orbit    { to { transform: rotateZ(360deg); } }
@keyframes q3d-orbit-rev{ to { transform: rotateZ(-360deg); } }
@keyframes q3d-bob      { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-9px); } }
@keyframes q3d-sway     { from { transform: rotateY(-9deg) rotateX(2deg); } to { transform: rotateY(9deg) rotateX(-2deg); } }
@keyframes q3d-ring     { to { transform: translate(-50%,-50%) rotateZ(360deg); } }
@keyframes q3d-twinkle  { 0%,100% { opacity: .15; transform: scale(.7); } 50% { opacity: .95; transform: scale(1.15); } }
@keyframes q3d-pulse    { 0%,100% { opacity: .55; transform: translate(-50%,-50%) scale(1); } 50% { opacity: .9; transform: translate(-50%,-50%) scale(1.08); } }
@media (prefers-reduced-motion: reduce) {
  .q3d, .q3d * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
}
`

// ─── A coin with real thickness ──────────────────────────────────────────────
interface CoinProps {
  symbol: 'QMS' | 'USDT' | 'USDC'
  size: number
  edge: string       // dark edge colour
  edgeHi: string     // light edge colour (reeded edge)
  spinSeconds: number
  spinDelay?: number
}

export function Coin3D({ symbol, size, edge, edgeHi, spinSeconds, spinDelay = 0 }: CoinProps) {
  const thickness = Math.max(8, Math.round(size * 0.1))
  const half = thickness / 2
  const iconSize = symbol === 'QMS' ? Math.round(size * 0.62) : Math.round(size * 0.74)
  const face = (rotate: string): React.CSSProperties => ({
    position: 'absolute', inset: 0, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: `radial-gradient(circle at 35% 30%, ${edgeHi} 0%, ${edge} 78%)`,
    border: `${Math.max(2, Math.round(size * 0.035))}px solid ${edgeHi}`,
    boxSizing: 'border-box',
    boxShadow: 'inset 0 0 14px rgba(0,0,0,0.35)',
    transform: `${rotate} translateZ(${half}px)`,
    backfaceVisibility: 'hidden',
  })

  return (
    <div style={{ width: size, height: size, transformStyle: 'preserve-3d', transform: 'rotateX(-14deg)' }}>
      <div style={{
        width: size, height: size, position: 'relative', transformStyle: 'preserve-3d',
        animation: `q3d-spin ${spinSeconds}s linear ${spinDelay}s infinite`,
      }}>
        {/* reeded edge: stacked discs */}
        {Array.from({ length: thickness }, (_, i) => (
          <div key={i} style={{
            position: 'absolute', inset: 0, borderRadius: '50%',
            background: i % 2 === 0 ? edge : edgeHi,
            transform: `translateZ(${i - half + 0.5}px)`,
          }} />
        ))}
        <div style={face('rotateY(0deg)')}>
          <TokenIcon symbol={symbol} size={iconSize} />
        </div>
        <div style={face('rotateY(180deg)')}>
          <TokenIcon symbol={symbol} size={iconSize} />
        </div>
      </div>
    </div>
  )
}

// ─── A coin travelling on a tilted circular orbit, always facing the viewer ──
const TILT = 74

export function Orbiter({ radius, seconds, delay, children }: {
  radius: number; seconds: number; delay: number; children: React.ReactNode
}) {
  return (
    <div style={{ position: 'absolute', left: '50%', top: '53%', width: 0, height: 0, transformStyle: 'preserve-3d', transform: `rotateX(${TILT}deg)` }}>
      {/* the orbit path */}
      <div style={{
        position: 'absolute', left: 0, top: 0, width: radius * 2, height: radius * 2, borderRadius: '50%',
        border: '1px dashed rgba(56,189,248,0.28)', transform: 'translate(-50%,-50%)',
        animation: `q3d-ring ${seconds * 3}s linear infinite`,
      }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, transformStyle: 'preserve-3d',
        animation: `q3d-orbit ${seconds}s linear ${delay}s infinite` }}>
        <div style={{ position: 'absolute', left: 0, top: 0, transform: `translateX(${radius}px)`, transformStyle: 'preserve-3d' }}>
          <div style={{ transformStyle: 'preserve-3d', animation: `q3d-orbit-rev ${seconds}s linear ${delay}s infinite` }}>
            <div style={{ transformStyle: 'preserve-3d', transform: `rotateX(-${TILT}deg)` }}>
              <div style={{ animation: 'q3d-bob 5s ease-in-out infinite' }}>{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Floating glass tile in front of the coins ───────────────────────────────
function Tile({ Icon, label, color, style, delay }: {
  Icon: LucideIcon; label: string; color: string; style: React.CSSProperties; delay: number
}) {
  return (
    <div style={{ position: 'absolute', transformStyle: 'preserve-3d', ...style }}>
      <div style={{ transform: 'translateZ(95px)', transformStyle: 'preserve-3d' }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px 7px 8px', borderRadius: 12,
          background: 'rgba(11,20,36,0.88)', border: `1px solid ${Q.border2}`,
          boxShadow: '0 10px 24px rgba(0,0,0,0.35)', animation: `q3d-bob 6s ease-in-out ${delay}s infinite`,
        }}>
          <span style={{ width: 26, height: 26, borderRadius: 8, background: `${color}22`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={14} style={{ color }} />
          </span>
          <span style={{ color: Q.ink, fontSize: 12, fontWeight: 700, fontFamily: "'Space Grotesk',sans-serif", letterSpacing: '-0.01em' }}>{label}</span>
        </div>
      </div>
    </div>
  )
}

const SPARKS = [
  { l: 8,  t: 18, s: 3, d: 0 },   { l: 90, t: 12, s: 2, d: 1.2 }, { l: 20, t: 78, s: 2, d: 2.1 },
  { l: 82, t: 70, s: 3, d: 0.6 }, { l: 50, t: 6,  s: 2, d: 1.8 }, { l: 66, t: 92, s: 2, d: 2.6 },
  { l: 4,  t: 52, s: 2, d: 3.1 }, { l: 95, t: 44, s: 2, d: 0.3 },
]

// ─── Scene ───────────────────────────────────────────────────────────────────
export function Hero3D() {
  const reduce = useReducedMotion()
  const wrapRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  // Fit the fixed-size scene into narrow screens
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / BASE_W)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Pointer parallax
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const rotY = useSpring(useTransform(px, [-1, 1], [-16, 16]), { stiffness: 70, damping: 14 })
  const rotX = useSpring(useTransform(py, [-1, 1], [11, -11]), { stiffness: 70, damping: 14 })

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduce) return
    const r = e.currentTarget.getBoundingClientRect()
    px.set(((e.clientX - r.left) / r.width) * 2 - 1)
    py.set(((e.clientY - r.top) / r.height) * 2 - 1)
  }
  function onLeave() { px.set(0); py.set(0) }

  return (
    <div ref={wrapRef} aria-hidden="true" className="q3d"
      style={{ width: '100%', height: BASE_H * scale, display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
      <style>{HERO3D_CSS}</style>
      <div onPointerMove={onMove} onPointerLeave={onLeave}
        style={{ width: BASE_W, height: BASE_H, transform: `scale(${scale})`, transformOrigin: 'top center',
          perspective: 900, perspectiveOrigin: '50% 38%', position: 'relative', touchAction: 'pan-y' }}>

        {/* soft glow behind everything */}
        <div style={{ position: 'absolute', left: '50%', top: '48%', width: 260, height: 260, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(14,165,233,0.22) 0%, rgba(108,92,231,0.10) 45%, transparent 70%)',
          transform: 'translate(-50%,-50%)', animation: 'q3d-pulse 7s ease-in-out infinite', pointerEvents: 'none' }} />

        {SPARKS.map((p, i) => (
          <span key={i} style={{ position: 'absolute', left: `${p.l}%`, top: `${p.t}%`, width: p.s, height: p.s, borderRadius: '50%',
            background: '#7dd3fc', animation: `q3d-twinkle 3.6s ease-in-out ${p.d}s infinite`, pointerEvents: 'none' }} />
        ))}

        <motion.div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', rotateX: reduce ? 0 : rotX, rotateY: reduce ? 0 : rotY, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', animation: 'q3d-sway 10s ease-in-out infinite alternate' }}>

            {/* floor shadow */}
            <div style={{ position: 'absolute', left: '50%', top: '84%', width: 150, height: 26, borderRadius: '50%',
              background: 'radial-gradient(ellipse, rgba(0,0,0,0.5) 0%, transparent 70%)', transform: 'translate(-50%,-50%)' }} />

            {/* orbiting stablecoins (opposite sides of the same orbit) */}
            <Orbiter radius={128} seconds={16} delay={0}>
              <div style={{ position: 'absolute', left: -28, top: -28 }}>
                <Coin3D symbol="USDC" size={56} edge="#1b4f8f" edgeHi="#2775ca" spinSeconds={6} />
              </div>
            </Orbiter>
            <Orbiter radius={128} seconds={16} delay={-8}>
              <div style={{ position: 'absolute', left: -28, top: -28 }}>
                <Coin3D symbol="USDT" size={56} edge="#16705a" edgeHi="#26a17b" spinSeconds={7} spinDelay={-2} />
              </div>
            </Orbiter>

            {/* centre coin */}
            <div style={{ position: 'absolute', left: '50%', top: '53%', transform: 'translate(-50%,-50%)', transformStyle: 'preserve-3d' }}>
              <div style={{ animation: 'q3d-bob 6s ease-in-out infinite', transformStyle: 'preserve-3d' }}>
                <Coin3D symbol="QMS" size={132} edge="#3b2f9e" edgeHi="#6c5ce7" spinSeconds={11} />
              </div>
            </div>

            <Tile Icon={Users}          label="Payroll" color={Q.success} delay={0}   style={{ left: 12,  top: 26 }} />
            <Tile Icon={ShieldCheck}    label="Escrow"  color="#a78bfa"    delay={1.4} style={{ right: 12, top: 58 }} />
            <Tile Icon={ArrowLeftRight} label="Swap"    color={Q.acc}      delay={2.6} style={{ right: 34, bottom: 22 }} />
          </div>
        </motion.div>
      </div>
    </div>
  )
}
