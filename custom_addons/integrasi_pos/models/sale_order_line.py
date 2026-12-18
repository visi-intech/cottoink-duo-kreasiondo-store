from odoo import fields, models


class SaleOrderLine(models.Model):
    _inherit = 'sale.order.line'

    move_ids = fields.One2many('stock.move', 'sale_line_id', string='Stock Moves')
