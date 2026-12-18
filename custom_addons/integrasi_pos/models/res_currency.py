from odoo import fields, models


class ResCurrency(models.Model):
    _inherit = 'res.currency'

    id_mc = fields.Char(string="ID MC", default=False)
