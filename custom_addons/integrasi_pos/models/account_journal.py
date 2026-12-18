from odoo import _, api, fields, models
from odoo.exceptions import ValidationError


class AccountJournal(models.Model):
    _inherit = 'account.journal'

    id_mc = fields.Char(string="ID MC", default=False, tracking=True)
    is_credit = fields.Boolean(string="Credit", default=False, tracking=True)

    @api.constrains('type')
    def _check_type(self):
        # Sync dari MC (context 'vit_sync_from_mc') boleh mengubah type journal yang
        # dipakai payment method POS, asalkan tidak ada sesi POS terbuka yang memakainya.
        if not self.env.context.get('vit_sync_from_mc'):
            return super()._check_type()
        methods = self.env['pos.payment.method'].sudo().with_context(active_test=False).search(
            [('journal_id', 'in', self.ids)])
        open_sessions = methods.mapped('open_session_ids')
        if open_sessions:
            raise ValidationError(_(
                "Journal dipakai payment method POS yang sesinya masih terbuka (%s). "
                "Tutup sesi dulu sebelum mengubah type journal.",
                ', '.join(open_sessions.mapped('name'))))

    def write(self, vals):
        res = super().write(vals)
        if 'type' in vals:
            # is_cash_count (stored) dihitung dari journal_id.type tetapi tidak
            # bergantung langsung padanya, jadi hitung ulang secara manual.
            methods = self.env['pos.payment.method'].sudo().with_context(active_test=False).search(
                [('journal_id', 'in', self.ids)])
            if methods:
                self.env.add_to_compute(methods._fields['is_cash_count'], methods)
                methods.flush_recordset(['is_cash_count'])
        return res
