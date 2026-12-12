## Implementation Plan: Qpay Escrow (menu ke-6)

### Summary
Menu Escrow untuk menahan pembayaran USDT atau USDC di smart contract sampai pekerjaan selesai, untuk dua pihak yang belum saling percaya (buyer dan seller). Model sederhana: aturan waktu sebagai pengganti penengah. Pilihan user: tanpa penengah, tab baru di bottom nav (jadi 6 menu), tanpa biaya.

### Architecture
- Blockchain: QMS Testnet 2 (Chain ID 19480). Alamat USDT dan USDC sama dengan yang dipakai Qpay sekarang.
- Contract: `QpayEscrow` baru. Data escrow disimpan di storage contract dan dibaca per halaman (tanpa scan log, tanpa localStorage). Tanpa owner, tanpa kunci admin, tanpa biaya, tidak bisa di-upgrade.
- Frontend: halaman `Escrow` dan form `CreateEscrow` dengan pola Payroll (approve, create, indikator proses, refresh otomatis). Tab ke-3 di History, kartu ringkasan di Home.
- Wallet: ConnectKit, tidak berubah.

Alur dan aturan contract (asumsi, bisa diubah sebelum deploy):
- Create: buyer membuat escrow dan langsung mendanainya (USDT atau USDC) dengan seller, nominal, deadline pengiriman, dan judul (maks 64 karakter). Seller tidak boleh sama dengan buyer atau alamat contract.
- Status: Funded -> Delivered (seller menandai selesai) -> Released (dana ke seller) atau Refunded (dana kembali ke buyer).
- Seller: markDelivered, refund sukarela kapan saja, klaim dana setelah masa review kalau buyer diam.
- Buyer: release kapan saja, refund sendiri hanya kalau deadline lewat dan seller belum menandai Delivered.
- Masa review: parameter constructor immutable (batas 1 jam sampai 30 hari), deploy dengan 1 hari.
- Receipt tx hash disimpan di contract untuk pembuatan dan penyelesaian, tulis-sekali, mengikuti pola Payroll dan Swap (satu transaksi tambahan setelah create dan setelah settle).
- Keamanan: ReentrancyGuard, SafeERC20, hanya USDT dan USDC (dicek berupa contract di constructor), nominal > 0, urutan cek-efek-interaksi. Risiko token blacklist dicatat di docs.

### Files to Create/Modify
1. `contracts/QpayEscrow.sol`: contract escrow (baru).
2. `contracts/script/DeployQpayEscrow.s.sol`: skrip deploy (USDT, USDC, masa review).
3. `contracts/test/QpayEscrow.*.t.sol`: unit test Foundry (warp waktu untuk deadline dan masa review, fuzz, invariant saldo contract = jumlah escrow aktif).
4. `src/config.ts`: alamat dan ABI escrow, enum status.
5. `src/hooks/useEscrowContract.ts`: baca daftar (buyer dan seller), create, markDelivered, release, refund, claim, catat receipt.
6. `src/pages/Escrow.tsx`: tab As buyer / As seller, kartu dengan status, hitung mundur, tombol sesuai peran dan kondisi.
7. `src/pages/CreateEscrow.tsx`: form (seller, token, nominal, deadline, judul), alur approve -> create -> simpan receipt.
8. `src/App.tsx`: halaman `escrow` dan `escrow/create`.
9. `src/components/BottomNav.tsx`: tab ke-6 "Escrow" (padding dirapatkan agar muat di layar kecil).
10. `src/pages/History.tsx`: tab Escrow (Export CSV, badge finality, link tx hash).
11. `src/pages/Dashboard.tsx`: kartu "Dana di escrow" dan "Akan diterima".
12. `src/pages/Overview.tsx`, `public/docs.html`, `public/terms.html`, `public/privacy.html`, `AGENTS.md`: fitur baru, alamat contract, versi v1.7, catatan bahwa escrow ini otomatisasi on-chain di testnet, bukan layanan hukum atau arbitrase.

### Build Sequence
1. Tulis `QpayEscrow.sol`.
2. Review keamanan tingkat penuh (dua pemeriksa), analisis statis, dan unit test. Perbaiki temuan, ulangi sampai bersih.
3. Build dan deploy ke QMS Testnet 2 (user menambahkan PRIVATE_KEY sementara ke `.env` dan wallet deployer punya QMS dari faucet; key dihapus setelah deploy). Verifikasi token dan masa review di chain.
4. Tambah config, ABI, dan hook escrow.
5. Buat halaman Escrow dan CreateEscrow, sambungkan routing dan tab ke-6 di bottom nav.
6. Integrasi History dan Dashboard.
7. Perbarui Overview, docs, Terms, Privacy, AGENTS.md.
8. Lint, typecheck, build produksi, cek regresi (Payroll, Swap, History lama, alur Overview -> Splash -> Home).
9. Tawarkan uji integrasi terhadap contract yang sudah live.

### Done When
- [ ] `QpayEscrow` ter-deploy di Testnet 2, lolos review keamanan tingkat penuh dan semua unit test, token dan masa review terverifikasi on-chain.
- [ ] Buyer bisa create (dengan approve), release, dan refund setelah deadline. Seller bisa mark delivered, refund sukarela, dan klaim setelah masa review.
- [ ] Aksi yang tidak diizinkan (peran salah, status salah, waktu belum tiba) ditolak dengan pesan jelas.
- [ ] Daftar escrow dan receipt tx hash terbaca dari device atau browser mana pun, tanpa localStorage dan tanpa scan log.
- [ ] Bottom nav punya 6 tab dan muat di layar kecil; alur lama (Payroll, Swap, History, masuk dari Overview) tidak berubah.
- [ ] History punya tab Escrow dengan Export CSV dan badge finality; Home menampilkan dana yang tertahan.
- [ ] Overview, docs, Terms, Privacy menampilkan escrow dan v1.7; lint, typecheck, dan build bersih.
