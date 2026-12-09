from odoo import api, fields, models


class VitShippingLabel(models.Model):
    """Label pengiriman (A6) sebagai dokumen sendiri: bisa diisi manual, diambil dari POS Order,
    dicetak berulang, dan diduplikasi (Action > Duplicate)."""
    _name = 'vit.shipping.label'
    _description = 'Label Pengiriman'
    _inherit = ['mail.thread']
    _order = 'id desc'

    name = fields.Char(string='Nomor', required=True, readonly=True, copy=False, default='/')
    date = fields.Date(string='Tanggal', default=fields.Date.context_today, tracking=True)
    pos_order_id = fields.Many2one('pos.order', string='POS Order', copy=False, tracking=True,
                                   help='Opsional. Kalau dipilih, data pengirim & penerima diisi otomatis.')

    sender_name = fields.Char(string='Nama Pengirim', required=True, tracking=True)
    sender_phone = fields.Char(string='No HP Pengirim', tracking=True)
    sender_address = fields.Text(string='Alamat Pengirim', tracking=True)

    recipient_name = fields.Char(string='Nama Penerima', required=True, tracking=True)
    recipient_phone = fields.Char(string='No HP Penerima', tracking=True)
    recipient_address = fields.Text(string='Alamat Penerima', tracking=True)

    note = fields.Text(string='Catatan')
    company_id = fields.Many2one('res.company', default=lambda self: self.env.company, required=True)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', '/') == '/':
                vals['name'] = self.env['ir.sequence'].next_by_code('vit.shipping.label') or '/'
        return super().create(vals_list)

    @api.onchange('pos_order_id')
    def _onchange_pos_order_id(self):
        order = self.pos_order_id
        if not order:
            return
        sender = order._vit_label_sender()
        recipient = order._vit_label_recipient()
        self.sender_name = sender.name or ''
        self.sender_phone = order._vit_label_phone(sender)
        self.sender_address = order._vit_label_address(sender)
        self.recipient_name = recipient.name or ''
        self.recipient_phone = order._vit_label_phone(recipient)
        self.recipient_address = order._vit_label_address(recipient)

    def action_print(self):
        return self.env.ref('integrasi_pos.action_report_pos_shipping_label').report_action(self)
