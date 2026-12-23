/** @odoo-module */

// Struk menampilkan nomor POS order (pos.order.name), bukan nomor receipt
// (order.name = "Order 00002-009-0001"). Nomornya dibuat backend saat order
// tersimpan, dikirim balik lewat create_from_ui (vit_order_name).
// Kalau order belum tersimpan (offline), struk memakai nomor receipt.

import { patch } from "@web/core/utils/patch";
import { PosStore } from "@point_of_sale/app/store/pos_store";
import { Order } from "@point_of_sale/app/store/models";

patch(PosStore.prototype, {
    async _save_to_server(orders, options) {
        const serverIds = await super._save_to_server(...arguments);
        for (const serverId of serverIds || []) {
            if (!serverId.vit_order_name) {
                continue;
            }
            const order = this.orders.find((o) => o.name === serverId.pos_reference);
            if (order) {
                order.vit_order_name = serverId.vit_order_name;
            }
        }
        return serverIds;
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
