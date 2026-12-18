from odoo import fields, models


class AccountMove(models.Model):
    _inherit = 'account.move'

    is_integrated = fields.Boolean(string="Integrated", default=False, readonly=True, tracking=True)
    vit_trxid = fields.Char(string="Transaction ID", default=False, tracking=True)
    # show_update_fpos = fields.Boolean(string="Show Update Fiscal Position")
