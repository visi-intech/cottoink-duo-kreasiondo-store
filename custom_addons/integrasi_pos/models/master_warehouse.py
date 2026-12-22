from odoo import fields, models


class MasterWarehouse(models.Model):
    _name = 'master.warehouse'
    _rec_name = 'warehouse_name'
    # Dropdown gudang (mis. Destination Warehouse di TS Out) bisa dicari lewat nama maupun kode gudang
    _rec_names_search = ['warehouse_name', 'warehouse_code']

    warehouse_name = fields.Char(string="Warehouse Name", tracking=True, readonly=True)
    warehouse_code = fields.Char(string="Warehouse Code", tracking=True, readonly=True)
    warehouse_transit = fields.Char(string="Warehouse Transit", tracking=True, readonly=True)
    id_mc_location = fields.Char(string="ID MC Location", tracking=True, readonly=True)
    id_mc_transit = fields.Char(string="ID MC Transit", tracking=True, readonly=True)
