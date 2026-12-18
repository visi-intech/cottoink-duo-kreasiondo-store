from odoo import fields, models


class ResPartnerCategory(models.Model):
    _inherit = 'res.partner.category'

    id_mc = fields.Char(string="ID MC", default=False)
