# models/quant_backdate.py  (Odoo 17)
# Backdate Physical Inventory (stock.quant) mengikuti kolom "Accounting Date".
#
# Bawaan Odoo (stock_account): Accounting Date hanya memundurkan tanggal JURNAL
# (force_period_date). Tanggal stock move / move line / valuation layer tetap waktu
# Apply. Override ini menulis ulang tanggal-tanggal tersebut ke Accounting Date,
# supaya Moves History, laporan stok per tanggal, dan valuasi ikut mundur.
#
# Aturan:
# - Hanya quant yang Accounting Date-nya < hari ini (tz user, default Asia/Jakarta).
#   Accounting Date kosong / hari ini / masa depan -> proses standar Odoo.
# - Jam yang dipakai: BACKDATE_TIME (lokal) pada tanggal tersebut.
import logging
from datetime import datetime, time

import pytz

from odoo import fields, models
from odoo.tools.misc import groupby

_logger = logging.getLogger(__name__)

LOCAL_TZ = 'Asia/Jakarta'
# Jam lokal untuk move hasil adjustment yang di-backdate. 23:59:59 = hasil hitung
# dianggap stok AKHIR hari tersebut.
BACKDATE_TIME = time(23, 59, 59)


class StockQuant(models.Model):
    _inherit = 'stock.quant'

    def _vit_quant_backdate_utc(self, acc_date):
        """Accounting Date (date) -> datetime naive UTC pada BACKDATE_TIME jam lokal."""
        tz = pytz.timezone(self.env.context.get('tz') or self.env.user.tz or LOCAL_TZ)
        local_dt = tz.localize(datetime.combine(acc_date, BACKDATE_TIME))
        return local_dt.astimezone(pytz.utc).replace(tzinfo=None)

    def _vit_quant_is_backdate(self, acc_date):
        return bool(acc_date) and acc_date < fields.Date.context_today(self)

    def _apply_inventory(self):
        # Modul ini depend ke stock_account, jadi override ini jalan SEBELUM versi
        # stock_account (yang mengosongkan accounting_date setelah apply).
        if not any(self._vit_quant_is_backdate(q.accounting_date) for q in self):
            return super()._apply_inventory()

        for acc_date, quants in groupby(self, key=lambda q: q.accounting_date):
            quants = self.env['stock.quant'].concat(*quants)
            if not self._vit_quant_is_backdate(acc_date):
                super(StockQuant, quants)._apply_inventory()
                continue

            Move = self.env['stock.move']
            Move.flush_model()
            self.env.cr.execute("SELECT COALESCE(MAX(id), 0) FROM stock_move")
            last_move_id = self.env.cr.fetchone()[0]

            super(StockQuant, quants)._apply_inventory()

            moves = Move.search([
                ('id', '>', last_move_id),
                ('is_inventory', '=', True),
                ('state', '=', 'done'),
                ('create_uid', '=', self.env.uid),
                ('product_id', 'in', quants.product_id.ids),
            ])
            if not moves:
                continue
            backdate_utc = self._vit_quant_backdate_utc(acc_date)
            _logger.info("Backdate (Inventory): %s move adjustment -> %s (Accounting Date %s)",
                         len(moves), backdate_utc, acc_date)
            moves.sudo().write({'date': backdate_utc})
            if moves.move_line_ids:
                moves.move_line_ids.sudo().write({'date': backdate_utc})
            if 'stock_valuation_layer_ids' in Move._fields:
                svl_ids = moves.mapped('stock_valuation_layer_ids').ids
                if svl_ids:
                    self.env['stock.picking']._force_backdate_svl_create_date(svl_ids, backdate_utc)
        return None
