from odoo import fields, models


class ProductPricelistItem(models.Model):
    _inherit = 'product.pricelist.item'

    id_mc = fields.Char(string="ID MC", default=False, readonly=True, tracking=True)
