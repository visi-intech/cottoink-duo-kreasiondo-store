from odoo import fields, models


class PoSPaymentMethodInherit(models.Model):
    _inherit = 'pos.payment.method'

    id_mc = fields.Char(string="ID MC", default=False)
    is_updated = fields.Boolean(string="Updated", tracking=True)
    is_card = fields.Boolean(
        string="Is Card",
        default=False,
        help="Kalau dicentang, kasir diminta mengisi nomor kartu (4 digit terakhir) "
             "saat memilih payment method ini di POS.",
    )
    is_voucher = fields.Boolean(
        string="Is Voucher",
        default=False,
        help="Kalau dicentang, kasir diminta mengisi keterangan (mis. nomor voucher) "
             "saat memilih payment method ini di POS. Keterangan disimpan di payment line.",
    )
