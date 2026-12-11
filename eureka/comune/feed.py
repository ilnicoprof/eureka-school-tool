"""Scaricamento e lettura di un feed RSS 2.0 (quello standard di WordPress).

Solo libreria standard: niente dipendenze da installare nel workflow.
"""

from __future__ import annotations

import html
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime
from email.utils import parsedate_to_datetime

USER_AGENT = "Mozilla/5.0 (compatible; EurekaSchoolTool/1.0; lettore RSS)"


@dataclass(frozen=True)
class VoceFeed:
    id: str
    titolo: str
    link: str
    data: datetime | None


def normalizza_url(url: str) -> str:
    """Trasforma l'indirizzo di una pagina WordPress nell'indirizzo del suo feed.

    In WordPress ogni archivio ha il suo feed aggiungendo "feed/" in fondo:
    "https://scuola.it/circolare/" -> "https://scuola.it/circolare/feed/".
    Un indirizzo che è già un feed resta com'è.
    """
    url = url.strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    parti = urllib.parse.urlsplit(url)
    percorso = parti.path.rstrip("/")
    gia_feed = (
        percorso.endswith("/feed")
        or percorso.endswith((".xml", ".rss"))
        or "feed=" in parti.query
    )
    if gia_feed:
        return url
    return urllib.parse.urlunsplit(parti._replace(path=percorso + "/feed/"))


def scarica(url: str, timeout: float = 30) -> bytes:
    richiesta = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(richiesta, timeout=timeout) as risposta:
        return risposta.read()


def _testo(elemento: ET.Element, tag: str) -> str:
    figlio = elemento.find(tag)
    if figlio is None or figlio.text is None:
        return ""
    # WordPress a volte codifica due volte le entità (es. "&amp;#8211;")
    return html.unescape(figlio.text).strip()


def _data(testo: str) -> datetime | None:
    if not testo:
        return None
    try:
        return parsedate_to_datetime(testo)
    except (TypeError, ValueError):
        return None


def leggi(contenuto: bytes) -> list[VoceFeed]:
    """Restituisce le voci del feed nell'ordine in cui compaiono (di solito: più recente prima)."""
    radice = ET.fromstring(contenuto)
    voci: list[VoceFeed] = []
    for item in radice.iter("item"):
        link = _testo(item, "link")
        # Il guid di WordPress (es. ".../?post_type=circolare&p=1234") non cambia
        # se la circolare viene rinominata: è l'identificativo più stabile.
        identificativo = _testo(item, "guid") or link
        if not identificativo:
            continue
        voci.append(
            VoceFeed(
                id=identificativo,
                titolo=_testo(item, "title") or "(senza titolo)",
                link=link or identificativo,
                data=_data(_testo(item, "pubDate")),
            )
        )
    return voci
