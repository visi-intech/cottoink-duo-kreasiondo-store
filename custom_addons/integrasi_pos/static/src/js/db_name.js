/** @odoo-module **/

import { registry } from "@web/core/registry";
import { Component, useState, onWillStart } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { ConfirmationDialog } from "@web/core/confirmation_dialog/confirmation_dialog";

/**
 * Hitung data POS yang hanya ada di browser ini (localStorage) dan akan
 * hilang kalau localStorage dihapus.
 */
function countLocalPosData() {
    const result = { held: 0, unpaid: 0, unsynced: 0 };
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (!key.startsWith("openerp_pos_db")) {
            continue;
        }
        let value;
        try {
            value = JSON.parse(localStorage.getItem(key));
        } catch {
            continue;
        }
        if (!Array.isArray(value)) {
            continue;
        }
        if (key.endsWith("_unpaid_orders")) {
            for (const entry of value) {
                const data = entry && entry.data;
                if (!data) {
                    continue;
                }
                if (data.vit_is_held) {
                    result.held++;
                } else if ((data.lines || []).length) {
                    result.unpaid++;
                }
            }
        } else if (key.endsWith("_orders")) {
            // order yang sudah dibayar tapi belum terkirim ke server
            result.unsynced += value.length;
        }
    }
    try {
        const legacy = JSON.parse(localStorage.getItem("pos_held_orders") || "[]");
        if (Array.isArray(legacy)) {
            result.held += legacy.length;
        }
    } catch {
        // abaikan
    }
    return result;
}

export class DbNameNavbar extends Component {
    setup() {
        this.rpc = useService("rpc");
        this.dialog = useService("dialog");
        this.state = useState({ dbName: "Loading..." });

        onWillStart(async () => {
            try {
                // ✅ Ambil nama database langsung dari session info
                const sessionInfo = await this.rpc("/web/session/get_session_info");
                this.state.dbName = sessionInfo.db || "Unknown DB";
            } catch (e) {
                this.state.dbName = "Unknown DB";
                console.error("Failed to fetch database name:", e);
            }
        });
    }

    // ✅ Method untuk refresh browser
    refreshBrowser() {
        window.location.reload();
    }

    // ✅ Method untuk reset cache browser dan refresh
    async resetCacheAndRefresh() {
        const local = countLocalPosData();
        if (local.held || local.unpaid || local.unsynced) {
            const parts = [];
            if (local.unsynced) {
                parts.push(`${local.unsynced} order sudah dibayar tapi BELUM terkirim ke server`);
            }
            if (local.held) {
                parts.push(`${local.held} transaksi Hold`);
            }
            if (local.unpaid) {
                parts.push(`${local.unpaid} order POS yang belum dibayar`);
            }
            this.dialog.add(ConfirmationDialog, {
                title: "Data POS Akan Hilang",
                body:
                    "Di browser ini masih ada: " + parts.join(", ") + ". " +
                    "Clear Cache akan MENGHAPUS data tersebut secara permanen. " +
                    "Sebaiknya selesaikan/recall dulu di POS. Tetap lanjutkan?",
                confirmLabel: "Tetap Hapus",
                cancelLabel: "Batal",
                confirm: () => this._doResetCacheAndRefresh(),
                cancel: () => {},
            });
            return;
        }
        return this._doResetCacheAndRefresh();
    }

    async _doResetCacheAndRefresh() {
        try {
            // Hapus cache service worker (jika ada)
            if ('caches' in window) {
                const cacheNames = await caches.keys();
                await Promise.all(
                    cacheNames.map(cacheName => caches.delete(cacheName))
                );
                console.log("Browser cache cleared");
            }

            // Hapus localStorage dan sessionStorage
            localStorage.clear();
            sessionStorage.clear();
            console.log("Local storage and session storage cleared");

            // Hapus cache Odoo khusus (jika ada)
            if (window.odoo && window.odoo.debug) {
                window.odoo.debug.clearCache();
            }

            // Refresh browser setelah membersihkan cache
            setTimeout(() => {
                window.location.reload();
            }, 500);
            
        } catch (error) {
            console.error("Error clearing cache:", error);
            // Tetap refresh meskipun ada error
            window.location.reload();
        }
    }
}

DbNameNavbar.template = "integrasi_pos.DbNameNavbar";

registry.category("systray").add("db_name_navbar", {
    Component: DbNameNavbar,
    sequence: 1,
});