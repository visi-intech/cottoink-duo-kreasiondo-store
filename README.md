# COTTOINK - STORE

Odoo 17 custom addons untuk PT Cottoink Duo Kreasiondo (Store).

## Workflow

- Branch `main`, tanpa branch lain dan tanpa PR. Commit langsung ke `main`, `git pull` dulu sebelum `git push`.
- Setiap push ke `main` yang mengubah `custom_addons/**` (atau file workflow) memicu deploy otomatis ke semua server store (lihat bagian Deploy).
- Format commit: `[TAG] modul: subjek singkat`. Tag yang dipakai: `ADD`, `FIX`, `IMP`, `REF`, `REM`, `REV`, `MOV`, `I18N`, `PERF`.
- Sebelum push, jalankan pengecekan di bagian Standar Kode.
- Jangan commit `__pycache__/`, `*.pyc`, dump database, atau file berisi password.

## Environment

- **Odoo:** CE 17.0 (build 20251020), path addons `custom_addons/`.
- **Server dan database** (dari workflow deploy):
  - Kokas (`172.16.186.3`): `cdk_kokas_testing`
  - Bandung (`172.16.186.4`): `cdk_bdg_testing`
  - PIM (`172.16.186.88`): `cdk_pim_testing`
- **Python:** 3.10+ (syntax dicek di 3.10 dan 3.12; versi di server belum diverifikasi).
- **PostgreSQL:** 12+ (syarat Odoo 17; dites di 14).
- **Paket Python** (dari import yang ter-load): `pytz`, `python-dateutil`, `cryptography` (dipakai `controllers/config.py`). Belum ada `requirements.txt`.
  Paket `requests` dan `python-decouple` hanya dipakai file yang tidak ter-load (lihat Catatan).

## Modul

Modul buatan sendiri (ikut standar kode):

| Modul | Fungsi |
|---|---|
| `integrasi_pos` | Inti POS store: override UI POS (struk, numpad, input nomor kartu, notes End Shift, scan barcode, timbangan), End Shift, Inventory Counting, Log Note, master data hasil sync dari MC. |
| `integrasi_pos_loyalty` | Coupon real-time ke MC (lihat di bawah). Bergantung pada `integrasi_pos`. |
| `vit_ts_transfer` | TS Out → TS In antar gudang; TS In dibuat otomatis saat TS Out divalidasi. Penomoran `TSOT/<kode WH asal>/<tahun>/…` dan `TSIN/<kode WH tujuan>/<tahun>/…`. Scan barcode hanya di TS Out. |
| `vit_backdate` | Backdate SO, Delivery, Invoice, dan picking manual mengikuti tanggal dokumen. |
| `vit_pos_shipping_label` | Label pengiriman (PDF A6) untuk PoS Order. |

Modul pihak ketiga (jangan diformat ulang, supaya diff dengan upstream tetap bersih):
`web_responsive`, `stock_no_negative`, `pos_session_sequence` (OCA), `query_deluxe` (Yvan Dotet),
`custom_receipts_for_pos`, `salesperson_pos_order_line` (Cybrosys).
Warna brand `web_responsive` diatur di `web_responsive/static/src/scss/brand_variables.scss`.

## Sync dengan Master Console (MC)

- **Arah sync:** MC yang menjalankan sync dan memanggil store lewat JSON-RPC (`/jsonrpc`), bukan sebaliknya.
  Menu dan logic-nya ada di repo MC (**Master Configurasi > Master Console-Store** dan **Store-Master Console**).
- Model `manual.sync` di store (menu **Synchronization > Manual Integration**) hanya kerangka: tombol Search/Sync belum terhubung ke logic apa pun.
- Tidak ada `ir.cron` di modul mana pun di repo ini. Kalau mau otomatis, harus dijadwalkan dari luar Odoo (belum diverifikasi bagaimana di server).
- Error dan status sync dicatat di model `log.note`.

### Coupon real-time ke MC (`integrasi_pos_loyalty`)

- Saat kasir scan coupon, coupon diambil/disegarkan dari MC (dicari lewat `code` atau `vit_trxid`).
- Saat validate order, poin dicek ulang ke MC. Setelah order dibayar, poin coupon di MC ikut dikurangi; hasilnya dicatat di Log Note dengan tipe `Coupon MC`.
- Hanya program bertipe `coupons`. Kalau MC tidak bisa dihubungi, atau program coupon belum ada di store, coupon ditolak.
- Koneksi MC tidak diisi di store: MC mengirim kredensial `setting.config` tipe Master Console ke parameter sistem `integrasi_pos.mc_connection` setiap kali sync dari MC berjalan.

## Deploy (GitHub Actions)

- Workflow: `.github/workflows/deploy-store.yml`, runner self-hosted Windows, satu runner per server (label `store-186-3`, `store-186-4`, `store-186-88`). Server dideploy paralel dan satu gagal tidak menghentikan yang lain.
- Trigger: push ke `main` yang mengubah `custom_addons/**` atau workflow itu sendiri, atau manual lewat `workflow_dispatch`.
- Urutan per server: validasi konfigurasi → copy `custom_addons/` → stop service Odoo → `odoo-bin -u <MODULES> --stop-after-init` → start service → health check `/web/login`.
- Daftar modul yang di-upgrade ada di `env` workflow (`MODULES`). Itu satu-satunya sumber yang benar, jangan disalin ke README.
- Cara pasang runner: `docs/tutorial_self_hosted_runner.txt` (contohnya untuk repo MC; sesuaikan label dan folder).

## Standar Kode

Acuan: standar Odoo 17 (`ruff.toml` di `odoo/odoo` branch `17.0` dan Odoo Coding Guidelines).
Yang diwajibkan sekarang adalah subset aturan yang sifatnya format, bukan logika. Seluruh modul buatan sendiri sudah bersih dari aturan ini.

**Python**

- Indentasi 4 spasi, tanpa trailing whitespace (`W291`, `W293`), file diakhiri satu newline (`W292`, `W391`).
- 2 baris kosong sebelum `class`/`def` top-level, 1 baris kosong antar method (`E301`–`E306`).
- Spasi sekitar operator, koma, dan komentar inline (`E2xx`). Komentar inline diawali 2 spasi lalu `# `.
- Import diurutkan (`I001`): stdlib → third-party → `odoo` → `odoo.addons` → relatif. Tanpa import yang tidak dipakai (`F401`).
- Trailing comma di literal/argumen multi-baris (`COM812`). Tanpa f-string tanpa placeholder (`F541`). Tanpa `# -*- coding: utf-8 -*-` (`UP009`).

**Konvensi Odoo (untuk kode baru; tidak dicek otomatis)**

- Model baru wajib punya `_description`. Yang belum punya: `master.warehouse` dan `customer.group`.
- Nama method: `_compute_<field>`, `_onchange_<field>`, `_check_<nama>` (constraint), `action_<nama>` (tombol).
- Field relasi diakhiri `_id` / `_ids`.
- View list memakai `<tree>` (Odoo 17). Kondisi tampilan memakai `invisible="..."`/`readonly="..."`, bukan `attrs=`.
- Tanpa trailing whitespace di XML dan newline di akhir file (dicek oleh perintah `git grep` di bawah).

**Cek sebelum push** (ruff 0.17.8; `pip install ruff`), jalankan dari root repo:

```bash
RULES=W291,W293,W292,W391,E301,E302,E303,E304,E305,E306,E201,E202,E203,E211,E221,E222,E225,E226,E227,E228,E231,E241,E261,E262,E271,E272,E275,I001,F401,F541,UP009,COM812

ruff check --isolated --preview --select "$RULES" \
  --config 'lint.isort.known-first-party=["odoo"]' \
  --config 'lint.isort.known-local-folder=["odoo.addons"]' \
  --config 'lint.per-file-ignores={"**/__init__.py"=["I001","F401"]}' \
  --extend-exclude web_responsive --extend-exclude stock_no_negative \
  --extend-exclude pos_session_sequence --extend-exclude query_deluxe \
  --extend-exclude custom_receipts_for_pos --extend-exclude salesperson_pos_order_line \
  custom_addons

git grep -nIE '[[:space:]]+$' -- 'custom_addons/*.xml' \
  ':!*/static/*' ':!custom_addons/web_responsive' ':!custom_addons/stock_no_negative' \
  ':!custom_addons/pos_session_sequence' ':!custom_addons/query_deluxe' \
  ':!custom_addons/custom_receipts_for_pos' ':!custom_addons/salesperson_pos_order_line'
```

Perintah pertama harus menampilkan `All checks passed!`, perintah kedua tidak boleh menampilkan apa pun.
Untuk merapikan otomatis, tambahkan `--fix` pada perintah ruff. Setelah itu cek ulang `git diff`, karena `--fix` juga menghapus import yang tidak dipakai.

**Belum dipenuhi (butuh ubah logika, dikerjakan terpisah per modul):** `print()` dan `logging` dengan f-string,
`except Exception` / bare `except`, variabel tidak terpakai (`F841`), dan nama tidak terdefinisi (`F821`) di
`controllers/data_transaksi.py`, `controllers/data_transaksiMCtoSS.py`, `controllers/testing.py`, dan `models/stock_move.py`
(memakai `_()` tanpa import, jadi `UserError` di sana akan gagal dengan `NameError`).
Cek lengkap: jalankan ruff dengan `--config ruff.toml` dari `odoo/odoo` branch `17.0`.

## Catatan

- **Password ter-track di git:** `custom_addons/integrasi_pos/controllers/config.json` berisi password server MC/Store, dan `custom_addons/integrasi_pos/static/src/config/config.json` berisi token `authorization`. File kedua dimuat di POS lewat `static` (dipakai `open_cash_drawer.js`) sehingga terbaca browser. Sebaiknya password dan token diganti, dan file pertama dikeluarkan dari repo (`git rm --cached` + `.gitignore`).
- **File yang tidak ter-load** (tidak diimport dari `__init__.py`, kandidat dihapus): `controllers/create_posorder.py`, `dashboard.py`, `manual_sync_main.py`, `master_main.py`, `transaksi_main.py`, `ss_invoice.py`, `set_logging.py`, `test.py`, `testing.py`, dan `models/log_code_runtime.py`, `print_barcode.py`.
  Termasuk di dalamnya semua pemakai `python-decouple`, dan `manual_sync_main.py` yang mengarah ke path lokal Windows.
- `models/tes_maxworkers.py` ter-load dari `models/__init__.py` dan menjalankan `ThreadPoolExecutor` serta `print()` saat modul di-import. Kelihatannya sisa percobaan.

---
*Visi Intech*
