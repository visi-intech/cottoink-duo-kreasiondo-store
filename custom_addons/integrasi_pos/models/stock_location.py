from odoo import fields, models


class StockLocation(models.Model):
    _inherit = 'stock.location'

    id_mc = fields.Char(string="ID MC", default=False)
