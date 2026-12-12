/**
 * FeatureScenes — one small living 3D illustration for each Core Feature card.
 * CSS 3D only (no WebGL, no extra dependency); only `transform` and `opacity` are animated.
 * Render inside <Stage3D>, and render <FeatureScenesStyles /> once on the page.
 *
 *   PayrollScene    coin towers; coins fly out to pay them             (Payroll)
 *   EscrowScene     a cube locked inside two turning rings             (Escrow)
 *   SwapScene       two coins circling a shared axis                   (Token Swap)
 *   ShieldScene     an extruded shield swinging side to side           (Non-custodial)
 *   FinalityScene   a chain of blocks that light up one by one         (Finality)
 *   HistoryScene    a drum of record cards that rolls over             (Permanent history)
 *
 * Decorative only: no balances, prices or transactions. Honours prefers-reduced-motion.
 */
import { ArrowLeftRight, Lock, ShieldCheck } from 'lucide-react'
import { Coin3D } from './Hero3D'
import { Cube3D } from './Scene3D'
import { Q } from '../theme'

const CSS = `
@keyframes q3f-spin    { to { transform: rotateY(360deg); } }
@keyframes q3f-spinx   { to { transform: rotateX(360deg); } }
@keyframes q3f-spinz   { to { transform: rotateZ(360deg); } }
@keyframes q3f-hop     { 0%,60%,100% { transform: translateY(0); } 30% { transform: translateY(-6px); } }
@keyframes q3f-swing   { from { transform: rotateY(-42deg); } to { transform: rotateY(42deg); } }
@keyframes q3f-bob     { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes q3f-xout    { from { transform: translateX(0); } to { transform: translateX(var(--dx)); } }
@keyframes q3f-arc     { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-30px); } }
@keyframes q3f-light   { 0%,10% { opacity: 0; } 30%,100% { opacity: 1; } }
@keyframes q3f-lamp    { 0%,100% { opacity: .25; } 50% { opacity: 1; } }
@keyframes q3f-pulse   { 0% { transform: translateX(0); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { transform: translateX(var(--run)); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .q3s * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
}
`

/** Keyframes for every feature scene. Render once. */
export function FeatureScenesStyles() {
  return <style>{CSS}</style>
}

const box = (w: number, h: number): React.CSSProperties => ({
  position: 'relative', width: w, height: h, transformStyle: 'preserve-3d',
})

// ─── Payroll: coin towers + coins flying out to pay them ─────────────────────
function Tower({ coins, color, dark, delay }: { coins: number; color: string; dark: string; delay: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column-reverse', alignItems: 'center' }}>
      {Array.from({ length: coins }, (_, i) => (
        <span key={i} style={{
          width: 34, height: 12, marginTop: -6, borderRadius: '50%',
          background: `radial-gradient(ellipse at 40% 30%, ${color}, ${dark})`,
          boxShadow: `0 4px 0 ${dark}, 0 5px 6px rgba(0,0,0,0.35)`,
          animation: `q3f-hop 2.8s ease-in-out ${delay + i * 0.16}s infinite`,
        }} />
      ))}
    </div>
  )
}

function FlyingCoin({ dx, delay }: { dx: number; delay: number }) {
  const vars = { '--dx': `${dx}px` } as React.CSSProperties
  return (
    <div style={{ position: 'absolute', left: '50%', top: 6, width: 0, height: 0, transformStyle: 'preserve-3d',
      ...vars, animation: `q3f-xout 1.7s ease-in-out ${delay}s infinite alternate` }}>
      <div style={{ position: 'absolute', left: -12, top: 0, animation: `q3f-arc 1.7s ease-in-out ${delay}s infinite` }}>
        <Coin3D symbol="USDT" size={24} edge="#16705a" edgeHi="#26a17b" spinSeconds={1.6} />
      </div>
    </div>
  )
}

export function PayrollScene() {
  return (
    <div style={{ ...box(220, 90), display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '0 12px' }}>
      <Tower coins={3} color="#2775ca" dark="#17487f" delay={0.4} />
      <Tower coins={5} color="#26a17b" dark="#145c48" delay={0} />
      <Tower coins={3} color="#2775ca" dark="#17487f" delay={0.8} />
      <FlyingCoin dx={-74} delay={0} />
      <FlyingCoin dx={74} delay={0.85} />
    </div>
  )
}

// ─── Escrow: a locked cube inside two turning rings ──────────────────────────
function Ring({ size, color, animation }: { size: number; color: string; animation: string }) {
  return (
    <div style={{ position: 'absolute', left: '50%', top: '50%', width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2,
      borderRadius: '50%', border: `2px solid ${color}`, boxShadow: `0 0 10px ${color}55, inset 0 0 8px ${color}33`, animation }} />
  )
}

export function EscrowScene() {
  return (
    <div style={{ ...box(110, 100) }}>
      <Ring size={86} color="#34d399" animation="q3f-spin 7s linear infinite" />
      <Ring size={100} color="#a78bfa" animation="q3f-spinx 9s linear infinite" />
      <div style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -23, marginTop: -23, transformStyle: 'preserve-3d' }}>
        <Cube3D Icon={Lock} color="#34d399" size={46} />
      </div>
    </div>
  )
}

// ─── Token swap: two coins circling a shared axis ────────────────────────────
export function SwapScene() {
  const arm = (angle: number): React.CSSProperties => ({
    position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transformStyle: 'preserve-3d',
    transform: `rotateY(${angle}deg) translateZ(46px)`,
  })
  return (
    <div style={{ ...box(150, 96) }}>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: 32, height: 32, marginLeft: -16, marginTop: -16, borderRadius: '50%',
        background: Q.accDim, border: `1px solid ${Q.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ArrowLeftRight size={16} style={{ color: Q.acc }} />
      </div>
      <div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', animation: 'q3f-spin 8s linear infinite' }}>
        <div style={arm(0)}>
          <div style={{ position: 'absolute', left: -19, top: -19 }}>
            <Coin3D symbol="QMS" size={38} edge="#3b2f9e" edgeHi="#6c5ce7" spinSeconds={5} />
          </div>
        </div>
        <div style={arm(180)}>
          <div style={{ position: 'absolute', left: -19, top: -19 }}>
            <Coin3D symbol="USDC" size={38} edge="#1b4f8f" edgeHi="#2775ca" spinSeconds={6} spinDelay={-2} />
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Non-custodial: an extruded shield that swings side to side ──────────────
const SHIELD = 'polygon(50% 0%, 100% 13%, 100% 55%, 50% 100%, 0% 55%, 0% 13%)'

export function ShieldScene() {
  const LAYERS = 12
  const w = 64
  const h = 76
  const face = (rotate: string, z: number): React.CSSProperties => ({
    position: 'absolute', inset: 0, clipPath: SHIELD, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(160deg, #c4b5fd 0%, #8b5cf6 55%, #5b3fd0 100%)',
    transform: `${rotate} translateZ(${z}px)`, backfaceVisibility: 'hidden',
  })
  return (
    <div style={{ ...box(w, h) }}>
      <div style={{ ...box(w, h), animation: 'q3f-swing 3.6s ease-in-out infinite alternate' }}>
        {Array.from({ length: LAYERS }, (_, i) => (
          <span key={i} style={{ position: 'absolute', inset: 0, clipPath: SHIELD,
            background: i % 2 === 0 ? '#4c34b8' : '#6d4fe0', transform: `translateZ(${i - LAYERS / 2 + 0.5}px)` }} />
        ))}
        <div style={face('rotateY(0deg)', LAYERS / 2)}>
          <ShieldCheck size={28} style={{ color: '#fff', marginTop: -4 }} />
        </div>
        <div style={face('rotateY(180deg)', LAYERS / 2)}>
          <ShieldCheck size={28} style={{ color: '#fff', marginTop: -4 }} />
        </div>
      </div>
    </div>
  )
}

// ─── Finality: blocks that light up one after another ────────────────────────
const BLOCKS = 4
const BLOCK = 28
const GAP = 30

export function FinalityScene() {
  const run = (BLOCKS - 1) * (BLOCK + GAP) + BLOCK
  const width = run
  const vars = { '--run': `${run - 8}px` } as React.CSSProperties
  const side = (t: string): React.CSSProperties => ({
    position: 'absolute', inset: 0, borderRadius: 5, border: '1.5px solid rgba(56,189,248,0.55)',
    background: 'rgba(56,189,248,0.10)', transform: t,
  })
  return (
    <div style={{ ...box(width, 60), transform: 'rotateX(-14deg) rotateY(-26deg)' }}>
      {/* links between the blocks */}
      <div style={{ position: 'absolute', left: BLOCK / 2, top: 30 - 1, width: run - BLOCK, height: 2, background: 'rgba(56,189,248,0.35)' }} />
      {/* a pulse travelling along the chain */}
      <span style={{ position: 'absolute', left: 0, top: 30 - 4, width: 8, height: 8, borderRadius: '50%', background: '#7dd3fc',
        boxShadow: '0 0 10px 3px rgba(125,211,252,0.8)', ...vars, animation: 'q3f-pulse 3.6s linear infinite' }} />
      {Array.from({ length: BLOCKS }, (_, i) => {
        const h = BLOCK / 2
        const lit = i === BLOCKS - 1 ? '#34d399' : '#38bdf8'
        return (
          <div key={i} style={{ position: 'absolute', left: i * (BLOCK + GAP), top: 30 - h, width: BLOCK, height: BLOCK, transformStyle: 'preserve-3d',
            animation: `q3f-bob 3.2s ease-in-out ${i * 0.35}s infinite` }}>
            <div style={side(`translateZ(${h}px)`)} />
            <div style={side(`rotateY(180deg) translateZ(${h}px)`)} />
            <div style={side(`rotateY(90deg) translateZ(${h}px)`)} />
            <div style={side(`rotateY(-90deg) translateZ(${h}px)`)} />
            <div style={side(`rotateX(90deg) translateZ(${h}px)`)} />
            {/* the "confirmed" glow, lit in sequence; the last block is the finalized one */}
            <div style={{ position: 'absolute', inset: 0, borderRadius: 5, background: `${lit}55`, border: `1.5px solid ${lit}`,
              boxShadow: `0 0 12px ${lit}88`, transform: `translateZ(${h}px)`, animation: `q3f-light 3.6s ease-out ${i * 0.7}s infinite` }} />
          </div>
        )
      })}
    </div>
  )
}

// ─── Permanent history: a drum of record cards that rolls over ───────────────
export function HistoryScene() {
  const CARDS = 8
  const R = 54
  return (
    <div style={{ ...box(90, 100), transform: 'rotateY(-32deg) rotateZ(-4deg)' }}>
      <div style={{ position: 'absolute', left: 0, top: 50 - 18, width: 90, height: 36, transformStyle: 'preserve-3d', animation: 'q3f-spinx 16s linear infinite' }}>
        {Array.from({ length: CARDS }, (_, i) => (
          <div key={i} style={{
            position: 'absolute', inset: 0, borderRadius: 7, backfaceVisibility: 'hidden',
            background: 'linear-gradient(135deg, #14304f 0%, #0f2038 100%)', border: `1px solid ${Q.border2}`,
            transform: `rotateX(${i * (360 / CARDS)}deg) translateZ(${R}px)`,
            padding: '7px 9px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 5,
          }}>
            <span style={{ height: 4, width: i % 2 ? '70%' : '55%', borderRadius: 2, background: '#38bdf8', opacity: 0.8 }} />
            <span style={{ height: 3, width: '85%', borderRadius: 2, background: 'rgba(148,163,184,0.45)' }} />
            <span style={{ height: 3, width: '40%', borderRadius: 2, background: 'rgba(148,163,184,0.3)' }} />
          </div>
        ))}
      </div>
    </div>
  )
}
