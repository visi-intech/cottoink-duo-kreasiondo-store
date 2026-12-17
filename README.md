# COTTOINK - STORE
Odoo 17 Custom Addons for PT Cottoink Duo Kreasiondo (Store)

## Workflow for Technical Member
- Default branch: `main`
- Before doing development, checkout from `main`. Use naming branch rule.
- Use pre-commit before commit.
- Create 'Pull Request' from feature branch to `main`.
- Deploy to server via CI/CD (GitHub Actions) after PR merged.

# Naming Branch
Convention for branch naming:
- `feat-nama_feature`: New feature
- `imp-feature_apa`: Improvements
- `fix-feature_apa`: Bug fixes
- `refactor-feature_apa`: Code refactoring

## Repositories & Database
- **Odoo version:** Odoo CE 17.0 (20251020)
- **Store Servers:**
  - **Kokas:** `cdk_kokas_testing`
  - **Bandung:** `cdk_bdg_testing`
- **Modules path:** `custom_addons/`

## Deployment Status (GitHub Actions)
- Deployment triggered on `push` to `main` for changes inside `custom_addons/`.
- CI runs `-u` for: `integrasi_pos,integrasi_pos_loyalty,custom_pos_receipt,custom_receipts_for_pos,pos_receipt_extend,salesperson_pos_order_line,stock_no_negative,vit_ts_transfer,pos_session_sequence,web_responsive`.

## Features Summary (Store)
1. **POS-VIT Integration:** Sync data between Store and Main Center (MC) via Odoo XML-RPC/API. Dijalankan dari menu *Synchronization > Manual Integration* (`manual.sync`); tidak ada `ir.cron` di modul, jadi kalau mau otomatis harus dijadwalkan dari luar Odoo (belum diverifikasi bagaimana di server).
   - Sync Master Data (Customer, Item, Pricelist, Promo).
   - Sync Transactions (POS Order, End of Shift).
   - Manual Integration tool for data reconciliation.
2. **TS Transfer (`vit_ts_transfer`):** TS Out -> TS In antar gudang. Penomoran: TS Out `TSOT/<kode WH asal>/...`, TS In `TSIN/<kode WH tujuan>/...`. Ada scan barcode di TS Out.
3. **Loyalty System:** Point rewards, vouchers, and member history on POS.
   - **Coupon real-time ke MC** (`integrasi_pos_loyalty`): saat kasir scan coupon, coupon diambil/disegarkan dari MC (dicari lewat `code` atau `vit_trxid`); saat validate, poin dicek ulang ke MC; setelah order dibayar, poin coupon di MC ikut dikurangi (hasilnya dicatat di Log Note, tipe `Coupon MC`). Hanya program bertipe `coupons`. Kalau MC tidak bisa dihubungi, coupon ditolak.
   - Koneksi MC tidak diisi di store: MC mengirim record `setting.config` Master Console ke parameter sistem `integrasi_pos.mc_connection` setiap kali sync dari MC berjalan.
4. **POS UI Customization:** 
   - Custom receipts, Card number input, End shift notes.
   - Numpad, focus fields, and barcode scanner overrides.

## Required Environment
- **Python:** 3.12+
- **PostgreSQL:** 15+
- **Packages** (hasil scan `import`; belum ada `requirements.txt`): `requests`, `pytz`, `cryptography`, `python-decouple`

## Folder Structure
- `custom_addons/integrasi_pos`: Core sync engine and POS overrides.
- `custom_addons/integrasi_pos_loyalty`: Loyalty and reward logic.
- `custom_addons/vit_ts_transfer`: TS Out / TS In antar gudang.
- `custom_addons/pos_reload_data`: Menu Reload Data di burger menu POS (belum masuk list `-u` CI).
- `custom_addons/custom_pos_receipt`, `custom_receipts_for_pos`, `pos_receipt_extend`: Custom struk POS.
- `custom_addons/salesperson_pos_order_line`, `pos_session_sequence`, `stock_no_negative`: Modul pendukung POS/stok.
- `custom_addons/web_responsive`: UI brand customization (Blue theme).

## Catatan
- `integrasi_pos/controllers/config.json` **ter-track di git dan berisi password** server MC/Store. Sebaiknya dikeluarkan dari repo (`git rm --cached` + `.gitignore`) dan password diganti.
- Nama DB di atas diambil dari workflow CI dan `config.json`.

---
*Visi Intech*
