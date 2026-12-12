import { useEffect, useMemo, useState } from 'react'
import { useAccount, useReadContract, useWaitForTransactionReceipt } from 'wagmi'
import { formatUnits, isAddress, parseEventLogs, parseUnits } from 'viem'
import { toast } from 'sonner'
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck, Wallet } from 'lucide-react'
import { Q, glassStyle, glass2Style } from '../theme'
import { TokenIcon } from '../components/TokenIcon'
import { LowGasNotice } from '../components/LowGasNotice'
import { ERC20_APPROVE_ABI, QMS_CHAIN_ID, QPAY_ESCROW_ABI, QPAY_ESCROW_ADDRESS, getStablecoin } from '../config'
import { escrowErrorMessage, useEscrowActions, useEscrowReviewPeriod } from '../hooks/useEscrowContract'
import { useTokenBalances } from '../hooks/useTokenBalances'
import { useRefreshOnchain } from '../hooks/useRefreshOnchain'
import { toDateInput } from '../lib/payrollPrefill'

interface CreateEscrowProps { onNavigate: (p: string) => void }

const input = {
  width: '100%', background: Q.surf, border: `1px solid ${Q.border}`,
  borderRadius: 10, color: Q.ink, fontSize: 14, padding: '10px 12px',
  outline: 'none', boxSizing: 'border-box' as const,
}
const label = { color: Q.muted, fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' as const }

const MAX_DEADLINE_DAYS = 360   // the contract allows 365; stay safely inside it
const DAY_MS = 86_400_000

/** End of the chosen calendar day in the user's timezone. */
function endOfDay(dateStr: string): Date {
  return new Date(`${dateStr}T23:59:59`)
}

function formatReview(seconds: number): string {
  if (seconds % 86_400 === 0) { const d = seconds / 86_400; return d === 1 ? '1 day' : `${d} days` }
  if (seconds % 3_600 === 0)  { const h = seconds / 3_600;  return h === 1 ? '1 hour' : `${h} hours` }
  return `${Math.round(seconds / 60)} minutes`
}

export function CreateEscrow({ onNavigate }: CreateEscrowProps) {
  const { address, isConnected } = useAccount()
  const [seller, setSeller]           = useState('')
  const [tokenSymbol, setTokenSymbol] = useState<'USDT' | 'USDC'>('USDT')
  const [amount, setAmount]           = useState('')
  const [deadline, setDeadline]       = useState(() => toDateInput(new Date(Date.now() + 7 * DAY_MS)))
  const [title, setTitle]             = useState('')

  const [approveHash, setApproveHash] = useState<`0x${string}` | undefined>()
  const [createHash, setCreateHash]   = useState<`0x${string}` | undefined>()
  const [recordHash, setRecordHash]   = useState<`0x${string}` | undefined>()
  const [receiptRejected, setReceiptRejected] = useState(false)

  const { approveToken, createEscrow, recordTxRef, isPending } = useEscrowActions()
  const refreshOnchain = useRefreshOnchain()
  const reviewSeconds  = useEscrowReviewPeriod()
  const { balances }   = useTokenBalances(address)
  const balance        = balances.find(b => b.symbol === tokenSymbol)?.raw ?? 0n

  const stablecoin = getStablecoin(tokenSymbol)
  const amountOk   = /^\d+(\.\d{1,6})?$/.test(amount) && Number(amount) > 0
  const amountBig  = amountOk ? parseUnits(amount, 6) : 0n

  const { data: allowance } = useReadContract({
    address: stablecoin.address, abi: ERC20_APPROVE_ABI, functionName: 'allowance',
    args: address ? [address, QPAY_ESCROW_ADDRESS] : undefined, chainId: QMS_CHAIN_ID,
    query: { enabled: !!address },
  })
  const needsApproval = amountOk && allowance !== undefined && allowance < amountBig

  const { isLoading: approving, isSuccess: approved, isError: approveFailed } =
    useWaitForTransactionReceipt({ hash: approveHash })
  const { isLoading: creating, isSuccess: created, isError: createFailed, data: createReceipt } =
    useWaitForTransactionReceipt({ hash: createHash })
  const { isLoading: recording, isSuccess: recorded, isError: recordFailed } =
    useWaitForTransactionReceipt({ hash: recordHash })

  // New escrow id, taken from the confirmed transaction's own EscrowCreated event
  const createdId = useMemo(() => {
    if (!createReceipt) return undefined
    const logs = parseEventLogs({ abi: QPAY_ESCROW_ABI, logs: createReceipt.logs, eventName: 'EscrowCreated' })
    return logs[0]?.args.id
  }, [createReceipt])

  const receiptPhase  = created && !recorded
  const receiptFailed = receiptRejected || recordFailed
  const busy = isPending || approving || creating || recording || receiptPhase

  async function saveReceipt() {
    if (createdId === undefined || !createHash) return
    setReceiptRejected(false)
    setRecordHash(undefined)
    toast.loading('Escrow created. Confirm the 2nd transaction to save the receipt on-chain…', { id: 'escrow-create' })
    try {
      const h = await recordTxRef(createdId, false, createHash)
      setRecordHash(h)
      toast.loading('Saving receipt to the blockchain…', { id: 'escrow-create' })
    } catch {
      setReceiptRejected(true)
      toast.error('Receipt not saved yet. Use "Save receipt" to retry, or skip it.', { id: 'escrow-create' })
    }
  }

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => { if (approved) { void refreshOnchain(); toast.success('Approved! Now create the escrow.', { id: 'escrow-approve' }) } }, [approved])
  useEffect(() => { if (approveFailed) toast.error('Approval failed', { id: 'escrow-approve' }) }, [approveFailed])
  useEffect(() => { if (createFailed) toast.error('Escrow creation failed', { id: 'escrow-create' }) }, [createFailed])
  // Created -> immediately ask for the 2nd tx that stores the receipt in the contract
  useEffect(() => { if (created && createdId !== undefined) { void refreshOnchain(); void saveReceipt() } }, [created, createdId])
  useEffect(() => {
    if (recorded) {
      void refreshOnchain()
      toast.success('Escrow created and funded!', { id: 'escrow-create', duration: 6000 })
      onNavigate('escrow')
    }
  }, [recorded])
  useEffect(() => { if (recordFailed) toast.error('Receipt not saved yet. Use "Save receipt" to retry, or skip it.', { id: 'escrow-create' }) }, [recordFailed])
  /* eslint-enable react-hooks/exhaustive-deps */

  // ── Validation ─────────────────────────────────────────────────────────────
  const titleBytes = new TextEncoder().encode(title.trim()).length
  const deadlineDate = deadline ? endOfDay(deadline) : null
  const maxDeadline = toDateInput(new Date(Date.now() + MAX_DEADLINE_DAYS * DAY_MS))
  const sellerOk = isAddress(seller) && seller.toLowerCase() !== address?.toLowerCase()
  const deadlineOk = !!deadlineDate && deadlineDate.getTime() > Date.now() && deadline <= maxDeadline
  const titleOk = titleBytes >= 1 && titleBytes <= 64
  const enough = amountBig <= balance
  const formOk = sellerOk && amountOk && deadlineOk && titleOk && enough

  const problem =
    seller && !isAddress(seller) ? 'The seller wallet address is not valid.' :
    seller && isAddress(seller) && seller.toLowerCase() === address?.toLowerCase() ? 'The seller cannot be your own wallet.' :
    amount && !amountOk ? 'Enter an amount greater than 0 with at most 6 decimals.' :
    amountOk && !enough ? `Not enough ${tokenSymbol}. You have ${parseFloat(formatUnits(balance, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 })}.` :
    deadline && !deadlineOk ? `Pick a deadline from tomorrow up to ${MAX_DEADLINE_DAYS} days ahead.` :
    title && !titleOk ? 'The title must be 1 to 64 bytes (shorter if it has special characters).' :
    null

  async function handleSubmit() {
    if (!formOk || !deadlineDate) return
    try {
      if (needsApproval) {
        toast.loading('Sending approval…', { id: 'escrow-approve' })
        setApproveHash(await approveToken(tokenSymbol, amountBig))
        toast.loading('Waiting for approval confirmation…', { id: 'escrow-approve' })
        return
      }
      toast.loading('Creating escrow…', { id: 'escrow-create' })
      setCreateHash(await createEscrow({
        seller: seller, tokenSymbol, amountHuman: amount, deadline: deadlineDate, title: title.trim(),
      }))
      toast.loading('Waiting for confirmation…', { id: 'escrow-create' })
    } catch (e) {
      toast.dismiss('escrow-approve'); toast.dismiss('escrow-create')
      toast.error(escrowErrorMessage(e))
    }
  }

  if (!isConnected) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...glassStyle, borderRadius: 20, padding: 40, textAlign: 'center', maxWidth: 380 }}>
          <Wallet size={44} color={Q.acc} style={{ margin: '0 auto 14px' }} />
          <h2 style={{ color: Q.ink, fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>Connect Your Wallet</h2>
          <p style={{ color: Q.muted, fontSize: 14, margin: 0 }}>Connect your wallet to create an escrow.</p>
        </div>
      </div>
    )
  }

  const buttonLabel = approving ? 'Approving…' : creating ? 'Creating escrow…' : isPending ? 'Confirm in wallet…'
    : needsApproval ? `Approve ${tokenSymbol}` : 'Create & fund escrow'

  return (
    <div style={{ minHeight: '100vh', background: Q.bg, paddingBottom: 100 }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 16px' }}>
        <button onClick={() => onNavigate('escrow')} disabled={busy}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: Q.muted,
            cursor: busy ? 'not-allowed' : 'pointer', fontSize: 13, padding: '14px 0 10px' }}>
          <ArrowLeft size={15} /> Back to Escrow
        </button>

        <div style={{ ...glassStyle, borderRadius: 20, padding: 24, border: `1px solid ${Q.border2}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <div style={{ background: Q.acc + '22', borderRadius: 10, padding: 8 }}><ShieldCheck size={20} color={Q.acc} /></div>
            <h1 style={{ color: Q.ink, fontSize: 20, fontWeight: 800, margin: 0 }}>New escrow</h1>
          </div>
          <p style={{ color: Q.ink2, fontSize: 13, lineHeight: 1.6, margin: '0 0 18px' }}>
            Your payment is held by the contract until you release it. If the seller does not deliver by the
            deadline, you can take it back.
          </p>

          <LowGasNotice />

          <div style={{ marginBottom: 14 }}>
            <label style={label}>Seller wallet</label>
            <input style={input} placeholder="0x…" value={seller} disabled={busy}
              onChange={e => setSeller(e.target.value.trim())} />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={label}>Pay with</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['USDT', 'USDC'] as const).map(sym => (
                <button key={sym} onClick={() => setTokenSymbol(sym)} disabled={busy}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '10px 12px', borderRadius: 10, cursor: busy ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: 14,
                    background: tokenSymbol === sym ? Q.acc + '22' : Q.surf,
                    border: `1px solid ${tokenSymbol === sym ? Q.acc : Q.border}`,
                    color: tokenSymbol === sym ? Q.ink : Q.muted }}>
                  <TokenIcon symbol={sym} size={20} /> {sym}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={label}>Amount ({tokenSymbol}) — balance {parseFloat(formatUnits(balance, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 })}</label>
            <input style={input} inputMode="decimal" placeholder="0.00" value={amount} disabled={busy}
              onChange={e => setAmount(e.target.value.trim())} />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={label}>Delivery deadline</label>
            <input type="date" style={input} value={deadline} disabled={busy}
              min={toDateInput(new Date(Date.now() + DAY_MS))} max={maxDeadline}
              onChange={e => setDeadline(e.target.value)} />
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              {[7, 14, 30].map(d => (
                <button key={d} onClick={() => setDeadline(toDateInput(new Date(Date.now() + d * DAY_MS)))} disabled={busy}
                  style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${Q.border}`, background: 'transparent',
                    color: Q.muted, fontSize: 12, cursor: 'pointer' }}>+{d} days</button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={label}>What is this for? ({titleBytes}/64)</label>
            <input style={input} placeholder="e.g. Logo design, round 1" value={title} disabled={busy}
              onChange={e => setTitle(e.target.value)} />
          </div>

          <div style={{ ...glass2Style, borderRadius: 12, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 10 }}>
            <AlertCircle size={16} color={Q.acc} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ color: Q.ink2, fontSize: 12.5, lineHeight: 1.6 }}>
              The seller marks the work delivered before the deadline. You can release the payment at any time. If you
              stay silent for {formatReview(reviewSeconds)} after delivery, the seller can claim it. There is no
              arbiter and no fee.
            </div>
          </div>

          {problem && <p style={{ color: Q.danger, fontSize: 13, margin: '0 0 12px' }}>{problem}</p>}

          {receiptPhase ? (
            <div style={{ ...glass2Style, borderRadius: 12, padding: '14px 16px' }}>
              {receiptFailed ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ color: Q.warn, fontSize: 13 }}>Escrow created and funded. The receipt is not saved yet.</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => { void saveReceipt() }}
                      style={{ padding: '8px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', background: Q.acc, color: '#fff', fontWeight: 700, fontSize: 13 }}>
                      Save receipt
                    </button>
                    <button onClick={() => onNavigate('escrow')}
                      style={{ padding: '8px 14px', borderRadius: 8, border: `1px solid ${Q.border}`, cursor: 'pointer', background: 'transparent', color: Q.muted, fontSize: 13 }}>
                      Skip
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Loader2 size={16} color={Q.acc} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
                  <span style={{ color: Q.ink2, fontSize: 13 }}>
                    {recordHash ? 'Saving receipt to the blockchain…' : 'Escrow funded. Confirm the 2nd transaction in your wallet to save the receipt…'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <button onClick={() => { void handleSubmit() }} disabled={!formOk || busy}
              style={{ width: '100%', padding: '13px 16px', borderRadius: 12, border: 'none', fontWeight: 700, fontSize: 15,
                cursor: !formOk || busy ? 'not-allowed' : 'pointer',
                background: !formOk || busy ? Q.surf3 : Q.acc, color: !formOk || busy ? Q.muted : '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {busy && <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />}
              {buttonLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
