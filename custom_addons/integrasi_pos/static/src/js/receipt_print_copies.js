/** @odoo-module **/

// Struk hasil validate dicetak 2 rangkap lewat print browser.
// Dialog print browser tidak bisa diatur jumlah copies-nya dari JS, jadi isi
// struk digandakan dalam satu job print, dipisah page break.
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

patch(PrinterService.prototype, {
    printWeb(el) {
        if (!el) {
            // Render struk gagal (lihat render_queue_fix.js); jangan crash
            console.error("❌ Struk tidak bisa dicetak: hasil render kosong");
            return false;
        }
        // Kosongkan area cetak dulu. Core hanya menghapus sisa cetakan yang
        // class-nya sama, jadi tanpa ini wrapper 2 rangkap sebelumnya ikut tercetak.
        const container = document.querySelector(".render-container");
        if (container) {
            container.replaceChildren();
        }
        const copies = this.vitReceiptCopies || 1;
        if (copies > 1 && el) {
            const wrapper = document.createElement("div");
            // Wajib punya class: core membuat selector dari classList elemen ini
            // (tanpa class jadi selector "." dan error querySelectorAll).
            wrapper.className = "vit-receipt-copies";
            for (let i = 0; i < copies; i++) {
                const copy = el.cloneNode(true);
                if (i > 0) {
                    // Lembar 1 = Original Receipt, lembar berikutnya = Copy Receipt
                    vitMarkAsCopy(copy);
                }
                if (i < copies - 1) {
                    copy.style.breakAfter = "page";
                    copy.style.pageBreakAfter = "always";
                }
                wrapper.appendChild(copy);
            }
            el = wrapper;
        }
        return super.printWeb(el);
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
