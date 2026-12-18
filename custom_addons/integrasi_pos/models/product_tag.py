from odoo import fields, models


class ProductTagsInherit(models.Model):
    _inherit = 'product.tag'

    vit_trxid = fields.Char(string="Transaction ID", default=False)
    id_mc = fields.Char(string="ID MC", default=False)
