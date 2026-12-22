/** @odoo-module **/

// Close Session (end of day) boleh dilakukan kasir yang bertanda "Is Cashier" di karyawan.
// Bawaan pos_hr hanya mengizinkan Manager atau user yang membuka sesi. Aturan lama tetap berlaku
// (manager / pembuka sesi tetap bisa), is_cashier hanya MENAMBAH izin.
// Tombol Backend sengaja tidak diubah: tetap mengikuti aturan bawaan pos_hr.

import { patch } from "@web/core/utils/patch";
import { Navbar } from "@point_of_sale/app/navbar/navbar";

patch(Navbar.prototype, {
    get vitIsCashierAllowedToClose() {
        if (!this.pos.config.module_pos_hr) {
            return false;
        }
        const cashier = this.pos.get_cashier();
        return Boolean(cashier && cashier.id && this.pos.isEmployeeCashier(cashier.id));
    },

    get showCloseSessionButton() {
        return super.showCloseSessionButton || this.vitIsCashierAllowedToClose;
    },
});
