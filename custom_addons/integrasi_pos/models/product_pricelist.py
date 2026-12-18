from odoo import fields, models


class ProductPricelist(models.Model):
    _inherit = 'product.pricelist'

    id_mc = fields.Char(string="ID MC", default=False)
