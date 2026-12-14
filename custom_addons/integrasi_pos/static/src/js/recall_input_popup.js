/** @odoo-module **/

import { AbstractAwaitablePopup } from "@point_of_sale/app/popup/abstract_awaitable_popup";
import { ConfirmPopup } from "@point_of_sale/app/utils/confirm_popup/confirm_popup";
import { usePos } from "@point_of_sale/app/store/pos_hook";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { useState, useRef, onMounted, onWillUnmount } from "@odoo/owl";

const AGE_WARNING_MINUTES = 60;

function orderSummary(order) {
    const lines = order.get_orderlines();
    return {
        lines: lines.map((line) => ({
            id: line.cid || line.id,
            name: line.get_full_product_name(),
            qty: line.get_quantity_str(),
            price: line.get_display_price(),
        })),
        itemCount: lines.length,
        total: order.get_total_with_tax(),
        partner: order.get_partner()?.name || "",
    };
}

// ---------------------------------------------------------------------------
// Popup Hold: ringkasan order + catatan wajib + tombol catatan cepat
// ---------------------------------------------------------------------------
export class HoldNotesPopup extends AbstractAwaitablePopup {
    static template = "integrasi_pos.HoldNotesPopup";
    static defaultProps = {
        confirmKey: false,
        cancelKey: "Escape",
    };

    setup() {
        super.setup();
        this.inputRef = useRef("input");
        const partner = this.props.order?.get_partner()?.name || "";
        this.state = useState({ input: partner });
        this.summary = this.props.order ? orderSummary(this.props.order) : null;
        this.quickNotes = [
            _t("Ambil barang lain"),
            _t("Tunggu pembayaran"),
            _t("Pelanggan kembali nanti"),
            _t("Cek stok / ukuran"),
            _t("Coba di fitting room"),
        ];
        onMounted(() => {
            this.inputRef.el?.focus();
            this.inputRef.el?.select();
        });
    }

    get canConfirm() {
        return Boolean(this.state.input.trim());
    }

    useQuickNote(note) {
        const current = this.state.input.trim();
        this.state.input = current ? `${current} - ${note}` : note;
        this.inputRef.el?.focus();
    }

    onKeydown(ev) {
        if (ev.key === "Enter" && this.canConfirm) {
            ev.preventDefault();
            this.confirm();
        } else if (ev.key === "Escape") {
            ev.preventDefault();
            this.cancel();
        }
    }

    async confirm() {
        if (!this.canConfirm) {
            this.inputRef.el?.focus();
            return;
        }
        return super.confirm();
    }

    async getPayload() {
        return this.state.input.trim();
    }
}

// ---------------------------------------------------------------------------
// Popup Recall: daftar kartu transaksi hold, bisa dicari, tanpa ketik nomor
// ---------------------------------------------------------------------------
export class RecallHeldOrdersPopup extends AbstractAwaitablePopup {
    static template = "integrasi_pos.RecallHeldOrdersPopup";
    static defaultProps = {
        confirmKey: false,
        cancelKey: "Escape",
    };

    setup() {
        super.setup();
        this.pos = usePos();
        this.popup = useService("popup");
        this.notification = useService("pos_notification");
        this.searchRef = useRef("search");
        this.state = useState({
            search: "",
            selectedUid: null,
            now: Date.now(),
        });
        const first = this.heldOrders[0];
        this.state.selectedUid = first ? first.uid : null;

        let timer = null;
        onMounted(() => {
            this.searchRef.el?.focus();
            timer = setInterval(() => (this.state.now = Date.now()), 30000);
        });
        onWillUnmount(() => clearInterval(timer));
    }

    get heldOrders() {
        return [...this.pos.vitHeldOrders].sort((a, b) =>
            String(a.vit_hold_time || "").localeCompare(String(b.vit_hold_time || ""))
        );
    }

    get cards() {
        const term = this.state.search.trim().toLowerCase();
        const cards = [];
        for (const order of this.heldOrders) {
            const summary = orderSummary(order);
            const haystack = [
                order.vit_hold_note,
                summary.partner,
                order.vit_hold_cashier,
                order.name,
                ...summary.lines.map((line) => line.name),
            ]
                .join(" ")
                .toLowerCase();
            if (term && !haystack.includes(term)) {
                continue;
            }
            const heldAt = order.vit_hold_time ? new Date(order.vit_hold_time) : null;
            const ageMinutes = heldAt ? Math.max(0, Math.floor((this.state.now - heldAt) / 60000)) : 0;
            cards.push({
                uid: order.uid,
                note: order.vit_hold_note || _t("(tanpa catatan)"),
                partner: summary.partner,
                cashier: order.vit_hold_cashier,
                itemCount: summary.itemCount,
                total: this.env.utils.formatCurrency(summary.total),
                time: heldAt
                    ? heldAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
                    : "",
                age: this.formatAge(ageMinutes),
                isOld: ageMinutes >= AGE_WARNING_MINUTES,
                lines: summary.lines.map((line) => ({
                    ...line,
                    price: this.env.utils.formatCurrency(line.price),
                })),
            });
        }
        return cards;
    }

    get selectedCard() {
        const cards = this.cards;
        return cards.find((card) => card.uid === this.state.selectedUid) || cards[0] || null;
    }

    formatAge(minutes) {
        if (minutes < 1) {
            return _t("baru saja");
        }
        if (minutes < 60) {
            return _t("%s mnt lalu", minutes);
        }
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        return rest ? _t("%s jam %s mnt lalu", hours, rest) : _t("%s jam lalu", hours);
    }

    selectCard(uid) {
        this.state.selectedUid = uid;
    }

    recallCard(uid) {
        this.state.selectedUid = uid;
        this.confirm();
    }

    onSearchKeydown(ev) {
        if (ev.key === "Enter") {
            ev.preventDefault();
            if (this.selectedCard) {
                this.recallCard(this.selectedCard.uid);
            }
        } else if (ev.key === "Escape") {
            ev.preventDefault();
            this.cancel();
        }
    }

    async deleteCard(uid) {
        const order = this.pos.vitHeldOrders.find((o) => o.uid === uid);
        if (!order) {
            return;
        }
        const { confirmed } = await this.popup.add(ConfirmPopup, {
            title: _t("Hapus Transaksi Hold?"),
            body: _t(
                'Transaksi "%s" (%s item) akan dihapus permanen dan tidak bisa dipulihkan.',
                order.vit_hold_note,
                order.get_orderlines().length
            ),
            confirmText: _t("Hapus"),
            cancelText: _t("Batal"),
        });
        if (!confirmed) {
            return;
        }
        this.pos.removeOrder(order);
        this.notification.add(_t('Transaksi hold "%s" dihapus.', order.vit_hold_note), 3000);
        if (!this.pos.vitHeldOrders.length) {
            this.cancel();
            return;
        }
        if (this.state.selectedUid === uid) {
            this.state.selectedUid = this.cards[0]?.uid || null;
        }
    }

    async getPayload() {
        return this.selectedCard ? this.selectedCard.uid : null;
    }
}
