from odoo import fields, models


class UomUom(models.Model):
    _inherit = 'uom.uom'

    id_mc = fields.Char(string="ID MC", default=False)
