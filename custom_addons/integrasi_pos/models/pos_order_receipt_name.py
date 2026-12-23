from odoo import api, models


class PosOrderReceiptName(models.Model):
    """Nomor POS order (pos.order.name) dikirim ke POS supaya struk menampilkan
    nomor POS order, bukan nomor receipt ("Order 00002-009-0001" = pos_reference).
    Mengikuti pola GMP_POS (account_move_name di _export_for_ui / hasil sync)."""
    _inherit = 'pos.order'

    @api.model
    def create_from_ui(self, orders, draft=False):
        result = super().create_from_ui(orders, draft=draft)
        ids = [r['id'] for r in result if r.get('id')]
        names = {o.id: o.name for o in self.browse(ids)}
        for r in result:
            r['vit_order_name'] = names.get(r.get('id')) or ''
        return result

    def _export_for_ui(self, order):
        # Untuk order lama yang dimuat ulang di POS (reprint / ticket screen)
        result = super()._export_for_ui(order)
        result['vit_order_name'] = order.name or ''
        return result
