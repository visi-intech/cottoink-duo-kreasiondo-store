"""Data tabel report untuk Preview generik (route /sales/report/preview/<key>/<id>).

Diambil dari repo MC (report_pos/models/sales_report_table.py). Di store baru dipakai
untuk Report Hourly, karena template lama 'report_sales_hourly' sudah tidak ada.
"""
from odoo import fields, models
from odoo.exceptions import UserError

# key preview -> method builder
REPORT_TABLES = {
    'hourly': '_table_hourly',
    'sales_staff': '_table_sales_staff',  # sales_report_sales_staff.py
}


class SalesReportTable(models.TransientModel):
    _inherit = 'sales.report'

    def _get_report_table(self, key):
        """Return dict: title, subtitle, header (list), rows (list of list)."""
        self.ensure_one()
        if key == 'basket_analysis':
            return self._basket_collect()
        if key not in REPORT_TABLES:
            raise UserError("Report tidak dikenal: %s" % key)
        return getattr(self, REPORT_TABLES[key])()

    def _period_text(self, fmt="[ {} - {} ]"):
        return fmt.format(
            self.vit_date_from.strftime("%d/%m/%Y") if self.vit_date_from else '',
            self.vit_date_to.strftime("%d/%m/%Y") if self.vit_date_to else '')

    def action_preview_report_table(self):
        """Tombol Preview generik; key report dari context 'report_preview_key'."""
        self.ensure_one()
        key = self.env.context.get('report_preview_key')
        self._get_report_table(key)  # validasi dulu di backend (tanggal, data kosong)
        return {
            'type': 'ir.actions.act_url',
            'target': 'self',
            'url': '/sales/report/preview/%s/%s' % (key, self.id),
        }

    def _table_hourly(self):
        if not self.vit_date_from or not self.vit_date_to:
            raise UserError("Tidak dapat menampilkan report. Mohon pilih Date From dan Date To")
        orders = self.env['pos.order'].search([
            ('date_order', '>=', self.vit_date_from),
            ('date_order', '<=', self.vit_date_to),
        ] + self._vit_store_domain())
        if not orders:
            raise UserError("Tidak ada data POS di periode tersebut.")

        local = {o.id: fields.Datetime.context_timestamp(self, o.date_order) for o in orders}
        tanggal_list = sorted({dt.date() for dt in local.values()})
        header = ["Jam"]
        for tgl in tanggal_list:
            tgl_str = tgl.strftime('%d/%m/%Y')
            header += [f"Qty-{tgl_str}", f"Trx-{tgl_str}", f"Sales-{tgl_str}"]

        rows = []
        for hour in range(24):
            values = [f"{hour:02d}"]
            for tgl in tanggal_list:
                order_filtered = orders.filtered(
                    lambda o: local[o.id].date() == tgl and local[o.id].hour == hour)
                total_qty = sum(order_filtered.mapped(lambda o: sum(o.lines.mapped('qty'))))
                total_trx = len(order_filtered)
                total_sales = sum(order_filtered.mapped('amount_total'))
                values += [total_qty or '0', total_trx or '0',
                           self.format_number(total_sales) if total_sales else '0']
            rows.append(values)
        return {'title': "Laporan History Penjualan", 'subtitle': self._period_text("[{} - {}]"),
                'header': header, 'rows': rows}
