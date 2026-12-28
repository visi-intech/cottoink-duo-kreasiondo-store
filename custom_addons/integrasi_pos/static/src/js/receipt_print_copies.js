/** @odoo-module **/

// Struk hasil validate dicetak 2 rangkap lewat print browser.
// Dialog print browser tidak bisa diatur jumlah copies-nya dari JS, jadi struk
// dicetak sebagai 2 job print terpisah (Original, lalu Copy). Tiap job dipotong
// sendiri oleh printer thermal, tidak bergantung setting "cut per page" driver.
// Tanpa --kiosk-printing, dialog print muncul 2 kali.
// Reprint dari Ticket Screen tetap 1 rangkap.

import { patch } from "@web/core/utils/patch";
import { PrinterService } from "@point_of_sale/app/printer/printer_service";
import { ReceiptScreen } from "@point_of_sale/app/screens/receipt_screen/receipt_screen";

const VIT_RECEIPT_COPIES = 2;

// Ganti tulisan "Original Receipt" (dari template struk) jadi "Copy Receipt"
function vitMarkAsCopy(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        if (node.nodeValue.includes("Original Receipt")) {
            node.nodeValue = node.nodeValue.replace("Original Receipt", "Copy Receipt");
        }
    }
}

// Kosongkan area cetak. Core hanya menghapus sisa cetakan yang class-nya sama.
function vitClearRenderContainer() {
    const container = document.querySelector(".render-container");
    if (container) {
        container.replaceChildren();
    }
}

patch(PrinterService.prototype, {
    printWeb(el) {
        if (!el) {
            // Render struk gagal (lihat render_queue_fix.js); jangan crash
            console.error("❌ Struk tidak bisa dicetak: hasil render kosong");
            return false;
        }
        const copies = this.vitReceiptCopies || 1;
        let result = true;
        for (let i = 0; i < copies; i++) {
            const copy = i === 0 ? el : el.cloneNode(true);
            if (i > 0) {
                // Job 1 = Original Receipt, job berikutnya = Copy Receipt
                vitMarkAsCopy(copy);
            }
            // Kosongkan area cetak dulu, supaya tiap job hanya berisi satu struk.
            vitClearRenderContainer();
            // Core memanggil window.print() secara sinkron di sini, dan Chrome menunggu
            // job ini selesai sebelum lanjut, jadi job berikutnya tidak menimpa yang ini.
            result = super.printWeb(copy) && result;
        }
        return result;
    },
});

// Dipakai juga oleh automated_print.js (cetak otomatis setelah validate).
// Catatan: open_cash_drawer.js mematikan iface_print_auto selama
// afterOrderValidation, jadi cetak otomatis sebenarnya terjadi di automated_print.js.
export async function withReceiptCopies(printer, fn) {
    printer.vitReceiptCopies = VIT_RECEIPT_COPIES;
    try {
        return await fn();
    } finally {
        printer.vitReceiptCopies = 1;
    }
}

patch(ReceiptScreen.prototype, {
    async printReceipt() {
        return withReceiptCopies(this.printer, () => super.printReceipt(...arguments));
    },
});
