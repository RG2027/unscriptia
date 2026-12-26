"""A network client that can never reach a private address and never follows a redirect.

The address is checked at the moment of connecting and the checked IP is the one used, so a
name that changes its answer (DNS rebinding) gains nothing.
"""
import asyncio
import ipaddress
import socket
import ssl
from urllib.parse import urlsplit

import certifi
import httpcore
import httpx


class BlockedAddress(Exception):
    pass


def is_public(ip):
    ip = ipaddress.ip_address(ip)
    if getattr(ip, "ipv4_mapped", None):
        ip = ip.ipv4_mapped
    if ip.version == 6 and (ip.sixtofour or ip.teredo or ip in ipaddress.ip_network("64:ff9b::/96")):
        return False
    return ip.is_global and not (ip.is_multicast or ip.is_reserved or ip.is_loopback or ip.is_link_local or ip.is_private)


async def resolve(host, port, allow_private=False):
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError):
        raise BlockedAddress("That address could not be found.") from None
    ips = list(dict.fromkeys(i[4][0] for i in infos))
    if not allow_private and (not ips or not all(is_public(ip) for ip in ips)):
        raise BlockedAddress("That address points to a private network, which is not allowed.")
    return ips


def check_url(url, allow_private=False):
    """Shape checks that need no network. Returns a clean URL."""
    try:
        u = urlsplit(url.strip())
        port = u.port
    except ValueError:
        raise BlockedAddress("That is not a valid web address.") from None
    if u.scheme not in (("https", "http") if allow_private else ("https",)):
        raise BlockedAddress("The address must start with https://")
    if not u.hostname or u.username or u.password or u.query or u.fragment:
        raise BlockedAddress("Use a plain address like https://example.com/v1")
    if not allow_private and port not in (None, 443, 8443):
        raise BlockedAddress("Only ports 443 and 8443 are allowed.")
    return url.strip().rstrip("/")


class _Backend(httpcore.AsyncNetworkBackend):
    def __init__(self, allow_private):
        self.inner, self.allow_private = httpcore.AnyIOBackend(), allow_private

    async def connect_tcp(self, host, port, timeout=None, local_address=None, socket_options=None):
        ips = await resolve(host, port, self.allow_private)
        error = None
        for ip in ips[:3]:
            try:
                return await self.inner.connect_tcp(ip, port, timeout, local_address, socket_options)
            except httpcore.ConnectError as e:
                error = e
        raise error

    async def connect_unix_socket(self, *a, **k):
        raise BlockedAddress("Not allowed.")

    async def sleep(self, seconds):
        await self.inner.sleep(seconds)


def client(allow_private=False, timeout=45):
    transport = httpx.AsyncHTTPTransport(verify=ssl.create_default_context(cafile=certifi.where()))
    transport._pool = httpcore.AsyncConnectionPool(
        ssl_context=ssl.create_default_context(cafile=certifi.where()), max_connections=4, network_backend=_Backend(allow_private))
    return httpx.AsyncClient(transport=transport, follow_redirects=False, trust_env=False, timeout=timeout)
