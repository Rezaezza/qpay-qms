/**
 * useEscrowContract — reads and writes for the QpayEscrow contract.
 * All escrow data lives in the contract (no log scanning, no localStorage), so it
 * is readable from any device or browser with the same wallet.
 */
import { useReadContract, useWriteContract, useAccount } from 'wagmi'
import { BaseError, ContractFunctionRevertedError, formatUnits, parseUnits } from 'viem'
import {
  QMS_CHAIN_ID,
  QPAY_ESCROW_ADDRESS,
  QPAY_ESCROW_ABI,
  ESCROW_STATUS,
  ESCROW_REVIEW_PERIOD_FALLBACK,
  ERC20_APPROVE_ABI,
  getStablecoin,
} from '../config'
import { parseOnchainError } from '../lib/utils'

export { ESCROW_STATUS }

const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000'
/** The contract returns at most this many ids per page; the UI shows the newest ones. */
const PAGE_SIZE = 100n

export interface OnChainEscrow {
  id:             bigint
  buyer:          `0x${string}`
  seller:         `0x${string}`
  token:          number                // 0 = USDT, 1 = USDC
  amount:         bigint                // 6-decimal units
  createdAt:      bigint
  deadline:       bigint
  deliveredAt:    bigint
  settledAt:      bigint
  settledBy:      `0x${string}`
  status:         number                // see ESCROW_STATUS
  title:          string
  createTxRef:    `0x${string}`
  settleTxRef:    `0x${string}`
  // Derived helpers
  tokenSymbol:     'USDT' | 'USDC'
  amountFormatted: string
  statusLabel:     'Funded' | 'Delivered' | 'Released' | 'Refunded'
}

const STATUS_LABELS = ['Funded', 'Delivered', 'Released', 'Refunded'] as const

interface RawEscrow {
  id: bigint; buyer: `0x${string}`; seller: `0x${string}`; token: number | bigint
  amount: bigint; createdAt: bigint; deadline: bigint; deliveredAt: bigint
  settledAt: bigint; settledBy: `0x${string}`; status: number | bigint
  title: string; createTxRef: `0x${string}`; settleTxRef: `0x${string}`
}

function enrichEscrow(r: RawEscrow): OnChainEscrow {
  const tokenNum  = Number(r.token)
  const statusNum = Number(r.status)
  return {
    id: r.id, buyer: r.buyer, seller: r.seller, token: tokenNum, amount: r.amount,
    createdAt: r.createdAt, deadline: r.deadline, deliveredAt: r.deliveredAt,
    settledAt: r.settledAt, settledBy: r.settledBy, status: statusNum, title: r.title,
    createTxRef: r.createTxRef, settleTxRef: r.settleTxRef,
    tokenSymbol:     tokenNum === 0 ? 'USDT' : 'USDC',
    amountFormatted: formatUnits(r.amount, 6),
    statusLabel:     STATUS_LABELS[statusNum] ?? 'Funded',
  }
}

export function hasHash(h: `0x${string}` | undefined): h is `0x${string}` {
  return !!h && h !== ZERO_HASH
}

// ─── Review period (seconds) read from the contract ──────────────────────────
export function useEscrowReviewPeriod(): number {
  const { data } = useReadContract({
    address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: 'reviewPeriod',
    chainId: QMS_CHAIN_ID,
  })
  return data !== undefined ? Number(data) : ESCROW_REVIEW_PERIOD_FALLBACK
}

// ─── Hook: the connected wallet's escrows (newest first) ─────────────────────
function useRoleEscrows(role: 'buyer' | 'seller') {
  const { address } = useAccount()
  const countFn = role === 'buyer' ? 'getBuyerEscrowCount' : 'getSellerEscrowCount'
  const pageFn  = role === 'buyer' ? 'getBuyerEscrowIdsPage' : 'getSellerEscrowIdsPage'

  const { data: count, isLoading: loadingCount } = useReadContract({
    address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: countFn,
    args: address ? [address] : undefined, chainId: QMS_CHAIN_ID,
    query: { enabled: !!address },
  })

  const total  = count ?? 0n
  const offset = total > PAGE_SIZE ? total - PAGE_SIZE : 0n   // newest page

  const { data: ids, isLoading: loadingIds } = useReadContract({
    address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: pageFn,
    args: address ? [address, offset, PAGE_SIZE] : undefined, chainId: QMS_CHAIN_ID,
    query: { enabled: !!address && total > 0n },
  })

  const { data: raw, isLoading: loadingBatch } = useReadContract({
    address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: 'getEscrowBatch',
    args: ids && ids.length > 0 ? [ids] : undefined, chainId: QMS_CHAIN_ID,
    query: { enabled: !!ids && ids.length > 0 },
  })

  const items = (raw ?? []).map(e => enrichEscrow(e as unknown as RawEscrow)).reverse()
  return {
    items,
    total: Number(total),
    isLoading: loadingCount || (total > 0n && (loadingIds || loadingBatch)),
  }
}

export function useUserEscrows() {
  const buyer  = useRoleEscrows('buyer')
  const seller = useRoleEscrows('seller')
  return {
    asBuyer:  buyer.items,
    asSeller: seller.items,
    isLoading: buyer.isLoading || seller.isLoading,
  }
}

// ─── Hook: write actions ─────────────────────────────────────────────────────
export function useEscrowActions() {
  const { writeContractAsync, isPending } = useWriteContract()

  async function approveToken(symbol: 'USDT' | 'USDC', amount: bigint) {
    return writeContractAsync({
      address: getStablecoin(symbol).address, abi: ERC20_APPROVE_ABI,
      functionName: 'approve', args: [QPAY_ESCROW_ADDRESS, amount],
    })
  }

  async function createEscrow(p: {
    seller: `0x${string}`; tokenSymbol: 'USDT' | 'USDC'; amountHuman: string; deadline: Date; title: string
  }) {
    return writeContractAsync({
      address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: 'createEscrow',
      args: [
        p.seller, p.tokenSymbol === 'USDT' ? 0 : 1, parseUnits(p.amountHuman, 6),
        BigInt(Math.floor(p.deadline.getTime() / 1000)), p.title,
      ],
    })
  }

  const simple = (fn: 'markDelivered' | 'release' | 'refundBySeller' | 'refundAfterDeadline' | 'claimAfterReview') =>
    (id: bigint) => writeContractAsync({
      address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: fn, args: [id],
    })

  async function recordTxRef(id: bigint, settlement: boolean, txHash: `0x${string}`) {
    return writeContractAsync({
      address: QPAY_ESCROW_ADDRESS, abi: QPAY_ESCROW_ABI, functionName: 'recordTxRef',
      args: [id, settlement, txHash],
    })
  }

  return {
    approveToken, createEscrow, recordTxRef, isPending,
    markDelivered:       simple('markDelivered'),
    release:             simple('release'),
    refundBySeller:      simple('refundBySeller'),
    refundAfterDeadline: simple('refundAfterDeadline'),
    claimAfterReview:    simple('claimAfterReview'),
  }
}

// ─── Plain-language messages for the contract's custom errors ────────────────
const ERROR_TEXT: Record<string, string> = {
  InvalidSeller:            'The seller address is not valid (it cannot be empty, yourself, or the contract).',
  InvalidAmount:            'The amount must be greater than zero.',
  InvalidDeadline:          'The deadline must be in the future and within one year.',
  InvalidTitle:             'The title must be 1 to 64 bytes long.',
  FeeOnTransferNotSupported: 'This token takes a fee on transfer, which escrow does not support.',
  EscrowNotFound:           'That escrow does not exist.',
  NotBuyer:                 'Only the buyer can do this.',
  NotSeller:                'Only the seller can do this.',
  InvalidStatus:            'This escrow is not in a state that allows this action.',
  DeadlineNotPassed:        'The deadline has not passed yet, so a refund is not available.',
  DeliveryDeadlinePassed:   'The delivery deadline has passed, so delivery can no longer be marked.',
  ReviewPeriodNotOver:      'The review period is not over yet.',
  TxRefAlreadyRecorded:     'The receipt for this transaction is already saved.',
  EscrowNotSettled:         'The escrow must be settled before saving the settlement receipt.',
  NotAuthorized:            'Your wallet is not allowed to save this receipt.',
}

export function escrowErrorMessage(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk(e => e instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && ERROR_TEXT[name]) return ERROR_TEXT[name]
    }
  }
  return parseOnchainError(error)
}
