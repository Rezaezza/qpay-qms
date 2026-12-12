import { useState } from 'react'
import { useAccount } from 'wagmi'
import { useEmployerPayrolls, type OnChainPayroll } from '../hooks/usePayrollContract'
import { useSwapHistory, type OnChainSwap } from '../hooks/useSwapHistory'
import { getExplorerTxUrl, truncateHash, timeAgo } from '../lib/utils'
import { ExternalLink, Users, ArrowLeftRight, Wallet, Loader2, Download, Repeat, ShieldCheck } from 'lucide-react'
import { TokenIcon } from '../components/TokenIcon'
import { Q } from '../theme'
import { formatUnits } from 'viem'
import { useFinality } from '../hooks/useFinality'
import { useUserEscrows } from '../hooks/useEscrowContract'
import { FinalityBadge } from '../components/FinalityBadge'
import { EscrowHistoryRow } from '../components/EscrowHistoryRow'
import { downloadCsv, dateStamp } from '../lib/csv'
import { setPrefill, addOneMonth, toDateInput, type PrefillRow } from '../lib/payrollPrefill'

type Tab = 'swap' | 'payroll' | 'escrow'

const card = { background: Q.surf2, border: `1px solid ${Q.border}`, borderRadius: 16 }

/** Next payroll for a paid entry: same day next month, or today if that date has already passed. */
function toPrefillRow(p: OnChainPayroll): PrefillRow {
  const base = p.startDate > 0n ? new Date(Number(p.startDate) * 1000) : new Date()
  let next = addOneMonth(base)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (next < today) next = today
  return {
    name: p.employeeName,
    wallet: p.employee,
    amount: p.amountFormatted,
    tokenSymbol: p.tokenSymbol,
    startDate: toDateInput(next),
  }
}

const pillBtn = {
  display: 'flex', alignItems: 'center', gap: 6, background: 'transparent',
  border: `1px solid ${Q.border}`, borderRadius: 10, padding: '7px 12px',
  cursor: 'pointer', color: Q.muted, fontSize: 13, fontWeight: 600,
} as const

// ─── Swap row (on-chain Transfer events) ─────────────────────────────────────
function SwapRow({ s, last, finalized }: { s: OnChainSwap; last: boolean; finalized: boolean | null }) {
  return (
    <div style={{
      padding: '14px 20px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
      borderBottom: last ? 'none' : `1px solid ${Q.border}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <div style={{ position: 'relative', width: 44, height: 38, flexShrink: 0 }}>
          <div style={{ position: 'absolute', left: 0, top: 0 }}>
            <TokenIcon symbol={s.fromSymbol} size={28} />
          </div>
          <div style={{ position: 'absolute', right: 0, bottom: 0 }}>
            <TokenIcon symbol={s.toSymbol} size={22} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={{ color: Q.ink, fontSize: 13, fontWeight: 600, margin: 0 }}>
            {s.fromSymbol} <span style={{ color: Q.subtle, fontWeight: 400 }}>→</span> {s.toSymbol}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
            {s.timestamp > 0 && (
              <span style={{ color: Q.subtle, fontSize: 11 }}>{timeAgo(new Date(s.timestamp * 1000))}</span>
            )}
            <FinalityBadge finalized={finalized} />
            <a href={getExplorerTxUrl(s.txHash)} target="_blank" rel="noopener noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 3, color: Q.acc, fontSize: 11, textDecoration: 'none' }}>
              {truncateHash(s.txHash)} <ExternalLink size={9} />
            </a>
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, fontFamily: 'monospace' }}>
          <span style={{ color: Q.danger }}>-{Number(s.fromAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}</span>
          <span style={{ color: Q.subtle }}> {s.fromSymbol}</span>
        </p>
        <p style={{ margin: '3px 0 0', fontSize: 13, fontWeight: 700, fontFamily: 'monospace' }}>
          <span style={{ color: Q.success }}>+{Number(s.toAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}</span>
          <span style={{ color: Q.subtle }}> {s.toSymbol}</span>
        </p>
        {s.timestamp > 0 && (
          <p style={{ color: Q.subtle, fontSize: 11, margin: '2px 0 0' }}>
            {new Date(s.timestamp * 1000).toLocaleDateString()}
          </p>
        )}
      </div>
    </div>
  )
}

// ─── Payroll row (on-chain) ───────────────────────────────────────────────────
const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000'

function PayrollHistoryRow({ p, last, finalized, onRepeat }: {
  p: OnChainPayroll; last: boolean; finalized: boolean | null; onRepeat: () => void
}) {
  // Payment tx hash is stored inside the contract (PayrollEntry.txRef)
  const txHashFromLog = p.txRef && p.txRef !== ZERO_HASH ? p.txRef : null
  const tokenColor = p.tokenSymbol === 'USDT' ? '#26a17b' : '#2775ca'
  const amountNum  = parseFloat(formatUnits(p.amount, 6))
  const paidDate   = p.paidAt > 0n ? new Date(Number(p.paidAt) * 1000) : null

  return (
    <div style={{
      padding: '14px 20px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
      borderBottom: last ? 'none' : `1px solid ${Q.border}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <TokenIcon symbol={p.tokenSymbol} size={32} />
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <p style={{ color: Q.ink, fontSize: 13, fontWeight: 600, margin: 0 }}>{p.employeeName}</p>
            <span style={{
              background: '#16a34a22', color: '#16a34a',
              borderRadius: 6, fontSize: 10, fontWeight: 700, padding: '1px 7px',
            }}>Paid</span>
            <FinalityBadge finalized={finalized} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
            <span style={{ color: Q.subtle, fontSize: 11 }}>
              {`${p.employee.slice(0, 6)}…${p.employee.slice(-4)}`}
            </span>
            {paidDate && (
              <span style={{ color: Q.subtle, fontSize: 11 }}>· {timeAgo(paidDate)}</span>
            )}
            {txHashFromLog && (
              <a href={getExplorerTxUrl(txHashFromLog)} target="_blank" rel="noopener noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: 3, color: Q.acc, fontSize: 11, textDecoration: 'none' }}>
                {truncateHash(txHashFromLog)} <ExternalLink size={9} />
              </a>
            )}
            <button onClick={onRepeat} title="Create a new payroll with the same details"
              style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'none', border: 'none', padding: 0,
                cursor: 'pointer', color: Q.acc, fontSize: 11, fontWeight: 600 }}>
              <Repeat size={10} /> Repeat
            </button>
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, fontFamily: 'monospace' }}>
          <span style={{ color: tokenColor }}>
            -{amountNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </p>
        <p style={{ color: Q.subtle, fontSize: 11, margin: '2px 0 0' }}>{p.tokenSymbol}</p>
        {paidDate && (
          <p style={{ color: Q.subtle, fontSize: 11, margin: '2px 0 0' }}>{paidDate.toLocaleDateString()}</p>
        )}
      </div>
    </div>
  )
}

// ─── Main ────────────────────────────────────────────────────────────────────
export function History({ onNavigate }: { onNavigate: (p: string) => void }) {
  const { address, isConnected } = useAccount()
  const [tab, setTab] = useState<Tab>('swap')

  // All data from on-chain — no localStorage
  const { data: swaps = [], isLoading: loadingSwaps } = useSwapHistory(address)
  const { paid: paidPayrolls, isLoading: loadingPayrolls } = useEmployerPayrolls()

  const sortedPayrolls = [...paidPayrolls].sort((a, b) => Number(b.paidAt) - Number(a.paidAt))

  // Escrows where this wallet is buyer or seller, newest first (from the contract)
  const { asBuyer, asSeller, isLoading: loadingEscrows } = useUserEscrows()
  const escrowRows = [
    ...asBuyer.map(e => ({ e, role: 'Buyer' as const })),
    ...asSeller.map(e => ({ e, role: 'Seller' as const })),
  ].sort((a, b) => Number(b.e.createdAt) - Number(a.e.createdAt))

  // Finality of the chain (hidden when the RPC cannot report it)
  const fin = useFinality()
  const swapFinal    = (s: OnChainSwap)     => (fin.supported ? fin.isFinalizedAtBlock(s.blockNumber) : null)
  const payrollFinal = (p: OnChainPayroll)  => (fin.supported ? fin.isFinalizedAtTime(p.paidAt)      : null)

  const escrowFinal = (e: { settledAt: bigint; createdAt: bigint }) =>
    (fin.supported ? fin.isFinalizedAtTime(e.settledAt > 0n ? e.settledAt : e.createdAt) : null)

  function exportEscrows() {
    const stamp = dateStamp()
    downloadCsv(`qpay-escrow-${stamp}.csv`, [
      ['Created (UTC)', 'Title', 'Role', 'Counterparty', 'Amount', 'Token', 'Status', 'Escrow ID', 'Funding tx', 'Settlement tx'],
      ...escrowRows.map(({ e, role }) => [
        new Date(Number(e.createdAt) * 1000).toISOString(),
        e.title, role, role === 'Buyer' ? e.seller : e.buyer, e.amountFormatted, e.tokenSymbol,
        e.statusLabel, String(e.id),
        e.createTxRef !== ZERO_HASH ? e.createTxRef : '',
        e.settleTxRef !== ZERO_HASH ? e.settleTxRef : '',
      ]),
    ])
  }

  function exportSwaps() {
    const stamp = dateStamp()
    downloadCsv(`qpay-swaps-${stamp}.csv`, [
      ['Date (UTC)', 'From token', 'From amount', 'To token', 'To amount', 'Tx hash'],
      ...swaps.map(s => [
        s.timestamp > 0 ? new Date(s.timestamp * 1000).toISOString() : '',
        s.fromSymbol, s.fromAmount, s.toSymbol, s.toAmount, s.txHash,
      ]),
    ])
  }

  function exportPayrolls() {
    const stamp = dateStamp()
    downloadCsv(`qpay-payroll-${stamp}.csv`, [
      ['Paid date (UTC)', 'Employee', 'Wallet', 'Amount', 'Token', 'Payroll ID', 'Tx hash'],
      ...sortedPayrolls.map(p => [
        p.paidAt > 0n ? new Date(Number(p.paidAt) * 1000).toISOString() : '',
        p.employeeName, p.employee, p.amountFormatted, p.tokenSymbol, String(p.id),
        p.txRef && p.txRef !== ZERO_HASH ? p.txRef : '',
      ]),
    ])
  }

  // Repeat: hand the rows to Create Payroll in memory (nothing is sent on-chain)
  function repeatOne(p: OnChainPayroll) {
    setPrefill([toPrefillRow(p)])
    onNavigate('payroll/create')
  }

  function repeatAll() {
    // latest paid entry per wallet + token (sortedPayrolls is newest first)
    const seen = new Set<string>()
    const latest: OnChainPayroll[] = []
    for (const p of sortedPayrolls) {
      const key = `${p.employee.toLowerCase()}-${p.tokenSymbol}`
      if (seen.has(key)) continue
      seen.add(key)
      latest.push(p)
    }
    setPrefill(latest.map(toPrefillRow))
    onNavigate('payroll/create')
  }

  function tabBtn(t: Tab, label: string, count: number, loading: boolean) {
    return (
      <button
        key={t}
        onClick={() => setTab(t)}
        style={{
          padding: '7px 18px', borderRadius: 10, fontSize: 13, fontWeight: 600,
          cursor: 'pointer', transition: 'all 0.15s',
          border: `1px solid ${tab === t ? Q.border2 : Q.border}`,
          background: tab === t ? Q.accDim : 'transparent',
          color: tab === t ? Q.acc : Q.muted,
          display: 'flex', alignItems: 'center', gap: 7,
        }}
      >
        {label}
        {loading ? (
          <Loader2 size={12} style={{ animation: 'spin 1s linear infinite', color: Q.subtle }} />
        ) : (
          <span style={{
            background: tab === t ? Q.acc : Q.surf3,
            color: tab === t ? '#fff' : Q.subtle,
            borderRadius: 20, fontSize: 11, fontWeight: 700,
            padding: '1px 7px', minWidth: 22, textAlign: 'center',
          }}>
            {count}
          </span>
        )}
      </button>
    )
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "'Space Grotesk',sans-serif", margin: 0, fontSize: 28, fontWeight: 700, color: Q.ink, letterSpacing: '-0.02em' }}>
            History
          </h1>
          <p style={{ margin: '4px 0 0', color: Q.muted, fontSize: 14 }}>
            {loadingSwaps ? '…' : swaps.length} swap{swaps.length !== 1 ? 's' : ''} · {sortedPayrolls.length} payroll payment{sortedPayrolls.length !== 1 ? 's' : ''} · {escrowRows.length} escrow{escrowRows.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {tabBtn('swap',    'Swap History',    swaps.length,    loadingSwaps)}
          {tabBtn('payroll', 'Payroll History', sortedPayrolls.length, loadingPayrolls)}
          {tabBtn('escrow',  'Escrow History',  escrowRows.length,     loadingEscrows)}
        </div>
      </div>

      {isConnected && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {tab === 'payroll' && (
            <button onClick={repeatAll} disabled={sortedPayrolls.length === 0} style={{ ...pillBtn, opacity: sortedPayrolls.length === 0 ? 0.5 : 1 }}>
              <Repeat size={14} /> Repeat all
            </button>
          )}
          <button
            onClick={tab === 'swap' ? exportSwaps : tab === 'payroll' ? exportPayrolls : exportEscrows}
            disabled={(tab === 'swap' ? swaps.length : tab === 'payroll' ? sortedPayrolls.length : escrowRows.length) === 0}
            style={{ ...pillBtn, opacity: (tab === 'swap' ? swaps.length : tab === 'payroll' ? sortedPayrolls.length : escrowRows.length) === 0 ? 0.5 : 1 }}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      )}


      <div style={{ height: 1, background: Q.border }} />

      {/* Not connected */}
      {!isConnected && (
        <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
          <Wallet size={36} style={{ color: Q.subtle, display: 'block', margin: '0 auto 12px' }} />
          <p style={{ color: Q.muted, fontSize: 15, fontWeight: 500, margin: '0 0 4px' }}>Connect your wallet</p>
          <p style={{ color: Q.subtle, fontSize: 13, margin: 0 }}>Connect to view your on-chain history</p>
        </div>
      )}

      {/* Swap tab */}
      {isConnected && tab === 'swap' && (
        loadingSwaps ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <Loader2 size={32} style={{ color: Q.acc, display: 'block', margin: '0 auto 12px', animation: 'spin 1s linear infinite' }} />
            <p style={{ color: Q.muted, fontSize: 14, margin: 0 }}>Loading swap history from blockchain…</p>
          </div>
        ) : swaps.length === 0 ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <ArrowLeftRight size={36} style={{ color: Q.subtle, display: 'block', margin: '0 auto 12px' }} />
            <p style={{ color: Q.muted, fontSize: 15, fontWeight: 500, margin: '0 0 4px' }}>No swaps yet</p>
            <p style={{ color: Q.subtle, fontSize: 13, margin: 0 }}>Your completed swaps will appear here</p>
          </div>
        ) : (
          <div style={{ ...card, overflow: 'hidden' }}>
            {swaps.map((s, i) =>
              <SwapRow key={s.txHash} s={s} last={i === swaps.length - 1} finalized={swapFinal(s)} />
            )}
          </div>
        )
      )}

      {/* Payroll tab */}
      {isConnected && tab === 'payroll' && (
        loadingPayrolls ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <Loader2 size={32} style={{ color: Q.acc, display: 'block', margin: '0 auto 12px', animation: 'spin 1s linear infinite' }} />
            <p style={{ color: Q.muted, fontSize: 14, margin: 0 }}>Loading payroll history from blockchain…</p>
          </div>
        ) : sortedPayrolls.length === 0 ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <Users size={36} style={{ color: Q.subtle, display: 'block', margin: '0 auto 12px' }} />
            <p style={{ color: Q.muted, fontSize: 15, fontWeight: 500, margin: '0 0 4px' }}>No payroll payments yet</p>
            <p style={{ color: Q.subtle, fontSize: 13, margin: 0 }}>Completed payroll payments will appear here</p>
          </div>
        ) : (
          <div style={{ ...card, overflow: 'hidden' }}>
            {sortedPayrolls.map((p, i) =>
              <PayrollHistoryRow
                key={String(p.id)}
                p={p}
                last={i === sortedPayrolls.length - 1}
                finalized={payrollFinal(p)}
                onRepeat={() => repeatOne(p)}
              />
            )}
          </div>
        )
      )}

      {/* Escrow tab */}
      {isConnected && tab === 'escrow' && (
        loadingEscrows ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <Loader2 size={32} style={{ color: Q.acc, display: 'block', margin: '0 auto 12px', animation: 'spin 1s linear infinite' }} />
            <p style={{ color: Q.muted, fontSize: 14, margin: 0 }}>Loading escrow history from blockchain…</p>
          </div>
        ) : escrowRows.length === 0 ? (
          <div style={{ ...card, padding: '56px 16px', textAlign: 'center' }}>
            <ShieldCheck size={36} style={{ color: Q.subtle, display: 'block', margin: '0 auto 12px' }} />
            <p style={{ color: Q.muted, fontSize: 15, fontWeight: 500, margin: '0 0 4px' }}>No escrows yet</p>
            <p style={{ color: Q.subtle, fontSize: 13, margin: 0 }}>Escrows you create or receive will appear here</p>
          </div>
        ) : (
          <div style={{ ...card, overflow: 'hidden' }}>
            {escrowRows.map(({ e, role }, i) =>
              <EscrowHistoryRow key={`${role}-${String(e.id)}`} e={e} role={role}
                last={i === escrowRows.length - 1} finalized={escrowFinal(e)} />
            )}
          </div>
        )
      )}
    </div>
  )
}
