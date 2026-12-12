import { Q } from '../theme'

/** finalized: true/false when the RPC reports finality, null when it is not available (badge hidden). */
export function FinalityBadge({ finalized }: { finalized: boolean | null }) {
  if (finalized === null) return null
  return (
    <span
      title={finalized ? 'This block can no longer be rolled back' : 'Waiting for the finalizers (about 20 seconds)'}
      style={{
        background: finalized ? 'rgba(52,211,153,0.12)' : 'rgba(251,191,36,0.12)',
        color: finalized ? Q.success : Q.warn,
        borderRadius: 6, fontSize: 10, fontWeight: 700, padding: '1px 7px',
      }}
    >
      {finalized ? 'Finalized' : 'Unfinalized'}
    </span>
  )
}
