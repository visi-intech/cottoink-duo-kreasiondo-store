from odoo import fields, models


class UoMCategory(models.Model):
    _inherit = 'uom.category'

    id_mc = fields.Char(string="ID MC", default=False)
