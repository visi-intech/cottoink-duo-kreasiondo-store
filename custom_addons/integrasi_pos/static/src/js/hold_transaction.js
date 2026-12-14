/** @odoo-module **/

/**
 * Hold / Recall Transaction.
 *
 * Order yang di-hold TETAP menjadi order POS biasa (tersimpan oleh Odoo di
 * localStorage "unpaid_orders"), hanya diberi tanda `vit_is_held`. Karena itu:
 *  - jalan penuh saat offline (tidak ada RPC),
 *  - aman saat reload / browser ditutup (di-restore Odoo saat POS start),
 *  - ikut terbawa ke sesi berikutnya kalau sesi ditutup (order ber-item
 *    dari sesi lain tetap dimuat oleh PosStore.load_orders).
 *
 * Data hold model lama (localStorage "pos_held_orders") dipindahkan otomatis
 * saat POS dibuka.
 */

import { Component } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { ProductScreen } from "@point_of_sale/app/screens/product_screen/product_screen";
import { usePos } from "@point_of_sale/app/store/pos_hook";
import { PosStore } from "@point_of_sale/app/store/pos_store";
import { Order } from "@point_of_sale/app/store/models";
import { ConfirmPopup } from "@point_of_sale/app/utils/confirm_popup/confirm_popup";
import { ClosePosPopup } from "@point_of_sale/app/navbar/closing_popup/closing_popup";
import { HoldNotesPopup, RecallHeldOrdersPopup } from "./recall_input_popup";

const LEGACY_STORAGE_KEY = "pos_held_orders";

// ---------------------------------------------------------------------------
// Order: simpan status hold di JSON order (localStorage) supaya tahan offline
// ---------------------------------------------------------------------------
patch(Order.prototype, {
    init_from_JSON(json) {
        super.init_from_JSON(...arguments);
        this.vit_is_held = Boolean(json.vit_is_held);
        this.vit_hold_note = json.vit_hold_note || "";
        this.vit_hold_time = json.vit_hold_time || false;
        this.vit_hold_cashier = json.vit_hold_cashier || "";
    },
    export_as_JSON() {
        const json = super.export_as_JSON(...arguments);
        json.vit_is_held = Boolean(this.vit_is_held);
        json.vit_hold_note = this.vit_hold_note || "";
        json.vit_hold_time = this.vit_hold_time || false;
        json.vit_hold_cashier = this.vit_hold_cashier || "";
        return json;
    },
    vitHold(note, cashierName) {
        this.vit_is_held = true;
        this.vit_hold_note = note;
        this.vit_hold_time = new Date().toISOString();
        this.vit_hold_cashier = cashierName || "";
        this.vitSaveSafely();
    },
    vitUnhold() {
        this.vit_is_held = false;
        this.vit_hold_note = "";
        this.vit_hold_time = false;
        this.vit_hold_cashier = "";
        this.vitSaveSafely();
    },
    vitSaveSafely() {
        try {
            this.save_to_db();
        } catch (error) {
            console.warn("Hold Transaction: gagal menyimpan order", error);
        }
    },
});

// ---------------------------------------------------------------------------
// PosStore: order yang di-hold tidak boleh terpilih otomatis
// ---------------------------------------------------------------------------
patch(PosStore.prototype, {
    get vitHeldOrders() {
        return this.get_order_list().filter((order) => order.vit_is_held);
    },

    vitCashierName() {
        try {
            return this.get_cashier()?.name || "";
        } catch {
            return "";
        }
    },

    /** Pindah ke order kosong yang tidak di-hold, atau buat order baru. */
    vitSwitchToFreeOrder(exclude) {
        const free = this.get_order_list().find(
            (order) => order !== exclude && !order.vit_is_held && order.is_empty()
        );
        if (free) {
            this.set_order(free);
        } else {
            this.add_new_order();
        }
    },

    async load_orders() {
        await super.load_orders(...arguments);
        await this._vitMigrateLegacyHeldOrders();
    },

    async _vitMigrateLegacyHeldOrders() {
        let legacy;
        try {
            const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
            if (raw === null) {
                return;
            }
            legacy = JSON.parse(raw);
        } catch (error) {
            console.warn("Hold Transaction: data hold lama tidak terbaca", error);
            return;
        }
        if (!Array.isArray(legacy) || !legacy.length) {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
            return;
        }

        const jsons = legacy.map((held) => held && held.data).filter(Boolean);
        try {
            // Butuh server hanya kalau produk/pelanggan belum ada di cache POS.
            await this._loadMissingProducts(jsons);
            await this._loadMissingPartners(jsons);
        } catch (error) {
            console.warn("Hold Transaction: produk/pelanggan hold lama belum bisa dimuat", error);
        }

        const remaining = [];
        for (const held of legacy) {
            const data = held && held.data;
            if (!data || !Array.isArray(data.lines) || !data.lines.length) {
                continue;
            }
            try {
                // Model lama tidak menghapus order aslinya, jadi bisa jadi order
                // yang sama masih terbuka: cukup tandai sebagai hold.
                let order = this.get_order_list().find((o) => o.uid === data.uid);
                if (!order) {
                    order = this.createReactiveOrder(data);
                    this.orders.add(order);
                }
                order.vit_is_held = true;
                order.vit_hold_note = held.notes || _t("Hold lama");
                order.vit_hold_time = held.timestamp || new Date().toISOString();
                order.vit_hold_cashier = "";
                order.vitSaveSafely();
            } catch (error) {
                // Mis. offline dan produknya belum ada di cache: coba lagi nanti.
                console.warn("Hold Transaction: gagal memindahkan hold lama", held, error);
                remaining.push(held);
            }
        }

        if (remaining.length) {
            localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(remaining));
        } else {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        }
    },

    set_start_order() {
        if (this.orders.length && !this.selectedOrder) {
            const free = this.orders.find((order) => !order.vit_is_held);
            if (free) {
                this.selectedOrder = free;
                if (this.isOpenOrderShareable()) {
                    this.ordersToUpdateSet.add(free);
                }
            } else {
                this.add_new_order();
            }
            return;
        }
        return super.set_start_order(...arguments);
    },

    selectNextOrder() {
        const free = this.orders.find((order) => !order.vit_is_held);
        if (free) {
            this.selectedOrder = free;
        } else {
            this.add_new_order();
        }
    },

    set_order(order, options) {
        // Memilih order hold (dari Recall atau layar Orders) = melepas hold-nya.
        if (order && order.vit_is_held) {
            order.vitUnhold();
        }
        return super.set_order(...arguments);
    },
});

// ---------------------------------------------------------------------------
// Peringatan saat Close Session kalau masih ada hold
// ---------------------------------------------------------------------------
patch(ClosePosPopup.prototype, {
    async closeSession() {
        const heldCount = this.pos.vitHeldOrders.length;
        if (heldCount) {
            const { confirmed } = await this.env.services.popup.add(ConfirmPopup, {
                title: _t("Masih Ada Transaksi Hold"),
                body: _t(
                    "Masih ada %s transaksi yang di-hold dan belum dibayar. Transaksi hold " +
                        "tidak ikut masuk ke penjualan sesi ini, tetapi tetap tersimpan di " +
                        "browser ini dan akan muncul lagi di Recall pada sesi berikutnya. " +
                        "Tetap tutup sesi?",
                    heldCount
                ),
                confirmText: _t("Tetap Tutup Sesi"),
                cancelText: _t("Batal"),
            });
            if (!confirmed) {
                return;
            }
        }
        return super.closeSession(...arguments);
    },
});

// ---------------------------------------------------------------------------
// Helper: popup catatan hold
// ---------------------------------------------------------------------------
async function askHoldNote(env, pos, order) {
    const { confirmed, payload } = await env.services.popup.add(HoldNotesPopup, {
        title: _t("Hold Transaksi"),
        order,
    });
    if (!confirmed || !payload) {
        return false;
    }
    order.vitHold(payload, pos.vitCashierName());
    return payload;
}

// ---------------------------------------------------------------------------
// Tombol Hold Transaction
// ---------------------------------------------------------------------------
class HoldTransactionButton extends Component {
    static template = "integrasi_pos.HoldTransactionButton";

    setup() {
        this.pos = usePos();
        this.notification = useService("pos_notification");
    }

    async onClickHoldOrder() {
        const order = this.pos.get_order();
        if (!order || order.is_empty()) {
            this.notification.add(_t("Keranjang masih kosong, tidak ada yang bisa di-hold."), 3000);
            return;
        }
        if (order.get_paymentlines().length) {
            this.notification.add(
                _t("Transaksi ini sudah punya pembayaran. Hapus pembayarannya dulu sebelum hold."),
                4000
            );
            return;
        }
        const note = await askHoldNote(this.env, this.pos, order);
        if (!note) {
            return;
        }
        this.pos.vitSwitchToFreeOrder(order);
        this.notification.add(_t('Transaksi di-hold: "%s"', note), 3000);
    }
}

// ---------------------------------------------------------------------------
// Tombol Recall Transaction (dengan badge jumlah hold)
// ---------------------------------------------------------------------------
class RecallTransactionButton extends Component {
    static template = "integrasi_pos.RecallTransactionButton";

    setup() {
        this.pos = usePos();
        this.popup = useService("popup");
        this.notification = useService("pos_notification");
    }

    get heldCount() {
        return this.pos.vitHeldOrders.length;
    }

    async onClickRecallOrder() {
        if (!this.heldCount) {
            this.notification.add(_t("Belum ada transaksi yang di-hold."), 3000);
            return;
        }
        const { confirmed, payload } = await this.popup.add(RecallHeldOrdersPopup, {
            title: _t("Recall Transaksi"),
        });
        if (!confirmed || !payload) {
            return;
        }
        const target = this.pos.vitHeldOrders.find((order) => order.uid === payload);
        if (!target) {
            this.notification.add(_t("Transaksi hold tidak ditemukan."), 3000);
            return;
        }

        const current = this.pos.get_order();
        if (current && current !== target && !current.is_empty()) {
            if (current.get_paymentlines().length) {
                this.notification.add(
                    _t("Transaksi aktif sudah punya pembayaran. Selesaikan atau hapus pembayarannya dulu."),
                    4000
                );
                return;
            }
            const { confirmed: holdFirst } = await this.popup.add(ConfirmPopup, {
                title: _t("Keranjang Masih Berisi"),
                body: _t(
                    "Transaksi yang sedang aktif berisi %s item. Hold transaksi ini dulu, " +
                        "lalu pulihkan transaksi yang dipilih?",
                    current.get_orderlines().length
                ),
                confirmText: _t("Hold & Pulihkan"),
                cancelText: _t("Batal"),
            });
            if (!holdFirst) {
                return;
            }
            const note = await askHoldNote(this.env, this.pos, current);
            if (!note) {
                return;
            }
        } else if (current && current !== target && current.is_empty() && !current.vit_is_held) {
            // Order kosong tidak perlu disimpan, supaya daftar order tetap rapi.
            this.pos.removeOrder(current);
        }

        const note = target.vit_hold_note;
        this.pos.set_order(target); // otomatis melepas status hold
        this.notification.add(_t('Transaksi "%s" dipulihkan.', note), 3000);
    }
}

ProductScreen.addControlButton({
    component: HoldTransactionButton,
    condition: () => true,
});

ProductScreen.addControlButton({
    component: RecallTransactionButton,
    condition: () => true,
});
