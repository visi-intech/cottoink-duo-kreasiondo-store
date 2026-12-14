from odoo import api, fields, models, _
from odoo.exceptions import ValidationError


class VitShippingLabel(models.Model):
    """Label pengiriman (A6) sebagai dokumen sendiri: bisa diisi manual, diambil dari POS Order,
    dicetak berulang, dan diduplikasi (Action > Duplicate)."""
    _name = 'vit.shipping.label'
    _description = 'Label Pengiriman'
    _inherit = ['mail.thread']
    _order = 'id desc'

    name = fields.Char(string='Nomor', required=True, readonly=True, copy=False, default='/')
    date = fields.Date(string='Tanggal', default=fields.Date.context_today, tracking=True)
    pos_order_id = fields.Many2one('pos.order', string='PoS Order', copy=False, tracking=True,
                                   help='Opsional. Kalau dipilih, No. Order serta data pengirim & '
                                        'penerima diisi otomatis.')
    order_ref = fields.Char(string='No. Order', copy=False, tracking=True,
                            help='Nomor order yang tercetak di label. Diisi otomatis dari PoS Order '
                                 '(nomor order / nomor struk), bisa diubah manual.')
    copy_count = fields.Integer(string='Jumlah Copy', default=1, tracking=True,
                                help='Berapa lembar label yang dicetak saat menekan Print.')

    sender_name = fields.Char(string='Nama Pengirim', required=True, tracking=True,
                              help='Nama pengirim yang tercetak di label.')
    sender_phone = fields.Char(string='No HP Pengirim', tracking=True,
                               help='Nomor HP pengirim yang tercetak di label.')
    sender_address = fields.Text(string='Alamat Pengirim', tracking=True,
                                 help='Alamat pengirim yang tercetak di label.')

    recipient_name = fields.Char(string='Nama Penerima', required=True, tracking=True,
                                 help='Nama penerima yang tercetak di label.')
    recipient_phone = fields.Char(string='No HP Penerima', tracking=True,
                                  help='Nomor HP penerima yang tercetak di label.')
    recipient_address = fields.Text(string='Alamat Penerima', tracking=True,
                                    help='Alamat penerima yang tercetak di label.')

    note = fields.Text(string='Catatan')
    company_id = fields.Many2one('res.company', default=lambda self: self.env.company, required=True)

    @api.model
    def _vit_order_ref(self, order):
        """'POS/KOKAS/20261200019 / Order 00006-003-0002'"""
        if not order:
            return False
        return ' / '.join(part for part in (order.name, order.pos_reference) if part)

    @api.depends('order_ref', 'name')
    def _compute_display_name(self):
        for label in self:
            label.display_name = label.order_ref or label.name or ''

    @api.constrains('copy_count')
    def _check_copy_count(self):
        for label in self:
            if label.copy_count < 1:
                raise ValidationError(_('Jumlah Copy minimal 1.'))

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', '/') == '/':
                vals['name'] = self.env['ir.sequence'].next_by_code('vit.shipping.label') or '/'
            if not vals.get('order_ref') and vals.get('pos_order_id'):
                vals['order_ref'] = self._vit_order_ref(self.env['pos.order'].browse(vals['pos_order_id']))
        return super().create(vals_list)

    @api.onchange('pos_order_id')
    def _onchange_pos_order_id(self):
        order = self.pos_order_id
        if not order:
            return
        self.order_ref = self._vit_order_ref(order)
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
