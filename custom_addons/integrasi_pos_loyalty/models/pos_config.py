# -*- coding: utf-8 -*-
from odoo import models

from .mc_connection import McCouponError


class PosConfig(models.Model):
    _inherit = 'pos.config'

    def use_coupon_code(self, code, creation_date, partner_id, pricelist_id):
        """Kasir scan / ketik kode coupon: ambil atau segarkan coupon dari MC dulu,
        lalu validasi standar Odoo memakai data yang sudah sama dengan MC."""
        try:
            self.env['loyalty.card']._mc_sync_coupon(code)
        except McCouponError as e:
            return {'successful': False, 'payload': {'error_message': str(e)}}
        return super().use_coupon_code(code, creation_date, partner_id, pricelist_id)
