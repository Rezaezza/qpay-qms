import { useAccount, useBalance } from 'wagmi'
import { formatEther } from 'viem'
import { Fuel, ExternalLink } from 'lucide-react'
import { FAUCET_URL, LOW_GAS_THRESHOLD, QMS_CHAIN_ID } from '../config'
import { Q } from '../theme'

/** Small warning chip shown only when the connected wallet is low on native QMS (gas). */
export function LowGasNotice() {
  const { address, isConnected } = useAccount()
  const { data: bal } = useBalance({ address, chainId: QMS_CHAIN_ID, query: { enabled: !!address } })

  if (!isConnected || !bal) return null
  const qms = Number(formatEther(bal.value))
  if (qms >= LOW_GAS_THRESHOLD) return null

  return (
    <a
      href={FAUCET_URL}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        padding: '10px 14px', marginBottom: 14, borderRadius: 12, textDecoration: 'none',
        background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: Q.warn, fontSize: 13 }}>
        <Fuel size={15} />
        Low QMS for gas ({qms.toLocaleString('en-US', { maximumFractionDigits: 3 })} QMS left)
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: Q.acc, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
        Get test QMS <ExternalLink size={11} />
      </span>
    </a>
  )
}
