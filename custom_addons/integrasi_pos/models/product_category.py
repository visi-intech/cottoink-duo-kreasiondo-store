from odoo import fields, models


class ProductCategory(models.Model):
    _inherit = 'product.category'

    id_mc = fields.Char(string="ID MC", default=False)
