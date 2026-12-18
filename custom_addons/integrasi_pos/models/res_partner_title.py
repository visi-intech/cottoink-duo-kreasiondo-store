from odoo import fields, models


class ResPartnerTitle(models.Model):
    _inherit = 'res.partner.title'

    id_mc = fields.Char(string="ID MC", default=False)
