# -*- coding: utf-8 -*-
"""Koneksi real-time Store -> MC untuk coupon POS.

Kredensial MC tidak diisi manual di store. MC mengirim record setting.config
tipe Master Console ke parameter sistem MC_CONNECTION_PARAM setiap kali sync
dari MC berjalan (setting.config._push_mc_connection_to_stores di repo MC).
"""
import http.client
import json
import logging
import random
import socket
import urllib.error
import urllib.request

from odoo import _

_logger = logging.getLogger(__name__)

MC_CONNECTION_PARAM = 'integrasi_pos.mc_connection'
# Kasir menunggu jawaban ini, jadi jangan terlalu lama.
MC_TIMEOUT = 15

_CONNECTION_ERRORS = (
    urllib.error.URLError,
    socket.timeout,
    TimeoutError,
    ConnectionError,
    http.client.HTTPException,
    ValueError,  # respons bukan JSON
)


class McCouponError(Exception):
    """Coupon tidak bisa dicek ke MC: MC belum dikonfigurasi, tidak bisa dihubungi,
    menolak request, atau data coupon MC tidak bisa dipetakan ke store."""


class McClient:
    _uid_cache = {}

    def __init__(self, env):
        raw = env['ir.config_parameter'].sudo().get_param(MC_CONNECTION_PARAM)
        if not raw:
            raise McCouponError(_(
                "Koneksi ke MC belum tersedia di store ini. Jalankan sync dari MC dulu "
                "agar koneksi Master Console (setting.config) terkirim ke store."
            ))
        try:
            conf = json.loads(raw)
            self.url = conf['url'].rstrip('/') + '/jsonrpc'
            self.db = conf['db']
            self.username = conf['username']
            self.password = conf['password']
        except (ValueError, KeyError, TypeError, AttributeError):
            raise McCouponError(_(
                "Parameter %s tidak valid. Jalankan ulang sync dari MC.", MC_CONNECTION_PARAM
            ))

    def _call(self, service, method, *args):
        payload = json.dumps({
            'jsonrpc': '2.0',
            'method': 'call',
            'params': {'service': service, 'method': method, 'args': args},
            'id': random.randint(0, 1000000000),
        }).encode('utf-8')
        req = urllib.request.Request(self.url, payload, {'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=MC_TIMEOUT) as resp:
                result = json.loads(resp.read().decode('utf-8'))
        except _CONNECTION_ERRORS as e:
            raise McCouponError(_("Tidak bisa terhubung ke MC (%s): %s", self.url, e)) from e
        error = result.get('error')
        if error:
            message = (error.get('data') or {}).get('message') or error.get('message')
            raise McCouponError(_("MC menolak request: %s", message))
        return result.get('result')

    def _uid(self):
        key = (self.url, self.db, self.username, self.password)
        uid = self._uid_cache.get(key)
        if not uid:
            uid = self._call('common', 'authenticate', self.db, self.username, self.password, {})
            if not uid:
                raise McCouponError(_("Login ke MC gagal. Cek user/password Master Console di setting.config MC."))
            self._uid_cache[key] = uid
        return uid

    def execute(self, model, method, args, kwargs=None):
        return self._call('object', 'execute_kw', self.db, self._uid(), self.password,
                          model, method, args, kwargs or {})
