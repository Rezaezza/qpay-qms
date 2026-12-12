import { useEffect, useState } from 'react'
import { useAccount, useWaitForTransactionReceipt } from 'wagmi'
import { toast } from 'sonner'
import { AlertCircle, CheckCircle, Clock, ExternalLink, Loader2, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import { Q, glassStyle, glass2Style } from '../theme'
import { TokenIcon } from '../components/TokenIcon'
import { LowGasNotice } from '../components/LowGasNotice'
import { QPAY_ESCROW_ADDRESS } from '../config'
import {
  ESCROW_STATUS, escrowErrorMessage, hasHash, useEscrowActions, useEscrowReviewPeriod, useUserEscrows,
  type OnChainEscrow,
} from '../hooks/useEscrowContract'
import { useRefreshOnchain } from '../hooks/useRefreshOnchain'
import { getExplorerAddressUrl, getExplorerTxUrl, truncateHash } from '../lib/utils'

interface EscrowProps { onNavigate: (p: string) => void }

type Action = 'markDelivered' | 'release' | 'refundBySeller' | 'refundAfterDeadline' | 'claimAfterReview'
const SETTLING: Action[] = ['release', 'refundBySeller', 'refundAfterDeadline', 'claimAfterReview']

function useNowSeconds(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

function fmtDuration(sec: number): string {
  if (sec <= 0) return 'now'
  const d = Math.floor(sec / 86_400), h = Math.floor((sec % 86_400) / 3_600), m = Math.floor((sec % 3_600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${Math.max(m, 1)}m`
}
const fmtDate = (ts: bigint) => new Date(Number(ts) * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

const STATUS_COLOR: Record<string, string> = {
  Funded: Q.warn, Delivered: Q.acc, Released: Q.success, Refunded: Q.muted,
}

// ─── One escrow card ─────────────────────────────────────────────────────────
function EscrowCard({ entry, role, now, reviewSeconds }: {
  entry: OnChainEscrow; role: 'buyer' | 'seller'; now: number; reviewSeconds: number
}) {
  const actions = useEscrowActions()
  const refreshOnchain = useRefreshOnchain()
  const [confirm, setConfirm]         = useState<Action | null>(null)
  const [kind, setKind]               = useState<Action | null>(null)
  const [actionHash, setActionHash]   = useState<`0x${string}` | undefined>()
  const [recordHash, setRecordHash]   = useState<`0x${string}` | undefined>()
  const [receiptRejected, setReceiptRejected] = useState(false)
  const toastId = `escrow-${String(entry.id)}`

  const { isLoading: actionPending, isSuccess: actionOk, isError: actionFailed } = useWaitForTransactionReceipt({ hash: actionHash })
  const { isLoading: recordPending, isSuccess: recordOk, isError: recordFailed } = useWaitForTransactionReceipt({ hash: recordHash })

  const settling      = kind !== null && SETTLING.includes(kind)
  const receiptPhase  = actionOk && settling && !recordOk
  const receiptFailed = receiptRejected || recordFailed
  const busy = actions.isPending || actionPending || recordPending || receiptPhase

  async function saveReceipt() {
    if (!actionHash) return
    setReceiptRejected(false)
    setRecordHash(undefined)
    toast.loading('Confirmed. Confirm the 2nd transaction to save the receipt on-chain…', { id: toastId })
    try {
      setRecordHash(await actions.recordTxRef(entry.id, true, actionHash))
      toast.loading('Saving receipt to the blockchain…', { id: toastId })
    } catch {
      setReceiptRejected(true)
      toast.error('Receipt not saved yet. Tap "Save receipt" to retry.', { id: toastId })
    }
  }

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!actionOk) return
    void refreshOnchain()
    if (settling) void saveReceipt()
    else toast.success('Marked as delivered. The buyer can now release the payment.', { id: toastId })
  }, [actionOk])
  useEffect(() => { if (actionFailed) toast.error('Transaction failed', { id: toastId }) }, [actionFailed])
  useEffect(() => {
    if (!recordOk || !actionHash) return
    void refreshOnchain()
    toast.success(
      <div>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Done. Receipt saved on-chain.</div>
        <a href={getExplorerTxUrl(actionHash)} target="_blank" rel="noopener noreferrer"
          style={{ color: '#6c5ce7', fontSize: 12 }}>{truncateHash(actionHash)} ↗</a>
      </div>, { id: toastId, duration: 8000 })
  }, [recordOk])
  useEffect(() => { if (recordFailed) toast.error('Receipt not saved yet. Tap "Save receipt" to retry.', { id: toastId }) }, [recordFailed])
  /* eslint-enable react-hooks/exhaustive-deps */

  async function run(action: Action) {
    setConfirm(null)
    setKind(action); setActionHash(undefined); setRecordHash(undefined); setReceiptRejected(false)
    toast.loading('Confirm in your wallet…', { id: toastId })
    try {
      setActionHash(await actions[action](entry.id))
      toast.loading('Waiting for confirmation…', { id: toastId })
    } catch (e) {
      toast.dismiss(toastId)
      toast.error(escrowErrorMessage(e))
    }
  }

  const amount = parseFloat(entry.amountFormatted).toLocaleString(undefined, { minimumFractionDigits: 2 })
  const statusColor = STATUS_COLOR[entry.statusLabel] ?? Q.muted
  const deadline = Number(entry.deadline)
  const reviewEnds = Number(entry.deliveredAt) + reviewSeconds
  const counterparty = role === 'buyer' ? entry.seller : entry.buyer
  const open = entry.status === ESCROW_STATUS.Funded || entry.status === ESCROW_STATUS.Delivered
  const confirmText: Record<Action, string> = {
    markDelivered: '', release: `Release ${amount} ${entry.tokenSymbol} to the seller?`,
    refundBySeller: `Refund ${amount} ${entry.tokenSymbol} to the buyer?`,
    refundAfterDeadline: `Take back ${amount} ${entry.tokenSymbol}?`, claimAfterReview: '',
  }

  const btn = (action: Action, text: string, opts: { primary?: boolean; enabled?: boolean; ask?: boolean } = {}) => {
    const enabled = (opts.enabled ?? true) && !busy
    return (
      <button key={action} disabled={!enabled}
        onClick={() => { if (opts.ask) setConfirm(action); else void run(action) }}
        style={{ flex: 1, minWidth: 130, padding: '9px 14px', borderRadius: 8, fontWeight: 700, fontSize: 13,
          cursor: enabled ? 'pointer' : 'not-allowed',
          border: opts.primary ? 'none' : `1px solid ${Q.border}`,
          background: !enabled ? Q.surf3 : opts.primary ? Q.acc : 'transparent',
          color: !enabled ? Q.subtle : opts.primary ? '#fff' : Q.ink2 }}>
        {text}
      </button>
    )
  }

  return (
    <div style={{ ...glass2Style, borderRadius: 12, padding: '16px 20px', marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <TokenIcon symbol={entry.tokenSymbol} size={36} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: Q.ink, fontWeight: 700, fontSize: 15, overflowWrap: 'anywhere' }}>{entry.title}</span>
            <span style={{ fontSize: 11, color: statusColor, background: statusColor + '22', borderRadius: 20, padding: '2px 8px', fontWeight: 600 }}>
              {entry.statusLabel}
            </span>
          </div>
          <div style={{ color: Q.muted, fontSize: 12, marginTop: 3 }}>
            {role === 'buyer' ? 'Seller' : 'Buyer'}{' '}
            <a href={getExplorerAddressUrl(counterparty)} target="_blank" rel="noopener noreferrer"
              style={{ color: Q.muted, textDecoration: 'none' }}>{short(counterparty)}</a>
            <span style={{ color: Q.subtle }}> · #{String(entry.id)}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ color: entry.tokenSymbol === 'USDT' ? '#26a17b' : '#2775ca', fontWeight: 700, fontSize: 16 }}>{amount}</div>
          <div style={{ color: Q.muted, fontSize: 12 }}>{entry.tokenSymbol}</div>
        </div>
      </div>

      {/* Timing line */}
      <div style={{ color: Q.muted, fontSize: 12, marginTop: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Clock size={12} />
        {entry.status === ESCROW_STATUS.Funded && (now <= deadline
          ? <>Seller must deliver by {fmtDate(entry.deadline)} ({fmtDuration(deadline - now)} left)</>
          : <>Deadline passed on {fmtDate(entry.deadline)}</>)}
        {entry.status === ESCROW_STATUS.Delivered && (now >= reviewEnds
          ? <>Delivered {fmtDate(entry.deliveredAt)}. Review period is over, the seller can claim.</>
          : <>Delivered {fmtDate(entry.deliveredAt)}. Seller can claim in {fmtDuration(reviewEnds - now)}.</>)}
        {entry.status === ESCROW_STATUS.Released && <>Released to the seller on {fmtDate(entry.settledAt)}</>}
        {entry.status === ESCROW_STATUS.Refunded && <>Refunded to the buyer on {fmtDate(entry.settledAt)}</>}
      </div>

      {/* Actions */}
      {open && !receiptPhase && (
        <div style={{ borderTop: `1px solid ${Q.border}`, marginTop: 12, paddingTop: 12 }}>
          {confirm ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ color: Q.warn, fontSize: 13 }}>{confirmText[confirm]}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => { void run(confirm) }} disabled={busy}
                  style={{ padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', background: Q.acc, color: '#fff', fontWeight: 700, fontSize: 12 }}>
                  Yes, confirm
                </button>
                <button onClick={() => setConfirm(null)}
                  style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${Q.border}`, cursor: 'pointer', background: 'transparent', color: Q.muted, fontSize: 12 }}>
                  No
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {role === 'buyer' && <>
                {btn('release', busy ? 'Working…' : 'Release payment', { primary: true, ask: true })}
                {entry.status === ESCROW_STATUS.Funded && btn('refundAfterDeadline',
                  now > deadline ? 'Get a refund' : `Refund after ${fmtDate(entry.deadline)}`,
                  { enabled: now > deadline, ask: true })}
              </>}
              {role === 'seller' && <>
                {entry.status === ESCROW_STATUS.Funded && btn('markDelivered',
                  now <= deadline ? 'Mark as delivered' : 'Deadline passed', { primary: true, enabled: now <= deadline })}
                {entry.status === ESCROW_STATUS.Delivered && btn('claimAfterReview',
                  now >= reviewEnds ? 'Claim payment' : `Claim in ${fmtDuration(reviewEnds - now)}`,
                  { primary: true, enabled: now >= reviewEnds })}
                {btn('refundBySeller', 'Refund to buyer', { ask: true })}
              </>}
            </div>
          )}
          {role === 'buyer' && entry.status === ESCROW_STATUS.Funded && now > deadline && (
            <div style={{ color: Q.subtle, fontSize: 11.5, marginTop: 8 }}>
              The seller missed the deadline. You can still release the payment if you accepted the work late.
            </div>
          )}
        </div>
      )}

      {/* Receipt (2nd transaction) */}
      {receiptPhase && (
        <div style={{ borderTop: `1px solid ${Q.border}`, marginTop: 12, paddingTop: 12 }}>
          {receiptFailed ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ color: Q.warn, fontSize: 12 }}>Done. The receipt is not saved yet.</span>
              <button onClick={() => { void saveReceipt() }}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', background: Q.acc, color: '#fff', fontWeight: 700, fontSize: 13 }}>
                Save receipt
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={15} color={Q.acc} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
              <span style={{ color: Q.ink2, fontSize: 12 }}>
                {recordHash ? 'Saving receipt to the blockchain…' : 'Confirm the 2nd transaction in your wallet to save the receipt…'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Settled: receipts */}
      {!open && (hasHash(entry.createTxRef) || hasHash(entry.settleTxRef)) && (
        <div style={{ borderTop: `1px solid ${Q.border}`, marginTop: 12, paddingTop: 10, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {([['Funded', entry.createTxRef], ['Settled', entry.settleTxRef]] as const).filter(([, h]) => hasHash(h)).map(([name, h]) => (
            <a key={name} href={getExplorerTxUrl(h)} target="_blank" rel="noopener noreferrer"
              style={{ color: Q.acc, fontSize: 12, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
              <CheckCircle size={12} /> {name}: {truncateHash(h)} <ExternalLink size={10} />
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────
export function Escrow({ onNavigate }: EscrowProps) {
  const { isConnected } = useAccount()
  const { asBuyer, asSeller, isLoading } = useUserEscrows()
  const reviewSeconds = useEscrowReviewPeriod()
  const refreshOnchain = useRefreshOnchain()
  const now = useNowSeconds()
  const [tab, setTab] = useState<'buyer' | 'seller'>('buyer')

  if (!isConnected) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...glassStyle, borderRadius: 20, padding: 40, textAlign: 'center', maxWidth: 380 }}>
          <Wallet size={44} color={Q.acc} style={{ margin: '0 auto 14px' }} />
          <h2 style={{ color: Q.ink, fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>Connect Your Wallet</h2>
          <p style={{ color: Q.muted, fontSize: 14, margin: 0 }}>Connect your wallet to see your escrows.</p>
        </div>
      </div>
    )
  }

  const list = tab === 'buyer' ? asBuyer : asSeller
  const heldAsBuyer = asBuyer.filter(e => e.status <= ESCROW_STATUS.Delivered).length
  const toClaim = asSeller.filter(e => e.status <= ESCROW_STATUS.Delivered).length

  return (
    <div style={{ minHeight: '100vh', background: Q.bg, paddingBottom: 100 }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '0 16px' }}>
        <div style={{ ...glassStyle, borderRadius: 20, padding: '28px 28px 24px', marginBottom: 20,
          background: 'linear-gradient(135deg, #0d1c35 0%, #0f2040 100%)', border: `1px solid ${Q.border2}` }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div style={{ background: Q.acc + '22', borderRadius: 10, padding: 8 }}><ShieldCheck size={20} color={Q.acc} /></div>
                <span style={{ color: Q.acc, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Escrow</span>
              </div>
              <h1 style={{ color: Q.ink, fontSize: 22, fontWeight: 800, margin: '0 0 8px' }}>Pay safely, release when ready</h1>
              <p style={{ color: Q.ink2, fontSize: 13, lineHeight: 1.6, margin: '0 0 14px', maxWidth: 420 }}>
                Lock USDT or USDC in a contract for someone you do not know yet. They get paid when you are happy,
                and you get it back if they do not deliver.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {['No fees', 'No middleman', 'Time-based protection', 'On-chain records'].map(f => (
                  <span key={f} style={{ background: Q.acc + '18', color: Q.acc2, borderRadius: 20, padding: '4px 12px',
                    fontSize: 12, fontWeight: 500, border: `1px solid ${Q.acc}33` }}>{f}</span>
                ))}
              </div>
            </div>
            <button onClick={() => onNavigate('escrow/create')}
              style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6, background: Q.acc, color: '#fff',
                border: 'none', borderRadius: 10, padding: '10px 18px', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
              <Plus size={16} /> New Escrow
            </button>
          </div>
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${Q.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: Q.subtle, fontSize: 11 }}>Contract:</span>
            <a href={getExplorerAddressUrl(QPAY_ESCROW_ADDRESS)} target="_blank" rel="noopener noreferrer"
              style={{ color: Q.acc, fontSize: 11, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
              {QPAY_ESCROW_ADDRESS.slice(0, 10)}…{QPAY_ESCROW_ADDRESS.slice(-8)}<ExternalLink size={10} />
            </a>
          </div>
        </div>

        <div style={{ ...glass2Style, borderRadius: 12, padding: '14px 18px', marginBottom: 16, display: 'flex', gap: 10 }}>
          <AlertCircle size={16} color={Q.acc} style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ color: Q.ink2, fontSize: 13, margin: 0, lineHeight: 1.6 }}>
            <strong style={{ color: Q.ink }}>How it works:</strong> the buyer funds the escrow. The seller marks the work
            delivered before the deadline. The buyer releases the payment, or stays silent and the seller can claim after{' '}
            {reviewSeconds >= 86_400 ? `${Math.round(reviewSeconds / 86_400)} day(s)` : `${Math.round(reviewSeconds / 3_600)} hour(s)`}.
            If nothing is delivered by the deadline, the buyer can take the money back.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 4, background: Q.surf2, borderRadius: 10, padding: 4 }}>
            {([['buyer', `As buyer (${asBuyer.length})`], ['seller', `As seller (${asSeller.length})`]] as const).map(([key, text]) => (
              <button key={key} onClick={() => setTab(key)}
                style={{ padding: '6px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 13,
                  background: tab === key ? Q.acc : 'transparent', color: tab === key ? '#fff' : Q.muted }}>{text}</button>
            ))}
          </div>
          <button onClick={() => { void refreshOnchain() }} disabled={isLoading}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: Q.surf2, border: `1px solid ${Q.border}`,
              borderRadius: 8, padding: '6px 12px', cursor: 'pointer', color: Q.muted, fontSize: 13 }}>
            <RefreshCw size={13} style={{ animation: isLoading ? 'spin 1s linear infinite' : 'none' }} /> Refresh
          </button>
        </div>

        <LowGasNotice />

        {(heldAsBuyer > 0 || toClaim > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            {[{ l: 'Open as buyer', v: heldAsBuyer }, { l: 'Open as seller', v: toClaim }].map(s => (
              <div key={s.l} style={{ ...glass2Style, borderRadius: 10, padding: '12px 16px' }}>
                <div style={{ color: Q.ink, fontWeight: 700, fontSize: 18 }}>{s.v}</div>
                <div style={{ color: Q.muted, fontSize: 11 }}>{s.l}</div>
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <RefreshCw size={28} color={Q.acc} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px' }} />
            <p style={{ color: Q.muted, fontSize: 14 }}>Loading escrows from chain…</p>
          </div>
        )}

        {!isLoading && list.length === 0 && (
          <div style={{ ...glassStyle, borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
            <ShieldCheck size={40} color={Q.muted} style={{ margin: '0 auto 12px' }} />
            <h3 style={{ color: Q.ink, fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>
              {tab === 'buyer' ? 'No escrows as buyer yet' : 'No escrows as seller yet'}
            </h3>
            <p style={{ color: Q.muted, fontSize: 14, margin: '0 0 20px' }}>
              {tab === 'buyer' ? 'Create an escrow to pay someone safely.' : 'Escrows that other people fund for you will appear here.'}
            </p>
            {tab === 'buyer' && (
              <button onClick={() => onNavigate('escrow/create')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: Q.acc, color: '#fff', border: 'none',
                  borderRadius: 10, padding: '10px 20px', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
                <Plus size={16} /> New Escrow
              </button>
            )}
          </div>
        )}

        {!isLoading && list.map(e => (
          <EscrowCard key={String(e.id)} entry={e} role={tab} now={now} reviewSeconds={reviewSeconds} />
        ))}
      </div>
    </div>
  )
}
