from odoo import fields, models


class PoSCategory(models.Model):
    _inherit = 'pos.category'

    id_mc = fields.Char(string="ID MC", default=False)
