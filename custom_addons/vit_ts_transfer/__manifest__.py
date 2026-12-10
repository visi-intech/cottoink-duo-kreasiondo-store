{
    'name': 'VIT TS Transfer (TS Out / TS In)',
    'version': '17.0.1.0.1',
    'category': 'Inventory',
    'summary': 'Transfer antar gudang TS Out -> TS In otomatis',
    'description': """
Transfer antar gudang dengan dua operation type:
    TS Out  barang keluar dari gudang asal menuju lokasi transit gudang tujuan
    TS In   dibuat otomatis saat TS Out Done, barang masuk ke stock gudang tujuan

Salinan dari fitur TS Out / TS In pada modul vit_transfer_request, tanpa Transfer Request / MD.
Depends ke stock dan integrasi_pos (field target_location dipakai sebagai Destination Warehouse di TS Out).
    """,
    'author': 'Visi Intech',
    'company': 'Visi Intech',
    'maintainer': 'Visi Intech',
    'website': 'https://www.Visi-Intech.com',
    'depends': ['stock', 'integrasi_pos'],
    'data': [
        'security/security_groups.xml',
        'security/ir.model.access.csv',
        'data/transfer_type_data.xml',
        'views/stock_warehouse_view.xml',
        'views/transfer_menu.xml',
        'views/stock_picking_view.xml',
        'views/report_deliveryslip.xml',
        'reports/stock_transfer_report_template.xml',
        'reports/stock_transfer_report_action.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'vit_ts_transfer/static/src/js/ts_print_menu.js',
        ],
    },
    'license': 'LGPL-3',
    'installable': True,
    'auto_install': ['integrasi_pos'],
    'application': False,
}
