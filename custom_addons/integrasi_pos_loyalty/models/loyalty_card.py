# -*- coding: utf-8 -*-
import logging

from odoo import _, api, fields, models
from odoo.tools import float_compare

from .mc_connection import McClient, McCouponError

_logger = logging.getLogger(__name__)

# Jenis program yang coupon-nya dikelola MC (sama dengan yang dikirim sync MC -> store).
MC_COUPON_PROGRAM_TYPES = ('coupons',)


class LoyaltyCard(models.Model):
    _inherit = 'loyalty.card'

    @api.model
    def _mc_coupon_domain(self, code):
        # Coupon asal store tersimpan di MC dengan code lain dan kode store di vit_trxid.
        return ['|', ('code', '=', code), ('vit_trxid', '=', code)]

    @api.model
    def _mc_find_coupon(self, mc, code):
        """Coupon `code` di MC (dict, ditambah program_name dan customer_code), atau False."""
        cards = mc.execute('loyalty.card', 'search_read', [self._mc_coupon_domain(code)], {
            'fields': ['code', 'points', 'expiration_date', 'program_id', 'partner_id'],
            'order': 'points desc',
            'limit': 1,
        })
        if not cards or not cards[0].get('program_id'):
            return False
        card = cards[0]
        program = mc.execute('loyalty.program', 'read', [[card['program_id'][0]]],
                             {'fields': ['name', 'program_type']})
        if not program or program[0]['program_type'] not in MC_COUPON_PROGRAM_TYPES:
            return False
        card['program_name'] = program[0]['name']
        card['customer_code'] = False
        if card.get('partner_id'):
            partner = mc.execute('res.partner', 'read', [[card['partner_id'][0]]],
                                 {'fields': ['customer_code']})
            card['customer_code'] = partner and partner[0].get('customer_code') or False
        return card

    @api.model
    def _mc_sync_coupon(self, code, local_card=None):
        """Samakan coupon `code` di store dengan data MC, lalu kembalikan loyalty.card lokal.

        - Kartu lokal yang bukan coupon (loyalty, gift card, ewallet) tidak dicek ke MC.
        - Coupon yang ada di MC: dibuat di store kalau belum ada, poin dan tanggal
          kedaluwarsa disamakan dengan MC (MC sumber kebenaran).
        - Coupon yang tidak ada di MC (coupon buatan store): data store dipakai apa adanya.

        Raise McCouponError kalau MC perlu dicek tapi tidak bisa dihubungi: coupon ditolak.
        """
        Card = self.sudo()
        if local_card is None:
            local_card = Card.search([('code', '=', code)], order='points desc', limit=1)
        if local_card and local_card.program_type not in MC_COUPON_PROGRAM_TYPES:
            return local_card

        mc_card = self._mc_find_coupon(McClient(self.env), code)
        if not mc_card:
            return local_card

        expiration_date = fields.Date.to_date(mc_card['expiration_date'] or False)
        if local_card:
            vals = {}
            if float_compare(local_card.points, mc_card['points'], precision_digits=2):
                vals['points'] = mc_card['points']
            if local_card.expiration_date != expiration_date:
                vals['expiration_date'] = expiration_date
            if vals:
                _logger.info("Coupon %s disamakan dengan MC: %s", code, vals)
                local_card.write(vals)
            return local_card

        program = self.env['loyalty.program'].sudo().search([
            ('name', '=', mc_card['program_name']),
            ('program_type', 'in', MC_COUPON_PROGRAM_TYPES),
        ], limit=1)
        if not program:
            raise McCouponError(_(
                "Coupon %s ada di MC, tetapi program \"%s\" belum ada di store ini. "
                "Jalankan sync program dari MC terlebih dulu.", code, mc_card['program_name']
            ))
        partner = self.env['res.partner']
        if mc_card['customer_code']:
            partner = partner.sudo().search([('customer_code', '=', mc_card['customer_code'])], limit=1)
        new_card = Card.create({
            'code': code,
            'points': mc_card['points'],
            'expiration_date': expiration_date,
            'program_id': program.id,
            'partner_id': partner.id or False,
        })
        _logger.info("Coupon %s diambil dari MC (id store %s, poin %s)", code, new_card.id, new_card.points)
        return new_card

    @api.model
    def _mc_push_coupon_usage(self, deltas, order_ref):
        """Terapkan perubahan poin coupon {loyalty.card: delta} dari order `order_ref` ke MC.

        Dipanggil setelah order dibayar, jadi tidak boleh membatalkan order: kegagalan
        dicatat di log.note (status FAILED) untuk diperbaiki manual di MC.
        """
        try:
            mc = McClient(self.env)
        except McCouponError as e:
            for card, delta in deltas.items():
                self._mc_log(card.code, 'FAILED', _(
                    "Order %s: poin coupon %s (%s) belum dikurangi di MC: %s", order_ref, card.code, delta, e))
            return
        for card, delta in deltas.items():
            try:
                mc_cards = mc.execute('loyalty.card', 'search_read', [self._mc_coupon_domain(card.code)],
                                      {'fields': ['points'], 'order': 'points desc', 'limit': 1})
                if not mc_cards:
                    continue  # coupon buatan store, tidak ada di MC
                points_before = mc_cards[0]['points']
                points_after = points_before + delta
                mc.execute('loyalty.card', 'write', [[mc_cards[0]['id']], {'points': points_after}])
                status = 'SUCCESS' if points_after >= 0 else 'WARNING'
                self._mc_log(card.code, status, _(
                    "Order %s: poin coupon %s di MC %s -> %s (%s).",
                    order_ref, card.code, points_before, points_after, delta))
            except McCouponError as e:
                self._mc_log(card.code, 'FAILED', _(
                    "Order %s: poin coupon %s (%s) belum dikurangi di MC: %s", order_ref, card.code, delta, e))

    @api.model
    def _mc_log(self, code, status, description):
        log = _logger.info if status == 'SUCCESS' else _logger.warning
        log("[Coupon MC] %s", description)
        now = fields.Datetime.now()
        try:
            # Gagal menulis log tidak boleh membatalkan transaksi POS.
            with self.env.cr.savepoint():
                self.env['log.note'].sudo().create({
                    'vit_doc_type': 'Coupon MC',
                    'vit_trx_key': code,
                    'vit_trx_date': now,
                    'vit_sync_date': now,
                    'vit_sync_status': status,
                    'vit_sync_desc': description,
                    'vit_start_sync': now,
                    'vit_end_sync': now,
                })
        except Exception:
            _logger.exception("Gagal membuat log note Coupon MC untuk %s", code)
