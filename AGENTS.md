# Qpay — Payroll & Swap dApp

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app.

---

## What This App Does

Qpay is a dApp on QMS Testnet for employee payroll (USDT/USDC) and token swaps via the QWAP DEX router.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/script/`.
- Wallet: injected (MetaMask, etc.)
- Chain: QMS Testnet (Chain ID: 19480, RPC: https://rpc.testnet.qms.finance)
- Stablecoins: USDT `0x5D1386fC130143F92511bC2D18124D3E414ed429` (6 dec), USDC `0xDd4D61DF875cc613E1372c78827a5F4C2741bf11` (6 dec)
- DEX: QWAP Router `0x93AFF45f28e5DF1b55f5AEFEfB807De843b12619` (Uniswap V2-compatible)
- Toasts: Sonner

## Deployed Contracts (QMS Testnet 2, redeployed 2026-12-06)

QMS Testnet 2 started from a fresh chain state on 2026-12-02. Chain ID (19480), RPC and explorer are unchanged, but every contract deployed on Testnet 1 is gone. USDC, USDT and WQMS keep their old addresses.

| Contract | Address | Explorer |
|---|---|---|
| QpayPayroll (v5 code) | `0x01cAD94700A4f23Af0F37322D7a85f4044E2b218` | [View](https://testnet.qmsscan.io/address/0x01cAD94700A4f23Af0F37322D7a85f4044E2b218) |
| QpaySwap | `0x02151B7125D3251e095878cC02dfb4AafEe07F73` | [View](https://testnet.qmsscan.io/address/0x02151B7125D3251e095878cC02dfb4AafEe07F73) |

- Deployer: `0x4389006Dd061d13129a894b9E03a04EaE9B377b9` (QpayPayroll nonce 0, QpaySwap nonce 1)
- QpayPayroll constructor args: USDT=`0x5D1386fC130143F92511bC2D18124D3E414ed429`, USDC=`0xDd4D61DF875cc613E1372c78827a5F4C2741bf11` (both 6 dec, official QWAP tokens)
- QWAP (Testnet 2): Router `0x59Ca63b6C1e0B42377edB27d93AA9c1a211f1cb1`, Factory `0x2654735749D263ae355565a448d75c7D4184646b`, WQMS `0x9AA510295aC664A3d5A3182a3eFe959DE2B12c34` (router exposes `WQMS()` instead of `WETH()`; swap functions use the Uniswap V2 names)
- Network: finality about 20s, target block time 10s. Faucet: https://faucet.testnet.qms.finance. Status: https://status.testnet.qms.finance
- Obsolete (Testnet 1, no longer on chain): QpayPayroll v1-v5 at `0x257F…`, `0xDda3…`, `0xFCB2…`, `0xcCF4…`, `0x20aD…`; QpaySwap `0xeDDf…cf43`; Create2Factory `0x1767…4e51`; QWAP router `0x93AF…2619`.
- QpayPayroll v5 code: reviewed at full depth, Slither clean of High/Medium, 75 forge tests passing.

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## To Run

```bash
bun install
bun run dev
```
