/** @odoo-module */

// Remaining di Payment Screen dibuat statis: tidak ikut berubah saat kasir
// mengetik nominal. Nilainya hanya dihitung ulang saat jumlah payment line
// berubah (ditambah / dihapus). Mengikuti GMP_POS dev_pos/remaining_amount_animation.js.

import { PaymentScreenStatus } from "@point_of_sale/app/screens/payment_screen/payment_status/payment_status";
import { patch } from "@web/core/utils/patch";

patch(PaymentScreenStatus.prototype, {
    setup() {
        super.setup(...arguments);
        this.vitLastPaymentCount = this.props.order.paymentlines.length;
        this.vitUpdateFixedRemaining();
    },

    vitUpdateFixedRemaining() {
        const order = this.props.order;
        const remaining = order.get_total_with_tax() - order.get_total_paid();
        this.vitFixedRemaining = remaining > 0 ? remaining : 0;
    },

    get remainingText() {
        const currentPaymentCount = this.props.order.paymentlines.length;
        if (currentPaymentCount !== this.vitLastPaymentCount) {
            this.vitLastPaymentCount = currentPaymentCount;
            this.vitUpdateFixedRemaining();
        }
        return this.env.utils.formatCurrency(this.vitFixedRemaining);
    },
});
