import { ConnectKitButton } from 'connectkit'
import { ArrowLeftRight, Clock, ShieldCheck, Users } from 'lucide-react'
import { Hero3D } from './Hero3D'
import { Scene3DStyles, Cube3D } from './Scene3D'
import { TiltCard } from './TiltCard'
import { Q } from '../theme'

const FEATURES = [
  { Icon: Users,          color: '#26a17b', label: 'Payroll', sub: 'Pay in USDT/USDC' },
  { Icon: ShieldCheck,    color: '#34d399', label: 'Escrow',  sub: 'Hold payments safely' },
  { Icon: ArrowLeftRight, color: '#38bdf8', label: 'Swap',    sub: 'Trade tokens' },
  { Icon: Clock,          color: '#a78bfa', label: 'History', sub: 'Track activity' },
]

export function WelcomeSplash() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: Q.bg, padding: '24px 20px 32px', gap: 0,
    }}>
      <Scene3DStyles />

      {/* Living 3D scene: spinning QMS coin, orbiting USDC and USDT, floating feature tiles */}
      <div style={{ width: '100%', maxWidth: 360, marginBottom: 8 }}>
        <Hero3D />
      </div>

      {/* Title */}
      <h1 style={{
        fontFamily: "'Space Grotesk',sans-serif",
        fontSize: 32, fontWeight: 800, color: Q.ink,
        margin: '0 0 10px', letterSpacing: '-0.03em', textAlign: 'center',
      }}>
        Welcome to Qpay
      </h1>

      <p style={{
        color: Q.ink2, fontSize: 15, margin: '0 0 28px',
        textAlign: 'center', maxWidth: 340, lineHeight: 1.5,
      }}>
        Payroll, escrow &amp; token swap on QMS Testnet.
      </p>

      {/* Connect Wallet button with a soft pulsing halo */}
      <ConnectKitButton.Custom>
        {({ show }) => (
          <div className="q3s" style={{ position: 'relative', marginBottom: 36 }}>
            <span
              aria-hidden="true"
              style={{
                position: 'absolute', inset: -6, borderRadius: 20,
                border: '1px solid rgba(14,165,233,0.45)',
                animation: 'q3s-halo 3s ease-in-out infinite', pointerEvents: 'none',
              }}
            />
            <button
              onClick={show}
              style={{
                position: 'relative', padding: '14px 40px', borderRadius: 14, fontSize: 16,
                fontWeight: 700, cursor: 'pointer', border: 'none',
                background: `linear-gradient(135deg, ${Q.acc} 0%, #38bdf8 100%)`,
                color: '#fff', boxShadow: '0 0 32px rgba(14,165,233,0.4)',
                letterSpacing: '-0.01em',
              }}
            >
              Connect Wallet
            </button>
          </div>
        )}
      </ConnectKitButton.Custom>

      {/* Feature cards: tilt to the pointer, each with a turning 3D cube */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))',
        gap: 10, width: '100%', maxWidth: 520,
      }}>
        {FEATURES.map(({ Icon, color, label, sub }) => (
          <TiltCard key={label} style={{
            background: Q.surf, border: `1px solid ${Q.border}`, borderRadius: 14,
            padding: '16px 12px 14px', textAlign: 'center',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, transform: 'translateZ(26px)' }}>
              <Cube3D Icon={Icon} color={color} size={40} />
            </div>
            <div style={{ fontWeight: 700, fontSize: 13, color: Q.ink, transform: 'translateZ(12px)' }}>{label}</div>
            <div style={{ fontSize: 11, color: Q.ink2, marginTop: 2 }}>{sub}</div>
          </TiltCard>
        ))}
      </div>
    </div>
  )
}
