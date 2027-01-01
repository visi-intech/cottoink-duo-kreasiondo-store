"""Preview History Payment, Contribution by Brand, dan Contribution by Category.

Dulu tombol Preview ketiga report ini membuka route dengan template QWeb yang tidak ada
(report_sales_hourly_payment, report_sales_contribution_by_brand,
portal_contribution_report_template), sehingga error. Sekarang memakai Preview generik
(/sales/report/preview/<key>/<id>, lihat sales_report_table.py). Isi tabel dihitung
dengan logika yang sama seperti tombol Print (Excel) di sales_report.py.
"""
from odoo import fields, models
from odoo.exceptions import UserError

from .sales_report_table import REPORT_TABLES

REPORT_TABLES.update({
    'hourly_payment': '_table_hourly_payment',
    'contribution_by_brand': '_table_contribution_by_brand',
    'contribution_by_category': '_table_contribution_by_category',
})


class SalesReportPreviewTable(models.TransientModel):
    _inherit = 'sales.report'

    # ------------------------------------------------------------ tombol Preview
    def action_preview_report_hourly_payment(self):
        return self.with_context(report_preview_key='hourly_payment').action_preview_report_table()

    def action_preview_report_contribution_by_brand(self):
        return self.with_context(report_preview_key='contribution_by_brand').action_preview_report_table()

    def action_preview_report_contribution_by_category(self):
        return self.with_context(report_preview_key='contribution_by_category').action_preview_report_table()

    # ------------------------------------------------------------ helper
    def _vit_preview_orders(self, with_doc_filter=False):
        """POS order periode ini, sama seperti domain di tombol Print."""
        if not self.vit_date_from or not self.vit_date_to:
            raise UserError("Tidak dapat menampilkan report. Mohon pilih Date From dan Date To")
        domain = [
            ('date_order', '>=', self.vit_date_from),
            ('date_order', '<=', self.vit_date_to),
        ]
        if with_doc_filter:
            if self.vit_invoice_no:
                move = self.env['account.move'].search([('name', '=', self.vit_invoice_no)], limit=1)
                if move:
                    domain.append(('account_move', '=', move.id))
            if self.vit_pos_order_ref:
                domain.append(('name', '=', self.vit_pos_order_ref))
        orders = self.env['pos.order'].search(domain + self._vit_store_domain())
        if not orders:
            raise UserError("Tidak ada data POS di periode tersebut.")
        return orders

    @staticmethod
    def _vit_qty_text(qty):
        return int(qty) if qty == int(qty) else qty

    def _vit_contribution_rows(self, data_list):
        fmt = self.format_number
        rows = []
        for data in data_list:
            trx_count = len(data['trx_set'])
            atv = data['valuesales'] / trx_count if trx_count else 0
            upt = data['qty'] / trx_count if trx_count else 0
            aur = data['valuesales'] / data['qty'] if data['qty'] else 0
            rows.append([
                data['user'], data['store_code'], data['store_name'], data['name'],
                self._vit_qty_text(data['qty']), trx_count, fmt(data['valuesales']),
                fmt(atv), fmt(upt), fmt(aur), data['durasi'],
            ])
        return rows

    # ------------------------------------------------------------ History Payment
    def _table_hourly_payment(self):
        """Sama dengan action_generate_sales_report_hourly_payment: per metode pembayaran
        per jam; order dihitung kalau punya payment dengan metode itu (semua line order)."""
        orders = self._vit_preview_orders(with_doc_filter=True)
        date_from, date_to = self.vit_date_from, self.vit_date_to
        local = {o.id: fields.Datetime.context_timestamp(self, o.date_order) for o in orders}
        orders = orders.filtered(lambda o: date_from <= local[o.id].date() <= date_to)

        header = ["Nama"]
        for hour in range(24):
            header += [f"Qty-{hour:02d}", f"Trx-{hour:02d}", f"Sales-{hour:02d}"]

        fmt = self.format_number
        rows = []
        for method in self.env['pos.payment.method'].search([]):
            paid = orders.filtered(
                lambda o: any(p.payment_method_id.name == method.name for p in o.payment_ids))
            values = [method.name or '']
            for hour in range(24):
                in_hour = paid.filtered(lambda o: local[o.id].hour == hour)
                qty = sum(in_hour.lines.mapped('qty'))
                sales = sum(in_hour.lines.mapped('price_subtotal_incl'))
                values += [self._vit_qty_text(qty), len(in_hour), fmt(sales) if sales else '0']
            rows.append(values)
        return {'title': "Laporan History Penjualan Hourly per Payment",
                'subtitle': self._period_text("[{} - {}]"), 'header': header, 'rows': rows}

    # ------------------------------------------------------------ Contribution by Brand
    def _table_contribution_by_brand(self):
        """Sama dengan action_generate_sales_report_hourly_contribution_by_brand."""
        orders = self._vit_preview_orders()
        durasi = (self.vit_date_to - self.vit_date_from).days + 1
        brand_data = {}
        for order in orders:
            for line in order.lines:
                brand = line.product_id.product_tmpl_id.brand or '-'
                data = brand_data.setdefault((brand, order.config_id.name), {
                    'user': order.user_id.name or '',
                    'store_code': order.config_id.name or '',
                    'store_name': order.config_id.name or '',
                    'name': brand,
                    'qty': 0, 'trx_set': set(), 'valuesales': 0.0, 'durasi': durasi,
                })
                data['qty'] += line.qty
                data['trx_set'].add(order.id)
                data['valuesales'] += line.price_subtotal_incl
        header = ['User', 'Kode Store', 'Nama Store', 'Brand', 'Quantity', 'Trx', 'Value Sales',
                  'ATV', 'UPT', 'AUR', 'Durasi']
        return {'title': "Laporan History Penjualan - Contribution by Brand",
                'subtitle': self._period_text(), 'header': header,
                'rows': self._vit_contribution_rows(brand_data.values())}

    # ------------------------------------------------------------ Contribution by Category
    def _table_contribution_by_category(self):
        """Sama dengan action_generate_sales_report_hourly_contribution_by_category
        (produk tanpa POS category tidak dihitung, seperti di Excel)."""
        orders = self._vit_preview_orders()
        durasi = (self.vit_date_to - self.vit_date_from).days + 1
        category_data = {}
        for order in orders:
            for line in order.lines:
                if not line.product_id:
                    continue
                for category in line.product_id.product_tmpl_id.pos_categ_ids:
                    data = category_data.setdefault(category.name, {
                        'user': order.user_id.name or '',
                        'store_code': order.config_id.name or '',
                        'store_name': order.config_id.name or '',
                        'name': category.name,
                        'qty': 0, 'trx_set': set(), 'valuesales': 0.0, 'durasi': durasi,
                    })
                    data['qty'] += line.qty
                    data['trx_set'].add(order.id)
                    data['valuesales'] += line.price_subtotal_incl
        header = ['User', 'Kode Store', 'Nama Store', 'Kategori', 'Quantity', 'Trx', 'Value Sales',
                  'ATV', 'UPT', 'AUR', 'Durasi']
        return {'title': "Laporan History Penjualan - Contribution by Category",
                'subtitle': self._period_text(), 'header': header,
                'rows': self._vit_contribution_rows(category_data.values())}
