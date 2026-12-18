from odoo import fields, models


class AccountJournal(models.Model):
    _inherit = 'account.journal'

    id_mc = fields.Char(string="ID MC", default=False, tracking=True)
    is_credit = fields.Boolean(string="Credit", default=False, tracking=True)
