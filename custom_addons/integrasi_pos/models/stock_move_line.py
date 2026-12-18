from odoo import fields, models


class StockMoveLine(models.Model):
    _inherit = 'stock.move.line'

    is_integrated = fields.Boolean(string='Is Integrated', readonly=True, tracking=True)
    project = fields.Char(string='Project', readonly=True, tracking=True)
