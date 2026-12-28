/** @odoo-module **/

// Perbaikan race condition di render service bawaan Odoo 17 (point_of_sale).
//
// renderer.toHtml() menunggu RenderContainer selesai render. Setelah selesai,
// Odoo mengosongkan wadah render; pengosongan itu memicu onRendered sekali lagi
// (~100 ms kemudian) dengan hasil null. Kalau ada toHtml() kedua yang sedang
// menunggu (misal: print browser di automated_print.js + kirim HTML ke print
// service di open_cash_drawer.js saat Validate), toHtml() kedua menerima null
// -> "Cannot read properties of null (reading 'cloneNode')".
//
// Solusi: toHtml() dijalankan antre satu per satu, menunggu render pengosongan
// selesai sebelum antrean berikutnya, dan dicoba sekali lagi kalau hasilnya null.

import { registry } from "@web/core/registry";
import "@point_of_sale/app/printer/render_service";

// Waktu tunggu render pengosongan (core: requestAnimationFrame + setTimeout 100 ms)
const VIT_FLUSH_WAIT_MS = 200;

const rendererService = registry.category("services").get("renderer");
const originalStart = rendererService.start;

rendererService.start = function (...args) {
    const service = originalStart.call(this, ...args);
    const originalToHtml = service.toHtml;
    let queue = Promise.resolve();

    const toHtml = (component, props) => {
        const run = queue.then(async () => {
            let el = await originalToHtml(component, props);
            await new Promise((r) => setTimeout(r, VIT_FLUSH_WAIT_MS));
            if (!el) {
                el = await originalToHtml(component, props);
                await new Promise((r) => setTimeout(r, VIT_FLUSH_WAIT_MS));
            }
            return el;
        });
        queue = run.catch(() => {});
        return run;
    };

    return { ...service, toHtml };
};
