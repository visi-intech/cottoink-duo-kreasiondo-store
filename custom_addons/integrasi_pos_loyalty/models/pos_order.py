# -*- coding: utf-8 -*-
from odoo import models
from odoo.tools import float_compare

from .loyalty_card import MC_COUPON_PROGRAM_TYPES
from .mc_connection import McCouponError


class PosOrder(models.Model):
    _inherit = 'pos.order'

    def _mc_coupon_cards(self, card_ids):
        return self.env['loyalty.card'].sudo().browse(card_ids).exists().filtered(
            lambda c: c.program_type in MC_COUPON_PROGRAM_TYPES)

    def validate_coupon_programs(self, point_changes, new_codes):
        """Validate order di POS: poin coupon disegarkan dari MC dulu, supaya coupon yang
        sudah dipakai di store lain ditolak oleh pengecekan saldo standar Odoo."""
        cards = self._mc_coupon_cards([int(k) for k in point_changes if int(k) > 0])
        try:
            for card in cards:
                self.env['loyalty.card']._mc_sync_coupon(card.code, local_card=card)
        except McCouponError as e:
            return {'successful': False, 'payload': {'message': str(e)}}
        return super().validate_coupon_programs(point_changes, new_codes)

    def confirm_coupon_programs(self, coupon_data):
        """Setelah order dibayar: perubahan poin coupon di store ikut diterapkan ke MC."""
        card_ids = {int(k) for k in (coupon_data or {}) if int(k) > 0} | set(self.lines.coupon_id.ids)
        cards = self._mc_coupon_cards(list(card_ids))
        points_before = {card.id: card.points for card in cards}

        res = super().confirm_coupon_programs(coupon_data)

        cards.invalidate_recordset(['points'])
        deltas = {
            card: card.points - points_before[card.id]
            for card in cards
            if float_compare(card.points, points_before[card.id], precision_digits=2)
        }
        if deltas:
            self.env['loyalty.card']._mc_push_coupon_usage(deltas, ', '.join(self.mapped('name')))
        return res
