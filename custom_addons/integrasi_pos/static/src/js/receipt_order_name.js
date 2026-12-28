/** @odoo-module */

// Struk menampilkan nomor POS order (pos.order.name), bukan nomor receipt
// (order.name = "Order 00002-009-0001" = pos_reference).
// Setelah order tersimpan ke server:
//   1. pakai vit_order_name dari hasil create_from_ui (pos_order_receipt_name.py);
//   2. kalau tidak ada, baca langsung pos.order.name berdasarkan id order.
// Kalau order belum tersimpan (offline), struk memakai nomor receipt.

import { patch } from "@web/core/utils/patch";
import { PosStore } from "@point_of_sale/app/store/pos_store";
import { Order } from "@point_of_sale/app/store/models";

patch(PosStore.prototype, {
    async _save_to_server(orders, options) {
        const serverIds = await super._save_to_server(...arguments);
        try {
            await this.vitApplyOrderNames(serverIds || []);
        } catch (error) {
            // Jangan ganggu proses simpan order kalau gagal ambil nomor
            console.warn("⚠️ Gagal mengambil nomor POS order untuk struk:", error);
        }
        return serverIds;
    },

    async vitApplyOrderNames(serverIds) {
        const results = serverIds.filter((r) => r && r.id);
        if (!results.length) {
            return;
        }
        // Ambil dari database kalau hasil create_from_ui tidak membawa nomornya
        const missingIds = results.filter((r) => !r.vit_order_name).map((r) => r.id);
        if (missingIds.length) {
            const records = await this.orm.silent.read("pos.order", missingIds, ["name"]);
            const nameById = Object.fromEntries(records.map((rec) => [rec.id, rec.name]));
            for (const r of results) {
                if (!r.vit_order_name && nameById[r.id]) {
                    r.vit_order_name = nameById[r.id];
                }
            }
        }
        const allOrders = this.env.services.pos.orders || this.orders || [];
        for (const r of results) {
            if (!r.vit_order_name || r.vit_order_name === "/") {
                continue;
            }
            const order = allOrders.find(
                (o) => o.name === r.pos_reference || (o.server_id && o.server_id === r.id)
            );
            if (order) {
                order.vit_order_name = r.vit_order_name;
            } else {
                console.warn(`⚠️ Order ${r.pos_reference} tidak ditemukan di POS untuk nomor ${r.vit_order_name}`);
            }
        }
    },
});

patch(Order.prototype, {
    init_from_JSON(json) {
        super.init_from_JSON(...arguments);
        this.vit_order_name = json.vit_order_name || this.vit_order_name || "";
    },
    export_as_JSON() {
        const json = super.export_as_JSON(...arguments);
        json.vit_order_name = this.vit_order_name || "";
        return json;
    },
    export_for_printing() {
        const data = super.export_for_printing(...arguments);
        data.vit_order_name = this.vit_order_name || "";
        return data;
    },
});
