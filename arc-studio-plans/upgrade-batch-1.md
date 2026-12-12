## Implementation Plan: Qpay Upgrade Batch 1 (Features 1 to 6)

### Summary
Six frontend improvements for Qpay: CSV import in Create Payroll, a balance check before Pay All, CSV export of history, finality badges in History, a Repeat button for paid payrolls, and Swap page improvements (price impact, real route, faucet button when QMS balance is low). All without changing or deploying any contract, so existing payroll and swap flows are untouched.

### Architecture
- Blockchain: QMS Testnet 2 (Chain ID 19480). Active contracts unchanged: QpayPayroll `0x01cAD94700A4f23Af0F37322D7a85f4044E2b218`, QpaySwap `0x02151B7125D3251e095878cC02dfb4AafEe07F73`, QWAP router `0x59Ca63b6C1e0B42377edB27d93AA9c1a211f1cb1`.
- Contract: no changes, no redeploy, no PRIVATE_KEY needed.
- Frontend: every change is additive. New logic lives in small new files (csv, finality, prefill, LowGasNotice) wired into pages with minimal edits.
- Wallet: ConnectKit, unchanged.
- No new dependencies. CSV parser and writer are hand-written (small, testable).
- No localStorage. Repeat data moves between pages through an in-memory module (cleared on refresh by design).

Design decisions per feature:
1. CSV import. Columns: `name,wallet,amount,token,startDate` (date `YYYY-MM-DD`, token `USDT` or `USDC`). Header optional. "Download template" button. Imported rows are appended to the form (the initial empty row is replaced), use the same validation as manual input, and the 20-employee batch cap stays. Invalid rows are flagged, never silently dropped.
2. Pay All balance check. Totals of due USDT and USDC payrolls are compared with wallet balances. If short, a red warning names the token and shortfall, and Pay All is disabled with label "Insufficient USDT/USDC". The existing Pay All flow is not changed.
3. CSV export. Buttons on the Swap History and Payroll History tabs. Cells starting with `=`, `+`, `-`, or `@` are prefixed with `'` so hostile employee names cannot become spreadsheet formulas.
4. Finality. A hook reads the `finalized` block from the RPC (supported on Testnet 2) and refreshes every 10s. Payroll is final if `paidAt` <= finalized block timestamp. Swap is final if the record block number <= finalized block number. Shows a "Finalized" (green) or "Unfinalized" (amber) badge on History rows. If the RPC does not support the tag, the badge is hidden rather than wrong.
5. Repeat. "Repeat" button per Paid payroll row and "Repeat all" on the Payroll History tab. "Repeat all" takes the latest entry per wallet+token pair, max 20. New start date = original date + 1 month, or today if that is already past. It opens Create Payroll prefilled and editable; no transaction is sent automatically.
6. Swap.
   - Price impact: one extra quote with a small reference amount (0.01 unit of the input token) as the spot price; impact = 1 - (execution price / spot price). Under 1% neutral, 1 to 5% amber, above 5% red with a warning banner. The warning does not block swapping.
   - Route: the "Route" row shows the real path, e.g. QMS to WQMS to USDC.
   - Faucet: if the QMS balance is below 0.5 (assumed gas threshold), show a "Low QMS for gas" chip linking to `faucet.testnet.qms.finance`. The same chip is added to Payroll.

One small fix included: `CreatePayroll.tsx` currently calls the toast and navigation directly in the render body after a confirmed transaction. That pattern previously caused a blank screen. It moves into a `useEffect` (same behavior, safer).

### Files to Create/Modify
1. `src/lib/csv.ts` (new): `parseCsv`, `toCsv` with formula protection, `downloadCsv`.
2. `src/lib/payrollPrefill.ts` (new): in-memory handoff of Repeat entries to Create Payroll.
3. `src/hooks/useFinality.ts` (new): reads the `finalized` block and computes finality status.
4. `src/components/LowGasNotice.tsx` (new): low QMS balance chip with faucet link.
5. `src/config.ts`: `FAUCET_URL` and `LOW_GAS_THRESHOLD` constants.
6. `src/pages/CreatePayroll.tsx`: Import CSV and Download template buttons, read Repeat data, render-effect fix.
7. `src/pages/Payroll.tsx`: Pay All balance check and `LowGasNotice`.
8. `src/pages/History.tsx`: Export CSV, finality badges, Repeat and Repeat all buttons.
9. `src/pages/Swap.tsx`: price impact, real route, `LowGasNotice`.
10. `src/pages/Overview.tsx`, `public/docs.html`, `AGENTS.md`: v1.6 version, new feature sections, changelog.

### Build Sequence
1. Create the support files (`csv.ts`, `payrollPrefill.ts`, `useFinality.ts`, `LowGasNotice.tsx`) and the `config.ts` constants. Test the CSV parser with a throwaway bun script in the sandbox (not committed). Cases: quotes, commas inside names, blank lines, header present or absent, cells starting with `=`. Run lint and typecheck.
2. Feature 2 (Pay All balance check) in `Payroll.tsx`. Lint and typecheck.
3. Feature 1 (CSV import) plus the render-effect fix in `CreatePayroll.tsx`. Lint and typecheck.
4. Features 3, 4 and 5 in `History.tsx` (export, finality, Repeat), then wire Repeat to Create Payroll. Lint and typecheck.
5. Feature 6 in `Swap.tsx`. Verify price impact figures against live router quotes (`cast call`) with small and large amounts.
6. Update Overview, docs and `AGENTS.md`, then run lint, typecheck and a production build (`vite build`) as the final gate.
7. Regression check against the flows that already work (list below).

### Done When
- [ ] CSV import fills the form correctly, flags bad rows, keeps the 20-row cap, and the create-payroll transaction behaves exactly as before.
- [ ] Pay All shows a warning and disables the button when balance is short, and still works normally when balance is enough.
- [ ] Swap and payroll CSV exports download with correct columns and dangerous cells neutralized.
- [ ] Finalized/Unfinalized badges appear in History and hide safely if the RPC lacks support.
- [ ] Repeat and Repeat all open a prefilled Create Payroll without sending any transaction.
- [ ] Price impact, real route and the faucet chip show in Swap, and the existing swap flow (approve, swap, record history) behaves unchanged.
- [ ] Regression: Create Payroll, Pay, Pay All, Cancel, payroll and swap history, and auto-refresh after transactions still work as before.
- [ ] No new dependencies, no localStorage, no contract changes.
- [ ] Lint, typecheck and `vite build` are clean.
- [ ] Overview and docs show v1.6 with the new features.
