/** @odoo-module **/

// Close Session (end of day) boleh dilakukan karyawan bertanda "Is Cashier" atau
// "Is Sales Person". Bawaan pos_hr hanya mengizinkan Manager atau user yang membuka sesi.
// Aturan lama tetap berlaku (manager / pembuka sesi tetap bisa), flag ini hanya MENAMBAH izin.
// Flag dibaca dari data hr.employee yang dimuat POS (pos_session._loader_params_hr_employee).
// Tombol Backend sengaja tidak diubah: tetap mengikuti aturan bawaan pos_hr.

import { patch } from "@web/core/utils/patch";
import { Navbar } from "@point_of_sale/app/navbar/navbar";

patch(Navbar.prototype, {
    get vitIsCashierAllowedToClose() {
        if (!this.pos.config.module_pos_hr) {
            return false;
        }
        const cashier = this.pos.get_cashier();
        if (!cashier || !cashier.id) {
            return false;
        }
        const employee = this.pos.employee_by_id?.[cashier.id] || cashier;
        return Boolean(employee.is_cashier || employee.is_sales_person);
    },

    get showCloseSessionButton() {
        return super.showCloseSessionButton || this.vitIsCashierAllowedToClose;
    },
});
