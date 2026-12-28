/** @odoo-module */

// Program Gift Card tanpa rule membuat POS crash saat membuat struk:
// pos_loyalty memakai program.rules[0].valid_product_ids (TypeError: reading
// 'valid_product_ids'). Program seperti itu memang tidak bisa dipakai di POS,
// jadi dikeluarkan dari data POS dan dicatat di console supaya datanya dibetulkan.

import { patch } from "@web/core/utils/patch";
import { PosStore } from "@point_of_sale/app/store/pos_store";

patch(PosStore.prototype, {
    _loadLoyaltyData() {
        super._loadLoyaltyData(...arguments);
        const broken = (this.programs || []).filter(
            (p) => p.program_type === "gift_card" && !(p.rules && p.rules.length)
        );
        if (!broken.length) {
            return;
        }
        for (const program of broken) {
            console.warn(
                `⚠️ Program Gift Card "${program.name}" (id ${program.id}) tidak punya rule, ` +
                    "diabaikan di POS. Tambahkan rule di backend (Loyalty > program ini)."
            );
            delete this.program_by_id[program.id];
        }
        const brokenIds = new Set(broken.map((p) => p.id));
        this.programs = this.programs.filter((p) => !brokenIds.has(p.id));
    },
});
