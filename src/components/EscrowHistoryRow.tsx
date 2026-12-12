import { ExternalLink } from 'lucide-react'
import { Q } from '../theme'
import { TokenIcon } from './TokenIcon'
import { FinalityBadge } from './FinalityBadge'
import { ESCROW_STATUS, hasHash, type OnChainEscrow } from '../hooks/useEscrowContract'
import { getExplorerAddressUrl, getExplorerTxUrl, truncateHash } from '../lib/utils'

const STATUS_COLOR: Record<string, string> = {
  Funded: Q.warn, Delivered: Q.acc, Released: Q.success, Refunded: Q.muted,
}

export function EscrowHistoryRow({ e, role, last, finalized }: {
  e: OnChainEscrow; role: 'Buyer' | 'Seller'; last: boolean; finalized: boolean | null
}) {
  const amount = parseFloat(e.amountFormatted)
  const tokenColor = e.tokenSymbol === 'USDT' ? '#26a17b' : '#2775ca'
  const statusColor = STATUS_COLOR[e.statusLabel] ?? Q.muted
  const counterparty = role === 'Buyer' ? e.seller : e.buyer
  const when = Number(e.settledAt > 0n ? e.settledAt : e.createdAt)
  // Sign from the viewer's point of view: money out for a paid buyer, in for a paid seller
  const sign = e.status === ESCROW_STATUS.Released ? (role === 'Buyer' ? '-' : '+')
    : e.status === ESCROW_STATUS.Refunded ? (role === 'Buyer' ? '↺ ' : '') : ''
  const links = ([['Funded', e.createTxRef], ['Settled', e.settleTxRef]] as const).filter(([, h]) => hasHash(h))

  return (
    <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
      borderBottom: last ? 'none' : `1px solid ${Q.border}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <TokenIcon symbol={e.tokenSymbol} size={32} />
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: Q.ink, fontWeight: 600, fontSize: 14, overflowWrap: 'anywhere' }}>{e.title}</span>
            <span style={{ fontSize: 10, color: Q.muted, border: `1px solid ${Q.border}`, borderRadius: 6, padding: '1px 6px', fontWeight: 600 }}>{role}</span>
            <span style={{ fontSize: 10, color: statusColor, background: statusColor + '22', borderRadius: 20, padding: '1px 8px', fontWeight: 700 }}>{e.statusLabel}</span>
            <FinalityBadge finalized={finalized} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <a href={getExplorerAddressUrl(counterparty)} target="_blank" rel="noopener noreferrer"
              style={{ color: Q.muted, fontSize: 11, textDecoration: 'none' }}>
              {role === 'Buyer' ? 'Seller' : 'Buyer'} {counterparty.slice(0, 6)}…{counterparty.slice(-4)}
            </a>
            {links.length === 0 && <span style={{ color: Q.subtle, fontSize: 11 }}>No receipt saved</span>}
            {links.map(([name, h]) => (
              <a key={name} href={getExplorerTxUrl(h)} target="_blank" rel="noopener noreferrer"
                style={{ color: Q.acc, fontSize: 11, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3 }}>
                {name} {truncateHash(h)} <ExternalLink size={9} />
              </a>
            ))}
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: tokenColor }}>
          {sign}{amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
        <p style={{ color: Q.subtle, fontSize: 11, margin: '2px 0 0' }}>{e.tokenSymbol}</p>
        <p style={{ color: Q.subtle, fontSize: 11, margin: '2px 0 0' }}>{new Date(when * 1000).toLocaleDateString()}</p>
      </div>
    </div>
  )
}
