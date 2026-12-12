/**
 * useFinality — reads the chain's `finalized` block (QMS Testnet 2 supports it)
 * and tells whether a given block / timestamp is already final.
 * If the RPC does not support the tag (or it still points at genesis), `supported`
 * is false and callers hide the badge instead of showing a wrong status.
 */
import { useBlock } from 'wagmi'
import { QMS_CHAIN_ID } from '../config'

export function useFinality() {
  const { data, isError } = useBlock({
    blockTag: 'finalized',
    chainId:  QMS_CHAIN_ID,
    query:    { refetchInterval: 10_000, retry: false },
  })

  const supported = !!data && !isError && data.number > 0n
  const finalizedNumber    = supported ? data.number : null
  const finalizedTimestamp = supported ? data.timestamp : null

  /** Payroll: paidAt equals the timestamp of the block that included the payment. */
  function isFinalizedAtTime(timestamp: bigint | number): boolean {
    return finalizedTimestamp !== null && BigInt(timestamp) <= finalizedTimestamp
  }

  /** Swap history: compare the block number of the saved record. */
  function isFinalizedAtBlock(blockNumber: bigint): boolean {
    return finalizedNumber !== null && blockNumber <= finalizedNumber
  }

  return { supported, finalizedNumber, isFinalizedAtTime, isFinalizedAtBlock }
}
