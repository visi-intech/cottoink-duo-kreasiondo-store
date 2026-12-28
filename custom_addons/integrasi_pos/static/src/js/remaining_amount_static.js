/** @odoo-module */

// Remaining di Payment Screen tidak ikut berubah di setiap ketikan kasir.
// - Saat payment line ditambah / dihapus: langsung dihitung ulang.
// - Saat kasir mengetik nominal: angka diam, lalu disesuaikan setelah kasir
//   berhenti mengetik selama VIT_REMAINING_DELAY_MS (misal isi nominal pas -> 0).
// Berdasarkan GMP_POS dev_pos/remaining_amount_animation.js.

import { useEffect, useState } from "@odoo/owl";
import { PaymentScreenStatus } from "@point_of_sale/app/screens/payment_screen/payment_status/payment_status";
import { patch } from "@web/core/utils/patch";

const VIT_REMAINING_DELAY_MS = 800;

function vitCurrentRemaining(order) {
    const due = order.get_due();
    return due > 0 ? due : 0;
}

patch(PaymentScreenStatus.prototype, {
    setup() {
        super.setup(...arguments);
        this.vitRemaining = useState({ value: vitCurrentRemaining(this.props.order) });
        let lastCount = this.props.order.paymentlines.length;

        useEffect(
            (remaining, count) => {
                if (count !== lastCount) {
                    // Payment line baru / dihapus -> langsung update
                    lastCount = count;
                    this.vitRemaining.value = remaining;
                    return;
                }
                if (remaining === this.vitRemaining.value) {
                    return;
                }
                // Kasir sedang mengetik -> tunggu sampai berhenti mengetik
                const timer = setTimeout(() => {
                    this.vitRemaining.value = remaining;
                }, VIT_REMAINING_DELAY_MS);
                return () => clearTimeout(timer);
            },
            () => [vitCurrentRemaining(this.props.order), this.props.order.paymentlines.length]
        );
    },

    get remainingText() {
        return this.env.utils.formatCurrency(this.vitRemaining.value);
    },
});
