from odoo import fields, models


class AccountAccount(models.Model):
    _inherit = 'account.account'

    id_mc = fields.Char(string="ID MC", default=False)
