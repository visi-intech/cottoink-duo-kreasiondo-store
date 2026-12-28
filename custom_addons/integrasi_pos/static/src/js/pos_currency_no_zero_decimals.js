/** @odoo-module **/

// POSVIT: harga bulat ditampilkan tanpa akhiran desimal nol.
// Contoh: Rp 3.000,00 -> Rp 3.000. Desimal non-zero tetap dipertahankan.
import { registry } from "@web/core/registry";

registry.category("services").add("integrasi_pos_currency_no_zero_decimals", {
    dependencies: ["pos"],
    start(env) {
        const originalFormatCurrency = env.utils.formatCurrency;
        env.utils.formatCurrency = (value, hasSymbol = true) => {
            const formatted = originalFormatCurrency(value, hasSymbol);
            // Hanya hapus bagian desimal kalau seluruhnya nol; separator mengikuti locale POS.
            return formatted.replace(/([,.])0{2,}(?=\D*$)/, "");
        };
    },
});
